import { activeProgress, currentStep } from '../core/packs';
import { QUALITIES, qualityName } from '../core/qualities';
import { freeOra, islandCount, qualityValues, upkeepOra } from '../core/rules';
import type { StepType, WorldState } from '../core/types';
import { $, esc, formatOra } from './dom';
import { equilibriumShort } from './matters';
import { oraBarSegments } from './panels';

const DETAILS_KEY = 'archipelago.hud.details';

const STEP_HINT: Record<StepType, string> = {
  reflect: 'Reflect at any beacon',
  build: 'Build at an island’s beacon',
  milestone: 'Mark a milestone at an island’s beacon',
  raise: 'Raise an island from any beacon',
  allocate: 'Open your Ora',
  island: 'An island is waiting to rise',
  matters: 'Open Equilibrium from the menu or your Ora',
};

export interface HudHandlers {
  ora(): void;
  matters(): void;
  map(): void;
  journal(): void;
  menu(): void;
  goto(): void;
  autoplace(): void;
  doStep(): void;
  setAside(): void;
}

export class Hud {
  private root = $('#hud');
  private placeEl = $('#hud .where');
  private nameEl = $('#hud .who b');
  private segs = $('#hud .segs');
  private oraText = $('#hud .ora-text');
  private toggleEl = $('#hud .ora-toggle');
  private detailsEl = $('#hud .ora-details');
  private detailsOpen = false;
  private lastState: WorldState | null = null;
  private exerciseEl = $('#hud .exercise');
  private promptEl = $('#hud .prompt');
  private buttonsEl = $('#hud .hud-buttons');
  private lastPrompt = '';

  constructor(handlers: HudHandlers) {
    try {
      this.detailsOpen = localStorage.getItem(DETAILS_KEY) === '1';
    } catch {
      /* storage blocked: start closed */
    }
    this.root.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
      if (!btn) return;
      // Don't leave focus on a HUD button, or Space (jump) would press it again;
      // unless Tab moves between buttons, when focus is where the player put it.
      if (!document.documentElement.classList.contains('tab-moves')) btn.blur();
      if (btn.dataset.act === 'details') return this.setDetails(!this.detailsOpen);
      const act = btn.dataset.act as keyof HudHandlers;
      handlers[act]?.();
    });
    this.applyDetails();
    // When the buttons wrap onto a second row, keep the exercise card below them.
    new ResizeObserver(() => this.placeExercise()).observe(this.buttonsEl);
    window.addEventListener('resize', () => this.placeExercise());
  }

  private placeExercise(): void {
    const el = this.exerciseEl;
    if (el.hidden || window.innerWidth <= 760) {
      el.style.top = '';
      return;
    }
    const ts = Number(getComputedStyle(document.documentElement).getPropertyValue('--ts')) || 1;
    const below = this.buttonsEl.getBoundingClientRect().bottom - this.root.getBoundingClientRect().top + 8;
    el.style.top = below > 76 * ts ? `${Math.round(below)}px` : '';
  }

  /** Open or close the drop-down under the Ora bar. */
  setDetails(open: boolean): void {
    this.detailsOpen = open;
    try {
      localStorage.setItem(DETAILS_KEY, open ? '1' : '0');
    } catch {
      /* storage blocked: fine for this session */
    }
    this.applyDetails();
  }

  private applyDetails(): void {
    this.detailsEl.hidden = !this.detailsOpen;
    this.toggleEl.setAttribute('aria-expanded', String(this.detailsOpen));
    this.root.classList.toggle('details-open', this.detailsOpen);
    if (this.detailsOpen && this.lastState) this.renderDetails(this.lastState);
  }

  /** The qualities, upkeep and free Ora behind the bar, with a way into the Ora panel and Equilibrium. */
  private renderDetails(state: WorldState): void {
    const values = qualityValues(state);
    const total = Math.max(0.01, state.oraTotal);
    const islands = islandCount(state);
    const upkeep = upkeepOra(state);
    const free = freeOra(state);
    // One row: a swatch, the name, the amount, and a thin bar of its share of all the Ora.
    const row = (name: string, value: number, swatch: string, bar: string) => `<div class="q-row ${value <= 0.001 ? 'zero' : ''}">
        ${swatch}<span class="qn">${esc(name)}</span><span class="qv">${formatOra(value)}</span>
        <span class="qb"><span style="width:${((value / total) * 100).toFixed(1)}%;${bar}"></span></span>
      </div>`;
    const qualities = QUALITIES.map((q) =>
      row(qualityName(q.id, state), values[q.id], `<i data-q="${q.id}" style="background:${q.color}"></i>`, `background:${q.color}`),
    ).join('');
    const eq = equilibriumShort(state);
    this.detailsEl.innerHTML = `
      <div class="q-list">${qualities}</div>
      <div class="q-list rest">
        ${row(`Upkeep${islands ? ` (${islands} island${islands === 1 ? '' : 's'})` : ''}`, upkeep, '<i class="sw upkeep"></i>', 'background:#c6bdab')}
        ${row('Free at Home', free, '<i class="sw free"></i>', 'background:#f2d185')}
      </div>
      <div class="details-actions">
        ${eq ? `<button class="btn small" data-act="matters">Equilibrium: ${esc(eq)}</button>` : ''}
        <button class="btn small primary" data-act="ora">Move Ora</button>
      </div>`;
  }

  show(visible: boolean): void {
    this.root.hidden = !visible;
  }

  update(state: WorldState): void {
    this.nameEl.textContent = state.characterName;
    const total = state.oraTotal;
    const free = freeOra(state);
    this.lastState = state;

    // The one bar everything is split from. The arrow opens the details behind it.
    this.segs.innerHTML = oraBarSegments(state);
    this.oraText.innerHTML = `<b>Ora ${formatOra(total)}</b><span>${formatOra(free)} free <svg class="caret" viewBox="0 0 12 8" aria-hidden="true"><path d="M1 1.5 L6 6.5 L11 1.5" /></svg></span>`;
    if (this.detailsOpen) this.renderDetails(state);

    const p = activeProgress(state);
    const step = currentStep(state);
    if (p && step) {
      this.exerciseEl.hidden = false;
      this.exerciseEl.innerHTML = `
        <div class="ex-title">${esc(p.pack.title)}</div>
        <div class="ex-step">Step ${p.step + 1} of ${p.pack.steps.length} · ${esc(STEP_HINT[step.type])}</div>
        <p>${esc(step.prompt)}</p>
        <div class="ex-actions">
          <button class="btn small primary" data-act="doStep">Do this now</button>
          <button class="btn small ghost" data-act="setAside">Set aside</button>
        </div>`;
    } else {
      this.exerciseEl.hidden = true;
    }
    this.placeExercise();
  }

  setPlace(name: string): void {
    if (this.placeEl.textContent !== name) this.placeEl.textContent = name;
  }

  setPrompt(html: string): void {
    if (html === this.lastPrompt) return;
    this.lastPrompt = html;
    this.promptEl.innerHTML = html;
    this.promptEl.hidden = !html;
  }
}
