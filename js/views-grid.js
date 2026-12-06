// Écrans de la grille diagnostique (LOT 2). N'importe ni roster.js ni identities.js : aucun nom ici.
import { h, downloadBlob } from './util.js';
import * as G from './grid.js';
import * as S from './store.js';
import { toast, fail, confirmDialog, formDialog } from './ui.js';

const filters = { exercise: '', question: '', qualification: '', text: '' }; // conservés entre deux rendus
const selected = new Set();
const TABS = [['structure', 'Structure'], ['competences', 'Compétences'], ['erreurs', "Banque d'erreurs"], ['versions', 'Versions']];
const run = p => p.catch(fail);
const qualBadge = q => h('span', { class: 'badge q-' + q }, G.QUALIF_LABELS[q]);

export async function viewGrid(examId, tab = 'structure') {
  const exam = await S.getExam(examId); if (!exam) return h('p', {}, 'Contrôle introuvable.');
  const g = await G.getCurrentGrid(examId), c = G.counts(g), warns = G.validateGrid(g);
  const ctx = { examId, g };
  return h('section', { id: 'grid-view' },
    h('p', {}, h('a', { href: '#/controle/' + encodeURIComponent(examId) }, '← Contrôle')),
    h('h2', { dir: 'auto' }, 'Grille : ', exam.title),
    h('p', { class: 'summary', id: 'grid-summary', dataset: { version: g.version } },
      `Version ${g.version} · ${c.exercises} exercice(s) · ${c.questions} question(s) · ${c.subQuestions} sous-question(s) · ${c.competences} compétence(s) · ${c.errors} erreur(s) · ${c.points} pt`),
    g.lockedAt ? h('p', { class: 'warn', id: 'lock-note' }, `Version ${g.version} figée (utilisée pour des corrections). Toute modification créera automatiquement la version ${g.version + 1} ; la version ${g.version} et les corrections restent intactes.`) : null,
    warns.length ? h('details', { class: 'panel', id: 'warnings' }, h('summary', {}, `Points d'attention (${warns.length})`), h('ul', {}, warns.map(w => h('li', { class: w.level }, w.text)))) : null,
    h('div', { class: 'row' },
      h('button', { class: 'btn small', id: 'btn-export-grid', onclick: () => run((async () => { const t = await G.exportTemplate(examId); downloadBlob(`modele-grille-${exam.title.replace(/[^\p{L}\p{N}]+/gu, '-')}.json`, new Blob([JSON.stringify(t, null, 1)], { type: 'application/json' })); toast('Modèle exporté'); })()) }, 'Exporter le modèle de grille')),
    h('nav', { class: 'tabs', 'aria-label': 'Sections de la grille' }, TABS.map(([k, l]) => h('a', { href: `#/grille/${encodeURIComponent(examId)}/${k}`, class: k === tab ? 'active' : '', id: 'tab-' + k }, l))),
    tab === 'competences' ? tabCompetences(ctx) : tab === 'erreurs' ? tabErrors(ctx) : tab === 'versions' ? await tabVersions(ctx) : tabStructure(ctx));
}

