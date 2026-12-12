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
  stone: 'M22 40 V12 H26 V40 M22 15 L26 19 M22 21 L26 25 M22 27 L26 31 M22 33 L26 37 M18 40 H30 M24 12 V8',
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
  scales: 'M24 8 V38 M17 40 H31 M10 14 H38 M10 14 L5 26 H15 Z M38 14 L33 26 H43 Z',
  balance: 'M6 22 H42 M24 23 L15 38 H33 Z M7 21 a5 5 0 0 1 10 0 Z M31 21 a5 5 0 0 1 10 0 Z',
  crab: 'M15 27 C15 13 35 11 37 25 Z M26 22 c-3 0 -3 -5 1 -5 c4 0 4 6 -1 6 M11 28 H39 L35 35 H15 Z M11 30 L5 25 L3 29 M5 25 L7 21 M17 35 L13 41 M23 35 L21 41 M29 35 L31 41 M34 34 L39 39 M13 28 L12 22 M17 28 L17 23',
  visitor: 'M7 34 Q24 22 41 34 Z M24 28 V20 M18 20 a6 6 0 0 1 12 0 Z M36 10 l2 4 l4 1 l-3 3 l1 4 l-4 -2 l-4 2 l1 -4 l-3 -3 l4 -1 Z',
};

// ------------------------------------------------------------------ cloth and thread

const LINEN = '#e7d6b6';

/** A tile of woven linen, drawn once. The strip and its hem are made of it. */
let linenUrl = '';
function linen(): string {
  if (linenUrl) return linenUrl;
  const size = 160;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  if (!g) return '';
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  g.fillStyle = LINEN;
  g.fillRect(0, 0, size, size);
  // Weft: pale horizontal threads. Warp: darker vertical ones. A little uneven, like real linen.
  for (let y = 0; y < size; y += 4) {
    g.fillStyle = `rgba(255, 250, 238, ${0.18 + rnd() * 0.22})`;
    g.fillRect(0, y, size, 2);
  }
  for (let x = 0; x < size; x += 4) {
    g.fillStyle = `rgba(120, 88, 48, ${0.07 + rnd() * 0.1})`;
    g.fillRect(x + 2, 0, 1.5, size);
  }
  // Slubs: thicker bits of thread, wrapped at the edges so the tile repeats cleanly.
  for (let i = 0; i < 46; i++) {
    const x = rnd() * size;
    const y = Math.floor(rnd() * 40) * 4;
    const w = 6 + rnd() * 18;
    g.fillStyle = rnd() < 0.5 ? 'rgba(255, 250, 238, 0.35)' : 'rgba(130, 96, 52, 0.12)';
    for (const dx of [0, -size]) g.fillRect(x + dx, y, w, 2.2);
  }
  linenUrl = c.toDataURL('image/png');
  return linenUrl;
}

