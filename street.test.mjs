import assert from 'node:assert/strict';
import * as s from './site/street.js';
const close = (a, b, t, m) => assert.ok(Math.abs(a - b) <= t, `${m}: got ${a}, want ${b} ±${t}`);

const box = (z, d, height) => ({ height, ring: [[-8, z], [8, z], [8, z - d], [-8, z - d], [-8, z]] });
const A = box(-20, 10, 10); 
assert.ok(s.inside(A, 0, -25)); assert.ok(!s.inside(A, 0, -19)); assert.ok(s.inside(A, 0, -19.8, .4));
assert.deepEqual(s.walk([A], 0, -19.5, 1, -1), [1, -19.5]); assert.deepEqual(s.walk([A], 0, 0, 1, -1), [1, -1]); assert.deepEqual(s.walk([A], 0, -25, 0, 1), [0, -24]);

const rb = s.ribbon([[0, 0], [10, 0]], 4); assert.equal(Math.max(...rb.filter((_, i) => i % 3 === 2)), 2); assert.equal(Math.max(...rb.filter((_, i) => i % 3 === 0)), 12);
const nl = s.nearestOnLines([[[0, 5], [10, 5]]], 3, 0); assert.deepEqual([nl.x, nl.z, nl.d, nl.az], [3, 5, 5, 90]);
const pl = s.dress(box(-20, 10, 10));
// A plain wall gets a shop floor and window floors that meet, cover the whole height, and hold whole windows.
const ys = o => o.pos.filter((_, i) => i % 3 === 1); assert.equal(Math.min(...ys(pl.shops)), 0); assert.equal(Math.max(...ys(pl.shops)), Math.min(...ys(pl.plain))); assert.equal(Math.max(...ys(pl.plain)), 10);
for (const o of [pl.shops, pl.plain]) { assert.equal(o.uv.length / 2, o.pos.length / 3); assert.equal(o.col.length, o.pos.length); } assert.ok(pl.plain.uv.every(v => Number.isInteger(v * 4)), "windows cut at a corner"); assert.equal(s.dress(box(-20, 10, 5)).shops.pos.length, 0);
assert.ok(s.embedUrl(1, 2, 3, 4, true).endsWith("!5f0"), "wide lens");
assert.equal(s.embedUrl(3.148, 101.7135, -90.4, 5), 'https://www.google.com/maps/embed?pb=!6m7!1m6!2m2!1d3.148000!2d101.713500!3f270!4f5!5f1');
assert.equal(s.topUrl(3.148, 101.7135, 18), 'https://www.google.com/maps/embed?pb=!1m11!1m8!1m3!1d1000!2d101.713500!3d3.148000!3m2!1i1024!2i768!4f13.1!5e1!6i18'); assert.ok(s.topUrl(1, 2, 3, true).includes('!5e0!6i3'), 'road map');
assert.ok(s.embedUrl(0, 0, 359.8).includes('!3f0!'), 'heading wraps'); assert.ok(!/key=/.test(s.embedUrl(1, 2)), 'no key');
assert.equal(s.bearing(1, 0), 90); assert.equal(s.bearing(0, 1), 180); assert.equal(s.turnBetween(350, 10), 20);

// Walls face out, whichever way the outline runs.
for (const flip of [false, true]) { const b = box(-20, 10, 10); if (flip) b.ring.reverse(); const p = s.dress(b).plain.pos; for (let i = 0; i < p.length; i += 9) { const [ax, ay, az, bx, by, bz, cx, cy, cz] = p.slice(i, i + 9), nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay), nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); assert.ok(nx * (ax + bx + cx) / 3 + nz * ((az + bz + cz) / 3 + 25) > 0, 'wall faces in'); } }

