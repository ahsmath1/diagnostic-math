// Écrans de correction (LOT 3) : suivi, correction individuelle, tableau collectif, synthèse.
// N'importe NI roster.js NI identities.js : les élèves ne sont identifiés que par leur numéro. Aucune fonction ici ne reçoit ni ne renvoie un nom.
import { h, downloadBlob } from './util.js';
import * as S from './store.js';
import * as G from './grid.js';
import * as A from './analysis.js';
import { toast, fail, confirmDialog, trackSave } from './ui.js';

/* ---------- File d'écriture ordonnée (par élève) : des saisies rapides sont enregistrées dans l'ordre, sans perte ---------- */
const queues = new Map();
export function enqueue(key, fn) { const next = (queues.get(key) || Promise.resolve()).catch(() => {}).then(fn); queues.set(key, next); return next; }
export const flushWrites = () => Promise.all([...queues.values()].map(p => p.catch(() => {})));
const resync = () => document.dispatchEvent(new CustomEvent('rerender'));

const STATUS_LABEL = { traitee: 'Traitée', non_traitee: 'Non traitée', non_evaluee: 'Non évaluée' };
const QUAL_SHORT = { ponctuelle: 'ponctuelle', difficulte_maitrise: 'difficulté', a_confirmer: 'à confirmer' };
const CS_LABEL = S.CORRECTION_LABELS;
const fmtPct = v => (v === null ? '—' : `${String(v).replace('.', ',')} %`);
const dash = v => (v === null || v === undefined ? '—' : v);

const nav = (examId, active, extra = null) => h('nav', { class: 'tabs', 'aria-label': 'Modes de correction' },
  [['', 'Suivi'], ['/tableau', 'Tableau collectif'], ['/synthese', 'Synthèse']].map(([p, l]) => h('a', { href: `#/correction/${encodeURIComponent(examId)}${p}`, id: 'ctab-' + (p.slice(1) || 'suivi'), class: active === (p.slice(1) || 'suivi') ? 'active' : '' }, l)), extra);
const header = (data, sub) => [h('p', {}, h('a', { href: '#/controle/' + encodeURIComponent(data.exam.id) }, '← Contrôle (présences)')),
  h('h2', { dir: 'auto' }, 'Correction : ', data.exam.title), h('p', { class: 'muted', id: 'class-name', dir: 'auto' }, `Classe ${data.className}${sub ? ' · ' + sub : ''}`)];
const goto = (examId, number) => flushWrites().then(() => { location.hash = `#/correction/${encodeURIComponent(examId)}/eleve/${number}`; });

/* ---------- Logique commune ---------- */
/** Nouvel état d'une réponse. Une réponse déjà corrigée sous une ancienne version GARDE cette version (aucun recalcul rétroactif). */
function nextAnswer(existing, slot, status, currentVersion) {
  return { questionId: slot.questionId, subQuestionId: slot.subQuestionId, status, gridVersion: existing?.gridVersion ?? currentVersion,
    errorIds: status === 'traitee' && existing?.status === 'traitee' ? [...existing.errorIds] : [] };
}
function persist(ctx, st, slot, answer) {
  const { examId, current } = ctx;
  const p = enqueue(`${examId}:${st.studentId}`, () => answer
    ? S.setAnswers(examId, st.studentId, [{ questionId: slot.questionId, subQuestionId: slot.subQuestionId, status: answer.status, errorIds: answer.errorIds, gridVersion: answer.gridVersion === current.version ? undefined : answer.gridVersion }])
    : S.clearAnswer(examId, st.studentId, slot.questionId, slot.subQuestionId));
  return trackSave(p).catch(resync); // échec : on recharge l'état réel de la base
}
const errLabel = (r, id) => { const e = r.original || r.current; return e ? { code: e.code, title: e.title } : { code: '?', title: `(erreur ${id.slice(0, 6)} introuvable)` }; };
function flags(r) {
  const f = []; if (r.mergedInto) f.push(`fusionnée dans ${r.current?.code ?? '?'} (grille actuelle)`);
  if (!r.existsInCurrent) f.push('retirée de la grille actuelle');
  if (r.changes?.includes('renommée') && r.current) f.push(`renommée : « ${r.current.code} — ${r.current.title} »`);
  if (r.changes?.includes('déplacée')) f.push('déplacée dans la grille actuelle');
  return f;
}

