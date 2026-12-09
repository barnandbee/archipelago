# Archipelago: design notes

Archipelago is a cosy low-poly 3D game. The player builds a world of islands around a character who stands for them: their career, what they want, what they like, what has meaning. The world grows slowly over time. The central limit is **Ora**, a single supply of time and energy that everything draws on.

This document records the decisions from the first interview, the rules as built in the first playable version, and the questions still open.

## Decisions from the first interview

| Question | Decision |
| --- | --- |
| Whose world is it? | The player's own, fictionalised. They can play it imaginatively or keep it close to their real thoughts and process. |
| Guided use | A coach-guided mode where a coach sets exercises that the player experiences inside their own world. |
| The core element | An invented substance, **Ora**, that stands for time and energy. |
| Platforming | Traversal only. Running and jumping get you around; building and allocating are the game. |
| Islands | The player raises and names them. |
| Ora over time | The total grows slowly. |
| Neglect | The player chooses: builds go dormant when Ora leaves, and the player can release them "with gratitude". |
| What gets built | Both: a library of symbolic forms, each labelled with the player's own meaning and story. |
| The "bars" | Both, linked: Ora goes into islands, islands feed qualities, and the qualities are the result. |
| Ways Ora grows | Reflection, milestones, coach exercises, and returning over time. |
| Coach mode v1 | Exercise packs, sent as a code. |
| Look | Cosy low-poly. |
| Qualities | A fixed set plus one the player names. |
| Saving | On the player's device. |
| Ora granularity | A smooth amount (shown to one decimal). |
| Platform | Browser, Three.js. |

## How it works now

### Ora

- A new world starts with **10 Ora**.
- Ora is either given to an island or **free**. Free Ora rests in the well at Home, shown as floating orbs (one per whole Ora).
- An island can only gain Ora that is free. To give one island more, the player first takes it from another. This is the scarcity at the centre of the game.
- The HUD's top bar is the "health bar": the total Ora, split into the colours of the qualities it currently feeds, with free Ora as a striped segment.

### Islands

- Home is always there. It holds free Ora and up to 3 builds of its own.
- The player raises new islands from any beacon. Each needs a name and 1 to 3 qualities. It rises at the nearest free spot in rings around Home, and stepping stones lead to it from the island it was raised from.
- An island's look follows its Ora: grass and trees turn from dusty olive to green, flowers in its quality colours appear, and its beacon crystal glows brighter.

### Qualities

- Fixed: **Craft, Connection, Curiosity, Vitality, Purpose**, plus one the player names during setup (for example Play, Faith, Adventure).
- Each island splits its Ora evenly across the qualities it feeds. A quality's value is the sum of those shares.

### Builds

- Twelve forms, each with a suggested meaning: Lighthouse (direction), Sapling (growth), Hearth (belonging), Workshop (craft), Tower (ambition), Bench (rest), Garden (care), Telescope (curiosity), Windmill (steady effort), Arch (threshold), Boat (adventure), Bell (voice).
- Every build carries the player's own label and an optional story. The player chooses where it stands by walking there with a preview.
- **Each whole Ora on an island holds one build awake.** Builds stay awake in the order they were made. When Ora leaves, the newest ones go dormant: grey and still. Nothing is lost, and giving the Ora back wakes them.
- **Milestones** are standing stones for things that happened. They never go dormant and take no build space.
- **Release with gratitude** takes a build off its island and keeps it, with an optional note, in the Driftwood section of the journal.

### How Ora grows

| Source | Amount | Limit |
| --- | --- | --- |
| Reflection (answer a question at any beacon) | +0.2 | First 3 each day. Later reflections are still kept. |
| Milestone | +0.5 | First 2 each day. |
| Finishing a coach exercise | Set by the coach: 0.5, 1, 1.5 or 2 | Once per exercise. |
| Coming back | +0.1 per full day away | Up to 0.5. No penalty for staying away. |

### Coach exercise packs

- A coach writes an exercise from the title screen ("Write an exercise"): a title, their name, an introduction, up to 10 steps, and the Ora reward.
- Step types: **Reflect** (answer the coach's prompt), **Build** (optionally suggesting a form), **Mark a milestone**, **Raise an island**, **Move Ora**.
- The exercise becomes a code beginning `ARCH1.`. The code contains the whole exercise, so nothing is uploaded. Coaches send it however they like, and the player pastes it in (or opens a link with `#pack=` where the game is hosted at a normal web address).
- In the player's world it washes up as a message in a bottle on Home's shore. Steps show in the corner and complete when the player does the matching action. The answers are kept in the journal.
- A built-in sample, "Where the light points", lets anyone try the mode.

### Saving and privacy

- The world saves automatically in the browser (`localStorage`). Nothing leaves the device.
- Menu → Save a copy gives the whole world as text (Copy or Download). Load a saved world restores it on any device.
- If the browser blocks storage, the game says so and asks the player to save a copy.

### Controls

WASD or arrows to walk, Shift to run, Space to jump, mouse drag to look, scroll to zoom, E to use, Tab for Ora, J for the journal, Esc for the menu. On touch screens: drag on the left to walk, drag on the right to look, plus Use and Jump buttons.

## Open questions for the next interview

1. **The five fixed qualities.** Are Craft, Connection, Curiosity, Vitality and Purpose the right set? Should the custom one be renameable later?
2. **The numbers.** Does 10 starting Ora and +0.2 per reflection feel right, or should growth be slower still? Should there be a ceiling?
3. **Home.** Should Home feed a quality of its own (rest, self), so keeping Ora free has a visible benefit?
4. **Builds and Ora.** Is "one awake build per whole Ora" the right link, or should different forms cost different amounts?
5. **The coach seeing the world.** Should a player be able to share a read-only view of their archipelago (or an exercise's answers) with their coach? That needs accounts or a share code.
6. **Time.** Should there be seasons or an annual review, where the player looks back at how their Ora moved?
7. **Traversal.** Is there anything to find while moving between islands (shells, driftwood, prompts), or should travel stay quiet?
8. **The character.** How much should the player customise how they look?
9. **Sound.** Music and ambient sea sounds are not in yet.

## Code map

- `src/core/`: rules with no rendering. `rules.ts` (Ora, islands, builds, growth), `packs.ts` (exercise codes and progress), `terrain.ts` and `layout.ts` (island shapes, slots, stepping stones), `save.ts` (load, save, import with repair), `forms.ts`, `qualities.ts`, `prompts.ts`.
- `src/world/`: the Three.js scene. `islandView.ts` draws one island and reacts to its Ora, `worldView.ts` owns everything and answers ground and collision queries, `builds.ts` makes each form, `player.ts` is the character controller, `followCamera.ts`, `water.ts`, `scene.ts`, `input.ts`.
- `src/ui/`: HUD, panels, title-screen flows and the coach editor, in plain DOM.
- `tests/`: Vitest tests for the rules, exercise codes, layout and stepping-stone spacing.
