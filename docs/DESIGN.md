# Archipelago: design notes

Archipelago is a cosy low-poly 3D game. The player builds a world of islands around a character who stands for them: their career, what they want, what they like, what has meaning. The world grows slowly over time. The central limit is **Ora**, a single supply of time and energy that everything draws on.

This document records the decisions from the first interview and from feedback since, the rules as built now, and the questions still open.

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

## Decisions from feedback

| Feedback | Decision |
| --- | --- |
| Islands look the same | Each island gets its own look from a random seed: grass colour, outline, hills, tree mix and colours. The player does not choose it. |
| A view of the whole world | A bird's-eye map in the menu (and on M), with Home in the middle. |
| Stepping stones are hard on a phone | Bigger, flatter stones set closer together. Jumps are steered toward the next stone. A fall puts you back on the stone you fell from. |
| A boat from Home | A jetty at Home with a rowboat: pick an island from a list or the map and it rows you there. Each island has a small jetty that rows you back to Home. The Boat build stays and looks different from the rowboat. |
| Labels across islands | Labels (for example "Italy", "youth", "angry") on builds, usable on any island. Tagged builds show a small pennant, one flag colour per label. A Labels panel shows where each one is used and can show them on the map. |
| Ora is too easy to spread | Slider steps of 0.5. Every island beyond Home costs 0.5 Ora upkeep. Growth slows above 12 Ora and slows more above 15. |
| The qualities | Kept for now. They will later come from career theory. |
| The character | A simple, slightly androgynous person. Chosen at the start, changed at any time from a wardrobe on Home. A few clothes, not much choice. No animals for now. |
| Coach mode | Unchanged for now. |
| Home fades when all Ora is given out | Home always stays green. |
| Seeing the split at Home | A flag at Home flies the Ora split as bands, the same as the bar at the top. |
| Building on Home | Builds and milestones go on islands only. Special things for Home, such as a trophy cabinet or collections, may come later. |
| An exercise can add an island | A new step type, **Add an island**. The coach names the island and chooses whether it leaves when the exercise ends or stays for good. |
| What a temporary island costs | Nothing: no Ora and no upkeep. It holds up to 3 builds while the exercise runs. An island that stays joins like any other: 0.5 upkeep, and the player decides how much Ora to give it. |
| When a temporary island leaves | When the exercise ends, finished or stopped. It stays while the exercise is set aside. Reflections stay in the journal; its builds go to Driftwood. |
| Coach islands look different | Mint and sea-green grass, paler sand, and their own trees: lantern trees (violet and blue crystals) and mushroom trees. |
| A first coach island | A built-in sample, **Procrastination Island**, for reflecting on what the player is putting off. |
| Trophies without ranking | A **tapestry table** at Home. Using it opens a tapestry of stitches for things that have happened (first reflection, a hundred reflections, all Ora given out, three islands and so on). It shows only what has happened: no locked slots, totals or "x of y". |
| Who made it | The menu says Archipelago is made by barnaby@futurereferenced.com and links to www.futurereferenced.com. |
| Separate journeys | Two: players and **facilitators** (coaches, teachers). Playing needs no sign-in. Writing exercises sits behind a facilitator sign-in, which is a placeholder for now. |
| A temporary island vanishing mid-walk feels odd | When its exercise ends, it waits. It sinks once the player is back on Home (on the island or its jetty), so they see it go. |
| Coaches suggesting a label | A Build or Milestone step can carry a suggested label. It is ticked in the player's build form and made in their world if they keep it; they can untick it. |
| Tapestry cards too white | The tapestry is a strip of woven linen with a bound hem. Each stitch is cross-stitched onto it inside a ring of running stitch, joined to the next by a thread. |
| Milestones look like gravestones | They are wooden posts wound with ribbons in the island's quality colours, like a barber's pole or a small maypole, with streamers. The stripes turn slowly. |
| Builds and Ora | The first build on every island is free: an island holds one build, plus one for each whole Ora. Milestones stay free. |
| Comparing islands | **What matters**: the player gives each island 1 to 5 dots for how much it matters, and sees each island's share of that beside its share of the Ora. |
| Community and the people around the player | Not yet. To think about alongside new coach exercises. |
| An aim for What matters | It is now **Equilibrium**. The aim is for Ora to go roughly where what matters is. The panel says whether the player is in equilibrium, and there is a stitch for it. A gap is still described as worth noticing, not as a failure. |
| The Future, Referenced logo | At the foot of the menu, above the credit line, linking to www.futurereferenced.com. |
| A crowded menu | The menu opens on eight tiles for the core things: Ora, Equilibrium, Map, Journal, Labels, Tapestry, Exercises, How to play. Saving, loading, going back to the title screen and deleting the world are under **Settings**. |
| The Ora bar and the side panel overlap | The side panel is gone. The bar at the top has a small arrow; tapping the bar opens the details underneath: each quality by name with its Ora, then upkeep and free Ora. |
| The wordmark | On the title screen, the dot on the i in “Archipelago” is a small gold beacon crystal, the same diamond as the top of each beacon (an octahedron stretched to 2:3), shaded in four facets. It floats gently unless the player has asked for reduced motion. Screen readers hear “Archipelago”. |
| Seeing what is built where | Tapping an island on the map lists its builds underneath: each with the colour of its dot on the map, its form, its labels, and whether it is asleep, a milestone or a gift. Below the map, **All builds** opens to list every island and what is on it. Tapping a build in either list rings it on the map with its name. |
| The journal could feel more like a journal | It is now a page from a log book: ruled lines, a double margin rule with each day's date written in it, and a gold ribbon. The questions are printed and what the player wrote is in handwriting. The Ora tab reads as a ledger. The order is the same, newest first. |
| Accessibility, without changing the game for everyone | Anything that changes how the game looks or plays is a setting, off until the player turns it on (Menu → Settings → Accessibility, or Accessibility on the title screen). Calm motion is the one exception: it starts on when the device already asks for less motion. Fixes nobody else notices are always on: focus stays inside an open panel and goes back where it was, a screen reader hears where the player is and what they could use, and the map moves with the arrow keys. |
| Fonts without a font service | The three fonts are bundled with the game, so playing it contacts nothing but the site it is on. |
| The happenstance hermit crab | Now and then, no more than once a day, a hermit crab turns up on one of the player's islands. It waits until the player finds it, then gives them one thing: a question to reflect on, a free build, a little Ora or a new extra to wear (tricorne, sunglasses or medallion). It stands for planned happenstance. |