/* ---------- Structure ---------- */
const arrows = (up, down) => [h('button', { class: 'btn small', 'aria-label': 'Monter', onclick: up }, '↑'), h('button', { class: 'btn small', 'aria-label': 'Descendre', onclick: down }, '↓')];
function tabStructure({ examId, g }) {
  const compOpts = g.competences.map(c => ({ value: c.id, label: c.name }));
  const qForm = (q = {}) => [
    { name: 'label', label: 'Libellé court (ex. A, Q1)', value: q.label ?? '', required: true },
    { name: 'statement', label: 'Énoncé', type: 'textarea', value: q.statement ?? '' },
    { name: 'points', label: 'Points', value: q.points ?? '', hint: 'Décimaux acceptés (ex. 0,5)' },
    ...(compOpts.length ? [{ name: 'competenceIds', label: 'Compétences évaluées', type: 'multicheck', options: compOpts, value: q.competenceIds || [] }] : []),
    { name: 'toVerify', label: 'Marquer « à vérifier » (contenu douteux)', type: 'checkbox', value: q.toVerify }, { name: 'verifyNote', label: 'Note de vérification', value: q.verifyNote ?? '' }];
  return h('div', { id: 'structure' },
    h('div', { class: 'row' }, h('button', { class: 'btn primary', id: 'btn-add-exercise', onclick: () => run((async () => {
      const v = await formDialog({ title: 'Nouvel exercice', fields: [{ name: 'title', label: 'Titre', value: `Exercice ${g.exercises.length + 1}`, required: true }, { name: 'points', label: 'Points (total annoncé)' }, { name: 'statement', label: 'Énoncé commun (facultatif)', type: 'textarea' }] });
      if (v) await G.addExercise(examId, v); })()) }, 'Ajouter un exercice')),
    g.exercises.length ? null : h('p', { class: 'muted' }, 'Grille vide : ajoutez un exercice, puis des questions, des compétences et des erreurs anticipées.'),
    g.exercises.map((ex, i) => h('div', { class: 'panel ex', dataset: { exercise: ex.id } },
      h('div', { class: 'row between' }, h('h3', { dir: 'auto' }, ex.title, h('span', { class: 'muted' }, ` — ${ex.points} pt`)),
        h('div', { class: 'row' }, ...arrows(() => run(G.moveExercise(examId, ex.id, -1)), () => run(G.moveExercise(examId, ex.id, 1)),),
          h('button', { class: 'btn small', onclick: () => run((async () => { const v = await formDialog({ title: "Modifier l'exercice", fields: [{ name: 'title', label: 'Titre', value: ex.title, required: true }, { name: 'points', label: 'Points', value: ex.points }, { name: 'statement', label: 'Énoncé commun', type: 'textarea', value: ex.statement }] }); if (v) await G.updateExercise(examId, ex.id, v); })()) }, 'Modifier'),
          h('button', { class: 'btn small danger', onclick: () => run((async () => { const n = g.errors.filter(e => ex.questions.some(q => q.id === e.questionId)).length; if (await confirmDialog({ title: "Supprimer l'exercice ?", danger: true, confirmLabel: 'Supprimer', body: `« ${ex.title} », ses ${ex.questions.length} question(s) et ${n} erreur(s) associée(s) seront retirés de la grille courante. ${g.lockedAt ? 'La version actuelle (figée) reste consultable dans l’historique.' : ''}` })) await G.removeExercise(examId, ex.id); })()) }, 'Supprimer'))),
      ex.statement ? h('p', { class: 'stmt', dir: 'auto' }, ex.statement) : null,
      ex.questions.map((q, j) => h('div', { class: 'qrow', dataset: { question: q.id } },
        h('div', { class: 'row between' },
          h('div', { class: 'qhead' }, h('strong', {}, `${i + 1}.${j + 1} `), h('span', { dir: 'auto' }, q.label), h('span', { class: 'muted' }, ` · ${q.points} pt · ${g.errors.filter(e => e.questionId === q.id).length} erreur(s)`),
            q.toVerify ? h('span', { class: 'badge verify', title: q.verifyNote }, 'À vérifier') : null,
            q.competenceIds.length ? h('span', { class: 'muted small' }, ' · ' + q.competenceIds.map(id => g.competences.find(c => c.id === id)?.name).filter(Boolean).join(', ')) : null),
          h('div', { class: 'row' }, ...arrows(() => run(G.moveQuestion(examId, q.id, -1)), () => run(G.moveQuestion(examId, q.id, 1))),
            h('button', { class: 'btn small', onclick: () => run((async () => { const v = await formDialog({ title: 'Modifier la question', fields: qForm(q) }); if (v) await G.updateQuestion(examId, q.id, v); })()) }, 'Modifier'),
            h('button', { class: 'btn small', onclick: () => run((async () => { const v = await formDialog({ title: 'Nouvelle sous-question', fields: [{ name: 'label', label: 'Libellé (ex. a)', value: String.fromCharCode(97 + q.subQuestions.length), required: true }, { name: 'statement', label: 'Énoncé', type: 'textarea' }] }); if (v) await G.addSubQuestion(examId, q.id, v); })()) }, '+ sous-question'),
            h('button', { class: 'btn small danger', onclick: () => run((async () => { const n = g.errors.filter(e => e.questionId === q.id).length; if (await confirmDialog({ title: 'Supprimer la question ?', danger: true, confirmLabel: 'Supprimer', body: `La question « ${q.label} » et ${n} erreur(s) associée(s) seront retirées de la grille courante.` })) await G.removeQuestion(examId, q.id); })()) }, 'Supprimer'))),
        q.statement ? h('p', { class: 'stmt', dir: 'auto' }, q.statement) : null,
        q.subQuestions.map(s => h('div', { class: 'srow row between', dataset: { sub: s.id } },
          h('span', { dir: 'auto' }, h('strong', {}, s.label + ') '), s.statement, s.toVerify ? h('span', { class: 'badge verify', title: s.verifyNote }, 'À vérifier') : null),
          h('div', { class: 'row' }, ...arrows(() => run(G.moveSubQuestion(examId, q.id, s.id, -1)), () => run(G.moveSubQuestion(examId, q.id, s.id, 1))),
            h('button', { class: 'btn small', onclick: () => run((async () => { const v = await formDialog({ title: 'Modifier la sous-question', fields: [{ name: 'label', label: 'Libellé', value: s.label, required: true }, { name: 'statement', label: 'Énoncé', type: 'textarea', value: s.statement }, { name: 'toVerify', label: 'À vérifier', type: 'checkbox', value: s.toVerify }, { name: 'verifyNote', label: 'Note de vérification', value: s.verifyNote }] }); if (v) await G.updateSubQuestion(examId, q.id, s.id, v); })()) }, 'Modifier'),
            h('button', { class: 'btn small danger', onclick: () => run(G.removeSubQuestion(examId, q.id, s.id)) }, 'Supprimer')))))),
      h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: () => run((async () => { const v = await formDialog({ title: 'Nouvelle question', fields: qForm({ label: `Q${ex.questions.length + 1}` }) }); if (v) await G.addQuestion(examId, ex.id, v); })()) }, '+ Ajouter une question')))));
}

