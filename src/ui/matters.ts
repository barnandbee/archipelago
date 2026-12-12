// Equilibrium: what matters, beside where the Ora goes. The player rates each
// island and a dumbbell per island shows its share of what matters (ring) and
// its share of the Ora given to islands (dot). The gap is spelled out in words
// underneath, and a line at the top says how close they are to equilibrium.

import { allRated, equilibrium, MATTERS_MAX, mattersRows, mattersSummary, setMatters, weighedIslands, type MattersRow } from '../core/matters';
import { advanceExercise, currentStep } from '../core/packs';
import { freeOra } from '../core/rules';
import type { GameContext } from './context';
import { $, closeModal, esc, formatOra, openModal } from './dom';
import { exerciseBanner, openOraPanel, qualityDots } from './panels';

const pct = (share: number) => `${Math.round(share * 100)}%`;

const GAP_TEXT = {
  less: 'Gets less than it matters',
  more: 'Gets more than it matters',
  even: 'About right',
} as const;

/** Five dots to say how much an island matters. Clicking the current value again clears it. */
export function ratingControl(islandId: string, name: string, value: number | undefined): string {
  const dots = Array.from({ length: MATTERS_MAX }, (_, k) => {
    const n = k + 1;
    return `<button type="button" class="rate-dot" role="radio" data-rate="${islandId}" data-n="${n}" aria-checked="${value === n}" aria-label="${n} of ${MATTERS_MAX}"${
      value !== undefined && n <= value ? ' data-on' : ''
    }></button>`;
  }).join('');
  return `<span class="rate" role="radiogroup" aria-label="How much ${esc(name)} matters to you">${dots}</span>`;
}

/** Handle a click on a rating dot anywhere inside root. Returns true if it was one. */
export function handleRatingClick(ctx: GameContext, target: HTMLElement): boolean {
  const dot = target.closest<HTMLElement>('[data-rate]');
  if (!dot) return false;
  const island = ctx.state.islands.find((i) => i.id === dot.dataset.rate);
  if (!island) return true;
  const n = Number(dot.dataset.n);
  setMatters(ctx.state, island.id, island.matters === n ? 0 : n);
  ctx.commit();
  return true;
}

function dumbbell(row: MattersRow, scale: number): string {
  const x = (share: number) => Math.min(100, (share / scale) * 100);
  const o = x(row.oraShare);
  const title = `${row.island.name}: ${row.mattersShare === null ? 'not rated' : `${pct(row.mattersShare)} of what matters`}, ${pct(row.oraShare)} of the Ora`;
  if (row.mattersShare === null) {
    return `<div class="db" title="${esc(title)}"><span class="db-o" style="left:${o}%"></span></div>`;
  }
  const m = x(row.mattersShare);
  return `<div class="db" title="${esc(title)}">
    <span class="db-link" style="left:${Math.min(m, o)}%;width:${Math.abs(m - o)}%"></span>
    <span class="db-m" style="left:${m}%"></span>
    <span class="db-o" style="left:${o}%"></span>
  </div>`;
}

function rowsHtml(ctx: GameContext): string {
  const state = ctx.state;
  const rows = mattersRows(state);
  if (!rows.length) return '<p class="empty">No islands yet. Raise one, then come back to weigh it.</p>';
  const top = Math.max(0.25, ...rows.map((r) => Math.max(r.oraShare, r.mattersShare ?? 0)));
  const scale = Math.min(1, Math.ceil(top * 10) / 10);
  return `
    ${statusHtml(state)}
    <div class="db-legend" aria-hidden="true"><span><i class="db-m"></i>How much it matters</span><span><i class="db-o"></i>Share of your Ora</span></div>
    <div class="db-axis" aria-hidden="true"><span>0%</span><span>${pct(scale)}</span></div>
    <ul class="matters-list">${rows
      .map(
        (r) => `<li class="mrow">
          <div class="mrow-head"><span class="alloc-name">${qualityDots(r.island.qualities)} ${esc(r.island.name)}</span>${ratingControl(r.island.id, r.island.name, r.matters)}</div>
          ${dumbbell(r, scale)}
          <p class="mrow-note">${
            r.mattersShare === null
              ? `Not rated yet · ${pct(r.oraShare)} of your Ora (${formatOra(r.island.ora)})`
              : `${pct(r.mattersShare)} of what matters · ${pct(r.oraShare)} of your Ora (${formatOra(r.island.ora)}) · <b>${GAP_TEXT[r.gap!]}</b>`
          }</p>
        </li>`,
      )
      .join('')}</ul>
    <p class="muted small">Shares are out of your own islands. ${formatOra(freeOra(state))} Ora resting at Home is not counted.</p>`;
}

