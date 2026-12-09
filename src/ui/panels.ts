// The in-game panels: tending an island, reflecting, building, raising
// islands, splitting Ora, the journal, exercises and the menu.

import { FORMS, formDef } from '../core/forms';
import {
  activeProgress,
  advanceExercise,
  currentStep,
  decodePack,
  receivePack,
  SAMPLE_PACK,
  setAsideExercise,
  startExercise,
  STEP_TYPES,
} from '../core/packs';
import { randomPrompt } from '../core/prompts';
import { FREE_COLOR, QUALITIES, qualityDef, qualityName } from '../core/qualities';
import {
  addReflection,
  buildCapacity,
  canBuild,
  dormantCount,
  freeOra,
  getIsland,
  isBuildAwake,
  islandVitality,
  MAX_ISLAND_QUALITIES,
  milestoneRewardAvailable,
  qualityValues,
  raiseIsland,
  reflectionRewardAvailable,
  regularBuildCount,
  releaseBuild,
  REWARDS,
  setIslandOra,
  updateIsland,
} from '../core/rules';
import { exportWorld, parseWorld } from '../core/save';
import type { FormId, Island, QualityId, StepType, WorldState } from '../core/types';
import type { GameContext } from './context';
import { $, $$, closeModal, copyText, esc, formatDate, formatOra, openModal, toast } from './dom';

// ------------------------------------------------------------------ shared bits

function qualityChips(state: WorldState, ids: QualityId[]): string {
  if (ids.length === 0) return '';
  return `<div class="chips">${ids
    .map((id) => `<span class="chip"><i style="background:${qualityDef(id).color}"></i>${esc(qualityName(id, state))}</span>`)
    .join('')}</div>`;
}

function qualityDots(ids: QualityId[]): string {
  return ids.map((id) => `<i class="dot" style="background:${qualityDef(id).color}"></i>`).join('');
}

function qualityPicker(state: WorldState, selected: QualityId[]): string {
  return `<div class="picker" role="group" aria-label="Qualities this island feeds">${QUALITIES.map(
    (q) => `<button type="button" class="pick" data-q="${q.id}" aria-pressed="${selected.includes(q.id)}">
      <i style="background:${q.color}"></i><b>${esc(qualityName(q.id, state))}</b><span>${esc(q.id === 'custom' ? 'The quality you named' : q.hint)}</span>
    </button>`,
  ).join('')}</div>`;
}

function wirePicker(root: HTMLElement, onChange?: () => void): () => QualityId[] {
  const buttons = $$('.pick', root);
  const read = () => buttons.filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.dataset.q as QualityId);
  for (const b of buttons) {
    b.addEventListener('click', () => {
      const on = b.getAttribute('aria-pressed') === 'true';
      if (!on && read().length >= MAX_ISLAND_QUALITIES) {
        toast(`An island can feed up to ${MAX_ISLAND_QUALITIES} qualities.`, 'warn');
        return;
      }
      b.setAttribute('aria-pressed', String(!on));
      onChange?.();
    });
  }
  return read;
}

function exerciseBanner(state: WorldState, type: StepType): string {
  const step = currentStep(state);
  const p = activeProgress(state);
  if (!step || !p || step.type !== type) return '';
  return `<div class="ex-banner"><b>${esc(p.pack.title)}</b> · step ${p.step + 1} of ${p.pack.steps.length}<p>${esc(step.prompt)}</p></div>`;
}

function showError(root: HTMLElement, message: string): void {
  let el = root.querySelector<HTMLElement>('.form-error');
  if (!el) {
    el = document.createElement('p');
    el.className = 'form-error';
    el.setAttribute('role', 'alert');
    root.appendChild(el);
  }
  el.textContent = message;
}

function oraBar(state: WorldState): string {
  const values = qualityValues(state);
  const total = state.oraTotal;
  const free = freeOra(state);
  const parts = QUALITIES.filter((q) => values[q.id] > 0.001)
    .map((q) => ({ name: qualityName(q.id, state), color: q.color, value: values[q.id], free: false }))
    .concat(free > 0.001 ? [{ name: 'Free', color: FREE_COLOR, value: free, free: true }] : []);
  return `<div class="big-bar">${parts
    .map(
      (p) =>
        `<span class="${p.free ? 'free' : ''}" style="width:${((p.value / total) * 100).toFixed(2)}%;${p.free ? '' : `background:${p.color}`}" title="${esc(p.name)} ${formatOra(p.value)}"></span>`,
    )
    .join('')}</div>`;
}

function qualityGrid(state: WorldState): string {
  const values = qualityValues(state);
  const total = Math.max(0.01, state.oraTotal);
  return `<div class="q-grid">${QUALITIES.map(
    (q) => `<div class="q-cell"><i style="background:${q.color}"></i><span>${esc(qualityName(q.id, state))}</span><b>${formatOra(values[q.id])}</b>
      <span class="qb"><span style="width:${((values[q.id] / total) * 100).toFixed(1)}%;background:${q.color}"></span></span></div>`,
  ).join('')}</div>`;
}

