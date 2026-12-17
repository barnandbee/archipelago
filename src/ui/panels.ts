// The in-game panels: tending an island, reflecting, building, raising
// islands, splitting Ora, the journal, exercises and the menu.

import { FORMS, formDef } from '../core/forms';
import {
  activeProgress,
  advanceExercise,
  currentStep,
  decodePack,
  exerciseIslandBlocker,
  raiseExerciseIsland,
  receivePack,
  SAMPLE_PACKS,
  setAsideExercise,
  startExercise,
  STEP_TYPES,
  stopExercise,
  visitingIslands,
} from '../core/packs';
import { randomPrompt } from '../core/prompts';
import { QUALITIES, qualityDef, qualityName } from '../core/qualities';
import {
  addReflection,
  buildCapacity,
  canBuild,
  canRaiseIsland,
  dormantCount,
  floorStep,
  FREE_BUILDS,
  freeOra,
  getIsland,
  GROWTH_BANDS,
  growthFor,
  growthRate,
  homeIsland,
  isVisiting,
  isBuildAwake,
  islandCount,
  islandNameById,
  islandVitality,
  ISLAND_UPKEEP,
  MAX_ISLAND_QUALITIES,
  maxIslandOra,
  milestoneRewardAvailable,
  ORA_STEP,
  qualityValues,
  raiseIsland,
  reflectionRewardAvailable,
  regularBuildCount,
  releaseBuild,
  releaseIsland,
  REWARDS,
  setIslandOra,
  STARTING_ORA,
  updateIsland,
  upkeepOra,
} from '../core/rules';
import { exportWorld, parseWorld } from '../core/save';
import { oraSplit } from '../core/split';
import type { ExerciseStep, FormId, Island, QualityId, StepType, WorldState } from '../core/types';
import type { GameContext } from './context';
import { accessPrefs, openAccessibility } from './access';
import { $, $$, closeModal, copyText, esc, formatDate, formatOra, openModal, setModalTitle, toast } from './dom';
import { mountTagPicker, openLabels, tagChips } from './labels';
import { openMap } from './map';
import { equilibriumShort, handleRatingClick, openMatters, ratingControl } from './matters';
import { openTapestry } from './tapestry';
import logoUrl from '../icons/future-referenced.png';

// ------------------------------------------------------------------ shared bits

function qualityChips(state: WorldState, ids: QualityId[]): string {
  if (ids.length === 0) return '';
  return `<div class="chips">${ids
    .map((id) => `<span class="chip"><i style="background:${qualityDef(id).color}"></i>${esc(qualityName(id, state))}</span>`)
    .join('')}</div>`;
}

