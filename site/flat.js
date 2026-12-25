// 3D site for browsers without WebGL. The processor draws the same buildings, trees and ground into a picture with a depth
// value per pixel, so that what is behind something stays hidden.
// shortcut: there are no shadows here. They need WebGL.
import { posts, stopShape } from './street.js';
import { rnd, light } from './rooms.js';
import { SIDE, NET, stance } from './sky.js';
export const seen = { blinks: false };
const NEAR = .15, hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), pack = ([r, g, b]) => 0xff000000 | Math.min(255, b) << 16 | Math.min(255, g) << 8 | Math.min(255, r);
// Cuts a camera-space polygon at the near plane, so that nothing behind the camera is drawn. Points may carry more values after x, y, z.
export function clip(p) {
  const out = []; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], u = -a[2] - NEAR, v = -b[2] - NEAR; if (u >= 0) out.push(a); if (u * v < 0) { const t = u / (u - v); out.push(a.map((q, k) => q + (b[k] - q) * t)); } }
  return out;
}
let W = 0, H = 0, out, deep, image, view = globalThis.document?.createElement('canvas'), vx = view?.getContext('2d');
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
function enter(b, v, far) {
  for (const k of ['minute', 'pace', 'blink']) clock[k] = v.glow[k].value; if (far) clock.blink = 0;
  house = b; glow = v.glow; rx = NaN; const o = b.seed * 991, mix = (p, q, t) => p.map((c, i) => c + (q[i] - c) * t), s = rnd(o, 3, 5); tones = { own: o, white: mix([.9, .96, 1], [1, .93, .8], s), yellow: mix([1, .85, .42], [1, .68, .16], rnd(o, 7, 11)), part: .25 + .5 * rnd(o, 13, 2), rooms: v.rooms.map(c => mix([.78, .9, 1], [1, .86, .74], s).map((q, i) => q * c[i])) };
}
function look(x, y) {
  rx = x; ry = y; const office = house.group < 8, { on, h, k } = light(x, y, tones.own, house.group, clock); if (on > 0 && on < 1) seen.blinks = true;
  const c = office || glow.day.value ? k >= tones.part ? tones.yellow : tones.white : tones.rooms[k < .3 ? 0 : k < .5 ? 1 : k < .82 ? 2 : 3]; for (let i = 0; i < 3; i++) room[i] = on * c[i] * (.65 + .35 * h);
}

