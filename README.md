# Atom Drop

An endless physics-merge roguelite for the browser. Drop atoms, fuse matching pairs, and draft perks as the Fusion Charge bar fills.

No build step and no dependencies: it is a static site of plain ES modules.

## Run locally

```bash
python3 -m http.server 4173
```

Then open http://localhost:4173. Add `#debug` to the URL to expose `window.atom` in the console.

## Controls

| Input | Action |
| --- | --- |
| Mouse | Move to aim, click to drop |
| Touch | Drag to aim, lift to drop |
| Arrows or A/D, Space | Aim, drop |
| 1, 2, 3 | Use an ability, or pick a card in a draft |
| P or Esc, M | Pause, mute |

## Code

| File | Role |
| --- | --- |
| `js/data.js` | Atom tiers, spawn weights and the perk pool. Start here to tune balance. |
| `js/physics.js` | Circle solver |
| `js/game.js` | Rules: merging, combos, charge, perks, danger line. No DOM access. |
| `js/render.js` | Canvas drawing and effects |
| `js/audio.js` | Synthesized sound |
| `js/main.js` | Loop, input, HUD, screens, high scores |