/** Éditeur d'une case (état + erreurs) partagé par la correction individuelle et la fenêtre du tableau. */
function editor(o) {
  const a = o.getAnswer();
  const root = h('div', { class: 'editor', dataset: { slot: o.slot.key, state: a?.status || 'none' } });
  const badge = h('span', { class: 'state-badge s-' + (a?.status || 'none') }, a ? STATUS_LABEL[a.status] : 'Non corrigée');
  const seg = h('div', { class: 'seg', role: 'group', 'aria-label': "État de la réponse" },
    Object.entries(STATUS_LABEL).map(([k, l]) => h('button', { type: 'button', class: 'btn seg-btn' + (a?.status === k ? ' on' : ''), 'aria-pressed': String(a?.status === k), dataset: { status: k }, onclick: () => o.onStatus(k) }, l)),
    a ? h('button', { type: 'button', class: 'btn seg-btn', dataset: { act: 'clear' }, onclick: () => o.onClear() }, 'Effacer') : null);
  root.append(h('div', { class: 'row' }, badge, seg));
  if (a && a.gridVersion !== o.current.version)
    root.append(h('p', { class: 'warn small', dataset: { oldVersion: a.gridVersion } }, `Corrigée avec la version ${a.gridVersion} de la grille (version actuelle : ${o.current.version}). Les libellés sont ceux de la version ${a.gridVersion}.`));
  if (a?.status === 'traitee') {
    const used = a.gridVersion === o.current.version ? o.current : o.versions.get(a.gridVersion) || o.current;
    const list = A.errorsForSlot(used, o.slot);
    const rows = list.map(e => {
      const row = h('div', { class: 'errrow', dataset: { code: e.code, text: `${e.code} ${e.title}`.toLowerCase() } },
        h('label', {}, h('input', { type: 'checkbox', checked: a.errorIds.includes(e.id), dataset: { error: e.id }, 'aria-label': `${e.code} — ${e.title}`, onchange: ev => o.onToggle(e.id, ev.target.checked) }),
          h('span', { class: 'ecode' }, e.code), h('span', { dir: 'auto' }, e.title), h('span', { class: 'badge q-' + e.qualification }, QUAL_SHORT[e.qualification])),
        (e.description || e.remediation) ? h('details', { class: 'edetail' }, h('summary', {}, 'Description et remédiation'), e.description ? h('p', { dir: 'auto' }, e.description) : null, e.remediation ? h('p', { dir: 'auto' }, h('strong', {}, 'Remédiation : '), e.remediation) : null) : null);
      return row;
    });
    if (list.length > 8) root.append(h('input', { type: 'search', class: 'esearch', placeholder: 'Rechercher une erreur (code ou intitulé)…', 'aria-label': 'Rechercher une erreur', value: o.search.v, oninput: ev => { o.search.v = ev.target.value; const t = o.search.v.toLowerCase(); rows.forEach(r => { r.hidden = !!t && !r.dataset.text.includes(t); }); } }));
    if (!list.length) root.append(h('p', { class: 'muted small' }, 'Aucune erreur anticipée pour cette case : réponse traitée sans erreur attribuée.'));
    root.append(h('div', { class: 'errlist' }, rows));
    if (o.search.v) { const t = o.search.v.toLowerCase(); rows.forEach(r => { r.hidden = !r.dataset.text.includes(t); }); }
    const chips = h('ul', { class: 'chips', 'aria-label': 'Erreurs attribuées' });
    root._chips = () => { const cur = o.getAnswer(); chips.replaceChildren(...(cur?.errorIds || []).map(id => { const r = o.resolve(cur.gridVersion, id), l = errLabel(r, id), f = flags(r);
      return h('li', { class: 'chip-e', dataset: { error: id } }, h('strong', {}, l.code), ' ', h('span', { dir: 'auto' }, l.title), f.length ? h('span', { class: 'flag' }, ' — ' + f.join(' ; ')) : null); })); };
    root._chips(); root.append(h('div', {}, h('strong', { class: 'small' }, 'Erreurs attribuées : '), chips));
  }
  return root;
}

