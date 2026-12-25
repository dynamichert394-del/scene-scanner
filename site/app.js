import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import * as core from './core.js';
import * as street from './street.js';
import * as fronts from './fronts.js';
import * as terrain from './terrain.js';
import * as flat from './flat.js';
import { cloudTile, clouds, cloudSeed, cover, puffsAt, shadeMap, veilOf, veiled, wind, NET } from './sky.js';

const $ = id => document.getElementById(id);
const S = { view: 'map', busy: false, place: null, site: [], run: false, speed: 1 };
// 3D site shows mapped buildings with drawn fronts.
// Its other face (S.photos, class photos) is Google's Street View with a wide lens.
const snaps = () => S.view === 'street' || S.view === 'site3' && S.photos;
let hush; const say = t => { $('status').textContent = t; clearTimeout(hush); if (S.view !== 'map') hush = setTimeout(() => { if (!S.busy) $('status').textContent = ''; }, 8000); };

/* 3D stage */
// Sharpness, reach in metres from above, and size of the shadow picture. Phones start at the second level, and a slow device goes down by itself.
const LEVELS = [[2, 600, 2048], [1.5, 420, 1024], [1, 300, 1024], [.7, 220, 0]]; let level3 = matchMedia('(pointer: coarse)').matches ? 1 : 0, slow = 0;
// Some browsers have no 3D graphics, or switch them off after a graphics crash. Then the processor makes a plainer drawing (flat.js).
let renderer, plain = false; const lost = on => { $('no3d').hidden = !on; };
for (const o of [{ antialias: devicePixelRatio < 2 }, { antialias: false, powerPreference: 'low-power' }]) try { renderer = new THREE.WebGLRenderer(o); break; } catch (e) { console.warn('No 3D graphics', e); }
if (!renderer) {
  plain = true; level3 = 1; const c = document.createElement('canvas'), x = c.getContext('2d'); let wide = 300, high = 150, told = '', at = 0, moved = 0, rest = true, sunAt = 0, blinked = false; const drawn = new THREE.Vector3(); let team;
  renderer = { domElement: c, shadowMap: {}, setPixelRatio() {}, setSize(w, h) { wide = w; high = h; told = ''; }, setAnimationLoop(f) { const go = t => { f(t); requestAnimationFrame(go); }; requestAnimationFrame(go); },
    render() {
      // Every picture has full sharpness, also while something moves: a smaller one, stretched, looks smeared. From above, the last 25 cm of a move cannot be seen and count as rest. After a rest it is drawn once more.
      const now = performance.now(), crew = (team ??= flat.crew(puffs, () => { told = ''; }) || { dead: true }) && !team.dead; if (crew ? team.busy : now - at < 12) return; if (!W?.me) return; cam.updateMatrixWorld(); const key = [...cam.matrixWorld.elements.slice(0, 12).map(v => v.toFixed(2)), S.site.length, dirty.length, W.flats.length, W.trees.length, W.stops.length, S.time == null || S.run ? '' : shade.ms, wide, high, pin.visible, iconMat.visible].join(), moves = key !== told || cam.position.distanceTo(drawn) > (walking ? .01 : .25), blinks = S.time == null || S.run, changed = shade.ms !== sunAt || (blinks || blinked) && now - at > (flat.seen.blinks ? 80 : 300); if (moves) { told = key; moved = now; rest = false; } else if (rest && !changed || now - moved < 220) return; else rest = true; sunAt = shade.ms; blinked = blinks; drawn.copy(cam.position);
      const v = { cam, site: S.site, world: W, land, me: W.me, yaw, sun: shade.dir, day: shade.day, light: shade.light, glow: fronts.glow, above: iconMat.visible, icon: stopIcon, clouds: { tile: puffs, ...cloudy }, low, rooms: fronts.ROOMS, fog, tint, pave: LOOKS[0], pin: pin.visible }, done = () => { at = performance.now(); if (crew && !rest) renderer.render(); };
      if (crew) team.draw(x, wide, high, v, done); else { flat.paint(x, wide, high, v); done(); }
    } };
}
// Steps down when frames stay slow while nothing is loading.
function pace3(dt) {
  if (plain || dt > .5 || dirty.length || !document.hasFocus()) return; slow = dt > .045 ? slow + 1 : Math.max(0, slow - 2); if (slow < 60 || level3 > 2) return;
  slow = 0; level3++; sharp(); resize(); if (W) gather(W);
}
function sharp() { const [r, , s] = LEVELS[level3]; renderer.setPixelRatio(Math.min(devicePixelRatio, r)); lamp.castShadow = s > 0; if (s) lamp.shadow.mapSize.setScalar(s); lamp.shadow.map?.dispose(); lamp.shadow.map = null; shade.stale = true; }
renderer.domElement.addEventListener('webglcontextlost', () => lost(true)); renderer.domElement.addEventListener('webglcontextrestored', () => { lost(false); shade.stale = true; });
$('gl').append(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color('#17439b');
const cam = new THREE.PerspectiveCamera(60, 1, 1, 5000), orbit = new OrbitControls(cam, renderer.domElement); orbit.maxPolarAngle = 1.53; orbit.maxDistance = 1400; orbit.minDistance = 15;
// As on any map: drag moves the map, right-drag or Shift-drag turns it. With fingers: one moves, two turn and zoom.
Object.assign(orbit, { screenSpacePanning: false, mouseButtons: { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }, touches: { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE } });
orbit.enableDamping = !matchMedia('(prefers-reduced-motion: reduce)').matches;
const G = Object.fromEntries(['site3'].map(k => { const g = new THREE.Group(); scene.add(g); return [k, g]; }));
// The red arrow that shows where you stand in the 3D site and which way you face.
const pin = new THREE.Mesh(new THREE.ConeGeometry(5, 18, 4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#e5383b', depthTest: false, transparent: true })); pin.renderOrder = 8; scene.add(pin);
const wipe = g => { g.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); }); g.clear(); };
// Google's Street View shows 90° along the longer side of its picture. This is that lens in pixels, so the 3D site can show buildings at the same size.
const lens = () => { const w = $('stage').clientWidth, h = $('stage').clientHeight - 68; return Math.max(w, h) / 2; }, fovOf = h => 2 * Math.atan(h / 2 / lens()) * 180 / Math.PI;
const resize = () => { const w = $('gl').clientWidth, h = $('gl').clientHeight; if (!w || !h) return; renderer.setSize(w, h); cam.aspect = w / h; cam.fov = inWorld() ? fovOf(h) : 60; cam.near = inWorld() ? .15 : 1; cam.updateProjectionMatrix(); };
new ResizeObserver(resize).observe($('stage'));

let walking = false, then = 0; let fast = false; const keys = new Set(), inWorld = () => S.view === 'site3' && walking && !S.photos;
addEventListener('keydown', e => {
  fast = e.shiftKey;
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input,textarea,select,#map') || !/^(Key[WASDQE]|Arrow(Up|Down|Left|Right))$/.test(e.code)) return;
  if (snaps()) { e.preventDefault(); if (!e.repeat) hop(e.code); } else if (S.view === 'site3') { e.preventDefault(); keys.add(e.code); }
});
addEventListener('keyup', e => { keys.delete(e.code); fast = e.shiftKey; }); addEventListener('blur', () => {
  keys.clear(); // A click into Google's picture takes the focus there. The visitor then walks on their own, so their real position must not pull them back.
  setTimeout(() => { if (watch != null && $('gbox').contains(document.activeElement)) { unwatch(); say('Stopped following your location, because you moved in the picture.'); } }, 0);
});
renderer.setAnimationLoop(t => {
  work(); const raw = (t - then) / 1000, dt = Math.min(.1, raw); then = t; follow();
  if (S.view !== 'site3' || S.photos) return;
  if (walking) step(dt); else chase(dt); shine(); iconMat.visible = !walking && !posing(); pin.visible = !inWorld() && !posing(); pace3(raw);
  renderer.render(scene, cam);
});

// The view from behind and above. It backs off until no building stands between the camera and the visitor.
let rig = null, held = 0; orbit.addEventListener('start', () => { held = Infinity; }); orbit.addEventListener('end', () => { held = performance.now() + 500; });
// How far back and how high that is. Closer places come before steeper ones, because a steep view hides the fronts.
function seat() {
  const m = W?.me || { x: 0, z: 0 }, a = yaw * Math.PI / 180, gy = land(m.x, m.z), tall = S.site.filter(b => b.y + b.height > gy + 8);
  for (const up of [.72, 1.3, 2.4]) for (const d of [110, 150, 85, 200, 65, 48, 270]) {
    const y = d * up; if (![...Array(22).keys()].some(k => { const f = 1 - k / 24, X = m.x - Math.sin(a) * d * f, Z = m.z + Math.cos(a) * d * f; return tall.some(b => gy + y * f < b.y + b.height + 2 && street.inside(b, X, Z, 1.5)); })) return { d, y };
  }
  return { d: 200, y: 520 };
}
function frameView() {
  const m = W?.me || { x: 0, z: 0 }, a = yaw * Math.PI / 180, sx = Math.sin(a), sz = -Math.cos(a), { d, y } = seat(), gy = land(m.x, m.z);
  cam.position.set(m.x - sx * d, gy + y, m.z - sz * d); orbit.target.set(m.x + sx * 25, gy + 12, m.z + sz * 25); orbit.update(); pin.scale.setScalar(.6); rig = { x: m.x, y: gy, z: m.z, yaw, at: orbit.target.clone() }; held = 0;
}
// The camera glides after the visitor. Turning it by hand turns the visitor too, so Street View opens in the same direction.
const UP = new THREE.Vector3(0, 1, 0);
function chase(dt) {
  const m = W?.me; if (m && rig) {
    // Dragging the map moves the visitor by as much.
    const px = orbit.target.x - rig.at.x, pz = orbit.target.z - rig.at.z; if (Math.hypot(px, pz) > 1e-4) { m.x += px; m.z += pz; rig.x += px; rig.z += pz; if (held === Infinity) { unwatch(); typing = false; } }
    move(dt, Math.max(15, Math.min(150, cam.position.distanceTo(orbit.target) * .3)), true);
    if (performance.now() < held && !vel.turn) { yaw = rig.yaw = street.bearing(orbit.target.x - cam.position.x, orbit.target.z - cam.position.z); }
    const k = 1 - Math.exp(-7 * dt), turn = ((yaw - rig.yaw + 540) % 360 - 180) * k, dx = (m.x - rig.x) * k, dz = (m.z - rig.z) * k, dy = (land(m.x, m.z) - rig.y) * k;
    for (const v of [cam.position, orbit.target]) { v.x -= rig.x; v.z -= rig.z; v.applyAxisAngle(UP, -turn * Math.PI / 180); v.x += rig.x + dx; v.z += rig.z + dz; v.y += dy; }
    rig.x += dx; rig.y += dy; rig.z += dz; rig.yaw += turn; rig.at.copy(orbit.target); shell.position.set(m.x, rig.y, m.z);
  }
  orbit.update(); cam.position.y = Math.max(cam.position.y, land(cam.position.x, cam.position.z) + 3);
}
function setWalk(on) {
  walking = on; keys.clear(); look = null; orbit.enabled = !on; $('walk').setAttribute('aria-pressed', on); $('pad').hidden = S.view === 'map';
  // The map can be moved over buildings, but a walk starts outside, on the nearest street.
  if (inWorld() && W?.me && S.site.some(b => street.inside(b, W.me.x, W.me.z))) { const s = street.nearestOnLines(W.lines, W.me.x, W.me.z); if (s) W.me = { x: s.x, z: s.z }; }
  $('lock').hidden = !on || !matchMedia('(any-pointer: fine)').matches; if (!inWorld() && locked()) document.exitPointerLock();
  showGroups(); if (!on) { if ($('status').textContent.startsWith('Walk:')) say(''); frameView(); if (S.view === 'site3' && !S.photos) say('Drag to move over the map, right-drag to turn. W A S D or the arrows move you too, with Shift faster.'); return; }
  if (inWorld()) say('Walk: W A S D or the arrows to move, drag to look around' + ($('lock').hidden ? '' : ', or press Ctrl to look with the mouse alone') + '. The small map follows you.');
}
/* Mouse lock while walking: the mouse stays in the middle and turns the view, right for right. The button or the Ctrl key alone switches it, so Ctrl+C and the like still work. */
const locked = () => document.pointerLockElement === renderer.domElement;
async function lock() {
  if (locked()) return document.exitPointerLock(); if (!inWorld()) return;
  try { await renderer.domElement.requestPointerLock(); } catch { say('The browser did not lock the mouse. Wait a second and try again.'); }
}
$('lock').onclick = lock; let alone = false; for (const n of ['pointerdown', 'wheel', 'blur']) addEventListener(n, () => { alone = false; }, { capture: true, passive: true });
addEventListener('keydown', e => { alone = e.key === 'Control' && (e.repeat ? alone : !e.shiftKey && !e.altKey && !e.target.closest?.('input,textarea,select')); }, true); addEventListener('keyup', e => { if (e.key === 'Control' && alone) lock(); alone = false; }, true);
document.addEventListener('pointerlockchange', () => { const on = locked(); look = null; $('lock').setAttribute('aria-pressed', on); $('mid').hidden = !on; if (inWorld()) say(on ? 'Mouse locked: move it to look around. Ctrl or Esc frees it.' : 'Mouse free. Ctrl locks it again.'); });
$('reset').onclick = () => { if (S.photos) { tilt = 25; return again(); } setWalk(false); };
$('walk').onclick = () => { setWalk(!walking); };