## How it works now

### Ora

- A new world starts with **10 Ora**.
- Ora is either given to an island or **free**. Free Ora rests in the well at Home, shown as floating orbs (one per whole Ora).
- An island can only gain Ora that is free. To give one island more, the player first takes it from another. This is the scarcity at the centre of the game.
- Ora moves in steps of **0.5**.
- **Upkeep**: every island beyond Home costs **0.5 Ora** just to keep it going. Upkeep comes out of the total before anything else, so five islands cost 2.5 Ora before any of them has Ora of its own. Raising an island needs 0.5 free for its upkeep.
- The HUD's top bar is the "health bar": the total Ora, split into the colours of the qualities it currently feeds, then upkeep (grey hatching), then free Ora (gold stripes).
- **The details**: tapping the bar (it has a small arrow) opens a panel underneath it. It lists each quality by name with its Ora and a small bar for its share, then upkeep (with the number of islands) and free Ora at Home. Underneath are a link to Equilibrium, saying where the player stands, and Move Ora. The panel stays open or closed the next time the game is opened.
- **The flag at Home** flies the same split as bands from the pole outward. It redraws whenever Ora moves. Using the flag opens the Ora panel.

### Islands

- Home is always there. It holds the well with free Ora, the flag, the wardrobe, the tapestry table and the jetty. **It takes no builds or milestones**: those go on islands. Worlds from before this rule keep any builds already on Home, awake, until the player releases them.
- Home always looks green, however much Ora has been given out.
- The player raises new islands from any beacon. Each needs a name and 1 to 3 qualities. It rises at the nearest free spot in rings around Home, and stepping stones lead to it from the island it was raised from.
- Each island has its own look, drawn from a seed: outline and hills, grass and sand colours, and a mix of tree kinds (pine, round, birch, cypress, autumn, blossom). Home always looks the same.
- An island's look also follows its Ora (Home's does not): grass and trees turn from dusty olive to green, flowers in its quality colours appear, and its beacon crystal glows brighter.
- **Islands from exercises** are described under Coach exercise packs.
- **Letting go of an island** (from its details) removes it. Its Ora returns to Home, its builds go to Driftwood with an optional note, and the journal remembers its name. Islands raised from it are then reached from the island before it.

