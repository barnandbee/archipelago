// Screens outside play: first-time setup and the coach's exercise writer.

import { DEFAULT_APPEARANCE } from '../core/appearance';
import { FORMS } from '../core/forms';
import { decodePack, encodePack, MAX_STEPS, SAMPLE_PACK, STEP_TYPES } from '../core/packs';
import { QUALITIES } from '../core/qualities';
import { STARTING_ORA } from '../core/rules';
import type { Appearance, ExercisePack, ExerciseStep, FormId, StepType } from '../core/types';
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
      setModalTitle('What matters');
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
}

export function openCoachAuthor(playUrl: string, onTry?: (pack: ExercisePack) => void): void {
  let draft = {
    title: '',
    author: '',
    intro: '',
    reward: 1,
    steps: [{ type: 'reflect', prompt: '', form: '' }] as DraftStep[],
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
      <textarea data-prompt rows="2" maxlength="500" placeholder="What you want them to think about or do">${esc(s.prompt)}</textarea>
    </div>`;

  const render = () => {
    body.innerHTML = `
      <p class="lede">An exercise is a short sequence of steps your client plays inside their own world. It becomes a code you can send by email or message. Nothing is uploaded: the code holds the whole exercise, and their answers stay on their device unless they choose to share them.</p>
      <label class="field"><span>Title</span><input data-f="title" maxlength="80" value="${esc(draft.title)}" placeholder="e.g. What would you protect?"></label>
      <label class="field"><span>Your name, as the client will see it</span><input data-f="author" maxlength="60" value="${esc(draft.author)}"></label>
      <label class="field"><span>A short introduction</span><textarea data-f="intro" rows="2" maxlength="1000" placeholder="Why this exercise, and how long it takes">${esc(draft.intro)}</textarea></label>
      <div class="steps">${draft.steps.map(stepRow).join('')}</div>
      <div class="row">
        <button class="btn" data-add ${draft.steps.length >= MAX_STEPS ? 'disabled' : ''}>Add a step</button>
        <button class="btn ghost" data-example>Start from the example</button>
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
    draft.steps = $$('.step-row', body).map((row) => ({
      type: (row.querySelector('[data-type]') as HTMLSelectElement).value as StepType,
      prompt: (row.querySelector('[data-prompt]') as HTMLTextAreaElement).value,
      form: ((row.querySelector('[data-form]') as HTMLSelectElement | null)?.value ?? '') as FormId | '',
    }));
  };

  const loadPack = (pack: ExercisePack) => {
    draft = {
      title: pack.title,
      author: pack.author === 'Archipelago' ? '' : pack.author,
      intro: pack.intro,
      reward: pack.reward,
      steps: pack.steps.map((s) => ({ type: s.type, prompt: s.prompt, form: s.form ?? '' })),
    };
    render();
  };

  body.addEventListener('change', (e) => {
    if ((e.target as HTMLElement).matches('[data-type]')) {
      readForm();
      render();
    }
  });

  body.addEventListener('click', async (e) => {
    const el = e.target as HTMLElement;
    if (el.closest('[data-add]')) {
      readForm();
      draft.steps.push({ type: 'reflect', prompt: '', form: '' });
      render();
    } else if (el.closest('[data-remove]')) {
      readForm();
      const i = Number(el.closest<HTMLElement>('.step-row')!.dataset.i);
      draft.steps.splice(i, 1);
      render();
    } else if (el.closest('[data-example]')) {
      loadPack(SAMPLE_PACK);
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
        const steps: ExerciseStep[] = draft.steps
          .filter((s) => s.prompt.trim())
          .map((s) => (s.type === 'build' && s.form ? { type: s.type, prompt: s.prompt, form: s.form } : { type: s.type, prompt: s.prompt }));
        const code = encodePack({ title: draft.title, author: draft.author, intro: draft.intro, reward: draft.reward, steps });
        const pack = decodePack(code);
        const link = `${playUrl}#pack=${code}`;
        const result = $('[data-result]', body);
        result.hidden = false;
        result.innerHTML = `
          <h3 class="sub">Ready to send</h3>
          <label class="field"><span>Code</span><textarea class="code" rows="3" readonly data-code>${esc(code)}</textarea></label>
          <div class="row"><button class="btn primary" data-copy-code>Copy code</button><button class="btn" data-copy-link>Copy link</button>${onTry ? '<button class="btn ghost" data-try>Try it in my world</button>' : ''}</div>
          <p class="muted">The client opens Archipelago, chooses “Open an exercise code” and pastes this. The link opens it directly where the game is hosted at a normal web address.</p>`;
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

  render();
}
