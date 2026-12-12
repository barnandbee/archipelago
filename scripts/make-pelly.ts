// Builds a demo world for "Pelly", a fictional first-year Chemistry student
// who said yes to everything, with broadly named islands. Replayed through
// the game's own rules. Everyone and everywhere in it is made up.
// Run: npx tsx scripts/make-pelly.ts samples/pelly-first-year.json
// The file it writes can be loaded from Menu → Settings → Load a saved world.

import { writeFileSync } from 'node:fs';
import { createWorld, freeOra, getIsland, raiseIsland, setIslandOra } from '../src/core/rules';
import { createTag } from '../src/core/tags';
import { setMatters } from '../src/core/matters';
import { at, MIN, sampleWorld } from './sample-world';

// ------------------------------------------------------------ session 1
// Tue 3 Nov, week 6 of the first term. Shown it in a skills workshop.
let t = at('2026-11-03T20:15:00');
const w = sampleWorld(
  createWorld('Pelly', 'Freedom', t, {
    skin: '#f6d7b8',
    hair: 'bun',
    hairColor: '#a8693a',
    outfit: 'jacket',
    outfitColor: '#c4607a',
    accessory: 'scarf',
  }),
);
const state = w.state;
const home = getIsland(state, 'home');
const yes = createTag(state, 'saying yes');
const horses = createTag(state, 'horses');
const teaching = createTag(state, 'teaching');

const chem = raiseIsland(state, { name: 'Chemistry', qualities: ['curiosity', 'craft'], ora: 2.5, fromId: 'home' }, (t += 3 * MIN));
const lead = raiseIsland(state, { name: 'Leadership', qualities: ['connection', 'vitality'], ora: 2, fromId: 'home' }, (t += 2 * MIN));
const hobbies = raiseIsland(state, { name: 'Hobbies', qualities: ['vitality', 'custom'], ora: 1.5, fromId: 'home' }, (t += 2 * MIN));
const community = raiseIsland(state, { name: 'Community', qualities: ['connection', 'purpose'], ora: 1, fromId: lead.id }, (t += 3 * MIN));

w.build(chem, 'telescope', 'Spectroscopy finally clicked',
  'Three weeks of not getting it, then one workshop where it all made sense. I stayed behind to ask more questions.',
  1.2, (t += 4 * MIN));
w.build(chem, 'windmill', 'Lab write-ups every week',
  'A write-up due every Monday. I do them on Sunday night after riding, which is not ideal.',
  3.4, (t += 3 * MIN));
w.build(lead, 'arch', 'Said yes to everything in freshers’ week',
  'Signed up for eleven societies. Kept going to four. Ended up running for first-year rep in two of them.',
  0.4, (t += 3 * MIN), [yes.id]);
w.build(lead, 'bell', 'First-year rep, Chemistry Society',
  'Elected in week three. I speak for the first years at committee meetings and organise the socials.',
  2.4, (t += 3 * MIN), [yes.id]);
w.build(hobbies, 'boat', 'Sunday rides on Juniper',
  'Juniper is a grey mare at Hollybrook Stables, twenty minutes out of town. I have ridden since I was eight.',
  1.8, (t += 4 * MIN), [horses.id]);
w.milestone(hobbies, 'Rosette at the county show, age 15',
  'Second place in the novice jumping. First time I competed. My hands shook all the way round.',
  4.2, (t += 3 * MIN), [horses.id]);
w.build(community, 'garden', 'Science club at Kestrel Lane Primary',
  'Volunteering on Thursday afternoons with Year 5. Last week we made slime and talked about polymers.',
  2.0, (t += 4 * MIN), [yes.id, teaching.id]);
w.reflect(home, 'How full does your Ora feel', 'Full on the outside, empty on the inside? I love all of it but I am never not rushing.', (t += 4 * MIN));
w.close(t);

// ------------------------------------------------------------ session 2
// Fri 6 Nov.
t = at('2026-11-06T17:40:00');
w.open(t);
const career = raiseIsland(state, { name: 'Career/Work', qualities: ['purpose', 'craft'], ora: 1, fromId: chem.id }, (t += 2 * MIN));
w.milestone(career, 'Work experience at a vet practice, Year 11',
  'A week at the vets in my home town. Mostly cleaning, but I saw a horse being scanned and asked a hundred questions.',
  0.9, (t += 3 * MIN), [horses.id]);
