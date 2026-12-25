// Street-level geometry: no DOM, no network. Metres, y up, x east, z south. The road is y = 0.
const rad = Math.PI / 180;
export const boxOf = ring => [Math.min(...ring.map(p => p[0])), Math.min(...ring.map(p => p[1])), Math.max(...ring.map(p => p[0])), Math.max(...ring.map(p => p[1]))];

export function inside(b, x, z, gap = 0) {
  const o = b.box ??= boxOf(b.ring); if (b.hidden || x < o[0] - gap || x > o[2] + gap || z < o[1] - gap || z > o[3] + gap) return false;
  let hit = false;
  for (let i = 0; i < b.ring.length - 1; i++) {
    const [ax, az] = b.ring[i], [bx, bz] = b.ring[i + 1]; if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) hit = !hit;
    if (gap) { const L = (bx - ax) ** 2 + (bz - az) ** 2 || 1, t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / L)); if (Math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z) < gap) return true; }
  }
  return hit;
}

// A step that slides along walls. Someone who starts inside a building may always walk out.
export function walk(blds, x, z, dx, dz, gap = .4) {
  const free = (X, Z) => !blds.some(b => inside(b, X, Z, gap)); if (free(x + dx, z + dz) || !free(x, z)) return [x + dx, z + dz];
  if (free(x + dx, z)) return [x + dx, z]; if (free(x, z + dz)) return [x, z + dz]; return [x, z];
}

// A flat strip along a road, wide enough to overlap at the bends.
export function ribbon(line, width, out = []) {
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, az] = line[i], [bx, bz] = line[i + 1], L = Math.hypot(bx - ax, bz - az); if (L < .01) continue;
    const ux = (bx - ax) / L * width / 2, uz = (bz - az) / L * width / 2, p = [[ax - ux - uz, az - uz + ux], [bx + ux - uz, bz + uz + ux], [bx + ux + uz, bz + uz - ux], [ax - ux + uz, az - uz - ux]];
    for (const q of [0, 1, 2, 0, 2, 3]) out.push(p[q][0], 0, p[q][1]);
  }
  return out;
}

// Lamp posts along a road: every gap metres, left and right in turn, just outside it.
/* Bus stops. The map gives a point on or beside the road. The hut stands next to that road and opens towards it: u, v points at the road.
   Where a hut finds no room between roads and houses, only the sign stands there. */
export function busStop(x, z, lines, free = () => true) {
  const near = []; for (const l of lines) for (let i = 0; i < l.length - 1; i++) { const [a, b] = l[i], [c, d] = l[i + 1]; if (Math.min(a, c) - x < 60 && x - Math.max(a, c) < 60 && Math.min(b, d) - z < 60 && z - Math.max(b, d) < 60) near.push([a, b, c - a, d - b, l.wide]); }
  const foot = ([a, b, p, q], X, Z) => { const t = Math.max(0, Math.min(1, ((X - a) * p + (Z - b) * q) / (p * p + q * q || 1))); return [a + p * t, b + q * t]; }, off = (s, X, Z) => { const [a, b] = foot(s, X, Z); return Math.hypot(X - a, Z - b); };
  let best = null, d = 40; for (const s of near) { const k = off(s, x, z); if (k < d) { d = k; best = s; } } if (!best) return { x, z, u: 0, v: 1, hut: false };
  const [a, b] = foot(best, x, z), L = Math.hypot(best[2], best[3]) || 1, n = d > .3 ? [(x - a) / d, (z - b) / d] : [-best[3] / L, best[2] / L], at = (side, gap) => { const r = Math.max(side > 0 ? d : 0, best[4] / 2 + gap) * side; return { x: a + n[0] * r, z: b + n[1] * r, u: -n[0] * side, v: -n[1] * side }; };
  for (const side of [1, -1]) { const s = at(side, 1.8); if (near.every(r => off(r, s.x, s.z) > r[4] / 2 + 1) && free(s.x, s.z)) return { ...s, hut: true }; }
  return { ...at(1, .6), hut: false };
}
// Boxes: middle x, y, z, width, height, depth, colour, and whether they shine. The front looks along z.
const SIGN = [[2.5, 1.5, .7, .08, 3, .08, '#5a616b'], [2.5, 2.75, .7, .7, .7, .08, '#1f6fe0', 1], [2.5, 2.8, .7, .46, .3, .1, '#ffffff', 1]], HUT = [[0, .06, 0, 4, .12, 1.8, '#8f949b'], [0, 1.25, -.7, 3.6, 1.9, .05, '#9cc3d6'], [0, 2.5, 0, 4, .12, 1.8, '#2f3b4c'], ...[[-1.8, -.7], [1.8, -.7], [-1.8, .7], [1.8, .7]].map(([x, z]) => [x, 1.22, z, .1, 2.44, .1, '#3c4654']), [-1.8, 1.2, 0, .08, 1.7, 1.1, '#ffe3a6', 1], [0, 2.4, .1, 3.2, .06, .2, '#fff3d0', 1], [.1, .5, -.38, 2.7, .08, .46, '#a8703c'], [.1, .88, -.62, 2.7, .3, .06, '#a8703c'], [-1, .29, -.38, .08, .4, .4, '#3c4654'], [1.2, .29, -.38, .08, .4, .4, '#3c4654']];
// Triangles of a stop, with colours from 0 to 1.
export function stopShape(hut, lit) {
  const pos = [], col = []; for (const [x, y, z, w, h, d, c, on] of hut ? [...HUT, ...SIGN] : SIGN) if (!on === !lit) for (let k = 0; k < 3; k++) for (const s of [-1, 1]) {
    const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const p = []; p[k] = s; p[(k + 1) % 3] = a * s; p[(k + 2) % 3] = b; return [x + p[0] * w / 2, y + p[1] * h / 2, z + p[2] * d / 2]; });
    for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...q[i]); col.push(...[1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255)); }
  }
  return { pos, col };
}
// Places for trees on flat triangles [x, 0, z, …]: a loose grid that is the same every time. At most about max of them.
export function trees(flat, gap, max, free = () => true) {
  let area = 0; for (let i = 0; i < flat.length; i += 9) area += Math.abs((flat[i + 3] - flat[i]) * (flat[i + 8] - flat[i + 2]) - (flat[i + 5] - flat[i + 2]) * (flat[i + 6] - flat[i])) / 2;
  const g = Math.max(gap, Math.sqrt(area / max)), out = new Map(), rnd = (i, j, k) => Math.abs(Math.sin(i * 12.9898 + j * 78.233 + k * 37.7) * 43758.5453) % 1;
  for (let t = 0; t < flat.length; t += 9) {
    const [a, , b, c, , d, e, , f] = flat.slice(t, t + 9), side = (p, q, r, s, x, z) => (r - p) * (z - q) - (s - q) * (x - p);
    for (let j = Math.floor(Math.min(b, d, f) / g) - 1; j * g <= Math.max(b, d, f); j++) for (let i = Math.floor(Math.min(a, c, e) / g) - 1; i * g <= Math.max(a, c, e); i++) {
      const x = (i + rnd(i, j, 1)) * g, z = (j + rnd(i, j, 2)) * g, u = side(a, b, c, d, x, z), v = side(c, d, e, f, x, z), w = side(e, f, a, b, x, z); if ((u >= 0 && v >= 0 && w >= 0 || u <= 0 && v <= 0 && w <= 0) && free(x, z)) out.set(i + '/' + j, [x, z, 7 + 6 * rnd(i, j, 3)]);
    }
  }
  return [...out.values()];
}
export function posts(line, wide, gap = 36) {
  const out = []; let left = gap / 2, side = 1;
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, az] = line[i], dx = line[i + 1][0] - ax, dz = line[i + 1][1] - az, L = Math.hypot(dx, dz), off = wide / 2 + .8;
    for (; left <= L; left += gap, side = -side) out.push([ax + dx * left / L - dz / L * off * side, az + dz * left / L + dx / L * off * side]); left -= L;
  }
  return out;
}
// A line beside another one, off metres to its left or right.
export const beside = (line, off) => line.map(([x, z], i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [x - (b[1] - a[1]) / L * off, z + (b[0] - a[0]) / L * off]; });

