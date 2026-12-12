// Screens outside play: first-time setup and the coach's exercise writer.

import { DEFAULT_APPEARANCE } from '../core/appearance';
import { FORMS } from '../core/forms';
import { decodePack, encodePack, MAX_STEPS, SAMPLE_PACKS, STEP_TYPES } from '../core/packs';
import { QUALITIES } from '../core/qualities';
import { ISLAND_UPKEEP, MAX_ISLAND_QUALITIES, STARTING_ORA } from '../core/rules';
import { MAX_TAG_LENGTH } from '../core/tags';
import type { Appearance, ExercisePack, ExerciseStep, FormId, QualityId, StepType } from '../core/types';
import { $, $$, closeModal, copyText, esc, openModal, setModalTitle, toast } from './dom';
import { mountAppearanceEditor } from './wardrobe';

export function openOnboarding(onDone: (name: string, custom: string, appearance: Appearance) => void, onCancel: () => void): void {
  let name = '';
  let custom = '';
  let look: Appearance = { ...DEFAULT_APPEARANCE };
  let step = 0;
  const LAST = 3;
  const body = openModal({ title: 'A new world', html: '', wide: true, onClose: () => step <= LAST && onCancel() });

  const render = () => {
    if (step === 0) {
      setModalTitle('Who lives here?');
      body.innerHTML = `
        <p class="lede">This world is built around a version of you. Keep it close to your real life and work, or let it drift into imagination. Both are fine, and you can move between them.</p>
        <label class="field"><span>What should this version of you be called?</span>
          <input data-in maxlength="40" value="${esc(name)}" placeholder="Your name, a nickname, or someone new" autofocus></label>
        <div class="row end"><button class="btn primary" data-next>Next</button></div>`;
    } else if (step === 1) {
      setModalTitle(`How ${name} looks`);
      body.innerHTML = `
        <p class="lede">Keep it simple. You can change this any time at the wardrobe on Home.</p>
        <div data-editor></div>
        <div class="row end"><button class="btn" data-back>Back</button><button class="btn primary" data-next>Next</button></div>`;
      mountAppearanceEditor($('[data-editor]', body), look, (a) => (look = a));
    } else if (step === 2) {
      setModalTitle('Your qualities');
      body.innerHTML = `
        <p class="lede">Five qualities are already here. Your islands will feed them.</p>
        <div class="chips">${QUALITIES.filter((q) => q.id !== 'custom')
          .map((q) => `<span class="chip"><i style="background:${q.color}"></i>${esc(q.name)}<em>${esc(q.hint)}</em></span>`)
          .join('')}</div>
        <label class="field"><span>Name one more that matters to you and isn’t listed.</span>
          <input data-in maxlength="24" value="${esc(custom)}" placeholder="e.g. Play, Faith, Adventure, Calm" autofocus></label>
        <div class="row end"><button class="btn" data-back>Back</button><button class="btn primary" data-next>Next</button></div>`;
    } else {
      setModalTitle('Ora');
      body.innerHTML = `
        <div class="ora-intro"><span class="orb"></span><span class="orb"></span><span class="orb"></span></div>
        <p class="lede">You have <b>${STARTING_ORA} Ora</b>. Ora is your time and energy. Everything you raise and build here is held up by it, and there is only so much to go round.</p>
        <p>It grows slowly: when you reflect, mark milestones, finish exercises and come back after time away.</p>
        <p>You will wake on Home. The well there holds your Ora until you give it to an island, and you build on islands, not on Home. Walk up to the well and ${
          window.matchMedia('(pointer: coarse)').matches ? 'tap <b>Use</b>' : 'press <kbd>E</kbd>'
        } to begin.</p>
        <div class="row end"><button class="btn" data-back>Back</button><button class="btn primary" data-next>Wake up</button></div>`;
    }
    const input = body.querySelector<HTMLInputElement>('[data-in]');
    input?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') next();
    });
    body.querySelector('[data-back]')?.addEventListener('click', () => {
      step -= 1;
      render();
    });
    $('[data-next]', body).addEventListener('click', next);
    setTimeout(() => input?.focus(), 30);
  };

  const next = () => {
    const input = body.querySelector<HTMLInputElement>('[data-in]');
    if (step === 0) {
      name = input?.value.trim() ?? '';
      if (!name) return toast('Give them a name, even a placeholder.', 'warn');
    }
    if (step === 2) {
      custom = input?.value.trim() ?? '';
      if (!custom) return toast('Name a quality. You can pick something simple like Play.', 'warn');
    }
    if (step === LAST) {
      step = LAST + 1;
      closeModal();
      onDone(name, custom, look);
      return;
    }
    step += 1;
    render();
  };

  render();
}

