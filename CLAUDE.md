# Don't Swim: the hub (client)

Three.js (vanilla) + Vite. The lobby where up to 20 players walk around, shop and form parties of up to 4. Server: `../Dont-swim-backend` (Colyseus + MongoDB, see its CLAUDE.md). The game behind the doors is in `src/game/` (see below); it plugs in through `src/match.js`.

- `npm run dev` / `npm run build`. With the server running locally the dev page joins it directly (port 2567); without it the hub runs offline on the same rules (`src/net/local.js`, development only). Dev URL options: `?offline=1`, `?guest=1` (own save per tab), `?name=Ann`, `?roomId=`. Dev console: `__hub`.
- **Hand-off:** `setMatchRunner(async (match, finish, { renderer }) => ...)` in `src/match.js` (documented there); `startMatch` / `returnToHub`. The hub frees its GPU memory while a match runs.
- **Prices, rewards, chances:** `src/shared/economy.js`, a COPY. Edit `../Dont-swim-backend/src/shared` only. Never any Gems, Robux or other premium currency.
- `src/config.js`: technical tunables (slug, physics, camera, graphics presets, network). `GAME_SLUG` must be the slug and hosting id registered on Boxity.

## Files (`src/`)
- `main.js` boot and loop; `player.js` + `collide.js` movement against boxes and cylinders (no physics engine); `camera.js`, `input.js`, `touch.js`; `pointer.js` mouse capture for hub and game (click takes it, the Esc that frees it never opens Boxity's menu; anything with buttons registers `keepPointerFree`).
- `hub/`: `world.js` assembles; `room.js`, `props.js`, `doors.js`, `pool.js`, `worm.js`, `boards.js`, `items.js` (3D models of everything ownable, also photographed for the menus by `photo.js`); `people.js` other players; `fx.js` one particle batch; `quality.js` presets + automatic scaling.
- **Lighting is baked:** `light.js` is the only light model, `bake.js` stores it in vertex colours. Static things go through `Bake.add` (one mesh per group), never as separate lit meshes. No shadows or extra lights.
- `avatar/actor.js`: one character (local, remote, medic). Dressed by Boxity's character kit when it is on, else `loader.js`.
- `net/net.js` connection, reconnection, rooms. `ui/`: `hud.js`, `windows.js` (lazy), `style.css`. `audio/`: `audio.js` is the only thing that plays sound, `synth.js` generates all of it.
- `bloxity.js`: every Boxity SDK call; must never throw. `boxityEnv.js`: the only place Boxity addresses come from.
- Inside Boxity the platform draws menu, settings, invite, chat, emotes and sign-in, and forbids the game's own (publishing rule), so the gear and Invite Friends are hidden there. Never bind P.
- Not used by the hub, left from the project template: `world.js`, `lighting.js`, `postfx.js`, `physics.js`, `modes.js`, `propkit.js`, `bake.js` (in `src/`), and the Rapier dependency.

## The game (`src/game/`)
- `runner.js` registers it with the doors, `play.js` is one visit (join, loop, leave), `index.js` the game loop, `link.js` the line to the game (over the hub connection, `net.openGame`: never open a second one, Boxity's relay refuses it) or, without a server, the same rules running in the page.
- **All rules are shared and live on the server side:** `src/shared/game/` is a COPY. `core.js` runs a game, `move.js` a body, `worm.js` the monster, `gen.js` + `twists.js` + `stages/` the halls, `campaign.js` + `daily.js` the progress. Never decide a catch, a payout or a purchase in the browser.
- `world/` halls, water, air (one shared light and fog model in `air.js`: every material goes through `inAir`), `worm/` how it looks and feels, `players/` everybody else, `ui/` HUD and windows, `sound/` all generated in a worker.
- Test page without the hub: `game.html` (`?stage=7 ?dark ?coins=5000 ?lag=80 ?beast ?worm=0 ?auto=safe`, backquote shows numbers).

## Mobile & responsive (required for every change)
The game must play on phones and tablets (portrait and landscape) as well as desktop. Treat a feature as unfinished until it works on touch and on a small screen.
- **Input**: every action needs a touch path, not just a key. Use Pointer Events (`pointerdown/move/up`, check `e.pointerType`), never mouse-only events. Layout (implemented in `src/touch.js`): left-thumb virtual joystick -> `inputState.move`, right-side drag -> `inputState.look`, on-screen buttons for jump/sprint/mode/etc., pinch -> `inputState.zoom`. Everything still feeds `inputState` in `src/input.js` so game code stays input-agnostic. Pointer lock does not exist on touch; never rely on it.
- **Detection**: decide touch UI with `matchMedia('(pointer: coarse)')` / `navigator.maxTouchPoints`, not the user agent. Show touch controls only on coarse pointers; a device can have both.
- **Layout/UI**: HUD and menus use relative units (`%`, `vw/vh`, `dvh`, `clamp()`) and flexbox/grid, no fixed pixel layouts. Tap targets >= 44px. Respect notches with `env(safe-area-inset-*)` (viewport already has `viewport-fit=cover`). Text readable at 360px width. No hover-only interactions. Add `touch-action: none` on the canvas and game controls so the browser does not scroll/zoom.
- **Resize/orientation**: anything sized to the screen (camera aspect, renderer, HUD) must react to `resize` (covers orientation changes). Use `visualViewport` where the on-screen keyboard or browser bars matter.
- **Performance**: mobile GPUs are weak. Respect the `graphics_quality` presets in `src/config.js` (cap DPR, shadow map size, draw distance); default to a lower preset on coarse-pointer devices. Avoid per-frame allocations; keep draw calls and texture sizes low.
- **Testing**: check every UI/input change at a phone viewport (e.g. 375x812 and landscape 812x375) with touch emulation, plus desktop, before calling it done.