/* ---------- Compétences ---------- */
function tabCompetences({ examId, g }) {
  const cForm = c => [{ name: 'name', label: 'Intitulé de la compétence', value: c?.name ?? '', required: true }, { name: 'code', label: 'Code (facultatif)', value: c?.code ?? '' }, { name: 'description', label: 'Description', type: 'textarea', value: c?.description ?? '' }];
  return h('div', { id: 'competences' },
    h('div', { class: 'row' }, h('button', { class: 'btn primary', id: 'btn-add-competence', onclick: () => run((async () => { const v = await formDialog({ title: 'Nouvelle compétence', fields: cForm() }); if (v) await G.addCompetence(examId, v); })()) }, 'Ajouter une compétence')),
    g.competences.length ? h('ul', { class: 'cards' }, g.competences.map(c => h('li', { class: 'card', dataset: { competence: c.id } },
      h('div', { class: 'card-main' }, h('strong', { dir: 'auto' }, c.name, c.code ? ` (${c.code})` : ''),
        h('span', { class: 'muted' }, `${g.exercises.flatMap(x => x.questions).filter(q => q.competenceIds.includes(c.id)).length} question(s) · ${g.errors.filter(e => e.competenceId === c.id).length} erreur(s)`)),
      ...arrows(() => run(G.moveCompetence(examId, c.id, -1)), () => run(G.moveCompetence(examId, c.id, 1))),
      h('button', { class: 'btn small', onclick: () => run((async () => { const v = await formDialog({ title: 'Modifier la compétence', fields: cForm(c) }); if (v) await G.updateCompetence(examId, c.id, v); })()) }, 'Modifier'),
      h('button', { class: 'btn small danger', onclick: () => run((async () => { if (await confirmDialog({ title: 'Supprimer la compétence ?', danger: true, confirmLabel: 'Supprimer', body: 'Les erreurs et questions associées sont conservées, simplement détachées de cette compétence.' })) await G.removeCompetence(examId, c.id); })()) }, 'Supprimer'))))
      : h('p', { class: 'muted' }, 'Aucune compétence : le nombre est libre (zéro, trois, treize…).'));
}