/* ---------- Suivi ---------- */
async function viewProgress(examId) {
  const d = await S.correctionData(examId), n = d.slots.length;
  const rows = d.students.map(st => ({ st, p: A.studentProgress(d.slots, st.answers) }));
  const sum = { non_evalue: 0, en_cours: 0, termine: 0 }; rows.forEach(r => sum[r.st.correctionStatus]++);
  const target = rows.find(r => r.st.correctionStatus === 'en_cours') || rows.find(r => r.st.correctionStatus === 'non_evalue');
  const link = (st, label, primary) => h('a', { class: 'btn small' + (primary ? ' primary' : ''), href: `#/correction/${encodeURIComponent(examId)}/eleve/${st.number}`, dataset: { act: 'open' } }, label);
  return h('section', {}, ...header(d), nav(examId, 'suivi'),
    n ? null : h('p', { class: 'warn' }, 'Cette grille ne contient encore aucune question : ', h('a', { href: '#/grille/' + encodeURIComponent(examId) }, 'compléter la grille'), '.'),
    h('p', { class: 'summary', id: 'progress-summary' }, `${d.students.length} présent(s) · ${d.absentCount} absent(s) · non évalués : ${sum.non_evalue} · en cours : ${sum.en_cours} · terminés : ${sum.termine} · ${n} case(s) de réponse par élève`),
    h('div', { class: 'row' },
      target ? h('button', { class: 'btn primary', id: 'btn-resume', onclick: () => goto(examId, target.st.number) }, `${target.st.correctionStatus === 'en_cours' ? 'Reprendre' : 'Commencer'} : élève n° ${target.st.number}`)
        : h('button', { class: 'btn', id: 'btn-resume', disabled: true }, d.students.length ? 'Toutes les corrections sont terminées' : 'Aucun élève présent')),
    h('div', { class: 'tablewrap' }, h('table', { id: 'progress-table' }, h('thead', {}, h('tr', {}, ['N°', 'Traitées', 'Non traitées', 'Non évaluées', 'Sans réponse', 'Erreurs', 'État', ''].map(t => h('th', {}, t)))),
      h('tbody', {}, rows.map(({ st, p }) => h('tr', { dataset: { number: st.number, status: st.correctionStatus } },
        h('td', { class: 'n' }, h('a', { href: `#/correction/${encodeURIComponent(examId)}/eleve/${st.number}` }, st.number)), h('td', {}, p.traitee), h('td', {}, p.non_traitee), h('td', {}, p.non_evaluee), h('td', {}, p.sans), h('td', {}, p.erreurs),
        h('td', {}, h('span', { class: 'state-badge cs-' + st.correctionStatus }, CS_LABEL[st.correctionStatus])),
        h('td', { class: 'actions' }, link(st, st.correctionStatus === 'termine' ? 'Revoir' : st.correctionStatus === 'en_cours' ? 'Reprendre' : 'Corriger', false))))))));
}

