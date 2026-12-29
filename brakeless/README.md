# Brakeless
Browser chase game on the real Manhattan street grid. No build step: serve this folder and open index.html.

- `js/sim.js` rules: rider, traffic, police, scoring (tuning numbers live here)
- `js/render.js`, `js/world.js`, `js/models.js` drawing; `js/audio.js` synthesised sound; `js/main.js` screens, HUD, input
- `map.json` is baked by `tools/build_map.py` from NYC Open Data (centerlines inkn-q76z, buildings 5zhs-2jue, parks enfh-gkve, boundary gthc-hcne, neighborhoods 9nt8-h7nd, water pjs3-c3z5)
- `lib/` three.js 0.186.1 (MIT)
- First person lives in `render.js` (`fpRig`, `setFP`); the rules are the same in both views

## Scans
The sky, wall, road, sidewalk, grass and bark photographs and the crate, trash bag, trash can and manhole cover models are from Poly Haven (polyhaven.com), CC0. They were resized and simplified into `tex/`. `js/real.js` loads them and holds the shared light.

`js/cars.js` holds the car shapes, the maps drawn for them and the view through the glass.

Time of day lives in `hour()` in `js/render.js`. At night `LampMap` in `js/real.js` draws a plan of every street light, which all lit surfaces read.