const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
function grab(src, sw, sh, max) {
  const k = Math.min(1, max / Math.max(sw, sh)), w = Math.round(sw * k), h = Math.round(sh * k); cv.width = w; cv.height = h;
  cx.drawImage(src, 0, 0, w, h); return { rgba: cx.getImageData(0, 0, w, h).data, w, h };
}

async function run(job) {
  if (S.busy) return say('Still working on the last photo.');
  S.busy = true;
  try { await job(); } catch (e) { console.error(e); say('That did not work: ' + e.message); } finally { S.busy = false; }
}

/* Google's frames, without a key. They report nothing back, so this page tells them where to look. */
// At most two frames: the one shown, and the next one, which stays unseen until Google has had time to draw it. The newest request wins.
// Google does not say when its picture is drawn, so the wait after loading grows with the time the loading took.
function frameIn(box, url, title, at) {
  if (box.dataset.url === url) return; box.dataset.url = url;
  for (const o of [...box.children]) if (!o.dataset.ok) o.remove();
  const f = document.createElement('iframe'), t = performance.now(); Object.assign(f, { title, at, born: t, tabIndex: box.id === 'tops' ? -1 : 0, referrerPolicy: 'strict-origin-when-cross-origin', src: url });
  f.onload = () => setTimeout(() => {
    if (!f.isConnected) return; const old = [...box.children].filter(o => o !== f); f.dataset.ok = 1; box.classList.add('ready');
    for (const o of old) { o.classList.add('out'); setTimeout(() => o.remove(), 300); }
  }, Math.max(box.children.length > 1 ? 1000 : 2000, Math.min(5000, performance.now() - t)));
  box.prepend(f);
}

/* Google's map from above. It fills the stage on its own tab, and is the small map at the side on the others.
   This page holds the centre and zoom. A clear sheet over the picture takes clicks and drags, and leaves Google's credits free. */
const M = { lat: 20, lon: 10, z: 2, roads: false }; let drawn;
const offset = (la, lo) => { const a = core.toPx(la, lo, M.z), b = core.toPx(M.lat, M.lon, M.z); return [a[0] - b[0], a[1] - b[1]]; };
const where = (x, y, m = M) => { const c = core.toPx(m.lat, m.lon, m.z); return core.fromPx(c[0] + x, c[1] + y, m.z); };
function view(la, lo, z = M.z) {
  M.lat = Math.max(-80, Math.min(80, la)); M.lon = ((lo + 180) % 360 + 360) % 360 - 180; M.z = Math.max(2, Math.min(20, z)); layout();
  clearTimeout(drawn); drawn = setTimeout(() => { frameIn($('tops'), street.topUrl(M.lat, M.lon, M.z, M.roads), 'Google map from above', { ...M }); layout(); }, 250);
}
function layout() {
  // Until Google's next picture is there, the last one is moved and scaled to fit.
  for (const f of $('tops').children) { const [x, y] = offset(f.at.lat, f.at.lon), d = M.z - f.at.z, far = Math.abs(d) > 2 || Math.hypot(x, y) > 3000; f.style.visibility = far ? 'hidden' : ''; f.style.transform = far || !(x || y || d) ? '' : `translate(${x}px,${y}px) scale(${2 ** d})`; }
  const s = spot(); $('me').toggleAttribute('hidden', !s); if (s) { const [x, y] = offset(...s); $('me').style.transform = `translate(${x}px,${y}px) rotate(${yaw}deg)`; }
}
// Keeps the visitor on the small map. Google's picture needs seconds to load, so one that is loading is left to finish, and fast moves use a wider map.
let own = null, last = null, pace = 0;
function keepSeen(s, rest) {
  const t = performance.now(), v = last && !rest ? Math.hypot(...core.toLocal(...s, { lat: last.s[0], lon: last.s[1] })) / Math.max(.016, (t - last.t) / 1000) : 0; pace = rest ? 0 : pace * .9 + Math.min(v, 400) * .1; last = { s, t }; if (S.view === 'map') return;
  const z = own ?? M.z, want = rest || pace < 8 ? z : Math.min(z, pace < 30 ? 17 : pace < 80 ? 16 : 15), [x, y] = offset(...s), b = $('map'), off = Math.abs(x) > b.clientWidth * .3 || Math.abs(y) > b.clientHeight * .3;
  if (!rest && (!off || [...$('tops').children].some(f => !f.dataset.ok && t - f.born < 5000)) || rest && !off && want === M.z) return; own = want === z ? null : z; view(...s, want);
}
function zoomAt(d, x = 0, y = 0) { own = null; const z = Math.max(2, Math.min(20, M.z + d)), p = where(x, y); if (z === M.z) return; const c = core.toPx(...p, z); view(...core.fromPx(c[0] - x, c[1] - y, z), z); }
function pickAt(la, lo) { place(la, ((lo + 180) % 360 + 360) % 360 - 180, { Source: 'Picked on the map' }, { zoom: false }); if (S.view === 'map') say('Open 3D Street View or 3D site to see this place.'); }
{ const el = $('sheet'); let from = null, wheel = 0; const at = e => { const r = $('map').getBoundingClientRect(); return [e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2]; };
  el.onpointerdown = e => { if (from || e.button) return; el.setPointerCapture(e.pointerId); from = { id: e.pointerId, x: e.clientX, y: e.clientY, m: { ...M }, moved: false }; };
  el.onpointermove = e => { if (e.pointerId !== from?.id) return; const x = e.clientX - from.x, y = e.clientY - from.y; if (Math.hypot(x, y) > 5) from.moved = true; if (from.moved) view(...where(-x, -y, from.m)); };
  el.onpointerup = e => { if (e.pointerId !== from?.id) return; const tap = !from.moved; from = null; if (tap) pickAt(...where(...at(e))); }; el.onpointercancel = () => { from = null; };
  el.onwheel = e => { e.preventDefault(); wheel += e.deltaY * (e.deltaMode ? 30 : 1); if (Math.abs(wheel) < 80) return; zoomAt(wheel < 0 ? 1 : -1, ...at(e)); wheel = 0; };
  el.onkeydown = e => { const m = { ArrowLeft: [-80, 0], ArrowRight: [80, 0], ArrowUp: [0, -80], ArrowDown: [0, 80] }[e.key], z = { '+': 1, '=': 1, '-': -1 }[e.key]; if (m) view(...where(...m)); else if (z) zoomAt(z); else if (e.key === 'Enter') pickAt(M.lat, M.lon); else return; e.preventDefault(); }; }
