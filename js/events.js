export const events = new EventTarget();
export const changed = what => events.dispatchEvent(new CustomEvent('changed', { detail: what }));
