# Traveler

A gentle, contemplative pilgrimage on foot through a wind-shaped valley, to the Shrine of the Four Winds.
Walk, gather, keep fed, watered and warm, rest where it is safe, and find the small things left along the way.

**Play:** https://rhymehold.github.io/traveler/ (desktop or phone; on a phone, use "Add to Home Screen" to install it).

- Desktop: WASD + mouse, E interact, 1/2 eat/drink, C make camp, R rest, F follow the path, M map & journal.
- Phone: joystick on the left, drag on the right to look, buttons for everything else. Landscape.

Built with [three.js](https://threejs.org) (MIT, bundled in `vendor/three`). Everything else (terrain, sky paintings, sounds) is generated in code.

## Development
Edit the parts in `src/`, then run `./build.sh`:
- `traveler.html`: single file, loads three.js from a CDN (double-click to play locally).
- `docs/`: the installable web app (served by GitHub Pages).

See `NOTES.md` for design decisions and status.
