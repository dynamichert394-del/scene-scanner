// Ground heights, sun position and local time: no DOM, no network. Units are metres, x is east, y is up, z is south.
const rad = Math.PI / 180;

/* Ground without buildings. The satellite heights (SRTM) used outside surveyed countries count many city roofs as ground, so there heights under mapped buildings are not used:
   the ground there is filled in from the open ground around it, like a sheet stretched between its edges. */
// Runs f over a window of 2r+1 cells, along rows and then along columns.
function sweep(a, n, r, f) {
  for (const [step, line] of [[1, n], [n, 1]]) {
    const out = new Float32Array(a.length);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let m = a[j * line + Math.max(0, i - r) * step]; for (let k = Math.max(0, i - r) + 1; k <= Math.min(n - 1, i + r); k++) m = f(m, a[j * line + k * step]); out[j * line + i * step] = m; }
    a = out;
  }
  return a;
}
// Cuts off bumps up to 2r cells wide.
const cut = (a, n, r) => sweep(sweep(a, n, r, Math.min), n, r, Math.max);
// Takes out the few metres of noise that these maps have from point to point. Hills are wider than that.
function soft(a, n) {
  for (let q = 0; q < 6; q++) { const out = new Float32Array(a.length), step = q % 2 ? n : 1; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const o = j * n + i, k = q % 2 ? j : i; out[o] = (a[k ? o - step : o] + 2 * a[o] + a[k < n - 1 ? o + step : o]) / 4; } a = out; }
  return a;
}
// SRTM comes in whole metres and surveyed ground does not. Sea is left out, because it is 0 in both.
export function hasRoofs(h) { let whole = 0, k = 0; for (const v of h) if (v) { k++; if (Number.isInteger(v)) whole++; } return whole > k / 2; }
// raw is n by n heights. rings are building outlines in cells, with tall set on those over 30 m: a tower lifts the points around it too.
export function bareGround(raw, n, rings) {
  const built = new Uint8Array(n * n), one = cut(raw, n, 1); let h = cut(raw, n, 8);
  for (const r of rings) {
    const xs = r.map(p => p[0]), ys = r.map(p => p[1]), pad = r.tall ? 3 : 1;
    for (let j = Math.max(0, Math.floor(Math.min(...ys) - pad)); j <= Math.min(n - 1, Math.max(...ys) + pad); j++) for (let i = Math.max(0, Math.floor(Math.min(...xs) - pad)); i <= Math.min(n - 1, Math.max(...xs) + pad); i++) built[j * n + i] = 1;
  }
  for (let i = 0; i < h.length; i++) if (!built[i]) h[i] = one[i];
  for (let q = 0; q < 300; q++) for (let j = 0; j < n; j++) for (let i = (j + q) % 2; i < n; i += 2) {
    const o = j * n + i; if (built[o]) h[o] = (h[i ? o - 1 : o + 1] + h[i < n - 1 ? o + 1 : o - 1] + h[j ? o - n : o + n] + h[j < n - 1 ? o + n : o - n]) / 4;
  }
  return soft(h, n);
}
/* Mountains. The map is flat, and only ground that belongs to a real mountain rises: its top stands far above the lowest land within about 4 km. */
// raw is n by n heights of a wide area with cells of so many metres. low is the land that mountains stand on, and part says how much of a mountain a point belongs to, 0 to 1.
export function mountains(raw, n, cell) {
  const sea = raw.map(v => Math.max(0, v)), r = m => Math.max(1, Math.round(m / cell)), low = soft(cut(sea, n, r(4000)), n), top = soft(sweep(sea.map((v, i) => v - low[i]), n, r(1500), Math.max), n);
  return { low, part: top.map(v => { const t = Math.max(0, Math.min(1, (v - 130) / 90)); return t * t * (3 - 2 * t); }) };
}
// The height to draw. The first 30 m stay flat, so that the foot of a mountain does not lift the streets around it.
export const rise = (h, low, part) => part * Math.max(0, h - low - 30);
// Height at a point between cell middles.
export function sampleGrid(h, n, x, y) {
  const c = v => Math.max(0, Math.min(n - 1.001, v - .5)), X = c(x), Y = c(y), i = X | 0, j = Y | 0, s = X - i, t = Y - j, o = j * n + i;
  return (h[o] * (1 - s) + h[o + 1] * s) * (1 - t) + (h[o + n] * (1 - s) + h[o + n + 1] * s) * t;
}

/* The ground is a net of CELL-wide squares, each cut into two triangles. ground() is exact on it, and drape() cuts roads and
   parks along its lines, so that they lie on it without gaps. */