### Getting around

- **Stepping stones** link each island to the one it was raised from. They are wide, nearly level and about 3.3 apart. A jump near a stone is steered toward it (it is not made longer). Falling in puts you back on the last stone or shore you stood on.
- **Jetties and the rowboat**: Home has a jetty with a rowboat moored at it. Once there is a second island, using the jetty's end opens a list and the map; pick an island and the boat rows you to that island's jetty, going around any islands in the way. Each island's jetty rows you back to Home.
- **The map** (Menu → Map, the Map button, or M) shows the archipelago from above with Home in the middle: shorelines, stepping stones, jetties, builds as dots, island names and Ora, and where you are. Drag to pan, pinch or scroll to zoom.
  - Under the map are the player's labels; choosing one highlights its builds.
  - Tapping an island rings it and lists its builds: each with its dot's colour, its form, its labels, and Asleep, Milestone or Gift where that applies.
  - **All builds**, below that, opens to list every island (not Home) with its Ora and what is on it. It stays open or closed the next time the map opens.
  - Tapping a build in either list selects its island and rings the build on the map with its name, moving the map if the island is out of view. With a label chosen, builds without it are faded in the lists as they are on the map.

### Qualities

- Fixed: **Craft, Connection, Curiosity, Vitality, Purpose**, plus one the player names during setup (for example Play, Faith, Adventure).
- Each island splits its Ora evenly across the qualities it feeds. A quality's value is the sum of those shares.
- The values are listed in the details under the Ora bar.

### Builds

- Twelve forms, each with a suggested meaning: Lighthouse (direction), Sapling (growth), Hearth (belonging), Workshop (craft), Tower (ambition), Bench (rest), Garden (care), Telescope (curiosity), Windmill (steady effort), Arch (threshold), Boat (adventure), Bell (voice).
- Every build carries the player's own name for it and an optional story. The player chooses where it stands by walking there with a preview.
- **Labels** can be added to any build, up to 4 each, and the same label can be used on any island (for example "Italy", "youth", "angry"). Each label has a colour, and a tagged build shows a small pennant with one flag per label. Menu → Labels lists every label with the builds that use it, and lets the player rename, recolour or remove it, or show it on the map. (In the code, labels are called tags.)
- **An island holds one build, plus one for each whole Ora.** So a new island can have something on it straight away. Builds stay awake in the order they were made. When Ora leaves, the newest ones go dormant: grey and still. Nothing is lost, and giving the Ora back wakes them.
- **Milestones** are posts for things that happened, wound with ribbons in the island's quality colours (gold and cream on an island that feeds none), with streamers at the top. They never go dormant and take no build space.
- **Release with gratitude** takes a build off its island and keeps it, with an optional note, in the Driftwood section of the journal.
- **Gift builds** come from the hermit crab. A gift can go on any of the player's islands, even a full one: it takes no room and never goes dormant. A small cluster of shells sits beside it, and its details say it is a gift.

### How Ora grows

Growth is full up to a total of **12 Ora**, half between 12 and 15, and a fifth above 15. The amounts below are the full amounts; the game shows what a reward is worth at the current total.

| Source | Full amount | Limit |
| --- | --- | --- |
| Reflection (answer a question at any beacon) | +0.2 | First 3 each day. Later reflections are still kept. |
| Milestone | +0.5 | First 2 each day. |
| Finishing a coach exercise | Set by the coach: 0.5, 1, 1.5 or 2 | Once per exercise. |
| Coming back | +0.1 per full day away | Up to 0.5. No penalty for staying away. |
| The hermit crab's Ora | +0.3 | When the crab brings Ora. |
| The hermit crab's question | +0.2 | When the player answers it. Outside the 3-a-day limit for reflections. |

### Coach exercise packs

