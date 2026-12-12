// Builds a demo world for "Archie", a fictional first-year undergraduate,
// by replaying about a month of sessions through the game's own rules, so
// coaches can show a student's world. Everyone and everywhere in it is made up.
// Run: npx tsx scripts/make-archie.ts samples/archie-first-year.json
// The file it writes can be loaded from Menu → Settings → Load a saved world.

import { writeFileSync } from 'node:fs';
import { createWorld, getIsland, raiseIsland, setIslandOra } from '../src/core/rules';
import { createTag } from '../src/core/tags';
import { setMatters } from '../src/core/matters';
import { at, MIN, sampleWorld } from './sample-world';

// ------------------------------------------------------------ session 1
// Mon 9 Nov, week 7 of the first term. A personal tutor suggested trying it.
let t = at('2026-11-09T19:40:00');
const w = sampleWorld(
  createWorld('Archie', 'Independence', t, {
    skin: '#d49a6a',
    hair: 'curly',
    hairColor: '#2b211c',
    outfit: 'jumper',
    outfitColor: '#3f8f8a',
    accessory: 'pack',
  }),
);
const state = w.state;
const home = getIsland(state, 'home');
const coast = createTag(state, 'the coast');
const money = createTag(state, 'money');
const confidence = createTag(state, 'confidence');

const geo = raiseIsland(state, { name: 'Geography at Wrenfield', qualities: ['curiosity', 'craft'], ora: 3, fromId: 'home' }, (t += 4 * MIN));
const gull = raiseIsland(state, { name: 'Gullhaven', qualities: ['connection', 'purpose'], ora: 2, fromId: 'home' }, (t += 3 * MIN));
const flat = raiseIsland(state, { name: 'Flat 4B', qualities: ['connection', 'custom'], ora: 1.5, fromId: 'home' }, (t += 3 * MIN));

w.milestone(geo, 'Coastal erosion project, Year 12',
  'My A-level geography project on the cliffs at Gullhaven. Measured the same stretch every month for a year. It is the reason I chose this degree.',
  0.6, (t += 3 * MIN), [coast.id]);
w.build(geo, 'telescope', 'Fieldwork on the estuary',
  'First proper fieldwork trip. Sediment samples in the rain, boots full of water, but it was the first time the course felt like mine.',
  2.2, (t += 4 * MIN));
w.build(gull, 'boat', 'The train home',
  'Three hours and two changes. I went back every weekend in September. Less since.',
  1.0, (t += 4 * MIN), [coast.id]);
w.build(gull, 'bench', 'Sea swims with Dad',
  'We swim off the harbour steps every Saturday, all year round. I haven’t been since I left.',
  3.0, (t += 3 * MIN));
w.build(flat, 'hearth', 'Sunday dinners with Kasia',
  'Kasia and I started cooking together in freshers’ week. It is the bit of the week that feels most like home.',
  4.0, (t += 4 * MIN));
w.reflect(home, 'How full does your Ora feel', 'About half. Week seven and I’m tired in a way I wasn’t at home. Everyone else seems to have it sorted.', (t += 5 * MIN));
w.close(t);

// ------------------------------------------------------------ session 2
// Thu 12 Nov, after a late shift.
t = at('2026-11-12T21:10:00');
w.open(t);
const cafe = raiseIsland(state, { name: 'Café shifts', qualities: ['craft', 'custom'], ora: 1.5, fromId: 'home' }, (t += 2 * MIN));
w.milestone(cafe, 'Summer at the harbour kiosk',
  'Ran the ice cream kiosk on Gullhaven harbour the summer before uni. Learned to handle a queue out the door and the odd rude tourist.',
  0.8, (t += 3 * MIN), [coast.id]);
w.build(cafe, 'windmill', 'Saturdays at the Halfmoon Café',
  'Twelve hours a week, more in October. It covers the gap in my rent after the loan.',
  2.6, (t += 4 * MIN), [money.id]);
w.reflect(cafe, 'What has been draining Ora', 'Closing on Friday nights and then a 9am seminar. I said yes to every extra shift in October because of rent.', (t += 4 * MIN));
w.close(t);

// ------------------------------------------------------------ session 3
// Wed 18 Nov.
t = at('2026-11-18T18:30:00');
w.open(t);
const climb = raiseIsland(state, { name: 'Climbing club', qualities: ['vitality', 'connection'], ora: 1, fromId: flat.id }, (t += 2 * MIN));
w.build(climb, 'sapling', 'Went to the taster on my own',
  'Nearly turned round at the door. Stayed, and someone lent me shoes. Back every week since.',
  1.4, (t += 4 * MIN), [confidence.id]);
w.reflect(climb, 'What would a small next step', 'Go to the Wednesday social, not just the wall. Talk to one person I don’t know yet.', (t += 4 * MIN));
w.reflect(flat, 'Who else lives on', 'Priya, Tom, Jonah, Elise and Kasia. Kasia and I cook on Sundays. I don’t really know Jonah yet. Tom is loud but kind.', (t += 5 * MIN));
w.close(t);

// ------------------------------------------------------------ session 4
// Wed 25 Nov. First essay back.
t = at('2026-11-25T20:00:00');
w.open(t);
w.build(geo, 'workshop', 'First essay: 58',
  'Not what I hoped for. The feedback said I describe more than I argue. I booked a session with the writing centre.',
  4.0, (t += 3 * MIN), [confidence.id]);
w.reflect(geo, 'What are you proud of', 'Asking a question in the GIS lab even though I thought it was obvious. It wasn’t. Three other people had the same one.', (t += 4 * MIN));
// Less time at home than planned, more at the café.
setIslandOra(state, gull.id, 0.5);
setIslandOra(state, cafe.id, 2.5);
w.close(t);

// ------------------------------------------------------------ session 5
// Thu 3 Dec.
t = at('2026-12-03T21:30:00');
w.open(t);
setIslandOra(state, geo.id, 4);
w.build(cafe, 'bell', 'Asked for no shifts in January',
  'Told my manager I need the exam weeks off. Was dreading it. She said fine, straight away.',
  4.4, (t += 3 * MIN), [money.id, confidence.id]);
w.build(geo, 'lighthouse', 'Maybe urban planning?',
  'A guest lecture on how towns plan for flooding. First time I could picture a job at the end of this. Want to find out more.',
  5.6, (t += 4 * MIN));
w.reflect(gull, 'What would you miss most', 'The sea at the end of my road. Here everything is brick. And Mum’s voice notes, even the long ones.', (t += 5 * MIN));
w.reflect(home, 'Where are you spending Ora out of habit', 'Extra shifts. I keep saying yes because the money feels safe, but I have enough saved for now.', (t += 4 * MIN));
setMatters(state, geo.id, 5);
setMatters(state, cafe.id, 2);
setMatters(state, climb.id, 3);
setMatters(state, flat.id, 4);
setMatters(state, gull.id, 4);
w.close((t += 2 * MIN));

// ------------------------------------------------------------ session 6
// Thu 10 Dec, end of term in sight.
t = at('2026-12-10T19:15:00');
w.open(t);
w.reflect(geo, 'Is Geography at Wrenfield getting', 'Probably the Ora left over after shifts. Reading week helped. The GIS project is due on the 15th and I haven’t started the map.', (t += 3 * MIN));
w.close((t += 2 * MIN));

w.summary();
writeFileSync(process.argv[2] ?? 'samples/archie-first-year.json', w.text());
