// Calculs de correction et de synthèse : fonctions PURES (aucun accès base, aucun nom, aucun DOM).
// Entrées : grille courante, instantanés des versions, élèves PRÉSENTS identifiés par leur numéro, réponses enregistrées.

export const QL = { PONCTUELLE: 'ponctuelle', DIFFICULTE: 'difficulte_maitrise', A_CONFIRMER: 'a_confirmer' };

/** Cases de réponse d'une grille : une par question SANS sous-question, sinon une par sous-question.
 *  Clé = idQuestion ou idQuestion:idSousQuestion (identiques à celles de setAnswer). */
export function answerSlots(g) {
  const out = [];
  g.exercises.forEach((ex, i) => ex.questions.forEach((q, j) => {
    const base = { exerciseId: ex.id, exerciseTitle: ex.title, questionId: q.id, questionLabel: q.label, questionPoints: q.points, statement: q.statement };
    if (!q.subQuestions.length) out.push({ ...base, key: q.id, subQuestionId: null, ref: `${i + 1}.${j + 1}`, label: q.label });
    else q.subQuestions.forEach(s => out.push({ ...base, key: `${q.id}:${s.id}`, subQuestionId: s.id, ref: `${i + 1}.${j + 1} ${s.label})`, label: `${q.label} › ${s.label}`, statement: s.statement || q.statement, subStatement: s.statement }));
  }));
  return out;
}

/** Erreurs proposées pour une case : celles de la question, restreintes à la sous-question si elles en visent une. */
export function errorsForSlot(g, slot) {
  return g.errors.filter(e => e.questionId === slot.questionId && (!e.subQuestionId || e.subQuestionId === slot.subQuestionId));
}

export function studentProgress(slots, answers = {}) {
  const c = { traitee: 0, non_traitee: 0, non_evaluee: 0, sans: 0, erreurs: 0, total: slots.length };
  for (const s of slots) { const a = answers[s.key]; if (!a) c.sans++; else { c[a.status]++; c.erreurs += a.errorIds.length; } }
  c.repondues = c.total - c.sans; c.complete = c.total > 0 && c.sans === 0;
  return c;
}

/** État général cohérent avec les données : aucune réponse = non évalué ; réponses partielles = en cours ;
 *  toutes les cases renseignées = terminé SEULEMENT si l'enseignant a terminé explicitement (sinon en cours). */
export function deriveStatus(stored, answers, slots) {
  const p = studentProgress(slots, answers);
  if (p.repondues === 0) return 'non_evalue';
  if (!p.complete) return 'en_cours';
  return stored === 'termine' ? 'termine' : 'en_cours';
}

/** Même logique que resolveError (grid.js), sans accès base : versions = Map(version -> grille). */
export function makeResolver(versions, cur) {
  return (version, errorId) => {
    const original = versions.get(version)?.errors.find(e => e.id === errorId) || null;
    let id = errorId; const seen = new Set();
    while (cur.aliases[id] && !seen.has(id)) { seen.add(id); id = cur.aliases[id]; }
    const current = cur.errors.find(e => e.id === id) || null;
    const changes = [];
    if (original && current && id === errorId) {
      if (original.title !== current.title || original.code !== current.code) changes.push('renommée');
      if (original.questionId !== current.questionId || original.subQuestionId !== current.subQuestionId) changes.push('déplacée');
    }
    return { original, current, mergedInto: id !== errorId ? id : null, existsInCurrent: !!current, changes };
  };
}

const pct = (n, d) => (d ? Math.round((n / d) * 1000) / 10 : null);