$('zin').onclick = () => zoomAt(1); $('zout').onclick = () => zoomAt(-1);
$('kind').onclick = () => { M.roads = !M.roads; $('kind').textContent = M.roads ? 'Satellite' : 'Roads'; view(M.lat, M.lon); };
const facts = o => $('facts').replaceChildren(...Object.entries(o).filter(([, v]) => v != null && v !== '').flatMap(([k, v]) => { const a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = k; b.textContent = v; return [a, b]; }));
const link = (t, u) => { const a = document.createElement('a'); a.textContent = t; a.href = u; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a; };
const dms = (v, p, n) => { const a = Math.round(Math.abs(v) * 36000) / 10; return `${a / 3600 | 0}°${(a % 3600) / 60 | 0}′${(a % 60).toFixed(1)}″${v < 0 ? n : p}`; };
async function getJSON(url, init) { const r = await fetch(url, { signal: AbortSignal.timeout(30000), ...init }); if (!r.ok) throw new Error('the map service answered ' + r.status); return r.json(); }
// exact keeps the given point. Otherwise start() may move it to the nearest street once the streets have loaded.
async function place(la, lo, info = {}, { zoom = true, heading, exact = false, live = false } = {}) {
  if (!live) unwatch();
  const me = S.place = { lat: la, lon: lo, heading, exact }; resetWorld(); again(); typing = false; $('you').hidden = false;
  W.me = { x: 0, z: 0 }; tilt = S.view === 'site3' && S.photos ? 25 : 0; level = level == null ? null : 0; if (Number.isFinite(heading)) yaw = heading;
  if (zoom) view(la, lo, 18);
  const base = { 'Chosen place': `${la.toFixed(6)}, ${lo.toFixed(6)}`, Degrees: `${dms(la, 'N', 'S')} ${dms(lo, 'E', 'W')}`, ...info }; facts(base); tick();
  try { const j = await getJSON(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${la}&lon=${lo}`); if (S.place === me) facts({ ...base, Address: j.display_name }); } catch { if (S.place === me) facts({ ...base, Address: 'Lookup unavailable' }); }
}
const openStreet = () => { if (S.view === 'map') show('street'); };
// Takes coordinates, a Google Maps link or an address, from either box.
async function go(text) {
  const q = text.trim(), c = core.parseLatLon(q), url = /^https?:/i.test(q); if (!q) return;
  if (c) { place(c[0], c[1], { Source: url ? 'Google Maps link' : 'Typed coordinates' }, { exact: true, heading: c[2] }); return openStreet(); }
  if (url) return say('That link holds no position. Open it in Google Maps, then copy the full address from the address bar.');
  try { const [r] = await getJSON('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=' + encodeURIComponent(q)); if (!r) return say('No match for that address.'); say(''); place(+r.lat, +r.lon, { Source: 'Address search' }); openStreet(); } catch (x) { say('Search failed: ' + x.message); }
}
$('find').onsubmit = e => { e.preventDefault(); go($('q').value); };

/* Live position of this device */
let watch = null;
function unwatch() { if (watch == null) return; navigator.geolocation.clearWatch(watch); watch = null; $('here').setAttribute('aria-pressed', false); }
$('here').onclick = () => {
  if (watch != null) { unwatch(); return say('Stopped following your location.'); }
  if (!navigator.geolocation) return say('This browser has no location service.');
  let first = true; $('here').setAttribute('aria-pressed', true); say('Finding your location…');
  watch = navigator.geolocation.watchPosition(({ coords: c }) => {
    const heading = Number.isFinite(c.heading) ? c.heading : undefined;
    if (first) { first = false; say(''); place(c.latitude, c.longitude, { Source: `This device, within ${Math.round(c.accuracy)} m` }, { exact: true, live: true, heading }); return openStreet(); }
    const [x, z] = core.toLocal(c.latitude, c.longitude, S.place), me = W.me;
    // Smaller moves than this are the receiver wandering, not the visitor.
    if (Math.hypot(x - me.x, z - me.z) < Math.max(8, c.accuracy / 2)) return;
    W.me = { x, z }; if (heading != null) yaw = heading;
  }, e => { if (first || e.code === 1) { unwatch(); say('Location not available: ' + e.message); } }, { enableHighAccuracy: true, timeout: 15000 });
};

/* The world: buildings, roads, grass and water from map tiles. It loads by itself. */
// Buildings are drawn this far around the visitor: further from above than on the street.
const near = () => Math.min(walking ? 420 : 600, LEVELS[level3][1]), PAVE = [.66, .65, .63], ROAD = [.36, .37, .39];
// Colours of the ground by day, and how it shines at night: 0 open land, 1 grass, 2 wood, 3 sand, 4 water, 5 paths, 6 roads.
const LOOKS = [['#a8a6a1', '#12151c'], ['#78995c', '#0a5a2b'], ['#547847', '#064322'], ['#d9c9a1', '#2b2a22'], ['#618fad', '#0a2a4c'], ['#bfbab0', '#2c2838'], ['#5c5e63', '#3a1672']];
const WIDE = { motorway: 14, trunk: 12, primary: 11, secondary: 9, tertiary: 8, minor: 6, busway: 6, service: 4, track: 3, path: 2 };
let W = null, dirty = [];
const newWorld = () => ({ me: null, tiles: new Map(), all: [], lines: [], last: null, busy: false, H: terrain.net(), real: terrain.net(), base: null, flats: [], trees: [], posts: [], stops: [], hilly: false });
// Drawn ground under a point: flat, except on mountains. Zero is at the chosen place. W.real holds the true heights, and W.base is the true height of the chosen place above sea level.
const land = (x, z) => W ? terrain.ground(W.H, x, z) : 0;
const coloured = ({ pos, col, uv }) => {
  const g = new THREE.BufferGeometry(), c = new THREE.Color(), lin = new Float32Array(col.length);
  for (let i = 0; i < col.length; i += 3) { c.setRGB(col[i], col[i + 1], col[i + 2], THREE.SRGBColorSpace); lin[i] = c.r; lin[i + 1] = c.g; lin[i + 2] = c.b; }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('color', new THREE.BufferAttribute(lin, 3)); if (uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2)); g.computeVertexNormals(); return g;
};
// up tells which layer lies on top: all of them lie exactly on the ground.
const glowing = { value: 0 }; // purple shine of the roads at night
const layerMat = (c, up) => new THREE.MeshLambertMaterial({ color: new THREE.Color().setRGB(...c, THREE.SRGBColorSpace), depthWrite: !up, polygonOffset: true, polygonOffsetFactor: -up, polygonOffsetUnits: -4 * up });
const slopes = (g, pos) => { const n = new Float32Array(pos.length); for (let i = 0; i < pos.length; i += 3) { const x = pos[i], z = pos[i + 2], a = land(x - 20, z) - land(x + 20, z), b = land(x, z - 20) - land(x, z + 20), l = Math.hypot(a, 40, b); n[i] = a / l; n[i + 1] = 40 / l; n[i + 2] = b / l; } return g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); };

const puffs = cloudTile(), cloudy = { a: [0, 0], b: [0, 0], edge: 2 }, puffy = { puffs: { value: Object.assign(new THREE.DataTexture(puffs, 512, 512, THREE.RedFormat), { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, needsUpdate: true }) }, cloudA: { value: cloudy.a }, cloudB: { value: cloudy.b }, edge: { value: 2 } };
// Sky and ground follow the walker, so the world has no visible edge.
const sky = (() => {
  const g = new THREE.SphereGeometry(700, 32, 16), p = g.attributes.position, c = new Float32Array(p.count * 3), lo = new THREE.Color('#d5e4f0'), hi = new THREE.Color('#5d9bdc'), t = new THREE.Color();
  for (let i = 0; i < p.count; i++) { t.lerpColors(lo, hi, Math.min(1, Math.max(0, p.getY(i) / 700) * 1.6)).toArray(c, i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })); m.renderOrder = -20; m.frustumCulled = false;
  m.material.onBeforeCompile = s => { Object.assign(s.uniforms, puffy); s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vWay;\nvoid main() {\n vWay = position;'); s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform sampler2D puffs; uniform vec2 cloudA, cloudB; uniform float edge; varying vec3 vWay;\nvoid main() {').replace('#include <color_fragment>', `#include <color_fragment>
    vec3 way = normalize( vWay ); vec2 p = way.xz / ( max( way.y, 0.0 ) + .15 ); float cloud = smoothstep( -.05, .2, texture2D( puffs, p / 6.0 + cloudA ).r * .68 + texture2D( puffs, p / 2.3 + cloudB ).r * .32 - edge );
    diffuseColor.rgb = mix( diffuseColor.rgb, max( diffuse * ( 1.0 - .26 * cloud ), vec3( .035, .04, .062 ) ), cloud * .92 * smoothstep( .02, .18, way.y ) );`); };
  return m;
})();
// Low clouds: soft round pictures that face the place of the camera, farthest first. In a cloud of several, some lie before a building and some behind it.
const low = { puffs: [], net: new Uint8Array(NET * NET), veil: null, drift: 0, white: [1, 1, 1], under: [1, 1, 1] }, MOST = 276, lowMesh = (() => {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); for (const [k, n] of [['spot', 4], ['kind', 2]]) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(MOST * n), n).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = 0;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { puffs: puffy.puffs, white: { value: new THREE.Vector3() }, under: { value: new THREE.Vector3() } },
    vertexShader: `attribute vec4 spot; attribute vec2 kind; varying vec2 vAt, vKind; varying vec3 vSide, vAway; void main() { vAt = position.xy; vec4 p = viewMatrix * vec4( spot.xyz, 1.0 ); vKind = vec2( kind.x, kind.y * smoothstep( 25.0, 90.0, length( p.xyz ) ) ); vec3 d = spot.xyz - cameraPosition, across = normalize( vec3( - d.z, 0.0, d.x + 1e-5 ) ), up = cross( across, normalize( d ) ); vAway = normalize( d * vec3( 1.0, 1.45 / .95, 1.0 ) ); vSide = across * position.x + cross( across, vAway ) * position.y; float tall = length( vec2( .95 * length( d.xz ), 1.45 * d.y ) ) / length( d ); gl_Position = projectionMatrix * viewMatrix * vec4( spot.xyz + ( across * position.x * 1.45 + up * position.y * tall ) * spot.w, 1.0 ); }`,
    fragmentShader: `uniform sampler2D puffs; uniform vec3 white, under; varying vec2 vAt, vKind; varying vec3 vSide, vAway; void main() { vec3 at = vSide - vAway * sqrt( max( 0.0, 1.0 - dot( vAt, vAt ) ) ); float n = texture2D( puffs, at.xz * .24 + at.y * vec2( .13, .21 ) + vKind.x * vec2( 7.3, 3.7 ) ).r, k = smoothstep( .1, .75, ( 1.0 - length( vAt ) ) * 1.25 + ( n - .5 ) * 1.5 * ( 1.0 - dot( vAt, vAt ) ) ) * vKind.y * .7 * smoothstep( 1.0, .8, length( vAt ) ); if ( k < .004 ) discard; gl_FragColor = vec4( mix( under, white, clamp( .55 + at.y * .45 + ( n - .5 ) * .8, 0.0, 1.0 ) ), k );\n#include <colorspace_fragment>\n }` }));
  m.frustumCulled = false; m.renderOrder = 6; return m;
})(); fronts.veil.shadeNet.value = Object.assign(new THREE.DataTexture(low.net, NET, NET, THREE.RedFormat), { magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, needsUpdate: true });
function drifting(p, me, ms, gone) {
  low.drift += wind(ms, shade.was ?? ms, gone, S.time == null ? 1 : S.run ? S.speed : 0); const share = Math.min(1, cover(p.lat, ms, cloudSeed(p.lat, p.lon))), ground = land(0, 0), lift = plain ? 90 : 40;
  // The way of the clouds depends on all known high buildings, not on those drawn just now, and on the height of the place, not of the visitor. Else they would jump while someone walks.
  if (low.world !== W || low.count !== W.all.length) { low.world = W; low.count = W.all.length; low.high = W.all.filter(b => b.height > 45); } low.puffs = puffsAt(low.drift, share, me, ground, low.high, lift);
  const at = shadeMap(low.net, low.puffs, me), v = low.veil = veilOf(share, shade.dir, shade.day, shade.light, ground + lift, at), u = fronts.veil; u.shadeNet.value.needsUpdate = true; u.veilA.value = [...at, v.top, v.sun]; u.veilB.value = [...v.slant, v.back, 0]; u.veilC.value = [v.lo, v.hi];
  const c = [tint.r, tint.g, tint.b], floor = [.05, .056, .08]; low.white = c.map((q, i) => Math.max(q * .96, floor[i])); low.under = c.map((q, i) => Math.max(q * .62, floor[i] * .8) + [.07, .045, .022][i] * v.back);
  if (plain) return; const { x, y, z } = cam.position, g = lowMesh.geometry, s = g.attributes.spot, k = g.attributes.kind, far = q => (q.x - x) ** 2 + (q.y - y) ** 2 + (q.z - z) ** 2;
  low.puffs.sort((a, b) => far(b) - far(a)).slice(-MOST).forEach((q, i) => { s.setXYZW(i, q.x, q.y, q.z, q.r); k.setXY(i, q.seed, q.a); }); g.instanceCount = Math.min(MOST, low.puffs.length); s.needsUpdate = k.needsUpdate = true; lowMesh.material.uniforms.white.value.fromArray(low.white); lowMesh.material.uniforms.under.value.fromArray(low.under);
}
const base = new THREE.Mesh(new THREE.CircleGeometry(690, 48), layerMat(PAVE, 0)); base.material.depthWrite = false; base.material.onBeforeCompile = s => veiled(s, fronts.veil); base.rotation.x = -Math.PI / 2; base.renderOrder = -11; base.frustumCulled = false;
const shell = new THREE.Group(); shell.add(sky, base); scene.add(lowMesh); shell.visible = false; scene.add(shell); const fog = new THREE.Fog('#d5e4f0', 140, 480);
const ground = new THREE.Group(); scene.add(ground);

function resetWorld() {
  dirty = []; S.site = []; W = newWorld();
  wipe(G.site3); wipe(ground);
}
const lat = z => S.place.lat - z / 110540, lon = x => S.place.lon + x / (111320 * Math.cos(S.place.lat * Math.PI / 180));

let kit; const tileKit = () => kit ??= Promise.all([import('./vendor/tiles.js'), getJSON('https://tiles.openfreemap.org/planet')]).catch(e => { kit = null; throw e; });
async function loadTile(w, p, x, y) {
  // One height tile covers two by two map tiles.
  // Slow heights do not hold up the map: it is drawn flat, and drawn again when they arrive.
  const late = Promise.all([heights(x >> 1, y >> 1), w.wide ??= mountainsAt(p).catch(e => { w.wide = null; throw e; })]), soon = q => Promise.race([q, new Promise((_, no) => setTimeout(no, 8000, new Error('slow')))]), dem = soon(late).catch(e => { console.warn('Ground heights', e); return null; }), [ox, oy] = core.toPx(p.lat, p.lon, 13);
  w.zero ??= soon(heights(ox >> 8, oy >> 8)).then(h => terrain.sampleGrid(h, 256, ox % 256, oy % 256)).catch(() => getJSON(`https://api.open-meteo.com/v1/elevation?latitude=${p.lat.toFixed(3)}&longitude=${p.lon.toFixed(3)}`).then(j => j.elevation[0])).catch(() => 0);
  const [{ VectorTile, Pbf }, meta] = await tileKit(), r = await fetch(meta.tiles[0].replace('{z}', 14).replace('{x}', x).replace('{y}', y), { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error('the map service answered ' + r.status);
  const layers = new VectorTile(new Pbf(new Uint8Array(await r.arrayBuffer()))).layers, [raw, hills] = await dem || [], zero = await w.zero; if (w !== W) return; w.base = zero;
  const each = (name, f) => { const l = layers[name]; for (let i = 0; i < (l?.length || 0); i++) { const q = l.feature(i), g = q.toGeoJSON(x, y, 14).geometry; f(q.properties, /^Multi/.test(g.type) ? g.coordinates : [g.coordinates]); } };
  const local = pts => pts.map(([o, a]) => core.toLocal(a, o, p)), elements = [], flatOnly = [], streets = [], halts = [], leafy = [], area = { grass: [], wood: [], sand: [], water: [] }, road = [], path = [];
  each('building', (q, polys) => { for (const poly of polys) (q.hide_3d ? flatOnly : elements).push({ tags: q.render_height > 0 ? { height: q.render_height } : {}, geometry: poly[0].map(([o, a]) => ({ lat: a, lon: o })) }); });
  const fill = (out, polys) => { for (const poly of polys) { const rings = poly.map(r => local(r).slice(0, -1).map(([X, Z]) => new THREE.Vector2(X, Z))).filter(r => r.length > 2); if (!rings.length) continue; const flatRing = rings.flat(); for (const t of THREE.ShapeUtils.triangulateShape(rings[0], rings.slice(1))) for (const k of t) out.push(flatRing[k].x, 0, flatRing[k].y); } };
  each('landcover', (q, polys) => { const k = { grass: 'grass', farmland: 'grass', wood: 'wood', sand: 'sand' }[q.class]; if (k) fill(area[k], polys); if (k === 'wood' || ['park', 'garden'].includes(q.subclass)) fill(leafy, polys); });
  each('landuse', (q, polys) => { if (['pitch', 'playground', 'cemetery', 'grass'].includes(q.class)) fill(area.grass, polys); });
  each('water', (q, polys) => { if (q.brunnel !== 'tunnel') fill(area.water, polys); });
  each('transportation', (q, lines) => { const wide = WIDE[q.class]; if (!wide || q.brunnel === 'tunnel') return; for (const l of lines) { if (typeof l[0]?.[0] !== 'number') { fill(path, [l]); continue; } const pts = local(l); street.ribbon(pts, wide, wide > 3 ? road : path); if (wide > 5) w.lines.push(Object.assign(pts, { wide, over: q.brunnel === 'bridge' })); if (wide > 5) streets.push(pts); } });
  each('poi', (q, points) => { if (q.subclass === 'bus_stop') for (const [X, Z] of local(points)) halts.push([X, Z, q.name]); });
  const mine = core.buildings({ elements }, p.lat, p.lon), [x0, z0] = core.toLocal(...core.fromPx(x * 256, y * 256, 14), p), [x1, z1] = core.toLocal(...core.fromPx((x + 1) * 256, (y + 1) * 256, 14), p), C = terrain.CELL;
  // Heights at the corners of the net, a little past the tile, because roads and parks reach past it.
  let field = null, real = null; if (raw) {
    const n = 128, part = new Float32Array(n * n), cx = (x & 1) * n, cy = (y & 1) * n; for (let j = 0; j < n; j++) part.set(raw.subarray((cy + j) * 256 + cx, (cy + j) * 256 + cx + n), j * n);
    const h = !terrain.hasRoofs(raw) ? part : terrain.bareGround(part, n, mine.concat(core.buildings({ elements: flatOnly }, p.lat, p.lon)).filter(b => b.height > 10).map(b => Object.assign(b.ring.map(([X, Z]) => [(X - x0) / (x1 - x0) * n, (Z - z0) / (z1 - z0) * n]), { tall: b.height > 30 })));
    const at = (X, Z) => terrain.sampleGrid(h, n, (X - x0) / (x1 - x0) * n, (Z - z0) / (z1 - z0) * n), foot = zero => hills(0, 0, zero); real = (X, Z) => at(X, Z) - zero;
    field = (X, Z) => { const y = hills(X, Z, at(X, Z)) - foot(zero); if (Math.abs(y) > .5) w.hilly = true; return y; };
  } else {
    if (!w.flat) { w.flat = true; say('Ground heights are not here yet, so mountains are missing for now.'); }
    late.then(() => { clearTimeout(w.redo); w.redo = setTimeout(() => {
      if (w !== W) return; const me = w.me; resetWorld(); W.me = me; W.again = true;
    }, 1000); }, () => {});
  }
  const i0 = Math.floor(x0 / C) - 4, i1 = Math.ceil(x1 / C) + 4, j0 = Math.floor(z0 / C) - 4, j1 = Math.ceil(z1 / C) + 4; terrain.join(w.H, i0, i1, j0, j1, field || (() => 0)); terrain.join(w.real, i0, i1, j0, j1, real || (() => 0));
  const lay = (pos, index, c, up) => { const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); if (index) g.setIndex(index); const m = new THREE.Mesh(slopes(g, pos), layerMat(c, up)); m.material.emissive.set(LOOKS[up][1]); m.material.onBeforeCompile = s => { s.uniforms.shine = glowing; s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform float shine;\nvoid main() {').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= shine;'); veiled(s, fronts.veil); }; m.receiveShadow = true; m.castShadow = !up; m.renderOrder = up - 10; ground.add(m); }, net = [], index = [], wide = i1 - i0 + 1;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    net.push(i * C, land(i * C, j * C), j * C); const mx = (i + .5) * C, mz = (j + .5) * C, o = (j - j0) * wide + i - i0; if (mx >= x0 && mx < x1 && mz >= z0 && mz < z1) index.push(o, o + wide, o + 1, o + 1, o + wide, o + wide + 1);
  }
  if (!plain) lay(net, index, PAVE, 0); base.position.y = 0; shade.stale = true;
  for (const b of mine) { b.box = street.boxOf(b.ring); b.x = (b.box[0] + b.box[2]) / 2; b.z = (b.box[1] + b.box[3]) / 2; b.r = Math.hypot(b.box[2] - b.x, b.box[3] - b.z); 
    // Walls start at the lowest ground under the building, and the roof keeps its mapped height above the highest, so no slope hides it.
    const [lo, hi] = terrain.footing(w.H, b.ring, b.box, (X, Z) => street.inside(b, X, Z)); b.y = lo; b.tall = b.height; b.height += hi - lo; w.all.push(b);
  }
  // One layer per frame, so that the picture does not stop while a tile is built.
  for (const [flat, c, up] of [[area.grass, [.47, .6, .36], 1], [area.wood, [.33, .47, .28], 2], [area.sand, [.85, .79, .63], 3], [area.water, [.38, .56, .68], 4], [path, [.75, .73, .69], 5], [road, ROAD, 6]]) {
    if (!flat.length) continue; if (plain) { w.flats.push({ pos: flat, up, look: LOOKS[up] }); continue; } await new Promise(r => setTimeout(r, 20)); if (w !== W) return; lay(terrain.drape(w.H, flat), null, c, up);
  }
  await new Promise(r => setTimeout(r, 20)); if (w !== W) return; plant(w, leafy, [...road, ...path], area.water, mine); lamps(w, streets);
  busStops(w, halts.filter(([X, Z]) => X >= x0 && X < x1 && Z >= z0 && Z < z1), mine);
}
// The wide view of the land around a place, 300 m per point at the equator. It tells mountains from the ups and downs of a city.
async function mountainsAt(p) {
  const cell = 40075017 / 2 ** 17 * Math.cos(p.lat * Math.PI / 180), n = Math.min(256, Math.ceil(32000 / cell)), [cx, cy] = core.toPx(p.lat, p.lon, 9), x0 = Math.floor(cx - n / 2), y0 = Math.floor(cy - n / 2), raw = new Float32Array(n * n), jobs = [];
  for (let y = y0 >> 8; y <= y0 + n - 1 >> 8; y++) for (let x = x0 >> 8; x <= x0 + n - 1 >> 8; x++) if (y >= 0 && y < 512) jobs.push(heights((x + 512) % 512, y, 9).then(h => { for (let j = Math.max(y0, y * 256); j < Math.min(y0 + n, y * 256 + 256); j++) for (let i = Math.max(x0, x * 256); i < Math.min(x0 + n, x * 256 + 256); i++) raw[(j - y0) * n + i - x0] = h[(j - y * 256) * 256 + i - x * 256]; }));
  await Promise.all(jobs); const { low, part } = terrain.mountains(raw, n, cell), at = (g, X, Z) => terrain.sampleGrid(g, n, cx - x0 + X / cell, cy - y0 + Z / cell);
  return (X, Z, h) => terrain.rise(h, at(low, X, Z), at(part, X, Z));
}
/* Trees stand where the map has woods, parks and gardens. Their exact places and sizes are made up. */
const crown = new THREE.IcosahedronGeometry(.4, 1).scale(1, 1.1, 1).translate(0, .62, 0), trunk = new THREE.CylinderGeometry(.03, .05, .4, 5).translate(0, .2, 0), barkMat = new THREE.MeshLambertMaterial({ color: '#6b5137' }), leafMat = new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true, emissive: '#0b6b32' });
function plant(w, leafy, roads, water, houses) {
  // Not on roads or paths, not in water and not in buildings.
  const wet = (x, z) => { for (let i = 0; i < water.length; i += 9) { const s = (a, b) => (water[i + b] - water[i + a]) * (z - water[i + a + 2]) - (water[i + b + 2] - water[i + a + 2]) * (x - water[i + a]), p = s(0, 3), q = s(3, 6), r = s(6, 0); if (p >= 0 && q >= 0 && r >= 0 || p <= 0 && q <= 0 && r <= 0) return true; } return false; };
  const taken = new Set(), key = (x, z) => Math.floor(x / 4) + '/' + Math.floor(z / 4); for (let i = 0; i < roads.length; i += 9) { const p = roads.slice(i, i + 9), n = Math.ceil(Math.max(Math.hypot(p[3] - p[0], p[5] - p[2]), Math.hypot(p[6] - p[0], p[8] - p[2])) / 3) || 1; for (let a = 0; a <= n; a++) for (let b = 0; a + b <= n; b++) taken.add(key(p[0] + (p[3] - p[0]) * a / n + (p[6] - p[0]) * b / n, p[2] + (p[5] - p[2]) * a / n + (p[8] - p[2]) * b / n)); }
  const list = street.trees(leafy, 13, 2500, (x, z) => !taken.has(key(x, z)) && !wet(x, z) && !houses.some(b => Math.hypot(b.x - x, b.z - z) < b.r + 4 && street.inside(b, x, z, 3))).map(([x, z, tall]) => [x, land(x, z), z, tall]); if (!list.length) return;
  if (plain) return w.trees.push(...list); const M = new THREE.Matrix4(), c = new THREE.Color();
  for (const [g, m] of [[crown, leafMat], [trunk, barkMat]]) { const o = new THREE.InstancedMesh(g.clone(), m, list.length); list.forEach(([x, y, z, tall], i) => { o.setMatrixAt(i, M.makeScale(tall, tall, tall).setPosition(x, y, z)); if (m === leafMat) o.setColorAt(i, c.setHSL(.27 + (i * .618 % 1) * .07, .34, .3 + (i * .37 % 1) * .1)); }); o.castShadow = o.receiveShadow = true; ground.add(o); }
}
/* Bus stops from the map, with their real names. The hut, the bench and the exact spot beside the road are made up. */
const stopIcon = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), box = (f, ...r) => { x.fillStyle = f; x.beginPath(); x.roundRect(...r); x.fill(); }; box('#fff', 0, 0, 64, 64, 14); box('#1f6fe0', 4, 4, 56, 56, 11); box('#fff', 15, 13, 34, 34, 6); box('#1f6fe0', 19, 18, 26, 14, 2); box('#1f6fe0', 20, 37, 6, 5, 2); box('#1f6fe0', 38, 37, 6, 5, 2); box('#fff', 18, 44, 7, 8, 2); box('#fff', 39, 44, 7, 8, 2); return c; })();
const hutMat = new THREE.MeshLambertMaterial({ vertexColors: true }), shineMat = new THREE.MeshBasicMaterial({ vertexColors: true }), iconMat = new THREE.PointsMaterial({ map: Object.assign(new THREE.CanvasTexture(stopIcon), { colorSpace: THREE.SRGBColorSpace, generateMipmaps: false, minFilter: THREE.LinearFilter }), size: 18, alphaTest: .4, transparent: true, fog: false });
function busStops(w, points, houses) {
  const mine = points.map(([x, z, name]) => { const s = street.busStop(x, z, w.lines, (X, Z) => !houses.some(b => Math.hypot(b.x - X, b.z - Z) < b.r + 3 && street.inside(b, X, Z, 1.2))); return { ...s, y: land(s.x, s.z), name }; }); w.stops.push(...mine); if (plain || !mine.length) return;
  const M = new THREE.Matrix4(); for (const hut of [false, true]) { const some = mine.filter(s => s.hut === hut); if (some.length) for (const lit of [false, true]) { const o = new THREE.InstancedMesh(coloured(street.stopShape(hut, lit)), lit ? shineMat : hutMat, some.length); some.forEach((s, i) => o.setMatrixAt(i, M.makeRotationY(Math.atan2(s.u, s.v)).setPosition(s.x, s.y, s.z))); o.castShadow = o.receiveShadow = !lit; ground.add(o); } }
  const icons = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(mine.flatMap(s => [s.x, s.y + 13, s.z])), 3)), iconMat); icons.renderOrder = 4; ground.add(icons);
}
/* Street lights and neon, made up: maps do not say where lamps stand. They show from dusk. */
const spark = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(.25, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const add = o => ({ vertexColors: true, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, opacity: 0, visible: false, ...o }), over = { polygonOffset: true, polygonOffsetFactor: -10, polygonOffsetUnits: -40, side: THREE.DoubleSide };
const night = { bulb: new THREE.PointsMaterial(add({ map: spark, size: 7 })), pool: new THREE.MeshBasicMaterial(add({ map: spark, ...over })), strip: new THREE.MeshBasicMaterial(add(over)), edge: Object.assign(new THREE.LineBasicMaterial({ color: '#8a7350', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0, visible: false }), { userData: { shared: true } }) }, poleMat = new THREE.MeshLambertMaterial({ color: '#4a4f57' }), PURPLE = new THREE.Color('#a03cff'), WARM = new THREE.Color('#ffb765');
function lamps(w, streets) {
  if (plain) { for (const l of streets) for (const [x, z] of street.posts(l, l.wide)) w.posts.push([x, land(x, z), z]); return; }
  const at = [], bulb = [], bc = [], pool = [], pc = [], uv = [], strip = [], sc = [], R = 11, put = (o, n, c) => { while (n--) o.push(c.r, c.g, c.b); };
  for (const l of streets) {
    for (const [x, z] of street.posts(l, l.wide)) {
      const y = land(x, z); at.push([x, y, z]); bulb.push(x, y + 7.6, z); put(bc, 1, WARM); const tri = terrain.drape(w.H, [x - R, 0, z - R, x + R, 0, z - R, x + R, 0, z + R, x - R, 0, z - R, x + R, 0, z + R, x - R, 0, z + R]);
      for (let i = 0; i < tri.length; i += 3) { pool.push(tri[i], tri[i + 1], tri[i + 2]); uv.push((tri[i] - x + R) / R / 2, (tri[i + 2] - z + R) / R / 2); } put(pc, tri.length / 3, WARM);
    }
    for (const s of [-1, 1]) { const flat = []; street.ribbon(street.beside(l, s * l.wide / 2), l.wide >= 8 ? 1.1 : .7, flat); const tri = terrain.drape(w.H, flat); for (const v of tri) strip.push(v); put(sc, tri.length / 3, PURPLE); }
  }
  if (!at.length) return; const geo = (p, c) => new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)).setAttribute('color', new THREE.BufferAttribute(new Float32Array(c), 3)), show = (o, order) => { o.renderOrder = order; ground.add(o); };
  show(new THREE.Points(geo(bulb, bc), night.bulb), 7); /* after the low clouds, which would cover the lamps in front of them */ show(new THREE.Mesh(geo(pool, pc).setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2)), night.pool), 1); if (strip.length) show(new THREE.Mesh(geo(strip, sc), night.strip), 2);
  const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(.07, .11, 7.6, 5).translate(0, 3.8, 0), poleMat, at.length), M = new THREE.Matrix4(); at.forEach((p, i) => poles.setMatrixAt(i, M.makeTranslation(...p))); show(poles, 0);
}
// Height tiles sometimes hang, so a slow or failed one is asked for again after 4 seconds, and the first answer counts.
const tilesOf = new Map();
function heights(x, y, zoom = 13) {
  const k = zoom + '/' + x + '/' + y, ask = async () => { const r = await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${k}.png`, { signal: AbortSignal.timeout(40000) }); if (!r.ok) throw new Error('no height tile: ' + r.status);
    const d = grab(await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), 256, 256, 256).rgba, h = new Float32Array(65536); for (let i = 0; i < 65536; i++) h[i] = d[i * 4] * 256 + d[i * 4 + 1] + d[i * 4 + 2] / 256 - 32768; return h; };
  if (!tilesOf.has(k)) tilesOf.set(k, Promise.any([ask(), new Promise(r => setTimeout(r, 4000)).then(() => tilesOf.get(k)?.done || ask())]).then(h => { if (tilesOf.has(k)) tilesOf.get(k).done = h; return h; }).catch(e => { tilesOf.delete(k); throw e; })); return tilesOf.get(k);
}

/* Sun and shadows. S.time is null for live time, or the moment shown. S.run: that moment moves on, S.speed times as fast as real time. */
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
const lamp = new THREE.DirectionalLight('#fff', 0), glow = new THREE.HemisphereLight('#dbe9ff', '#8d8a80', 1); scene.add(lamp, lamp.target, glow); S.time = null;
const shade = { stale: true, at: 0, ms: 0, place: null, dir: new THREE.Vector3(0, 1, 0), center: new THREE.Vector3(), R: 0, day: 1, light: 0 }, tint = new THREE.Color(), haze = new THREE.Color('#d5e4f0'); sharp();
const zoneOf = p => p.zone || 'Etc/GMT' + (n => n > 0 ? '-' + n : n < 0 ? '+' + -n : '')(Math.round(p.lon / 15));
let chosen = null; async function findZone(p) { p.zone = zoneOf(p); try { const j = await getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${p.lat.toFixed(2)}&longitude=${p.lon.toFixed(2)}&timezone=auto`); new Intl.DateTimeFormat('en', { timeZone: j.timezone });
    // A time chosen before the zone was known keeps its hour.
    const c = chosen === p && S.time != null && seen(p); p.zone = j.timezone; if (c) S.time = terrain.moment(c.day, c.min, p.zone); } catch (e) { console.warn('Time zone', e); } shade.ms = 0; }