function buildStatus(island: Island, buildId: string): { awake: boolean; text: string } {
  const build = island.builds.find((b) => b.id === buildId);
  if (!build) return { awake: false, text: '' };
  if (build.milestone) return { awake: true, text: 'Milestones always stand.' };
  if (isBuildAwake(island, build)) return { awake: true, text: 'Awake' };
  const index = island.builds.filter((b) => !b.milestone).findIndex((b) => b.id === buildId);
  const need = index + 1 - buildCapacity(island);
  return { awake: false, text: `Asleep. ${island.name} needs ${need} more Ora to wake it.` };
}

// ------------------------------------------------------------------ island menu

export function openIslandMenu(ctx: GameContext, islandId: string): void {
  const state = ctx.state;
  const island = getIsland(state, islandId);
  const now = ctx.now();
  const cap = buildCapacity(island);
  const built = regularBuildCount(island);
  const asleep = dormantCount(island);
  const vitality = islandVitality(state, island);
  const reflectReward = reflectionRewardAvailable(state, now);
  const milestoneReward = milestoneRewardAvailable(state, now);
  const free = freeOra(state);

  let buildReason = 'Place something that stands for what matters here.';
  if (!canBuild(island)) {
    buildReason = island.home
      ? `Home holds ${cap} builds.`
      : island.ora < 1
        ? 'Give this island at least 1 Ora to build here.'
        : `Full. Each whole Ora holds one build (${cap} now).`;
  }

  const stats = island.home
    ? `<p><b>${formatOra(free)}</b> Ora resting here, not given to any island. Holds ${cap} builds · ${built} built.</p>`
    : `<p><b>${formatOra(island.ora)}</b> Ora · holds ${cap} build${cap === 1 ? '' : 's'} · ${built} built${asleep ? ` · <span class="asleep">${asleep} asleep</span>` : ''}</p>`;

  const step = currentStep(state);
  const listItems = island.builds
    .map((b) => {
      const s = buildStatus(island, b.id);
      return `<li><button class="build-row" data-build="${b.id}">
        <span class="bf">${esc(formDef(b.form).name)}</span>
        <span class="bl">${esc(b.label)}</span>
        <span class="bs ${s.awake ? 'awake' : 'asleep'}">${b.milestone ? 'Milestone' : s.awake ? 'Awake' : 'Asleep'}</span>
      </button></li>`;
    })
    .join('');

  const action = (a: string, title: string, sub: string, opts: { disabled?: boolean; hot?: boolean } = {}) =>
    `<button class="action ${opts.hot ? 'hot' : ''}" data-a="${a}" ${opts.disabled ? 'disabled' : ''}><b>${title}</b><span>${sub}</span></button>`;

  const body = openModal({
    title: island.home ? 'Home' : island.name,
    wide: true,
    html: `
      <div class="island-head">
        ${island.home ? '<p class="lede">The well at Home holds the Ora you have not given to any island.</p>' : qualityChips(state, island.qualities)}
        <div class="vital"><span style="width:${(vitality * 100).toFixed(0)}%"></span></div>
        ${stats}
      </div>
      <div class="actions">
        ${action('reflect', 'Reflect', reflectReward ? `Answer a question about ${island.home ? 'yourself' : esc(island.name)}. +${REWARDS.reflection} Ora` : 'Answer a question. Today’s Ora from reflecting is used up, but it still goes in your journal.', { hot: step?.type === 'reflect' })}
        ${action('build', 'Build here', buildReason, { disabled: !canBuild(island), hot: step?.type === 'build' })}
        ${action('milestone', 'Mark a milestone', `Raise a standing stone for something that happened.${milestoneReward ? ` +${REWARDS.milestone} Ora` : ''}`, { hot: step?.type === 'milestone' })}
        ${action('raise', 'Raise a new island', 'For another part of your life. Stepping stones will lead to it from here.', { hot: step?.type === 'raise' })}
        ${action('ora', 'Move Ora', 'Change how your Ora is split between islands.', { hot: step?.type === 'allocate' })}
        ${island.home ? action('exercises', 'Exercises', state.inbox.length ? `${state.inbox.length} waiting to be opened.` : 'Open a code from a coach, or try a sample.') : action('details', 'Rename or refocus', 'Change its name or the qualities it feeds.')}
        ${island.home ? action('journal', 'Journal', 'Your reflections, Ora history and released builds.') : ''}
      </div>
      <h3 class="sub">On this island</h3>
      ${listItems ? `<ul class="build-list">${listItems}</ul>` : '<p class="empty">Nothing built here yet.</p>'}
    `,
  });

  body.addEventListener('click', (e) => {
    const el = e.target as HTMLElement;
    const buildBtn = el.closest<HTMLElement>('[data-build]');
    if (buildBtn) return openBuildCard(ctx, island.id, buildBtn.dataset.build!);
    const a = el.closest<HTMLElement>('[data-a]')?.dataset.a;
    if (a === 'reflect') openReflect(ctx, island.id);
    else if (a === 'build') openBuildPicker(ctx, island.id, false);
    else if (a === 'milestone') openBuildPicker(ctx, island.id, true);
    else if (a === 'raise') openRaise(ctx, island.id);
    else if (a === 'ora') openOraPanel(ctx);
    else if (a === 'details') openIslandDetails(ctx, island.id);
    else if (a === 'journal') openJournal(ctx);
    else if (a === 'exercises') openExercises(ctx);
  });
}