/* ---------- Correction individuelle ---------- */
async function viewStudent(examId, number) {
  const d = await S.correctionData(examId), idx = d.students.findIndex(s => s.number === number);
  if (idx < 0) return h('section', {}, ...header(d), nav(examId, ''), h('p', { class: 'warn', id: 'not-found' }, `Élève n° ${number} introuvable ou absent : il ne figure pas dans la correction.`), h('a', { class: 'btn', href: `#/correction/${encodeURIComponent(examId)}` }, 'Retour à la liste'));
  const st = d.students[idx], prev = d.students[idx - 1], next = d.students[idx + 1];
  const local = structuredClone(st.answers); let stored = st.storedStatus; const search = {};
  const ctx = { examId, current: d.grid };
  const resolve = A.makeResolver(d.versions, d.grid);
  // Libellés historiques via resolveError (la vraie fonction), pour chaque couple (version, erreur) déjà enregistré ; équivalence avec le résolveur synchrone vérifiée par test
  const real = new Map(); await Promise.all([...new Set(Object.values(local).flatMap(a => a.errorIds.map(id => `${a.gridVersion}|${id}`)))].map(async k => { const [v, id] = k.split('|'); real.set(k, await G.resolveError(examId, Number(v), id)); }));
  const resolveH = (v, id) => real.get(`${v}|${id}`) || resolve(v, id);
  const head = { number: h('span', { id: 'stu-number' }, st.number), status: h('span', { id: 'stu-status', class: 'state-badge' }), progress: h('span', { id: 'stu-progress', class: 'muted' }) };
  const btnFinish = h('button', { class: 'btn primary', id: 'btn-finish', type: 'button' });
  const refreshHeader = () => {
    const p = A.studentProgress(d.slots, local); stored = A.deriveStatus(stored, local, d.slots);
    head.status.textContent = CS_LABEL[stored]; head.status.className = 'state-badge cs-' + stored; head.status.dataset.status = stored;
    head.progress.textContent = `${p.repondues}/${p.total} case(s) renseignée(s) · ${p.erreurs} erreur(s) attribuée(s)`;
    btnFinish.textContent = stored === 'termine' ? 'Rouvrir la correction' : 'Terminer la correction'; btnFinish.disabled = stored !== 'termine' && !p.complete;
    btnFinish.title = btnFinish.disabled ? `Il reste ${p.sans} case(s) sans statut (traitée / non traitée / non évaluée).` : '';
  };
  btnFinish.onclick = () => { const finishing = stored !== 'termine'; stored = finishing ? 'termine' : 'en_cours'; refreshHeader();
    trackSave(enqueue(`${examId}:${st.studentId}`, () => finishing ? S.finishCorrection(examId, st.studentId) : S.reopenCorrection(examId, st.studentId))).then(() => toast(finishing ? 'Correction terminée' : 'Correction rouverte')).catch(resync); };

  const cards = new Map();
  const mount = slot => {
    const make = () => editor({ slot, current: d.grid, versions: d.versions, resolve: resolveH, search: (search[slot.key] ||= { v: '' }), getAnswer: () => local[slot.key],
      onStatus: async status => {
        const ex = local[slot.key]; if (ex?.status === status) return;
        if (status !== 'traitee' && ex?.errorIds.length && !(await confirmDialog({ title: 'Retirer les erreurs ?', body: `Cette case porte ${ex.errorIds.length} erreur(s) : elles seront retirées.`, confirmLabel: 'Retirer', danger: true }))) return;
        local[slot.key] = nextAnswer(ex, slot, status, d.grid.version); rebuild(status); persist(ctx, st, slot, local[slot.key]); refreshHeader(); },
      onToggle: (id, on) => { const a = local[slot.key]; a.errorIds = on ? [...new Set([...a.errorIds, id])] : a.errorIds.filter(x => x !== id); a.at = null; node._chips?.(); persist(ctx, st, slot, a); refreshHeader(); },
      onClear: () => { delete local[slot.key]; rebuild(); persist(ctx, st, slot, null); refreshHeader(); } });
    let node = make();
    const rebuild = focusStatus => { const fresh = make(); node.replaceWith(fresh); node = fresh; cards.set(slot.key, node); if (focusStatus) node.querySelector(`[data-status="${focusStatus}"]`)?.focus(); };
    cards.set(slot.key, node); return h('div', { class: 'slot-host' }, node, null) && node;
  };
  const exBlocks = d.grid.exercises.map((ex, i) => h('div', { class: 'panel ex' },
    h('h3', { dir: 'auto' }, ex.title, h('span', { class: 'muted' }, ` — ${ex.points} pt`)), ex.statement ? h('p', { class: 'stmt', dir: 'auto' }, ex.statement) : null,
    ex.questions.map((q, j) => {
      const slots = d.slots.filter(s => s.questionId === q.id);
      return h('div', { class: 'qrow', dataset: { question: q.id } },
        h('div', { class: 'qhead' }, h('strong', {}, `${i + 1}.${j + 1} `), h('span', { dir: 'auto' }, q.label), h('span', { class: 'muted' }, q.points ? ` · ${q.points} pt` : ''), q.toVerify ? h('span', { class: 'badge verify', title: q.verifyNote }, 'À vérifier') : null),
        q.statement ? h('p', { class: 'stmt', dir: 'auto' }, q.statement) : null,
        q.subQuestions.length ? h('div', { class: 'row' }, h('span', { class: 'muted small' }, 'Toutes les sous-questions :'),
          ['non_traitee', 'non_evaluee'].map(k => h('button', { class: 'btn small', type: 'button', dataset: { bulk: k, question: q.id }, onclick: async () => {
            const withErr = slots.filter(s => local[s.key]?.errorIds.length).length;
            if (withErr && !(await confirmDialog({ title: 'Retirer les erreurs ?', body: `${withErr} sous-question(s) portent des erreurs qui seront retirées.`, confirmLabel: 'Continuer', danger: true }))) return;
            const items = slots.map(s => { local[s.key] = nextAnswer(local[s.key], s, k, d.grid.version); return { questionId: s.questionId, subQuestionId: s.subQuestionId, status: k, errorIds: [], gridVersion: local[s.key].gridVersion === d.grid.version ? undefined : local[s.key].gridVersion }; });
            slots.forEach(s => { const n = cards.get(s.key); n?.replaceWith(mountFresh(s)); }); refreshHeader();
            trackSave(enqueue(`${examId}:${st.studentId}`, () => S.setAnswers(examId, st.studentId, items))).catch(resync); } }, STATUS_LABEL[k])),
          ) : null,
        slots.map(s => h('div', { class: 'slotcard', dataset: { slot: s.key } }, q.subQuestions.length ? h('div', { class: 'srow-h' }, h('strong', {}, s.label.split(' › ')[1] + ') '), h('span', { dir: 'auto' }, s.subStatement || '')) : null, mount(s))));
    })));
  function mountFresh(s) { const host = document.createElement('div'); host.append(mount(s)); return host.firstChild; }
  // réponses sur des éléments qui n'existent plus dans la grille actuelle (conservées, jamais perdues)
  const live = new Set(d.slots.map(s => s.key));
  const orphans = Object.entries(local).filter(([k]) => !live.has(k));
  const orphanPanel = orphans.length ? h('div', { class: 'panel', id: 'orphans' }, h('h3', {}, 'Réponses d’anciennes versions sans équivalent dans la grille actuelle'),
    h('ul', {}, orphans.map(([k, a]) => { const g = d.versions.get(a.gridVersion); const q = g?.exercises.flatMap(x => x.questions).find(x => x.id === a.questionId); const sub = q?.subQuestions.find(s => s.id === a.subQuestionId);
      return h('li', { dataset: { key: k } }, `Version ${a.gridVersion} — ${q ? q.label : 'question retirée'}${sub ? ' › ' + sub.label : ''} : ${STATUS_LABEL[a.status]}`, a.errorIds.length ? ' — ' + a.errorIds.map(id => { const r = resolveH(a.gridVersion, id), l = errLabel(r, id); return `${l.code} ${l.title}`; }).join(' ; ') : ''); }))) : null;

  const jump = h('input', { type: 'text', inputmode: 'numeric', id: 'jump', 'aria-label': "Aller au numéro", placeholder: 'N°', class: 'num' });
  const nb = (s, label, id) => h('button', { class: 'btn', id, type: 'button', disabled: !s, onclick: () => s && goto(examId, s.number) }, label);
  refreshHeader();
  const root = h('section', { dataset: { live: '1' }, id: 'student-view' }, ...header(d), nav(examId, ''),
    h('div', { class: 'panel stu-head' }, h('div', { class: 'row between' }, h('h3', {}, 'Élève n° ', head.number), h('div', {}, h('span', { class: 'badge presence', id: 'stu-presence' }, 'Présent'), ' ', head.status)), head.progress),
    h('div', { class: 'row stu-nav' }, nb(prev, `← n° ${prev?.number ?? ''}`.trim(), 'btn-prev'), nb(next, `n° ${next?.number ?? ''} →`.trim(), 'btn-next'),
      h('form', { class: 'row', onsubmit: e => { e.preventDefault(); const n = Number(jump.value.trim()); if (!d.students.some(s => s.number === n)) return fail(new Error(`Le n° ${jump.value} n’est pas dans la liste de correction (absent ou inexistant).`)); goto(examId, n); } }, jump, h('button', { class: 'btn', type: 'submit', id: 'btn-jump' }, 'Aller')),
      h('a', { class: 'btn', id: 'btn-list', href: `#/correction/${encodeURIComponent(examId)}`, onclick: e => { e.preventDefault(); flushWrites().then(() => { location.hash = `#/correction/${encodeURIComponent(examId)}`; }); } }, 'Liste de correction'), btnFinish),
    d.slots.length ? exBlocks : h('p', { class: 'warn' }, 'La grille ne contient aucune question.'), orphanPanel);
  return root;
}

