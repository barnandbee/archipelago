// Labels on builds: the picker used when making or reading a build, and the
// panel that lists every label and where it has been used.

import { formDef } from '../core/forms';
import {
  createTag,
  deleteTag,
  findTag,
  findTagByName,
  MAX_TAG_LENGTH,
  MAX_TAGS_PER_BUILD,
  releasedTagUses,
  renameTag,
  setTagColor,
  TAG_COLORS,
  tagUses,
} from '../core/tags';
import type { WorldState } from '../core/types';
import type { GameContext } from './context';
import { $, $$, esc, openModal, toast } from './dom';
import { openMap } from './map';

/** Read-only chips for a set of labels. */
export function tagChips(state: WorldState, ids: string[]): string {
  const tags = ids.map((id) => findTag(state, id)).filter((t) => !!t);
  if (!tags.length) return '';
  return `<div class="tag-row">${tags.map((t) => `<span class="tag-chip static"><i style="background:${t!.color}"></i>${esc(t!.name)}</span>`).join('')}</div>`;
}

/**
 * A label picker: toggle existing labels, or type a new one. Changes are
 * reported through onChange with the selected ids; new labels are created
 * in the world straight away so they can be reused.
 *
 * An exercise can suggest a label. It starts ticked. If the player has no
 * label by that name yet, it is only made when they keep it ticked and call
 * the returned function, which gives the final ids.
 */
export function mountTagPicker(
  root: HTMLElement,
  state: WorldState,
  selected: string[],
  onChange: (ids: string[]) => void,
  suggested?: string,
): () => string[] {
  let ids = [...selected];
  const existing = suggested ? findTagByName(state, suggested) : undefined;
  if (existing && !ids.includes(existing.id) && ids.length < MAX_TAGS_PER_BUILD) ids.push(existing.id);
  // A suggested label the player does not have yet: shown ticked, made on use.
  let pending = suggested && !existing ? suggested : '';
  let pendingOn = !!pending;
  const count = () => ids.length + (pendingOn ? 1 : 0);
  const render = () => {
    root.innerHTML = `
      <div class="tag-pick" role="group" aria-label="Labels">
        ${pending ? `<button type="button" class="tag-chip suggested" data-pending aria-pressed="${pendingOn}"><i></i>${esc(pending)}</button>` : ''}
        ${state.tags
          .map(
            (t) =>
              `<button type="button" class="tag-chip" data-t="${t.id}" aria-pressed="${ids.includes(t.id)}"><i style="background:${t.color}"></i>${esc(t.name)}</button>`,
          )
          .join('')}
        <span class="tag-new"><input data-new maxlength="${MAX_TAG_LENGTH}" placeholder="${state.tags.length ? 'New label' : 'e.g. Italy, youth, angry'}" aria-label="New label"><button type="button" class="btn small" data-add>Add</button></span>
      </div>
      ${suggested ? `<p class="muted small tag-suggest">The exercise suggests “${esc(suggested)}”. Untick it if it doesn’t fit.</p>` : ''}`;
    const input = $('[data-new]', root) as HTMLInputElement;
    const add = () => {
      const name = input.value.trim();
      if (!name) return;
      try {
        if (count() >= MAX_TAGS_PER_BUILD) throw new Error(`A build can carry up to ${MAX_TAGS_PER_BUILD} labels.`);
        const tag = createTag(state, name);
        if (pending && tag.name.toLowerCase() === pending.toLowerCase()) {
          pending = '';
          pendingOn = false;
        }
        if (!ids.includes(tag.id)) ids.push(tag.id);
        onChange(ids);
        render();
        ($('[data-new]', root) as HTMLInputElement).focus();
      } catch (err) {
        toast((err as Error).message, 'warn');
      }
    };
    $('[data-add]', root).addEventListener('click', add);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        add();
      }
    });
    for (const chip of $$('[data-t]', root)) {
      chip.addEventListener('click', () => {
        const id = chip.dataset.t!;
        if (ids.includes(id)) ids = ids.filter((x) => x !== id);
        else if (count() >= MAX_TAGS_PER_BUILD) return toast(`A build can carry up to ${MAX_TAGS_PER_BUILD} labels.`, 'warn');
        else ids.push(id);
        chip.setAttribute('aria-pressed', String(ids.includes(id)));
        onChange(ids);
      });
    }
    root.querySelector<HTMLElement>('[data-pending]')?.addEventListener('click', (e) => {
      if (!pendingOn && count() >= MAX_TAGS_PER_BUILD) return toast(`A build can carry up to ${MAX_TAGS_PER_BUILD} labels.`, 'warn');
      pendingOn = !pendingOn;
      (e.currentTarget as HTMLElement).setAttribute('aria-pressed', String(pendingOn));
    });
  };
  render();
  return () => {
    if (pending && pendingOn) {
      try {
        const tag = createTag(state, pending);
        if (!ids.includes(tag.id)) ids.push(tag.id);
      } catch {
        // Too many labels already: the build goes ahead without it.
      }
      pending = '';
      pendingOn = false;
    }
    return ids;
  };
}

