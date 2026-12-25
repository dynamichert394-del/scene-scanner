# Showcase video

[scene-scanner-beat.mp4](scene-scanner-beat.mp4) is a 75 second demo of the 3D site, filmed on a real city street and cut to a ticking clock. 1920 × 1080, 30 pictures a second, with sound.

The music is an original piece for orchestra and synthesizer, written as notes in [music.js](music.js). It holds no part of another song. Strings, brass, flute, harp, glockenspiel and drums are recorded single notes from [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE), which its makers gave to the public domain (CC0 1.0). The clock, deep hits, risers and soft pads are made from noise and simple tones. It runs at 90 beats a minute, so one beat is exactly 20 pictures and a half beat is 10. Every cut lies on a beat or a half beat.

| Beats | Picture | On each tick |
|---|---|---|
| 0 to 3 | Title | One more line |
| 4 to 15 | The real page: Street View all the way round (360°, turned step by step, with the address line hidden), 3D site, Photo mode | A new moment, then the change of view |
| 16 to 31 | Outlines, polygons, solid models, drawn fronts | On each half beat one more ring of buildings |
| 32 to 47 | Flight | A new camera, later on every second tick |
| 48 to 71 | 24 hours in 24 ticks | One hour forward |
| 72 to 87 | One street | Day and night change places, later on half beats |
| 88 to 95 | City lights after dark | A small push of the camera |
| 96 to 103 | Look back | A new scene on each half beat |
| 104 to 111 | End | The clock runs out |

Day and night change places at most three times a second, which stays within the usual limit for flashing pictures.

## What is real and what is drawn

- Real: the outlines of buildings and roads, mapped building heights, bus stops, the position of the sun, the time of day.
- Estimated: the height of buildings where the map has none.
- Drawn by code: windows, shops, signs, roofs, colours, lamps, neon, room lights and clouds. They do not match the real fronts.
- Nothing is made from Google's pictures. Google's terms forbid tracing them or building 3D models from them. Street View appears only in its own frame, with Google's credit.

On the site the building steps take place at once while the map loads. Only the video shows them one after another. The camera flights are led by the recorder too. Every picture of 3D site comes from the site's own drawing code.

## Make the video again

Needs Node 22 or later, Google Chrome and the internet. Nothing has to be installed, and no key is needed.

```
node showcase/record.mjs
```

It takes roughly 8 minutes. Single parts can be named: `page`, `rise`, `drop`, `hours`, `streetday`, `streetnight`, `evening`, `cut`. After a change to the captions, `node showcase/record.mjs cut` is enough. The orchestra sounds are fetched from GitHub during `cut`. The sound needs Chrome on Windows or macOS, where Chrome can write AAC. If Chrome is not found, put its path in the environment variable `CHROME`.

- `chrome.mjs`: serves the site to this computer and drives a hidden Chrome.
- `scenes.js`: camera, clock and building steps of the 3D scenes.
- `cut.html`: titles, captions, the shot list and the MP4 file, all inside Chrome.
- `music.js`: the music.
- `record.mjs`: runs the parts in order. Pictures go to `scene-scanner-showcase` in the temp folder, about 1 GB. Delete it when done.

## Keys

The recorder serves only a fixed list of the site's own files. `.env` files are not on it, so a private key cannot get into the video. The Google frames in the video need no key.

## Credits

Street View pictures © Google. Orchestra sounds: VSCO 2 Community Edition by Versilian Studios, recorded by Sam Gossner and Simon Dalzell (CC0 1.0). Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) (ODbL), tiles by OpenFreeMap. Drawn with three.js (MIT).
