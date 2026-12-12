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

**To rebuild it** after a change to the rules: `npx tsx scripts/make-archie.ts samples/archie-first-year.json`. `tests/samples.test.ts` checks that it still loads as it should.