// ------------------------------------------------------------------ coach: write an exercise

interface DraftStep {
  type: StepType;
  prompt: string;
  form: FormId | '';
  islandName: string;
  islandQualities: QualityId[];
  temporary: boolean;
  label: string;
}

const blankStep = (type: StepType = 'reflect'): DraftStep => ({
  type,
  prompt: '',
  form: '',
  islandName: '',
  islandQualities: [],
  temporary: true,
  label: '',
});

export function openCoachAuthor(playUrl: string, onTry?: (pack: ExercisePack) => void, start?: ExercisePack): void {
  let draft = {
    title: '',
    author: '',
    intro: '',
    reward: 1,
    steps: [blankStep()] as DraftStep[],
  };

  const body = openModal({ title: 'Write an exercise', wide: true, className: 'coach', html: '' });

  const stepRow = (s: DraftStep, i: number) => `
    <div class="step-row" data-i="${i}">
      <div class="step-top">
        <b>Step ${i + 1}</b>
        <select data-type aria-label="Step ${i + 1} type">${STEP_TYPES.map(
          (t) => `<option value="${t.type}" ${t.type === s.type ? 'selected' : ''}>${esc(t.label)}</option>`,
        ).join('')}</select>
        ${s.type === 'build' ? `<select data-form aria-label="Suggested form"><option value="">Any form</option>${FORMS.map((f) => `<option value="${f.id}" ${f.id === s.form ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select>` : ''}
        <button class="icon-btn" data-remove aria-label="Remove step ${i + 1}" ${draft.steps.length === 1 ? 'disabled' : ''}>×</button>
      </div>
      <p class="muted small">${esc(STEP_TYPES.find((t) => t.type === s.type)?.hint ?? '')}</p>
      ${s.type === 'island' ? islandFields(s, i) : ''}
      ${
        s.type === 'build' || s.type === 'milestone'
          ? `<label class="field slim"><span>Suggested label <em>(optional, ticked for them; they can untick it)</em></span><input data-tlabel maxlength="${MAX_TAG_LENGTH}" value="${esc(s.label)}" placeholder="e.g. putting off, Italy, first job"></label>`
          : ''
      }
      <textarea data-prompt rows="2" maxlength="500" placeholder="${s.type === 'island' ? 'What you want them to know about the island, or do there' : 'What you want them to think about or do'}">${esc(s.prompt)}</textarea>
    </div>`;

  const islandFields = (s: DraftStep, i: number) => `
      <div class="island-fields">
        <label class="field"><span>Island name</span><input data-iname maxlength="40" value="${esc(s.islandName)}" placeholder="e.g. Procrastination Island"></label>
        <div class="field"><span>What it feeds <em>(optional for an island that leaves)</em></span>
          <div class="chips island-q" data-iq>${QUALITIES.map(
            (q) =>
              `<button type="button" class="chip" data-q="${q.id}" aria-pressed="${s.islandQualities.includes(q.id)}"><i style="background:${q.color}"></i>${esc(q.id === 'custom' ? 'Their own quality' : q.name)}</button>`,
          ).join('')}</div></div>
        <label class="check"><input type="checkbox" data-temp ${s.temporary ? 'checked' : ''} aria-label="Step ${i + 1}: leaves when the exercise ends"> Leaves when the exercise ends</label>
        <p class="muted small">${
          s.temporary
            ? 'It needs no Ora, holds up to three builds, and sinks once they finish or stop the exercise and are back on Home. Anything built there goes to their driftwood.'
            : `It stays in their world. Like any island it costs ${ISLAND_UPKEEP} Ora to keep going, so they will need that much free, and it must feed at least one quality.`
        }</p>
      </div>`;

  const render = () => {
    body.innerHTML = `
      <p class="lede">An exercise is a short sequence of steps the person plays inside their own world. It becomes a code you can send by email or message. Nothing is uploaded: the code holds the whole exercise, and their answers stay on their device unless they choose to share them.</p>
      <label class="field"><span>Title</span><input data-f="title" maxlength="80" value="${esc(draft.title)}" placeholder="e.g. What would you protect?"></label>
      <label class="field"><span>Your name, as they will see it</span><input data-f="author" maxlength="60" value="${esc(draft.author)}"></label>
      <label class="field"><span>A short introduction</span><textarea data-f="intro" rows="2" maxlength="1000" placeholder="Why this exercise, and how long it takes">${esc(draft.intro)}</textarea></label>
      <div class="steps">${draft.steps.map(stepRow).join('')}</div>
      <div class="row">
        <button class="btn" data-add ${draft.steps.length >= MAX_STEPS ? 'disabled' : ''}>Add a step</button>
        ${SAMPLE_PACKS.map((p) => `<button class="btn ghost" data-example="${p.id}">Start from “${esc(p.title)}”</button>`).join('')}
        <button class="btn ghost" data-import>Edit an existing code</button>
      </div>
      <label class="field"><span>Ora when they finish (first time only)</span>
        <select data-f="reward">${[0.5, 1, 1.5, 2].map((r) => `<option value="${r}" ${r === draft.reward ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
      <div class="row end"><button class="btn primary" data-make>Make the code</button></div>
      <div class="result" data-result hidden></div>`;
  };

  const readForm = () => {
    for (const el of $$('[data-f]', body)) {
      const key = el.dataset.f as 'title' | 'author' | 'intro' | 'reward';
      const v = (el as HTMLInputElement).value;
      if (key === 'reward') draft.reward = Number(v);
      else draft[key] = v;
    }
    draft.steps = $$('.step-row', body).map((row, i) => {
      const old = draft.steps[i] ?? blankStep();
      const iq = row.querySelector<HTMLElement>('[data-iq]');
      return {
        type: (row.querySelector('[data-type]') as HTMLSelectElement).value as StepType,
        prompt: (row.querySelector('[data-prompt]') as HTMLTextAreaElement).value,
        form: ((row.querySelector('[data-form]') as HTMLSelectElement | null)?.value ?? '') as FormId | '',
        islandName: (row.querySelector('[data-iname]') as HTMLInputElement | null)?.value ?? old.islandName,
        islandQualities: iq
          ? $$('[data-q]', iq)
              .filter((b) => b.getAttribute('aria-pressed') === 'true')
              .map((b) => b.dataset.q as QualityId)
          : old.islandQualities,
        temporary: (row.querySelector('[data-temp]') as HTMLInputElement | null)?.checked ?? old.temporary,
        label: (row.querySelector('[data-tlabel]') as HTMLInputElement | null)?.value ?? old.label,
      };
    });
  };

  const loadPack = (pack: ExercisePack) => {
    draft = {
      title: pack.title,
      author: pack.author === 'Archipelago' ? '' : pack.author,
      intro: pack.intro,
      reward: pack.reward,
      steps: pack.steps.map((s) => ({
        ...blankStep(s.type),
        prompt: s.prompt,
        form: s.form ?? '',
        islandName: s.island?.name ?? '',
        islandQualities: s.island?.qualities ?? [],
        temporary: s.island?.temporary ?? true,
        label: s.label ?? '',
      })),
    };
    render();
  };

  body.addEventListener('change', (e) => {
    if ((e.target as HTMLElement).matches('[data-type], [data-temp]')) {
      readForm();
      render();
    }
  });

  body.addEventListener('click', async (e) => {
    const el = e.target as HTMLElement;
    const quality = el.closest<HTMLElement>('[data-iq] [data-q]');
    if (quality) {
      const on = quality.getAttribute('aria-pressed') === 'true';
      const picked = quality.parentElement!.querySelectorAll('[aria-pressed="true"]').length;
      if (!on && picked >= MAX_ISLAND_QUALITIES) return toast(`An island can feed up to ${MAX_ISLAND_QUALITIES} qualities.`, 'warn');
      quality.setAttribute('aria-pressed', String(!on));
      return;
    }
    if (el.closest('[data-add]')) {
      readForm();
      draft.steps.push(blankStep());
      render();
    } else if (el.closest('[data-remove]')) {
      readForm();
      const i = Number(el.closest<HTMLElement>('.step-row')!.dataset.i);
      draft.steps.splice(i, 1);
      render();
    } else if (el.closest('[data-example]')) {
      const pack = SAMPLE_PACKS.find((p) => p.id === el.closest<HTMLElement>('[data-example]')!.dataset.example);
      if (pack) loadPack(pack);
    } else if (el.closest('[data-import]')) {
      const result = $('[data-result]', body);
      result.hidden = false;
      result.innerHTML = `<label class="field"><span>Paste the code</span><textarea data-paste rows="3" class="code"></textarea></label>
        <div class="row"><button class="btn" data-load-code>Load it</button></div>`;
    } else if (el.closest('[data-load-code]')) {
      try {
        loadPack(decodePack(($('[data-paste]', body) as HTMLTextAreaElement).value));
      } catch (err) {
        toast((err as Error).message, 'warn');
      }
    } else if (el.closest('[data-make]')) {
      readForm();
      try {
        for (const s of draft.steps) {
          if (s.type !== 'island' || !s.prompt.trim()) continue;
          if (!s.islandName.trim()) throw new Error('Give each island a name.');
          if (!s.temporary && s.islandQualities.length === 0) throw new Error('An island that stays has to feed at least one quality.');
        }
        const steps: ExerciseStep[] = draft.steps
          .filter((s) => s.prompt.trim())
          .map((s): ExerciseStep => {
            const label = s.type === 'build' || s.type === 'milestone' ? s.label.trim() : '';
            if (s.type === 'build') return { type: s.type, prompt: s.prompt, ...(s.form ? { form: s.form } : {}), ...(label ? { label } : {}) };
            if (s.type === 'milestone') return { type: s.type, prompt: s.prompt, ...(label ? { label } : {}) };
            if (s.type === 'island')
              return { type: s.type, prompt: s.prompt, island: { name: s.islandName, qualities: s.islandQualities, temporary: s.temporary } };
            return { type: s.type, prompt: s.prompt };
          });
        const code = encodePack({ title: draft.title, author: draft.author, intro: draft.intro, reward: draft.reward, steps });
        const pack = decodePack(code);
        const link = `${playUrl}#pack=${code}`;
        const result = $('[data-result]', body);
        result.hidden = false;
        result.innerHTML = `
          <h3 class="sub">Ready to send</h3>
          <label class="field"><span>Code</span><textarea class="code" rows="3" readonly data-code>${esc(code)}</textarea></label>
          <div class="row"><button class="btn primary" data-copy-code>Copy code</button><button class="btn" data-copy-link>Copy link</button>${onTry ? '<button class="btn ghost" data-try>Try it in my world</button>' : ''}</div>
          <p class="muted">They open Archipelago, choose “I have a code from my coach or teacher” and paste this. The link opens it directly where the game is hosted at a normal web address.</p>`;
        $('[data-copy-code]', result).addEventListener('click', async () => {
          toast((await copyText(code, $('[data-code]', result) as HTMLTextAreaElement)) ? 'Code copied' : 'Selected. Copy it with your keyboard.');
        });
        $('[data-copy-link]', result).addEventListener('click', async () => {
          toast((await copyText(link)) ? 'Link copied' : 'Could not copy the link here. Copy the code instead.');
        });
        result.querySelector('[data-try]')?.addEventListener('click', () => {
          closeModal();
          onTry?.(pack);
        });
        result.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } catch (err) {
        toast((err as Error).message, 'warn');
      }
    }
  });

  if (start) loadPack(start);
  else render();
}