export const CELL = 20, SIDE = 1024;
const slot = (i, j) => (j + SIDE / 2) * SIDE + i + SIDE / 2, held = (i, j) => Math.abs(i) < SIDE / 2 && Math.abs(j) < SIDE / 2;
export const net = () => new Float32Array(SIDE * SIDE).fill(NaN);
// The first height given to a corner stays, so neighbouring tiles share their edge.
export const setCorner = (H, i, j, y) => { if (held(i, j) && Number.isNaN(H[slot(i, j)])) H[slot(i, j)] = y; };
// Sets the corners i0…i1, j0…j1 from field(x, z). Tiles are cleaned one by one and can differ by metres at their edge,
// so the difference to corners that are already set fades out over about 200 m instead of standing as a step.
export function join(H, i0, i1, j0, j1, field) {
  const n = i1 - i0 + 1, m = j1 - j0 + 1, h = new Float32Array(n * m), d = new Float32Array(n * m), set = new Uint8Array(n * m); let any = false;
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const o = j * n + i, v = held(i0 + i, j0 + j) ? H[slot(i0 + i, j0 + j)] : NaN; h[o] = field((i0 + i) * CELL, (j0 + j) * CELL); if (!Number.isNaN(v)) { set[o] = 1; d[o] = v - h[o]; any = true; } }
  if (any) for (let q = 0; q < 200; q++) for (let j = 0; j < m; j++) for (let i = (j + q) % 2; i < n; i += 2) { const o = j * n + i; if (!set[o]) d[o] = .9975 * (d[i ? o - 1 : o + 1] + d[i < n - 1 ? o + 1 : o - 1] + d[j ? o - n : o + n] + d[j < m - 1 ? o + n : o - n]) / 4; }
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) setCorner(H, i0 + i, j0 + j, h[j * n + i] + d[j * n + i]);
}
// Lowest and highest ground under a building outline (first point repeated at the end). within(x, z) says what is inside it.
export function footing(H, ring, box, within) {
  let lo = Infinity, hi = -Infinity; const see = (x, z) => { const y = ground(H, x, z); lo = Math.min(lo, y); hi = Math.max(hi, y); };
  for (let k = 0; k < ring.length - 1; k++) { const [a, c] = ring[k], [b, d] = ring[k + 1], n = Math.ceil(Math.hypot(b - a, d - c) / 5) || 1; for (let q = 0; q < n; q++) see(a + (b - a) * q / n, c + (d - c) * q / n); }
  for (let j = Math.ceil(box[1] / CELL); j * CELL < box[3]; j++) for (let i = Math.ceil(box[0] / CELL); i * CELL < box[2]; i++) if (within(i * CELL, j * CELL)) see(i * CELL, j * CELL);
  return [lo, hi];
}
export function ground(H, x, z) {
  const X = x / CELL, Z = z / CELL, i = Math.floor(X), j = Math.floor(Z), s = X - i, t = Z - j; if (!held(i, j) || !held(i + 1, j + 1)) return 0;
  const o = slot(i, j), a = H[o] || 0, b = H[o + 1] || 0, c = H[o + SIDE] || 0, d = H[o + SIDE + 1] || 0;
  return s + t < 1 ? a + (b - a) * s + (c - a) * t : d + (c - d) * (1 - s) + (b - d) * (1 - t);
}
function split(polys, at) {
  const out = [];
  for (let p of polys) {
    const v = p.map(at), end = Math.max(...v) - 1e-6;
    for (let k = Math.floor(Math.min(...v) + 1e-6) + 1; k < end; k++) {
      const under = [], over = [];
      for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], u = at(a) - k, w = at(b) - k; if (u <= 0) under.push(a); if (u >= 0) over.push(a); if (u * w < 0) { const t = u / (u - w), m = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; under.push(m); over.push(m); } }
      if (under.length > 2) out.push(under); p = over; if (p.length < 3) break;
    }
    if (p.length > 2) out.push(p);
  }
  return out;
}
// Lays flat triangles [x, 0, z, …] on the ground. All come back facing up.
export function drape(H, flat) {
  const out = [];
  for (let i = 0; i < flat.length; i += 9) {
    let tri = [[flat[i], flat[i + 2]], [flat[i + 3], flat[i + 5]], [flat[i + 6], flat[i + 8]]]; const area = (tri[1][0] - tri[0][0]) * (tri[2][1] - tri[0][1]) - (tri[1][1] - tri[0][1]) * (tri[2][0] - tri[0][0]);
    if (Math.abs(area) < 1e-6) continue; if (area > 0) tri = [tri[0], tri[2], tri[1]];
    for (const p of split(split(split([tri], q => q[0] / CELL), q => q[1] / CELL), q => (q[0] + q[1]) / CELL)) for (let k = 1; k < p.length - 1; k++) for (const q of [p[0], p[k], p[k + 1]]) out.push(q[0], ground(H, ...q), q[1]);
  }
  return out;
}

/* Sun and time */
// Where the sun stands: degrees from north, and degrees above the horizon. Right to a few hundredths of a degree, without the bending of light in the air.
export function sun(ms, lat, lon) {
  const d = (ms - 946728000000) / 864e5, s = v => Math.sin(v * rad), c = v => Math.cos(v * rad), g = 357.529 + .98560028 * d, L = 280.459 + .98564736 * d + 1.915 * s(g) + .02 * s(2 * g), e = 23.439 - 3.6e-7 * d;
  const ra = Math.atan2(c(e) * s(L), c(L)) / rad, dec = Math.asin(s(e) * s(L)) / rad, H = 280.46061837 + 360.98564736629 * d + lon - ra;
  return { az: (Math.atan2(-c(dec) * s(H), s(dec) * c(lat) - c(dec) * c(H) * s(lat)) / rad + 360) % 360, el: Math.asin(s(lat) * s(dec) + c(lat) * c(dec) * c(H)) / rad };
}
// The date and the minute of the day that clocks show in a time zone.
export function clock(ms, zone) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(ms).map(q => [q.type, q.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute };
}
// The moment when clocks there show that date and minute.
export function moment(day, min, zone) {
  const want = Date.parse(day + 'T00:00Z') + min * 60000; let ms = want;
  for (let i = 0; i < 2; i++) { const c = clock(ms, zone); ms += want - Date.parse(c.day + 'T00:00Z') - c.min * 60000; } return ms;
}