// Lamps every 36 m along a bent road, in turn on both sides and never on it.
const lampsAt = s.posts([[0, 0], [100, 0], [100, 80]], 8); assert.deepEqual(lampsAt.map(p => p.map(v => +v.toFixed(3))), [[18, 4.8], [54, -4.8], [90, 4.8], [104.8, 26], [95.2, 62]]);
assert.deepEqual(s.beside([[0, 0], [10, 0]], 2), [[0, 2], [10, 2]]);
// The plain drawing cuts what is behind the camera (z above -0.15).
const { clip } = await import('./site/flat.js'); assert.equal(clip([[0, 0, 5], [1, 0, 5], [0, 1, 5]]).length, 0); assert.ok(clip([[0, 0, -9], [1, 0, 5], [0, 1, -9]]).every(p => p[2] <= -.1499)); assert.deepEqual(clip([[0, 0, -1, 0], [0, 0, 1, 1], [1, 0, -1, 0]])[1].map(v => +v.toFixed(3)), [0, 0, -.15, .425], 'other values are cut along');
// Trees stand inside their area, not where it is taken, never more than asked for by much, and always in the same places.
const park = [0, 0, 0, 200, 0, 0, 0, 0, 200], wood = s.trees(park, 10, 1000, x => x > 50); assert.ok(wood.length > 70 && wood.length < 160, 'trees: ' + wood.length); assert.ok(wood.every(([x, z]) => x > 50 && z >= 0 && x + z <= 200)); assert.deepEqual(wood, s.trees(park, 10, 1000, x => x > 50)); assert.ok(s.trees(park, 1, 100).length < 140, 'limit');
// Offices: on from 8:00, some dark after 19:00, some not. Homes are brightest in the evening.
const r = await import('./site/rooms.js'); for (let g = 0; g < 8; g++) { assert.ok(r.litShare(g, 540) > .3 && r.litShare(g, 420) < .2, 'office day ' + g); assert.equal(r.litShare(g, 1145) < .2, g < 5, 'office evening ' + g); assert.equal(r.litShare(g, 1079) > .3, true); } assert.ok(r.litShare(9, 1200) > r.litShare(9, 700));
// Bus stops: beside the road on their own side, open towards it, and without a hut where there is no room.
const way = (wide, ...p) => Object.assign(p, { wide }), main = way(10, [-50, 0], [50, 0]), stop = s.busStop(0, 2, [main]); assert.ok(stop.hut); assert.ok(Math.abs(stop.z - 6.8) < 1e-9); assert.ok(Math.abs(stop.v + 1) < 1e-9);
assert.ok(s.busStop(0, 2, [main], (x, z) => z < 0).z < -6); assert.equal(s.busStop(0, 2, [main], () => false).hut, false); assert.equal(s.busStop(0, 12, [main]).z, 12); assert.equal(s.busStop(0, 0, [main]).hut, true); assert.equal(s.busStop(0, 90, [main]).hut, false);
// Every face of a stop looks outwards, so none is missing from outside.
{ const { pos } = s.stopShape(false, false), mid = [2.5, 1.5, .7]; for (let i = 0; i < pos.length; i += 9) { const [a, b, c, d, e, f, g, h, k] = pos.slice(i, i + 9), n = [(e - b) * (k - c) - (f - c) * (h - b), (f - c) * (g - a) - (d - a) * (k - c), (d - a) * (h - b) - (e - b) * (g - a)]; assert.ok(n[0] * (a - mid[0]) + n[1] * (b - mid[1]) + n[2] * (c - mid[2]) > 0); } }
// A room blinks once or twice, dimly, and ends bright within its time. Some light up at once.
for (const [h, blinks] of [[.1, 0], [.4, 1], [.9, 2]]) { let n = 0, up = false, peak = 0; for (let t = -.1; t < .75; t += .01) { const v = r.flicker(t, h); if (v > .2 && !up && t < (h > .6 ? .7 : .32)) n++; up = v > .2; if (blinks && t < .32) peak = Math.max(peak, v); } assert.equal(n, blinks || 1); assert.ok(peak < .5); assert.equal(r.flicker(-.01, h), 0); assert.equal(r.flicker(r.BLINK, h), 1); }
// Rooms: on a floor that lights up as a whole they come on one at a time, single ones go out again, and two buildings do not switch together.
{ const sec = 1 / 60, c = { pace: sec, blink: 0 }, on = (x, y, own, m, g = 6) => r.light(x, y, own, g, { ...c, minute: m }).on, own = 123.4, y = [...Array(60).keys()].find(y => r.rnd(y, own, 31) < .3 && r.rnd(y, own, 23) >= .5); let start = 0, m = 600; for (; m < 5000 && !start; m += 1) if (m % 1440 > 600 && m % 1440 < 1000 && ![...Array(36).keys()].some(x => on(x, y, own, m)) && [...Array(36).keys()].filter(x => on(x, y, own, m + 5)).length > 5) start = m;
  assert.ok(start, 'no whole floor lights up'); const row = [...Array(36).keys()]; while (!row.some(x => on(x, y, own, start))) start += sec / 20; start -= row.find(x => on(x, y, own, start)) * r.GAP;
  // Rooms that someone had switched off come later or not at all.
  const first = [...Array(36).keys()].map(x => { for (let t = 0; t < 5; t += .01) if (on(x, y, own, start + t - .02)) return t - .02; return null; }); assert.ok(first.filter((t, x) => t != null && Math.abs(t - x * r.GAP) < .03).length > 3, 'not one by one: ' + first);
  let outs = 0; for (let q = 2; q < 25; q += .5) outs += [...Array(20).keys()].filter(x => !on(x, y, own, start + q)).length; assert.ok(outs > 20 && outs < 900, 'single rooms off: ' + outs);
  // On every office floor at least two dark rooms lie between lit ones, and no more than four between those that can be lit.
  for (let f = 0; f < 60; f++) { const can = new Set(); for (let m = 480; m < 5000; m += 20) { const now = [...Array(48).keys()].filter(x => on(x, f, own, m)); now.forEach((x, i) => { can.add(x); assert.ok(!i || x - now[i - 1] > 2, 'too close'); }); } const all = [...can].sort((a, b) => a - b); all.forEach((x, i) => assert.ok(!i || x - all[i - 1] < 6, 'too far')); }
  const flips = [51.3, 777.7].map(o => { const at = new Set(); for (let x = 0; x < 12; x++) for (let f = 0; f < 12; f++) { let was = on(x, f, o, 470); for (let m = 470; m < 560; m += .25) { const v = on(x, f, o, m); if (v !== was) at.add(m); was = v; } } return at; }); assert.ok(flips.every(f => f.size > 15), 'changes come in groups'); 
  // The shown time alone decides: another speed changes nothing, a dragged clock changes rooms bit by bit.
  const all = (m, pace) => [...Array(1600).keys()].map(i => r.light(i % 40, i / 40 | 0, own, 9, { minute: m, pace, blink: 0 }).on), diff = (a, b) => a.filter((v, i) => v !== b[i]).length; assert.equal(diff(all(1200, 0), all(1200, 5)), 0); assert.ok(diff(all(1200, 0), all(1210, 0)) > 20, 'drag'); assert.ok(diff(all(1200, 0), all(1201, 0)) < diff(all(1200, 0), all(1230, 0)));
  let n = 0; for (let x = 0; x < 40; x++) for (let f = 0; f < 40; f++) n += on(x, f, own, 900); assert.ok(n / 1600 > .07 && n / 1600 < .2, n / 1600); }
