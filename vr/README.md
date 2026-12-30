# VR Baseplate

A flat baseplate with arm-swing locomotion, as the starting point for an
original VR horror versus game. Runs in the browser with WebXR; no build step.

## Run

```bash
npm start
```

Open http://localhost:8080 for the flat-screen preview. A headset needs the
page over HTTPS (for example GitHub Pages), opened in its browser, then
**Enter VR**.

## Controls

- **VR:** push off surfaces with your hands to move; right stick snap-turns.
- **Computer:** drag to look, WASD to move, Space to jump.

## Code

- `src/world.js`: `LEVEL`, the list of boxes, and collision
- `src/locomotion.js`: the movement physics; feel is set by `TUNING`
- `src/main.js`: rendering, headset input, main loop
- `src/desktop.js`: flat-screen preview controls
- `vendor/`: three.js 0.188.0 (MIT)

`npm test` runs the physics tests.
