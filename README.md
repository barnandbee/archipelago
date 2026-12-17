# Archipelago

A cosy low-poly 3D game about building a world around a life. Raise an island for each part of your life, split a limited supply of **Ora** (time and energy) between them, place builds that stand for what matters, and walk and jump between islands as the archipelago grows. Coaches and teachers can write short guided exercises that players open inside their own world, and an exercise can bring an island of its own. A tapestry table at Home keeps a record of things that have happened, and now and then a hermit crab turns up with something unexpected.

See [docs/DESIGN.md](docs/DESIGN.md) for the design decisions, the rules and their numbers, and open questions.

## Run it

Needs Node 20 or newer.

```sh
npm install
npm run dev        # local dev server with hot reload
npm test           # rules, exercise codes and layout tests
npm run build      # static site in dist/
npm run build:single   # everything inlined into dist-single/index.html
```

Every push to `main` builds the game, runs the tests and publishes `dist/` to GitHub Pages at https://barnandbee.github.io/archipelago/ (see `.github/workflows/deploy-pages.yml`). Coaches' exercise links (`#pack=…`) open directly there.

The facilitator sign-in on the title screen (username `coach`, password `testing1`) is a placeholder that shows where the coach journey splits from the player's. The check runs in the browser and protects nothing.

`dist/` can also be hosted on any other static host. `dist-single/index.html` is one self-contained file, fonts included.

## Play

- **Walk** WASD or arrow keys, **run** Shift, **jump** Space, **look** drag with the mouse, **zoom** scroll.
- **Use** E: tend an island at its beacon, read a build, take the rowboat from a jetty, change your look at the wardrobe on Home, look at your tapestry at the table on Home, open a message in a bottle.
- **Ora** Tab or O, **map** M, **journal** J, **menu** Esc.
- **Accessibility** (Menu → Settings, or the title screen): larger text, plain journal text, stronger contrast, calm motion, a Go to list instead of steering, Tab between buttons, longer messages, and pinch to zoom on phones. Each is off until turned on, except calm motion, which follows the device.
- On a touch screen, drag on the left to walk, drag on the right to look, and use the on-screen buttons.

Worlds save in the browser. Use Menu → Settings → Save a copy to move one to another device.
