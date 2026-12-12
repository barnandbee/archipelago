// A bird's-eye map of the archipelago: Home in the middle, every island,
// the stepping stones and jetties, where you are, and where your labels are.
// It doubles as the rowboat's destination picker.

import { islandLook } from '../core/look';
import { qualityDef } from '../core/qualities';
import { islandVitality } from '../core/rules';
import { findTag, tagUses } from '../core/tags';
import { jettyOf, plateauRadius, shoreRadius, stonesBetween, type Stone } from '../core/terrain';
import type { Island } from '../core/types';
import type { GameContext } from './context';
import { $, esc, formatOra, openModal } from './dom';

export interface MapOptions {
  /** Pick mode: tapping an island offers to row there. */
  pick?: (islandId: string) => void;
  /** Start with a label highlighted. */
  tagId?: string;
}

const DORMANT_GRASS = [181, 173, 147];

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
        <canvas data-map aria-label="Map of the archipelago"></canvas>
        <div class="map-zoom">
          <button class="icon-btn" data-zin aria-label="Zoom in">+</button>
          <button class="icon-btn" data-zout aria-label="Zoom out">−</button>
          <button class="icon-btn" data-fit aria-label="Show everything">⤢</button>
        </div>
      </div>
      <div class="map-info" data-info></div>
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
      ${opts.pick ? `<div class="pick-list">${others.map((i) => `<button class="btn" data-go="${i.id}">${esc(i.name)}</button>`).join('')}</div>` : ''}`,
  });

  const canvas = $('[data-map]', body) as HTMLCanvasElement;
  const g = canvas.getContext('2d');
  if (!g) return;
  const info = $('[data-info]', body);

  // Stones are derived from the islands, so work them out once.
  const stones: Stone[] = [];
  for (const island of state.islands) {
    const parent = state.islands.find((i) => i.id === island.parentId);
    if (!parent) continue;
    stones.push(...stonesBetween(parent, island, state.islands.filter((i) => i !== parent && i !== island)));
  }

  let tagId = opts.tagId ?? '';
  let selected: string | null = null;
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
          const tagged = build.tags.length ? findTag(state, build.tags[0]) : undefined;
          g.fillStyle = highlight ? 'rgba(255,255,255,0.45)' : tagged ? tagged.color : '#fbf6ea';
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
      g.fillStyle = island.home ? '#ffc95c' : island.qualities[0] ? qualityDef(island.qualities[0]).color : '#ffd27a';
      g.fill();
      g.strokeStyle = 'rgba(40,50,50,0.4)';
      g.lineWidth = 1;
      g.stroke();
    }

    // Names on top of everything.
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const island of state.islands) {
      const p = toScreen(island.x, island.z - island.radius * 0.55);
      const name = island.home ? 'Home' : island.name.length > 20 ? island.name.slice(0, 19) + '…' : island.name;
      g.font = '800 13px Nunito, "Trebuchet MS", sans-serif';
      g.lineWidth = 4;
      g.strokeStyle = 'rgba(255,255,255,0.85)';
      g.strokeText(name, p.x, p.y);
      g.fillStyle = '#23403f';
      g.fillText(name, p.x, p.y);
      if (!island.home) {
        g.font = '700 11px Nunito, "Trebuchet MS", sans-serif';
        const sub = island.coach?.temporary ? 'for this exercise' : `${formatOra(island.ora)} Ora`;
        g.strokeText(sub, p.x, p.y + 14);
        g.fillStyle = '#7a5a1e';
        g.fillText(sub, p.x, p.y + 14);
      }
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

  const showInfo = () => {
    const parts: string[] = [];
    if (selected) {
      const island = state.islands.find((i) => i.id === selected);
      if (island) {
        const chips = island.qualities.map((q) => `<i class="dot" style="background:${qualityDef(q).color}"></i>`).join('');
        const go = opts.pick && !island.home ? `<button class="btn primary small" data-row="${island.id}">Row to ${esc(island.name)}</button>` : '';
        parts.push(
          `<div class="row map-sel"><span>${chips} <b>${esc(island.home ? 'Home' : island.name)}</b> · ${
            island.home ? 'where the well is' : island.coach?.temporary ? `here for “${esc(island.coach.packTitle)}”` : `${formatOra(island.ora)} Ora`
          } · ${island.builds.length} build${island.builds.length === 1 ? '' : 's'}</span>${go}</div>`,
        );
      }
    }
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
    if (!parts.length) parts.push(`<p class="muted small">${opts.pick ? 'Or choose from the list below.' : 'Drag to move around, pinch or scroll to zoom. Tap an island for details.'}</p>`);
    const crabAt = state.crab ? state.islands.find((i) => i.id === state.crab!.islandId) : undefined;
    if (crabAt) parts.push(`<p class="small crab-line"><i class="dot" style="background:#f4c7a1;box-shadow:0 0 0 2px #b84c2c inset"></i> The hermit crab is waiting on <b>${esc(crabAt.name)}</b>.</p>`);
    info.innerHTML = parts.join('');
    info.querySelector<HTMLElement>('[data-row]')?.addEventListener('click', (e) => opts.pick?.((e.currentTarget as HTMLElement).dataset.row!));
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
      showInfo();
      draw();
    }
  };
  canvas.addEventListener('pointerup', end);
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
