// Accessibility settings: kept on this device, applied as classes on <html>,
// and the panels to change them, read past messages and read the statement.

import { defaultPrefs, messageTime, parsePrefs, TEXT_SCALE, type AccessPrefs, type TextSize } from '../core/prefs';
import { $$, esc, openModal, recentToasts, setModalTitle, setToastTime } from './dom';

const KEY = 'archipelago.access';
const CONTACT = 'barnaby@futurereferenced.com';

function deviceCalm(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

/** Only the settings the player chose are stored, so anything left alone keeps following its default. */
let chosen: Partial<AccessPrefs> = {};
let prefs: AccessPrefs = load();
const listeners = new Set<(p: AccessPrefs) => void>();

function load(): AccessPrefs {
  try {
    const raw = localStorage.getItem(KEY);
    const all = parsePrefs(raw, deviceCalm());
    const keys = raw ? Object.keys(JSON.parse(raw) as object) : [];
    chosen = Object.fromEntries(keys.filter((k) => k in all).map((k) => [k, all[k as keyof AccessPrefs]])) as Partial<AccessPrefs>;
    return all;
  } catch {
    return defaultPrefs(deviceCalm());
  }
}

export function accessPrefs(): AccessPrefs {
  return prefs;
}

export function textScale(): number {
  return TEXT_SCALE[prefs.textSize];
}

export function onPrefsChange(fn: (p: AccessPrefs) => void): void {
  listeners.add(fn);
}

export function setPref<K extends keyof AccessPrefs>(key: K, value: AccessPrefs[K]): void {
  chosen = { ...chosen, [key]: value };
  try {
    localStorage.setItem(KEY, JSON.stringify(chosen));
  } catch {
    /* storage blocked: the setting still holds until the page closes */
  }
  prefs = parsePrefs(JSON.stringify(chosen), deviceCalm());
  applyPrefs();
  listeners.forEach((fn) => fn(prefs));
}

/** Put the settings into effect: classes on <html> for the stylesheet, and the message timing. */
export function applyPrefs(): void {
  const root = document.documentElement;
  root.style.setProperty('--ts', String(TEXT_SCALE[prefs.textSize]));
  root.classList.toggle('plain-journal', prefs.plainJournal);
  root.classList.toggle('contrast', prefs.contrast);
  root.classList.toggle('calm', prefs.calm);
  root.classList.toggle('easy-controls', prefs.easyControls);
  root.classList.toggle('tab-moves', prefs.tabMoves);
  root.classList.toggle('text-big', prefs.textSize !== 'standard');
  setToastTime(messageTime(prefs));
  document
    .querySelector('meta[name="viewport"]')
    ?.setAttribute('content', `width=device-width, initial-scale=1${prefs.pinchZoom ? '' : ', maximum-scale=1'}`);
}

// Follow the device if it changes its mind about motion, unless the player chose for themselves.
window.matchMedia?.('(prefers-reduced-motion: reduce)').addEventListener?.('change', () => {
  if ('calm' in chosen) return;
  prefs = parsePrefs(JSON.stringify(chosen), deviceCalm());
  applyPrefs();
  listeners.forEach((fn) => fn(prefs));
});

// ------------------------------------------------------------------ panels

type BoolKey = Exclude<keyof AccessPrefs, 'textSize'>;

function toggle(key: BoolKey, name: string, hint: string): string {
  const id = `pref-${key}`;
  return `<div class="pref">
      <input type="checkbox" role="switch" id="${id}" data-pref="${key}" ${prefs[key] ? 'checked' : ''} aria-describedby="${id}-hint">
      <label for="${id}"><span class="switch" aria-hidden="true"></span><b>${esc(name)}</b></label>
      <p class="pref-hint" id="${id}-hint">${hint}</p>
    </div>`;
}

const SIZES: { id: TextSize; name: string }[] = [
  { id: 'standard', name: 'Standard' },
  { id: 'larger', name: 'Larger' },
  { id: 'largest', name: 'Largest' },
];

/** The accessibility settings. From the menu, `back` returns to Settings. */
export function openAccessibility(back?: () => void): void {
  const body = openModal({ title: 'Accessibility', html: '', className: 'access-card' });

  const showSettings = () => {
    setModalTitle('Accessibility');
    body.innerHTML = `
      ${back ? '<button class="linkish back" data-a="back"><span aria-hidden="true">‹</span> Settings</button>' : ''}
      <p class="lede">These change how the game looks and works on this device. They are kept in this browser, not in your world, and you can change them at any time.</p>
      <section class="menu-group">
        <h3>Reading</h3>
        <fieldset class="seg">
          <legend>Text size</legend>
          ${SIZES.map(
            (s) => `<label><input type="radio" name="text-size" value="${s.id}" ${prefs.textSize === s.id ? 'checked' : ''}><span>${s.name}</span></label>`,
          ).join('')}
        </fieldset>
        <p class="pref-hint">Larger text makes buttons bigger too, so panels need more scrolling.</p>
        ${toggle('plainJournal', 'Plain text in the journal', 'What you wrote, in the same typeface as the rest of the game instead of handwriting.')}
        ${toggle('contrast', 'Stronger contrast', 'Darker text, firmer outlines, and patterns on the Ora bar as well as colours.')}
        ${
          window.matchMedia('(pointer: coarse)').matches
            ? toggle('pinchZoom', 'Pinch to zoom', 'Zoom into any part of the screen with two fingers. Off to start with, because it can get in the way of the touch controls.')
            : ''
        }
      </section>
      <section class="menu-group">
        <h3>Movement</h3>
        ${toggle(
          'calm',
          'Calm motion',
          'Stills the water, clouds, flags and turning crystals, and the camera behind the title screen. Starts on if your device asks for less motion.',
        )}
      </section>
      <section class="menu-group">
        <h3>Controls</h3>
        ${toggle(
          'easyControls',
          'Go to list',
          'Travel to any island and use anything on it from a list, without steering. Adds a Go to button (<kbd>G</kbd>), buttons to move the map, and Find a spot for me (<kbd>F</kbd>) when you place a build.',
        )}
        ${toggle('tabMoves', 'Tab moves between buttons', 'While you play, <kbd>Tab</kbd> steps through the buttons on screen. Your Ora opens with <kbd>O</kbd> instead.')}
      </section>
      <section class="menu-group">
        <h3>Messages</h3>
        ${toggle('longMessages', 'Keep messages on screen longer', 'About ten seconds instead of four.')}
        <div class="menu-list"><button class="btn" data-a="recent">Recent messages</button></div>
      </section>
      <p class="access-foot"><button class="linkish" data-a="statement">Accessibility statement</button></p>`;
  };

  const showRecent = () => {
    setModalTitle('Recent messages');
    const items = recentToasts();
    const now = Date.now();
    body.innerHTML = `
      <button class="linkish back" data-a="settings"><span aria-hidden="true">‹</span> Accessibility</button>
      ${
        items.length
          ? `<ol class="recent">${items
              .map((m) => `<li><span>${esc(m.text)}</span><time datetime="${new Date(m.at).toISOString()}">${ago(now - m.at)}</time></li>`)
              .join('')}</ol>`
          : '<p class="muted">No messages yet this visit.</p>'
      }`;
  };

  const showStatement = () => {
    setModalTitle('Accessibility statement');
    body.innerHTML = `
      <button class="linkish back" data-a="settings"><span aria-hidden="true">‹</span> Accessibility</button>
      <div class="statement">
        <p>Archipelago should be playable by as many people as possible. It aims to meet the Web Content Accessibility Guidelines (WCAG) 2.2 at level AA, and this page says where it falls short.</p>
        <h3>What you can do</h3>
        <ul>
          <li>Play with a keyboard alone. Walk with <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or the arrow keys, use things with <kbd>E</kbd>, open the map with <kbd>M</kbd>, the journal with <kbd>J</kbd>, your Ora with <kbd>Tab</kbd> or <kbd>O</kbd>, and the menu with <kbd>Esc</kbd>.</li>
          <li>Use a screen reader. Panels and buttons are labelled, and where you are and what is next to you are read out as you move.</li>
          <li>Turn on larger text, plain journal text, stronger contrast, calm motion, a Go to list instead of steering, Tab between buttons, longer messages, and (on phones and tablets) pinch to zoom. Each is off until you turn it on, apart from calm motion, which follows your device.</li>
          <li>Play without sound. The game has none, and nothing flashes.</li>
        </ul>
        <h3>What doesn’t work well yet</h3>
        <ul>
          <li>The 3D world is drawn, not described. With a screen reader, the Go to list reaches every island and everything on it, but the scenery itself is not described.</li>
          <li>On phones and tablets, pinching to zoom the page is off to start with, because it can get in the way of the touch controls. Turn on Pinch to zoom, or use Text size. Zooming in a browser on a computer always works.</li>
          <li>In the standard look, the gold outline that shows which button has keyboard focus, and the edges of buttons and text boxes, are paler than WCAG asks for. Stronger contrast fixes them.</li>
          <li>The game has been checked with automated tools and played with a keyboard alone. It has not yet been tested with screen readers on real devices.</li>
        </ul>
        <h3>Tell us</h3>
        <p>If something gets in your way, email <a href="mailto:${CONTACT}">${CONTACT}</a>.</p>
        <p class="muted small">Last reviewed December 2026.</p>
      </div>`;
  };

  showSettings();
  body.addEventListener('change', (e) => {
    const el = e.target as HTMLInputElement;
    if (el.name === 'text-size') setPref('textSize', el.value as TextSize);
    const key = el.dataset.pref as BoolKey | undefined;
    if (key) setPref(key, el.checked);
  });
  body.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest<HTMLElement>('[data-a]')?.dataset.a;
    if (!a) return;
    if (a === 'back') back?.();
    else {
      if (a === 'recent') showRecent();
      else if (a === 'statement') showStatement();
      else showSettings();
      // Move focus to the top of the new page, so it is read from the start.
      setTimeout(() => $$('button, input', body)[0]?.focus(), 30);
    }
  });
}

function ago(ms: number): string {
  const min = Math.round(ms / 60000);
  if (min < 1) return 'just now';
  if (min === 1) return 'a minute ago';
  if (min < 60) return `${min} minutes ago`;
  const h = Math.round(min / 60);
  return h === 1 ? 'an hour ago' : `${h} hours ago`;
}
