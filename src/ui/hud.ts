import { activeProgress, currentStep } from '../core/packs';
import { FREE_COLOR, QUALITIES, qualityName } from '../core/qualities';
import { freeOra, qualityValues } from '../core/rules';
import type { StepType, WorldState } from '../core/types';
import { $, esc, formatOra } from './dom';

const STEP_HINT: Record<StepType, string> = {
  reflect: 'Reflect at any beacon',
  build: 'Build at any beacon',
  milestone: 'Mark a milestone at any beacon',
  raise: 'Raise an island from any beacon',
  allocate: 'Open your Ora',
};

export interface HudHandlers {
  ora(): void;
  journal(): void;
  menu(): void;
  doStep(): void;
  setAside(): void;
}

export class Hud {
  private root = $('#hud');
  private placeEl = $('#hud .where');
  private nameEl = $('#hud .who b');
  private segs = $('#hud .segs');
  private oraText = $('#hud .ora-text');
  private qualitiesEl = $('#hud .qualities');
  private exerciseEl = $('#hud .exercise');
  private promptEl = $('#hud .prompt');
  private lastPrompt = '';

  constructor(handlers: HudHandlers) {
    this.root.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
      if (!btn) return;
      const act = btn.dataset.act as keyof HudHandlers;
      handlers[act]?.();
    });
  }

  show(visible: boolean): void {
    this.root.hidden = !visible;
  }

  update(state: WorldState): void {
    this.nameEl.textContent = state.characterName;
    const total = state.oraTotal;
    const free = freeOra(state);
    const values = qualityValues(state);

    // The one bar everything is split from.
    const parts = QUALITIES.map((q) => ({ name: qualityName(q.id, state), color: q.color, value: values[q.id], free: false }))
      .filter((p) => p.value > 0.001)
      .concat(free > 0.001 ? [{ name: 'Free, resting at Home', color: FREE_COLOR, value: free, free: true }] : []);
    this.segs.innerHTML = parts
      .map(
        (p) =>
          `<span class="${p.free ? 'free' : ''}" style="width:${((p.value / total) * 100).toFixed(2)}%;${p.free ? '' : `background:${p.color}`}" title="${esc(p.name)}: ${formatOra(p.value)}"></span>`,
      )
      .join('');
    this.oraText.innerHTML = `<b>Ora ${formatOra(total)}</b><span>${formatOra(free)} free</span>`;

    const max = Math.max(1, ...QUALITIES.map((q) => values[q.id]));
    this.qualitiesEl.innerHTML = QUALITIES.map((q) => {
      const v = values[q.id];
      return `<div class="q ${v <= 0.001 ? 'zero' : ''}">
        <i style="background:${q.color}"></i>
        <span class="qn">${esc(qualityName(q.id, state))}</span>
        <span class="qv">${formatOra(v)}</span>
        <span class="qb"><span style="width:${((v / max) * 100).toFixed(1)}%;background:${q.color}"></span></span>
      </div>`;
    }).join('');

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