// ------------------------------------------------------------------ reflect

export function openReflect(ctx: GameContext, islandId: string): void {
  const state = ctx.state;
  const island = getIsland(state, islandId);
  const step = currentStep(state);
  const p = activeProgress(state);
  const fromExercise = step?.type === 'reflect' && p ? p : null;
  let prompt = fromExercise ? step!.prompt : randomPrompt(island);
  const reward = reflectionRewardAvailable(state, ctx.now());

  const body = openModal({
    title: fromExercise ? 'Reflect' : island.home ? 'Reflect at Home' : `Reflect on ${island.name}`,
    html: `
      ${fromExercise ? `<p class="from">From “${esc(fromExercise.pack.title)}”${fromExercise.pack.author ? ` by ${esc(fromExercise.pack.author)}` : ''}</p>` : ''}
      <blockquote class="question" data-q>${esc(prompt)}</blockquote>
      ${fromExercise ? '' : '<button class="btn small ghost" data-another>Another question</button>'}
      <label class="field"><span class="sr">Your answer</span>
        <textarea rows="6" data-text placeholder="Write as much or as little as you like. This stays on this device." autofocus></textarea>
      </label>
      <p class="muted">${reward ? `+${REWARDS.reflection} Ora for this reflection.` : 'You have had today’s Ora from reflecting. This still goes in your journal.'}</p>
      <div class="row end"><button class="btn primary" data-save>Keep this</button></div>`,
  });

  body.querySelector('[data-another]')?.addEventListener('click', () => {
    prompt = randomPrompt(island, prompt);
    $('[data-q]', body).textContent = prompt;
  });
  $('[data-save]', body).addEventListener('click', () => {
    const text = ($('[data-text]', body) as HTMLTextAreaElement).value.trim();
    if (!text) return showError(body, 'Write something first, even a line.');
    const now = ctx.now();
    const { reward: got } = addReflection(state, { islandId: island.id, prompt, text, packId: fromExercise?.pack.id }, now);
    closeModal();
    toast(got ? `+${got} Ora · reflection kept` : 'Kept in your journal', got ? 'ora' : 'info');
    if (fromExercise) ctx.exerciseResult(advanceExercise(state, 'reflect', text, now));
    ctx.commit();
  });
}

// ------------------------------------------------------------------ build and milestone

const LABEL_EXAMPLES: Partial<Record<FormId, string>> = {
  lighthouse: 'e.g. Leading my own projects',
  sapling: 'e.g. Learning Spanish',
  hearth: 'e.g. Sunday dinners',
  workshop: 'e.g. The design practice',
  tower: 'e.g. Head of department one day',
  bench: 'e.g. Morning coffee, no phone',
  garden: 'e.g. Checking in with friends',
  telescope: 'e.g. What comes after this job',
  windmill: 'e.g. The weekly newsletter',
  arch: 'e.g. Leaving the old firm',
  boat: 'e.g. The year abroad',
  bell: 'e.g. Speaking up in meetings',
};

export function openBuildPicker(ctx: GameContext, islandId: string, milestone: boolean): void {
  const state = ctx.state;
  const island = getIsland(state, islandId);

  if (!milestone && !canBuild(island)) {
    const body = openModal({
      title: `Build on ${island.home ? 'Home' : island.name}`,
      html: `${exerciseBanner(state, 'build')}
        <p>${esc(island.home ? 'Home' : island.name)} cannot hold another build right now. Each whole Ora on an island holds one build.</p>
        <div class="row"><button class="btn primary" data-ora>Move Ora</button><button class="btn" data-close-btn>Not now</button></div>
        <p class="muted">You can also release a build you no longer need: open it and choose “Release with gratitude”.</p>`,
    });
    $('[data-ora]', body).addEventListener('click', () => openOraPanel(ctx));
    $('[data-close-btn]', body).addEventListener('click', () => closeModal());
    return;
  }

  const step = currentStep(state);
  const suggested: FormId = step?.type === 'build' && step.form ? step.form : 'lighthouse';
  const reward = milestoneRewardAvailable(state, ctx.now());

  const body = openModal({
    title: milestone ? 'Mark a milestone' : `Build on ${island.home ? 'Home' : island.name}`,
    wide: !milestone,
    html: milestone
      ? `${exerciseBanner(state, 'milestone')}
        <p class="lede">A standing stone for something that happened: a first, a finish, a turning point. Milestones never go dormant and take no build space.</p>
        <label class="field"><span>What happened?</span><input data-label maxlength="60" placeholder="e.g. First paid commission" autofocus></label>
        <label class="field"><span>Anything you want to remember about it <em>(optional)</em></span><textarea data-story rows="4"></textarea></label>
        <p class="muted">${reward ? `+${REWARDS.milestone} Ora when you place it.` : 'You have had today’s Ora from milestones. The stone still stands.'}</p>
        <div class="row end"><button class="btn primary" data-go>Choose where it stands</button></div>`
      : `${exerciseBanner(state, 'build')}
        <div class="forms" role="radiogroup" aria-label="What to build">${FORMS.map(
          (f) => `<button type="button" class="form-card" role="radio" data-form="${f.id}" aria-checked="${f.id === suggested}">
            <b>${esc(f.name)}</b><span>${esc(f.meaning)}</span></button>`,
        ).join('')}</div>
        <label class="field"><span>What does it stand for here?</span><input data-label maxlength="60" placeholder="${esc(LABEL_EXAMPLES[suggested] ?? '')}"></label>
        <label class="field"><span>The story behind it <em>(optional)</em></span><textarea data-story rows="3" placeholder="Why it matters, where it came from, what it asks of you."></textarea></label>
        <div class="row end"><button class="btn primary" data-go>Choose where it goes</button></div>`,
  });

  let form: FormId = milestone ? 'stone' : suggested;
  const labelInput = $('[data-label]', body) as HTMLInputElement;
  for (const card of $$('.form-card', body)) {
    card.addEventListener('click', () => {
      form = card.dataset.form as FormId;
      $$('.form-card', body).forEach((c) => c.setAttribute('aria-checked', String(c === card)));
      labelInput.placeholder = LABEL_EXAMPLES[form] ?? '';
    });
  }
  $('[data-go]', body).addEventListener('click', () => {
    const label = labelInput.value.trim();
    if (!label) return showError(body, milestone ? 'Name what happened.' : 'Name what it stands for, so you remember.');
    const story = ($('[data-story]', body) as HTMLTextAreaElement).value;
    closeModal();
    ctx.startPlacement({ islandId: island.id, form, label, story, milestone });
  });
}

