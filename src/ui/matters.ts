// What matters, beside where the Ora goes: the player rates each island and a
// dumbbell per island shows its share of what matters (ring) and its share of
// the Ora given to islands (dot). The gap is spelled out in words underneath.

import { allRated, MATTERS_MAX, mattersRows, mattersSummary, setMatters, weighedIslands, type MattersRow } from '../core/matters';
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
  const less = rows.filter((r) => r.gap === 'less').map((r) => r.island.name);
  const more = rows.filter((r) => r.gap === 'more').map((r) => r.island.name);
  const rated = rows.filter((r) => r.gap !== null).length;
  const headline =
    rated === 0
      ? 'Give each island a few dots for how much it matters to you right now. There are no right answers.'
      : less.length || more.length
        ? [less.length ? `Gets less than it matters: <b>${esc(less.join(', '))}</b>.` : '', more.length ? `Gets more than it matters: <b>${esc(more.join(', '))}</b>.` : '']
            .filter(Boolean)
            .join(' ')
        : 'Your Ora goes roughly where what matters to you is.';
  return `
    <p class="matters-headline">${headline}</p>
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

export function openMatters(ctx: GameContext): void {
  const state = ctx.state;
  const body = openModal({
    title: 'What matters',
    wide: true,
    html: `
      ${exerciseBanner(state, 'matters')}
      <p class="lede">How much does each island matter to you? Set the dots, then see it beside where your Ora goes. A gap is not a mistake: some seasons need more of one thing. It is worth noticing.</p>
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