export function qualityDots(ids: QualityId[]): string {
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

export function exerciseBanner(state: WorldState, type: StepType): string {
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

export function oraBarSegments(state: WorldState): string {
  const total = Math.max(0.01, state.oraTotal);
  return oraSplit(state)
    .map(
      (p) =>
        `<span class="${p.kind === 'quality' ? '' : p.kind}"${p.id ? ` data-q="${p.id}"` : ''} style="width:${((p.value / total) * 100).toFixed(2)}%;${p.kind === 'quality' ? `background:${p.color}` : ''}" title="${esc(p.name)}: ${formatOra(p.value)}"></span>`,
    )
    .join('');
}

function oraBar(state: WorldState): string {
  return `<div class="big-bar">${oraBarSegments(state)}</div>`;
}

/** Plain words for how fast Ora grows at the moment. */
function growthNote(state: WorldState): string {
  const rate = growthRate(state.oraTotal);
  const [full, half] = GROWTH_BANDS;
  if (rate >= 1) return `Ora grows at full pace until you have ${full.upTo}, then at half pace until ${half.upTo}, then slowly.`;
  if (rate >= 0.5) return `You have more than ${full.upTo} Ora, so it now grows at half pace. Past ${half.upTo} it grows slowly.`;
  return `You have more than ${half.upTo} Ora, so it now grows slowly. More Ora won’t solve everything: choosing does.`;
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
  if (build.gift) return { awake: true, text: 'A gift from the hermit crab. It takes no room and never falls asleep.' };
  if (isBuildAwake(island, build)) return { awake: true, text: 'Awake' };
  const index = island.builds.filter((b) => !b.milestone && !b.gift).findIndex((b) => b.id === buildId);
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

  const visiting = isVisiting(island);
  let buildReason = 'Place something that stands for what matters here.';
  if (!canBuild(island)) {
    buildReason = island.coach?.leaving
      ? 'Its exercise has ended, so it takes no more builds.'
      : visiting
        ? `Full. This island holds ${cap} builds while the exercise runs.`
        : `Full. It holds one build, plus one for each whole Ora (${cap} now).`;
  }
  const others = state.islands.length - 1;

  const from = island.coach
    ? `<p class="from-coach">From the exercise “${esc(island.coach.packTitle)}”${island.coach.author ? ` by ${esc(island.coach.author)}` : ''}.${
        island.coach.leaving
          ? ' The exercise has ended. The island sinks back into the sea once you are back on Home, and anything built here goes to your driftwood.'
          : visiting
            ? ' It needs no Ora and leaves once the exercise ends and you are back on Home. What you build here goes to your driftwood then.'
            : ''
      }</p>`
    : '';
  const stats = island.home
    ? `<p><b>${formatOra(free)}</b> Ora resting here, not given to any island.</p>`
    : visiting
      ? `<p>${island.coach?.leaving ? 'Leaving' : `Holds ${cap} builds while the exercise runs`} · ${built} built</p>`
      : `<p><b>${formatOra(island.ora)}</b> Ora · holds ${cap} build${cap === 1 ? '' : 's'} · ${built} built${asleep ? ` · <span class="asleep">${asleep} asleep</span>` : ''}</p>`;

  const step = currentStep(state);
  const listItems = island.builds
    .map((b) => {
      const s = buildStatus(island, b.id);
      return `<li><button class="build-row" data-build="${b.id}">
        <span class="bf">${esc(formDef(b.form).name)}</span>
        <span class="bl">${esc(b.label)}</span>
        <span class="bs ${s.awake ? 'awake' : 'asleep'}">${b.milestone ? 'Milestone' : b.gift ? 'Gift' : s.awake ? 'Awake' : 'Asleep'}</span>
      </button></li>`;
    })
    .join('');

  const action = (a: string, title: string, sub: string, opts: { disabled?: boolean; hot?: boolean } = {}) =>
    `<button class="action ${opts.hot ? 'hot' : ''}" data-a="${a}" ${opts.disabled ? 'disabled' : ''} ${a === 'reflect' ? 'autofocus' : ''}><b>${title}</b><span>${sub}</span></button>`;

  const body = openModal({
    title: island.home ? 'Home' : island.name,
    wide: true,
    html: `
      <div class="island-head">
        ${island.home ? '<p class="lede">Home is where you live. The well holds the Ora you have not given to any island, and the flag flies how all of it is split.</p>' : qualityChips(state, island.qualities)}
        ${from}
        ${island.home || visiting ? '' : `<div class="vital"><span style="width:${(vitality * 100).toFixed(0)}%"></span></div>`}
        ${stats}
        ${
          island.home || visiting
            ? ''
            : `<div class="matters-line"><span>How much it matters to you</span>${ratingControl(island.id, island.name, island.matters)}<button class="linkish" data-a="matters">Equilibrium</button></div>`
        }
      </div>
      <div class="actions">
        ${action('reflect', 'Reflect', reflectReward ? `Answer a question about ${island.home ? 'yourself' : esc(island.name)}. +${formatOra(growthFor(state.oraTotal, reflectReward))} Ora` : 'Answer a question. Today’s Ora from reflecting is used up, but it still goes in your journal.', { hot: step?.type === 'reflect' })}
        ${
          island.home
            ? action(
                'islands-only',
                'Build on an island',
                others
                  ? 'Builds and milestones go on islands. Take the rowboat or the stepping stones to one.'
                  : 'Builds and milestones go on islands. Raise your first one.',
                { hot: step?.type === 'build' || step?.type === 'milestone' },
              )
            : `${action('build', 'Build here', buildReason, { disabled: !canBuild(island), hot: step?.type === 'build' })}
        ${action('milestone', 'Mark a milestone', island.coach?.leaving ? 'Its exercise has ended, so it takes no more milestones.' : `Put up a milestone post for something that happened.${milestoneReward ? ` +${formatOra(growthFor(state.oraTotal, milestoneReward))} Ora` : ''}`, { hot: step?.type === 'milestone', disabled: !!island.coach?.leaving })}
        ${state.giftBuilds > 0 && !island.coach?.leaving ? action('gift', 'Place the hermit crab’s gift', `A build that takes no room and never falls asleep.${state.giftBuilds > 1 ? ` You have ${state.giftBuilds}.` : ''}`) : ''}`
        }
        ${
          visiting
            ? ''
            : action(
          'raise',
          'Raise a new island',
          canRaiseIsland(state)
            ? `For another part of your life. Keeping it going costs ${ISLAND_UPKEEP} Ora.`
            : `A new island needs ${ISLAND_UPKEEP} Ora free to keep it going. Move some back to Home first.`,
          { hot: step?.type === 'raise', disabled: !canRaiseIsland(state) },
        )
        }
        ${action('ora', 'Move Ora', 'Change how your Ora is split between islands.', { hot: step?.type === 'allocate' })}
        ${
          island.home || visiting
            ? action('exercises', 'Exercises', visiting ? 'See the exercise this island belongs to.' : state.inbox.length ? `${state.inbox.length} waiting to be opened.` : 'Open a code from a coach, or try a sample.')
            : action('details', 'Rename, refocus or let go', 'Change its name or what it feeds, or release the whole island.')
        }
        ${island.home ? action('journal', 'Journal', 'Your reflections, Ora history and released builds.') : ''}
      </div>
      ${
        island.home
          ? listItems
            ? `<h3 class="sub">Still on Home</h3><p class="muted">These were built before Home stopped taking builds. They can stay, or you can release them.</p><ul class="build-list">${listItems}</ul>`
            : ''
          : `<h3 class="sub">On this island</h3>${listItems ? `<ul class="build-list">${listItems}</ul>` : '<p class="empty">Nothing built here yet.</p>'}`
      }
    `,
  });

  body.addEventListener('click', (e) => {
    const el = e.target as HTMLElement;
    const buildBtn = el.closest<HTMLElement>('[data-build]');
    if (buildBtn) return openBuildCard(ctx, island.id, buildBtn.dataset.build!);
    if (handleRatingClick(ctx, el)) return openIslandMenu(ctx, island.id);
    const a = el.closest<HTMLElement>('[data-a]')?.dataset.a;
    if (a === 'reflect') openReflect(ctx, island.id);
    else if (a === 'build') openBuildPicker(ctx, island.id, false);
    else if (a === 'milestone') openBuildPicker(ctx, island.id, true);
    else if (a === 'gift') openBuildPicker(ctx, island.id, false, true);
    else if (a === 'islands-only') openBuildOnIsland(ctx, step?.type === 'milestone');
    else if (a === 'raise') openRaise(ctx, island.id);
    else if (a === 'ora') openOraPanel(ctx);
    else if (a === 'details') openIslandDetails(ctx, island.id);
    else if (a === 'journal') openJournal(ctx);
    else if (a === 'exercises') openExercises(ctx);
    else if (a === 'matters') openMatters(ctx);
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
      <p class="muted">${reward ? `+${formatOra(growthFor(state.oraTotal, reward))} Ora for this reflection.` : 'You have had today’s Ora from reflecting. This still goes in your journal.'}</p>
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

/** Shown when the player tries to build at Home: builds and milestones go on islands. */
export function openBuildOnIsland(ctx: GameContext, milestone: boolean): void {
  const state = ctx.state;
  const others = state.islands.filter((i) => !i.home);
  const body = openModal({
    title: milestone ? 'Mark a milestone' : 'Build',
    html: `${exerciseBanner(state, milestone ? 'milestone' : 'build')}
      <p>${milestone ? 'Milestones' : 'Builds'} go on islands. Home keeps the well, the flag and your free Ora.</p>
      ${
        others.length
          ? '<p class="muted">Take the rowboat from the jetty, or hop across the stepping stones, then use the island’s beacon.</p>'
          : '<p class="muted">You have no islands yet. Raise one first.</p>'
      }
      <div class="row">
        ${others.length ? '<button class="btn primary" data-row>Take the rowboat</button>' : ''}
        <button class="btn ${others.length ? '' : 'primary'}" data-raise ${canRaiseIsland(state) ? '' : 'disabled'}>Raise an island</button>
        <button class="btn" data-close-btn>Not now</button>
      </div>`,
  });
  body.querySelector('[data-row]')?.addEventListener('click', () => openRowboat(ctx, homeIsland(state).id));
  $('[data-raise]', body).addEventListener('click', () => openRaise(ctx, homeIsland(state).id));
  $('[data-close-btn]', body).addEventListener('click', () => closeModal());
}

export function openBuildPicker(ctx: GameContext, islandId: string, milestone: boolean, gift = false): void {
  const state = ctx.state;
  const island = getIsland(state, islandId);
  if (island.home) return openBuildOnIsland(ctx, milestone);
  // A gift from the hermit crab takes no room, so it goes on even a full island.
  gift = gift && !milestone && state.giftBuilds > 0 && !island.coach?.leaving;

  if (!milestone && !gift && !canBuild(island)) {
    const body = openModal({
      title: `Build on ${island.name}`,
      html: `${exerciseBanner(state, 'build')}
        <p>${esc(island.name)} cannot hold another build right now. ${
          isVisiting(island)
            ? `It holds ${buildCapacity(island)} while the exercise runs.`
            : 'An island holds one build, plus one for each whole Ora it has.'
        }</p>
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
    title: milestone ? 'Mark a milestone' : gift ? 'The hermit crab’s gift' : `Build on ${island.name}`,
    wide: !milestone,
    html: milestone
      ? `${exerciseBanner(state, 'milestone')}
        <p class="lede">A post wound with ribbons in this island’s colours, for something that happened: a first, a finish, a turning point. Milestones never go dormant and take no build space.</p>
        <label class="field"><span>What happened?</span><input data-label maxlength="60" placeholder="e.g. First paid commission" autofocus></label>
        <label class="field"><span>Anything you want to remember about it <em>(optional)</em></span><textarea data-story rows="4"></textarea></label>
        <div class="field"><span>Labels <em>(optional)</em></span><div data-tags></div></div>
        <p class="muted">${reward ? `+${formatOra(growthFor(state.oraTotal, reward))} Ora when you place it.` : 'You have had today’s Ora from milestones. The post still goes up.'}</p>
        <div class="row end"><button class="btn primary" data-go>Choose where it stands</button></div>`
      : `${exerciseBanner(state, 'build')}
        ${gift ? `<p class="lede">A build from the hermit crab, for ${esc(island.name)}. It takes no room on the island and never falls asleep.</p>` : ''}
        <div class="forms" role="radiogroup" aria-label="What to build">${FORMS.map(
          (f) => `<button type="button" class="form-card" role="radio" data-form="${f.id}" aria-checked="${f.id === suggested}">
            <b>${esc(f.name)}</b><span>${esc(f.meaning)}</span></button>`,
        ).join('')}</div>
        <label class="field"><span>What does it stand for here?</span><input data-label maxlength="60" placeholder="${esc(LABEL_EXAMPLES[suggested] ?? '')}"></label>
        <label class="field"><span>The story behind it <em>(optional)</em></span><textarea data-story rows="3" placeholder="Why it matters, where it came from, what it asks of you."></textarea></label>
        <div class="field"><span>Labels <em>(optional, your own words for themes, like “Italy” or “youth”)</em></span><div data-tags></div></div>
        <div class="row end"><button class="btn primary" data-go>Choose where it goes</button></div>`,
  });
  // A coach can suggest a label for this kind of step. It starts ticked.
  const suggestLabel = step?.label && step.type === (milestone ? 'milestone' : 'build') ? step.label : undefined;
  let tags: string[] = [];
  const finalTags = mountTagPicker(
    $('[data-tags]', body),
    state,
    tags,
    (ids) => {
      tags = ids;
      ctx.commit();
    },
    suggestLabel,
  );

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
    const before = state.tags.length;
    tags = finalTags();
    if (state.tags.length !== before) ctx.commit();
    closeModal();
    ctx.startPlacement({ islandId: island.id, form, label, story, milestone, tags, gift: gift || undefined });
  });
}

// ------------------------------------------------------------------ raise an island

export function openRaise(ctx: GameContext, fromId: string): void {
  const state = ctx.state;
  const from = getIsland(state, fromId);
  const free = freeOra(state);
  const canRaise = canRaiseIsland(state);
  const max = canRaise ? floorStep(free - ISLAND_UPKEEP) : 0;
  const start = Math.min(2, max);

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
        <input type="range" data-ora min="0" max="${max.toFixed(1)}" step="${ORA_STEP}" value="${start.toFixed(1)}" ${max <= 0 ? 'disabled' : ''} aria-label="Starting Ora">
        <p class="slider-note" data-note></p>
      </div>
      <p class="muted">Every island costs ${ISLAND_UPKEEP} Ora just to keep going, on top of what you give it. Lots of islands means less to go round.</p>
      <div class="row end"><button class="btn primary" data-raise ${canRaise ? '' : 'disabled'}>Raise it</button></div>`,
  });

  const slider = $('[data-ora]', body) as HTMLInputElement;
  const note = $('[data-note]', body);
  const readQualities = wirePicker(body);
  const renderNote = () => {
    const v = Number(slider.value);
    note.textContent = !canRaise
      ? `You need ${ISLAND_UPKEEP} Ora free to keep a new island going. Move some Ora back to Home first.`
      : max <= 0
        ? `${ISLAND_UPKEEP} Ora will keep it going, and that is all you have free. It can hold one build until you move Ora to it.`
        : `${formatOra(v)} Ora · holds ${FREE_BUILDS + Math.floor(v + 1e-6)} build${FREE_BUILDS + Math.floor(v + 1e-6) === 1 ? '' : 's'} · ${formatOra(free - ISLAND_UPKEEP - v)} left free at Home`;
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
      <div class="row end"><button class="btn" data-back>Back</button><button class="btn primary" data-save>Save</button></div>
      <h3 class="sub">Let it go</h3>
      <p class="muted">If this part of your life has run its course, you can release the whole island. ${
        island.builds.length === 0 ? 'It has no builds.' : island.builds.length === 1 ? 'Its build goes to the Driftwood in your journal.' : `Its ${island.builds.length} builds go to the Driftwood in your journal.`
      } Its ${formatOra(island.ora)} Ora, plus the ${ISLAND_UPKEEP} that kept it going, returns to Home.</p>
      <div data-release-box hidden>
        <label class="field"><span>A few words to it <em>(optional)</em></span><textarea data-note rows="3" placeholder="Thank you for…"></textarea></label>
        <div class="row end"><button class="btn" data-keep>Keep it</button><button class="btn warm" data-confirm>Release ${esc(island.name)}</button></div>
      </div>
      <div class="row" data-release-row><button class="btn ghost" data-release>Release this island with gratitude</button></div>`,
  });
  const read = wirePicker(body);
  $('[data-release]', body).addEventListener('click', () => {
    $('[data-release-box]', body).hidden = false;
    $('[data-release-row]', body).hidden = true;
  });
  $('[data-keep]', body).addEventListener('click', () => {
    $('[data-release-box]', body).hidden = true;
    $('[data-release-row]', body).hidden = false;
  });
  $('[data-confirm]', body).addEventListener('click', () => {
    const name = island.name;
    const standingOnIt = ctx.currentIslandId() === islandId;
    releaseIsland(state, islandId, ($('[data-note]', body) as HTMLTextAreaElement).value, ctx.now());
    closeModal();
    ctx.commit();
    if (standingOnIt) ctx.returnHome();
    toast(`${name} is released with gratitude. Its Ora rests at Home.`);
  });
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
      <div data-tag-view>${tagChips(state, build.tags)}</div>
      <div class="field" data-tag-edit hidden><span>Labels</span><div data-tags></div></div>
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
        <button class="btn" data-tags-btn>Labels</button>
        <button class="btn ghost" data-release>Release with gratitude</button>
      </div>`,
  });
  $('[data-tags-btn]', body).addEventListener('click', () => {
    const edit = $('[data-tag-edit]', body);
    edit.hidden = !edit.hidden;
    $('[data-tag-view]', body).hidden = !edit.hidden;
    if (!edit.hidden) {
      mountTagPicker($('[data-tags]', body), state, build.tags, (ids) => {
        build.tags = [...ids];
        $('[data-tag-view]', body).innerHTML = tagChips(state, build.tags);
        ctx.commit();
      });
    }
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
  const islands = state.islands.filter((i) => !i.home && !isVisiting(i));
  const step = currentStep(state);
  const allocStep = step?.type === 'allocate';

  const body = openModal({
    title: 'Your Ora',
    wide: true,
    html: `
      ${exerciseBanner(state, 'allocate')}
      <p class="lede">Ora is your time and energy. There is only so much, and every island draws on the same supply. It moves in half steps. To give one island more, take it from another or from what rests at Home.</p>
      <div data-bar></div>
      <p class="ora-summary" data-summary></p>
      ${
        islands.length === 0
          ? '<p class="empty">No islands yet. Raise one from the well at Home.</p>'
          : `<div class="alloc-list">${islands
              .map(
                (i) => `<div class="alloc" data-id="${i.id}">
                  <div class="alloc-top"><span class="alloc-name">${qualityDots(i.qualities)} ${esc(i.name)}</span><output data-out></output></div>
                  <input type="range" min="0" step="${ORA_STEP}" value="${i.ora.toFixed(1)}" aria-label="Ora for ${esc(i.name)}">
                  <div class="alloc-note" data-note></div>
                </div>`,
              )
              .join('')}</div>`
      }
      <h3 class="sub">What it adds up to</h3>
      <div data-q></div>
      <p class="muted">Moving Ora away puts an island’s newest builds to sleep. Nothing is lost: give the Ora back and they wake. Every island also costs ${ISLAND_UPKEEP} Ora to keep going, whatever you give it.</p>
      <p class="muted">${esc(growthNote(state))}</p>
      <div class="row end">${islands.length ? '<button class="btn" data-matters>Check your equilibrium</button>' : ''}<button class="btn primary" data-done>${allocStep ? 'This is how I want it' : 'Done'}</button></div>`,
  });
  body.querySelector('[data-matters]')?.addEventListener('click', () => openMatters(ctx));

  const refresh = () => {
    const free = freeOra(state);
    $('[data-bar]', body).innerHTML = oraBar(state);
    const upkeep = upkeepOra(state);
    $('[data-summary]', body).innerHTML = `<b>${formatOra(state.oraTotal)}</b> Ora in all${
      upkeep ? ` · <b>${formatOra(upkeep)}</b> keeps ${islandCount(state)} island${islandCount(state) === 1 ? '' : 's'} going` : ''
    } · <b>${formatOra(free)}</b> free at Home`;
    $('[data-q]', body).innerHTML = qualityGrid(state);
    for (const row of $$('.alloc', body)) {
      const island = getIsland(state, row.dataset.id!);
      const input = row.querySelector('input')!;
      const max = maxIslandOra(state, island);
      input.max = max.toFixed(1);
      input.disabled = max <= 0;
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

/** Items in the order given, gathered under the day each happened on. */
function byDay<T>(items: T[], at: (item: T) => number): { at: number; items: T[] }[] {
  const days: { key: string; at: number; items: T[] }[] = [];
  for (const item of items) {
    const ts = at(item);
    const key = new Date(ts).toDateString();
    const last = days[days.length - 1];
    if (last && last.key === key) last.items.push(item);
    else days.push({ key, at: ts, items: [item] });
  }
  return days;
}

/** The date written in the page's margin: day and month, then the weekday (and the year, if it isn't this one). */
function marginDate(ts: number, now: number): string {
  const d = new Date(ts);
  const day = d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  const weekday = d.toLocaleDateString(undefined, { weekday: 'short' });
  const year = d.getFullYear() === new Date(now).getFullYear() ? '' : ` ${d.getFullYear()}`;
  const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return `<time class="jdate" datetime="${iso}"><b>${esc(day)}</b><span>${esc(weekday + year)}</span></time>`;
}

/** The island markers the map uses: a diamond for an island's beacon, a circle for Home's well. */
function islandMark(state: WorldState, islandId: string): string {
  const live = state.islands.find((i) => i.id === islandId);
  if (live?.home) return '<i class="jmark home" style="background:#ffc95c"></i>';
  const qualities = live?.qualities ?? state.releasedIslands.find((i) => i.id === islandId)?.qualities ?? [];
  return `<i class="jmark" style="background:${qualities[0] ? qualityDef(qualities[0]).color : '#c9c1ad'}"></i>`;
}

/** What the player wrote: escaped, with their line breaks kept. */
function written(text: string): string {
  return esc(text).replace(/\n/g, '<br>');
}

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
    className: 'journal-card',
    html: `<div class="tabs" role="tablist">${tabs
      .map((t) => `<button role="tab" data-tab="${t.id}" aria-selected="${t.id === tab}">${t.label}</button>`)
      .join('')}</div><div class="tab-body" data-body></div>`,
  });
  const now = ctx.now();
  const islandName = (id: string) => islandNameById(state, id);
  const page = (html: string) => `<div class="jpage">${html}</div>`;
  function days<T>(items: T[], at: (item: T) => number, entry: (item: T) => string): string {
    return byDay(items, at)
      .map((d) => `<section class="jday">${marginDate(d.at, now)}${d.items.map(entry).join('')}</section>`)
      .join('');
  }

  const render = (t: JournalTab) => {
    $$('[data-tab]', body).forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === t)));
    const el = $('[data-body]', body);
    if (t === 'reflections') {
      const list = [...state.reflections].reverse();
      el.innerHTML = page(
        list.length
          ? days(
              list,
              (r) => r.createdAt,
              (r) => {
                const pack = r.packId ? state.exercises.find((e) => e.pack.id === r.packId)?.pack.title : undefined;
                return `<article class="jentry">
                  <p class="jhead">${islandMark(state, r.islandId)}<b>${esc(islandName(r.islandId))}</b>${pack ? `<span class="jmeta">for “${esc(pack)}”</span>` : ''}</p>
                  <p class="jq">${esc(r.prompt)}</p>
                  <p class="ja">${written(r.text)}</p>
                </article>`;
              },
            )
          : '<p class="jempty">No reflections yet. Every beacon has a question waiting.</p>',
      );
    } else if (t === 'ora') {
      const log = [...state.oraLog].reverse();
      el.innerHTML = `<p class="lede">Ora grows slowly: ${REWARDS.reflection} for a reflection (${REWARDS.reflectionsPerDay} a day), ${REWARDS.milestone} for a milestone (${REWARDS.milestonesPerDay} a day), a coach’s exercise the first time you finish it, and a small tide when you come back after a day or more.</p>
        <p class="muted">${esc(growthNote(state))}</p>
        ${page(
          `<p class="jtotal"><span>Ora now</span><b>${formatOra(state.oraTotal)}</b></p>` +
            days(
              log,
              (e) => e.at,
              (e) => `<p class="jline"><span>${esc(e.reason)}</span><b>+${formatOra(e.amount)}</b></p>`,
            ),
        )}`;
    } else if (t === 'driftwood') {
      // Builds and islands together, the most recently let go first.
      const items = [
        ...state.releasedIslands.map((i) => ({
          at: i.releasedAt,
          html: `<article class="jentry">
            <p class="jhead">${islandMark(state, i.id)}<b>${esc(i.name)}</b></p>
            <p class="jmeta">${i.temporary ? 'Island from an exercise' : 'Island'} · ${esc(formatDate(i.createdAt))} to ${esc(formatDate(i.releasedAt))}</p>
            ${i.note ? (i.temporary ? `<p class="jmeta">${esc(i.note)}</p>` : `<p class="ja jnote">“${written(i.note)}”</p>`) : ''}
          </article>`,
        })),
        ...state.released.map((r) => ({
          at: r.releasedAt,
          html: `<article class="jentry">
            <p class="jhead"><b>${esc(r.build.label)}</b></p>
            <p class="jmeta">${esc(formDef(r.build.form).name)} from ${esc(r.islandName)} · ${esc(formatDate(r.build.createdAt))} to ${esc(formatDate(r.releasedAt))}</p>
            ${r.build.story ? `<p class="ja">${written(r.build.story)}</p>` : ''}
            ${r.withIsland ? '<p class="jmeta">Left with the island when the exercise ended.</p>' : r.note ? `<p class="ja jnote">“${written(r.note)}”</p>` : ''}
          </article>`,
        })),
      ].sort((x, y) => y.at - x.at);
      el.innerHTML = items.length
        ? `<p class="lede">Things you released with gratitude, and islands that have left.</p>${page(days(items, (i) => i.at, (i) => i.html))}`
        : page('<p class="jempty">Nothing released yet. When something has served its time, you can release it from its card and it will be kept here.</p>');
    } else {
      const done = state.exercises.filter((e) => e.completedAt).reverse();
      el.innerHTML = page(
        done.length
          ? days(
              done,
              (e) => e.completedAt!,
              (e) => `<article class="jentry">
                <p class="jhead"><b>${esc(e.pack.title)}</b>${e.pack.author ? `<span class="jmeta">from ${esc(e.pack.author)}</span>` : ''}</p>
                <ol class="janswers">${e.pack.steps
                  .map((s, i) => `<li><p class="jq">${esc(s.prompt)}</p>${e.answers[i] ? `<p class="ja">${written(e.answers[i])}</p>` : ''}</li>`)
                  .join('')}</ol>
              </article>`,
            )
          : '<p class="jempty">No exercises finished yet.</p>',
      );
    }
  };
  body.addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-tab]')?.dataset.tab as JournalTab | undefined;
    if (t) render(t);
  });
  render(tab);
}

// ------------------------------------------------------------------ exercises

/** One line describing a step, for exercise cards. */
export function describeStep(step: ExerciseStep): string {
  const label = STEP_TYPES.find((s) => s.type === step.type)?.label ?? step.type;
  const island = step.island
    ? ` <b>${esc(step.island.name)}</b> <span class="muted">(${step.island.temporary ? 'leaves when the exercise ends' : 'stays for good'})</span>.`
    : '';
  const tag = step.label ? ` <span class="muted">Suggested label: “${esc(step.label)}”.</span>` : '';
  return `<em>${esc(label)}.</em>${island} ${esc(step.prompt)}${tag}`;
}

export function openExercises(ctx: GameContext): void {
  const state = ctx.state;
  const packCard = (packId: string, waiting: boolean) => {
    const pack = waiting ? state.inbox.find((p) => p.id === packId)! : state.exercises.find((e) => e.pack.id === packId)!.pack;
    const progress = state.exercises.find((e) => e.pack.id === packId);
    const active = state.activeExercise === packId;
    const running = !!progress && progress.step < pack.steps.length;
    const status = active
      ? `In progress · step ${progress!.step + 1} of ${pack.steps.length}`
      : running
        ? `Set aside at step ${progress!.step + 1}`
        : progress?.completedAt
          ? `Finished ${formatDate(progress.completedAt)}`
          : `+${formatOra(pack.reward)} Ora when finished`;
    const button = active ? '' : `<button class="btn primary small" data-start="${esc(pack.id)}">${running ? 'Carry on' : progress?.completedAt ? 'Play again' : 'Begin'}</button>`;
    const visitors = visitingIslands(state, packId);
    const stop = running
      ? `<button class="btn ghost small" data-stop="${esc(pack.id)}">Stop${visitors.length ? ' and let its island go' : ''}</button>`
      : '';
    return `<article class="pack">
      <header><b>${esc(pack.title)}</b>${pack.author ? `<span>from ${esc(pack.author)}</span>` : ''}</header>
      ${pack.intro ? `<p>${esc(pack.intro)}</p>` : ''}
      <ol>${pack.steps.map((s) => `<li>${describeStep(s)}</li>`).join('')}</ol>
      <div class="row"><span class="muted">${esc(status)}</span>${stop}${button}</div>
    </article>`;
  };

  const known = (id: string) => state.inbox.some((p) => p.id === id) || state.exercises.some((e) => e.pack.id === id);
  const samples = SAMPLE_PACKS.filter((p) => !known(p.id));
  const body = openModal({
    title: 'Exercises',
    wide: true,
    html: `
      <p class="lede">Exercises are short guided activities from a coach or teacher, played inside your own world. They arrive as a code. Nothing you write is sent anywhere.</p>
      ${state.inbox.length ? `<h3 class="sub">Waiting</h3>${state.inbox.map((p) => packCard(p.id, true)).join('')}` : ''}
      ${state.exercises.length ? `<h3 class="sub">Yours</h3>${state.exercises.map((e) => packCard(e.pack.id, false)).join('')}` : ''}
      <h3 class="sub">Open a code</h3>
      <label class="field"><span class="sr">Exercise code or link</span><textarea data-code rows="3" placeholder="Paste a code that starts with ARCH1., or a link containing one"></textarea></label>
      <div class="row">
        <button class="btn" data-open>Open code</button>
        ${samples.map((p) => `<button class="btn ghost" data-sample="${esc(p.id)}">Try “${esc(p.title)}”</button>`).join('')}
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
    const stop = el.closest<HTMLElement>('[data-stop]')?.dataset.stop;
    if (stop) {
      const p = state.exercises.find((x) => x.pack.id === stop);
      const visitors = visitingIslands(state, stop);
      const confirmBody = openModal({
        title: 'Stop this exercise?',
        html: `<p>“${esc(p?.pack.title ?? '')}” stops here. What you have written stays in your journal${
          visitors.length ? `, and ${esc(visitors.map((v) => v.name).join(' and '))} sinks back into the sea once you are back on Home. Anything built there goes to your driftwood` : ''
        }. You can begin it again later.</p>
          <div class="row end"><button class="btn" data-no>Keep going</button><button class="btn danger" data-yes>Stop it</button></div>`,
      });
      $('[data-no]', confirmBody).addEventListener('click', () => openExercises(ctx));
      $('[data-yes]', confirmBody).addEventListener('click', () => {
        const leaving = stopExercise(state, stop);
        ctx.commit();
        openExercises(ctx);
        toast('Exercise stopped');
        ctx.announceLeaving(leaving);
      });
      return;
    }
    const sample = el.closest<HTMLElement>('[data-sample]')?.dataset.sample;
    if (sample) {
      const pack = SAMPLE_PACKS.find((p) => p.id === sample);
      if (pack) receivePack(state, pack);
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

/** The current step adds an island: show it, and let it rise when the player is ready. */
export function openExerciseIsland(ctx: GameContext): void {
  const state = ctx.state;
  const step = currentStep(state);
  const p = activeProgress(state);
  if (!step?.island || !p) return;
  const spec = step.island;
  const blocker = exerciseIslandBlocker(state);
  const free = freeOra(state);
  const maxOra = Math.max(0, floorStep(free - ISLAND_UPKEEP));
  const body = openModal({
    title: spec.name,
    html: `${exerciseBanner(state, 'island')}
      <p class="lede">${p.pack.author ? `${esc(p.pack.author)} has` : 'This exercise has'} an island for your world.</p>
      ${spec.qualities.length ? qualityChips(state, spec.qualities) : ''}
      ${
        spec.temporary
          ? '<p>It is only here for this exercise. It needs no Ora and holds up to three builds. Once the exercise ends and you are back on Home, it sinks back into the sea. What you write there stays in your journal.</p>'
          : `<p>It stays in your world after the exercise. Like any island it costs ${ISLAND_UPKEEP} Ora to keep going.</p>`
      }
      ${
        !spec.temporary && !blocker
          ? `<label class="field"><span>Ora to give it now <em>(you can change this later)</em></span>
              <input type="range" data-ora min="0" max="${maxOra}" step="${ORA_STEP}" value="0"><span class="muted" data-ora-v>0 Ora</span></label>`
          : ''
      }
      ${blocker ? `<p class="form-error">${esc(blocker)}</p>` : ''}
      <div class="row end">
        ${blocker ? '<button class="btn" data-ora-panel>Move Ora</button>' : ''}
        <button class="btn" data-close-btn>Not now</button>
        <button class="btn primary" data-rise ${blocker ? 'disabled' : ''}>Let it rise</button>
      </div>`,
  });
  const range = body.querySelector<HTMLInputElement>('[data-ora]');
  range?.addEventListener('input', () => ($('[data-ora-v]', body).textContent = `${formatOra(Number(range.value))} Ora`));
  body.querySelector('[data-ora-panel]')?.addEventListener('click', () => openOraPanel(ctx));
  $('[data-close-btn]', body).addEventListener('click', () => closeModal());
  $('[data-rise]', body).addEventListener('click', () => {
    try {
      const { island, result } = raiseExerciseIsland(state, Number(range?.value ?? 0), ctx.now());
      ctx.exerciseResult(result);
      ctx.commit();
      const after = openModal({
        title: `${island.name} has risen`,
        html: `<p>It rose beside Home, with stepping stones out to it. You can also row there from Home’s jetty.</p>
          <div class="row end"><button class="btn" data-close-btn>Later</button><button class="btn primary" data-row>Row there now</button></div>`,
      });
      $('[data-close-btn]', after).addEventListener('click', () => closeModal());
      $('[data-row]', after).addEventListener('click', () => {
        closeModal();
        if (state.islands.some((i) => i.id === island.id)) ctx.startRide(homeIsland(state).id, island.id);
      });
    } catch (err) {
      showError(body, (err as Error).message);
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
  else if (step.type === 'island') openExerciseIsland(ctx);
  else if (step.type === 'matters') openMatters(ctx);
  else openOraPanel(ctx);
}

export function setAside(ctx: GameContext): void {
  setAsideExercise(ctx.state);
  ctx.commit();
  toast('Exercise set aside. Carry on from Exercises at Home.');
}

// ------------------------------------------------------------------ menu, save and load

/** Who makes the game, shown in the menu. */
export const CREDIT = `<p class="credit">Archipelago is made by <a href="mailto:barnaby@futurereferenced.com">barnaby@futurereferenced.com</a> · <a href="https://www.futurereferenced.com" target="_blank" rel="noopener">www.futurereferenced.com</a></p>`;

/** The maker's logo, linking to their site. */
export const MAKER_LOGO = `<a class="maker" href="https://www.futurereferenced.com" target="_blank" rel="noopener"><img src="${logoUrl}" alt="Future, Referenced" width="240" height="34"></a>`;

type MenuItem = { id: string; name: string; hint: string; key?: string };

function menuTile(item: MenuItem): string {
  return `<button class="menu-tile" data-m="${item.id}"><b>${esc(item.name)}</b><span>${esc(item.hint)}</span>${item.key ? `<kbd>${item.key}</kbd>` : ''}</button>`;
}

/**
 * The menu: the core parts of the game as tiles, then Settings for saving,
 * loading and leaving, which are needed less often.
 */
export function openMenu(ctx: GameContext, startIn: 'main' | 'settings' = 'main'): void {
  const state = ctx.state;
  const body = openModal({ title: 'Menu', html: '' });

  const showMain = () => {
    setModalTitle('Menu');
    const items: MenuItem[] = [
      { id: 'ora', name: 'Ora', hint: 'Split your time and energy', key: accessPrefs().tabMoves ? 'O' : 'Tab' },
      { id: 'matters', name: 'Equilibrium', hint: equilibriumShort(state) || 'What matters, beside your Ora' },
      { id: 'map', name: 'Map', hint: 'The whole archipelago', key: 'M' },
      { id: 'journal', name: 'Journal', hint: 'Reflections, Ora and driftwood', key: 'J' },
      { id: 'labels', name: 'Labels', hint: 'Themes across your islands' },
      { id: 'tapestry', name: 'Tapestry', hint: 'Things that have happened' },
      { id: 'exercises', name: 'Exercises', hint: 'From a coach or teacher' },
      { id: 'help', name: 'How to play', hint: 'Controls and how it works' },
    ];
    body.innerHTML = `
      <div class="menu-tiles">${items.map(menuTile).join('')}</div>
      <div class="menu-foot">
        <button class="btn" data-m="settings">Settings <span aria-hidden="true">›</span></button>
        <button class="btn primary" data-m="resume" autofocus>Back to the archipelago</button>
      </div>
      <div class="made-by">${MAKER_LOGO}${CREDIT}</div>`;
    setTimeout(() => $('[data-m="resume"]', body).focus(), 30);
  };

  const showSettings = () => {
    setModalTitle('Settings');
    body.innerHTML = `
      <button class="linkish back" data-m="back"><span aria-hidden="true">‹</span> Menu</button>
      <section class="menu-group">
        <h3>Saving</h3>
        <p class="muted small">${
          ctx.storageOk
            ? 'Your world is saved in this browser as you play. It is not sent anywhere. Save a copy to move it to another device.'
            : 'This browser is not letting the game save. Use “Save a copy” before you leave, or your world will be lost.'
        }</p>
        <div class="menu-list">
          <button class="btn" data-m="save">Save a copy of this world</button>
          <button class="btn" data-m="load">Load a saved world</button>
        </div>
      </section>
      <section class="menu-group">
        <h3>Accessibility</h3>
        <p class="muted small">Larger text, stronger contrast, calm motion, a Go to list instead of steering, and more. Kept on this device.</p>
        <div class="menu-list">
          <button class="btn" data-m="access">Accessibility settings</button>
        </div>
      </section>
      <section class="menu-group">
        <h3>Leaving</h3>
        <div class="menu-list">
          <button class="btn" data-m="title">Back to the title screen</button>
          <button class="btn ghost danger" data-m="delete">Delete this world</button>
        </div>
      </section>`;
    setTimeout(() => $('[data-m="back"]', body).focus(), 30);
  };

  if (startIn === 'settings') showSettings();
  else showMain();

  body.addEventListener('click', (e) => {
    const m = (e.target as HTMLElement).closest<HTMLElement>('[data-m]')?.dataset.m;
    if (m === 'resume') closeModal();
    else if (m === 'settings') showSettings();
    else if (m === 'back') showMain();
    else if (m === 'ora') openOraPanel(ctx);
    else if (m === 'matters') openMatters(ctx);
    else if (m === 'map') openMap(ctx);
    else if (m === 'journal') openJournal(ctx);
    else if (m === 'labels') openLabels(ctx);
    else if (m === 'tapestry') openTapestry(state);
    else if (m === 'exercises') openExercises(ctx);
    else if (m === 'help') openHelp();
    else if (m === 'save') openSaveCopy(ctx);
    else if (m === 'access') openAccessibility(() => openMenu(ctx, 'settings'));
    else if (m === 'load') openLoad((next) => ctx.replaceWorld(next));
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
          <p><kbd>E</kbd> to use whatever you are next to. <kbd>Tab</kbd> or <kbd>O</kbd> opens your Ora, <kbd>M</kbd> the map, <kbd>J</kbd> your journal, <kbd>Esc</kbd> this menu.</p>
          <p>Rather not steer? Turn on the Go to list in Menu → Settings → Accessibility. It takes you to any island, and to anything on it, from a list. The same place has larger text, stronger contrast and calm motion.</p>
          <p>Hop across the stepping stones, or take the rowboat from the jetty at Home: pick an island and it rows you there. Every island’s jetty rows you back. If you slip off a stone, you’re put back on the last one.</p></section>
        <section><h3>Ora</h3>
          <p>Ora is your time and energy. You start with ${STARTING_ORA}. Every island draws on it, so giving more to one means taking from another. It moves in half steps. Ora that isn’t given anywhere rests in the well at Home, and the flag at Home flies the same split as the bar at the top.</p>
          <p>Every island costs ${ISLAND_UPKEEP} Ora just to keep going, so you can have many islands, but committing to all of them is hard.</p>
          <p>Ora grows by reflecting, marking milestones, finishing exercises and coming back after time away, and more slowly the more you have.</p></section>
        <section><h3>Islands and qualities</h3>
          <p>Raise an island for each part of your life and choose which qualities it feeds. The bar at the top shows your Ora split by quality: what your islands add up to. Tap it to see each quality by name, with upkeep and free Ora. When an island has run its course, you can let it go.</p>
          <p>Give each island a few dots for how much it matters to you. Equilibrium (from the menu or your Ora) sets that beside where your Ora goes. The aim is equilibrium: each island getting about the share of your Ora that it matters to you.</p></section>
        <section><h3>Building, labels and letting go</h3>
          <p>Builds and milestones go on islands, not on Home. An island holds one build to start, plus one for each whole Ora it has. Milestones are ribboned posts in the island’s colours; they take no room and never fall asleep. Choose a form for its meaning, then name it for yours. Add labels, your own words like “Italy” or “youth”, to trace themes across islands; they fly as small pennants and you can find them all under Labels or on the map.</p>
          <p>If you move Ora away, the newest builds fall asleep until it comes back. When something has served its time, release it with gratitude and it is kept in your journal.</p></section>
        <section><h3>Exercises</h3>
          <p>A coach or teacher can send you an exercise as a code or a link. Some bring an island of their own, with different grass and trees. An island that is only there for the exercise needs no Ora. Once you finish or stop the exercise and are back on Home, it sinks back into the sea; what you wrote stays in your journal. An exercise may suggest a label for something you build; untick it if it doesn’t fit.</p></section>
        <section><h3>Home</h3>
          <p>The flag flies how your Ora is split. The tapestry table keeps a record of what has happened in your world, stitched in as it happens. There is a wardrobe too: change your clothes there whenever you like.</p></section>
        <section><h3>The hermit crab</h3>
          <p>Now and then, never more than once a day, a hermit crab turns up on one of your islands and waits there until you find it. It might bring a question about chance and the unexpected, a build that takes no room, a little Ora, or something to wear. Keep an eye out for its glint, or look on the map.</p></section>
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

// ------------------------------------------------------------------ rowboat

/** At Home's jetty: choose an island and the boat rows there. */
export function openRowboat(ctx: GameContext, fromIslandId: string): void {
  openMap(ctx, {
    pick: (toId) => {
      closeModal();
      ctx.startRide(fromIslandId, toId);
    },
  });
}