// ------------------------------------------------------------------ raise an island

export function openRaise(ctx: GameContext, fromId: string): void {
  const state = ctx.state;
  const from = getIsland(state, fromId);
  const free = freeOra(state);
  const start = Math.min(2, free);

  const body = openModal({
    title: 'Raise a new island',
    wide: true,
    html: `
      ${exerciseBanner(state, 'raise')}
      <p class="lede">An island is one part of your life: a job, a craft, a person, a place, a project. It will rise near ${esc(from.home ? 'Home' : from.name)}.</p>
      <label class="field"><span>Name it</span><input data-name maxlength="40" placeholder="e.g. The studio, Family, Running, The band" autofocus></label>
      <div class="field"><span>What does it feed? Choose up to ${MAX_ISLAND_QUALITIES}.</span>${qualityPicker(state, [])}</div>
      <div class="field">
        <span>Starting Ora</span>
        <input type="range" data-ora min="0" max="${free.toFixed(1)}" step="0.1" value="${start.toFixed(1)}" ${free <= 0 ? 'disabled' : ''} aria-label="Starting Ora">
        <p class="slider-note" data-note></p>
      </div>
      <div class="row end"><button class="btn primary" data-raise>Raise it</button></div>`,
  });

  const slider = $('[data-ora]', body) as HTMLInputElement;
  const note = $('[data-note]', body);
  const readQualities = wirePicker(body);
  const renderNote = () => {
    const v = Number(slider.value);
    note.textContent =
      free <= 0
        ? 'All your Ora is given out. The island will start bare until you move some Ora to it.'
        : `${formatOra(v)} Ora · holds ${Math.floor(v + 1e-6)} build${Math.floor(v + 1e-6) === 1 ? '' : 's'} · ${formatOra(free - v)} left free at Home`;
  };
  slider.addEventListener('input', renderNote);
  renderNote();

  $('[data-raise]', body).addEventListener('click', () => {
    try {
      const now = ctx.now();
      const island = raiseIsland(
        state,
        { name: ($('[data-name]', body) as HTMLInputElement).value, qualities: readQualities(), ora: Number(slider.value), fromId: from.id },
        now,
      );
      closeModal();
      toast(`${island.name} rises from the sea`, 'info');
      ctx.exerciseResult(advanceExercise(state, 'raise', island.name, now));
      ctx.commit();
    } catch (err) {
      showError(body, (err as Error).message);
    }
  });
}

export function openIslandDetails(ctx: GameContext, islandId: string): void {
  const state = ctx.state;
  const island = getIsland(state, islandId);
  const body = openModal({
    title: `Rename or refocus`,
    wide: true,
    html: `
      <label class="field"><span>Name</span><input data-name maxlength="40" value="${esc(island.name)}"></label>
      <div class="field"><span>What it feeds (up to ${MAX_ISLAND_QUALITIES})</span>${qualityPicker(state, island.qualities)}</div>
      <div class="row end"><button class="btn" data-back>Back</button><button class="btn primary" data-save>Save</button></div>`,
  });
  const read = wirePicker(body);
  $('[data-back]', body).addEventListener('click', () => openIslandMenu(ctx, islandId));
  $('[data-save]', body).addEventListener('click', () => {
    try {
      updateIsland(state, islandId, { name: ($('[data-name]', body) as HTMLInputElement).value, qualities: read() });
      ctx.commit();
      openIslandMenu(ctx, islandId);
    } catch (err) {
      showError(body, (err as Error).message);
    }
  });
}

// ------------------------------------------------------------------ a single build

