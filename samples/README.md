# Sample worlds

## Archie, first-year undergraduate

`archie-first-year.json` is a demo world for coaches and tutors in higher education to show what a student's archipelago looks like. Archie, Wrenfield University, Gullhaven, the Halfmoon Café and everyone mentioned are made up.

**To load it:** in the game, Load a saved world (on the title screen, or Menu → Settings), then choose the file or paste its text. Loading replaces the world in that browser, so save a copy of your own world first.

**Who Archie is.** In the first term of a Geography degree at Wrenfield, from Gullhaven, a small coastal town three hours away by train. Archie started the world on 9 November 2026 and has played six short sessions up to 10 December. Their own quality is Independence.

| Island | Feeds | Ora | Matters | What's there |
| --- | --- | --- | --- | --- |
| Geography at Wrenfield | Curiosity, Craft | 4 | 5 dots | Fieldwork on the estuary; First essay: 58; Maybe urban planning?; milestone: Coastal erosion project, Year 12 |
| Gullhaven | Connection, Purpose | 0.5 | 4 dots | The train home; Sea swims with Dad (asleep since Ora moved away) |
| Flat 4B | Connection, Independence | 1.5 | 4 dots | Sunday dinners with Kasia |
| Café shifts | Craft, Independence | 2.5 | 2 dots | Saturdays at the Halfmoon Café; Asked for no shifts in January; milestone: Summer at the harbour kiosk |
| Climbing club | Vitality, Connection | 1 | 3 dots | Went to the taster on my own |

- 13.45 Ora in all, 2.5 in upkeep and 1.45 resting at Home, not given to any island.
- Equilibrium: **not in equilibrium yet**. Gullhaven gets less than it matters; Geography and Café shifts get more.
- Labels: *the coast* (on three islands), *money*, *confidence*.
- Eight reflections in the journal and eleven stitches in the tapestry. No exercises yet, so a coach can send one.

**Things a coach might pick up on:** the 1.45 Ora Archie hasn't placed; home mattering more than it gets; the café getting more than it matters and the bell asking for time off; the essay feedback; the urban planning lighthouse as an early direction; the sea swims that went to sleep.

When it loads, the game adds a little Ora for the days since 10 December, as it does for anyone coming back. On about half of days the hermit crab turns up too.

## Pelly, first-year who said yes to everything

`pelly-first-year.json` is a second demo world, with islands named broadly rather than after particular places and groups. Pelly, Wrenfield University, Hollybrook Stables, Juniper the horse, Kestrel Lane Primary and Halden Pharma are made up.

**Who Pelly is.** In the first term of a Chemistry degree at Wrenfield. Signed up for everything in freshers' week and is now first-year rep, on the netball second team, running a society's Instagram and volunteering at a primary school science club. Has ridden horses since they were eight. Started the world on 3 November 2026 and has played seven short sessions up to 9 December. Their own quality is Freedom.

| Island | Feeds | Ora | Matters | What's there |
| --- | --- | --- | --- | --- |
| Chemistry | Curiosity, Craft | 1.5 | 5 dots | Spectroscopy finally clicked; Lab write-ups every week; Tuesday study group (asleep since Ora moved to Leadership) |
| Leadership | Connection, Vitality | 4.5 | 4 dots | Said yes to everything in freshers' week; First-year rep, Chemistry Society; Netball: made the second team; Running the society Instagram |
| Hobbies | Vitality, Freedom | 2 | 4 dots | Sunday rides on Juniper; Mucking out on Saturdays; milestone: *Rosette at the county show, age 15* |
| Community | Connection, Purpose | 1.5 | 3 dots | Science club at Kestrel Lane Primary |
| Career/Work | Purpose, Craft | 1.5 | 3 dots | Pharma or teaching?; Spring week application; milestone: *Work experience at a vet practice, Year 11* |

- 13.65 Ora in all, 2.5 in upkeep and only 0.15 resting at Home: nearly everything is given out.
- Equilibrium: **not in equilibrium yet**. Chemistry gets less than it matters; Leadership gets more.
- Labels: *saying yes* (on three islands), *horses*, *teaching*.
- Eight reflections in the journal and fourteen stitches in the tapestry. No exercises yet.

**Things a coach might pick up on:** Chemistry being the island Pelly would protect but gives least to; the study group that went to sleep; saying yes as a thread across three islands; keeping the Instagram so as not to look as if they can't cope; teaching showing up on both Community and Career/Work; how little Ora is left for anything new.

## Rebuilding them

After a change to the rules: `npx tsx scripts/make-archie.ts samples/archie-first-year.json` and `npx tsx scripts/make-pelly.ts samples/pelly-first-year.json`. `tests/samples.test.ts` checks that both still load as they should.