function shine() {
  const p = S.place, me = W?.me, now = performance.now(); if (!p || !me) return; const gone = Math.min(1000, now - (shade.ran ?? now)); if (S.run) S.time += gone * S.speed; shade.ran = now; const ms = S.time ?? Date.now();
  Object.assign(cloudy, clouds(p.lat, p.lon, ms)); puffy.cloudA.value = cloudy.a; puffy.cloudB.value = cloudy.b; puffy.edge.value = cloudy.edge;
  if (shade.place !== p || Math.abs(ms - shade.ms) > (S.run ? 5000 * Math.min(6, S.speed) : S.time == null ? 5000 : 0)) {
    shade.place = p; shade.ms = ms; const { az, el } = terrain.sun(ms, ...spot()), a = az * Math.PI / 180, h = el * Math.PI / 180, up = (lo, hi) => { const v = Math.max(0, Math.min(1, (el - lo) / (hi - lo))); return v * v * (3 - 2 * v); }, day = up(-8, 8);
    shade.dir.set(Math.sin(a) * Math.cos(h), Math.sin(h), -Math.cos(a) * Math.cos(h)); shade.stale = true; lamp.visible = el > 0; lamp.color.set('#ffa562').lerp(new THREE.Color('#fff4e2'), up(0, 25)); lamp.intensity = 2.9 * up(-1, 9); glow.intensity = .45 + 1.15 * day;
    tint.set('#18223f').lerp(new THREE.Color('#ffffff'), day).lerp(new THREE.Color('#ffb488'), .45 * Math.max(0, 1 - Math.abs(el - 1) / 9)); sky.material.color.copy(tint); fog.color.copy(haze).multiply(tint); scene.background.copy(fog.color);
    const { day: date, min } = terrain.clock(ms, zoneOf(p));
    // Lights come on faintly at 18:00, or at dusk where that is earlier, and are full once it is dark. Fewer rooms are lit late at night.
    shade.day = day; shade.light = Math.max(1 - up(-5, 3), min >= 1080 ? .35 : 0);
    fronts.lights(shade.light, min, day); shade.min = +date.slice(8) * 1440 + min + ms % 6e4 / 6e4; for (const m of Object.values(night)) { m.opacity = shade.light * (m === night.pool || m === night.edge ? .55 : .95); m.visible = shade.light > 0; } glowing.value = shade.light * .6; leafMat.emissiveIntensity = shade.light * .45;
    const z = v => String(v).padStart(2, '0'); $('hour').value = min; if (document.activeElement !== $('time')) $('time').value = `${z(min / 60 | 0)}:${z(min % 60)}`; $('hour').style.setProperty('--at', min / 14.39 + '%'); $('mh').setAttribute('transform', `rotate(${min % 60 * 6} 50 50)`); $('hh').setAttribute('transform', `rotate(${min / 2} 50 50)`);
    $('clock').textContent = `${S.time == null ? 'Live' : S.run ? `Playing ${S.speed}×,` : 'Paused'} ${(min / 60 | 0) % 12 || 12}:${z(min % 60)} ${min < 720 ? 'AM' : 'PM'}, ` + (el > 0 ? `sun ${Math.round(el)}° high in the ${['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(az / 45) % 8]}` : 'sun is down'); $('hour').setAttribute('aria-valuetext', $('clock').textContent); $('live').disabled = S.time == null; $('run').textContent = S.time == null || S.run ? '❚❚ Pause' : '▶\uFE0E Play';
  }
  drifting(p, me, ms, gone); shade.was = ms; fronts.tick(shade.min + (ms - shade.ms) / 6e4, S.time == null ? 1 / 60 : S.run ? S.speed / 60 : 0);
  if (!lamp.visible || !lamp.castShadow) return;
  // Shadows are drawn around the visitor. The area moves in whole steps of the shadow picture, so that edges do not crawl.
  const R = walking ? 170 : 480, cell = 2 * R / lamp.shadow.mapSize.x, jump = cell * 64, side = new THREE.Vector3(0, 1, 0).cross(shade.dir).normalize(), top = shade.dir.clone().cross(side), at = new THREE.Vector3(me.x + (walking ? 0 : Math.sin(yaw * Math.PI / 180) * 120), land(me.x, me.z), me.z - (walking ? 0 : Math.cos(yaw * Math.PI / 180) * 120));
  const c = [side, top, shade.dir].reduce((v, d) => v.addScaledVector(d, Math.round(at.dot(d) / jump) * jump), new THREE.Vector3());
  if (R !== shade.R || c.distanceTo(shade.center) > .01) { shade.R = R; shade.center.copy(c); shade.stale = true; } if (!shade.stale || now - shade.at < (dirty.length ? 400 : 200)) return;
  shade.stale = false; shade.at = now; lamp.target.position.copy(c); lamp.position.copy(c).addScaledVector(shade.dir, 1500); lamp.target.updateMatrixWorld(); Object.assign(lamp.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 3000 }); lamp.shadow.camera.updateProjectionMatrix(); lamp.shadow.bias = -.0002; lamp.shadow.normalBias = cell * 1.5; renderer.shadowMap.needsUpdate = true;
}
const setTime = ms => { S.time = ms; shade.ms = 0; }, seen = (p = S.place) => terrain.clock(S.time ?? Date.now(), zoneOf(p)), choose = (day, min) => { chosen = S.place; setTime(terrain.moment(day, min, zoneOf(S.place))); };
$('live').onclick = () => { S.run = false; $('speed').value = S.speed = 1; setTime(null); };
$('run').onclick = () => { S.run = S.time != null && !S.run; setTime(S.time ?? Date.now()); };
// From live time a speed starts at once. A paused time waits for Play.
$('speed').onchange = () => { S.speed = +$('speed').value; if (S.time == null && S.speed > 1) S.run = true; if (S.run) setTime(S.time ?? Date.now()); };
$('hour').oninput = () => S.place && choose(seen().day, +$('hour').value);
$('time').oninput = () => { const [h, m] = $('time').value.split(':'); if (m && S.place) choose(seen().day, h * 60 + +m); };
// The clock face: the minute hand follows the pointer, and a full turn is an hour.
$('marks').innerHTML = [...Array(12).keys()].map(i => { const a = (i + 1) * Math.PI / 6; return `<text x="${50 + 38 * Math.sin(a)}" y="${54.5 - 38 * Math.cos(a)}">${i + 1}</text>`; }).join('');
$('face').onpointerdown = e => { $('face').setPointerCapture(e.pointerId); turnHand(e); }; $('face').onpointermove = e => { if (e.buttons) turnHand(e); };
function turnHand(e) { if (!S.place) return; const r = $('face').getBoundingClientRect(), { day, min } = seen(), to = street.bearing(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2) / 6; choose(day, (min + Math.round((to - min % 60 + 90) % 60 - 30) + 1440) % 1440); }

