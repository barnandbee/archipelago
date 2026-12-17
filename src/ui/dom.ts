// Tiny DOM helpers: escaping, one modal at a time, toasts, and words for screen readers.

export function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function $(sel: string, root: ParentNode = document): HTMLElement {
  const el = root.querySelector<HTMLElement>(sel);
  if (!el) throw new Error(`Missing element ${sel}`);
  return el;
}

export function $$(sel: string, root: ParentNode = document): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(sel));
}

export function formatDate(ts: number): string {
  return new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** One decimal, or two when the value really has hundredths (e.g. 0.25 shared between two qualities). */
export function formatOra(n: number): string {
  const tenths = Math.round(n * 10) / 10;
  return Math.abs(n - tenths) > 0.004 ? n.toFixed(2) : tenths.toFixed(1);
}

interface ModalOptions {
  title: string;
  html: string;
  wide?: boolean;
  className?: string;
  /** Called after the modal closes for any reason. */
  onClose?: () => void;
  /** Hide the close button (used for steps that must be answered). */
  locked?: boolean;
}

let current: { root: HTMLElement; onClose?: () => void; locked: boolean } | null = null;
const listeners = new Set<(open: boolean) => void>();
/** Where focus was before the first of a run of modals opened, to go back to when the last one closes. */
let opener: HTMLElement | null = null;
let closing = false;
/** Everything behind a modal: it can't be reached by Tab or a screen reader while one is open. */
const BEHIND = ['#scene', '#hud', '#touch', '#title'];

function setBehindInert(on: boolean): void {
  for (const sel of BEHIND) document.querySelector(sel)?.toggleAttribute('inert', on);
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

/** Keep Tab inside the open card, going round from the last control to the first. */
document.addEventListener('keydown', (e) => trapTab(e), true);
function trapTab(e: KeyboardEvent): void {
  if (e.key !== 'Tab' || !current) return;
  const items = Array.from(current.root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null || el === document.activeElement);
  if (!items.length) return;
  const first = items[0];
  const last = items[items.length - 1];
  const active = document.activeElement as HTMLElement | null;
  // Focus on the card itself, or anywhere not in the list, counts as before the first control.
  const at = active ? items.indexOf(active) : -1;
  if (e.shiftKey && at <= 0) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && (at === -1 || at === items.length - 1)) {
    e.preventDefault();
    first.focus();
  }
}

export function onModalChange(fn: (open: boolean) => void): void {
  listeners.add(fn);
}

export function isModalOpen(): boolean {
  return current !== null;
}

export function isModalLocked(): boolean {
  return current?.locked ?? false;
}

/** Open a modal and return its body element so the caller can wire up controls. */
export function openModal(opts: ModalOptions): HTMLElement {
  if (!current && !closing) {
    const active = document.activeElement as HTMLElement | null;
    opener = active && active !== document.body ? active : null;
  }
  closeModal(true);
  const layer = $('#modal-layer');
  const root = document.createElement('div');
  root.className = 'scrim';
  root.innerHTML = `
    <section class="card ${opts.wide ? 'wide' : ''} ${opts.className ?? ''}" role="dialog" aria-modal="true" aria-labelledby="modal-title" tabindex="-1">
      <header class="card-head">
        <h2 id="modal-title">${esc(opts.title)}</h2>
        ${opts.locked ? '' : '<button class="icon-btn" data-close aria-label="Close">×</button>'}
      </header>
      <div class="card-body">${opts.html}</div>
    </section>`;
  layer.appendChild(root);
  current = { root, onClose: opts.onClose, locked: !!opts.locked };
  root.querySelector('[data-close]')?.addEventListener('click', () => closeModal());
  root.addEventListener('pointerdown', (e) => {
    if (e.target === root && !opts.locked) closeModal();
  });
  document.body.classList.add('modal-open');
  setBehindInert(true);
  listeners.forEach((fn) => fn(true));
  // An element marked autofocus wins; otherwise the first field or button; otherwise the card itself.
  const focusable =
    root.querySelector<HTMLElement>('[autofocus]') ??
    root.querySelector<HTMLElement>('input, textarea, button:not([data-close])') ??
    root.querySelector<HTMLElement>('.card');
  setTimeout(() => focusable?.focus(), 30);
  return root.querySelector<HTMLElement>('.card-body')!;
}

export function setModalTitle(title: string): void {
  const h = current?.root.querySelector('#modal-title');
  if (h) h.textContent = title;
}

export function closeModal(replacing = false): void {
  if (!current) return;
  const { root, onClose } = current;
  current = null;
  root.remove();
  closing = true;
  try {
    onClose?.();
  } finally {
    closing = false;
  }
  // onClose may have opened another modal: leave that one be.
  if (!replacing && !current) {
    document.body.classList.remove('modal-open');
    setBehindInert(false);
    listeners.forEach((fn) => fn(false));
    // Back to where focus was before, if it is still there to go back to.
    const back = opener;
    opener = null;
    if (back?.isConnected && !back.closest('[hidden], [inert]')) back.focus({ preventScroll: true });
  }
}

let toastTime = 3800;
const recent: { text: string; at: number }[] = [];

/** How long toasts stay on screen, in milliseconds. */
export function setToastTime(ms: number): void {
  toastTime = ms;
}

/** The last few messages, newest first, for anyone who missed one. */
export function recentToasts(): { text: string; at: number }[] {
  return recent.slice();
}

export function toast(text: string, kind: 'ora' | 'info' | 'warn' = 'info'): void {
  recent.unshift({ text, at: Date.now() });
  recent.length = Math.min(recent.length, 20);
  const layer = document.getElementById('toasts');
  if (!layer) return;
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = text;
  layer.appendChild(el);
  setTimeout(() => el.classList.add('out'), toastTime);
  setTimeout(() => el.remove(), toastTime + 600);
}

/** Say something to screen readers only. Sighted players see the same thing elsewhere on screen. */
export function announce(text: string): void {
  const el = document.getElementById('sr-live');
  if (!el || !text) return;
  // Clear first so the same words said twice are still read out.
  el.textContent = '';
  setTimeout(() => (el.textContent = text), 60);
}

/** Copy text, falling back to selecting it so the person can copy by hand. */
export async function copyText(text: string, fallback?: HTMLTextAreaElement | HTMLInputElement): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    if (fallback) {
      fallback.focus();
      fallback.select();
    }
    return false;
  }
}
