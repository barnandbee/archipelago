// The tapestry: a long woven strip of the things that have happened in the
// player's world, oldest on the left. It opens at the newest end and scrolls
// back through time. It never shows what has not happened yet.

import { tapestry, type Motif } from '../core/tapestry';
import type { WorldState } from '../core/types';
import { $, esc, formatDate, openModal } from './dom';

/** Each motif is drawn as running stitches on a 48 by 48 grid. */
const MOTIFS: Record<Motif, string> = {
  quill: 'M14 36 C 20 22, 28 14, 37 9 C 33 20, 27 28, 14 36 Z M14 36 L9 41 M20 28 L28 20',
  spiral: 'M24 24 m0 -3 a3 3 0 1 1 -3 3 a6 6 0 1 1 6 6 a9 9 0 1 1 -9 -9 a12 12 0 1 1 12 12',
  island: 'M7 34 Q24 22 41 34 Z M24 27 V17 M17 21 L24 11 L31 21 Z',
  islands: 'M4 36 Q11 29 18 36 Z M16 30 Q24 21 32 30 Z M30 36 Q37 29 44 36 Z M24 25 V19',
  house: 'M12 37 V22 L24 11 L36 22 V37 Z M21 37 V29 H27 V37',
  stone: 'M17 39 L15 17 Q24 7 33 17 L31 39 Z M20 24 H28 M21 30 H27',
  wave: 'M5 24 q5 -6 10 0 t10 0 t10 0 t10 0 M5 33 q5 -6 10 0 t10 0 t10 0 t10 0 M14 16 L22 12 L30 16',
  pennant: 'M14 41 V7 M14 9 L35 16 L14 23',
  knot: 'M12 24 C 12 12, 36 36, 36 24 C 36 12, 12 36, 12 24 Z M6 24 H12 M36 24 H42',
  bottle: 'M20 12 H28 V17 L33 23 V38 H15 V23 L20 17 Z M17 29 H31',
  boat: 'M7 27 H41 L35 36 H13 Z M17 27 L13 17 M31 27 L35 17 M8 41 q4 -3 8 0 t8 0 t8 0 t8 0',
  shirt: 'M17 11 L8 17 L12 24 L16 22 V39 H32 V22 L36 24 L40 17 L31 11 Q24 16 17 11 Z',
  sun: 'M24 17 a7 7 0 1 1 0 14 a7 7 0 1 1 0 -14 M24 6 V11 M24 37 V42 M6 24 H11 M37 24 H42 M11 11 L15 15 M33 33 L37 37 M37 11 L33 15 M15 33 L11 37',
  flag: 'M13 42 V6 M13 8 H37 V22 H13 M19 8 V22 M25 8 V22 M31 8 V22',
  tree: 'M24 42 V30 M13 30 L24 8 L35 30 Z M18 22 H30',
  drop: 'M24 7 C 31 18, 35 23, 35 29 a11 11 0 0 1 -22 0 C 13 23, 17 18, 24 7 Z M19 30 a5 5 0 0 0 5 5',
  visitor: 'M7 34 Q24 22 41 34 Z M24 28 V20 M18 20 a6 6 0 0 1 12 0 Z M36 10 l2 4 l4 1 l-3 3 l1 4 l-4 -2 l-4 2 l1 -4 l-3 -3 l4 -1 Z',
};

function motif(m: Motif, color: string): string {
  return `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="${MOTIFS[m]}" fill="${color}" fill-opacity="0.14" stroke="${color}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="3.4 2.4"/></svg>`;
}

export function openTapestry(state: WorldState): void {
  const stitches = tapestry(state);
  const cards = stitches
    .map(
      ({ stitch, def }) => `<li class="stitch">
        <div class="motif" style="--thread:${def.color}">${motif(def.motif, def.color)}</div>
        <b>${esc(def.title)}</b>
        ${stitch.detail ? `<i>${esc(stitch.detail)}</i>` : ''}
        <span class="when">${esc(formatDate(stitch.at))}</span>
        <p>${esc(def.line)}</p>
      </li>`,
    )
    .join('');
  const body = openModal({
    title: 'Your tapestry',
    wide: true,
    className: 'tapestry-modal',
    html: `
      <p class="lede">Things that happen in your world are stitched in here as they happen, oldest on the left.</p>
      ${
        stitches.length
          ? `<div class="tapestry-wrap">
              <button class="tap-nav" data-dir="-1" aria-label="Back in time">‹</button>
              <div class="tapestry" tabindex="0" aria-label="Your tapestry, oldest first"><ol>${cards}</ol></div>
              <button class="tap-nav" data-dir="1" aria-label="Forward in time">›</button>
            </div>
            <p class="muted">Woven since ${esc(formatDate(state.createdAt))}. Drag, scroll or use the arrows to move along it.</p>`
          : '<div class="tapestry empty"><p>Nothing is stitched in yet. As things happen in your world, they are woven in here.</p></div>'
      }`,
  });
  const strip = body.querySelector<HTMLElement>('.tapestry:not(.empty)');
  if (!strip) return;
  // Open at the newest end.
  requestAnimationFrame(() => (strip.scrollLeft = strip.scrollWidth));
  const page = () => Math.max(160, strip.clientWidth * 0.8);
  body.querySelectorAll<HTMLElement>('.tap-nav').forEach((b) =>
    b.addEventListener('click', () => strip.scrollBy({ left: Number(b.dataset.dir) * page(), behavior: 'smooth' })),
  );
  // A mouse wheel moves along the strip.
  strip.addEventListener(
    'wheel',
    (e) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        strip.scrollLeft += e.deltaY;
        e.preventDefault();
      }
    },
    { passive: false },
  );
  // Drag with a mouse; touch screens scroll on their own.
  let dragX: number | null = null;
  let startLeft = 0;
  strip.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse') return;
    dragX = e.clientX;
    startLeft = strip.scrollLeft;
    strip.setPointerCapture(e.pointerId);
    strip.classList.add('dragging');
  });
  strip.addEventListener('pointermove', (e) => {
    if (dragX !== null) strip.scrollLeft = startLeft - (e.clientX - dragX);
  });
  const end = () => {
    dragX = null;
    strip.classList.remove('dragging');
  };
  strip.addEventListener('pointerup', end);
  strip.addEventListener('pointercancel', end);
  strip.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') strip.scrollBy({ left: -page(), behavior: 'smooth' });
    if (e.key === 'ArrowRight') strip.scrollBy({ left: page(), behavior: 'smooth' });
  });
  $('.tapestry', body).focus({ preventScroll: true });
}