// Buildings near the walker are added and far ones let go. Edited ones are kept.
function gather(w) {
  const { x, z } = w.me || { x: 0, z: 0 }; let fresh = false; w.last = { x, z };
  for (const b of w.all) {
    const d = Math.hypot(b.x - x, b.z - z) - b.r;
    if (!b.on && d < near()) {
      b.on = fresh = true; S.site.push(b); dirty.push(b);
    } else if (b.on && d > near() * 1.6) { b.on = false; undraw(b); S.site.splice(S.site.indexOf(b), 1); }
  }
  // Closest first, so the walker never sees them arrive.
  if (fresh) dirty.sort((a, b) => Math.hypot(a.x - x, a.z - z) - a.r - Math.hypot(b.x - x, b.z - z) + b.r);
}
function undraw(b) { for (const m of b.meshes || []) { m.geometry.dispose(); if (!m.material.userData.shared) { m.material.map?.dispose(); m.material.dispose(); } m.removeFromParent(); } b.meshes = []; shade.stale = true; }
function drawBuilding(b) {
  undraw(b); if (!b.on) return;
    const f = street.dress(b), ring = b.ring.slice(0, -1).map(([x, z]) => new THREE.Vector2(x, -z)), { kind, tint } = fronts.look(b, Math.round(lat(b.z) * 1e4) + Math.round(lon(b.x) * 1e4) * 1.7);
  const add = (g, m) => { const o = new THREE.Mesh(g, m); o.position.y = b.y; o.castShadow = o.receiveShadow = true; G.site3.add(o); b.meshes.push(o); }, roof = { pos: [], col: [], uv: [] };
  const top = (x, y, z, c) => { roof.pos.push(x, y, z); roof.col.push(c, c, c); roof.uv.push(x / 36, z / 36); };
  for (const t of THREE.ShapeUtils.triangulateShape(ring, [])) for (const k of THREE.ShapeUtils.isClockWise(t.map(i => ring[i])) ? [t[0], t[2], t[1]] : t) top(ring[k].x, b.height, -ring[k].y, .95);
  // A plant room on tall roofs, turned like the first wall.
  const w = Math.min(b.box[2] - b.box[0], b.box[3] - b.box[1]) * .16; if (b.height > 25 && w > 2 && street.inside(b, b.x, b.z)) {
    const a = Math.atan2(ring[1].y - ring[0].y, ring[1].x - ring[0].x), p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [b.x + (u * Math.cos(a) - v * Math.sin(a)) * w, b.z - (u * Math.sin(a) + v * Math.cos(a)) * w]), h = b.height, H = h + 4;
    for (let i = 0; i < 4; i++) { const q = p[i], r = p[(i + 1) % 4], c = .6 + i % 2 * .15; for (const [s, y] of [[q, h], [r, h], [r, H], [q, h], [r, H], [q, H]]) top(s[0], y, s[1], c); } for (const i of [0, 1, 2, 0, 2, 3]) top(p[i][0], H, p[i][1], 1);
  }
  // Shops stand at street level: each wall's shop floor moves up to the ground in front of it, and goes on below it on a slope.
  for (let i = 0; i < f.shops.pos.length; i += 18) {
    const s = f.shops.pos, q = f.plain.pos, low = s[i + 7], g = Math.min(b.height - low - .5, Math.max(land(s[i], s[i + 2]), land(s[i + 3], s[i + 5])) - b.y); if (g < .1) continue;
    for (const k of [0, 1, 3]) { f.shops.uv[i / 18 * 12 + k * 2 + 1] = -g / low; q[i + k * 3 + 1] += g; } for (const k of [2, 4, 5]) s[i + k * 3 + 1] += g;
  }
  for (let i = 0; i < f.plain.col.length; i++) f.plain.col[i] *= tint[i % 3];
  // Whole pictures further along, so that each building has its own rooms lit.
  const own = Math.abs(Math.round(b.x * 7 + b.z * 3)) % 50; for (const o of [f.plain, f.shops]) for (let i = 0; i < o.uv.length; i += 2) o.uv[i] += own;
  if (f.plain.pos.length) add(coloured(f.plain), fronts.material(kind)); if (f.shops.pos.length) add(coloured(f.shops), fronts.material('shops')); add(coloured(roof), fronts.material('roof'));
  // The building's own number, from its place on the map, and its group. Glass and long bands of windows are taken for offices.
  const n = Math.abs(Math.sin(Math.round(lat(b.z) * 1e5) * 12.9898 + Math.round(lon(b.x) * 1e5) * 78.233) * 43758.5453); b.seed = n % 1; b.group = (kind === 'glass' || kind === 'bands' ? 0 : 8) + Math.floor(n * 97 % 8);
  for (const { geometry: g } of b.meshes) g.setAttribute('house', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2).map((_, i) => i % 2 ? b.group : b.seed), 2));
  // Faint lines along the roof and the corners show the shape of the building at night.
  const rim = [], h = b.height + .05, pts = b.ring.slice(0, -1); pts.forEach(([x, z], i) => { const [a, c] = pts[(i + 1) % pts.length], [e, g] = pts[(i + pts.length - 1) % pts.length], u = Math.hypot(a - x, c - z) || 1, v = Math.hypot(x - e, z - g) || 1; rim.push(x, h, z, a, h, c); if (((a - x) * (x - e) + (c - z) * (z - g)) / u / v < .9) rim.push(x, 0, z, x, h, z); });
  const lines = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(rim), 3)), night.edge); lines.position.y = b.y; G.site3.add(lines); b.meshes.push(lines);
}
// A few milliseconds of building work per frame keeps walking smooth.
function work() { const t = performance.now(); if (dirty.length) do drawBuilding(dirty.shift()); while (dirty.length && performance.now() - t < 7); }
function showGroups() {
  const st = inWorld(); fog.near = st ? 140 : 1500; fog.far = st ? near() + 60 : 3300; scene.fog = fog; shade.stale = true; shell.visible = true; base.scale.setScalar(st ? 1 : 5); sky.scale.setScalar(st ? 1 : 5);
  pin.visible = S.view === 'site3' && !st; resize();
}
// The loader. Streets and buildings load on every tab, because walking in Street View follows the mapped streets.
async function tick() {
  const w = W, p = S.place; if (!p || !w || w.busy || document.hidden) return; w.busy = true;
  try {
    const NEAR = near(), at = w.me || { x: 0, z: 0 }, [x0, y0] = core.tileXY(lat(at.z - NEAR), lon(at.x - NEAR), 14), [x1, y1] = core.tileXY(lat(at.z + NEAR), lon(at.x + NEAR), 14), jobs = [];
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const k = x + '/' + y; if (!w.tiles.has(k)) { w.tiles.set(k, 1); jobs.push(loadTile(w, p, x, y).then(() => { if (w === W) gather(w); }).catch(e => { w.tiles.delete(k); throw e; })); } }
    const wait = 'Loading ground and buildings…'; if (jobs.length && !w.shown && S.view === 'site3' && !S.photos) say(wait);
    const res = await Promise.allSettled(jobs); if ($('status').textContent === wait) say(''); if (w !== W) return; for (const r of res) if (r.status === 'rejected') { console.warn('Map tile', r.reason); w.failed = (w.failed || 0) + 1; }
    const first = !w.shown; w.shown = true; if (!w.last || Math.hypot(at.x - w.last.x, at.z - w.last.z) > 40) gather(w);
    if (first && !p.exact && !w.me.x && !w.me.z) start(); if (first && !w.again && S.view === 'site3') { if (walking) setWalk(true); else frameView(); }
    if (S.view === 'site3' && !p.zone) findZone(p); if (S.view !== 'site3' || S.photos || S.busy) return;
    // The net of ground heights ends 10 km from the chosen place, so the world is built anew from here.
    if (Math.hypot(at.x, at.z) > 8000) { place(lat(at.z), lon(at.x), { Source: 'Moved in 3D site' }, { exact: true, heading: yaw, zoom: false }); }
  } finally { w.busy = false; }
}
setInterval(tick, 500);

