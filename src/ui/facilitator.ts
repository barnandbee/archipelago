// The facilitator side: coaches, teachers and anyone who sets exercises for
// other people. Players never need to sign in.
//
// The sign-in is a placeholder for the prototype. It shows where a separate
// facilitator journey would start. There is no server: the one account below
// is written into the page, so anyone can read it, and it protects nothing.

import { encodePack, SAMPLE_PACKS } from '../core/packs';
import type { ExercisePack } from '../core/types';
import { $, closeModal, copyText, esc, openModal, toast } from './dom';
import { describeStep } from './panels';
import { openCoachAuthor } from './screens';

const PLACEHOLDER_ACCOUNT = { username: 'coach', password: 'testing1' };
const KEY = 'archipelago.facilitator';

function signedInAs(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function setSignedIn(name: string | null): void {
  try {
    if (name) localStorage.setItem(KEY, name);
    else localStorage.removeItem(KEY);
  } catch {
    /* storage blocked: the sign-in lasts until the page closes */
  }
  session = name;
}

let session: string | null = signedInAs();

export function isFacilitator(): boolean {
  return session !== null;
}

/** Open the facilitator area, asking for the placeholder sign-in first if needed. */
export function openFacilitator(playUrl: string, onTry: (pack: ExercisePack) => void, onChange?: () => void, onCrab?: () => void): void {
  if (session) return openFacilitatorHome(playUrl, onTry, onChange, onCrab);
  const body = openModal({
    title: 'Facilitator sign in',
    html: `
      <p class="lede">For coaches, teachers and anyone who sets exercises for other people. Players don’t need to sign in.</p>
      <form data-form>
        <label class="field"><span>Username</span><input data-user autocomplete="username" autocapitalize="off" spellcheck="false" autofocus></label>
        <label class="field"><span>Password</span><input data-pass type="password" autocomplete="current-password"></label>
        <p class="form-error" data-err hidden></p>
        <div class="row end"><button class="btn primary" type="submit">Sign in</button></div>
      </form>
      <p class="muted small">A placeholder for this prototype. There are no real accounts yet and nothing is sent anywhere.</p>`,
  });
  $('[data-form]', body).addEventListener('submit', (e) => {
    e.preventDefault();
    const user = ($('[data-user]', body) as HTMLInputElement).value.trim().toLowerCase();
    const pass = ($('[data-pass]', body) as HTMLInputElement).value;
    if (user === PLACEHOLDER_ACCOUNT.username && pass === PLACEHOLDER_ACCOUNT.password) {
      setSignedIn(user);
      onChange?.();
      openFacilitatorHome(playUrl, onTry, onChange, onCrab);
    } else {
      const err = $('[data-err]', body);
      err.hidden = false;
      err.textContent = 'That username and password don’t match.';
    }
  });
}

function openFacilitatorHome(playUrl: string, onTry: (pack: ExercisePack) => void, onChange?: () => void, onCrab?: () => void): void {
  const sample = (pack: ExercisePack) => `<article class="pack">
      <header><b>${esc(pack.title)}</b></header>
      <p>${esc(pack.intro)}</p>
      <ol>${pack.steps.map((s) => `<li>${describeStep(s)}</li>`).join('')}</ol>
      <div class="row">
        <button class="btn small" data-copy="${esc(pack.id)}">Copy code</button>
        <button class="btn small" data-edit="${esc(pack.id)}">Edit a copy</button>
        <button class="btn small ghost" data-try="${esc(pack.id)}">Try it in my world</button>
      </div>
    </article>`;
  const body = openModal({
    title: 'Facilitator',
    wide: true,
    html: `
      <p class="lede">Signed in as <b>${esc(session ?? '')}</b>. Write exercises for the people you work with and send them as a code or a link. They play them inside their own worlds; their answers stay on their devices.</p>
      <div class="row"><button class="btn primary" data-write>Write an exercise</button><button class="btn ghost" data-out>Sign out</button></div>
      <h3 class="sub">Sample exercises</h3>
      ${SAMPLE_PACKS.map(sample).join('')}
      ${
        onCrab
          ? `<h3 class="sub">The happenstance hermit crab</h3>
      <p>Now and then, no more than once a day, a hermit crab turns up on one of a player’s islands and waits until they find it. It brings a question about chance, a free build, a little Ora or something to wear. This brings it to your own world now, so you can see what it does.</p>
      <div class="row"><button class="btn small" data-crab>Send the hermit crab to my world</button></div>`
          : ''
      }`,
  });
  body.addEventListener('click', async (e) => {
    const el = e.target as HTMLElement;
    const find = (attr: string) => SAMPLE_PACKS.find((p) => p.id === el.closest<HTMLElement>(`[${attr}]`)?.getAttribute(attr));
    if (el.closest('[data-crab]')) {
      closeModal();
      onCrab?.();
    } else if (el.closest('[data-write]')) openCoachAuthor(playUrl, onTry);
    else if (el.closest('[data-out]')) {
      setSignedIn(null);
      onChange?.();
      closeModal();
      toast('Signed out');
    } else if (el.closest('[data-copy]')) {
      const pack = find('data-copy');
      if (pack) toast((await copyText(encodePack({ ...pack, id: undefined }))) ? 'Code copied' : 'Could not copy here. Use “Edit a copy” to see the code.');
    } else if (el.closest('[data-edit]')) {
      const pack = find('data-edit');
      if (pack) openCoachAuthor(playUrl, onTry, pack);
    } else if (el.closest('[data-try]')) {
      const pack = find('data-try');
      if (pack) {
        closeModal();
        onTry(pack);
      }
    }
  });
}
