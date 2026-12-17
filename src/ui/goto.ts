// The Go to list: every island and everything on it, as buttons. Choosing an
// island takes you to its beacon; choosing a thing takes you to it and opens
// it. It is there for anyone who would rather not steer (a setting).

import { $, esc, openModal } from './dom';

export interface GoToThing {
  /** Passed back to onUse. */
  key: string;
  name: string;
  /** A second line, such as a build's form. */
  note?: string;
}

export interface GoToPlace {
  islandId: string;
  name: string;
  color: string;
  here: boolean;
  things: GoToThing[];
}

export function openGoTo(places: GoToPlace[], onTravel: (islandId: string) => void, onUse: (key: string) => void): void {
  const body = openModal({
    title: 'Go to',
    className: 'goto-card',
    html: `
      <p class="lede">Choose an island to go to its beacon, or something on it to go there and open it.</p>
      ${places
        .map(
          (p) => `<section class="goto-group" aria-labelledby="goto-${esc(p.islandId)}">
            <h3 id="goto-${esc(p.islandId)}">
              <button class="goto-island" data-travel="${esc(p.islandId)}">
                <i class="mb-gem" style="background:${p.color}" aria-hidden="true"></i>${esc(p.name)}${p.here ? '<span class="goto-here">You are here</span>' : ''}
              </button>
            </h3>
            ${
              p.things.length
                ? `<ul class="goto-things">${p.things
                    .map(
                      (t) =>
                        `<li><button class="goto-thing" data-use="${esc(t.key)}"><span>${esc(t.name)}</span>${t.note ? `<span class="muted small">${esc(t.note)}</span>` : ''}</button></li>`,
                    )
                    .join('')}</ul>`
                : ''
            }
          </section>`,
        )
        .join('')}`,
  });
  body.addEventListener('click', (e) => {
    const el = e.target as HTMLElement;
    const travel = el.closest<HTMLElement>('[data-travel]')?.dataset.travel;
    const use = el.closest<HTMLElement>('[data-use]')?.dataset.use;
    if (travel) onTravel(travel);
    else if (use) onUse(use);
  });
  // Start on the island you are on.
  setTimeout(() => body.querySelector<HTMLElement>('.goto-group:has(.goto-here) .goto-island')?.focus() ?? $('.goto-island', body).focus(), 40);
}