/* Position and direction. W.me, yaw and tilt are the page's one truth: the small map and the 3D site follow them. Street View is sent there too, but the visitor can walk away inside it. */
let level = null, yaw = 0, tilt = 0, look = null, typing = false;
const spot = () => W?.me && [lat(W.me.z), lon(W.me.x)];
// Street View only finds photos close by, so a point away from the road moves to the nearest street and looks back at it.
function start() {
  const on = !S.place.exact && street.nearestOnLines(W.lines, 0, 0), off = on && on.d > 15 && on.d < 250;
  W.me = off ? { x: on.x, z: on.z } : { x: 0, z: 0 }; yaw = S.place.heading ?? (off ? street.bearing(-on.x, -on.z) : on && on.d <= 15 ? on.az : yaw);
}
const face = deg => { yaw = (deg % 360 + 360) % 360; };
// Held keys and buttons move the visitor smoothly: speed builds up and fades out. free passes over buildings.
const vel = { go: 0, side: 0, turn: 0 };
function move(dt, top, free) {
  const me = W?.me; if (!me) return; const on = (...k) => k.some(c => keys.has(c)) ? 1 : 0, go = on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown'), side = on('KeyD') - on('KeyA'), k = 1 - Math.exp(-9 * dt), v = top * (fast ? 2.5 : 1) / (go && side ? 1.414 : 1);
  const want = { go: go * v, side: side * v, turn: (on('ArrowRight', 'KeyE') - on('ArrowLeft', 'KeyQ')) * 90 }; for (const q in vel) { vel[q] += (want[q] - vel[q]) * k; if (!want[q] && Math.abs(vel[q]) < .05) vel[q] = 0; }
  yaw = (yaw + vel.turn * dt + 360) % 360; if (go || side) { unwatch(); typing = false; } if (!vel.go && !vel.side) return;
  const a = yaw * Math.PI / 180, dx = (Math.sin(a) * vel.go + Math.cos(a) * vel.side) * dt, dz = (-Math.cos(a) * vel.go + Math.sin(a) * vel.side) * dt; if (free) { me.x += dx; me.z += dz; } else [me.x, me.z] = street.walk(S.site, me.x, me.z, dx, dz, .8);
}
function step(dt) {
  const me = W?.me; if (!me) return; move(dt, 5); const a = yaw * Math.PI / 180, t = tilt * Math.PI / 180, gy = land(me.x, me.z), eye = gy + 1.7;
  cam.position.set(me.x, eye, me.z); cam.lookAt(me.x + Math.sin(a) * Math.cos(t), eye + Math.sin(t), me.z - Math.cos(a) * Math.cos(t)); shell.position.set(me.x, gy, me.z);
}
// One step in Street View: about the gap between two Google photos, kept on the mapped street.
function hop(code) {
  const me = W?.me, side = { KeyA: -90, KeyD: 90 }[code], turn = { KeyQ: -30, KeyE: 30, ArrowLeft: -30, ArrowRight: 30 }[code]; if (!me) return; if (turn) return face(yaw + turn);
  if (side) { unwatch(); typing = false; W.me = upTo(yaw + side, 8); return; }
  stride(yaw + (code === 'KeyS' || code === 'ArrowDown' ? 180 : 0), 12);
}
// The spot that many metres away, or the wall before it. It goes metre by metre, so that no wall is jumped over.
function upTo(az, far) {
  const a = az * Math.PI / 180; let x = W.me.x, z = W.me.z; for (let i = 0; i < far; i++) [x, z] = street.walk(S.site, x, z, Math.sin(a), -Math.cos(a), .8); return { x, z };
}
function stride(az, far) {
  const me = W?.me; if (!me) return; unwatch(); typing = false; const a = az * Math.PI / 180, x = me.x + Math.sin(a) * far, z = me.z - Math.cos(a) * far, on = street.nearestOnLines(W.lines, x, z);
  W.me = on?.d < 8 && Math.hypot(on.x - me.x, on.z - me.z) > 5 ? { x: on.x, z: on.z } : upTo(az, far);
}
renderer.domElement.addEventListener('pointerdown', e => { if (inWorld() && !locked()) look = [e.clientX, e.clientY]; });
addEventListener('pointermove', e => { if (locked()) { const k = cam.fov / $('gl').clientHeight, far = v => Math.max(-200, Math.min(200, v)) * k; face(yaw + far(e.movementX)); tilt = Math.max(-80, Math.min(80, tilt - far(e.movementY))); return; } if (!look || !inWorld()) return; const k = cam.fov / $('gl').clientHeight; face(yaw - (e.clientX - look[0]) * k); tilt = Math.max(-80, Math.min(80, tilt + (e.clientY - look[1]) * k)); look = [e.clientX, e.clientY]; });
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { look = null; });
for (const b of $('pad').children) {
  const k = b.dataset.k, off = () => keys.delete(k); b.onpointerdown = e => { e.preventDefault(); if (snaps()) return hop(k); b.setPointerCapture(e.pointerId); keys.add(k); }; b.onpointerup = b.onpointercancel = b.onlostpointercapture = off; b.oncontextmenu = e => e.preventDefault();
  b.onclick = e => { if (e.detail === 0) { if (snaps()) return hop(k); keys.add(k); setTimeout(off, 400); } };
}