/* ---------- Tableau collectif ---------- */
async function viewTable(examId) {
  const d = await S.correctionData(examId); const resolve = A.makeResolver(d.versions, d.grid); const ctx = { examId, current: d.grid };
  const filter = { ex: '' };
  const stu = d.students; stu.forEach(s => { s.stored = s.storedStatus; });
  const cellText = (a, st) => { if (!a) return '·'; if (a.status === 'non_traitee') return 'NT'; if (a.status === 'non_evaluee') return 'NE'; if (!a.errorIds.length) return '✓';
    const codes = a.errorIds.map(id => errLabel(resolve(a.gridVersion, id), id).code); return codes.slice(0, 3).join(' ') + (codes.length > 3 ? ` +${codes.length - 3}` : ''); };
  const aria = (st, s, a) => `Élève ${st.number}, ${s.ref}, ${a ? STATUS_LABEL[a.status] : 'non corrigée'}${a?.errorIds.length ? ', erreurs ' + a.errorIds.map(id => errLabel(resolve(a.gridVersion, id), id).code).join(' ') : ''}`;
  const cellBtn = (st, s) => { const a = st.answers[s.key];
    return h('button', { type: 'button', class: 'cell s-' + (a?.status || 'none') + (a?.gridVersion && a.gridVersion !== d.grid.version ? ' oldv' : ''), dataset: { number: st.number, slot: s.key, state: a?.status || 'none' }, 'aria-label': aria(st, s, a), onclick: () => openCell(st, s) }, cellText(a, st)); };
  const rowHead = st => { const p = A.studentProgress(d.slots, st.answers); return h('th', { class: 'sticky-col', scope: 'row' }, h('a', { href: `#/correction/${encodeURIComponent(examId)}/eleve/${st.number}`, onclick: e => { e.preventDefault(); goto(examId, st.number); } }, st.number), h('span', { class: 'mini', dataset: { prog: st.number } }, ` ${p.repondues}/${p.total}`)); };
  const refreshCell = (st, s) => { const old = document.querySelector(`.cell[data-number="${st.number}"][data-slot="${CSS.escape(s.key)}"]`); old?.replaceWith(cellBtn(st, s));
    const pr = document.querySelector(`[data-prog="${st.number}"]`); if (pr) { const p = A.studentProgress(d.slots, st.answers); pr.textContent = ` ${p.repondues}/${p.total}`; } };
  function openCell(st, s) {
    let draft = st.answers[s.key] ? structuredClone(st.answers[s.key]) : null; const search = {};
    const dlg = h('dialog', { class: 'dlg wide', id: 'cell-dialog' }); let ed;
    const si = stu.findIndex(x => x.number === st.number), nextSt = stu[si + 1];
    const build = () => { const fresh = editor({ slot: s, current: d.grid, versions: d.versions, resolve, search, getAnswer: () => draft,
      onStatus: status => { draft = nextAnswer(draft, s, status, d.grid.version); const f = build(); ed.replaceWith(f); ed = f; ed.querySelector(`[data-status="${status}"]`)?.focus(); validate(); },
      onToggle: (id, on) => { draft.errorIds = on ? [...new Set([...draft.errorIds, id])] : draft.errorIds.filter(x => x !== id); ed._chips?.(); },
      onClear: () => { persistCell(null); dlg.close('ok'); } }); return fresh; };
    ed = build();
    const persistCell = answer => { if (answer) st.answers[s.key] = answer; else delete st.answers[s.key]; st.stored = A.deriveStatus(st.stored, st.answers, d.slots); refreshCell(st, s); persist(ctx, st, s, answer); };
    const ok = h('button', { class: 'btn primary', id: 'cell-ok', type: 'button', onclick: () => { if (!draft) return; persistCell(draft); dlg.close('ok'); } }, 'Valider');
    const nxt = h('button', { class: 'btn primary', id: 'cell-next', type: 'button', disabled: !nextSt, onclick: () => { if (!draft) return; persistCell(draft); dlg.close('ok'); if (nextSt) setTimeout(() => openCell(nextSt, s), 0); } }, nextSt ? `Valider et élève n° ${nextSt.number} ↓` : 'Dernier élève');
    const validate = () => { ok.disabled = !draft; nxt.disabled = !draft || !nextSt; };
    validate();
    dlg.append(h('h3', {}, `Élève n° ${st.number} — ${s.ref} `, h('span', { class: 'muted', dir: 'auto' }, s.label)), h('p', { class: 'stmt', dir: 'auto' }, s.statement || ''), ed,
      h('div', { class: 'row end' }, h('button', { class: 'btn', id: 'cell-cancel', type: 'button', onclick: () => dlg.close('cancel') }, 'Annuler'), ok, nxt));
    dlg.addEventListener('close', () => dlg.remove()); document.body.append(dlg); dlg.showModal();
  }
  const visible = () => d.grid.exercises.filter(x => !filter.ex || x.id === filter.ex);
  const table = () => { const exs = visible(); const slots = d.slots.filter(s => exs.some(x => x.id === s.exerciseId));
    return h('table', { id: 'mtx', class: 'mtx' },
      h('thead', {}, h('tr', {}, h('th', { class: 'corner sticky-col', rowspan: 2 }, 'N°'), exs.map((x, i) => h('th', { class: 'exh', colspan: Math.max(1, slots.filter(s => s.exerciseId === x.id).length), dir: 'auto', title: x.title }, x.title.length > 28 ? x.title.slice(0, 26) + '…' : x.title))),
        h('tr', {}, slots.map(s => h('th', { class: 'colh', title: s.statement || s.label, dataset: { slot: s.key } }, s.ref)))),
      h('tbody', {}, stu.map(st => h('tr', { dataset: { number: st.number } }, rowHead(st), slots.map(s => h('td', {}, cellBtn(st, s)))))));
  };
  const wrap = h('div', { class: 'tablewrap tall', id: 'mtx-wrap', tabindex: 0, 'aria-label': 'Tableau de correction' }, table());
  const exSel = h('select', { id: 't-ex', 'aria-label': 'Filtrer par exercice', onchange: e => { filter.ex = e.target.value; wrap.replaceChildren(table()); } }, h('option', { value: '' }, 'Tous les exercices'), d.grid.exercises.map(x => h('option', { value: x.id }, x.title)));
  return h('section', { dataset: { live: '1' }, id: 'table-view' }, ...header(d), nav(examId, 'tableau'),
    h('div', { class: 'row' }, exSel,
      h('button', { class: 'btn small', id: 'btn-csv', onclick: () => { downloadBlob(`correction-${d.exam.title.replace(/[^\p{L}\p{N}]+/gu, '-')}.csv`, new Blob([A.matrixCsv({ students: stu, slots: d.slots, grid: d.grid, versions: d.versions })], { type: 'text/csv;charset=utf-8' })); toast('Matrice exportée (numéros uniquement)'); } }, 'Exporter la matrice (CSV)')),
    h('p', { class: 'muted small' }, '· non corrigée   ✓ traitée sans erreur   codes = erreurs attribuées   NT non traitée   NE non évaluée. Touchez une case pour la corriger.'),
    d.slots.length ? wrap : h('p', { class: 'warn' }, 'La grille ne contient aucune question.'));
}

