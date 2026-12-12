# Moonsec

A controller-only, twin-stick mech game built with Phaser 4, Vite and TypeScript. Connect a dual-stick gamepad with a D-pad and press a button while the tab is active. HARROW powers up on the flight deck. Disconnecting the controller suspends play.

Choose **Black Tide** for the Neptune mission on Triton. Park at the airlock, switch to pilot mode and take the service duct. Follow the markers, clear the small guards, activate the terminal and board the waiting rig. The obsidian creatures split when hit hard enough.

Choose **Campaign** to start on Luna. The map branches to Mars and Neptune before Jupiter and Io. Each world ends in a boss fight.

## Controls

Prompts use Xbox button names and the browser's standard gamepad layout.

| Input | HARROW | Pilot |
| --- | --- | --- |
| Left stick | Move, push up for jets | Move, push up for jetpack |
| Right stick | Aim | Aim |
| RT | Cannon | Sidearm |
| LT | Spin up and fire | Focus |
| LB | Surge | Boost |
| RB | Missile | — |
| Y | Repair | Pulse |
| X | Exit on solid ground | Board a nearby rig |
| A | Confirm or interact | Confirm or interact |
| D-pad | Select or enter a sequence | Select or enter a sequence |
| View / Menu | Guide / pause | Guide / pause |
| B | Back | Back |

At a terminal, press **A** and enter the arrows on the D-pad. A mistake restarts the current row. Later terminals require two rows.

When HARROW breaks, the pilot ejects and parachutes down. Follow the marker to a dark rig and press **X** to board. Replacement rigs are unlimited while the pilot survives.

## Development

Use Node 24 and Python 3. Open the local Vite URL under `/moonsec/`.

```sh
nvm use
npm ci
npm run dev
```

- `npm test` runs the Vitest suite.
- `npm run check` checks TypeScript, naming, the source comment policy and unused code.
- `npm run build` runs those checks, bundles the game and prepares the social preview.
- `npm run preview` serves the built game.
- `npm run format` formats TypeScript and JavaScript sources.
- `npm run art:rig` rebuilds the part atlas. See `docs/AUDIO.md` for audio asset generation.

Browser tests use Playwright with a simulated controller. Set `PLAYWRIGHT_CORE` to the installed playwright-core module and `CHROME` to the browser executable.

```sh
node tools/shots/playtest.mjs --level 2
node tools/shots/shots.mjs --out .shots/gallery --levels 0,2
node tools/shots/perf.mjs --levels 0,1,2,3,4
```

## Code map

- `src/main.ts` waits for the controller before loading `src/game.ts`. Input lives in `src/systems/Controls.ts`.
- `src/entities/` contains HARROW, the pilot and enemies. `src/rig/` handles joints, gait, animation and damage.
- `src/level/` and `src/world/` define terrain and atmosphere. The WebGL filter in `src/render/` derives screen-space normals from the rendered scene for dynamic lighting.
- `src/systems/` contains mission logic, fleet recovery, sequences and audio. `src/ui/` contains the HUD, pilot prompts and guide.
- `src/tests/` contains logic and guardrail tests. Design notes in `docs/` also cover earlier versions.