function aim() { const s = spot(); if (snaps() && s) frameIn($('gbox'), street.embedUrl(...s, yaw, tilt, S.view === 'site3'), 'Google Street View'); }
/* The visitor drags and walks inside Google's own picture. Google says nothing about those moves, so the page keeps the last spot set on it.
   Going to that spot must then load the picture again, even though its address is the same. */
function again() { delete $('gbox').dataset.url; told = ''; }

$('swap').onclick = () => { S.photos = !S.photos; show('site3'); };

/* Keeps the small map, the coordinates and the compass on the page's spot, and sends Street View there when that spot changes */
let told = '', settle, read = 0;
function follow() {
  data(); const s = spot(); if (!s) return; const d = Math.round(yaw) % 360, text = s.map(v => v.toFixed(6)).join(', '); if (!typing && $('at').value !== text) $('at').value = text;
  const now = text + d + '/' + Math.round(tilt); if (now === told) return; told = now; const r = yaw * Math.PI / 180, name = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(d / 45) % 8];
  $('rose').style.transform = `rotate(${-d}deg)`; $('bearing').textContent = d + '° ' + name; $('dial').setAttribute('aria-valuenow', d); $('dial').setAttribute('aria-valuetext', d + ' degrees ' + name);
  layout(); keepSeen(s);
  pin.position.set(W.me.x, land(W.me.x, W.me.z) + 3, W.me.z); pin.rotation.y = -r; clearTimeout(settle); settle = setTimeout(arrive, 250);
}
function arrive() {
  const s = spot(); if (!s) return; keepSeen(s, true); const [a, o] = s.map(v => v.toFixed(6)), q = a + ',' + o; aim();
  $('links').replaceChildren(link('Google Maps', `https://www.google.com/maps/search/?api=1&query=${q}`), link('Street View', `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${q}&heading=${Math.round(yaw) % 360}`), link('Mapillary', `https://www.mapillary.com/app/?lat=${a}&lng=${o}&z=17`), link('Sun position', `https://www.suncalc.org/#/${q},17`));
}
$('at').oninput = () => { typing = true; }; $('at').onkeydown = e => { if (e.key === 'Escape') typing = false; };
$('spot').onsubmit = e => { e.preventDefault(); const t = $('at').value.trim(); typing = false;
  // The same spot again only brings the picture back. The start and the loaded buildings stay.
  if (t !== spot()?.map(v => v.toFixed(6)).join(', ')) return go(t); unwatch(); again(); openStreet(); };
