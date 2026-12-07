// Composants d'interface communs. Aucune donnée n'est injectée via innerHTML.
import { h } from './util.js';
const toastBox = () => document.getElementById('toasts');
export function toast(msg, kind = 'ok') { const t = h('div', { class: 'toast ' + kind, role: 'status' }, msg); toastBox().append(t); setTimeout(() => t.remove(), kind === 'err' ? 7000 : 3000); }
export const fail = e => { console.error(e); toast(e?.message || String(e), 'err'); };
export const nameCell = name => h('span', { class: 'name', dir: 'auto' }, name);

export function confirmDialog({ title, body, confirmLabel = 'Confirmer', danger = false, requireText = null }) {
  return new Promise(resolve => {
    const dlg = h('dialog', { class: 'dlg' });
    const input = requireText ? h('input', { type: 'text', 'aria-label': 'Confirmation', placeholder: `Tapez ${requireText}`, autocomplete: 'off' }) : null;
    const ok = h('button', { class: 'btn ' + (danger ? 'danger' : 'primary'), disabled: !!requireText, onclick: () => dlg.close('ok') }, confirmLabel);
    if (input) input.addEventListener('input', () => { ok.disabled = input.value.trim() !== requireText; });
    dlg.append(h('h3', {}, title), h('div', { class: 'dlg-body' }, body), input, h('div', { class: 'row end' }, h('button', { class: 'btn', onclick: () => dlg.close('cancel') }, 'Annuler'), ok));
    dlg.addEventListener('close', () => { resolve(dlg.returnValue === 'ok'); dlg.remove(); });
    document.body.append(dlg); dlg.showModal();
  });
}

/** Formulaire générique en boîte de dialogue. fields: {name,label,type:text|number|textarea|select|multicheck|checkbox,value,options:[{value,label}],required,hint} */
export function formDialog({ title, intro = null, fields, submitLabel = 'Enregistrer' }) {
  return new Promise(resolve => {
    const dlg = h('dialog', { class: 'dlg wide' });
    const ctrls = {};
    const rows = fields.map(f => {
      let c;
      if (f.type === 'textarea') c = h('textarea', { name: f.name, rows: 3, dir: 'auto', required: !!f.required }, f.value ?? '');
      else if (f.type === 'select') c = h('select', { name: f.name, required: !!f.required }, (f.options || []).map(o => h('option', { value: o.value, selected: o.value === (f.value ?? '') }, o.label)));
      else if (f.type === 'multicheck') { c = h('div', { class: 'multi' }, (f.options || []).map(o => h('label', { class: 'inline' }, h('input', { type: 'checkbox', value: o.value, checked: (f.value || []).includes(o.value) }), ' ', o.label))); }
      else if (f.type === 'checkbox') c = h('input', { type: 'checkbox', name: f.name, checked: !!f.value });
      else c = h('input', { type: f.type === 'number' ? 'text' : 'text', inputmode: f.type === 'number' ? 'decimal' : null, name: f.name, value: f.value ?? '', dir: 'auto', required: !!f.required, autocomplete: 'off' });
      ctrls[f.name] = c;
      return h('label', { class: f.type === 'checkbox' ? 'inline' : '' }, f.label, c, f.hint ? h('small', { class: 'muted' }, f.hint) : null);
    });
    const form = h('form', { method: 'dialog', onsubmit: e => { e.preventDefault(); dlg.returnValue = 'ok'; dlg.close('ok'); } },
      h('h3', {}, title), intro ? h('p', { class: 'muted' }, intro) : null, rows,
      h('div', { class: 'row end' }, h('button', { class: 'btn', type: 'button', onclick: () => dlg.close('cancel') }, 'Annuler'), h('button', { class: 'btn primary', type: 'submit' }, submitLabel)));
    dlg.append(form);
    dlg.addEventListener('close', () => {
      if (dlg.returnValue !== 'ok') resolve(null);
      else { const v = {}; for (const f of fields) { const c = ctrls[f.name]; v[f.name] = f.type === 'multicheck' ? [...c.querySelectorAll('input:checked')].map(i => i.value) : f.type === 'checkbox' ? c.checked : c.value; } resolve(v); }
      dlg.remove();
    });
    document.body.append(dlg); dlg.showModal(); form.querySelector('input,select,textarea')?.focus();
  });
}
export const promptDialog = async ({ title, label, value = '', confirmLabel }) => (await formDialog({ title, submitLabel: confirmLabel, fields: [{ name: 'v', label, value, required: true }] }))?.v ?? null;

/** Indicateur d'enregistrement discret : Enregistrement… / Enregistré ✓ / Erreur d'enregistrement. */
export async function trackSave(promise) {
  const el = document.getElementById('save-state');
  if (el) { el.textContent = 'Enregistrement…'; el.dataset.state = 'saving'; }
  try { const r = await promise; if (el) { el.textContent = 'Enregistré ✓'; el.dataset.state = 'saved'; } return r; }
  catch (e) { if (el) { el.textContent = "Erreur d'enregistrement"; el.dataset.state = 'error'; } fail(e); throw e; }
}