export function openBuildCard(ctx: GameContext, islandId: string, buildId: string): void {
  const state = ctx.state;
  const island = getIsland(state, islandId);
  const build = island.builds.find((b) => b.id === buildId);
  if (!build) return;
  const form = formDef(build.form);
  const status = buildStatus(island, build.id);

  const body = openModal({
    title: build.label,
    html: `
      <p class="from">${esc(form.name)} on ${esc(island.home ? 'Home' : island.name)} · since ${esc(formatDate(build.createdAt))}</p>
      <p class="meaning">${esc(form.meaning)}</p>
      <div class="story" data-view>${build.story ? esc(build.story).replace(/\n/g, '<br>') : '<span class="muted">No story yet.</span>'}</div>
      <p class="status ${status.awake ? 'awake' : 'asleep'}">${esc(status.text)}</p>
      <div class="edit" data-edit hidden>
        <label class="field"><span>Name</span><input data-label maxlength="60" value="${esc(build.label)}"></label>
        <label class="field"><span>Story</span><textarea data-story rows="4">${esc(build.story)}</textarea></label>
        <div class="row end"><button class="btn primary" data-save>Save</button></div>
      </div>
      <div class="release" data-release-box hidden>
        <p>Releasing takes it off the island and frees its space. It is kept in the Driftwood section of your journal, with your note.</p>
        <label class="field"><span>A few words to it <em>(optional)</em></span><textarea data-note rows="3" placeholder="Thank you for…"></textarea></label>
        <div class="row end"><button class="btn" data-cancel>Keep it</button><button class="btn warm" data-confirm>Release</button></div>
      </div>
      <div class="row" data-buttons>
        <button class="btn" data-edit-btn>Edit</button>
        <button class="btn ghost" data-release>Release with gratitude</button>
      </div>`,
  });

  const show = (sel: string, on: boolean) => (($(sel, body) as HTMLElement).hidden = !on);
  $('[data-edit-btn]', body).addEventListener('click', () => {
    show('[data-edit]', true);
    show('[data-buttons]', false);
  });
  $('[data-save]', body).addEventListener('click', () => {
    const label = ($('[data-label]', body) as HTMLInputElement).value.trim().slice(0, 60);
    if (!label) return showError(body, 'It needs a name.');
    build.label = label;
    build.story = ($('[data-story]', body) as HTMLTextAreaElement).value.trim().slice(0, 2000);
    ctx.commit();
    openBuildCard(ctx, islandId, buildId);
  });
  $('[data-release]', body).addEventListener('click', () => {
    show('[data-release-box]', true);
    show('[data-buttons]', false);
  });
  $('[data-cancel]', body).addEventListener('click', () => {
    show('[data-release-box]', false);
    show('[data-buttons]', true);
  });
  $('[data-confirm]', body).addEventListener('click', () => {
    releaseBuild(state, islandId, buildId, ($('[data-note]', body) as HTMLTextAreaElement).value, ctx.now());
    closeModal();
    toast(`Released “${build.label}” with gratitude`);
    ctx.commit();
  });
}

// ------------------------------------------------------------------ splitting Ora

export function openOraPanel(ctx: GameContext): void {
  const state = ctx.state;
  const islands = state.islands.filter((i) => !i.home);
  const step = currentStep(state);
  const allocStep = step?.type === 'allocate';

  const body = openModal({
    title: 'Your Ora',
    wide: true,
    html: `
      ${exerciseBanner(state, 'allocate')}
      <p class="lede">Ora is your time and energy. There is only so much, and every island draws on the same supply. To give one island more, take it from another or from what rests at Home.</p>
      <div data-bar></div>
      <p class="ora-summary" data-summary></p>
      ${
        islands.length === 0
          ? '<p class="empty">No islands yet. Raise one from the well at Home.</p>'
          : `<div class="alloc-list">${islands
              .map(
                (i) => `<div class="alloc" data-id="${i.id}">
                  <div class="alloc-top"><span class="alloc-name">${qualityDots(i.qualities)} ${esc(i.name)}</span><output data-out></output></div>
                  <input type="range" min="0" step="0.1" value="${i.ora.toFixed(1)}" aria-label="Ora for ${esc(i.name)}">
                  <div class="alloc-note" data-note></div>
                </div>`,
              )
              .join('')}</div>`
      }
      <h3 class="sub">What it adds up to</h3>
      <div data-q></div>
      <p class="muted">Moving Ora away puts an island’s newest builds to sleep. Nothing is lost: give the Ora back and they wake.</p>
      <div class="row end"><button class="btn primary" data-done>${allocStep ? 'This is how I want it' : 'Done'}</button></div>`,
  });

  const refresh = () => {
    const free = freeOra(state);
    $('[data-bar]', body).innerHTML = oraBar(state);
    $('[data-summary]', body).innerHTML = `<b>${formatOra(state.oraTotal)}</b> Ora in all · <b>${formatOra(free)}</b> free at Home`;
    $('[data-q]', body).innerHTML = qualityGrid(state);
    for (const row of $$('.alloc', body)) {
      const island = getIsland(state, row.dataset.id!);
      const input = row.querySelector('input')!;
      input.max = (island.ora + free).toFixed(1);
      input.disabled = island.ora + free <= 0;
      row.querySelector('[data-out]')!.textContent = formatOra(island.ora);
      const cap = buildCapacity(island);
      const built = regularBuildCount(island);
      const asleep = dormantCount(island);
      row.querySelector('[data-note]')!.innerHTML = `Holds ${cap} · ${built} built${asleep ? ` · <span class="asleep">${asleep} asleep</span>` : ''}`;
    }
  };

  for (const row of $$('.alloc', body)) {
    const input = row.querySelector('input')!;
    input.addEventListener('input', () => {
      const set = setIslandOra(state, row.dataset.id!, Number(input.value));
      input.value = set.toFixed(1);
      refresh();
      ctx.commit();
    });
  }
  refresh();

  $('[data-done]', body).addEventListener('click', () => {
    closeModal();
    if (allocStep) {
      const summary = islands.map((i) => `${i.name}: ${formatOra(i.ora)}`).join(', ') + `; free ${formatOra(freeOra(state))}`;
      ctx.exerciseResult(advanceExercise(state, 'allocate', summary, ctx.now()));
      ctx.commit();
    }
  });
}