/** Mix two hex colours. t = 0 gives a, 1 gives b. */
function mix(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (shift: number) => Math.round(((pa >> shift) & 255) * (1 - t) + ((pb >> shift) & 255) * t);
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`;
}

/** Split a path into its subpaths, keeping only the closed ones, which can be filled. */
function closedParts(d: string): string {
  return d
    .split(/(?=M)/)
    .filter((part) => /Z\s*$/i.test(part.trim()))
    .join(' ');
}

const GRID = 18; // cross-stitches across the motif
const BADGE = 60; // the badge in motif units: the 48-unit motif plus room for a ring
const PX = 184; // canvas pixels: the badge shows at 92 CSS pixels, sharp on 2x screens

const motifCache = new Map<string, string>();

/**
 * A motif in cross-stitch: the shape is laid on a grid and every cell it covers
 * gets an X of thread, with a shadow under it and a sheen on top. Outlines are
 * in the thread colour, filled areas in a paler tint, inside a ring of running stitch.
 */
function crossStitch(m: Motif, color: string): string {
  const key = `${m}|${color}`;
  const cached = motifCache.get(key);
  if (cached) return cached;

  // 1. Lay the motif on the grid: how much of each cell its outline and its fill cover.
  const S = 4; // sampling pixels per motif unit
  const sample = document.createElement('canvas');
  sample.width = sample.height = 48 * S;
  const sg = sample.getContext('2d');
  const out = document.createElement('canvas');
  out.width = out.height = PX;
  const g = out.getContext('2d');
  if (!sg || !g) return '';
  sg.scale(S, S);
  sg.lineCap = sg.lineJoin = 'round';
  sg.fillStyle = 'rgba(0, 0, 255, 1)';
  sg.fill(new Path2D(closedParts(MOTIFS[m])));
  sg.strokeStyle = 'rgba(255, 0, 0, 1)';
  sg.lineWidth = 3.4;
  sg.stroke(new Path2D(MOTIFS[m]));
  const px = sg.getImageData(0, 0, sample.width, sample.height).data;
  const cellPx = sample.width / GRID;
  const cover = (cx: number, cy: number) => {
    let line = 0;
    let fill = 0;
    const n = 4;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const x = Math.floor((cx + (i + 0.5) / n) * cellPx);
        const y = Math.floor((cy + (j + 0.5) / n) * cellPx);
        const o = (y * sample.width + x) * 4;
        if (px[o] > 128) line++;
        else if (px[o + 2] > 128) fill++;
      }
    return { line: line / (n * n), fill: fill / (n * n) };
  };

  // 2. Stitch it.
  const k = PX / BADGE;
  const unit = 48 / GRID;
  const off = (BADGE - 48) / 2;
  const tint = mix(color, LINEN, 0.5);
  const under = mix(color, '#000000', 0.18);
  const cells: { x: number; y: number; c: string; u: string }[] = [];
  for (let cy = 0; cy < GRID; cy++)
    for (let cx = 0; cx < GRID; cx++) {
      const { line, fill } = cover(cx, cy);
      const x = (off + cx * unit) * k;
      const y = (off + cy * unit) * k;
      if (line >= 0.3) cells.push({ x, y, c: color, u: under });
      else if (fill >= 0.5) cells.push({ x, y, c: tint, u: mix(tint, '#000000', 0.14) });
    }
  const cs = unit * k;
  const inset = cs * 0.14;
  const w = cs * 0.3;
  g.lineCap = 'round';
  const diag = (x: number, y: number, flip: boolean, d = 0) => {
    g.beginPath();
    if (flip) {
      g.moveTo(x + cs - inset + d, y + inset + d);
      g.lineTo(x + inset + d, y + cs - inset + d);
    } else {
      g.moveTo(x + inset + d, y + inset + d);
      g.lineTo(x + cs - inset + d, y + cs - inset + d);
    }
    g.stroke();
  };
  // Shadows on the cloth first, then the under stitch, then the top stitch and its sheen.
  g.strokeStyle = 'rgba(80, 52, 22, 0.3)';
  g.lineWidth = w;
  for (const c of cells) {
    diag(c.x, c.y, false, cs * 0.09);
    diag(c.x, c.y, true, cs * 0.09);
  }
  for (const c of cells) {
    g.strokeStyle = c.u;
    diag(c.x, c.y, true);
  }
  for (const c of cells) {
    g.strokeStyle = c.c;
    g.lineWidth = w;
    diag(c.x, c.y, false);
    g.strokeStyle = 'rgba(255, 255, 255, 0.32)';
    g.lineWidth = w * 0.34;
    diag(c.x, c.y, false, -cs * 0.06);
  }

  // 3. A ring of running stitch around it.
  const r = (BADGE / 2 - 2.2) * k;
  const centre = PX / 2;
  const count = 30;
  const arc = (a: number, b: number, dx = 0) => {
    g.beginPath();
    g.arc(centre + dx, centre + dx, r, a, b);
    g.stroke();
  };
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const b = a + (Math.PI * 2 * 0.62) / count;
    g.strokeStyle = 'rgba(80, 52, 22, 0.28)';
    g.lineWidth = 1.7 * k;
    arc(a, b, 0.5 * k);
    g.strokeStyle = color;
    arc(a, b);
    g.strokeStyle = 'rgba(255, 255, 255, 0.3)';
    g.lineWidth = 0.55 * k;
    arc(a + 0.02, b - 0.02, -0.25 * k);
  }

  const url = out.toDataURL('image/png');
  motifCache.set(key, url);
  return url;
}

export function openTapestry(state: WorldState): void {
  const stitches = tapestry(state);
  const cards = stitches
    .map(
      ({ stitch, def }) => `<li class="stitch">
        <img class="motif" src="${crossStitch(def.motif, def.color)}" alt="" width="92" height="92">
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
              <div class="cloth"><div class="tapestry" tabindex="0" aria-label="Your tapestry, oldest first"><ol>${cards}</ol></div></div>
              <button class="tap-nav" data-dir="1" aria-label="Forward in time">›</button>
            </div>
            <p class="muted">Woven since ${esc(formatDate(state.createdAt))}. Drag, scroll or use the arrows to move along it.</p>`
          : '<div class="cloth"><div class="tapestry empty"><p>Nothing is stitched in yet. As things happen in your world, they are woven in here.</p></div></div>'
      }`,
  });
  body.style.setProperty('--linen', `url(${linen()})`);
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
  // The dialog focuses its first button shortly after opening; the strip should have it instead.
  setTimeout(() => $('.tapestry', body).focus({ preventScroll: true }), 60);
}