$('copy').onclick = async () => { const t = spot()?.map(v => v.toFixed(6)).join(', '); if (!t) return; try { await navigator.clipboard.writeText(t); say('Copied ' + t); } catch { $('at').select(); say('Press Ctrl+C to copy the coordinates.'); } };
$('back').onclick = () => { if (!S.place) return; unwatch(); typing = false; tilt = S.view === 'site3' && S.photos ? 25 : 0; start(); again(); };
$('refetch').onclick = () => { const s = spot(); if (s) place(...s, { Source: 'Loaded again' }, { exact: true, heading: yaw }); };
function data() {
  const t = performance.now(), me = W?.me; if (t - read < 500 || !$('cinfo').open) return; read = t; if (!me) return $('cdata').replaceChildren(); const rows = { Buildings: S.site.length + ' from OpenStreetMap' }; if (W.base != null && !W.flat) rows['Ground height'] = Math.round(W.base + terrain.ground(W.real, me.x, me.z)) + ' m above sea level';
  const stop = W.stops.map(s => [Math.hypot(s.x - me.x, s.z - me.z), s.name]).sort((p, q) => p[0] - q[0])[0]; if (stop) rows['Nearest bus stop'] = `${stop[1] || 'No name'}, ${stop[0].toFixed(0)} m`;
  $('cdata').replaceChildren(...Object.entries(rows).flatMap(([k, v]) => { const x = document.createElement('dt'), y = document.createElement('dd'); x.textContent = k; y.textContent = v; return [x, y]; }));
}
{ const el = $('dial'); let from = null; const at = e => { const r = el.getBoundingClientRect(); return Math.atan2(e.clientX - r.left - r.width / 2, r.top + r.height / 2 - e.clientY) * 180 / Math.PI; };
  el.onpointerdown = e => { e.preventDefault(); el.focus(); el.setPointerCapture(e.pointerId); from = { a: at(e), yaw, moved: false }; };
  el.onpointermove = e => { if (!from) return; const d = at(e) - from.a; if (Math.abs(d) > 3) from.moved = true; if (from.moved) face(from.yaw - d); };
  // A plain click turns towards the clicked point of the dial.
  el.onpointerup = () => { if (from && !from.moved) face(from.yaw + from.a); from = null; }; el.onpointercancel = () => { from = null; };
  el.onkeydown = e => { const d = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); face(yaw + d); } else if (e.key === 'Home') { e.preventDefault(); face(0); } }; }

/* Find the place from a photo */
let photo = null; const located = x => Number.isFinite(x?.latitude) && Number.isFinite(x?.longitude);
$('own').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) run(async () => {
  let bmp, x = null; try { bmp = await createImageBitmap(f); } catch { throw new Error('this browser cannot open that image format. Try JPEG or PNG'); }
  try { x = await window.exifr.parse(f, { gps: true, tiff: true, exif: true }); } catch { /* no metadata */ }
  photo = { bmp, x }; const about = { Camera: [x?.Make, x?.Model].filter(Boolean).join(' '), Taken: x?.DateTimeOriginal?.toLocaleString?.(), Altitude: Number.isFinite(x?.GPSAltitude) ? x.GPSAltitude.toFixed(0) + ' m' : '', Facing: Number.isFinite(x?.GPSImgDirection) ? x.GPSImgDirection.toFixed(0) + '°' : '' };
  $('lens').hidden = located(x);
  if (!located(x)) { $('lensInfo').textContent = ['No GPS in this photo.', about.Camera, about.Taken && 'Taken ' + about.Taken].filter(Boolean).join(' '); return say('No GPS in this photo. Use the image search steps under Find by photo.'); }
  place(x.latitude, x.longitude, { Source: 'Photo GPS', ...about }, { exact: true, heading: Number.isFinite(x.GPSImgDirection) ? x.GPSImgDirection : undefined }); openStreet();
}); };
// Google Images, Yandex and TinEye all take a pasted picture, so the visitor decides which one gets it.
$('copyImg').onclick = async () => {
  if (!photo) return; const { bmp } = photo, k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas'); c.width = bmp.width * k; c.height = bmp.height * k; c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': new Promise(ok => c.toBlob(ok)) })]); say('Photo copied. Open an image search below and paste it.'); } catch { say('This browser cannot copy pictures. Choose the file on the search page instead.'); }
};
// Earlier versions kept a Google key and a Mapillary token in the browser. They have no use any more.
try { for (const k of ['gkey', 'mkey']) localStorage.removeItem('scene-scanner-' + k); } catch { /* storage blocked */ }

/* Views */
const VIEWS = { street: '3D Street View', site3: '3D site', map: 'Map' };
function show(v) {
  if (!S.busy) say(''); if (v !== 'map' && !S.place) { v = 'map'; say('Pick a place first: search, use your location, or click the map.'); }
  // The wide view looks up, so that whole fronts fit. Street View gets its own tilt back.
  const wide = v === 'site3' && !!S.photos; if (wide && level == null) { level = tilt; tilt = Math.max(tilt, 25); } else if (!wide && level != null) { tilt = level; level = null; }
  S.view = v; document.body.classList.toggle('photos', wide); $('tools').hidden = v !== 'site3'; $('gl').hidden = $('credit').hidden = $('sun').hidden = v !== 'site3' || wide; $('gmap').hidden = !snaps(); $('swap').textContent = S.photos ? '3D buildings' : 'Street photos'; $('mini').hidden = v === 'map';
  // Moving a frame reloads it, so only move the map when it changes place.
  const home = $(v === 'map' ? 'stage' : 'mini'); if ($('map').parentElement !== home) home.append($('map'));
  $('views').replaceChildren(...Object.entries(VIEWS).map(([k, t]) => { const b = document.createElement('button'); b.textContent = t; b.setAttribute('aria-pressed', v === k); b.onclick = () => show(k); return b; }));
  // 3D site opens at the spot and in the direction of Street View: behind and above the visitor, or at eye level while Walk is on.
  resize(); setWalk(walking); view(...(spot() || [M.lat, M.lon]), spot() ? Math.max(M.z, 18) : M.z); aim(); tick();
  if (v === 'street' && !S.busy) say((walking ? 'First person stays on in 3D site. The arrow buttons turn and move both views. ' : '') + 'Drag and click to walk, as in Google Maps. The coordinates and small map follow the arrow buttons only.');
}

/* Full screen: the page keeps only the time bar and the picture. iPhones have no full screen for pages, so there the picture fills the window. */
const fill = on => { document.documentElement.classList.toggle('full', on); if (!on) document.documentElement.classList.remove('photo'); $('full').setAttribute('aria-pressed', on); $('full').title = on ? 'Exit full screen' : 'Full screen'; $('full').setAttribute('aria-label', $('full').title); scrollTo(0, 0); };
$('full').onclick = () => { const on = !document.documentElement.classList.contains('full'); fill(on); if (on) document.documentElement.requestFullscreen?.().catch(() => {}); else if (document.fullscreenElement) document.exitFullscreen(); };
/* Photo mode: full screen with nothing but the picture. P opens it, and P again saves the picture. */
const root = document.documentElement, posing = () => root.classList.contains('photo'), canPose = () => S.view === 'site3' && !S.photos && !!W; let before = false, peeking, tapped = [0, 0];
const peek = () => { $('shoot').classList.add('on'); clearTimeout(peeking); peeking = setTimeout(() => $('shoot').classList.remove('on'), 3000); };
function pose(on) {
  if (on === posing() || on && !canPose()) return; if (on) { before = root.classList.contains('full'); root.classList.add('photo'); if (!before) $('full').click(); return peek(); }
  root.classList.remove('photo'); $('shoot').classList.remove('on'); if (!before && root.classList.contains('full')) $('full').click();
}
async function snap() {
  if (!posing()) return; iconMat.visible = pin.visible = false; if (!plain) renderer.render(scene, cam);
  // The map data asks for a credit wherever it is shown, so the picture carries one small line.
  const from = renderer.domElement, c = document.createElement('canvas'), x = c.getContext('2d'), size = Math.max(11, Math.round(Math.min(from.width, from.height) / 60)), text = '© OpenStreetMap contributors'; c.width = from.width; c.height = from.height; x.drawImage(from, 0, 0);
  x.font = size + 'px Barlow, sans-serif'; x.textAlign = 'right'; x.lineWidth = size / 5; x.strokeStyle = 'rgba(0,0,0,.45)'; x.fillStyle = 'rgba(255,255,255,.85)'; x.strokeText(text, c.width - size, c.height - size); x.fillText(text, c.width - size, c.height - size);
  root.classList.remove('snapped'); void root.offsetWidth; root.classList.add('snapped');
  const { lat, lon } = S.place, { min } = seen(), blob = await new Promise(ok => c.toBlob(ok)); if (!blob) { pose(false); return say('The picture could not be saved. Try again.'); }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `scene ${lat.toFixed(5)} ${lon.toFixed(5)} ${String(min / 60 | 0).padStart(2, '0')}${String(min % 60).padStart(2, '0')}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
$('photo').onclick = () => pose(true); $('snap').onclick = snap; $('leave').onclick = () => pose(false);
$('gl').addEventListener('pointerdown', e => { tapped = [e.clientX, e.clientY]; }, true); $('gl').addEventListener('click', e => { if (posing() && !locked() && Math.hypot(e.clientX - tapped[0], e.clientY - tapped[1]) < 8) peek(); });
addEventListener('keydown', e => { if (e.code !== 'KeyP' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input,textarea,select')) return; if (posing()) snap(); else pose(true); });
addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) fill(false); }); addEventListener('keydown', e => { if (e.key === 'Escape' && document.documentElement.classList.contains('full')) fill(false); });

const TOOLS = {
  'Reverse image search': [['Google Images', 'https://images.google.com/'], ['Yandex Images', 'https://yandex.com/images/'], ['TinEye', 'https://tineye.com/'], ['Bing Visual Search', 'https://www.bing.com/visualsearch']],
  'Work out the place': [['TIB geolocation estimate', 'https://labs.tib.eu/geoestimation/'], ['PeakFinder, name mountains', 'https://www.peakfinder.org/'], ['Shadowmap', 'https://app.shadowmap.org/'], ['European road signs compared', 'https://en.wikipedia.org/wiki/Comparison_of_European_road_signs']],
  'Metadata and edits': [['ExifTool', 'https://exiftool.org/'], ['Jimpl metadata viewer', 'https://jimpl.com/'], ['FotoForensics', 'https://fotoforensics.com/'], ['Forensically', 'https://29a.ch/photo-forensics/']],
  'Public scenic webcams': [['SkylineWebcams', 'https://www.skylinewebcams.com/en.html'], ['Windy webcams', 'https://www.windy.com/webcams']],
  'Full collections': [['Photo OSINT', 'https://start.me/p/0PgzqO/photo-osint'], ['GEOSINT', 'https://start.me/p/xbNrKR/geosint'], ['The Ultimate OSINT Collection', 'https://start.me/p/DPYPMz/the-ultimate-osint-collection']],
};
for (const [t, l] of Object.entries(TOOLS)) { const d = document.createElement('div'), h = document.createElement('h3'); h.textContent = t; d.append(h, ...l.map(a => link(...a))); $('tools2').append(d); }

$('searches').append(...TOOLS['Reverse image search'].map(a => link(...a)));
show('map'); say('Search for a place, use your location, add a photo, or click the map.');
