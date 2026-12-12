// Builds a demo world for "Archie", a fictional first-year undergraduate,
// by replaying about a month of sessions through the game's own rules, so
// coaches can show a student's world. Everyone and everywhere in it is made up.
// Run: npx tsx scripts/make-archie.ts samples/archie-first-year.json
// The file it writes can be loaded from Menu → Settings → Load a saved world.

import { writeFileSync } from 'node:fs';
import {
  addReflection,
  applyReturnTide,
  createWorld,
  getIsland,
  placeBuild,
  raiseIsland,
  setIslandOra,
  freeOra,
  upkeepOra,
  buildCapacity,
  isBuildAwake,
} from '../src/core/rules';
import { createTag } from '../src/core/tags';
import { setMatters, equilibrium } from '../src/core/matters';
import { updateStitches } from '../src/core/tapestry';
import { exportWorld, parseWorld, repairWorld } from '../src/core/save';
import { formDef } from '../src/core/forms';
import { jettyOf, onPlateau } from '../src/core/terrain';
import { promptsFor } from '../src/core/prompts';
import type { FormId, Island, WorldState } from '../src/core/types';

// Local times (UK, so GMT in November and December).
const at = (iso: string) => new Date(iso + 'Z').getTime();
const min = 60_000;

let state: WorldState;

function prompt(island: Island, start: string): string {
  const p = promptsFor(island).find((x) => x.startsWith(start));
  if (!p) throw new Error(`No prompt starting "${start}" for ${island.name}`);
  return p;
}

/** The same checks the game makes when a build is placed, at a spot facing the beacon. */
function spotFor(island: Island, form: FormId, angle: number): { x: number; z: number; rot: number } {
  const radius = formDef(form).radius;
  const j = jettyOf(island);
  for (let tries = 0; tries < 400; tries++) {
    const a = angle + (tries % 2 ? 1 : -1) * Math.floor(tries / 2) * 0.09;
    for (const r of [4.2, 3.8, 4.8, 3.4, 5.4, 6.0]) {
      const lx = Math.cos(a) * r;
      const lz = Math.sin(a) * r;
      const clearOfBeacon = Math.hypot(lx, lz) > 2.4 + radius * 0.6;
      const clearOfBuilds = island.builds.every((b) => Math.hypot(b.x - lx, b.z - lz) > formDef(b.form).radius + radius + 0.6);
      const along = lx * Math.cos(j.angle) + lz * Math.sin(j.angle);
      const across = -lx * Math.sin(j.angle) + lz * Math.cos(j.angle);
      const clearOfJetty = along < j.start - radius - 0.8 || Math.abs(across) > j.width / 2 + radius + 0.5;
      if (onPlateau(island, lx, lz, 0.82) && clearOfBeacon && clearOfBuilds && clearOfJetty) {
        // Facing back towards the beacon, as if placed by someone standing there.
        return { x: lx, z: lz, rot: Math.atan2(lx, lz) + Math.PI };
      }
    }
  }
  throw new Error(`No room on ${island.name} for a ${form}`);
}

function build(
  island: Island,
  form: FormId,
  label: string,
  story: string,
  angle: number,
  now: number,
  tags: string[] = [],
  milestone = false,
) {
  const spot = spotFor(island, milestone ? 'stone' : form, angle);
  return placeBuild(state, island.id, { form, label, story, ...spot, milestone, tags }, now).build;
}

function reflect(island: Island, start: string, text: string, now: number) {
  addReflection(state, { islandId: island.id, prompt: prompt(island, start), text }, now);
}

function endSession(now: number) {
  state.lastVisit = now;
  updateStitches(state, now);
}

// ------------------------------------------------------------ session 1
// Mon 9 Nov, week 7 of the first term. A personal tutor suggested trying it.
let t = at('2026-11-09T19:40:00');
state = createWorld('Archie', 'Independence', t, {
  skin: '#d49a6a',
  hair: 'curly',
  hairColor: '#2b211c',
  outfit: 'jumper',
  outfitColor: '#3f8f8a',
  accessory: 'pack',
});
const home = getIsland(state, 'home');
const coast = createTag(state, 'the coast');
const money = createTag(state, 'money');
const confidence = createTag(state, 'confidence');

const geo = raiseIsland(state, { name: 'Geography at Wrenfield', qualities: ['curiosity', 'craft'], ora: 3, fromId: 'home' }, (t += 4 * min));
const gull = raiseIsland(state, { name: 'Gullhaven', qualities: ['connection', 'purpose'], ora: 2, fromId: 'home' }, (t += 3 * min));
const flat = raiseIsland(state, { name: 'Flat 4B', qualities: ['connection', 'custom'], ora: 1.5, fromId: 'home' }, (t += 3 * min));

build(geo, 'stone', 'Coastal erosion project, Year 12',
  'My A-level geography project on the cliffs at Gullhaven. Measured the same stretch every month for a year. It is the reason I chose this degree.',
  0.6, (t += 3 * min), [coast.id], true);
build(geo, 'telescope', 'Fieldwork on the estuary',
  'First proper fieldwork trip. Sediment samples in the rain, boots full of water, but it was the first time the course felt like mine.',
  2.2, (t += 4 * min));
build(gull, 'boat', 'The train home',
  'Three hours and two changes. I went back every weekend in September. Less since.',
  1.0, (t += 4 * min), [coast.id]);
build(gull, 'bench', 'Sea swims with Dad',
  'We swim off the harbour steps every Saturday, all year round. I haven’t been since I left.',
  3.0, (t += 3 * min));