// ------------------------------------------------------------------ journal

type JournalTab = 'reflections' | 'ora' | 'driftwood' | 'exercises';

export function openJournal(ctx: GameContext, tab: JournalTab = 'reflections'): void {
  const state = ctx.state;
  const tabs: { id: JournalTab; label: string }[] = [
    { id: 'reflections', label: 'Reflections' },
    { id: 'ora', label: 'Ora' },
    { id: 'driftwood', label: 'Driftwood' },
    { id: 'exercises', label: 'Exercises' },
  ];
  const body = openModal({
    title: `${state.characterName}’s journal`,
    wide: true,
    html: `<div class="tabs" role="tablist">${tabs
      .map((t) => `<button role="tab" data-tab="${t.id}" aria-selected="${t.id === tab}">${t.label}</button>`)
      .join('')}</div><div class="tab-body" data-body></div>`,
  });
  const islandName = (id: string) => {
    const i = state.islands.find((x) => x.id === id);
    return i ? (i.home ? 'Home' : i.name) : 'A sunken island';
  };
  const render = (t: JournalTab) => {
    $$('[data-tab]', body).forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === t)));
    const el = $('[data-body]', body);
    if (t === 'reflections') {
      const list = [...state.reflections].reverse();
      el.innerHTML = list.length
        ? list
            .map(
              (r) => `<article class="entry"><header><b>${esc(islandName(r.islandId))}</b><span>${esc(formatDate(r.createdAt))}</span></header>
                <p class="q">${esc(r.prompt)}</p><p>${esc(r.text).replace(/\n/g, '<br>')}</p></article>`,
            )
            .join('')
        : '<p class="empty">No reflections yet. Every beacon has a question waiting.</p>';
    } else if (t === 'ora') {
      el.innerHTML = `<p class="lede">Ora grows slowly: ${REWARDS.reflection} for a reflection (${REWARDS.reflectionsPerDay} a day), ${REWARDS.milestone} for a milestone (${REWARDS.milestonesPerDay} a day), a coach’s exercise the first time you finish it, and a small tide when you come back after a day or more.</p>
        <ul class="log">${[...state.oraLog]
          .reverse()
          .map((e) => `<li><b>+${formatOra(e.amount)}</b><span>${esc(e.reason)}</span><time>${esc(formatDate(e.at))}</time></li>`)
          .join('')}</ul>`;
    } else if (t === 'driftwood') {
      const list = [...state.released].reverse();
      el.innerHTML = list.length
        ? `<p class="lede">Things you released with gratitude.</p>` +
          list
            .map(
              (r) => `<article class="entry"><header><b>${esc(r.build.label)}</b><span>${esc(formDef(r.build.form).name)} from ${esc(r.islandName)} · ${esc(formatDate(r.build.createdAt))} to ${esc(formatDate(r.releasedAt))}</span></header>
                ${r.build.story ? `<p>${esc(r.build.story)}</p>` : ''}${r.note ? `<p class="note">“${esc(r.note)}”</p>` : ''}</article>`,
            )
            .join('')
        : '<p class="empty">Nothing released yet. When something has served its time, you can release it from its card and it will be kept here.</p>';
    } else {
      const done = state.exercises.filter((e) => e.completedAt);
      el.innerHTML = done.length
        ? done
            .map(
              (e) => `<article class="entry"><header><b>${esc(e.pack.title)}</b><span>${e.pack.author ? `${esc(e.pack.author)} · ` : ''}${esc(formatDate(e.completedAt!))}</span></header>
                <ol class="answers">${e.pack.steps.map((s, i) => `<li><p class="q">${esc(s.prompt)}</p><p>${esc(e.answers[i] ?? '')}</p></li>`).join('')}</ol></article>`,
            )
            .join('')
        : '<p class="empty">No exercises finished yet.</p>';
    }
  };
  body.addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-tab]')?.dataset.tab as JournalTab | undefined;
    if (t) render(t);
  });
  render(tab);
}

// ------------------------------------------------------------------ exercises

