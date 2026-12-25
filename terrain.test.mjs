import assert from 'node:assert/strict';
import * as t from './site/terrain.js';
const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m}: got ${a}, want ${b} ±${tol}`);

// A slope with a 60 m block on it that is a mapped building, and an unmapped hill. The block goes, the hill and the slope stay.
const n = 64, raw = new Float32Array(n * n), hill = (i, j) => 40 * Math.exp(-((i - 48) ** 2 + (j - 48) ** 2) / 60), slope = i => 10 + i * .5;
for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) raw[j * n + i] = slope(i) + hill(i, j) + (i >= 12 && i < 20 && j >= 12 && j < 20 ? 60 : 0);
const h = t.bareGround(raw, n, [[[12, 12], [20, 12], [20, 20], [12, 20]]]);
near(h[16 * n + 16], slope(16), 1, 'ground under a building'); near(h[48 * n + 48], raw[48 * n + 48], 5, 'a real hill stays');
assert.ok(t.hasRoofs(new Float32Array([0, 12, 13, 15, 14])), 'whole metres'); assert.ok(!t.hasRoofs(new Float32Array([0, 0, 0, 12.25, 13.5, 14])), 'surveyed, by the sea'); assert.ok(!t.hasRoofs(new Float32Array(9)), 'only sea');
near(t.sampleGrid(raw, n, 5.5, 30.5), slope(5), 1e-3, 'middle of a cell'); near(t.sampleGrid(raw, n, 6, 30.5), slope(5.5), 1e-3, 'between cells'); assert.ok(Number.isFinite(t.sampleGrid(raw, n, n + 5, -3)), 'outside');

// A 60 m city hill on a gentle slope is not a mountain, and a 400 m one is. At its foot the ground is flat.
{ const n = 100, cell = 300, far = (i, j, a, b) => Math.hypot(i - a, j - b), wide = new Float32Array(n * n).map((_, o) => { const i = o % n, j = o / n | 0; return 20 + i * .2 + 60 * Math.exp(-(far(i, j, 25, 50) ** 2) / 8) + 400 * Math.exp(-(far(i, j, 70, 50) ** 2) / 20); }), { low, part } = t.mountains(wide, n, cell), y = (i, j) => t.rise(wide[j * n + i], low[j * n + i], part[j * n + i]);
  assert.equal(y(25, 50), 0, 'city hill'); assert.equal(y(45, 20), 0, 'slope'); near(y(70, 50), 370, 25, 'mountain'); assert.ok(y(70, 50) > y(73, 50) && y(73, 50) > y(77, 50), 'falls to its foot'); near(y(84, 50), 0, .01, 'foot'); assert.equal(Math.max(...t.mountains(new Float32Array(400).fill(-50), 20, 300).part), 0, 'sea'); }

// A road laid over uneven ground lies on it everywhere, keeps its size and faces up.
const H = t.net(), up = (i, j) => 3 * Math.sin(i * 1.7) + 2 * Math.cos(j * 2.3); for (let j = -8; j <= 8; j++) for (let i = -8; i <= 8; i++) t.setCorner(H, i, j, up(i, j));
t.setCorner(H, 1, 1, 999); near(t.ground(H, 20, 20), up(1, 1), 1e-5, 'the first height stays'); near(t.ground(H, 30, 20), (up(1, 1) + up(2, 1)) / 2, 1e-5, 'halfway'); assert.equal(t.ground(H, 1e6, 0), 0);
const flat = [-70, 0, -31, 90, 0, 12, 85, 0, 47, -70, 0, -31, 85, 0, 47, -75, 0, 4], laid = t.drape(H, flat); let area = 0;
for (let i = 0; i < laid.length; i += 9) {
  const p = [0, 3, 6].map(k => laid.slice(i + k, i + k + 3)), a = ((p[1][2] - p[0][2]) * (p[2][0] - p[0][0]) - (p[1][0] - p[0][0]) * (p[2][2] - p[0][2])) / 2; assert.ok(a >= -1e-9, 'faces up'); area += a;
  const m = [0, 1, 2].map(k => (p[0][k] + p[1][k] + p[2][k]) / 3); near(t.ground(H, m[0], m[2]), m[1], 1e-4, 'middle of a piece lies on the ground');
}
const size = f => { let s = 0; for (let i = 0; i < f.length; i += 9) s += Math.abs((f[i + 3] - f[i]) * (f[i + 8] - f[i + 2]) - (f[i + 5] - f[i + 2]) * (f[i + 6] - f[i])) / 2; return s; }; near(area, size(flat), .01, 'area');

// Two tiles that disagree by 12 m meet without a step, and far from the edge each keeps its own height.
const J = t.net(); t.join(J, -60, 0, 0, 40, () => 10); t.join(J, -2, 60, 0, 40, () => 22); near(t.ground(J, -400, 400), 10, 1e-4, 'first tile'); near(t.ground(J, 1100, 400), 22, 1.5, 'second tile');
for (let i = -20; i < 60; i++) near(t.ground(J, i * 20 + 20, 400), t.ground(J, i * 20, 400), 2.5, 'no step at ' + i);
// Under a building on a slope: lowest and highest ground, also when the top is in its middle.
const K = t.net(); for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) t.setCorner(K, i, j, i || j ? i : 9); const box = [-30, -30, 30, 30]; assert.deepEqual(t.footing(K, [[-30, -30], [30, -30], [30, 30], [-30, 30], [-30, -30]], box, () => true).map(v => Math.round(v * 10) / 10), [-1.5, 9]);

// Solstice noon in Greenwich, equinox noon on the equator, and sides of the sky.
let s = t.sun(Date.UTC(2026, 5, 21, 12, 2), 51.4779, 0); near(s.el, 90 - 51.4779 + 23.44, .1, 'June noon'); near(s.az, 180, 1, 'south');
s = t.sun(Date.UTC(2026, 2, 20, 12, 7), 0, 0); assert.ok(s.el > 89, 'overhead'); s = t.sun(Date.UTC(2026, 2, 20, 8), 0, 0); near(s.az, 90, 1, 'morning is east'); s = t.sun(Date.UTC(2026, 11, 21, 2), -33.87, 151.21); assert.ok(s.el > 75 && (s.az < 60 || s.az > 300), 'Sydney noon sun is north');
assert.ok(t.sun(Date.UTC(2026, 11, 21, 17), 3.148, 101.7135).el < -30, 'night');
assert.deepEqual(t.clock(Date.UTC(2026, 11, 23, 17, 5), 'Asia/Kuala_Lumpur'), { day: '2026-12-24', min: 65 });
for (const [day, min, zone, iso] of [['2026-07-01', 720, 'America/New_York', '2026-07-01T16:00:00.000Z'], ['2026-12-01', 720, 'America/New_York', '2026-12-01T17:00:00.000Z'], ['2026-03-08', 0, 'America/New_York', '2026-03-08T05:00:00.000Z'], ['2026-12-24', 0, 'Asia/Kuala_Lumpur', '2026-12-23T16:00:00.000Z']]) assert.equal(new Date(t.moment(day, min, zone)).toISOString(), iso, day + ' ' + zone);
console.log('terrain ok');
