# Scene Scanner in detail

How it works, its limits, and what is real or made up. The short version is in [README.md](README.md).

## How the Google maps work here

The page shows Google's own embedded Street View and satellite map, the form its "Share, Embed a map" button gives out. They need no key. Limits:

- Google does not document the address fields, so it can change them. `embedUrl` and `topUrl` in `site/street.js` are the only places that build an address.
- Visitors drag and walk inside Google's own Street View frame, with Google's controls. The frame does not report those moves, so the coordinates, compass, small map and 3D site stay at the last spot set on the page. The arrow buttons move that spot: W and S about 12 m along the mapped street, A and D 8 m to the side, and a mapped wall stops a step that leaves the street. "Go" and "Back to start" load the frame at that spot again. Following every move would need Google's JavaScript Street View, which needs a key.
- Google shows its nearest photo. The coordinates are the asked position, which can be a few metres from where that photo was taken.
- The map from above reports nothing either. A clear sheet over it (`#sheet`) takes clicks, drags and zoom, works out the position with web-map maths, and loads a new frame after each move. Names and pins on the picture cannot be clicked.
- In city centres Google's top view is often shot at an angle, so a tall roof sits away from its base. A click means the ground position.

The Maps JavaScript API in Google's Street View guide does report moves, but without a key with billing it shows a dark, watermarked picture. A Demo Key gives the same.

## The 3D site

3D site opens in third person: behind and above the visitor, at the spot and in the direction of Street View. On computers, "Lock mouse" or the Ctrl key alone keeps the mouse in the middle during a walk, and moving it turns the view the same way. Ctrl or Esc frees it. Hold the arrows or W A S D to move, with Shift faster, or drag the map. Coordinates, compass and small map follow all the time. While moving fast, the small map zooms out, because each Google picture takes a second or more to load. "Walk" goes down to the street in first person. It stays on when the view changes, so 3D Street View and 3D site can be compared from the same spot, direction and tilt, with and without WebGL. Moves made by dragging inside Google's picture are not reported, so only moves with the arrow buttons or in 3D site carry over. "Street photos" changes to Google's Street View with a wide lens (`!5f0`), tilted up to show whole fronts, and "3D buildings" changes back.

OpenStreetMap shapes and heights with **drawn** fronts, shop floors and roofs (`site/fronts.js`). They are made up to suit each height and do not match the real fronts. The page says so.
No photos are put on the buildings.

Buildings without a mapped height get an assumed one. Nothing is built from Google's images, because its terms forbid tracing them or making 3D models from them.

### Ground height

The ground of 3D site is drawn flat. Only real mountains rise: places where the land within about 1.5 km climbs well over 130 m above the lowest land within about 4 km (`mountains` in `site/terrain.js`). So Kuala Lumpur and Nob Hill in San Francisco are flat, and Victoria Peak and Twin Peaks stand. The first 30 m of a mountain are left out, so that its foot does not lift the streets. Small landmark hills, such as Arthur's Seat in Edinburgh, come out flat. "Ground height" in the data box uses the true height.

True heights come from the open Mapzen terrain tiles, about 19 m per point at the equator. They are looked up by coordinates, never made up. Surveyed countries (such as the US, UK, Norway, Austria and New Zealand) have real ground heights, used as they are. Elsewhere the tiles hold satellite heights (SRTM), which count many city roofs as ground. Those come in whole metres, which is how the page tells them apart (`hasRoofs`). There, heights under mapped buildings over 10 m are filled in from the open ground around them, and noise is smoothed out (`bareGround`). That result is an estimate. In dense centres it can be many metres off: Admiralty in Hong Kong came out at 24 m instead of about 5 m, and small steep hills come out lower (Bukit Nanas 76 m instead of about 94 m).

Walls start at the lowest ground under a building, and its roof keeps the mapped height above the highest ground under it, so slopes do not hide buildings. Bridges and tunnels lie on the ground. If the tiles take more than 8 seconds, the ground is drawn flat, the page says so, and it is drawn again when they arrive.

### Sun and shadows

The sun stands where it really is for the place, date and time. The time bar above the map has a 12-hour clock face, a time box and a slider. Drag the clock hands or the slider, or type a time, and the time stops there. "Pause" stops it too, "Play" lets it run on from there, and "Speed" makes it run 2 to 100 times as fast. "Go live" returns to the present. There is no date to choose: it starts as today at that place, and moves on when the time plays past midnight. The bar shows only with the buildings of 3D site, because the time changes nothing in the other views. Hours are the clock of that place. Its time zone comes from Open-Meteo, and until that answers it is estimated from the longitude. Shadows come from the mapped shapes and heights, within about 480 m of the visitor (170 m on foot). Clouds are not included.