/* ---------- Banque d'erreurs ---------- */
function errorFields(g, e = {}) {
  const qs = g.exercises.flatMap((x, i) => x.questions.map((q, j) => ({ value: q.id, label: `${i + 1}.${j + 1} ${q.label} — ${q.statement.slice(0, 40)}` })));
  const subs = [{ value: '', label: '(toute la question)' }, ...g.exercises.flatMap(x => x.questions.flatMap(q => q.subQuestions.map(s => ({ value: s.id, label: `${q.label} › ${s.label}` }))))];
  return [
    { name: 'code', label: 'Code', value: e.code ?? '', hint: 'Facultatif ; modifiable. Le code n’est pas l’identifiant.' },
    { name: 'title', label: 'Intitulé', value: e.title ?? '', required: true },
    { name: 'description', label: 'Description', type: 'textarea', value: e.description ?? '' },
    { name: 'questionId', label: 'Question associée', type: 'select', options: qs, value: e.questionId ?? qs[0]?.value, required: true },
    { name: 'subQuestionId', label: 'Sous-question (facultatif)', type: 'select', options: subs, value: e.subQuestionId ?? '' },
    { name: 'competenceId', label: 'Compétence associée', type: 'select', options: [{ value: '', label: '(aucune)' }, ...g.competences.map(c => ({ value: c.id, label: c.name }))], value: e.competenceId ?? '' },
    { name: 'domain', label: 'Domaine pédagogique', value: e.domain ?? '' },
    { name: 'qualification', label: 'Qualification', type: 'select', options: Object.entries(G.QUALIF_LABELS).map(([value, label]) => ({ value, label })), value: e.qualification ?? 'a_confirmer' },
    { name: 'interpretation', label: 'Interprétation (facultatif)', type: 'textarea', value: e.interpretation ?? '' },
    { name: 'remediation', label: 'Proposition de remédiation (facultatif)', type: 'textarea', value: e.remediation ?? '' }];
}
function tabErrors({ examId, g }) {
  const qOf = id => g.exercises.flatMap(x => x.questions).find(q => q.id === id);
  const exOfQ = id => g.exercises.find(x => x.questions.some(q => q.id === id));
  let list = g.errors.filter(e => (!filters.exercise || exOfQ(e.questionId)?.id === filters.exercise) && (!filters.question || e.questionId === filters.question) && (!filters.qualification || e.qualification === filters.qualification)
    && (!filters.text || `${e.code} ${e.title} ${e.description} ${e.domain}`.toLowerCase().includes(filters.text.toLowerCase())));
  for (const id of [...selected]) if (!g.errors.some(e => e.id === id)) selected.delete(id);
  const sel = () => [...selected];
  const setF = (k, v) => { filters[k] = v; if (k === 'exercise') filters.question = ''; document.dispatchEvent(new CustomEvent('rerender')); };
  const fileInput = h('input', { type: 'file', id: 'file-errors-csv', accept: '.csv,.txt', class: 'sr-only', onchange: e => run((async () => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    const r = await G.importErrorsCsv(examId, await f.text()); toast(`${r.added} erreur(s) importée(s)` + (r.rejected.length ? `, ${r.rejected.length} rejetée(s) : ${r.rejected.slice(0, 2).map(x => `ligne ${x.line} (${x.reason})`).join(' ; ')}` : ''), r.rejected.length ? 'err' : 'ok'); })()) });
  const bulk = (q) => h('button', { class: 'btn small', disabled: !selected.size, dataset: { bulk: q }, onclick: () => run(G.qualifyErrors(examId, sel(), q)) }, '→ ' + G.QUALIF_LABELS[q]);
  return h('div', { id: 'errors' },
    h('div', { class: 'row' },
      h('button', { class: 'btn primary', id: 'btn-add-error', disabled: !g.exercises.some(x => x.questions.length), onclick: () => run((async () => { const v = await formDialog({ title: 'Nouvelle erreur anticipée', fields: errorFields(g) }); if (v) await G.addError(examId, { ...v, origin: 'anticipee' }); })()) }, 'Ajouter une erreur'),
      h('label', { class: 'btn small', for: 'file-errors-csv', id: 'lbl-errors-csv', tabindex: 0 }, 'Importer un CSV'), fileInput),
    h('p', { class: 'muted small' }, 'CSV : code ; intitulé ; description ; question (ex. 2.1 ou libellé) ; compétence ; domaine ; interpretation ; remediation ; qualification.'),
    h('div', { class: 'row filters' },
      h('select', { id: 'f-exercise', 'aria-label': 'Filtrer par exercice', onchange: e => setF('exercise', e.target.value) }, h('option', { value: '' }, 'Tous les exercices'), g.exercises.map((x, i) => h('option', { value: x.id, selected: filters.exercise === x.id }, `${i + 1}. ${x.title}`))),
      h('select', { id: 'f-question', 'aria-label': 'Filtrer par question', onchange: e => setF('question', e.target.value) }, h('option', { value: '' }, 'Toutes les questions'), g.exercises.filter(x => !filters.exercise || x.id === filters.exercise).flatMap((x, i) => x.questions.map(q => h('option', { value: q.id, selected: filters.question === q.id }, `${q.label} — ${q.statement.slice(0, 30)}`)))),
      h('select', { id: 'f-qual', 'aria-label': 'Filtrer par qualification', onchange: e => setF('qualification', e.target.value) }, h('option', { value: '' }, 'Toutes qualifications'), Object.entries(G.QUALIF_LABELS).map(([k, l]) => h('option', { value: k, selected: filters.qualification === k }, l))),
      h('input', { type: 'text', id: 'f-text', placeholder: 'Rechercher…', 'aria-label': 'Rechercher', value: filters.text, onchange: e => setF('text', e.target.value) })),
    h('div', { class: 'row bulkbar' }, h('span', { id: 'sel-count' }, `${selected.size} sélectionnée(s)`), bulk('ponctuelle'), bulk('difficulte_maitrise'), bulk('a_confirmer'),
      h('button', { class: 'btn small', id: 'btn-merge', disabled: selected.size < 2, onclick: () => run((async () => {
        const items = g.errors.filter(e => selected.has(e.id));
        const v = await formDialog({ title: 'Fusionner les erreurs', intro: 'Les autres erreurs disparaissent de la grille ; les corrections qui les citaient restent valides (elles pointent vers l’erreur conservée).', submitLabel: 'Fusionner',
          fields: [{ name: 'keep', label: 'Erreur à conserver', type: 'select', value: items[0].id, options: items.map(e => ({ value: e.id, label: `${e.code} — ${e.title}` })) }] });
        if (v) { await G.mergeErrors(examId, v.keep, items.map(e => e.id)); selected.clear(); } })()) }, 'Fusionner'),
      h('button', { class: 'btn small', disabled: !selected.size, onclick: () => { selected.clear(); document.dispatchEvent(new CustomEvent('rerender')); } }, 'Tout désélectionner')),
    h('p', { class: 'muted', id: 'err-count' }, `${list.length} erreur(s) affichée(s) sur ${g.errors.length}`),
    h('div', { class: 'tablewrap' }, h('table', { id: 'errors-table' }, h('thead', {}, h('tr', {}, ['', 'Code', 'Intitulé', 'Question', 'Compétence', 'Qualification', ''].map(t => h('th', {}, t)))),
      h('tbody', {}, list.map(e => { const q = qOf(e.questionId); return h('tr', { dataset: { code: e.code, id: e.id } },
        h('td', {}, h('input', { type: 'checkbox', 'aria-label': 'Sélectionner ' + e.code, checked: selected.has(e.id), onchange: ev => { ev.target.checked ? selected.add(e.id) : selected.delete(e.id); document.dispatchEvent(new CustomEvent('rerender')); } })),
        h('td', {}, e.code), h('td', { dir: 'auto' }, e.title, e.placeholder ? h('span', { class: 'badge verify' }, 'à renseigner') : null, e.origin === 'imprevue' ? h('span', { class: 'badge' }, 'imprévue') : null),
        h('td', {}, `${G.refOf(g, e.questionId)}${q ? ' ' + q.label : ''}`), h('td', { dir: 'auto' }, g.competences.find(c => c.id === e.competenceId)?.name ?? '—'),
        h('td', {}, h('select', { class: 'qsel q-' + e.qualification, 'aria-label': 'Qualification ' + e.code, onchange: ev => run(G.qualifyErrors(examId, [e.id], ev.target.value)) }, Object.entries(G.QUALIF_LABELS).map(([k, l]) => h('option', { value: k, selected: e.qualification === k }, l))),
          e.suggestion ? h('div', { class: 'sugg' }, `Suggestion : ${G.QUALIF_LABELS[e.suggestion.qualification]} `, h('button', { class: 'btn small', onclick: () => run(G.acceptSuggestion(examId, e.id)) }, 'Valider'), h('button', { class: 'btn small', onclick: () => run(G.rejectSuggestion(examId, e.id)) }, 'Refuser')) : null),
        h('td', { class: 'actions' },
          h('button', { class: 'btn small', dataset: { act: 'edit' }, onclick: () => run((async () => { const v = await formDialog({ title: "Modifier l'erreur", fields: errorFields(g, e) }); if (v) await G.updateError(examId, e.id, v); })()) }, 'Modifier'),
          h('button', { class: 'btn small', onclick: () => run((async () => { const f = errorFields(g, e).filter(x => ['questionId', 'subQuestionId'].includes(x.name)); const v = await formDialog({ title: "Déplacer l'erreur", fields: f, submitLabel: 'Déplacer' }); if (v) await G.moveError(examId, e.id, v); })()) }, 'Déplacer'),
          h('button', { class: 'btn small danger', onclick: () => run((async () => { if (await confirmDialog({ title: "Supprimer l'erreur ?", danger: true, confirmLabel: 'Supprimer', body: `${e.code} — ${e.title}. ${g.lockedAt ? 'Les corrections déjà enregistrées gardent cette erreur (version figée conservée).' : ''}` })) await G.removeError(examId, e.id); })()) }, 'Supprimer'))); })))));
}