/* ---------- Synthèse diagnostique ---------- */
async function viewSynthesis(examId) {
  const d = await S.correctionData(examId); const r = A.synthesize({ grid: d.grid, versions: d.versions, students: d.students, absentCount: d.absentCount, slots: d.slots });
  const tbl = (id, heads, rows, cls = '') => h('div', { class: 'tablewrap' }, h('table', { id, class: cls }, h('thead', {}, h('tr', {}, heads.map(t => h('th', {}, t)))), h('tbody', {}, rows)));
  const qf = { v: '' };
  const errTable = () => tbl('syn-errors', ['Code', 'Intitulé', 'Question', 'Qualification', 'Élèves concernés', '% des réponses traitées', 'Occurrences'],
    r.errRows.filter(e => !qf.v || e.qualification === qf.v).map(e => h('tr', { dataset: { code: e.code, students: e.students, q: e.qualification } },
      h('td', {}, e.code), h('td', { dir: 'auto' }, e.title, e.removed ? h('span', { class: 'badge verify' }, 'retirée de la grille actuelle') : null, e.mergedFrom.length ? h('span', { class: 'badge' }, 'fusion : ' + e.mergedFrom.join(', ')) : null),
      h('td', {}, e.questionRef ? `${e.questionRef} ${e.questionLabel}` : '—'), h('td', {}, h('span', { class: 'badge q-' + e.qualification }, QUAL_SHORT[e.qualification])), h('td', { class: 'n' }, `${e.students}/${e.denominator}`), h('td', { class: 'n' }, fmtPct(e.pct)), h('td', { class: 'n' }, e.occurrences))));
  const errHost = h('div', { id: 'syn-errors-host' }, errTable());
  const g = r.general;
  return h('section', { id: 'synthesis-view' }, ...header(d), nav(examId, 'synthese'),
    h('details', { class: 'panel', id: 'definitions' }, h('summary', {}, 'Définitions des indicateurs'), h('ul', { class: 'small' },
      h('li', {}, h('strong', {}, 'Élèves concernés par une erreur'), ' : élèves présents chez qui cette erreur a été cochée au moins une fois.'),
      h('li', {}, h('strong', {}, '% des réponses traitées'), ' : élèves concernés ÷ élèves présents ayant traité la case (erreur liée à une sous-question) ou au moins une case de la question (erreur liée à la question entière). C’est une fréquence d’erreur, pas un taux de maîtrise.'),
      h('li', {}, h('strong', {}, 'Compétence : taux d’élèves concernés'), ' : élèves ayant au moins une erreur rattachée à la compétence ÷ élèves ayant traité au moins une question qui l’évalue.'),
      h('li', {}, h('strong', {}, 'Réponses traitées sans erreur'), ' : aucune erreur de la banque cochée. Ce n’est pas une preuve de réussite.'),
      h('li', {}, h('strong', {}, 'Taux de maîtrise'), ' : non calculé, car aucun critère de réussite (barème par question) n’est enregistré.'),
      h('li', {}, 'Les élèves absents sont exclus de tous les calculs ; les réponses sont lues avec la version de grille utilisée à la correction.'))),
    h('div', { class: 'panel' }, h('h3', {}, 'Synthèse générale'), h('ul', { id: 'syn-general', class: 'kv' },
      [['Effectif total', g.total, 'total'], ['Élèves présents', g.presents, 'presents'], ['Élèves absents', g.absents, 'absents'], ['Corrections non commencées', g.non_evalue, 'non_evalue'], ['Corrections en cours', g.en_cours, 'en_cours'], ['Corrections terminées', g.termine, 'termine']]
        .map(([l, v, k]) => h('li', { dataset: { k } }, h('span', {}, l), h('strong', {}, v))))),
    h('div', { class: 'panel' }, h('h3', {}, 'Difficultés collectives : les plus fréquentes'), h('div', { id: 'syn-top' },
      r.topErrors.length ? h('ol', {}, r.topErrors.map(e => h('li', { dataset: { code: e.code } }, `${e.code} — `, h('span', { dir: 'auto' }, e.title), ` : ${e.students} élève(s)${e.pct !== null ? ' (' + fmtPct(e.pct) + ' des réponses traitées)' : ''}`))) : h('p', { class: 'muted' }, 'Aucune erreur attribuée pour le moment.'),
      h('p', { class: 'small' }, h('strong', {}, 'Questions à travailler : '), r.questionsToWork.length ? r.questionsToWork.map(q => `${q.label} (${q.withError}/${q.treated}, ${fmtPct(q.pct)})`).join(' ; ') : '—'),
      h('p', { class: 'small' }, h('strong', {}, 'Compétences à travailler : '), r.competencesToWork.length ? r.competencesToWork.map(c => `${c.name} (${c.concerned}/${c.treated}, ${fmtPct(c.rate)})`).join(' ; ') : '—'))),
    h('div', { class: 'panel' }, h('h3', {}, 'Par question'), tbl('syn-slots', ['Question', 'Traitées', 'Non traitées', 'Non évaluées', 'Sans réponse', 'Élèves avec erreur', '% avec erreur', 'Erreurs attribuées', 'Erreurs distinctes'],
      r.slotRows.map(s => h('tr', { dataset: { slot: s.key } }, h('td', { dir: 'auto' }, `${s.ref} ${s.label}`), h('td', { class: 'n' }, s.traitee), h('td', { class: 'n' }, s.non_traitee), h('td', { class: 'n' }, s.non_evaluee), h('td', { class: 'n' }, s.sans), h('td', { class: 'n' }, s.withError), h('td', { class: 'n' }, fmtPct(s.pctWithError)), h('td', { class: 'n' }, s.occurrences), h('td', { class: 'n' }, s.distinctErrors))))),
    h('div', { class: 'panel' }, h('h3', {}, 'Par erreur (classées par fréquence)'),
      h('p', { class: 'small', id: 'syn-qual' }, `Occurrences : ponctuelles ${r.byQual.ponctuelle} · difficultés de maîtrise ${r.byQual.difficulte_maitrise} · à confirmer ${r.byQual.a_confirmer}`),
      h('select', { id: 'syn-qf', 'aria-label': 'Filtrer par qualification', onchange: e => { qf.v = e.target.value; errHost.replaceChildren(errTable()); } }, h('option', { value: '' }, 'Toutes qualifications'), Object.entries(QUAL_SHORT).map(([k, l]) => h('option', { value: k }, l))), errHost),
    h('div', { class: 'panel' }, h('h3', {}, 'Par compétence'), r.compRows.length ? tbl('syn-comps', ['Compétence', 'Questions', 'Élèves ayant traité', 'Élèves concernés', 'Taux d’élèves concernés', 'dont difficulté de maîtrise', 'Erreurs attribuées', 'Traitées sans erreur', 'Taux de maîtrise'],
      r.compRows.map(c => h('tr', { dataset: { comp: c.name } }, h('td', { dir: 'auto' }, c.name), h('td', {}, c.questions.join(', ') || '—'), h('td', { class: 'n' }, c.treated), h('td', { class: 'n' }, c.concerned), h('td', { class: 'n' }, fmtPct(c.rate)), h('td', { class: 'n' }, c.difficulty), h('td', { class: 'n' }, c.occurrences), h('td', { class: 'n' }, c.clean), h('td', { class: 'muted' }, 'non calculé')))) : h('p', { class: 'muted' }, 'Aucune compétence dans cette grille.')));
}

/** Point d'entrée des routes #/correction/:examId[/tableau|/synthese|/eleve/:numéro] */
export async function viewCorrection(examId, mode, arg) {
  if (mode === 'tableau') return viewTable(examId);
  if (mode === 'synthese') return viewSynthesis(examId);
  if (mode === 'eleve') return viewStudent(examId, Number(arg));
  return viewProgress(examId);
}
