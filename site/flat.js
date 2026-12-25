// 3D site for browsers without WebGL. The processor draws the same buildings, trees and ground into a picture with a depth
// value per pixel, so that what is behind something stays hidden.
// shortcut: there are no shadows here. They need WebGL.
import { posts, stopShape } from './street.js';
import { rnd, light } from './rooms.js';
import { SIDE, NET, stance } from './sky.js';
import { ground } from './terrain.js';
export const seen = { blinks: false };
const NEAR = .15, hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), pack = ([r, g, b]) => 0xff000000 | Math.min(255, b) << 16 | Math.min(255, g) << 8 | Math.min(255, r);
// Cuts a camera-space polygon at the near plane, so that nothing behind the camera is drawn. Points may carry more values after x, y, z.
export function clip(p) {
  const out = []; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], u = -a[2] - NEAR, v = -b[2] - NEAR; if (u >= 0) out.push(a); if (u * v < 0) { const t = u / (u - v); out.push(a.map((q, k) => q + (b[k] - q) * t)); } }
  return out;
}
// The picture is W by H. Only its rows from T0 to T1 are drawn here: several workers share one picture.
let W = 0, H = 0, T0 = 0, T1 = 0, out, deep;
// Corners of the polygon being drawn: place on the picture, 1/distance, and two values divided by the distance.
const X = new Float64Array(12), Y = new Float64Array(12), Z = new Float64Array(12), U = new Float64Array(12), V = new Float64Array(12);
const blend = (a, b, t) => { const k = t * 256 | 0, n = 256 - k; return ((a & 0xff00ff) * n + (b & 0xff00ff) * k >>> 8 & 0xff00ff) | ((a >> 8 & 255) * n + (b >> 8 & 255) * k & 0xff00); };
const fogged = (a, k, f) => a + (f - a) * k;

/* Pictures on walls, with smaller copies for far away */
const kept = new WeakMap();
function picture(m) {
  let t = kept.get(m); if (t) return t; const levels = [], img = m.map.image;
  for (let n = img.width; n >= 4; n /= 2) { const read = i => { const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(i, 0, 0, n, n); return new Uint32Array(x.getImageData(0, 0, n, n).data.buffer); }; levels.push({ w: n, h: n, day: read(img), lamp: m.emissiveMap && read(m.emissiveMap.image) }); }
  kept.set(m, t = { levels, shops: !!m.userData.shops }); return t;
}
// In what colour rooms are lit: the same rules as in fronts.js. The last room is kept, because the next pixel is mostly in it.
const room = [0, 0, 0]; let rx = NaN, ry = NaN, house = null, glow = null, tones = null; const clock = {};
// Every row of pixels crosses the same rooms again, so what was found for a room is kept until the next house.
const spots = 4096, keptX = new Float64Array(spots), keptY = new Float64Array(spots), keptBy = new Int32Array(spots), keptLight = new Float64Array(spots * 3); let visit = 0;
function enter(b, v, far) {
  visit++; for (const k of ['minute', 'pace', 'blink']) clock[k] = v.glow[k].value; if (far) clock.blink = 0;
  house = b; glow = v.glow; rx = NaN; const o = b.seed * 991, mix = (p, q, t) => p.map((c, i) => c + (q[i] - c) * t), s = rnd(o, 3, 5); tones = { own: o, white: mix([.9, .96, 1], [1, .93, .8], s), yellow: mix([1, .85, .42], [1, .68, .16], rnd(o, 7, 11)), part: .25 + .5 * rnd(o, 13, 2), rooms: v.rooms.map(c => mix([.78, .9, 1], [1, .86, .74], s).map((q, i) => q * c[i])) };
}
function look(x, y) {
  rx = x; ry = y; const o = x * 67 + y & spots - 1, p = o * 3; if (keptBy[o] === visit && keptX[o] === x && keptY[o] === y) { room[0] = keptLight[p]; room[1] = keptLight[p + 1]; room[2] = keptLight[p + 2]; return; }
  const office = house.group < 8, { on, h, k } = light(x, y, tones.own, house.group, clock); if (on > 0 && on < 1) seen.blinks = true;
  const c = office || glow.day.value ? k >= tones.part ? tones.yellow : tones.white : tones.rooms[k < .3 ? 0 : k < .5 ? 1 : k < .82 ? 2 : 3]; for (let i = 0; i < 3; i++) keptLight[p + i] = room[i] = on * c[i] * (.65 + .35 * h); keptBy[o] = visit; keptX[o] = x; keptY[o] = y;
}