export function openExercises(ctx: GameContext): void {
  const state = ctx.state;
  const typeLabel = (t: StepType) => STEP_TYPES.find((s) => s.type === t)?.label ?? t;
  const packCard = (packId: string, waiting: boolean) => {
    const pack = waiting ? state.inbox.find((p) => p.id === packId)! : state.exercises.find((e) => e.pack.id === packId)!.pack;
    const progress = state.exercises.find((e) => e.pack.id === packId);
    const active = state.activeExercise === packId;
    const status = active
      ? `In progress · step ${progress!.step + 1} of ${pack.steps.length}`
      : progress?.completedAt
        ? `Finished ${formatDate(progress.completedAt)}`
        : progress
          ? `Set aside at step ${progress.step + 1}`
          : `+${formatOra(pack.reward)} Ora when finished`;
    const button = active ? '' : `<button class="btn primary small" data-start="${esc(pack.id)}">${progress?.completedAt ? 'Play again' : progress ? 'Carry on' : 'Begin'}</button>`;
    return `<article class="pack">
      <header><b>${esc(pack.title)}</b>${pack.author ? `<span>from ${esc(pack.author)}</span>` : ''}</header>
      ${pack.intro ? `<p>${esc(pack.intro)}</p>` : ''}
      <ol>${pack.steps.map((s) => `<li><em>${esc(typeLabel(s.type))}.</em> ${esc(s.prompt)}</li>`).join('')}</ol>
      <div class="row"><span class="muted">${esc(status)}</span>${button}</div>
    </article>`;
  };

  const sampleKnown = state.inbox.some((p) => p.id === SAMPLE_PACK.id) || state.exercises.some((e) => e.pack.id === SAMPLE_PACK.id);
  const body = openModal({
    title: 'Exercises',
    wide: true,
    html: `
      <p class="lede">Exercises are short guided activities, usually from a coach, that you play inside your own world. They arrive as a code. Nothing you write is sent anywhere.</p>
      ${state.inbox.length ? `<h3 class="sub">Waiting</h3>${state.inbox.map((p) => packCard(p.id, true)).join('')}` : ''}
      ${state.exercises.length ? `<h3 class="sub">Yours</h3>${state.exercises.map((e) => packCard(e.pack.id, false)).join('')}` : ''}
      <h3 class="sub">Open a code</h3>
      <label class="field"><span class="sr">Exercise code or link</span><textarea data-code rows="3" placeholder="Paste a code that starts with ARCH1., or a link containing one"></textarea></label>
      <div class="row">
        <button class="btn" data-open>Open code</button>
        ${sampleKnown ? '' : '<button class="btn ghost" data-sample>Try a sample exercise</button>'}
      </div>`,
  });

  body.addEventListener('click', (e) => {
    const el = e.target as HTMLElement;
    const start = el.closest<HTMLElement>('[data-start]')?.dataset.start;
    if (start) {
      startExercise(state, start, ctx.now());
      ctx.commit();
      closeModal();
      const p = activeProgress(state);
      toast(`Started “${p?.pack.title ?? 'exercise'}”. Follow the steps in the corner.`);
      return;
    }
    if (el.closest('[data-sample]')) {
      receivePack(state, SAMPLE_PACK);
      ctx.commit();
      openExercises(ctx);
      return;
    }
    if (el.closest('[data-open]')) {
      try {
        const pack = decodePack(($('[data-code]', body) as HTMLTextAreaElement).value);
        const result = receivePack(state, pack);
        if (result === 'already-played') toast('You already have this exercise. You can play it again below.');
        if (result === 'already-waiting') toast('That exercise is already waiting.');
        ctx.commit();
        openExercises(ctx);
      } catch (err) {
        showError(body, (err as Error).message);
      }
    }
  });
}

export function doCurrentStep(ctx: GameContext): void {
  const step = currentStep(ctx.state);
  if (!step) return;
  const here = ctx.currentIslandId();
  if (step.type === 'reflect') openReflect(ctx, here);
  else if (step.type === 'build') openBuildPicker(ctx, here, false);
  else if (step.type === 'milestone') openBuildPicker(ctx, here, true);
  else if (step.type === 'raise') openRaise(ctx, here);
  else openOraPanel(ctx);
}

export function setAside(ctx: GameContext): void {
  setAsideExercise(ctx.state);
  ctx.commit();
  toast('Exercise set aside. Carry on from Exercises at Home.');
}

// ------------------------------------------------------------------ menu, save and load

