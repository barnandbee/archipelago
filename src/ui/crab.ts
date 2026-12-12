// Meeting the happenstance hermit crab: it shows what it has brought, and the
// player takes it. A question waits until it is answered; everything else is
// taken at once, and then the crab goes on its way.

import { accessoryName } from '../core/appearance';
import { acceptCrabGift, CRAB_ORA, questionSkill, SKILL_NAMES } from '../core/crab';
import { getIsland, growthFor, REWARDS } from '../core/rules';
import type { Accessory } from '../core/types';
import type { GameContext } from './context';
import { closeModal, esc, formatOra, openModal, toast } from './dom';
import { openBuildPicker } from './panels';

const HAPPENSTANCE =
  'Planned happenstance: chance plays a part in every life and career. Curiosity, persistence, flexibility, optimism and being willing to take a risk help you make something of it.';

export function openCrab(ctx: GameContext): void {
  const state = ctx.state;
  const crab = state.crab;
  if (!crab) return;
  const island = getIsland(state, crab.islandId);
  const where = esc(island.name);

  let gift = '';
  let actions = '';
  if (crab.gift === 'question') {
    const skill = SKILL_NAMES[questionSkill(crab.detail ?? '')];
    gift = `<p>It has brought you a question about <b>${esc(skill)}</b>.</p>
      <p class="crab-question">${esc(crab.detail ?? '')}</p>
      <label class="field"><span class="sr">Your answer</span><textarea data-answer rows="5" autofocus></textarea></label>
      <p class="muted small">+${formatOra(growthFor(state.oraTotal, REWARDS.reflection))} Ora, on top of today’s reflections. It goes in your journal with your other reflections.</p>`;
    actions = `<button class="btn" data-later>Not now</button><button class="btn primary" data-take>Keep it</button>`;
  } else if (crab.gift === 'build') {
    gift = `<p>It has brought you <b>a build</b>. A gift from the hermit crab takes no room on an island and never falls asleep. Put it here, or on any island later.</p>`;
    actions = `<button class="btn" data-take data-keep>Keep it for later</button><button class="btn primary" data-take data-place autofocus>Place it on ${where}</button>`;
  } else if (crab.gift === 'ora') {
    gift = `<p>It has brought you <b>a little Ora: +${formatOra(growthFor(state.oraTotal, CRAB_ORA))}</b>. It rests at Home until you give it to an island.</p>`;
    actions = `<button class="btn primary" data-take autofocus>Thank you</button>`;
  } else {
    const name = accessoryName((crab.detail ?? 'tricorne') as Accessory);
    gift = `<p>It has brought you something to wear: <b>a ${esc(name.toLowerCase())}</b>. You’ll find it in the wardrobe at Home from now on.</p>`;
    actions = `<button class="btn" data-take>Thank you</button><button class="btn primary" data-take data-wear autofocus>Wear it now</button>`;
  }

  const body = openModal({
    title: 'The happenstance hermit crab',
    className: 'crab-card',
    html: `
      <p class="lede">A hermit crab has wandered onto ${where}, carrying something it found.</p>
      ${gift}
      <p class="muted small crab-note">${HAPPENSTANCE}</p>
      <div class="row end">${actions}</div>`,
  });

  body.querySelector('[data-later]')?.addEventListener('click', () => {
    closeModal();
    toast('The hermit crab will wait here until you come back.');
  });

  for (const btn of body.querySelectorAll<HTMLElement>('[data-take]')) {
    btn.addEventListener('click', () => {
      const answer = (body.querySelector('[data-answer]') as HTMLTextAreaElement | null)?.value ?? '';
      let result;
      try {
        result = acceptCrabGift(state, ctx.now(), answer);
      } catch (err) {
        toast((err as Error).message, 'warn');
        return;
      }
      closeModal();
      if (result.gift === 'question') toast(result.ora ? `+${result.ora} Ora · kept in your journal` : 'Kept in your journal', result.ora ? 'ora' : 'info');
      else if (result.gift === 'ora') toast(`+${result.ora} Ora from the hermit crab`, 'ora');
      else if (result.gift === 'wardrobe' && result.extra) {
        if (btn.hasAttribute('data-wear')) ctx.setAppearance({ ...state.appearance, accessory: result.extra });
        else toast(`The ${accessoryName(result.extra).toLowerCase()} is in the wardrobe at Home`, 'info');
      } else if (result.gift === 'build' && btn.hasAttribute('data-keep')) {
        toast('The gift is waiting. Place it from any island’s beacon.', 'info');
      }
      ctx.commit();
      if (result.gift === 'build' && btn.hasAttribute('data-place')) openBuildPicker(ctx, island.id, false, true);
    });
  }
}