/* The ground is seen from above in pictures: sharp ones around the visitor and wide ones for further away. The sharpest two, marked walk, are for the street only: there a dot of 30 cm at the feet would be as wide as 60 pixels, and roads would look smeared. to: up to this distance a picture is used. Each has what shines at night in a second picture. */
const shapes = [false, true].map(hut => [false, true].map(lit => stopShape(hut, lit))), maps = [{ n: 1600, res: .03, step: 6, to: 18, walk: true }, { n: 1600, res: .12, step: 30, to: 45, walk: true }, { n: 1600, res: .3, step: 60, to: 280 }, { n: 2048, res: 1.5, step: 300, to: 700 }, { n: 512, res: 6, step: 300, to: Infinity }];
function chart(m, w, me, pave, reach) {
  if (m.world === w && m.count === w.flats.length && Math.hypot(me.x - m.x, me.z - m.z) < m.step) return false;
  Object.assign(m, { world: w, count: w.flats.length, x: me.x, z: me.z }); const R = m.n * m.res / 2, c = m.c ??= [0, 1].map(() => { const q = globalThis.document ? document.createElement('canvas') : new OffscreenCanvas(m.n, m.n); q.width = q.height = m.n; return q.getContext('2d', { willReadFrequently: true }); });
  c.forEach((x, k) => {
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.fillStyle = pave[k]; x.fillRect(0, 0, m.n, m.n); x.setTransform(1 / m.res, 0, 0, 1 / m.res, m.n / 2 - m.x / m.res, m.n / 2 - m.z / m.res);
    for (const up of [1, 2, 3, 4, 5, 6]) for (const f of w.flats) if (f.up === up) {
      const p = f.pos; x.fillStyle = f.look[k]; x.beginPath();
      for (let i = 0; i < p.length; i += 9) {
        const a = p[i] - m.x, b = p[i + 2] - m.z, d = p[i + 3] - m.x, e = p[i + 5] - m.z, g = p[i + 6] - m.x, h = p[i + 8] - m.z; if (Math.min(a, d, g) > R || Math.max(a, d, g) < -R || Math.min(b, e, h) > R || Math.max(b, e, h) < -R) continue;
        const turn = (d - a) * (h - b) - (e - b) * (g - a) < 0; x.moveTo(p[i], p[i + 2]); if (turn) { x.lineTo(p[i + 6], p[i + 8]); x.lineTo(p[i + 3], p[i + 5]); } else { x.lineTo(p[i + 3], p[i + 5]); x.lineTo(p[i + 6], p[i + 8]); } x.closePath();
      }
      x.fill();
    }
    if (!k) return; x.globalCompositeOperation = 'lighter'; x.lineJoin = 'round';
    for (const l of w.lines) {
      if (!l.some(([a, b]) => Math.abs(a - m.x) < R + 150 && Math.abs(b - m.z) < R + 150)) continue;
      for (const s of [-1, 1]) { x.strokeStyle = '#a03cff'; x.lineWidth = Math.max(l.wide >= 8 ? 1.1 : .7, m.res * .8); x.beginPath(); for (let i = 0; i < l.length; i++) { const a = l[Math.max(0, i - 1)], b = l[Math.min(l.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; x.lineTo(l[i][0] - (b[1] - a[1]) / L * s * l.wide / 2, l[i][1] + (b[0] - a[0]) / L * s * l.wide / 2); } x.stroke(); }
      if (m.res < 3) for (const [a, b] of posts(l, l.wide)) if (Math.abs(a - m.x) < R + 11 && Math.abs(b - m.z) < R + 11) { const g = x.createRadialGradient(a, b, 0, a, b, 11); g.addColorStop(0, 'rgba(255,183,101,.6)'); g.addColorStop(.3, 'rgba(255,183,101,.28)'); g.addColorStop(1, 'rgba(255,183,101,0)'); x.fillStyle = g; x.fillRect(a - 11, b - 11, 22, 22); }
    }
  });
  [m.day, m.glow] = c.map(x => new Uint32Array(x.getImageData(0, 0, m.n, m.n).data.buffer)); return true;
}

// Neighbouring pixels change to the next size of a picture at different distances, so a wall never changes all at once.
const MIX = [1, 1.41, 1.68, 1.19];
// The colour between four dots of a picture, s and t from 0 to 256. With only the nearest dot, thin bright window frames would flash up and crawl over the walls.
export const between = (a, b, c, d, s, t) => {
  if (a === b && a === c && a === d) return a; const w = s * t >> 8, z = s - w, y = t - w, x = 256 - s - y;
  return ((a & 0xff00ff) * x + (b & 0xff00ff) * z + (c & 0xff00ff) * y + (d & 0xff00ff) * w) / 256 & 0xff00ff | ((a >> 8 & 255) * x + (b >> 8 & 255) * z + (c >> 8 & 255) * y + (d >> 8 & 255) * w) & 0xff00;
};
// Fills the polygon in X, Y, Z, U, V with n corners. s: { kind 0 wall picture, 1 one colour, 2 ground } and its colours.
function fill(n, s) {
  const O = out, Q = deep; let lo = Infinity, hi = -Infinity, k = 1, best = 0, den = 0; for (let i = 0; i < n; i++) { if (Y[i] < lo) lo = Y[i]; if (Y[i] > hi) hi = Y[i]; }
  if (hi < T0 || lo > T1) return; for (let i = 1; i < n - 1; i++) { const d = (X[i] - X[0]) * (Y[i + 1] - Y[0]) - (X[i + 1] - X[0]) * (Y[i] - Y[0]); if (Math.abs(d) > best) { best = Math.abs(d); den = d; k = i; } } if (best < 1e-3) return;
  const x1 = X[k] - X[0], y1 = Y[k] - Y[0], x2 = X[k + 1] - X[0], y2 = Y[k + 1] - Y[0], dx = A => ((A[k] - A[0]) * y2 - (A[k + 1] - A[0]) * y1) / den, dy = A => ((A[k + 1] - A[0]) * x1 - (A[k] - A[0]) * x2) / den;
  const zx = dx(Z), zy = dy(Z), ux = dx(U), uy = dy(U), vx = dx(V), vy = dy(V), { kind, r, g, b, ar, ag, ab, pic, power } = s, levels = pic?.levels, last = levels?.length - 1, wide0 = levels?.[0].w, high0 = levels?.[0].h; let fine = 0, small = 1, even = 0;
  for (let y = Math.max(T0, Math.ceil(lo - .5)), end = Math.min(T1 - 1, Math.ceil(hi - .5) - 1); y <= end; y++) {
    const c = y + .5; let xl = Infinity, xr = -Infinity;
    for (let i = 0; i < n; i++) { const j = i + 1 < n ? i + 1 : 0; if (Y[i] <= c !== Y[j] <= c) { const q = X[i] + (X[j] - X[i]) * (c - Y[i]) / (Y[j] - Y[i]); if (q < xl) xl = q; if (q > xr) xr = q; } }
    const from = Math.max(0, Math.ceil(xl - .5)), to = Math.min(W - 1, Math.ceil(xr - .5) - 1), ex = from + .5 - X[0], ey = c - Y[0]; let z = Z[0] + ex * zx + ey * zy, u = U[0] + ex * ux + ey * uy, v = V[0] + ex * vx + ey * vy;
    for (let o = y * W + from, stop = y * W + to; o <= stop; o++, z += zx, u += ux, v += vx) {
      if (z <= Q[o]) continue; Q[o] = z; if (kind === 1) { O[o] = s.solid; continue; }
      const d = 1 / z, a = u * d, e = v * d;
      if (kind === 0) {
        // How many dots of the picture a pixel spans decides which size of it is used. Slanted walls need smaller ones, or lines shimmer over them.
        // Rooms only a few pixels wide would sparkle, and be missed in the coarser pictures while something moves. By day their light fades, at night they all take the mean light of the house.
        if (!(o - from & 7) || o === y * W + from) { const p = Math.max(Math.abs(ux - a * zx), Math.abs(uy - a * zy)) * wide0, q = Math.max(Math.abs(vx - e * zx), Math.abs(vy - e * zy)) * high0; fine = (p > q ? p * .75 + q * .25 : q * .75 + p * .25) * d * 1.1; const wide = 128 / fine; small = 1 - s.day * Math.max(0, Math.min(1, (10 - wide) / 6)); even = Math.max(0, Math.min(1, (4 - wide) / 2.5)); }
        const near = fine * MIX[(y & 1) * 2 + (o & 1)], L = levels[near < 2 ? 0 : Math.min(last, 31 - Math.clz32(near))]; let q, l = 0;
        {
          const A = a * L.w - .5, B = (1 - e) * L.h - .5, i = Math.floor(A), j = Math.floor(B), s = (A - i) * 256 | 0, t = (B - j) * 256 | 0, m = L.w - 1, J = (j & m) * L.w, K = (j + 1 & m) * L.w, i0 = i & m, i1 = i + 1 & m, D = L.day, M = L.lamp;
          q = between(D[J + i0], D[J + i1], D[K + i0], D[K + i1], s, t); if (power > 0 && M) {
            let lit = pic.shops; if (!lit && small > 0) { const p = Math.floor(a * 4), y = Math.floor(e * 4); if (p !== rx || y !== ry) look(p, y); lit = even || room[0] || room[1] || room[2]; }
            if (lit) l = between(M[J + i0], M[J + i1], M[K + i0], M[K + i1], s, t);
          }
        }
        let R = (q & 255) * r + ar, G = (q >> 8 & 255) * g + ag, B = (q >> 16 & 255) * b + ab;
        if (l & 0xffffff) { if (pic.shops) { R += (l & 255) * power; G += (l >> 8 & 255) * power; B += (l >> 16 & 255) * power; } else { const w = (l & 255) * power * small, m = even && mean(); R += w * (room[0] * (1 - even) + (m && m[0] * even)); G += w * (room[1] * (1 - even) + (m && m[1] * even)); B += w * (room[2] * (1 - even) + (m && m[2] * even)); } }
        O[o] = 0xff000000 | (B > 255 ? 255 : B) << 16 | (G > 255 ? 255 : G) << 8 | (R > 255 ? 255 : R);
      } else {
        let k = 0, m, i, j, q = s.pave, l = s.paveGlow;
        while (d >= maps[k].to) k++; for (; k < maps.length; k++) { m = maps[k]; i = Math.floor((a - m.x + s.x) / m.res + m.n / 2); j = Math.floor((e - m.z + s.z) / m.res + m.n / 2); if (i >= 0 && j >= 0 && i < m.n && j < m.n) { const t = j * m.n + i; q = m.day[t]; l = m.glow[t];
          // Close by, edges are blended, so that they do not look like steps.
          if (d < 45) { const A = (a - m.x + s.x) / m.res + m.n / 2 - i - .5, B = (e - m.z + s.z) / m.res + m.n / 2 - j - .5, h = t + (A < 0 ? -1 : 1), k = t + (B < 0 ? -m.n : m.n), c = h + k - t; if (k >= 0 && c >= 0 && c < m.n * m.n && k < m.n * m.n && (m.day[h] !== q || m.day[k] !== q || m.day[c] !== q || m.glow[h] !== l || m.glow[k] !== l)) { const p = Math.abs(A), w = Math.abs(B); q = blend(blend(q, m.day[h], p), blend(m.day[k], m.day[c], p), w); l = blend(blend(l, m.glow[h], p), blend(m.glow[k], m.glow[c], p), w); } }
          break; } }
        let R = (q & 255) * r + (l & 255) * power, G = (q >> 8 & 255) * g + (l >> 8 & 255) * power, B = (q >> 16 & 255) * b + (l >> 16 & 255) * power;
        if (d > s.near) { const k = Math.min(1, (d - s.near) / (s.far - s.near)); R += (ar - R) * k; G += (ag - G) * k; B += (ab - B) * k; }
        O[o] = 0xff000000 | (B > 255 ? 255 : B) << 16 | (G > 255 ? 255 : G) << 8 | (R > 255 ? 255 : R);
      }
    }
  }
}
// The mean light of 64 rooms of this house.
function mean() {
  if (tones.mean) return tones.mean; const x = rx, y = ry, sum = [0, 0, 0]; for (let i = 0; i < 64; i++) { look(i & 7, i >> 3); for (let k = 0; k < 3; k++) sum[k] += room[k] / 64; } look(x, y); return tones.mean = sum;
}

// The loops over all pixels stand in small functions of their own, because browsers make those fast sooner.
const soft = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
// The dot of the cloud picture at a, b, blended from its four neighbours.
function dot(tile, n, a, b) { a = (a - Math.floor(a)) * n; b = (b - Math.floor(b)) * n; const i = a | 0, j = (b | 0) * n, s = a - i, t = b - (b | 0), I = i + 1 & n - 1, J = j + n & n * n - 1; return (tile[j + i] * (1 - s) + tile[j + I] * s) * (1 - t) + (tile[J + i] * (1 - s) + tile[J + I] * s) * t; }
// Clouds where the picture is still empty, and the light of the low clouds on everything else.
function overcast(v, m, f) {
  const O = out, D = deep, { tile, a: [a0, a1], b: [b0, b1], edge } = v.clouds, n = Math.sqrt(tile.length), [wr, wg, wb] = [v.tint.r, v.tint.g, v.tint.b].map((c, i) => Math.max(255 * c ** (1 / 2.2), [56, 60, 74][i])), eye = v.cam.position, { near, far } = v.fog, { net, veil } = v.low, { sun, back: glare, lo, hi, top, slant: [s0, s1], corner: [c0, c1] } = veil, ex = eye.x - c0, ey = top - eye.y, ez = eye.z - c1, grid = NET / SIDE, [m0, m1, m2, , m4, m5, m6, , m8, m9, m10] = m;
  for (let y = T0; y < T1; y++) {
    const b = (H / 2 - y) / f, rx = m1 * b - m2, ry = m5 * b - m6, rz = m9 * b - m10; for (let x = 0, o = y * W; x < W; x++, o++) {
      const a = (x - W / 2) / f, wx = m0 * a + rx, wy = m4 * a + ry, wz = m8 * a + rz, z = D[o]; if (z) {
        // Shade of the low clouds by day and light thrown back from them at night: the same rules as VEIL in sky.js.
        const d = 1 / z; if (d > 700) continue; const below = Math.max(0, ey - wy * d), X = (ex + wx * d + s0 * below) * grid - .5, Z = (ez + wz * d + s1 * below) * grid - .5; if (X < 0 || Z < 0 || X >= NET - 1 || Z >= NET - 1) continue;
        const X0 = X | 0, Z0 = Z | 0, i = Z0 * NET + X0, s = X - X0, t = Z - Z0, q = (net[i] * (1 - s) + net[i + 1] * s) * (1 - t) + (net[i + NET] * (1 - s) + net[i + NET + 1] * s) * t; if (q < 1) continue; const e = soft((q / 255 - lo) / (hi - lo)); if (!e) continue;
        const clean = 1 - Math.max(0, Math.min(1, (d - near) / (far - near))), dark = 1 - sun * .62 * e * clean, back = glare * clean * e * Math.max(.25, 1 - below / 300) * 1.5, c = O[o], R = (c & 255) * (dark + back), G = (c >> 8 & 255) * (dark + back * .8), B = (c >> 16 & 255) * (dark + back * .55); O[o] = 0xff000000 | (B > 255 ? 255 : B) << 16 | (G > 255 ? 255 : G) << 8 | (R > 255 ? 255 : R); continue;
      }
      const l = Math.sqrt(a * a + b * b + 1), dy = wy / l; if (dy < .02) continue; const q = 1 / (dy + .15) / l, X = wx * q, Z = wz * q;
      const d = soft(((dot(tile, n, X / 6 + a0, Z / 6 + a1) * .68 + dot(tile, n, X / 2.3 + b0, Z / 2.3 + b1) * .32) / 255 - edge + .05) / .25), k = d * .92 * soft((dy - .02) / .16); if (!k) continue; const s = 1 - .13 * d, c = O[o];
      O[o] = 0xff000000 | fogged(c >> 16 & 255, k, wb * s) << 16 | fogged(c >> 8 & 255, k, wg * s) << 8 | fogged(c & 255, k, wr * s);
    }
  }
}
// One low cloud puff. The sight line through a pixel, times N, A and B, tells where it meets the puff: u and b on its outline.
function puff(x0, x1, y0, y1, f, N, A, B, dist, r, a, tile, n, [su, sv], across, rise, away, top, under) {
  const O = out, D = deep, m = n - 1, [n0, n1, n2] = N, [a0, a1, a2] = A, [b0, b1, b2] = B, dn = n0 / f, du = a0 / f, dv = b0 / f, r1 = rise[1], w1 = away[1], [t0, t1, t2] = top, [g0, g1, g2] = under;
  // How far the pattern moves with u, b and the depth of the point on the ball.
  const iu = across[0] * .24 * n, ib = (rise[0] * .24 + r1 * .13) * n, iw = (away[0] * .24 + w1 * .13) * n, ju = across[2] * .24 * n, jb = (rise[2] * .24 + r1 * .21) * n, jw = (away[2] * .24 + w1 * .21) * n, P = du * du + dv * dv - dn * dn;
  for (let Y = y0; Y <= y1; Y++) {
    const t = (H / 2 - Y) / f, s = (x0 - W / 2) / f, rn0 = s * n0 + t * n1 - n2, ru0 = s * a0 + t * a1 - a2, rv0 = s * b0 + t * b1 - b2; let from = 0, to = Math.floor(x1) - x0;
    // A row crosses the round outline at two places. Only what lies between them is looked at.
    if (P > 0) { const q = ru0 * du + rv0 * dv - rn0 * dn, d = q * q - P * (ru0 * ru0 + rv0 * rv0 - rn0 * rn0); if (d <= 0) continue; const w = Math.sqrt(d); from = Math.max(0, Math.floor((-q - w) / P)); to = Math.min(to, Math.ceil((w - q) / P)); }
    for (let i = from, o = Y * W + x0 + from; i <= to; i++, o++) {
      const rn = rn0 + i * dn, h = D[o]; if (rn <= 0 || h * dist >= rn) continue; const u = (ru0 + i * du) / rn, b = (rv0 + i * dv) / rn, g = u * u + b * b; if (g >= 1) continue; const w = Math.sqrt(1 - g), e = Math.sqrt(g), c = tile[((ju * u + jb * b - jw * w + sv | 0) & m) * n + ((iu * u + ib * b - iw * w + su | 0) & m)] / 255 - .5;
      let k = soft(((1 - e) * 1.25 + c * 1.5 * (1 - g) - .1) / .65) * a; if (e > .8) k *= soft((1 - e) * 5); if (h) k *= Math.min(1, (1 / h - dist / rn) / r); if (k < .01) continue;
      const l = Math.max(0, Math.min(1, .55 + (r1 * b - w1 * w) * .45 + c * .8)), p = O[o]; O[o] = 0xff000000 | fogged(p >> 16 & 255, k, fogged(g2, l, t2)) << 16 | fogged(p >> 8 & 255, k, fogged(g1, l, t1)) << 8 | fogged(p & 255, k, fogged(g0, l, t0));
    }
  }
}

// Draws the triangles of one mesh. Most of them lie outside the rows drawn here, so that is found out first, and without making arrays.
function walls(p, uv, col, up, m, f, s, v, k, fog) {
  const { day, sun: way, light, cam: { position: eye } } = v, night = 1 - day, warm = .1 * light, near = 1 - k, cx = W / 2, cy = H / 2, [m0, m1, m2, , m4, m5, m6, , m8, m9, m10, , m12, m13, m14] = m;
  for (let i = 0; i < p.length; i += 9) {
    const x0 = p[i], y0 = p[i + 1] + up, z0 = p[i + 2], x1 = p[i + 3], y1 = p[i + 4] + up, z1 = p[i + 5], x2 = p[i + 6], y2 = p[i + 7] + up, z2 = p[i + 8], j = i / 3 * 2, d0 = m2 * x0 + m6 * y0 + m10 * z0 + m14, d1 = m2 * x1 + m6 * y1 + m10 * z1 + m14, d2 = m2 * x2 + m6 * y2 + m10 * z2 + m14; let n = 3;
    if (d0 >= -NEAR && d1 >= -NEAR && d2 >= -NEAR) continue;
    const a0 = m0 * x0 + m4 * y0 + m8 * z0 + m12, a1 = m0 * x1 + m4 * y1 + m8 * z1 + m12, a2 = m0 * x2 + m4 * y2 + m8 * z2 + m12, b0 = m1 * x0 + m5 * y0 + m9 * z0 + m13, b1 = m1 * x1 + m5 * y1 + m9 * z1 + m13, b2 = m1 * x2 + m5 * y2 + m9 * z2 + m13;
    if (d0 < -NEAR && d1 < -NEAR && d2 < -NEAR) {
      const q0 = -1 / d0, q1 = -1 / d1, q2 = -1 / d2, h0 = cy - b0 * q0 * f, h1 = cy - b1 * q1 * f, h2 = cy - b2 * q2 * f; if (h0 < T0 && h1 < T0 && h2 < T0 || h0 > T1 && h1 > T1 && h2 > T1) continue;
      const w0 = cx + a0 * q0 * f, w1 = cx + a1 * q1 * f, w2 = cx + a2 * q2 * f; if (w0 < 0 && w1 < 0 && w2 < 0 || w0 > W && w1 > W && w2 > W) continue;
      X[0] = w0; X[1] = w1; X[2] = w2; Y[0] = h0; Y[1] = h1; Y[2] = h2; Z[0] = q0; Z[1] = q1; Z[2] = q2; U[0] = uv[j] * q0; U[1] = uv[j + 2] * q1; U[2] = uv[j + 4] * q2; V[0] = uv[j + 1] * q0; V[1] = uv[j + 3] * q1; V[2] = uv[j + 5] * q2;
    } else if (!(n = project([[a0, b0, d0, uv[j], uv[j + 1]], [a1, b1, d1, uv[j + 2], uv[j + 3]], [a2, b2, d2, uv[j + 4], uv[j + 5]]], f))) continue;
    const q = x1 - x0, q1 = y1 - y0, q2 = z1 - z0, t = x2 - x0, t1 = y2 - y0, t2 = z2 - z0, nx = q1 * t2 - q2 * t1, ny = q2 * t - q * t2, nz = q * t1 - q1 * t, L = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1, side = nx * (eye.x - x0) + ny * (eye.y - y0) + nz * (eye.z - z0) < 0 ? -1 : 1;
    const lit = day * (.62 + .42 * Math.max(0, (nx * way.x + ny * way.y + nz * way.z) / L * side)); s.r = near * col[i] ** .4545 * (lit + night * .3 + warm); s.g = near * col[i + 1] ** .4545 * (lit + night * .33 + warm * .8); s.b = near * col[i + 2] ** .4545 * (lit + night * .42 + warm * .5); s.ar = fog[0] * k; s.ag = fog[1] * k; s.ab = fog[2] * k;
    fill(n, s);
  }
}
// Cuts a camera-space polygon at the near plane and puts its corners on the picture. Returns how many it has.
function project(p, f) { p = clip(p); const n = p.length; if (n < 3) return 0; for (let i = 0; i < n; i++) { const q = p[i], z = -1 / q[2]; X[i] = W / 2 + q[0] * z * f; Y[i] = H / 2 - q[1] * z * f; Z[i] = z; U[i] = q[3] * z; V[i] = q[4] * z; } return n; }

// v: { cam, site, world, land, me, yaw, sun, day 0…1, light 0…1, rooms, glow, fog, tint, pave, pin, above, icon, clouds: { tile, a, b, edge }, low: { puffs, net, veil, white, under } }. Draws the rows from start to end into `out`, and returns what lies over the picture: { icons, pin }.
function draw(w, h, v, start = 0, end = h) {
  if (w !== W || h !== H) { W = w; H = h; out = new Uint32Array(W * H); deep = new Float32Array(W * H); } T0 = start; T1 = end;
  const { cam, me, world, day } = v, m = cam.matrixWorldInverse.elements, f = H / 2 / Math.tan(cam.fov * Math.PI / 360), eye = cam.position, night = 1 - day, fog = [v.fog.color.r, v.fog.color.g, v.fog.color.b].map(c => 255 * c ** (1 / 2.2)), { near, far } = v.fog;
  seen.blinks = false; deep.fill(0, T0 * W, T1 * W);
  const see = (a, b, c, u = 0, t = 0) => [m[0] * a + m[4] * b + m[8] * c + m[12], m[1] * a + m[5] * b + m[9] * c + m[13], m[2] * a + m[6] * b + m[10] * c + m[14], u, t];
  // Sky: lighter at the horizon. Below it lies the haze that the ground fades into.
  const pitch = Math.asin(Math.max(-1, Math.min(1, -m[6]))), hi = [93, 155, 220].map((c, i) => c * [v.tint.r, v.tint.g, v.tint.b][i] ** (1 / 2.2));
  for (let y = T0; y < T1; y++) { const k = Math.max(0, Math.min(1, Math.sin(pitch + Math.atan((H / 2 - y) / f)) * 1.6)); out.fill(pack(fog.map((c, i) => fogged(c, k, hi[i]))), y * W, y * W + W); }

  // Buildings, nearest first, so that hidden pixels cost little.
  const wide = W / 2 / f, tall = H / 2 / f, upper = (H / 2 - T0) / f, lower = (H / 2 - T1) / f, s = { kind: 0, day }, order = v.site.map(b => [Math.hypot(b.x - eye.x, b.z - eye.z), b]).sort((a, b) => a[0] - b[0]);
  for (const [gone, b] of order) {
    const R = Math.hypot(b.r, b.height / 2) + 3, c = see(b.x, b.y + b.height / 2, b.z); if (c[2] > R || Math.abs(c[0]) > -c[2] * wide + R * (1 + wide) || c[1] > -c[2] * upper + R * (1 + Math.abs(upper)) || c[1] < -c[2] * lower - R * (1 + Math.abs(lower))) continue;
    const k = Math.max(0, Math.min(1, (gone - near) / (far - near)));
    enter(b, v, gone > 400); for (const o of b.meshes || []) {
      const p = o.geometry.attributes.position.array, up = o.position.y;
      if (o.isLineSegments) { if (v.light > .2 && gone < 350) { const q = v.light * (1 - gone / 350), ink = [150 * q + 20, 120 * q + 24, 90 * q + 40]; for (let i = 0; i < p.length; i += 6) line(see(p[i], p[i + 1] + up, p[i + 2]), see(p[i + 3], p[i + 4] + up, p[i + 5]), pack(ink), f); } continue; }
      const uv = o.geometry.attributes.uv?.array, col = o.geometry.attributes.color.array; if (!uv || !o.material.map) continue; s.pic = picture(o.material); s.power = (s.pic.shops ? glow.shop : glow.room).value * (1 - (.55 + .45 * day) * k);
      walls(p, uv, col, up, m, f, s, v, k, fog);
    }
  }
  // Ground: one sheet where it is flat, and a net of squares where there are mountains.
  const g = { kind: 2, r: day * .96 + night * .27, g: day * .96 + night * .28, b: day * .96 + night * .33, ar: fog[0], ag: fog[1], ab: fog[2], near, far, power: v.light * .85, x: me.x, z: me.z, pave: pack(hex(v.pave[0])), paveGlow: pack(hex(v.pave[1])) };
  // The small squares end 200 m out. There they take the heights of the large squares, so that no gap shows between them.
  const cx = Math.round(me.x / 100) * 100, cz = Math.round(me.z / 100) * 100, flatOut = [g.r, g.g, g.b], level = (X, Z) => { const x0 = Math.floor(X / 100) * 100, z0 = Math.floor(Z / 100) * 100, s = (X - x0) / 100, t = (Z - z0) / 100; return s && Math.abs(Z - cz) === 200 ? v.land(x0, Z) * (1 - s) + v.land(x0 + 100, Z) * s : t && Math.abs(X - cx) === 200 ? v.land(X, z0) * (1 - t) + v.land(X, z0 + 100) * t : v.land(X, Z); };
  const quad = (a, b, c, d) => { const hs = [[a, b], [c, b], [c, d], [a, d]].map(q => level(...q)), at = [[a, b], [c, b], [c, d], [a, d]].map(([X, Z], i) => see(X, hs[i], Z, X - me.x, Z - me.z)), sx = (hs[0] + hs[3] - hs[1] - hs[2]) / 2 / (c - a), sz = (hs[0] + hs[1] - hs[2] - hs[3]) / 2 / (d - b), k = 1 + Math.max(-.4, Math.min(.35, (sx * (v.sun.x * day + .3 * night) + sz * (v.sun.z * day + .3 * night)) * .9 / Math.hypot(sx, 1, sz))); [g.r, g.g, g.b] = flatOut.map(q => q * k); g.power = v.light * .85 * k; for (const t of [[0, 1, 3], [1, 2, 3]]) { const p = t.map(i => at[i]); if (p.every(q => q[2] > -NEAR) || p.every(q => q[0] > -q[2] * wide + 1) || p.every(q => q[0] < q[2] * wide - 1)) continue; fill(project(p, f), g); } };
  if (!world.hilly) { const y = v.land(me.x, me.z), p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => see(me.x + a * 5000, y, me.z + b * 5000, a * 5000, b * 5000)); fill(project(p, f), g); }
  else { for (let j = -10; j < 10; j++) for (let i = -10; i < 10; i++) quad(cx + i * 20, cz + j * 20, cx + i * 20 + 20, cz + j * 20 + 20); for (let j = -30; j < 30; j++) for (let i = -30; i < 30; i++) if (i < -2 || i > 1 || j < -2 || j > 1) quad(cx + i * 100, cz + j * 100, cx + i * 100 + 100, cz + j * 100 + 100); }

  // Clouds, where the picture is still empty. The same rules as for the sky in app.js.
  overcast(v, m, f); const { tile } = v.clouds, n = Math.sqrt(tile.length);
  // Trees: a trunk and a round crown that always face the camera.
  for (const [a, y, c, tall] of world.trees) {
    if (Math.abs(a - eye.x) > 900 || Math.abs(c - eye.z) > 900) continue; const p = see(a, y + tall * .62, c); if (p[2] > -2) continue; const z = -1 / p[2], R = tall * .4 * z * f, sx = W / 2 + p[0] * z * f, sy = H / 2 - p[1] * z * f; if (sx + R < 0 || sx - R > W || sy - R > T1 || sy + 2 * R < T0) continue;
    const k = Math.max(0, Math.min(1, (-p[2] - near) / (far - near))), tone = .85 + .3 * (Math.abs(a * 7.3 + c * 3.1) % 1), mix = (q, t, i, n) => fogged(q * tone * t * (day + night * .32) + n * v.light, k, fog[i]);
    if (R > 2) { const q = pack([mix(105, 1, 0, 8), mix(82, 1, 1, 10), mix(60, 1, 2, 8)]), e = Math.max(.6, R * .1); for (let Y = Math.max(T0, sy | 0), end = Math.min(T1 - 1, sy + R * 1.55); Y <= end; Y++) for (let X = Math.max(0, Math.ceil(sx - e)); X <= Math.min(W - 1, sx + e); X++) if (z > deep[Y * W + X]) { deep[Y * W + X] = z; out[Y * W + X] = q; } }
    const shade = [0, 1, 2, 3].map(i => { const t = .72 + i * .16; return pack([mix(74, t, 0, 6 + i * 5), mix(124, t, 1, 46 + i * 22), mix(58, t, 2, 22 + i * 12)]); }), r = Math.max(.7, R);
    for (let Y = Math.max(T0, Math.ceil(sy - r)), end = Math.min(T1 - 1, sy + r); Y <= end; Y++) { const v1 = (Y - sy) / r, half = Math.sqrt(Math.max(0, 1 - v1 * v1)) * r; for (let X = Math.max(0, Math.ceil(sx - half)), e = Math.min(W - 1, sx + half); X <= e; X++) { const o = Y * W + X; if (z <= deep[o]) continue; const u1 = (X - sx) / r, leaf = Math.sin(u1 * 9 + a) * Math.sin(v1 * 9 + c) * .35; if (r > 5 && u1 * u1 + v1 * v1 > .86 + leaf * .5) continue; deep[o] = z; out[o] = shade[Math.max(0, Math.min(3, (1.7 - v1 * 1.5 - u1 * .5 + leaf * 2) | 0))]; } }
  }
  // Street lamps
  for (const [a, y, c] of world.posts) {
    const d = Math.hypot(a - eye.x, c - eye.z); if (d > 450) continue; if (d < 160) line(see(a, y, c), see(a, y + 7.6, c), pack([60 * day + 40, 64 * day + 42, 70 * day + 48]), f);
    const p = see(a, y + 7.6, c); if (v.light < .1 || p[2] > -1) continue; const z = -1 / p[2], r = Math.max(.8, .45 * z * f), sx = W / 2 + p[0] * z * f, sy = H / 2 - p[1] * z * f, q = pack([255, 200 + 30 * v.light, 140]); for (let Y = Math.max(T0, Math.ceil(sy - r)); Y <= Math.min(T1 - 1, sy + r); Y++) for (let X = Math.max(0, Math.ceil(sx - r)); X <= Math.min(W - 1, sx + r); X++) if ((X - sx) ** 2 + (Y - sy) ** 2 <= r * r && z > deep[Y * W + X]) { deep[Y * W + X] = z; out[Y * W + X] = q; }
  }
  // Bus stops
  for (const q of world.stops) {
    if (Math.hypot(q.x - eye.x, q.z - eye.z) > 350) continue; const c = see(q.x, q.y + 1.5, q.z); if (c[2] > 4 || Math.abs(c[0]) > -c[2] * wide + 8 || Math.abs(c[1]) > -c[2] * tall + 8) continue;
    for (const lit of [false, true]) {
      const { pos: p, col } = shapes[+q.hut][+lit], at = i => see(q.x + p[i] * q.v + p[i + 2] * q.u, q.y + p[i + 1], q.z - p[i] * q.u + p[i + 2] * q.v);
      for (let i = 0; i < p.length; i += 9) {
        const [a, b, c, d, e, g, m, n, o] = p.slice(i, i + 9), nx = (e - b) * (o - c) - (g - c) * (n - b), ny = (g - c) * (m - a) - (d - a) * (o - c), nz = (d - a) * (n - b) - (e - b) * (m - a), L = Math.hypot(nx, ny, nz), X = nx * q.v + nz * q.u, Z = nz * q.v - nx * q.u;
        const t = lit ? 255 : 255 * (day * (.62 + .42 * Math.max(0, (X * v.sun.x + ny * v.sun.y + Z * v.sun.z) / L)) + night * .4), solid = pack([col[i] * t, col[i + 1] * t, col[i + 2] * t]), k = project([at(i), at(i + 3), at(i + 6)], f); if (k) fill(k, { kind: 1, solid });
      }
    }
  }
  // Low clouds, farthest first. They thin out where they touch something, so no hard edge shows.
  const srgb = c => c.map(q => 255 * q ** (1 / 2.2)), top = srgb(v.low.white), under = srgb(v.low.under), all = v.low.puffs.map(q => [see(q.x, q.y, q.z), q, stance(q, eye)]).filter(([p, q]) => p[2] < q.r * 1.5).sort((a, b) => b[2].dist - a[2].dist);
  for (const [p, q, { across, up, rise, away, tall: high, dist }] of all) {
    const a = q.a * .7 * soft((dist - 40) / 110); if (a < .01) continue; const rx = q.r * 1.45, ry = q.r * high;
    // The sight line through a pixel meets the puff at u, b. A, B and N are its directions across, up and away, seen from the camera.
    const [A, B] = [across, up].map(w => [m[0] * w[0] + m[4] * w[1] + m[8] * w[2], m[1] * w[0] + m[5] * w[1] + m[9] * w[2], m[2] * w[0] + m[6] * w[1] + m[10] * w[2]]), N = p.slice(0, 3).map(c => c / dist);
    let x0 = 0, x1 = W - 1, y0 = T0, y1 = T1 - 1; const at = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => [0, 1, 2].map(i => p[i] + A[i] * s * rx + B[i] * t * ry)); if (at.every(c => c[2] < -5)) { const xs = at.map(c => W / 2 - c[0] / c[2] * f), ys = at.map(c => H / 2 + c[1] / c[2] * f); x0 = Math.max(0, Math.ceil(Math.min(...xs))); x1 = Math.min(x1, Math.max(...xs)); y0 = Math.max(T0, Math.ceil(Math.min(...ys))); y1 = Math.min(y1, Math.max(...ys)); }
    puff(x0, x1, y0, y1, f, N, A.map(c => c * dist / rx), B.map(c => c * dist / ry), dist, q.r, a, tile, n, [(q.seed * 7.3 + 9) * n, (q.seed * 3.7 + 9) * n], across, rise, away, top, under);
  }
  const icons = []; if (v.above) for (const q of world.stops) { const p = see(q.x, q.y + 13, q.z), z = -1 / p[2], r = 18 * z * f, sx = W / 2 + p[0] * z * f | 0, sy = H / 2 - p[1] * z * f | 0; if (p[2] < -1 && r > 5 && sx >= 0 && sy >= T0 && sx < W && sy < T1 && z > deep[sy * W + sx]) icons.push([sx - r / 2, sy - r / 2, r]); }
  const a = v.yaw * Math.PI / 180, y = v.land(me.x, me.z) + 3, pin = v.pin ? clip([[9, 0], [7, 2.5], [2, Math.PI], [7, -2.5]].map(([r, q]) => see(me.x + Math.sin(a + q) * r, y, me.z - Math.cos(a + q) * r))).map(([a, b, c]) => [w / 2 - a / c * f, h / 2 + b / c * f]) : [];
  return { icons, pin };
}
// Puts finished rows on the page's canvas, each { top, rows, over }, and the icons and the arrow over them. The canvas takes a new size only here, or it would be empty until then.
function put(x, w, h, icon, bands) {
  const c = x.canvas; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  for (const { top, rows } of bands) x.putImageData(new ImageData(new Uint8ClampedArray(rows.buffer, rows.byteOffset, rows.byteLength), w), 0, top);
  for (const { over } of bands) for (const [a, b, r] of over.icons) x.drawImage(icon, a, b, r, r);
  const { pin } = bands[0].over; if (pin.length > 2) { x.beginPath(); for (const p of pin) x.lineTo(...p); x.closePath(); x.fillStyle = '#e5383b'; x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 1.5; x.stroke(); }
}
export function paint(x, w, h, v) { for (const q of maps) if (!q.walk || !v.above) chart(q, v.world, v.me, v.pave); const over = draw(w, h, v); put(x, w, h, v.icon, [{ top: 0, rows: out, over }]); }
// Cuts h rows into bands that should take equally long, from the bands before and the milliseconds they took.
export function share(cuts, took, h) {
  const n = took.length, all = took.reduce((a, b) => a + b, 0) || 1, next = [0]; let k = 0, sum = 0;
  for (let i = 1; i < n; i++) { const want = all * i / n; while (k < n - 1 && sum + took[k] < want) sum += took[k++]; const at = cuts[k] + (cuts[k + 1] - cuts[k]) * Math.min(1, (want - sum) / (took[k] || 1)); next.push(Math.max(next[i - 1] + 1, Math.min(h - n + i, Math.round((at + cuts[i]) / 2)))); }
  return [...next, h];
}

