# VR Baseplate

A flat baseplate with arm-swing locomotion, as the starting point for an
original VR horror versus game. Runs in the browser with WebXR; no build step.

## Run

```bash
npm start
```

The game is VR only. A headset needs the page over HTTPS (for example GitHub
Pages): open it in the headset's browser and press **Enter VR**.

## Controls

Push off surfaces with your hands to move. The right stick snap-turns.

## Code

- `src/world.js`: `LEVEL`, the list of boxes, and collision
- `src/locomotion.js`: the movement physics; feel is set by `TUNING`
- `src/main.js`: rendering, headset input, main loop
- `vendor/`: three.js 0.188.0 (MIT)

`npm test` runs the physics tests.
