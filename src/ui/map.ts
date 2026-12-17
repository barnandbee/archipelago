// A bird's-eye map of the archipelago: Home in the middle, every island,
// the stepping stones and jetties, where you are, and where your labels are.
// It doubles as the rowboat's destination picker.

import { formDef } from '../core/forms';
import { islandLook } from '../core/look';
import { qualityDef } from '../core/qualities';
import { isBuildAwake, islandVitality } from '../core/rules';
import { findTag, tagUses } from '../core/tags';
import { jettyOf, plateauRadius, shoreRadius, stonesBetween, type Stone } from '../core/terrain';
import type { Build, Island, WorldState } from '../core/types';
import type { GameContext } from './context';
import { accessPrefs, textScale } from './access';
import { $, esc, formatOra, openModal } from './dom';

export interface MapOptions {
  /** Pick mode: tapping an island offers to row there. */
  pick?: (islandId: string) => void;
  /** Start with a label highlighted. */
  tagId?: string;
}

const DORMANT_GRASS = [181, 173, 147];
const PLAIN_BUILD = '#fbf6ea';

/** Whether the "All builds" list was left open, so it stays that way next time. */
let allBuildsOpen = false;

/** The colour an island's beacon shows on the map. */
export function beaconColor(island: Island): string {
  return island.home ? '#ffc95c' : island.qualities[0] ? qualityDef(island.qualities[0]).color : '#ffd27a';
}

/** The colour a build's dot shows on the map: its first label's, or plain. */
function buildColor(state: WorldState, build: Build): string {
  const tagged = build.tags.length ? findTag(state, build.tags[0]) : undefined;
  return tagged ? tagged.color : PLAIN_BUILD;
}

/** One build as a row: its map dot, its name, its form, its labels and whether it is asleep. */
function buildRow(state: WorldState, island: Island, build: Build, opts: { pressed: boolean; dim: boolean }): string {
  const awake = isBuildAwake(island, build);
  const status = build.milestone
    ? '<span class="mb-status ms">Milestone</span>'
    : build.gift
      ? '<span class="mb-status gift">Gift</span>'
      : awake
        ? ''
        : '<span class="mb-status asleep">Asleep</span>';
  const tags = build.tags
    .map((id) => findTag(state, id))
    .filter((t) => t !== undefined)
    .map((t) => `<span class="mb-tag"><i style="background:${t.color}"></i>${esc(t.name)}</span>`)
    .join('');
  const form = build.milestone ? '' : `<span class="mb-form">${esc(formDef(build.form).name)}</span>`;
  return `<li><button class="mb-row${awake ? '' : ' sleeping'}${opts.dim ? ' dim' : ''}" data-build="${build.id}" data-island="${island.id}" aria-pressed="${opts.pressed}">
    <i class="mb-dot" style="background:${buildColor(state, build)}"></i>
    <span class="mb-label">${esc(build.label)}</span>
    <span class="mb-meta">${form}${tags}${status}</span>
  </button></li>`;
}

function countBuilds(builds: Build[]): string {
  const milestones = builds.filter((b) => b.milestone).length;
  const others = builds.length - milestones;
  const parts = [`${others} build${others === 1 ? '' : 's'}`];
  if (milestones) parts.push(`${milestones} milestone${milestones === 1 ? '' : 's'}`);
  return parts.join(' and ');
}