/* One processor core is too slow for full sharpness while the view moves. So workers draw one band of rows each, and one more draws the ground from above.
   Each keeps its own copy of the world, and only what is new is sent. Memory cannot be shared, because that would shut out Google's frames.
   fresh() is called when the ground has a new picture. Returns null where the browser has no such workers. */
export function crew(tile, fresh) {
  if (!globalThis.Worker || !globalThis.OffscreenCanvas) return null; const team = { busy: false, dead: false, draw: null }, n = Math.max(1, Math.min(6, (navigator.hardwareConcurrency || 4) >> 1)), all = [];
  const fail = e => { console.warn('No drawing workers', e.message || e); team.dead = true; team.busy = false; for (const w of all) w.terminate(); fresh(); };
  try { for (let i = 0; i <= n; i++) { const w = new Worker(new URL('./flat.js', import.meta.url), { type: 'module' }); w.onerror = w.onmessageerror = fail; all.push(w); } } catch (e) { fail(e); return null; }
  const [mapper, ...painters] = all, tell = m => { for (const p of painters) p.postMessage(m); }, known = new Map(), mats = new Map(); let cuts, high = 0, id = 0, count = 0, last = null, sent = '', flats = 0, lines = 0, job = null;
  for (const p of painters) { const { port1, port2 } = new MessageChannel(); mapper.postMessage({ port: port1 }, [port1]); p.postMessage({ port: port2, tile }, [port2]); }
  mapper.onmessage = () => fresh();
  painters.forEach((p, i) => { p.onmessage = ({ data }) => {
    job.bands[i] = data; if (--job.left) return; const { x, w, h, icon, bands, done } = job; job = null; team.busy = false; cuts = share(cuts, bands.map(b => b.took), h); seen.blinks = bands.some(b => b.blinks); put(x, w, h, icon, bands); done();
  }; });
  const news = v => {
    const w = v.world; if (w !== last) { last = w; id++; sent = ''; flats = lines = 0; }
    if (w.flats.length !== flats || w.lines.length !== lines) { mapper.postMessage({ id, pave: v.pave, flats: w.flats.slice(flats), lines: w.lines.slice(lines).map(l => ({ pts: [...l], wide: l.wide })) }); flats = w.flats.length; lines = w.lines.length; }
    const now = [id, w.busy, w.hilly, flats, w.trees.length, w.posts.length, w.stops.length].join(); if (now !== sent) { sent = now; tell({ world: { id, hilly: w.hilly, trees: w.trees, posts: w.posts, stops: w.stops }, H: w.H }); }
    const add = [], here = new Set(v.site), gone = []; for (const [b, k] of known) if (!here.has(b) || k.meshes !== b.meshes) { gone.push(k.n); known.delete(b); }
    for (const b of v.site) {
      if (!b.meshes?.length || known.has(b)) continue; const n = count++; known.set(b, { n, meshes: b.meshes });
      const meshes = b.meshes.map(o => { const { position, uv, color } = o.geometry.attributes, m = o.material; if (!o.isLineSegments && m.map && !mats.has(m)) { mats.set(m, mats.size); tell({ mat: mats.get(m), pic: picture(m) }); } return { isLineSegments: !!o.isLineSegments, position: { y: o.position.y }, mat: mats.get(m), geometry: { attributes: { position: { array: position.array }, uv: uv && { array: uv.array }, color: color && { array: color.array } } } }; });
      add.push([n, { x: b.x, y: b.y, z: b.z, r: b.r, height: b.height, seed: b.seed, group: b.group, meshes }]);
    }
    if (add.length || gone.length) tell({ add, gone });
  };
  // Starts a picture. done() is called when it is on the canvas.
  team.draw = (x, w, h, v, done) => {
    news(v); mapper.postMessage({ me: v.me, above: v.above }); if (high !== h) { high = h; cuts = Array.from({ length: n + 1 }, (_, i) => Math.round(h * i / n)); } team.busy = true; job = { x, w, h, icon: v.icon, done, bands: [], left: n };
    const { cam: { matrixWorldInverse: { elements }, fov, position: e }, sun, fog, tint, clouds: { a, b, edge }, low: { puffs, net, veil, white, under } } = v, rgb = ({ r, g, b }) => ({ r, g, b });
    const view = { cam: { matrixWorldInverse: { elements }, fov, position: { x: e.x, y: e.y, z: e.z } }, me: v.me, yaw: v.yaw, sun: { x: sun.x, y: sun.y, z: sun.z }, day: v.day, light: v.light, rooms: v.rooms, glow: v.glow, fog: { color: rgb(fog.color), near: fog.near, far: fog.far }, tint: rgb(tint), pave: v.pave, pin: v.pin, above: v.above, clouds: { a, b, edge }, low: { puffs, net, veil, white, under } };
    painters.forEach((p, i) => p.postMessage({ view, w, h, top: cuts[i], end: cuts[i + 1] }));
  };
  return team;
}
// The worker's side of crew().
if (typeof WorkerGlobalScope !== 'undefined' && globalThis instanceof WorkerGlobalScope) {
  let world = null, tile, high; const ports = [], site = new Map(), mats = new Map(), charts = []; let spot, due = 0;
  // Draws one picture of the ground, the nearest that is out of date, and then looks where the visitor is by now.
  const survey = () => {
    due = 0; if (!world) return; const i = maps.findIndex(m => !(m.walk && spot.above) && chart(m, world, spot.me, world.pave)), m = maps[i]; if (!m) return;
    const { x, z, day, glow } = m; for (const p of ports) p.postMessage({ i, id: world.id, x, z, day, glow }); m.day = m.glow = null; postMessage(i); due ||= setTimeout(survey);
  };
  onmessage = ({ data: d }) => {
    // The one that draws the ground.
    if (d.port && !d.tile) return ports.push(d.port);
    if (d.flats) { if (world?.id !== d.id) world = { id: d.id, pave: d.pave, flats: [], lines: [] }; for (const f of d.flats) world.flats.push(f); for (const { pts, wide } of d.lines) world.lines.push(Object.assign(pts, { wide })); return; }
    if (d.me) { spot = d; due ||= setTimeout(survey); return; }
    // The ones that draw the view.
    if (d.port) { tile = d.tile; d.port.onmessage = ({ data }) => { charts[data.i] = data; }; return; }
    if (d.world) { ({ world, H: high } = d); return; }
    if (d.pic) { const m = { map: true }; kept.set(m, d.pic); mats.set(d.mat, m); return; }
    if (d.add) { for (const n of d.gone) site.delete(n); for (const [n, b] of d.add) { for (const o of b.meshes) o.material = mats.get(o.mat); site.set(n, b); } return; }
    const t = performance.now(), { view: v, w, h, top, end } = d; maps.forEach((m, i) => { const c = charts[i]; Object.assign(m, c?.id === world.id ? c : { x: NaN }); });
    const over = draw(w, h, { ...v, site: [...site.values()], world, land: (x, z) => ground(high, x, z), clouds: { ...v.clouds, tile } }, top, end), rows = out.slice(top * w, end * w); postMessage({ top, rows, over, blinks: seen.blinks, took: performance.now() - t }, [rows.buffer]);
  };
}
function line(a, b, ink, f) {
  if (a[2] > -NEAR && b[2] > -NEAR) return; if (a[2] > -NEAR) [a, b] = [b, a]; if (b[2] > -NEAR) { const t = (a[2] + NEAR) / (a[2] - b[2]); b = b.map((v, i) => a[i] + (v - a[i]) * t); }
  const p = -1 / a[2], q = -1 / b[2]; let x = W / 2 + a[0] * p * f, y = H / 2 - a[1] * p * f, X = W / 2 + b[0] * q * f, Y = H / 2 - b[1] * q * f; const n = Math.ceil(Math.max(Math.abs(X - x), Math.abs(Y - y))) || 1; if (n > 20000 || Math.max(x, X) < 0 || Math.min(x, X) > W || Math.max(y, Y) < 0 || Math.min(y, Y) > H) return;
  for (let i = 0; i <= n; i++) { const t = i / n, u = x + (X - x) * t | 0, v = y + (Y - y) * t | 0; if (u < 0 || v < T0 || u >= W || v >= T1) continue; const o = v * W + u, z = (p + (q - p) * t) * 1.004; if (z > deep[o]) { deep[o] = z; out[o] = ink; } }
}