/** A balance: level when in equilibrium, tipped when not. */
function balanceIcon(level: boolean): string {
  const tilt = level ? 0 : -12;
  return `<svg class="eq-icon" viewBox="0 0 48 48" aria-hidden="true"><path d="M24 25 L16 40 H32 Z" /><g transform="rotate(${tilt} 24 22)"><path d="M6 22 H42" /><path d="M7 21 a5 5 0 0 1 10 0 Z M31 21 a5 5 0 0 1 10 0 Z" /></g></svg>`;
}

function gapsText(less: string[], more: string[]): string {
  return [
    less.length ? `Gets less than it matters: <b>${esc(less.join(', '))}</b>.` : '',
    more.length ? `Gets more than it matters: <b>${esc(more.join(', '))}</b>.` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

/** Where the player stands against the aim, at the top of the view. */
function statusHtml(state: GameContext['state']): string {
  const eq = equilibrium(state);
  const text = {
    none: 'No islands yet.',
    unrated: 'Give each island a few dots for how much it matters to you right now. There are no right answers.',
    partial: `Rate every island to see whether you are in equilibrium. ${gapsText(eq.less, eq.more)}`,
    balanced: '<b>In equilibrium.</b> Your Ora goes roughly where what matters to you is.',
    off: `<b>Not in equilibrium yet.</b> ${gapsText(eq.less, eq.more)}`,
  }[eq.status];
  return `<div class="eq-status" data-status="${eq.status}">${balanceIcon(eq.status === 'balanced')}<p>${text}</p></div>`;
}

/** A few words for the Ora drop-down at the top of the screen, or '' if there is nothing to weigh. */
export function equilibriumShort(state: GameContext['state']): string {
  const eq = equilibrium(state);
  const gaps = eq.less.length + eq.more.length;
  return {
    none: '',
    unrated: 'Rate your islands',
    partial: 'Rate every island',
    balanced: 'In equilibrium',
    off: `${gaps} island${gaps === 1 ? '' : 's'} off balance`,
  }[eq.status];
}

export function openMatters(ctx: GameContext): void {
  const state = ctx.state;
  const body = openModal({
    title: 'Equilibrium',
    wide: true,
    html: `
      ${exerciseBanner(state, 'matters')}
      <p class="lede">The aim is equilibrium: your Ora going where what matters to you is. Give each island dots for how much it matters right now and see that beside its share of your Ora. A gap is worth noticing, not a mistake. Some seasons need more of one thing.</p>
      <div data-rows></div>
      <div class="row end" data-actions></div>`,
  });

  const render = () => {
    $('[data-rows]', body).innerHTML = rowsHtml(ctx);
    const step = currentStep(state)?.type === 'matters';
    const ready = allRated(state);
    $('[data-actions]', body).innerHTML = `
      <button class="btn" data-ora ${weighedIslands(state).length ? '' : 'disabled'}>Move Ora</button>
      ${step ? `<button class="btn primary" data-done ${ready ? '' : 'disabled'}>${ready ? 'Done' : 'Rate every island first'}</button>` : ''}`;
  };
  render();

  body.addEventListener('click', (e) => {
    const el = e.target as HTMLElement;
    if (handleRatingClick(ctx, el)) return render();
    if (el.closest('[data-ora]')) return openOraPanel(ctx);
    if (el.closest('[data-done]')) {
      const r = advanceExercise(state, 'matters', mattersSummary(state), ctx.now());
      ctx.exerciseResult(r);
      ctx.commit();
      closeModal();
    }
  });
}