export function openMenu(ctx: GameContext): void {
  const body = openModal({
    title: 'Menu',
    html: `
      <div class="menu-list">
        <button class="btn" data-m="resume">Back to the archipelago</button>
        <button class="btn" data-m="journal">Journal</button>
        <button class="btn" data-m="exercises">Exercises</button>
        <button class="btn" data-m="help">How to play</button>
        <button class="btn" data-m="save">Save a copy of this world</button>
        <button class="btn" data-m="load">Load a saved world</button>
        <button class="btn" data-m="title">Title screen</button>
        <button class="btn ghost danger" data-m="delete">Delete this world</button>
      </div>
      <p class="muted">${
        ctx.storageOk
          ? 'Your world is saved in this browser as you play. It is not sent anywhere. Save a copy to move it to another device.'
          : 'This browser is not letting the game save. Use “Save a copy” before you leave, or your world will be lost.'
      }</p>`,
  });
  body.addEventListener('click', (e) => {
    const m = (e.target as HTMLElement).closest<HTMLElement>('[data-m]')?.dataset.m;
    if (m === 'resume') closeModal();
    else if (m === 'journal') openJournal(ctx);
    else if (m === 'exercises') openExercises(ctx);
    else if (m === 'help') openHelp();
    else if (m === 'save') openSaveCopy(ctx);
    else if (m === 'load') openLoad((state) => ctx.replaceWorld(state));
    else if (m === 'title') {
      closeModal();
      ctx.exitToTitle();
    } else if (m === 'delete') openDelete(ctx);
  });
}

export function openHelp(): void {
  openModal({
    title: 'How to play',
    wide: true,
    html: `
      <div class="help">
        <section><h3>Moving</h3>
          <p><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or arrow keys to walk, <kbd>Shift</kbd> to run, <kbd>Space</kbd> to jump. Drag with the mouse to look around, scroll to zoom. On a touch screen, drag on the left to walk and on the right to look.</p>
          <p><kbd>E</kbd> to use whatever you are next to. <kbd>Tab</kbd> opens your Ora, <kbd>J</kbd> your journal, <kbd>Esc</kbd> this menu.</p></section>
        <section><h3>Ora</h3>
          <p>Ora is your time and energy. You start with 10. Every island draws on it, so giving more to one means taking from another. Ora that isn’t given anywhere rests in the well at Home.</p>
          <p>It grows slowly: by reflecting, marking milestones, finishing exercises and coming back after time away.</p></section>
        <section><h3>Islands and qualities</h3>
          <p>Raise an island for each part of your life and choose which qualities it feeds. The bar at the top shows your Ora split by quality: what your islands add up to.</p></section>
        <section><h3>Building and letting go</h3>
          <p>Each whole Ora on an island holds one build. Choose a form for its meaning, then name it for yours. If you move Ora away, the newest builds fall asleep until it comes back. When something has served its time, release it with gratitude and it is kept in your journal.</p></section>
      </div>`,
  });
}

function download(filename: string, text: string): void {
  try {
    const blob = new Blob([text], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  } catch {
    /* some embedded viewers block downloads; Copy still works */
  }
}

function openSaveCopy(ctx: GameContext): void {
  const text = exportWorld(ctx.state);
  // Embedded viewers (such as a shared page) block downloads, so only offer Copy there.
  let embedded = true;
  try {
    embedded = window.self !== window.top;
  } catch {
    embedded = true;
  }
  const body = openModal({
    title: 'Save a copy',
    html: `
      <p class="lede">This is your whole world as text. Keep it somewhere safe, or load it on another device.</p>
      <textarea class="code" rows="6" readonly data-text>${esc(text)}</textarea>
      <div class="row"><button class="btn primary" data-copy>Copy</button>${embedded ? '' : '<button class="btn" data-dl>Download file</button>'}</div>
      <p class="muted">${embedded ? 'Copy it and paste it into a note or text file.' : 'If the download does nothing here, use Copy and paste it into a text file.'}</p>`,
  });
  const area = $('[data-text]', body) as HTMLTextAreaElement;
  $('[data-copy]', body).addEventListener('click', async () => {
    toast((await copyText(text, area)) ? 'Copied' : 'Selected. Copy it with your keyboard.');
  });
  body.querySelector('[data-dl]')?.addEventListener('click', () => {
    const safe = ctx.state.characterName.replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'world';
    download(`archipelago-${safe}.json`, text);
  });
}

export function openLoad(onLoaded: (state: WorldState) => void): void {
  const body = openModal({
    title: 'Load a saved world',
    html: `
      <p class="lede">Loading replaces the world in this browser.</p>
      <label class="field"><span>Choose a file</span><input type="file" accept=".json,application/json,text/plain" data-file></label>
      <label class="field"><span>Or paste the text</span><textarea class="code" rows="5" data-text></textarea></label>
      <div class="row end"><button class="btn primary" data-load>Load</button></div>`,
  });
  const area = $('[data-text]', body) as HTMLTextAreaElement;
  ($('[data-file]', body) as HTMLInputElement).addEventListener('change', async (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (file) area.value = await file.text();
  });
  $('[data-load]', body).addEventListener('click', () => {
    try {
      const state = parseWorld(area.value);
      closeModal();
      onLoaded(state);
    } catch (err) {
      showError(body, (err as Error).message);
    }
  });
}

function openDelete(ctx: GameContext): void {
  const body = openModal({
    title: 'Delete this world?',
    html: `
      <p>This removes ${esc(ctx.state.characterName)}’s world from this browser, including every reflection. It cannot be undone. Save a copy first if you might want it back.</p>
      <div class="row end"><button class="btn" data-no>Keep it</button><button class="btn danger" data-yes>Delete</button></div>`,
  });
  $('[data-no]', body).addEventListener('click', () => openMenu(ctx));
  $('[data-yes]', body).addEventListener('click', () => {
    closeModal();
    ctx.deleteWorld();
  });
}