/* The ground is seen from above in pictures: a sharp one around the visitor and wide ones for further away. Each has what shines at night in a second picture. */
const shapes = [false, true].map(hut => [false, true].map(lit => stopShape(hut, lit))), maps = [{ n: 1600, res: .3, step: 60 }, { n: 2048, res: 1.5, step: 300 }, { n: 512, res: 6, step: 300 }];
function chart(m, w, me, pave, reach) {
  if (m.world === w && m.count === w.flats.length && Math.hypot(me.x - m.x, me.z - m.z) < m.step) return;
  Object.assign(m, { world: w, count: w.flats.length, x: me.x, z: me.z }); const R = m.n * m.res / 2, c = m.c ??= [0, 1].map(() => { const q = document.createElement('canvas'); q.width = q.height = m.n; return q.getContext('2d', { willReadFrequently: true }); });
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
  [m.day, m.glow] = c.map(x => new Uint32Array(x.getImageData(0, 0, m.n, m.n).data.buffer));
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
  let lo = Infinity, hi = -Infinity, k = 1, best = 0, den = 0; for (let i = 0; i < n; i++) { if (Y[i] < lo) lo = Y[i]; if (Y[i] > hi) hi = Y[i]; }
  if (hi < 0 || lo > H) return; for (let i = 1; i < n - 1; i++) { const d = (X[i] - X[0]) * (Y[i + 1] - Y[0]) - (X[i + 1] - X[0]) * (Y[i] - Y[0]); if (Math.abs(d) > best) { best = Math.abs(d); den = d; k = i; } } if (best < 1e-3) return;
  const x1 = X[k] - X[0], y1 = Y[k] - Y[0], x2 = X[k + 1] - X[0], y2 = Y[k + 1] - Y[0], dx = A => ((A[k] - A[0]) * y2 - (A[k + 1] - A[0]) * y1) / den, dy = A => ((A[k + 1] - A[0]) * x1 - (A[k] - A[0]) * x2) / den;
  const zx = dx(Z), zy = dy(Z), ux = dx(U), uy = dy(U), vx = dx(V), vy = dy(V), { kind, r, g, b, ar, ag, ab, pic, power } = s, levels = pic?.levels, last = levels?.length - 1, wide0 = levels?.[0].w, high0 = levels?.[0].h; let fine = 0, small = 1, even = 0;
  for (let y = Math.max(0, Math.ceil(lo - .5)), end = Math.min(H - 1, Math.ceil(hi - .5) - 1); y <= end; y++) {
    const c = y + .5; let xl = Infinity, xr = -Infinity;
    for (let i = 0; i < n; i++) { const j = i + 1 < n ? i + 1 : 0; if (Y[i] <= c !== Y[j] <= c) { const q = X[i] + (X[j] - X[i]) * (c - Y[i]) / (Y[j] - Y[i]); if (q < xl) xl = q; if (q > xr) xr = q; } }
    const from = Math.max(0, Math.ceil(xl - .5)), to = Math.min(W - 1, Math.ceil(xr - .5) - 1), ex = from + .5 - X[0], ey = c - Y[0]; let z = Z[0] + ex * zx + ey * zy, u = U[0] + ex * ux + ey * uy, v = V[0] + ex * vx + ey * vy;
    for (let o = y * W + from, stop = y * W + to; o <= stop; o++, z += zx, u += ux, v += vx) {
      if (z <= deep[o]) continue; deep[o] = z; if (kind === 1) { out[o] = s.solid; continue; }
      const d = 1 / z, a = u * d, e = v * d;
      if (kind === 0) {
        // How many dots of the picture a pixel spans decides which size of it is used. Slanted walls need smaller ones, or lines shimmer over them.
        // Rooms only a few pixels wide would sparkle, and be missed in the coarser pictures while something moves. By day their light fades, at night they all take the mean light of the house.
        if (!(o - from & 7) || o === y * W + from) { const p = Math.max(Math.abs(ux - a * zx), Math.abs(uy - a * zy)) * wide0, q = Math.max(Math.abs(vx - e * zx), Math.abs(vy - e * zy)) * high0; fine = (p > q ? p * .75 + q * .25 : q * .75 + p * .25) * d * 1.1; const wide = 128 / fine; small = 1 - s.day * Math.max(0, Math.min(1, (10 - wide / s.scale) / 6)); even = Math.max(0, Math.min(1, (4 - wide) / 2.5)); }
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
        out[o] = 0xff000000 | (B > 255 ? 255 : B) << 16 | (G > 255 ? 255 : G) << 8 | (R > 255 ? 255 : R);
      } else {
        let m = maps[d < 280 ? 0 : d < 700 ? 1 : 2], i, j, q = s.pave, l = s.paveGlow;
        for (;;) { i = Math.floor((a - m.x + s.x) / m.res + m.n / 2); j = Math.floor((e - m.z + s.z) / m.res + m.n / 2); if (i >= 0 && j >= 0 && i < m.n && j < m.n) { const t = j * m.n + i; q = m.day[t]; l = m.glow[t];
          // Close by, edges are blended, so that they do not look like steps.
          if (d < 45 && m === maps[0]) { const A = (a - m.x + s.x) / m.res + m.n / 2 - i - .5, B = (e - m.z + s.z) / m.res + m.n / 2 - j - .5, h = t + (A < 0 ? -1 : 1), k = t + (B < 0 ? -m.n : m.n), c = h + k - t; if (k >= 0 && c >= 0 && c < m.n * m.n && k < m.n * m.n && (m.day[h] !== q || m.day[k] !== q || m.day[c] !== q || m.glow[h] !== l || m.glow[k] !== l)) { const p = Math.abs(A), w = Math.abs(B); q = blend(blend(q, m.day[h], p), blend(m.day[k], m.day[c], p), w); l = blend(blend(l, m.glow[h], p), blend(m.glow[k], m.glow[c], p), w); } }
          break; } if (m === maps[0]) m = maps[1]; else break; }
        let R = (q & 255) * r + (l & 255) * power, G = (q >> 8 & 255) * g + (l >> 8 & 255) * power, B = (q >> 16 & 255) * b + (l >> 16 & 255) * power;
        if (d > s.near) { const k = Math.min(1, (d - s.near) / (s.far - s.near)); R += (ar - R) * k; G += (ag - G) * k; B += (ab - B) * k; }
        out[o] = 0xff000000 | (B > 255 ? 255 : B) << 16 | (G > 255 ? 255 : G) << 8 | (R > 255 ? 255 : R);
      }
    }
  }
}
// The mean light of 64 rooms of this house.
function mean() {
  if (tones.mean) return tones.mean; const x = rx, y = ry, sum = [0, 0, 0]; for (let i = 0; i < 64; i++) { look(i & 7, i >> 3); for (let k = 0; k < 3; k++) sum[k] += room[k] / 64; } look(x, y); return tones.mean = sum;
}