Lights come on faintly at 18:00 local time, or at dusk where that is earlier, and are full once it is dark. The shop signs, the lamp posts every 36 m and the purple neon along roads are made up. Grass, woods and water glow in their own dark colours, open land stays visible, and faint lines show the shape of buildings nearby. 

Lit windows are made up too (`litShare` in `site/rooms.js`). Glass and band fronts count as offices, because the map does not say what a building is used for. Offices are lit from 8:00, white to yellow. From 12:00 to 13:00 about half of their floors are dark. Five of eight offices go mostly dark between 18:00 and 19:00, the others at 23:00. Homes are brightest in the evening, in white, blue, yellow or brown. By day all lights are white to yellow. Each room stays on or off for 30 to 60 minutes and has its own times (`site/rooms.js`), so no two buildings and no two floors switch together. Now and then a single room goes dark for 8 to 25 minutes. On office floors two to four dark rooms lie between lit ones, so at most a quarter of a floor is lit. On three of ten office floors all rooms follow one plan, but they come on one at a time, from one end to the other. A light blinks dimly once or twice and then grows bright, and a quarter of them come on at once. The shown time alone decides which rooms are lit. So the lights change along while the time is dragged or played, also when paused, and stand still when the time does. With "reduce motion" set on the device there is no blinking.

The clouds are made up (`site/sky.js`), they are not the weather. They cover about three quarters of the sky at the equator and a tenth far from it, change shape as time runs, and take the colour of day, dusk and night. Below them low clouds drift at 115 to 210 m, and 50 m higher in browsers without WebGL. They are groups of soft puffs with depth: they hide parts of high buildings and part around them. They stay as they are when the view turns or the visitor walks, keep clear of walls, and stand still while time is paused. Few clouds break the sunlight into patches. Many make it soft, and at night throw the light of the city back onto roofs, walls and ground below. Each building has its own pattern and its own shades. With paused time, nothing changes.

Bus stops come from the map, with their names. In 3D site each has a hut, a bench and a lit sign beside its road, and a blue bus sign above it when seen from above. The look of the hut and the exact spot beside the road are made up. Where there is no room between road and houses, only the sign stands. "3D data here" names the nearest stop.

### Phones and weak computers

3D site runs in the browser, with nothing to install. Browsers that support it also offer "Install" or "Add to Home screen" (`manifest.webmanifest`). It still needs the internet. Phones start with less detail, and a slow device goes down in steps by itself (`LEVELS` in `site/app.js`). Without WebGL the page draws the same buildings, windows, parks, trees, roads and mountains with the processor. There are no shadows then. While the view moves, the picture has 70 % of its sharpness and updates up to about 20 times a second, less often on slow computers. It is drawn in full as soon as the view rests.

Trees stand where the map has woods, parks and gardens. Their exact places and sizes are made up.


## Find by photo

A photo with GPS opens at its position. Without GPS, the page copies the photo so it can be pasted into an image search, and takes the coordinates or Google Maps link found there.

Privacy: photos stay in the browser unless the visitor pastes one into a search site. Choosing a place sends its coordinates to Google and OpenStreetMap (address search), building data comes from OpenFreeMap, ground height from Mapzen terrain tiles on Amazon S3 (an area of several km), the time zone from Open-Meteo (coordinates rounded to about 1 km).
By design it has no face search, plate reading or contact-detail collection.

## Files

- `site/core.js`: map helpers, and reading coordinates or Google Maps links. Test with `node core.test.mjs`.
- `site/street.js`: street engine (walls, roads, trees, bus stops, walking, the Google frame addresses). Test with `node street.test.mjs`.
- `site/rooms.js`: which window is lit at what moment, for both drawing ways. Tested in `street.test.mjs`.
- `site/terrain.js`: ground heights, sun position and local time. Test with `node terrain.test.mjs`.
- `site/vendor/`: three.js 0.180.0, exifr 7.1.3, and vector-tile 2.0.3 with pbf 4.0.1 in one file (`tiles.js`). Served from this site, so a blocked library server cannot stop the page.
- `site/flat.js`: draws 3D site with the processor, for browsers without WebGL.
- `site/fronts.js`: the drawn fronts, shop floors, roofs and lit windows of 3D site.
- `site/app.js`: position and direction, Google's frames, the map from above, live location, find by photo, 3D site.
- `showcase/`: the video and the scripts that make it.

Run locally with `npx serve site`. Location and copying need `localhost` or https.