// Clouds: more towards the equator on both sides, and the picture covers about the share asked for.
{ const { cover, clouds, cloudTile } = await import('./site/sky.js'), at = [0, 15, 30, 50].map(l => cover(l, 0)); assert.ok(at.every((v, i) => !i || v < at[i - 1])); assert.equal(cover(-20, 0), cover(20, 0)); const tile = cloudTile(128); for (const lat of [0, 25, 60]) for (let i = 0; i < 40; i++) { const ms = i * 3e6, c = clouds(lat, 101, ms); assert.ok(c.edge > 0 && c.edge < 1 && [...c.a, ...c.b].every(v => v >= 0 && v < 1)); }
  const { edge } = clouds(0, 101, 0); let n = 0; for (let i = 0; i < tile.length; i++) n += tile[i] / 256 * .68 + tile[(i * 7919) % tile.length] / 256 * .32 > edge; const seed = (v => v - Math.floor(v))(Math.sin(505 * 78.233) * 43758.5453); assert.ok(Math.abs(n / tile.length - cover(0, 0, seed)) < .04, n / tile.length + ' ' + cover(0, 0, seed)); }
// Low clouds keep out of a tower, pass on both sides of it, move smoothly, and are few far from the equator.
{ const { wind } = await import('./site/sky.js'), near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + ' is not ' + b), t = 1.7e12;
  near(wind(t, t, 16, 0), 0); near(wind(t + 6e5, t, 16, 0), 80); near(wind(t - 6e5, t, 16, 0), -80); near(wind(t + 1000, t, 1000, 1), 4); near(wind(t + 1e5, t, 1000, 100), 40); near(wind(t + 6e5 + 1000, t, 1000, 1), 84); }
{ const { puffsAt, stance, shadeMap, veilOf, NET } = await import('./site/sky.js'), me = { x: 0, z: 0 }, tower = { x: 60, z: 20, r: 40, y: 0, height: 300 }; let sides = new Set(), was = null, jumps = 0, n = 0;
  for (let d = 0; d < 1400; d += 1) { const now = puffsAt(d, .9, me, 0, [tower]); for (const p of now) { const g = Math.hypot(p.x - 60, p.z - 20); assert.ok(g > 40 + p.r * .5, 'in the tower ' + g); if (g < 90) sides.add(p.z > 20); } const by = new Map(now.map(p => [p.seed, p])); if (was) for (const [k, p] of by) { const q = was.get(k); if (q) { n++; if (Math.hypot(p.x - q.x, p.z - q.z) > 8) jumps++; } } was = by; }
  { const a = puffsAt(5, .9, me, 0, []), b = puffsAt(5, .9, me, 0, [], 90); assert.ok(a.every((p, i) => Math.abs(b[i].y - p.y - 90) < 1e-9) && b.every(p => p.y > 150)); }
  // A puff stands square to the line of sight, upright, and shows another side from elsewhere.
  { const q = { x: 80, y: 150, z: -60 }, eye = { x: 0, y: 2, z: 0 }, { across, up, rise, away, tall } = stance(q, eye), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0), to = [80, 148, -60]; for (const v of [dot(across, up), dot(across, to), dot(up, to), Math.hypot(...across) - 1, Math.hypot(...up) - 1, across[1]]) assert.ok(Math.abs(v) < 1e-9); assert.ok(across[0] > 0 && up[1] > 0 && Math.abs(dot(rise, away)) < 1e-9 && tall > .95 && tall < 1.45); }
  // Close to walls there is no cloud, and walking on does not move any.
  { const ring = [[20, -60], [100, -60], [100, 100], [20, 100]], block = { x: 60, z: 20, r: 90, y: 0, height: 300, ring }; let seen = 0; for (let d = 0; d < 1000; d += 7) for (const p of puffsAt(d, .9, me, 0, [block])) { const g = Math.hypot(Math.max(20 - p.x, 0, p.x - 100), Math.max(-60 - p.z, 0, p.z - 100)); assert.ok(g >= p.r, 'cloud in a wall ' + g); seen++; } assert.ok(seen > 1000);
    const a = new Map(puffsAt(5, .9, me, 0, [block]).map(p => [p.seed, p])); for (const p of puffsAt(5, .9, { x: 30, z: -20 }, 0, [block])) { const q = a.get(p.seed); if (q) assert.ok(Math.hypot(p.x - q.x, p.z - q.z) < 1e-6); } }
  assert.equal(sides.size, 2); assert.ok(jumps < n * .001, jumps + ' of ' + n); assert.ok(puffsAt(0, .1, me, 0, []).length < puffsAt(0, .75, me, 0, []).length / 4);
  const net = new Uint8Array(NET * NET), many = puffsAt(0, .75, me, 0, []); shadeMap(net, many, me); assert.ok(net.some(v => v > 150) && net.filter(v => !v).length > NET * NET * .2); const few = veilOf(.1, { x: 0, y: 1, z: 0 }, 1, 0, 0, [0, 0]), lots = veilOf(.75, { x: 0, y: -1, z: 0 }, 0, 1, 0, [0, 0]); assert.ok(few.sun > .5 && few.back === 0 && lots.back > .9 && lots.sun === 0 && few.hi - few.lo < lots.hi - lots.lo); }
// A wall pixel takes the mean of four dots, so that a thin white frame does not flash up.
{ const { between } = await import('./site/flat.js'), hex = v => v.toString(16); assert.equal(hex(between(0xffffff, 0xffffff, 0xffffff, 0xffffff, 99, 7)), 'ffffff'); assert.equal(hex(between(0x102030, 0xffffff, 0, 0, 0, 0)), '102030'); assert.equal(hex(between(0xffffffff, 0xff000000, 0xffffffff, 0xff000000, 128, 128)), '7f7f7f'); }
console.log('street ok');
// Workers without WebGL share a picture: the bands cover every row once, and a slow band gets fewer rows.
{ const { share } = await import('./site/flat.js'); let cuts = [0, 100, 200, 300]; for (let i = 0; i < 20; i++) cuts = share(cuts, cuts.slice(1).map((c, k) => { let t = 0; for (let y = cuts[k]; y < c; y++) t += y < 100 ? 4 : 1; return t; }), 300); assert.ok(Math.abs(cuts[1] - 50) < 6 && Math.abs(cuts[2] - 100) < 6, 'equal work: ' + cuts); assert.deepEqual(share([0, 1, 2, 3], [0, 0, 9], 3), [0, 1, 2, 3], 'no band is empty'); }