/** Synthèse diagnostique. Seuls les élèves PRÉSENTS comptent (les absents sont exclus, leurs données restent en base). */
export function synthesize({ grid, versions, students, absentCount, slots }) {
  const resolve = makeResolver(versions, grid);
  const present = students; // déjà filtrés : présents uniquement
  const slotByKey = new Map(slots.map(s => [s.key, s]));
  const compById = new Map(grid.competences.map(c => [c.id, c]));
  const general = { total: present.length + absentCount, presents: present.length, absents: absentCount, non_evalue: 0, en_cours: 0, termine: 0 };
  for (const s of present) general[deriveStatus(s.correctionStatus, s.answers, slots)]++;

  // --- par case de réponse
  const perSlot = new Map(slots.map(s => [s.key, { slot: s, traitee: 0, non_traitee: 0, non_evaluee: 0, sans: 0, occurrences: 0, withError: 0, errors: new Map() }]));
  // --- par erreur
  const perErr = new Map();
  const treatedByQuestion = new Map(); // questionId -> Set(students ayant ≥1 case traitée)
  const treatedBySlotKey = new Map();  // clé -> Set
  const errStudentsByQuestion = new Map(); // questionId -> Set(students avec ≥1 erreur)
  const compAgg = new Map(grid.competences.map(c => [c.id, { c, treated: new Set(), concerned: new Set(), difficulty: new Set(), occurrences: 0, clean: 0 }]));
  const qComps = new Map(grid.exercises.flatMap(x => x.questions.map(q => [q.id, q.competenceIds])));
  const add = (m, k, v) => { if (!m.has(k)) m.set(k, new Set()); m.get(k).add(v); };

  for (const st of present) {
    for (const s of slots) { if (!st.answers[s.key]) perSlot.get(s.key).sans++; }
    for (const [key, a] of Object.entries(st.answers)) {
      const row = perSlot.get(key);
      if (row) row[a.status]++;
      if (a.status !== 'traitee') continue;
      add(treatedByQuestion, a.questionId, st.number); add(treatedBySlotKey, key, st.number);
      for (const cid of qComps.get(a.questionId) || []) if (compAgg.has(cid)) compAgg.get(cid).treated.add(st.number);
      if (row) { row.occurrences += a.errorIds.length; if (a.errorIds.length) row.withError++; }
      if (!a.errorIds.length) for (const cid of qComps.get(a.questionId) || []) if (compAgg.has(cid) && slotByKey.has(key)) compAgg.get(cid).clean++;
      for (const eid of a.errorIds) {
        const r = resolve(a.gridVersion, eid); const info = r.current || r.original; if (!info) continue;
        const k = r.current ? 'c:' + r.current.id : `o:${a.gridVersion}:${eid}`;
        if (!perErr.has(k)) perErr.set(k, { key: k, code: info.code, title: info.title, description: info.description, remediation: info.remediation, qualification: info.qualification, questionId: info.questionId, subQuestionId: info.subQuestionId, competenceId: info.competenceId,
          removed: !r.current, mergedFrom: new Set(), students: new Set(), occurrences: 0, origTitles: new Set() });
        const e = perErr.get(k); e.students.add(st.number); e.occurrences++; e.origTitles.add(r.original?.title);
        if (r.current && eid !== r.current.id) e.mergedFrom.add(r.original?.code ?? eid);
        add(errStudentsByQuestion, a.questionId, st.number);
        if (row) { row.errors.set(k, (row.errors.get(k) || new Set()).add(st.number)); }
        const cmp = compAgg.get(info.competenceId);
        if (cmp) { cmp.concerned.add(st.number); cmp.occurrences++; if (info.qualification === QL.DIFFICULTE) cmp.difficulty.add(st.number); }
      }
    }
  }
  const slotRows = [...perSlot.values()].map(r => ({ key: r.slot.key, ref: r.slot.ref, label: r.slot.label, exerciseTitle: r.slot.exerciseTitle, questionId: r.slot.questionId,
    traitee: r.traitee, non_traitee: r.non_traitee, non_evaluee: r.non_evaluee, sans: r.sans, occurrences: r.occurrences, withError: r.withError, pctWithError: pct(r.withError, r.traitee), distinctErrors: r.errors.size,
    errors: [...r.errors].map(([k, set]) => ({ key: k, students: set.size })).sort((a, b) => b.students - a.students) }));
  const errRows = [...perErr.values()].map(e => {
    const denom = e.subQuestionId ? (treatedBySlotKey.get(`${e.questionId}:${e.subQuestionId}`)?.size || 0) : (treatedByQuestion.get(e.questionId)?.size || 0);
    const slot = slots.find(s => s.questionId === e.questionId);
    return { key: e.key, code: e.code, title: e.title, description: e.description, remediation: e.remediation, qualification: e.qualification, removed: e.removed, mergedFrom: [...e.mergedFrom],
      questionRef: slot ? slot.ref.split(' ')[0] : null, questionLabel: slot?.questionLabel ?? null, students: e.students.size, occurrences: e.occurrences, denominator: denom, pct: pct(e.students.size, denom), competenceId: e.competenceId, competence: compById.get(e.competenceId)?.name ?? null };
  }).sort((a, b) => b.students - a.students || b.occurrences - a.occurrences || String(a.code).localeCompare(String(b.code), 'fr', { numeric: true }));
  const compRows = [...compAgg.values()].map(a => ({ id: a.c.id, name: a.c.name, questions: grid.exercises.flatMap(x => x.questions).filter(q => q.competenceIds.includes(a.c.id)).map(q => q.label),
    treated: a.treated.size, concerned: a.concerned.size, rate: pct(a.concerned.size, a.treated.size), difficulty: a.difficulty.size, occurrences: a.occurrences, clean: a.clean, masteryRate: null }));
  const questionRows = grid.exercises.flatMap(x => x.questions).map(q => ({ questionId: q.id, label: q.label, treated: treatedByQuestion.get(q.id)?.size || 0, withError: errStudentsByQuestion.get(q.id)?.size || 0,
    pct: pct(errStudentsByQuestion.get(q.id)?.size || 0, treatedByQuestion.get(q.id)?.size || 0) })).filter(r => r.treated > 0);
  const byQual = { ponctuelle: 0, difficulte_maitrise: 0, a_confirmer: 0 };
  for (const e of errRows) byQual[e.qualification] = (byQual[e.qualification] || 0) + e.occurrences;
  return { general, slotRows, errRows, compRows, byQual,
    topErrors: errRows.slice(0, 5),
    questionsToWork: [...questionRows].sort((a, b) => b.pct - a.pct || b.withError - a.withError).slice(0, 5),
    competencesToWork: compRows.filter(c => c.rate !== null).sort((a, b) => b.rate - a.rate || b.concerned - a.concerned).slice(0, 5) };
}

/** Matrice de correction exportable, NUMÉROS uniquement (aucun nom). */
export function matrixCsv({ students, slots, grid, versions }) {
  const resolve = makeResolver(versions, grid), q = v => `"${String(v).replace(/"/g, '""')}"`;
  const head = ['numero', 'etat', ...slots.map(s => s.ref)];
  const rows = students.map(st => [st.number, deriveStatus(st.correctionStatus, st.answers, slots), ...slots.map(s => {
    const a = st.answers[s.key]; if (!a) return '';
    return a.status === 'traitee' ? 'traitee' + (a.errorIds.length ? ':' + a.errorIds.map(id => { const r = resolve(a.gridVersion, id); return (r.original || r.current)?.code ?? '?'; }).join('|') : '') : a.status;
  })]);
  return '\ufeff' + [head, ...rows].map(r => r.map(q).join(';')).join('\r\n');
}