- A coach writes an exercise from the facilitator area (see Facilitators below): a title, their name, an introduction, up to 10 steps, and the Ora reward.
- Step types: **Reflect** (answer the coach's prompt), **Build** (optionally suggesting a form), **Mark a milestone**, **Raise an island**, **Move Ora**, **Add an island**.
- The exercise becomes a code beginning `ARCH1.`. The code contains the whole exercise, so nothing is uploaded. Coaches send it however they like, and the player pastes it in (or opens a link with `#pack=` where the game is hosted at a normal web address).
- In the player's world it washes up as a message in a bottle on Home's shore. Steps show in the corner and complete when the player does the matching action. The answers are kept in the journal.
- Two built-in samples let anyone try the mode: "Where the light points" and "Procrastination Island". Journal → Exercises has a Try button for any sample not yet opened.
- A running exercise can be **set aside** (it waits in the journal) or **stopped** (it goes back to the bottle on the shore and any temporary island leaves).
- A **Build** or **Mark a milestone** step can suggest a label (up to 24 characters). In the player's build form it shows ticked, with a dashed outline if they don't have that label yet, and a line saying the exercise suggests it. It is only made in their world if they keep it ticked. Procrastination Island suggests "putting off" for its build.
- A **Check equilibrium** step opens Equilibrium and completes when every island has been rated and the player presses Done.

### Islands from exercises

- An **Add an island** step names the island and says whether it **leaves when the exercise ends** or **stays**. An island that stays needs 1 to 3 qualities; one that leaves can feed none.
- When the player reaches the step, a message offers to let it rise. It rises at the nearest free spot by Home, linked to Home by stepping stones, with its own jetty. The player can row straight there.
- **A temporary island** costs no Ora and no upkeep, and holds up to **3 builds** whatever its Ora. It is always green. Its menu says which exercise brought it. The map and its floating label say it is here for the exercise. It cannot take Ora or be renamed.
- When the exercise ends (finished or stopped), the island waits. Its menu says it is leaving, and it takes no more builds or milestones. Once the player is back on Home, on the island or its jetty, it sinks back into the sea in front of them. If they are already on Home, it sinks straight away. A world loaded from a save starts on Home, so any island still waiting goes then.
- Builds on it go to Driftwood marked as having left with the island, and the island is listed there too. Reflections written there stay in the journal.
- **A permanent island** is an ordinary island from then on: 0.5 upkeep, and the player chooses its Ora when it rises (it needs 0.5 free, like raising any island). It keeps the visitor look and says which exercise brought it.
- Coach islands have their own look: mint or sea-green grass, paler sand, lantern trees (tall violet and blue crystals) and mushroom trees, mixed with a few ordinary ones.

### The tapestry

- The **tapestry table** stands on Home near the well. Its cloth shows a small diamond in the thread colour of each stitch so far.
- Using it opens the tapestry: a long strip of woven linen with a bound hem, oldest on the left, opening at the newest. Each stitch is a motif in cross-stitch (outlines in the thread colour, filled areas in a paler tint) inside a ring of running stitch, with a title, a date and a line underneath. A running stitch joins each one to the next. The motifs are drawn in the browser from simple shapes, so they can be swapped for hand-made textures later. Some name the island or build involved. Scroll, drag, use the arrows or the arrow keys to move along it.
- A stitch appears with a short message the moment it happens. Older worlds get the stitches they have already earned, dated when they happened where the save knows.
- It shows only what has happened. Nothing is locked, counted against a total, or compared with anyone else.
- Stitches for now (the full list is still to come):

| Stitch | When |
| --- | --- |
| First reflection; ten, fifty, a hundred reflections | The 1st, 10th, 50th and 100th reflection. |
| Seven days of reflecting | Reflections on seven different days. |
| First island; three islands; five islands | Islands the player raised (not ones from exercises). |
| First build; ten builds | Builds placed, counting ones since released. |
| First milestone; five milestones | Milestones marked. |
| A full island | An island holds as many builds as its Ora allows (two or more). |
| All your Ora given out | No free Ora left at Home. |
| Ora grew to 12 | The total reaches 12. |
| Came back | A return bonus after time away. |
| Let something go | A build released with gratitude. |
| Let an island go | An island the player let go. |
| First label; a thread across islands | A first label, then one label used on three islands. |
| First exercise finished; three exercises finished | Exercises completed. |
| An island from someone else | An exercise brought an island. |
| First trip in the rowboat | The first boat ride. |
| A change of clothes | The first change at the wardrobe. |
| Weighed what matters | Every island has been given dots for how much it matters. |
| In equilibrium | At least two islands rated, and each one's share of the Ora within 8 points of its share of what matters. |
| Met the hermit crab | The first time the player finds the crab. |

### Equilibrium

- **The aim is equilibrium**: Ora going roughly where what matters to the player is.
- Each of the player's own islands (not Home, not temporary ones) can be given 1 to 5 dots for how much it matters. Tapping the current number again clears it. The dots are in each island's menu and in the Equilibrium panel.
- **Equilibrium** (the Equilibrium tile in the menu, Check your equilibrium in the Ora panel, or the link in the Ora details) lists the islands. For each one a line shows two marks on the same 0% to 100% scale: a ring for its share of what matters (its dots out of all the dots) and a filled dot for its share of the Ora given to islands. A line joins the two, so a long line is a big gap.
- Underneath, in words: its two shares, its Ora, and **Gets less than it matters**, **Gets more than it matters** or **About right** (within 8 points). Free Ora at Home is left out and the panel says how much.
- At the top, a small balance (level or tipped) and a line saying where the player stands:
  - no island rated yet: give each island a few dots;
  - some rated: rate every island to see whether you are in equilibrium, with any gaps so far;
  - all rated, no gaps: **In equilibrium**;
  - all rated, with gaps: **Not in equilibrium yet**, naming the islands that get less or more than they matter.
- The menu tile and the Ora details show the same in a few words ("Rate your islands", "In equilibrium", "2 islands off balance").
- It does not judge. The panel says a gap is worth noticing, not a mistake, and that some seasons need more of one thing.
- Colours: sea blue `#0089a8` for what matters, a darker Ora gold `#b87800` for the Ora, both checked for colour-blind separation and contrast on the panel. The ring and dot also differ in shape, and every figure is written out.

### The happenstance hermit crab

- **Planned happenstance** (Mitchell, Levin and Krumboltz) says chance events shape every career, and that curiosity, persistence, flexibility, optimism and taking a risk help people make something of them. The crab is that idea in the world: something unplanned turns up, and it only counts if the player goes and finds it.
- **When it comes**: once a day the game rolls for the crab, with an even chance. The roll is fixed for that world and day, so reloading the page doesn't roll again. It is checked 15 seconds after play starts and every 30 seconds after that, so a player who keeps the game open past midnight can meet it the next day. It never comes more than once a day, and not while one is already waiting. A world with no islands of its own doesn't use up the day.
- **Where**: one of the player's own islands (never Home, never an island from an exercise that will leave), on open grass away from builds, trees and the jetty. A message says which island. The map shows it as a shell with a gold dot, and the map's info line says where it is waiting. When the game opens with a crab still waiting, a message says where.
- **It waits** until the player walks up to it and uses it. It doesn't leave on its own. If its island is let go, it goes too.
- **What it looks like**: a coral crab with a spiral shell in cream and peach, eyes on stalks, one big claw, a gold glint above the shell (with its own small light) so it can be spotted from across the water. It scuttles slowly from side to side, facing the island's beacon. Once found, it scuttles off sideways and shrinks into the grass.
- **What it brings**, chosen when it arrives (roughly: a question 30%, a build 25%, Ora 25%, an extra 20%):
  - **A question** drawn from planned happenstance, naming the skill it is about (chance, curiosity, persistence, flexibility, optimism, taking a risk). There are ten, and the crab prefers ones the player hasn't answered. The answer goes in the journal like any reflection and earns +0.2 Ora outside the daily limit. "Not now" leaves the crab where it is.
  - **A free build** (see Gift builds above). The player can place it straight away on the crab's island or keep it for later: each island's menu then offers "Place the hermit crab's gift".
  - **A little Ora**: +0.3, slowed by the growth bands like any reward.
  - **An extra to wear**: a tricorne, sunglasses or a medallion. Each can only be found once; when all three are found, the crab stops bringing extras. "Wear it now" puts it on; otherwise it waits in the wardrobe.
- Each meeting is kept (when, which gift, which island), and the first one adds a stitch to the tapestry.
- **For testing**: the facilitator area has "Send the hermit crab to my world". It sends the crab the next time the player's world opens, whatever the day.

### Facilitators

- The title screen is for players: begin a world, open a code from a coach or teacher, load a saved world, how to play. Nothing there needs a sign-in.
- Below it, **Coach or teacher? Facilitator sign in** leads to the facilitator side. Once signed in, the facilitator area offers: write an exercise, copy the code for a sample, edit a copy of a sample, try a sample in their own world, send the hermit crab to their own world (for testing), and sign out.
- **Demo worlds** for coaches in higher education to load and show, both made-up first-year undergraduates with five islands, eight reflections and two milestones. `samples/archie-first-year.json` (Archie) names islands after particular things (a degree, a café job, a club, a flat, a home town). `samples/pelly-first-year.json` (Pelly) names them broadly (Chemistry, Career/Work, Community, Leadership, Hobbies) and has spread nearly all their Ora. `samples/README.md` describes both.
- **The sign-in is a placeholder** (username `coach`, password `testing1`) to show where separate journeys would split. The details are in the page's code, the check happens in the browser, and nothing is sent anywhere. It protects nothing.

### The character

- A simple person with a few choices: 6 skin tones, 5 hairstyles (Short, Bob, Bun, Curls, Close crop), 6 hair colours, 4 outfits (Cloak, Jacket, Overalls, Jumper), 8 outfit colours, and one extra (Scarf, Hat, Glasses, Backpack or nothing).
- Three more extras can only be found, from the hermit crab: a navy **tricorne** with gold trim, **sunglasses**, and a gold **medallion** with a red stone. Once found, they are in the wardrobe for good.
- Chosen during setup. The wardrobe on Home changes it at any time.

### The journal

- J, the Journal button, the menu or Home's beacon opens it. It has four tabs: **Reflections**, **Ora**, **Driftwood** and **Exercises**, each newest first.
- It looks like a page from a log book: ruled lines, a double margin rule in the margin colour of an exercise book, a darker edge on the left like a spine, and a gold ribbon hanging from the top. Each day's date (and weekday) is written in the margin beside the first entry that day. Everything sits on the ruling, so gaps come in whole lines.
- Questions are printed (italic, teal); what the player wrote is in a handwriting font (Patrick Hand). With **Plain text in the journal** on (Accessibility), it is in Nunito instead.
- **Reflections** show the island with its marker from the map (a diamond in its first quality's colour, a gold circle for Home), the question and the answer. A reflection written for an exercise says which.
- **Ora** is a ledger: Ora now, double underlined, then each gain with what it was for.
- **Driftwood** lists released builds and islands that have left together, by when they left, with the note the player wrote.
- **Exercises** shows each finished exercise with its questions and the player's answers.

### The menu

- Esc or the Menu button opens it. The main view is eight tiles, each with a line saying what it is and its key where it has one: **Ora** (Tab), **Equilibrium** (with where the player stands), **Map** (M), **Journal** (J), **Labels**, **Tapestry**, **Exercises**, **How to play**.
- Underneath: **Settings ›** and Back to the archipelago.
- At the foot: the Future, Referenced logo, linking to www.futurereferenced.com, and the line saying Archipelago is made by barnaby@futurereferenced.com.
- **Settings** has a way back to the menu and three groups: **Saving** (a note on whether the browser is saving, Save a copy, Load a saved world), **Accessibility** (a button to the Accessibility settings) and **Leaving** (Back to the title screen, Delete this world).

### Accessibility

The settings belong to the device, not the world: they are kept in this browser under their own key and never go into a saved world or a copy of one. Only settings the player has changed are stored, so anything left alone keeps following its default. They are reached from Menu → Settings → Accessibility and from **Accessibility** on the title screen, and take effect straight away.

| Setting | What it does |
| --- | --- |
| Text size: Standard, Larger, Largest | Every piece of text, and the buttons and panels that hold it, at 100%, 115% or 130%. Panels get wider to match, up to the screen's width. The map's names grow too. On a phone the top buttons wrap onto a second row rather than squeeze the name. |
| Plain text in the journal | What the player wrote, in Nunito instead of handwriting, sized to stay on the ruled lines. |
| Stronger contrast | Darker secondary text, firmer edges on buttons, chips and text boxes (at least 3:1), a dark focus outline, the hints over the 3D world on a dark backing, and a pattern for each quality on the Ora bar and its key (stripes one way or the other, dots, lines across or down, or a check). |
| Pinch to zoom (phones and tablets only) | Lets two fingers zoom the page. It is off to start with because it gets in the way of the touch controls. |
| Calm motion | Stills the water, clouds, flags, turning crystals, idle build animations, the rowboat's bob and the camera behind the title screen, and turns off animations in the panels. Walking, rowing and islands rising still move. Starts on if the device asks for less motion, and follows it until the player chooses. |
| Go to list | A **Go to** button (and G) opens every island, Home first, with everything on it: the beacon or well, each build with its form, and at Home the wardrobe, flag, tapestry table and any message in a bottle; the hermit crab where it waits. Choosing an island stands the player by its beacon; choosing a thing stands them beside it, facing it, and opens it. While placing a build, **Find a spot for me** (F) puts it in the first clear spot, nearest the beacon on the side the jetty faces, and stands the player beside it. The map gets buttons to move it. |
| Tab moves between buttons | While playing, Tab steps through the buttons on screen instead of opening Ora. Ora opens with O (which always works). Enter and Space press the focused button instead of using or jumping. |
| Keep messages on screen longer | Messages stay about ten seconds instead of four. **Recent messages** (under the same heading) lists the last twenty from this visit. |

Always on, because nobody else notices them:

- An open panel keeps Tab inside it, going round from the last control to the first, and everything behind it can't be reached. Closing it puts focus back where it was. Esc closes it, as before.
- A screen reader hears where the player is (which island, the jetty and whose it is, the stepping stones, at sea, rowing to where) and what they could use ("Tend Chemistry. Press E."), each once it has settled, so hopping across stones isn't read stone by stone. The 3D view is labelled with the same words.
- The map takes focus: the arrow keys move it and + and − zoom.
- The page has a main landmark, and the Ora bar's button is named by what it shows.

The **accessibility statement** (from the settings) says what works, what doesn't yet (the scenery is not described; pinch zoom is off on phones to start with; the standard look's focus outline and button edges are paler than WCAG's 3:1; no testing yet with screen readers on real devices) and how to report a problem.

### Saving and privacy

- The world saves automatically in the browser (`localStorage`). Nothing leaves the device.
- The fonts (Fredoka, Nunito and Patrick Hand, Latin and Latin Extended, all under the SIL Open Font License) are bundled from the `@fontsource` packages, so the game fetches nothing from a font service. GitHub Pages, which hosts it, logs visitors' IP addresses for security; the game itself sends nothing anywhere.
- Menu → Settings → Save a copy gives the whole world as text (Copy or Download). Load a saved world (in the same place) restores it on any device.
- If the browser blocks storage, the game says so and asks the player to save a copy.
- The facilitator sign-in is remembered in the same browser until they sign out.
- Older saves load with the new rules: island Ora is rounded down to half steps, and if upkeep pushes the total over, the fullest islands give back 0.5 at a time.
- A save keeps the hermit crab if one is waiting, the day it last rolled, the meetings, gift builds not yet placed and extras found. A crab whose island has gone is dropped on load.

### Controls

WASD or arrows to walk, Shift to run, Space to jump, mouse drag to look, scroll to zoom, E to use, Tab or O for Ora, M for the map, J for the journal, Esc for the menu. With the Go to list on: G for Go to, F to find a spot when placing a build. On touch screens: drag on the left to walk, drag on the right to look, plus Use and Jump buttons.

## Open questions for the next interview

1. **The qualities from career theory.** Which theory, and does each island still feed 1 to 3 of them? Should the custom one be renameable later?
2. **The numbers.** Do 0.5 upkeep and the 12 / 15 growth bands make spreading out hard enough without making it a chore?
3. **Home.** The tapestry table is the first special thing at Home. What else belongs there (collections of builds by label), and should Home feed a quality of its own (rest, self), so keeping Ora free has a visible benefit?
4. **Builds and Ora.** With the first build free, is one more per whole Ora right, or should different forms cost different amounts?
5. **The coach seeing the world.** Should a player be able to share a read-only view of their archipelago (or an exercise's answers) with their coach? That needs accounts or a share code.
6. **Time.** Should there be seasons or an annual review, where the player looks back at how their Ora moved?
7. **Traversal.** Is there anything to find while moving between islands (shells, driftwood, prompts), or should travel stay quiet?
8. **Labels.** Should labels feed anything (a quality, a journal view over time), or stay a way of seeing connections?
9. **Sound.** Music and ambient sea sounds are not in yet.
10. **The full stitch list.** Which stitches belong in the tapestry, and should coaches be able to add a stitch to an exercise?
11. **Real accounts.** What should facilitators (and players, if anyone) sign in for: keeping exercises, seeing who has opened them, a shared view of answers? That needs a server and a privacy policy.
12. **Exercise islands.** Should a temporary island be visitable again from the journal after it leaves, and can a coach give an island a build or a prompt of its own?
13. **Community.** The social side of the systems theory framework (family, peers, mentors, community) only shows up through the coach so far. Should people appear in the world: figures the player places, or visitors who arrive by boat?
14. **Equilibrium over time.** Should ratings be kept with a date, so the player can see how what matters, and the gap, has changed? Should the map be able to show it?
15. **Coach exercise ideas.** Steps such as "build this many builds" or "give this island at least 2 Ora", which the game could check.
16. **The hermit crab.** Is an even chance each day about right, or should it come less often so it stays a surprise? Should coaches be able to give it their own questions, or send it with a prompt? What other things could it bring (more extras, a build only it has, a hint about an island that has been quiet)?

## Code map

- `src/core/`: rules with no rendering. `rules.ts` (Ora, upkeep, islands, builds, growth), `split.ts` (the Ora split shown by the bar and the flag), `tags.ts` (labels), `appearance.ts` (character options), `look.ts` (seeded island looks), `route.ts` (rowboat routes), `packs.ts` (exercise codes, progress, samples and exercise islands), `tapestry.ts` (stitches and when they happen), `matters.ts` (how much each island matters beside its Ora, and equilibrium), `crab.ts` (when the hermit crab comes, where it waits and what it brings), `terrain.ts` and `layout.ts` (island shapes, slots, stepping stones, jetties), `spots.ts` (where a build may stand, and finding a clear spot), `prefs.ts` (the accessibility settings), `save.ts` (load, save, import with repair), `forms.ts`, `qualities.ts`, `prompts.ts`.
- `src/world/`: the Three.js scene. `islandView.ts` draws one island and reacts to its Ora, `worldView.ts` owns everything and answers ground and collision queries, `builds.ts` makes each form, `avatar.ts` makes the character, `oraFlag.ts` is the flag at Home, `tapestryTable.ts` is the tapestry table, `crab.ts` makes the hermit crab, `rowboat.ts` makes the rowboat and runs a ride, `player.ts` is the character controller, `followCamera.ts`, `water.ts`, `scene.ts`, `input.ts`.
- `src/ui/`: HUD, panels, the map, labels, wardrobe, the tapestry (`tapestry.ts`, which draws the linen and the cross-stitch motifs), Equilibrium (`matters.ts`), the hermit crab's card (`crab.ts`), the facilitator sign-in and area (`facilitator.ts`), the accessibility settings and statement (`access.ts`), the Go to list (`goto.ts`), the bundled fonts (`fonts.css`), title-screen flows and the exercise editor (`screens.ts`), in plain DOM.
- `src/icons/`: the favicon (an island with a beacon crystal) as SVG, a 32px PNG and the Apple touch icon, and the Future, Referenced logo for the menu. The single-file build inlines them.
- `samples/`: the demo worlds. `scripts/make-archie.ts` and `scripts/make-pelly.ts` rebuild them through the rules, with helpers in `scripts/sample-world.ts`.
- `tests/`: Vitest tests for the accessibility settings and finding a spot for a build, the rules, labels, saves, exercise codes, exercise islands, suggested labels, equilibrium, the hermit crab, the demo worlds and the tapestry, layout, stepping stones, jetties and boat routes.