// v: { cam, site, world, land, me, yaw, sun, day 0…1, light 0…1, rooms, glow, fog, tint, pave, pin, above, icon, clouds: { tile, a, b, edge }, low: { puffs, net, veil, white, under } }; scale: how sharp, 1 is full.
export function paint(x, w, h, v, scale = 1) {
  const nw = Math.max(2, Math.round(w * scale)), nh = Math.max(2, Math.round(h * scale)); if (nw !== W || nh !== H) { W = nw; H = nh; view.width = W; view.height = H; image = vx.createImageData(W, H); out = new Uint32Array(image.data.buffer); deep = new Float32Array(W * H); }
  const { cam, me, world, day } = v, m = cam.matrixWorldInverse.elements, f = H / 2 / Math.tan(cam.fov * Math.PI / 360), eye = cam.position, night = 1 - day, warm = .1 * v.light, fog = [v.fog.color.r, v.fog.color.g, v.fog.color.b].map(c => 255 * c ** (1 / 2.2)), { near, far } = v.fog;
  seen.blinks = false; for (const q of maps) chart(q, world, me, v.pave); deep.fill(0);
  const see = (a, b, c, u = 0, t = 0) => [m[0] * a + m[4] * b + m[8] * c + m[12], m[1] * a + m[5] * b + m[9] * c + m[13], m[2] * a + m[6] * b + m[10] * c + m[14], u, t];
  const put = p => { const n = p.length; if (n < 3) return 0; for (let i = 0; i < n; i++) { const q = p[i], z = -1 / q[2]; X[i] = W / 2 + q[0] * z * f; Y[i] = H / 2 - q[1] * z * f; Z[i] = z; U[i] = q[3] * z; V[i] = q[4] * z; } return n; };
  // Sky: lighter at the horizon. Below it lies the haze that the ground fades into.
  const pitch = Math.asin(Math.max(-1, Math.min(1, -m[6]))), hi = [93, 155, 220].map((c, i) => c * [v.tint.r, v.tint.g, v.tint.b][i] ** (1 / 2.2));
  for (let y = 0; y < H; y++) { const k = Math.max(0, Math.min(1, Math.sin(pitch + Math.atan((H / 2 - y) / f)) * 1.6)); out.fill(pack(fog.map((c, i) => fogged(c, k, hi[i]))), y * W, y * W + W); }

  // Buildings, nearest first, so that hidden pixels cost little.
  const wide = W / 2 / f, tall = H / 2 / f, s = { kind: 0, day, scale }, order = v.site.map(b => [Math.hypot(b.x - eye.x, b.z - eye.z), b]).sort((a, b) => a[0] - b[0]);
  for (const [gone, b] of order) {
    const R = Math.hypot(b.r, b.height / 2) + 3, c = see(b.x, b.y + b.height / 2, b.z); if (c[2] > R || Math.abs(c[0]) > -c[2] * wide + R * (1 + wide) || Math.abs(c[1]) > -c[2] * tall + R * (1 + tall)) continue;
    const k = Math.max(0, Math.min(1, (gone - near) / (far - near)));
    enter(b, v, gone > 400); for (const o of b.meshes || []) {
      const p = o.geometry.attributes.position.array, up = o.position.y;
      if (o.isLineSegments) { if (v.light > .2 && gone < 350) { const q = v.light * (1 - gone / 350), ink = [150 * q + 20, 120 * q + 24, 90 * q + 40]; for (let i = 0; i < p.length; i += 6) line(see(p[i], p[i + 1] + up, p[i + 2]), see(p[i + 3], p[i + 4] + up, p[i + 5]), pack(ink), f); } continue; }
      const uv = o.geometry.attributes.uv?.array, col = o.geometry.attributes.color.array; if (!uv || !o.material.map) continue; s.pic = picture(o.material); s.power = (s.pic.shops ? glow.shop : glow.room).value * (1 - (.55 + .45 * day) * k);
      for (let i = 0; i < p.length; i += 9) {
        const j = i / 3 * 2, a = see(p[i], p[i + 1] + up, p[i + 2], uv[j], uv[j + 1]), d = see(p[i + 3], p[i + 4] + up, p[i + 5], uv[j + 2], uv[j + 3]), e = see(p[i + 6], p[i + 7] + up, p[i + 8], uv[j + 4], uv[j + 5]);
        const n = a[2] < -NEAR && d[2] < -NEAR && e[2] < -NEAR ? put([a, d, e]) : put(clip([a, d, e])); if (!n) continue;
        const q = p[i + 3] - p[i], q1 = p[i + 4] - p[i + 1], q2 = p[i + 5] - p[i + 2], t = p[i + 6] - p[i], t1 = p[i + 7] - p[i + 1], t2 = p[i + 8] - p[i + 2]; let nx = q1 * t2 - q2 * t1, ny = q2 * t - q * t2, nz = q * t1 - q1 * t; const L = Math.hypot(nx, ny, nz) || 1, side = nx * (eye.x - p[i]) + ny * (eye.y - p[i + 1] - up) + nz * (eye.z - p[i + 2]) < 0 ? -1 : 1;
        const sun = Math.max(0, (nx * v.sun.x + ny * v.sun.y + nz * v.sun.z) / L * side), lit = day * (.62 + .42 * sun), z = 1 - k; s.r = z * col[i] ** .4545 * (lit + night * .3 + warm); s.g = z * col[i + 1] ** .4545 * (lit + night * .33 + warm * .8); s.b = z * col[i + 2] ** .4545 * (lit + night * .42 + warm * .5); s.ar = fog[0] * k; s.ag = fog[1] * k; s.ab = fog[2] * k;
        fill(n, s);
      }
    }
  }
  // Ground: one sheet where it is flat, and a net of squares where there are mountains.
  const g = { kind: 2, r: day * .96 + night * .27, g: day * .96 + night * .28, b: day * .96 + night * .33, ar: fog[0], ag: fog[1], ab: fog[2], near, far, power: v.light * .85, x: me.x, z: me.z, pave: pack(hex(v.pave[0])), paveGlow: pack(hex(v.pave[1])) };
  // The small squares end 200 m out. There they take the heights of the large squares, so that no gap shows between them.
  const cx = Math.round(me.x / 100) * 100, cz = Math.round(me.z / 100) * 100, flatOut = [g.r, g.g, g.b], level = (X, Z) => { const x0 = Math.floor(X / 100) * 100, z0 = Math.floor(Z / 100) * 100, s = (X - x0) / 100, t = (Z - z0) / 100; return s && Math.abs(Z - cz) === 200 ? v.land(x0, Z) * (1 - s) + v.land(x0 + 100, Z) * s : t && Math.abs(X - cx) === 200 ? v.land(X, z0) * (1 - t) + v.land(X, z0 + 100) * t : v.land(X, Z); };
  const quad = (a, b, c, d) => { const hs = [[a, b], [c, b], [c, d], [a, d]].map(q => level(...q)), at = [[a, b], [c, b], [c, d], [a, d]].map(([X, Z], i) => see(X, hs[i], Z, X - me.x, Z - me.z)), sx = (hs[0] + hs[3] - hs[1] - hs[2]) / 2 / (c - a), sz = (hs[0] + hs[1] - hs[2] - hs[3]) / 2 / (d - b), k = 1 + Math.max(-.4, Math.min(.35, (sx * (v.sun.x * day + .3 * night) + sz * (v.sun.z * day + .3 * night)) * .9 / Math.hypot(sx, 1, sz))); [g.r, g.g, g.b] = flatOut.map(q => q * k); g.power = v.light * .85 * k; for (const t of [[0, 1, 3], [1, 2, 3]]) { const p = t.map(i => at[i]); if (p.every(q => q[2] > -NEAR) || p.every(q => q[0] > -q[2] * wide + 1) || p.every(q => q[0] < q[2] * wide - 1)) continue; fill(put(clip(p)), g); } };
  if (!world.hilly) { const y = v.land(me.x, me.z), p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => see(me.x + a * 5000, y, me.z + b * 5000, a * 5000, b * 5000)); fill(put(clip(p)), g); }
  else { for (let j = -10; j < 10; j++) for (let i = -10; i < 10; i++) quad(cx + i * 20, cz + j * 20, cx + i * 20 + 20, cz + j * 20 + 20); for (let j = -30; j < 30; j++) for (let i = -30; i < 30; i++) if (i < -2 || i > 1 || j < -2 || j > 1) quad(cx + i * 100, cz + j * 100, cx + i * 100 + 100, cz + j * 100 + 100); }

  // Clouds, where the picture is still empty. The same rules as for the sky in app.js.
  const { tile, a: A, b: B, edge } = v.clouds, n = Math.sqrt(tile.length), white = [v.tint.r, v.tint.g, v.tint.b].map((c, i) => Math.max(255 * c ** (1 / 2.2), [56, 60, 74][i])), at = (a, b) => { a = (a - Math.floor(a)) * n; b = (b - Math.floor(b)) * n; const i = a | 0, j = (b | 0) * n, s = a - i, t = b - (b | 0), I = i + 1 & n - 1, J = j + n & n * n - 1; return (tile[j + i] * (1 - s) + tile[j + I] * s) * (1 - t) + (tile[J + i] * (1 - s) + tile[J + I] * s) * t; }, soft = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
  const { net, veil } = v.low; for (let y = 0; y < H; y++) for (let x = 0, o = y * W, b = (H / 2 - y) / f; x < W; x++, o++) {
    const a = (x - W / 2) / f; if (deep[o]) {
      // Shade of the low clouds by day and light thrown back from them at night: the same rules as VEIL in sky.js.
      const d = 1 / deep[o]; if (d > 700) continue; const below = Math.max(0, veil.top - eye.y - (m[4] * a + m[5] * b - m[6]) * d), X = (eye.x + (m[0] * a + m[1] * b - m[2]) * d + veil.slant[0] * below - veil.corner[0]) * NET / SIDE - .5, Z = (eye.z + (m[8] * a + m[9] * b - m[10]) * d + veil.slant[1] * below - veil.corner[1]) * NET / SIDE - .5; if (X < 0 || Z < 0 || X >= NET - 1 || Z >= NET - 1) continue;
      const i = (Z | 0) * NET + (X | 0), s = X % 1, t = Z % 1, q = (net[i] * (1 - s) + net[i + 1] * s) * (1 - t) + (net[i + NET] * (1 - s) + net[i + NET + 1] * s) * t; if (q < 1) continue; const e = soft((q / 255 - veil.lo) / (veil.hi - veil.lo)); if (!e) continue;
      const clean = 1 - Math.max(0, Math.min(1, (d - near) / (far - near))), dark = 1 - veil.sun * .62 * e * clean, back = veil.back * clean * e * Math.max(.25, 1 - below / 300) * 1.5, c = out[o], R = (c & 255) * (dark + back), G = (c >> 8 & 255) * (dark + back * .8), B = (c >> 16 & 255) * (dark + back * .55); out[o] = 0xff000000 | (B > 255 ? 255 : B) << 16 | (G > 255 ? 255 : G) << 8 | (R > 255 ? 255 : R); continue;
    }
    const l = Math.hypot(a, b, 1), dy = (m[4] * a + m[5] * b - m[6]) / l; if (dy < .02) continue; const q = 1 / (dy + .15) / l, X = (m[0] * a + m[1] * b - m[2]) * q, Z = (m[8] * a + m[9] * b - m[10]) * q;
    const d = soft(((at(X / 6 + A[0], Z / 6 + A[1]) * .68 + at(X / 2.3 + B[0], Z / 2.3 + B[1]) * .32) / 255 - edge + .05) / .25), k = d * .92 * soft((dy - .02) / .16); if (!k) continue; const s = 1 - .13 * d, c = out[o];
    out[o] = pack([fogged(c & 255, k, white[0] * s), fogged(c >> 8 & 255, k, white[1] * s), fogged(c >> 16 & 255, k, white[2] * s)]);
  }
  // Trees: a trunk and a round crown that always face the camera.
  for (const [a, y, c, tall] of world.trees) {
    if (Math.abs(a - eye.x) > 900 || Math.abs(c - eye.z) > 900) continue; const p = see(a, y + tall * .62, c); if (p[2] > -2) continue; const z = -1 / p[2], R = tall * .4 * z * f, sx = W / 2 + p[0] * z * f, sy = H / 2 - p[1] * z * f; if (sx + R < 0 || sx - R > W || sy - R > H || sy + 2 * R < 0) continue;
    const k = Math.max(0, Math.min(1, (-p[2] - near) / (far - near))), tone = .85 + .3 * (Math.abs(a * 7.3 + c * 3.1) % 1), mix = (q, t, i, n) => fogged(q * tone * t * (day + night * .32) + n * v.light, k, fog[i]);
    if (R > 2) { const q = pack([mix(105, 1, 0, 8), mix(82, 1, 1, 10), mix(60, 1, 2, 8)]), e = Math.max(.6, R * .1); for (let Y = Math.max(0, sy | 0), end = Math.min(H - 1, sy + R * 1.55); Y <= end; Y++) for (let X = Math.max(0, Math.ceil(sx - e)); X <= Math.min(W - 1, sx + e); X++) if (z > deep[Y * W + X]) { deep[Y * W + X] = z; out[Y * W + X] = q; } }
    const shade = [0, 1, 2, 3].map(i => { const t = .72 + i * .16; return pack([mix(74, t, 0, 6 + i * 5), mix(124, t, 1, 46 + i * 22), mix(58, t, 2, 22 + i * 12)]); }), r = Math.max(.7, R);
    for (let Y = Math.max(0, Math.ceil(sy - r)), end = Math.min(H - 1, sy + r); Y <= end; Y++) { const v1 = (Y - sy) / r, half = Math.sqrt(Math.max(0, 1 - v1 * v1)) * r; for (let X = Math.max(0, Math.ceil(sx - half)), e = Math.min(W - 1, sx + half); X <= e; X++) { const o = Y * W + X; if (z <= deep[o]) continue; const u1 = (X - sx) / r, leaf = Math.sin(u1 * 9 + a) * Math.sin(v1 * 9 + c) * .35; if (r > 5 && u1 * u1 + v1 * v1 > .86 + leaf * .5) continue; deep[o] = z; out[o] = shade[Math.max(0, Math.min(3, (1.7 - v1 * 1.5 - u1 * .5 + leaf * 2) | 0))]; } }
  }
  // Street lamps
  for (const [a, y, c] of world.posts) {
    const d = Math.hypot(a - eye.x, c - eye.z); if (d > 450) continue; if (d < 160) line(see(a, y, c), see(a, y + 7.6, c), pack([60 * day + 40, 64 * day + 42, 70 * day + 48]), f);
    const p = see(a, y + 7.6, c); if (v.light < .1 || p[2] > -1) continue; const z = -1 / p[2], r = Math.max(.8, .45 * z * f), sx = W / 2 + p[0] * z * f, sy = H / 2 - p[1] * z * f, q = pack([255, 200 + 30 * v.light, 140]); for (let Y = Math.max(0, Math.ceil(sy - r)); Y <= Math.min(H - 1, sy + r); Y++) for (let X = Math.max(0, Math.ceil(sx - r)); X <= Math.min(W - 1, sx + r); X++) if ((X - sx) ** 2 + (Y - sy) ** 2 <= r * r && z > deep[Y * W + X]) { deep[Y * W + X] = z; out[Y * W + X] = q; }
  }
  // Bus stops
  for (const q of world.stops) {
    if (Math.hypot(q.x - eye.x, q.z - eye.z) > 350) continue; const c = see(q.x, q.y + 1.5, q.z); if (c[2] > 4 || Math.abs(c[0]) > -c[2] * wide + 8 || Math.abs(c[1]) > -c[2] * tall + 8) continue;
    for (const lit of [false, true]) {
      const { pos: p, col } = shapes[+q.hut][+lit], at = i => see(q.x + p[i] * q.v + p[i + 2] * q.u, q.y + p[i + 1], q.z - p[i] * q.u + p[i + 2] * q.v);
      for (let i = 0; i < p.length; i += 9) {
        const [a, b, c, d, e, g, m, n, o] = p.slice(i, i + 9), nx = (e - b) * (o - c) - (g - c) * (n - b), ny = (g - c) * (m - a) - (d - a) * (o - c), nz = (d - a) * (n - b) - (e - b) * (m - a), L = Math.hypot(nx, ny, nz), X = nx * q.v + nz * q.u, Z = nz * q.v - nx * q.u;
        const t = lit ? 255 : 255 * (day * (.62 + .42 * Math.max(0, (X * v.sun.x + ny * v.sun.y + Z * v.sun.z) / L)) + night * .4), solid = pack([col[i] * t, col[i + 1] * t, col[i + 2] * t]), k = put(clip([at(i), at(i + 3), at(i + 6)])); if (k) fill(k, { kind: 1, solid });
      }
    }
  }
  // Low clouds, farthest first. They thin out where they touch something, so no hard edge shows.
  const srgb = c => c.map(q => 255 * q ** (1 / 2.2)), top = srgb(v.low.white), under = srgb(v.low.under), all = v.low.puffs.map(q => [see(q.x, q.y, q.z), q, stance(q, eye)]).filter(([p, q]) => p[2] < q.r * 1.5).sort((a, b) => b[2].dist - a[2].dist);
  for (const [p, q, { across, up, rise, away, tall: high, dist }] of all) {
    const a = q.a * .7 * soft((dist - 40) / 110); if (a < .01) continue; const rx = q.r * 1.45, ry = q.r * high;
    // The sight line through a pixel meets the puff at u, b. A, B and N are its directions across, up and away, seen from the camera.
    const [A, B] = [across, up].map(w => [m[0] * w[0] + m[4] * w[1] + m[8] * w[2], m[1] * w[0] + m[5] * w[1] + m[9] * w[2], m[2] * w[0] + m[6] * w[1] + m[10] * w[2]]), N = p.slice(0, 3).map(c => c / dist);
    let x0 = 0, x1 = W - 1, y0 = 0, y1 = H - 1; const at = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => [0, 1, 2].map(i => p[i] + A[i] * s * rx + B[i] * t * ry)); if (at.every(c => c[2] < -5)) { const xs = at.map(c => W / 2 - c[0] / c[2] * f), ys = at.map(c => H / 2 + c[1] / c[2] * f); x0 = Math.max(0, Math.ceil(Math.min(...xs))); x1 = Math.min(x1, Math.max(...xs)); y0 = Math.max(0, Math.ceil(Math.min(...ys))); y1 = Math.min(y1, Math.max(...ys)); }
    const su = (q.seed * 7.3 + 9) * n, sv = (q.seed * 3.7 + 9) * n, dn = N[0] / f, du = A[0] / f * dist / rx, dv = B[0] / f * dist / ry;
    for (let Y = y0; Y <= y1; Y++) { const t = (H / 2 - Y) / f, s = (x0 - W / 2) / f; let rn = s * N[0] + t * N[1] - N[2], ru = (s * A[0] + t * A[1] - A[2]) * dist / rx, rv = (s * B[0] + t * B[1] - B[2]) * dist / ry; for (let X = x0, o = Y * W + x0; X <= x1; X++, o++, rn += dn, ru += du, rv += dv) {
      const h = deep[o]; if (rn <= 0 || h * dist >= rn) continue; const u = ru / rn, b = rv / rn, g = u * u + b * b; if (g >= 1) continue; const w1 = Math.sqrt(1 - g), py = rise[1] * b - away[1] * w1, c = tile[((((across[2] * u + rise[2] * b - away[2] * w1) * .24 + py * .21) * n + sv | 0) & n - 1) * n + ((((across[0] * u + rise[0] * b - away[0] * w1) * .24 + py * .13) * n + su | 0) & n - 1)] / 255 - .5, e = Math.sqrt(g); let k = soft(((1 - e) * 1.25 + c * 1.5 * (1 - g) - .1) / .65) * a * (e > .8 ? soft((1 - e) * 5) : 1); if (h) k *= Math.min(1, (1 / h - dist / rn) / q.r); if (k < .01) continue;
      const l = Math.max(0, Math.min(1, .55 + py * .45 + c * .8)), w = out[o]; out[o] = 0xff000000 | fogged(w >> 16 & 255, k, fogged(under[2], l, top[2])) << 16 | fogged(w >> 8 & 255, k, fogged(under[1], l, top[1])) << 8 | fogged(w & 255, k, fogged(under[0], l, top[0]));
    } }
  }
  vx.putImageData(image, 0, 0); x.imageSmoothingEnabled = true; x.drawImage(view, 0, 0, w, h);
  if (v.above) for (const q of world.stops) { const p = see(q.x, q.y + 13, q.z), z = -1 / p[2], r = 18 * z * h / 2 / Math.tan(cam.fov * Math.PI / 360), sx = W / 2 + p[0] * z * f | 0, sy = H / 2 - p[1] * z * f | 0; if (p[2] < -1 && r > 5 && sx >= 0 && sy >= 0 && sx < W && sy < H && z > deep[sy * W + sx]) x.drawImage(v.icon, sx * w / W - r / 2, sy * h / H - r / 2, r, r); }
  if (v.pin) { const a = v.yaw * Math.PI / 180, y = v.land(me.x, me.z) + 3, p = clip([[9, 0], [7, 2.5], [2, Math.PI], [7, -2.5]].map(([r, q]) => see(me.x + Math.sin(a + q) * r, y, me.z - Math.cos(a + q) * r))), k = h / 2 / Math.tan(cam.fov * Math.PI / 360); if (p.length > 2) { x.beginPath(); for (const [a, b, c] of p) x.lineTo(w / 2 - a / c * k, h / 2 + b / c * k); x.closePath(); x.fillStyle = '#e5383b'; x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 1.5; x.stroke(); } }
}
function line(a, b, ink, f) {
  if (a[2] > -NEAR && b[2] > -NEAR) return; if (a[2] > -NEAR) [a, b] = [b, a]; if (b[2] > -NEAR) { const t = (a[2] + NEAR) / (a[2] - b[2]); b = b.map((v, i) => a[i] + (v - a[i]) * t); }
  const p = -1 / a[2], q = -1 / b[2]; let x = W / 2 + a[0] * p * f, y = H / 2 - a[1] * p * f, X = W / 2 + b[0] * q * f, Y = H / 2 - b[1] * q * f; const n = Math.ceil(Math.max(Math.abs(X - x), Math.abs(Y - y))) || 1; if (n > 20000 || Math.max(x, X) < 0 || Math.min(x, X) > W || Math.max(y, Y) < 0 || Math.min(y, Y) > H) return;
  for (let i = 0; i <= n; i++) { const t = i / n, u = x + (X - x) * t | 0, v = y + (Y - y) * t | 0; if (u < 0 || v < 0 || u >= W || v >= H) continue; const o = v * W + u, z = (p + (q - p) * t) * 1.004; if (z > deep[o]) { deep[o] = z; out[o] = ink; } }
}