function hexToRgb(hex: string): number[] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mix(a: number[], b: number[], t: number): string {
  const c = a.map((v, i) => Math.round(v + (b[i] - v) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

export function openMap(ctx: GameContext, opts: MapOptions = {}): void {
  const state = ctx.state;
  const others = state.islands.filter((i) => !i.home);
  const body = openModal({
    title: opts.pick ? 'Where to?' : 'Map',
    wide: true,
    className: 'map-card',
    html: `
      ${opts.pick ? '<p class="lede">Tap an island and the boat will row you to its jetty.</p>' : ''}
      <div class="map-wrap">
        <canvas data-map tabindex="0" aria-label="Map of the archipelago. Arrow keys move it, plus and minus zoom. The islands and builds are listed below."></canvas>
        <div class="map-zoom">
          <button class="icon-btn" data-zin aria-label="Zoom in">+</button>
          <button class="icon-btn" data-zout aria-label="Zoom out">−</button>
          <button class="icon-btn" data-fit aria-label="Show everything">⤢</button>
        </div>
        <div class="map-pan" data-easy>
          <button class="icon-btn" data-pan="0,-1" aria-label="Move the map up">↑</button>
          <button class="icon-btn" data-pan="-1,0" aria-label="Move the map left">←</button>
          <button class="icon-btn" data-pan="1,0" aria-label="Move the map right">→</button>
          <button class="icon-btn" data-pan="0,1" aria-label="Move the map down">↓</button>
        </div>
      </div>
      ${
        state.tags.length && !opts.pick
          ? `<div class="map-tags"><span class="muted small">Show a label:</span>
              <button class="tag-chip" data-tag="" aria-pressed="${!opts.tagId}">None</button>
              ${state.tags
                .map(
                  (t) =>
                    `<button class="tag-chip" data-tag="${t.id}" aria-pressed="${t.id === opts.tagId}"><i style="background:${t.color}"></i>${esc(t.name)}</button>`,
                )
                .join('')}</div>`
          : ''
      }
      <div class="map-info" data-info></div>
      ${
        opts.pick
          ? ''
          : `<details class="map-builds" data-all-wrap ${allBuildsOpen ? 'open' : ''}>
              <summary><span class="mb-sum-title">All builds</span><span class="muted small">${countBuilds(others.flatMap((i) => i.builds))} on ${others.length} island${others.length === 1 ? '' : 's'}</span></summary>
              <div data-all></div>
            </details>`
      }
      ${opts.pick ? `<div class="pick-list">${others.map((i) => `<button class="btn" data-go="${i.id}">${esc(i.name)}</button>`).join('')}</div>` : ''}`,
  });

  const canvas = $('[data-map]', body) as HTMLCanvasElement;
  const g = canvas.getContext('2d');
  if (!g) return;
  const info = $('[data-info]', body);
  const allWrap = body.querySelector<HTMLDetailsElement>('[data-all-wrap]');
  const all = allWrap?.querySelector<HTMLElement>('[data-all]') ?? null;
  allWrap?.addEventListener('toggle', () => {
    allBuildsOpen = allWrap.open;
  });

  // Stones are derived from the islands, so work them out once.
  const stones: Stone[] = [];
  for (const island of state.islands) {
    const parent = state.islands.find((i) => i.id === island.parentId);
    if (!parent) continue;
    stones.push(...stonesBetween(parent, island, state.islands.filter((i) => i !== parent && i !== island)));
  }

  let tagId = opts.tagId ?? '';
  let selected: string | null = null;
  /** A build picked from one of the lists, ringed on the map. */
  let focusBuild: string | null = null;
  const view = { cx: 0, cz: 0, scale: 4 };
  let width = 0;
  let height = 0;

  const fit = () => {
    let minX = -20;
    let maxX = 20;
    let minZ = -20;
    let maxZ = 20;
    for (const i of state.islands) {
      const r = i.radius * 1.5 + 4;
      minX = Math.min(minX, i.x - r);
      maxX = Math.max(maxX, i.x + r);
      minZ = Math.min(minZ, i.z - r);
      maxZ = Math.max(maxZ, i.z + r);
    }
    view.cx = (minX + maxX) / 2;
    view.cz = (minZ + maxZ) / 2;
    view.scale = Math.min(width / (maxX - minX), height / (maxZ - minZ));
  };

  const toScreen = (x: number, z: number) => ({ x: (x - view.cx) * view.scale + width / 2, y: (z - view.cz) * view.scale + height / 2 });
  const toWorld = (sx: number, sy: number) => ({ x: (sx - width / 2) / view.scale + view.cx, z: (sy - height / 2) / view.scale + view.cz });

  const outline = (island: Island, radiusAt: (a: number) => number) => {
    g.beginPath();
    for (let k = 0; k <= 64; k++) {
      const a = (k / 64) * Math.PI * 2;
      const r = radiusAt(a);
      const p = toScreen(island.x + Math.cos(a) * r, island.z + Math.sin(a) * r);
      if (k === 0) g.moveTo(p.x, p.y);
      else g.lineTo(p.x, p.y);
    }
    g.closePath();
  };

  const draw = () => {
    const dpr = window.devicePixelRatio || 1;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sea = g.createRadialGradient(width / 2, height / 2, 10, width / 2, height / 2, Math.max(width, height));
    sea.addColorStop(0, '#7dcbd6');
    sea.addColorStop(1, '#4fa9bb');
    g.fillStyle = sea;
    g.fillRect(0, 0, width, height);

    const highlight = tagId ? new Set(tagUses(state, tagId).map((u) => u.build.id)) : null;
    const tag = tagId ? findTag(state, tagId) : undefined;

    // Stones first, so islands sit on top of their ends.
    g.fillStyle = '#d7cfbf';
    for (const s of stones) {
      const p = toScreen(s.x, s.z);
      g.beginPath();
      g.arc(p.x, p.y, Math.max(1.5, s.radius * view.scale * 0.9), 0, Math.PI * 2);
      g.fill();
    }

    for (const island of state.islands) {
      const look = islandLook(island);
      const v = islandVitality(state, island);
      g.fillStyle = look.sand;
      outline(island, (a) => shoreRadius(island, a));
      g.fill();
      g.fillStyle = mix(DORMANT_GRASS, hexToRgb(look.grass), v);
      outline(island, (a) => plateauRadius(island, a));
      g.fill();
      if (island.id === selected) {
        g.strokeStyle = '#fff';
        g.lineWidth = 3;
        outline(island, (a) => shoreRadius(island, a) + 1.2);
        g.stroke();
      }

      // Jetty.
      const j = jettyOf(island);
      const a = toScreen(island.x + Math.cos(j.angle) * j.start, island.z + Math.sin(j.angle) * j.start);
      const b = toScreen(island.x + Math.cos(j.angle) * j.end, island.z + Math.sin(j.angle) * j.end);
      g.strokeStyle = '#a5774c';
      g.lineWidth = Math.max(2, j.width * view.scale);
      g.lineCap = 'butt';
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.stroke();

      // Builds.
      for (const build of island.builds) {
        const p = toScreen(island.x + build.x, island.z + build.z);
        const hit = highlight?.has(build.id);
        const r = Math.max(2, view.scale * (hit ? 0.9 : 0.5));
        g.beginPath();
        g.arc(p.x, p.y, hit ? r + 2.5 : r, 0, Math.PI * 2);
        if (hit && tag) {
          g.fillStyle = tag.color;
          g.fill();
          g.strokeStyle = '#fff';
          g.lineWidth = 2;
          g.stroke();
        } else {
          g.fillStyle = highlight ? 'rgba(255,255,255,0.45)' : buildColor(state, build);
          g.fill();
          g.strokeStyle = 'rgba(40,50,50,0.35)';
          g.lineWidth = 1;
          g.stroke();
        }
      }

      // Beacon or well.
      const c = toScreen(island.x, island.z);
      g.beginPath();
      if (island.home) g.arc(c.x, c.y, Math.max(3, view.scale * 1.3), 0, Math.PI * 2);
      else {
        const s = Math.max(3, view.scale * 0.9);
        g.moveTo(c.x, c.y - s);
        g.lineTo(c.x + s * 0.7, c.y);
        g.lineTo(c.x, c.y + s);
        g.lineTo(c.x - s * 0.7, c.y);
        g.closePath();
      }
      g.fillStyle = beaconColor(island);
      g.fill();
      g.strokeStyle = 'rgba(40,50,50,0.4)';
      g.lineWidth = 1;
      g.stroke();
    }

    // Names on top of everything, as large as the text size setting asks.
    const ts = textScale();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const island of state.islands) {
      const p = toScreen(island.x, island.z - island.radius * 0.55);
      const name = island.home ? 'Home' : island.name.length > 20 ? island.name.slice(0, 19) + '…' : island.name;
      g.font = `800 ${13 * ts}px Nunito, "Trebuchet MS", sans-serif`;
      g.lineWidth = 4;
      g.strokeStyle = 'rgba(255,255,255,0.85)';
      g.strokeText(name, p.x, p.y);
      g.fillStyle = '#23403f';
      g.fillText(name, p.x, p.y);
      if (!island.home) {
        g.font = `700 ${11 * ts}px Nunito, "Trebuchet MS", sans-serif`;
        const sub = island.coach?.temporary ? 'for this exercise' : `${formatOra(island.ora)} Ora`;
        g.strokeText(sub, p.x, p.y + 14 * ts);
        g.fillStyle = '#7a5a1e';
        g.fillText(sub, p.x, p.y + 14 * ts);
      }
    }

    // A build picked from a list: ringed, with its name beside it.
    const focusIsland = focusBuild ? state.islands.find((i) => i.builds.some((b) => b.id === focusBuild)) : undefined;
    const focused = focusIsland?.builds.find((b) => b.id === focusBuild);
    if (focusIsland && focused) {
      const p = toScreen(focusIsland.x + focused.x, focusIsland.z + focused.z);
      const r = Math.max(2, view.scale * 0.5) + 6;
      g.beginPath();
      g.arc(p.x, p.y, r, 0, Math.PI * 2);
      g.lineWidth = 5;
      g.strokeStyle = '#fff';
      g.stroke();
      g.lineWidth = 2.5;
      g.strokeStyle = '#1f5f5b';
      g.stroke();
      const name = focused.label.length > 28 ? focused.label.slice(0, 27) + '…' : focused.label;
      g.font = `800 ${12 * ts}px Nunito, "Trebuchet MS", sans-serif`;
      // Put the name on whichever side has more room.
      const right = p.x < width - 160;
      g.textAlign = right ? 'left' : 'right';
      const tx = p.x + (right ? r + 6 : -r - 6);
      g.lineWidth = 4;
      g.strokeStyle = 'rgba(255,255,255,0.92)';
      g.strokeText(name, tx, p.y);
      g.fillStyle = '#1f5f5b';
      g.fillText(name, tx, p.y);
      g.textAlign = 'center';
    }

    // The hermit crab, if one is waiting: a small shell with a gold glint.
    const crab = state.crab;
    const crabIsland = crab ? state.islands.find((i) => i.id === crab.islandId) : undefined;
    if (crab && crabIsland) {
      const c = toScreen(crabIsland.x + crab.x, crabIsland.z + crab.z);
      const r = Math.max(5, view.scale * 0.7);
      g.beginPath();
      g.arc(c.x, c.y, r, Math.PI, 0);
      g.lineTo(c.x + r, c.y + r * 0.35);
      g.lineTo(c.x - r, c.y + r * 0.35);
      g.closePath();
      g.fillStyle = '#f4c7a1';
      g.fill();
      g.strokeStyle = '#b84c2c';
      g.lineWidth = 2;
      g.stroke();
      g.beginPath();
      g.arc(c.x, c.y - r - 4, 2.5, 0, Math.PI * 2);
      g.fillStyle = '#ffd27a';
      g.fill();
    }

    // You.
    const me = ctx.playerPosition();
    const p = toScreen(me.x, me.z);
    const fx = Math.sin(me.facing);
    const fz = Math.cos(me.facing);
    g.save();
    g.translate(p.x, p.y);
    g.rotate(Math.atan2(fz, fx) - Math.PI / 2);
    g.beginPath();
    g.moveTo(0, 11);
    g.lineTo(7, -6);
    g.lineTo(0, -2);
    g.lineTo(-7, -6);
    g.closePath();
    g.fillStyle = '#e8573f';
    g.fill();
    g.strokeStyle = '#fff';
    g.lineWidth = 2;
    g.stroke();
    g.restore();
  };

  const islandAt = (sx: number, sy: number): Island | null => {
    const w = toWorld(sx, sy);
    let best: Island | null = null;
    let bestD = Infinity;
    for (const i of state.islands) {
      const d = Math.hypot(w.x - i.x, w.z - i.z);
      const reach = shoreRadius(i, Math.atan2(w.z - i.z, w.x - i.x)) + 2;
      if (d < reach && d < bestD) {
        best = i;
        bestD = d;
      }
    }
    return best;
  };

  const tagged = (build: Build) => !tagId || build.tags.includes(tagId);
  const rows = (island: Island) =>
    `<ul class="mb-list">${island.builds.map((b) => buildRow(state, island, b, { pressed: b.id === focusBuild, dim: !tagged(b) })).join('')}</ul>`;

  // Every island and what is on it, for the "All builds" list.
  const showAll = () => {
    if (!all) return;
    all.innerHTML = others
      .map(
        (island) => `<section class="mb-group">
          <button class="mb-island" data-island-pick="${island.id}" aria-pressed="${island.id === selected}">
            <i class="mb-gem" style="background:${beaconColor(island)}"></i><b>${esc(island.name)}</b>
            <span class="muted small">${island.coach?.temporary ? 'for this exercise' : `${formatOra(island.ora)} Ora`} · ${countBuilds(island.builds)}</span>
          </button>
          ${island.builds.length ? rows(island) : '<p class="muted small mb-none">Nothing built here yet.</p>'}
        </section>`,
      )
      .join('');
  };

  const showInfo = () => {
    const parts: string[] = [];
    if (tagId) {
      const tag = findTag(state, tagId);
      const uses = tagUses(state, tagId);
      const islands = new Set(uses.map((u) => u.island.id)).size;
      if (tag) {
        parts.push(
          `<p class="small"><i class="dot" style="background:${tag.color}"></i> <b>${esc(tag.name)}</b> is on ${uses.length} build${uses.length === 1 ? '' : 's'} across ${islands} island${islands === 1 ? '' : 's'}${
            uses.length ? ': ' + uses.map((u) => `${esc(u.build.label)} <span class="muted">(${esc(u.island.home ? 'Home' : u.island.name)})</span>`).join(', ') : '.'
          }</p>`,
        );
      }
    }
    if (selected) {
      const island = state.islands.find((i) => i.id === selected);
      if (island) {
        const chips = island.qualities.map((q) => `<i class="dot" style="background:${qualityDef(q).color}"></i>`).join('');
        const go = opts.pick && !island.home ? `<button class="btn primary small" data-row="${island.id}">Row to ${esc(island.name)}</button>` : '';
        parts.push(
          `<div class="row map-sel"><span>${chips} <b>${esc(island.home ? 'Home' : island.name)}</b> · ${
            island.home
              ? 'where the well is'
              : `${island.coach?.temporary ? `here for “${esc(island.coach.packTitle)}”` : `${formatOra(island.ora)} Ora`} · ${countBuilds(island.builds)}`
          }</span>${go}</div>`,
        );
        if (!island.home) parts.push(island.builds.length ? rows(island) : '<p class="muted small">Nothing built here yet.</p>');
      }
    }
    if (!parts.length) parts.push(`<p class="muted small">${opts.pick ? 'Or choose from the list below.' : 'Drag to move around, pinch or scroll to zoom. Tap an island to see what is built there.'}</p>`);
    const crabAt = state.crab ? state.islands.find((i) => i.id === state.crab!.islandId) : undefined;
    if (crabAt) parts.push(`<p class="small crab-line"><i class="dot" style="background:#f4c7a1;box-shadow:0 0 0 2px #b84c2c inset"></i> The hermit crab is waiting on <b>${esc(crabAt.name)}</b>.</p>`);
    info.innerHTML = parts.join('');
    info.querySelector<HTMLElement>('[data-row]')?.addEventListener('click', (e) => opts.pick?.((e.currentTarget as HTMLElement).dataset.row!));
    showAll();
  };

  /** Bring an island onto the map if it is out of view, keeping the zoom. */
  const reveal = (island: Island) => {
    const c = toScreen(island.x, island.z);
    const r = island.radius * view.scale;
    if (c.x - r < 0 || c.x + r > width || c.y - r < 0 || c.y + r > height) {
      view.cx = island.x;
      view.cz = island.z;
    }
  };

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    width = Math.max(200, rect.width);
    height = Math.max(200, rect.height);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
  };

  // Pan, zoom and tap.
  const pointers = new Map<number, { x: number; y: number }>();
  let moved = 0;
  let pinch = 0;
  const zoomAt = (factor: number, sx = width / 2, sy = height / 2) => {
    const before = toWorld(sx, sy);
    view.scale = Math.min(30, Math.max(0.8, view.scale * factor));
    const after = toWorld(sx, sy);
    view.cx += before.x - after.x;
    view.cz += before.z - after.z;
    draw();
  };
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
    moved = 0;
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = Math.hypot(a.x - b.x, a.y - b.y);
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    const cur = { x: e.offsetX, y: e.offsetY };
    pointers.set(e.pointerId, cur);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch > 0) zoomAt(d / pinch, (a.x + b.x) / 2, (a.y + b.y) / 2);
      pinch = d;
      moved += 10;
      return;
    }
    moved += Math.abs(cur.x - prev.x) + Math.abs(cur.y - prev.y);
    view.cx -= (cur.x - prev.x) / view.scale;
    view.cz -= (cur.y - prev.y) / view.scale;
    draw();
  });
  const end = (e: PointerEvent) => {
    const had = pointers.has(e.pointerId);
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = 0;
    if (had && moved < 6 && pointers.size === 0) {
      const island = islandAt(e.offsetX, e.offsetY);
      selected = island?.id ?? null;
      focusBuild = null;
      showInfo();
      draw();
    }
  };
  canvas.addEventListener('pointerup', end);
  // A quarter of the view at a time, from the buttons (a setting) or the arrow keys.
  const panBy = (dx: number, dz: number) => {
    view.cx += (dx * width * 0.25) / view.scale;
    view.cz += (dz * height * 0.25) / view.scale;
    draw();
  };
  canvas.addEventListener('keydown', (e) => {
    const dir: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
    if (dir[e.key]) panBy(...dir[e.key]);
    else if (e.key === '+' || e.key === '=') zoomAt(1.3);
    else if (e.key === '-' || e.key === '_') zoomAt(1 / 1.3);
    else return;
    e.preventDefault();
  });
  canvas.addEventListener('pointercancel', (e) => pointers.delete(e.pointerId));
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.offsetX, e.offsetY);
    },
    { passive: false },
  );

  body.addEventListener('click', (e) => {
    const el = e.target as HTMLElement;
    if (el.closest('[data-zin]')) zoomAt(1.3);
    else if (el.closest('[data-zout]')) zoomAt(1 / 1.3);
    const pan = el.closest<HTMLElement>('[data-pan]')?.dataset.pan;
    if (pan) panBy(...(pan.split(',').map(Number) as [number, number]));
    else if (el.closest('[data-fit]')) {
      fit();
      draw();
    }
    const tagBtn = el.closest<HTMLElement>('[data-tag]');
    if (tagBtn) {
      tagId = tagBtn.dataset.tag ?? '';
      body.querySelectorAll('[data-tag]').forEach((b) => b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.tag === tagId)));
      showInfo();
      draw();
    }
    const go = el.closest<HTMLElement>('[data-go]');
    if (go) opts.pick?.(go.dataset.go!);

    // Picking a build or an island from a list shows it on the map.
    const row = el.closest<HTMLElement>('[data-build]');
    const islandBtn = el.closest<HTMLElement>('[data-island-pick]');
    const islandId = row?.dataset.island ?? islandBtn?.dataset.islandPick;
    const island = islandId ? state.islands.find((i) => i.id === islandId) : undefined;
    if (island) {
      // Ask before the lists are redrawn, while the tapped element is still in them.
      const fromAll = !!all?.contains(el);
      selected = island.id;
      focusBuild = row ? (focusBuild === row.dataset.build ? null : row.dataset.build!) : null;
      reveal(island);
      showInfo();
      draw();
      // The lists were redrawn, so hand focus to the same button in its new place.
      const again = row ? `[data-build="${row.dataset.build}"]` : `[data-island-pick="${island.id}"]`;
      (fromAll ? all : info)?.querySelector<HTMLElement>(again)?.focus({ preventScroll: true });
      if (fromAll) {
        const smooth = !accessPrefs().calm;
        canvas.scrollIntoView({ block: 'start', behavior: smooth ? 'smooth' : 'auto' });
      }
    }
  });

  requestAnimationFrame(() => {
    resize();
    fit();
    showInfo();
    draw();
  });
  const onResize = () => {
    if (!canvas.isConnected) return window.removeEventListener('resize', onResize);
    resize();
    draw();
  };
  window.addEventListener('resize', onResize);
}
