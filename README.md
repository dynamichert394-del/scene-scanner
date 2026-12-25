# Scene Scanner

**See any place in Google Street View, then as a 3D model with real sun, shadows and night lights.** It runs in the browser. Nothing to install, no key needed.

### [▶ Open the live site](https://scene-scanner-3d.vercel.app)

## Watch it in 75 seconds

Turn the sound on: the pictures change on the beat.

https://github.com/user-attachments/assets/21f9b919-5f7d-4212-8e7f-2afe26b3a586

[Download in full quality (32 MB)](https://github.com/dynamichert394-del/scene-scanner/raw/main/showcase/scene-scanner-beat.mp4)

## What it does

| One click to 3D | See it from any side | Walk the street |
|---|---|---|
| ![3D site with clock, small map and coordinates](showcase/pictures/site.jpg) | ![Tall buildings seen from the air](showcase/pictures/angle.jpg) | ![A street at eye level by day](showcase/pictures/walk.jpg) |
| The spot you look at becomes a 3D model. | Real building outlines, mapped heights. | Go down to eye level and look around. |
| ![The same street at night](showcase/pictures/night.jpg) | ![The city in the evening](showcase/pictures/city.jpg) | ![The view without any buttons](showcase/pictures/photo.jpg) |
| **Day and night**<br>Drag the clock: sun, shadows and sky follow. | **Living lights**<br>Rooms, lamps and neon come on after dark. | **Photo mode**<br>Hide all buttons and save a picture. |

## How to use it

| I want to… | Do this |
|---|---|
| Go to a place | Type an address, coordinates or a Google Maps link, then **Find** |
| Look around the real street | **3D Street View**, then drag the picture |
| See it in 3D | **3D site** |
| Move | `W` `A` `S` `D` or arrow keys, `Shift` for faster. On a phone: the arrow buttons |
| Walk at street level | **Walk** (first person). `Ctrl` locks the mouse for looking around |
| Compare the real street with 3D | Turn on **Walk**, then switch between **3D Street View** and **3D site**. You stay at eye level, at the same spot |
| Change the time | Drag the clock hands or the slider. **Play**, **Pause**, speed up to 100× |
| Take a picture | `P` opens Photo mode, `P` again saves, `Esc` leaves |
| Copy my position | **Copy** under "You are here" |
| Find where a photo was taken | **Find by photo**. It reads the photo's GPS, or helps you search the web |

## Real or made up?

| Real | Estimated | Made up |
|---|---|---|
| Building outlines, streets, bus stops | Heights where the map has none | Windows, shops, signs and roofs |
| Position of the sun, local time | Ground height in some countries | Room lights, lamps, neon |
| Street View and satellite pictures (Google) | | Clouds, exact places of trees |

## Good to know

- **Works on** computers and phones, also in browsers without 3D graphics (WebGL). It needs the internet.
- **Privacy:** your photos stay in your browser unless you paste one into a search site. The places you choose are sent to the map services.
- **Keys:** this repository holds no keys, and the site uses none.
- **Version:** v4.14.1.

## For developers

Run it with `npx serve site`. Test it with `node core.test.mjs`, `node street.test.mjs` and `node terrain.test.mjs`.

- [DETAILS.md](DETAILS.md): how it works, its limits, and what each file does
- [showcase/README.md](showcase/README.md): how the video and its music were made

## Licence

Copyright © 2026 SilentDash. All rights reserved. No copying, changing, publishing or reuse without written permission: see [LICENSE](LICENSE). You may download the video and watch it yourself. Parts by others, such as three.js, map data and Google's pictures, keep their own terms.
