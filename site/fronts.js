// Drawn building fronts, shop floors and roofs for 3D site. They are made up to suit each building's height, not taken from photos,
// and the page says so. One picture holds 4 window bays by 4 floors and repeats, so all buildings share a few textures.
import * as THREE from 'three';
import { SHADER } from './rooms.js';
import { veiled } from './sky.js';
const N = 512, C = N / 4;
// Shared by all fronts: how bright lights are, and the share of rooms and shops that have them on.
// Rooms are lit white, blue, yellow or brown.
export const ROOMS = [[1, .97, .9], [.3, .6, 1], [1, .8, .25], [.72, .42, .18]];
// The first three are explained in rooms.js.
export const glow = { minute: { value: 0 }, pace: { value: 0 }, blink: { value: 1 }, day: { value: 0 }, room: { value: 0 }, wall: { value: 0 }, shop: { value: 0 } };
// Shade and light from the clouds, see sky.js. app.js fills it.
export const veil = { shadeNet: { value: null }, veilA: { value: [0, 0, 0, 0] }, veilB: { value: [0, 0, 0, 0] }, veilC: { value: [0, 1] } };
const calm = matchMedia('(prefers-reduced-motion: reduce)');
// Every frame: the minute with its fraction, and minutes that pass in a real second.
// shortcut: every fourth midnight many rooms change at once, because the count starts again. Count further if anyone notices.
export function tick(minute, pace) {
  glow.minute.value = minute % 5760; glow.pace.value = pace; glow.blink.value = calm.matches ? 0 : 1;
}
// power: how dark it is, 0 to 1. min: minute of the day.
export function lights(power, min, day) { glow.day.value = day > .5 ? 1 : 0; glow.room.value = Math.max(power, .55); glow.wall.value = power; glow.shop.value = power * (min >= 60 && min < 960 ? .35 : 1); }
// Each sheet has a second picture of what can shine. Which rooms are lit differs from room to room, so that the repeating picture does not show.
function sheet(paint, shops) {
  const c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'); const d = document.createElement('canvas'); d.width = d.height = N; const y = x.lamp = d.getContext('2d'); y.fillRect(0, 0, N, N); let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  paint((f, ...q) => { x.fillStyle = f; x.fillRect(...q); }, r, x); const t = new THREE.CanvasTexture(c);
  const e = new THREE.CanvasTexture(d);
  for (const q of [t, e]) { q.wrapS = q.wrapT = THREE.RepeatWrapping; q.colorSpace = THREE.SRGBColorSpace; q.anisotropy = 8; }
  const m = new THREE.MeshLambertMaterial({ map: t, vertexColors: true, side: THREE.DoubleSide, emissive: '#ffffff', emissiveMap: e });
  const rgb = i => `vec3( ${ROOMS[i].map(v => v.toFixed(2)).join()} )`;
  // house: the building's own number from 0 to 1, and its group. Which rooms are lit stands in rooms.js.
  m.onBeforeCompile = c => {
    Object.assign(c.uniforms, glow); c.vertexShader = c.vertexShader.replace('void main() {', 'attribute vec2 house;\nflat varying vec2 vHouse;\nvoid main() {\n vHouse = house;');
    c.fragmentShader = c.fragmentShader.replace('void main() {', `${SHADER}uniform float day, room, wall, shop;
flat varying vec2 vHouse;
void main() {`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
    ${shops ? 'totalEmissiveRadiance *= shop;' : `vec2 cell = floor( vEmissiveMapUv * 4.0 ); float own = vHouse.x * 991.0; bool office = vHouse.y < 7.5; vec3 lamp = light( cell, own, vHouse.y ); float on = lamp.x, h = lamp.y, k = lamp.z, s = rnd( vec3( own, 3.0, 5.0 ) ), t = rnd( vec3( own, 7.0, 11.0 ) );
    vec3 plainLight = mix( mix( vec3( .9, .96, 1.0 ), vec3( 1.0, .93, .8 ), s ), mix( vec3( 1.0, .85, .42 ), vec3( 1.0, .68, .16 ), t ), step( .25 + .5 * rnd( vec3( own, 13.0, 2.0 ) ), k ) );
    vec3 homeLight = ( k < .3 ? ${rgb(0)} : k < .5 ? ${rgb(1)} : k < .82 ? ${rgb(2)} : ${rgb(3)} ) * mix( vec3( .78, .9, 1.0 ), vec3( 1.0, .86, .74 ), s );
    // Rooms only a few pixels wide would sparkle. By day their light fades, at night they take about the mean light.
    vec2 span = fwidth( vEmissiveMapUv * 4.0 ); float tiny = max( span.x, span.y ); on = mix( on, .12, smoothstep( .25, .65, tiny ) ) * ( 1.0 - day * smoothstep( .1, .25, tiny ) );
    totalEmissiveRadiance *= on * room * ( office || day > .5 ? plainLight : homeLight ) * ( .65 + .35 * h );`}
    totalEmissiveRadiance += diffuseColor.rgb * wall * vec3( .1, .08, .06 ); // light from the windows on the wall around them`); veiled(c, veil); };
  m.customProgramCacheKey = () => shops ? 'shops' : 'rooms'; return m;
}
const each = f => { for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) f(i * C, j * C); };
// A pane that mirrors the sky at the top, sometimes with a blind.
function pane(x, r, a, b, w, h, hues) {
  const g = x.createLinearGradient(0, b, 0, b + h), k = r(); g.addColorStop(0, hues[0]); g.addColorStop(1, hues[1]); x.fillStyle = g; x.fillRect(a, b, w, h);
  x.fillStyle = k > .75 ? 'rgba(240,236,220,.5)' : `rgba(255,255,255,${k * .16})`; x.fillRect(a, b, w, k > .75 ? h * (.3 + r() * .4) : h);
  x.lamp.fillStyle = '#fff'; x.lamp.fillRect(a, b, w, h); x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(a, b, w, 4); x.fillRect(a, b, 3, h);
}
const make = {
  glass: () => sheet((f, r, x) => { f('#c3ccd3', 0, 0, N, N); each((a, b) => { f('#8b99a4', a, b + C - 26, C, 26); for (const u of [0, .5]) pane(x, r, a + u * C + 3, b + 3, C / 2 - 6, C - 32, ['#a9c6da', '#5c7f99']); }); }),
  bands: () => sheet((f, r, x) => { f('#e9e6df', 0, 0, N, N); each((a, b) => { f('#cfcac0', a, b + C - 8, C, 8); for (const u of [0, 1 / 3, 2 / 3]) pane(x, r, a + u * C + 2, b + 22, C / 3 - 4, 62, ['#7f9cb0', '#3f5668']); }); }),
  flats: () => sheet((f, r, x) => { f('#efece6', 0, 0, N, N); each((a, b) => {
    f('#e2ddd4', a, b, 6, C); pane(x, r, a + 16, b + 24, 38, 58, ['#7d97a8', '#445a69']); f('#ffffff', a + 33, b + 24, 3, 58); f('#6f7a82', a + 66, b + 14, 52, 84); pane(x, r, a + 70, b + 18, 44, 78, ['#6d8696', '#33444f']);
    f('#d8d3c9', a + 62, b + 72, 60, 34); f('rgba(0,0,0,.22)', a + 62, b + 106, 60, 6); f('#c9c9c6', a + 22, b + 94, 22, 14); f('#8d9194', a + 25, b + 97, 16, 8); }); }),
  plaster: () => sheet((f, r, x) => { f('#f0ece4', 0, 0, N, N); for (let i = 0; i < 500; i++) f(`rgba(90,80,60,${r() * .05})`, r() * N, r() * N, 3, 20 * r()); each((a, b) => {
    f('#fbfaf7', a + 28, b + 20, 72, 86); pane(x, r, a + 34, b + 26, 60, 72, ['#8199a6', '#42535d']); f('#fbfaf7', a + 62, b + 26, 4, 72); f('#fbfaf7', a + 34, b + 58, 60, 4); f('#d9d2c5', a + 24, b + 104, 80, 7); }); }),
  shops: () => sheet((f, r, x) => { f('#5d6166', 0, 0, N, N); const signs = ['#b23a3a', '#2f5f9e', '#e0a93b', '#2f7d5b', '#f1efe9', '#33363b']; for (let i = 0; i < 4; i++) {
    const a = i * C, k = signs[r() * signs.length | 0]; f('#d6d3cc', a, 0, 12, N); f(k, a + 12, 60, C - 12, 96); const wide = 30 + r() * 46, neon = ['#ff2f9e', '#1fd6ff', '#9b5cff', '#ffb11f'][i], y = x.lamp; f('rgba(255,255,255,.85)', a + 32, 96, wide, 22);
    y.fillStyle = neon; y.globalAlpha = .4; y.fillRect(a + 12, 60, C - 12, 96); y.globalAlpha = 1; y.fillRect(a + 32, 96, wide, 22); y.strokeStyle = neon; y.lineWidth = 6; y.strokeRect(a + 18, 66, C - 24, 84); y.fillStyle = '#c9a566'; y.fillRect(a + 18, 170, C - 24, N - 190); f('rgba(0,0,0,.3)', a + 12, 156, C - 12, 14);
    const g = x.createLinearGradient(0, 170, 0, N); g.addColorStop(0, '#f3dfb2'); g.addColorStop(.5, '#a8977a'); g.addColorStop(1, '#4d5357'); x.fillStyle = g; x.fillRect(a + 18, 170, C - 24, N - 190); f('#e9e9e6', a + 66, 170, 5, N - 190); for (let q = 0; q < 6; q++) f(`hsl(${r() * 360},30%,${30 + r() * 35}%)`, a + 22 + r() * 80, 300 + r() * 90, 10, 90); f('#8a8782', a, N - 22, C, 22); } }, true),
  roof: () => sheet((f, r) => { f('#c4c2bd', 0, 0, N, N); for (let i = 0; i < 2600; i++) f(`rgba(${r() > .5 ? '255,255,255' : '60,60,55'},${r() * .12})`, r() * N, r() * N, 3 + r() * 14, 3); for (let i = 0; i < 9; i++) { const a = r() * 440, b = r() * 440, w = 26 + r() * 34; f('rgba(0,0,0,.25)', a + 6, b + 8, w, w * .7); f('#e3e3df', a, b, w, w * .7); f('#7f868a', a + 7, b + 6, w - 14, w * .7 - 12); } }),
};
const made = {}; export const material = k => { const m = made[k] ??= make[k](); m.userData.shared = true; return m; };
const tints = { glass: [[.8, .93, 1], [.86, 1, .97], [1, 1, 1], [.78, .84, .95]], bands: [[1, .97, .9], [.93, .95, .98], [.98, .9, .84]], flats: [[1, .96, .88], [.94, .97, 1], [1, .92, .86], [.93, .98, .92]], plaster: [[1, .93, .8], [.98, .86, .78], [.88, .94, .98], [.95, .97, .86], [1, 1, .97]] };
// The same building always gets the same look, whichever way the visitor came.
export function look(b, seed) {
  b = { height: b.tall ?? b.height };
  const h = Math.abs(Math.sin(seed * 12.9898) * 43758.5453) % 1, g = Math.abs(Math.sin(seed * 78.233) * 9631.77) % 1;
  const kind = b.height > 110 ? (h < .75 ? 'glass' : 'bands') : b.height > 28 ? (h < .3 ? 'glass' : h < .6 ? 'bands' : 'flats') : b.height > 14 ? (h < .4 ? 'bands' : 'plaster') : 'plaster'; return { kind, tint: tints[kind][g * tints[kind].length | 0] };
}