w.build(career, 'lighthouse', 'Pharma or teaching?',
  'Went to the careers fair. The pharma stands were exciting, but the science club is the part of my week I like most.',
  2.8, (t += 4 * MIN), [teaching.id]);
w.reflect(lead, 'What has been draining Ora', 'Society emails at midnight. I am rep, I help run the Instagram, and netball is three evenings a week.', (t += 4 * MIN));
w.close(t);

// ------------------------------------------------------------ session 3
// Fri 13 Nov.
t = at('2026-11-13T18:05:00');
w.open(t);
w.build(lead, 'tower', 'Netball: made the second team',
  'Trials were brutal. Made the seconds, which means Wednesday matches as well as training.',
  4.4, (t += 3 * MIN));
w.build(chem, 'hearth', 'Tuesday study group',
  'Four of us from the lab started meeting in the library on Tuesdays. It helps more than I expected.',
  5.2, (t += 4 * MIN));
w.reflect(hobbies, 'What does Hobbies give you', 'Two hours where no one needs anything from me. Juniper does not care about my grades.', (t += 4 * MIN));
w.close(t);

// ------------------------------------------------------------ session 4
// Fri 20 Nov. More society work; the time came out of Chemistry.
t = at('2026-11-20T21:20:00');
w.open(t);
setIslandOra(state, chem.id, 1.5);
setIslandOra(state, lead.id, 3);
w.build(lead, 'workshop', 'Running the society Instagram',
  'Took it on when the second years got busy. Posting three times a week takes longer than it looks.',
  5.6, (t += 3 * MIN), [yes.id]);
w.reflect(community, 'What are you proud of', 'A Year 5 kid at science club said they want to be a chemist now. I nearly cried in the car park.', (t += 4 * MIN));
w.close(t);

// ------------------------------------------------------------ session 5
// Fri 27 Nov.
t = at('2026-11-27T17:55:00');
w.open(t);
w.build(career, 'telescope', 'Spring week application',
  'Applying for a spring insight week at Halden Pharma. Deadline is 20 December. Halfway through the form.',
  4.6, (t += 4 * MIN), [yes.id]);
w.reflect(career, 'What would a small next step', 'Book a careers appointment about teaching versus pharma. And finish the spring week form before the 20th.', (t += 4 * MIN));
w.close(t);

// ------------------------------------------------------------ session 6
// Fri 4 Dec.
t = at('2026-12-04T19:30:00');
w.open(t);
setIslandOra(state, lead.id, 4);
setIslandOra(state, hobbies.id, 2);
w.build(hobbies, 'garden', 'Mucking out on Saturdays',
  'I help at the yard on Saturday mornings and get my lessons cheaper. Early starts, but I like the quiet.',
  3.6, (t += 3 * MIN), [horses.id]);
w.reflect(chem, 'Is Chemistry getting', 'Left over, honestly. I skipped the study group twice for netball and my lab write-ups are rushed.', (t += 3 * MIN));
setMatters(state, chem.id, 5);
setMatters(state, career.id, 3);
setMatters(state, community.id, 3);
setMatters(state, lead.id, 4);
setMatters(state, hobbies.id, 4);
w.close((t += 2 * MIN));

// ------------------------------------------------------------ session 7
// Wed 9 Dec.
t = at('2026-12-09T22:10:00');
w.open(t);
w.reflect(lead, 'What are you putting up with', 'Running the Instagram. Someone else offered to take it. I said no because I did not want to look like I could not cope.', (t += 4 * MIN));
w.reflect(home, 'If you could only keep one island', 'Chemistry. It is why I am here. Which is funny, because it is the one I give least to.', (t += 4 * MIN));
// Everything else goes out too, mostly to Leadership.
setIslandOra(state, community.id, 1.5);
setIslandOra(state, career.id, 1.5);
setIslandOra(state, lead.id, 4.5);
w.close((t += 2 * MIN));

if (freeOra(state) >= 0.5) throw new Error(`Pelly should have given out nearly all their Ora, not left ${freeOra(state)}`);
w.summary();
writeFileSync(process.argv[2] ?? 'samples/pelly-first-year.json', w.text());