export function nearestOnLines(lines, x, z) {
  let best = null;
  for (const l of lines) for (let i = 0; i < l.length - 1; i++) {
    const [ax, az] = l[i], dx = l[i + 1][0] - ax, dz = l[i + 1][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), X = ax + dx * t, Z = az + dz * t, d = Math.hypot(X - x, Z - z);
    if (!best || d < best.d) best = { x: X, z: Z, d, az: (Math.atan2(dx, -dz) / rad + 360) % 360 };
  }
  return best;
}

// The walls of a building: window floors in plain and the shop floor in shops.
export function dress(b) {
  const out = { plain: { pos: [], col: [], uv: [] }, shops: { pos: [], col: [], uv: [] } }, H = b.height;
  const area = b.ring.reduce((t, [x, z], i) => { const [X, Z] = b.ring[(i + 1) % b.ring.length]; return t + x * Z - X * z; }, 0);
  // uv counts window bays and floors, 4 to a picture. Each wall holds a whole number of them, so no window is cut at a corner.
  const low = H > 6 ? Math.min(4.5, H * .5) : 0;
  // Bays are counted on from wall to wall, so that no two sides of a building have the same rooms lit.
  let along = 0; for (let i = 0; i < b.ring.length - 1; i++) {
    // Walls run so that their triangles face out, which light and shadows need.
    const [[ax, az], [bx, bz]] = area >= 0 ? [b.ring[i + 1], b.ring[i]] : [b.ring[i], b.ring[i + 1]], L = Math.hypot(bx - ax, bz - az); if (L < .05) continue;
    const bays = L < 1.6 ? 0 : Math.max(1, Math.round(L / 3.4)) / 4;
    for (const [to, y0, y1, up] of [[out.shops, 0, low, 1], [out.plain, low, H, Math.max(1, Math.round((H - low) / 3.4)) / 4]]) if (y1 > y0)
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { to.pos.push(ax + (bx - ax) * u, y0 + (y1 - y0) * v, az + (bz - az) * u); to.uv.push(along + u * bays, v * up); to.col.push(1, 1, 1); }
    along += bays;
  }
  return out;
}

export const bearing = (x, z) => (Math.atan2(x, -z) / rad + 360) % 360;
export const turnBetween = (a, b) => Math.abs((a - b + 540) % 360 - 180);

// Google's own embedded maps and Street View, the form its "Share, Embed a map" button gives out. It needs no key.
// Google does not document these fields, so a change on its side would show up here first.
export const embedUrl = (lat, lon, heading = 0, pitch = 0, wide = false) => `https://www.google.com/maps/embed?pb=!6m7!1m6!2m2!1d${lat.toFixed(6)}!2d${lon.toFixed(6)}!3f${((Math.round(heading) % 360) + 360) % 360}!4f${Math.round(pitch)}!5f${wide ? 0 : 1}`;
// The map from above: satellite with names, or the road map.
export const topUrl = (lat, lon, zoom, roads) => `https://www.google.com/maps/embed?pb=!1m11!1m8!1m3!1d1000!2d${lon.toFixed(6)}!3d${lat.toFixed(6)}!3m2!1i1024!2i768!4f13.1!5e${roads ? 0 : 1}!6i${zoom}`;