build(flat, 'hearth', 'Sunday dinners with Kasia',
  'Kasia and I started cooking together in freshers’ week. It is the bit of the week that feels most like home.',
  4.0, (t += 4 * min));
reflect(home, 'How full does your Ora feel', 'About half. Week seven and I’m tired in a way I wasn’t at home. Everyone else seems to have it sorted.', (t += 5 * min));
endSession(t);

// ------------------------------------------------------------ session 2
// Thu 12 Nov, after a late shift.
t = at('2026-11-12T21:10:00');
applyReturnTide(state, t);
const cafe = raiseIsland(state, { name: 'Café shifts', qualities: ['craft', 'custom'], ora: 1.5, fromId: 'home' }, (t += 2 * min));
build(cafe, 'stone', 'Summer at the harbour kiosk',
  'Ran the ice cream kiosk on Gullhaven harbour the summer before uni. Learned to handle a queue out the door and the odd rude tourist.',
  0.8, (t += 3 * min), [coast.id], true);
build(cafe, 'windmill', 'Saturdays at the Halfmoon Café',
  'Twelve hours a week, more in October. It covers the gap in my rent after the loan.',
  2.6, (t += 4 * min), [money.id]);
reflect(cafe, 'What has been draining Ora', 'Closing on Friday nights and then a 9am seminar. I said yes to every extra shift in October because of rent.', (t += 4 * min));
endSession(t);

// ------------------------------------------------------------ session 3
// Wed 18 Nov.
t = at('2026-11-18T18:30:00');
applyReturnTide(state, t);
const climb = raiseIsland(state, { name: 'Climbing club', qualities: ['vitality', 'connection'], ora: 1, fromId: flat.id }, (t += 2 * min));
build(climb, 'sapling', 'Went to the taster on my own',
  'Nearly turned round at the door. Stayed, and someone lent me shoes. Back every week since.',
  1.4, (t += 4 * min), [confidence.id]);
reflect(climb, 'What would a small next step', 'Go to the Wednesday social, not just the wall. Talk to one person I don’t know yet.', (t += 4 * min));
reflect(flat, 'Who else lives on', 'Priya, Tom, Jonah, Elise and Kasia. Kasia and I cook on Sundays. I don’t really know Jonah yet. Tom is loud but kind.', (t += 5 * min));
endSession(t);

// ------------------------------------------------------------ session 4
// Wed 25 Nov. First essay back.
t = at('2026-11-25T20:00:00');
applyReturnTide(state, t);
build(geo, 'workshop', 'First essay: 58',
  'Not what I hoped for. The feedback said I describe more than I argue. I booked a session with the writing centre.',
  4.0, (t += 3 * min), [confidence.id]);
reflect(geo, 'What are you proud of', 'Asking a question in the GIS lab even though I thought it was obvious. It wasn’t. Three other people had the same one.', (t += 4 * min));
// Less time at home than planned, more at the café.
setIslandOra(state, gull.id, 0.5);
setIslandOra(state, cafe.id, 2.5);
endSession(t);

// ------------------------------------------------------------ session 5
// Thu 3 Dec.
t = at('2026-12-03T21:30:00');
applyReturnTide(state, t);
setIslandOra(state, geo.id, 4);
build(cafe, 'bell', 'Asked for no shifts in January',
  'Told my manager I need the exam weeks off. Was dreading it. She said fine, straight away.',
  4.4, (t += 3 * min), [money.id, confidence.id]);
build(geo, 'lighthouse', 'Maybe urban planning?',
  'A guest lecture on how towns plan for flooding. First time I could picture a job at the end of this. Want to find out more.',
  5.6, (t += 4 * min));
reflect(gull, 'What would you miss most', 'The sea at the end of my road. Here everything is brick. And Mum’s voice notes, even the long ones.', (t += 5 * min));
reflect(home, 'Where are you spending Ora out of habit', 'Extra shifts. I keep saying yes because the money feels safe, but I have enough saved for now.', (t += 4 * min));
setMatters(state, geo.id, 5);
setMatters(state, cafe.id, 2);
setMatters(state, climb.id, 3);
setMatters(state, flat.id, 4);
setMatters(state, gull.id, 4);
endSession((t += 2 * min));

// ------------------------------------------------------------ session 6
// Thu 10 Dec, end of term in sight.
t = at('2026-12-10T19:15:00');
applyReturnTide(state, t);
reflect(geo, 'Is Geography at Wrenfield getting', 'Probably the Ora left over after shifts. Reading week helped. The GIS project is due on the 15th and I haven’t started the map.', (t += 3 * min));
endSession((t += 2 * min));

// ------------------------------------------------------------ checks
const text = exportWorld(state);
const back = parseWorld(text);
repairWorld(back);
const eq = equilibrium(back);
console.log('Ora', back.oraTotal, 'upkeep', upkeepOra(back), 'free', freeOra(back));
for (const i of back.islands.filter((x) => !x.home)) {
  const awake = i.builds.filter((b) => !b.milestone).filter((b) => isBuildAwake(i, b)).length;
  const regular = i.builds.filter((b) => !b.milestone).length;
  console.log(`  ${i.name}: ${i.ora} Ora, holds ${buildCapacity(i)}, ${regular} builds (${regular - awake} asleep), ${i.builds.filter((b) => b.milestone).length} milestones, matters ${i.matters}`);
}
console.log('reflections', back.reflections.length, 'stitches', back.stitches.map((s) => s.id).join(', '));
console.log('equilibrium', eq.status, 'less:', eq.less.join(', '), 'more:', eq.more.join(', '));

writeFileSync(process.argv[2] ?? 'samples/archie-first-year.json', JSON.stringify({ archipelago: 1, world: state }) + '\n');