/** Every label, where it is used, and ways to rename, recolour or remove it. */
export function openLabels(ctx: GameContext): void {
  const state = ctx.state;
  const body = openModal({
    title: 'Labels',
    wide: true,
    html: `
      <p class="lede">Labels are your own words for themes that run across islands: a place, a time of life, a feeling. Put them on builds from a build’s card. Each label flies as a small coloured pennant beside the builds that carry it.</p>
      <div class="row tag-create"><input data-name maxlength="${MAX_TAG_LENGTH}" placeholder="New label, e.g. Italy" aria-label="New label"><button class="btn" data-create>Add label</button></div>
      <div data-list></div>`,
  });

  const render = () => {
    const list = $('[data-list]', body);
    if (!state.tags.length) {
      list.innerHTML = '<p class="empty">No labels yet. Make one here or from any build.</p>';
      return;
    }
    list.innerHTML = state.tags
      .map((t) => {
        const uses = tagUses(state, t.id);
        const islands = new Set(uses.map((u) => u.island.id)).size;
        const released = releasedTagUses(state, t.id);
        return `<article class="label-card" data-id="${t.id}">
          <header>
            <button class="swatch" data-color style="background:${t.color}" aria-label="Change colour of ${esc(t.name)}"></button>
            <b>${esc(t.name)}</b>
            <span class="muted small">${uses.length} build${uses.length === 1 ? '' : 's'} · ${islands} island${islands === 1 ? '' : 's'}${released ? ` · ${released} released` : ''}</span>
          </header>
          ${
            uses.length
              ? `<ul class="label-uses">${uses
                  .map((u) => `<li><span>${esc(u.build.label)}</span><span class="muted">${esc(formDef(u.build.form).name)} on ${esc(u.island.home ? 'Home' : u.island.name)}</span></li>`)
                  .join('')}</ul>`
              : '<p class="muted small">Not on any build yet.</p>'
          }
          <div class="colors" data-colors hidden>${TAG_COLORS.map(
            (c) => `<button class="swatch ${c === t.color ? 'on' : ''}" data-set="${c}" style="background:${c}" aria-label="Use this colour"></button>`,
          ).join('')}</div>
          <div class="row">
            ${uses.length ? '<button class="btn small" data-map>Show on the map</button>' : ''}
            <button class="btn small ghost" data-rename>Rename</button>
            <button class="btn small ghost danger" data-delete>Remove</button>
          </div>
        </article>`;
      })
      .join('');
  };

  const create = () => {
    const input = $('[data-name]', body) as HTMLInputElement;
    if (!input.value.trim()) return;
    try {
      createTag(state, input.value);
      input.value = '';
      ctx.commit();
      render();
    } catch (err) {
      toast((err as Error).message, 'warn');
    }
  };
  $('[data-create]', body).addEventListener('click', create);
  ($('[data-name]', body) as HTMLInputElement).addEventListener('keydown', (e) => e.key === 'Enter' && create());

  body.addEventListener('click', (e) => {
    const el = e.target as HTMLElement;
    const card = el.closest<HTMLElement>('.label-card');
    if (!card) return;
    const id = card.dataset.id!;
    const tag = findTag(state, id);
    if (!tag) return;
    if (el.closest('[data-color]')) {
      const box = $('[data-colors]', card);
      box.hidden = !box.hidden;
    } else if (el.closest('[data-set]')) {
      setTagColor(state, id, el.closest<HTMLElement>('[data-set]')!.dataset.set!);
      ctx.commit();
      render();
    } else if (el.closest('[data-map]')) {
      openMap(ctx, { tagId: id });
    } else if (el.closest('[data-rename]')) {
      const header = $('header b', card);
      header.innerHTML = `<input data-rename-input maxlength="${MAX_TAG_LENGTH}" value="${esc(tag.name)}" aria-label="New name">`;
      const input = $('[data-rename-input]', card) as HTMLInputElement;
      input.focus();
      input.select();
      let done = false;
      const save = () => {
        if (done) return;
        done = true;
        try {
          renameTag(state, id, input.value);
          ctx.commit();
        } catch (err) {
          toast((err as Error).message, 'warn');
        }
        render();
      };
      input.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') save();
        if (ev.key === 'Escape') {
          ev.stopPropagation();
          done = true;
          render();
        }
      });
      input.addEventListener('blur', save);
    } else if (el.closest('[data-delete]')) {
      const uses = tagUses(state, id).length;
      const row = el.closest<HTMLElement>('.row')!;
      row.innerHTML = `<span class="small">Remove “${esc(tag.name)}”${uses ? ` from ${uses} build${uses === 1 ? '' : 's'}` : ''}? The builds stay.</span>
        <button class="btn small" data-keep>Keep it</button><button class="btn small danger" data-confirm>Remove</button>`;
    } else if (el.closest('[data-keep]')) {
      render();
    } else if (el.closest('[data-confirm]')) {
      deleteTag(state, id);
      ctx.commit();
      render();
    }
  });
  render();
}
