// Tiny DOM helpers: escaping, one modal at a time, and toasts.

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
  closeModal(true);
  const layer = $('#modal-layer');
  const root = document.createElement('div');
  root.className = 'scrim';
  root.innerHTML = `
    <section class="card ${opts.wide ? 'wide' : ''} ${opts.className ?? ''}" role="dialog" aria-modal="true" aria-labelledby="modal-title">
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
  listeners.forEach((fn) => fn(true));
  // An element marked autofocus wins; otherwise the first field or button.
  const focusable = root.querySelector<HTMLElement>('[autofocus]') ?? root.querySelector<HTMLElement>('input, textarea, button:not([data-close])');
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
  onClose?.();
  if (!replacing) {
    document.body.classList.remove('modal-open');
    listeners.forEach((fn) => fn(false));
  }
}

export function toast(text: string, kind: 'ora' | 'info' | 'warn' = 'info'): void {
  const layer = document.getElementById('toasts');
  if (!layer) return;
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = text;
  layer.appendChild(el);
  setTimeout(() => el.classList.add('out'), 3800);
  setTimeout(() => el.remove(), 4400);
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