/* ---------- Versions ---------- */
async function tabVersions({ examId, g }) {
  const versions = await G.listVersions(examId);
  const byV = new Map((await Promise.all(versions.map(v => G.getGridVersion(examId, v.version)))).map(x => [x.version, x]));
  const fmt = d => new Date(d).toLocaleString('fr-FR');
  return h('div', { id: 'versions' },
    h('p', { class: 'muted' }, 'Une version est figée dès qu’une correction est enregistrée. Les versions figées ne sont jamais modifiées : une modification crée la version suivante.'),
    h('div', { class: 'row' }, h('button', { class: 'btn', id: 'btn-lock', disabled: !!g.lockedAt, onclick: () => run((async () => { if (await confirmDialog({ title: 'Figer la version ?', body: `La version ${g.version} sera figée ; la prochaine modification créera la version ${g.version + 1}.`, confirmLabel: 'Figer' })) { await G.lockCurrent(examId); toast('Version figée'); } })()) }, 'Figer la version courante')),
    versions.map(v => { const prev = v.parentVersion ? byV.get(v.parentVersion) : null; const d = prev ? G.diffGrids(prev, byV.get(v.version)) : null;
      return h('details', { class: 'panel', open: v.current, dataset: { version: v.version } }, h('summary', {}, `Version ${v.version}`, v.current ? ' (courante)' : '', v.lockedAt ? ' — figée' : ' — modifiable', ` · créée le ${fmt(v.createdAt)}`),
        h('p', { class: 'muted' }, `${v.counts.exercises} exercice(s), ${v.counts.questions} question(s), ${v.counts.competences} compétence(s), ${v.counts.errors} erreur(s)`),
        d ? h('p', {}, 'Par rapport à la version ', v.parentVersion, ' : ', ['questions', 'competences', 'errors'].map(k => `${k === 'errors' ? 'erreurs' : k === 'questions' ? 'questions' : 'compétences'} +${d[k].added.length} −${d[k].removed.length} ~${d[k].changed.length}`).join(' · ')) : null,
        h('ol', { class: 'log' }, v.changelog.map(c => h('li', {}, `${fmt(c.at)} — ${c.action}${c.detail ? ' : ' + c.detail : ''}`))));
    }));
}
