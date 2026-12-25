/* Clouds. Their shapes are made up: this is not the weather. The nearer to the equator, the more of the sky they cover. */
const mod = v => v - Math.floor(v);
// A repeating picture of soft noise with n by n points, evened out so that every value from 0 to 255 is as frequent as any other.
export function cloudTile(n = 512) {
  const v = new Float32Array(n * n), rnd = (i, j, k) => mod(Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453), ease = t => t * t * (3 - 2 * t);
  for (let f = 4, w = 1; f <= 128; f *= 2, w *= .55) { const net = Float32Array.from({ length: f * f }, (_, i) => rnd(i % f, i / f | 0, f)); for (let y = 0; y < n; y++) { const b = y * f / n, j = b | 0, t = ease(b - j), J = (j + 1) % f; for (let x = 0; x < n; x++) { const a = x * f / n, i = a | 0, s = ease(a - i), I = (i + 1) % f; v[y * n + x] += w * ((net[j * f + i] * (1 - s) + net[j * f + I] * s) * (1 - t) + (net[J * f + i] * (1 - s) + net[J * f + I] * s) * t); } } }
  const out = new Uint8Array(n * n); Uint32Array.from(v.keys()).sort((a, b) => v[a] - v[b]).forEach((p, i) => { out[p] = i * 256 / out.length; }); return out;
}
// The share of the sky under clouds: about three quarters at the equator, a tenth far from it. It swings over some hours.
export const cover = (lat, ms, seed = 0) => (.1 + .66 * Math.exp(-((lat / 24) ** 2))) * (1 + .15 * Math.sin(ms / 7.1e6 + seed * 40) + .1 * Math.sin(ms / 2.9e6 + seed * 90));
export const cloudSeed = (lat, lon) => mod(Math.sin(Math.round(lat * 5) * 12.9898 + Math.round(lon * 5) * 78.233) * 43758.5453);
// Two layers of the picture drift at different speeds, so the clouds change shape. edge: where cloud begins in .68 a + .32 b for that share.
export function clouds(lat, lon, ms) {
  const seed = cloudSeed(lat, lon), t = ms / 1000 * .0007, p = 1 - cover(lat, ms, seed), k = .4352;
  return { a: [mod(seed + t), mod(seed * 7)], b: [mod(seed * 3 + t * 1.618), mod(seed * 5 + t * .414)], edge: p < .235 ? Math.sqrt(k * p) : p < .765 ? .68 * p + .16 : 1 - Math.sqrt(k * (1 - p)) };
}
/* Metres the wind goes from one picture to the next. was and ms: the time shown before and now, gone: real milliseconds between them, speed: 0 while paused, 1 live.
   Running time blows at 4 m a second, at most ten times that, or clouds would only flicker by. Time that someone drags or types blows 8 m a minute, also backwards. Time that stands still blows nothing. */
export const wind = (ms, was, gone, speed) => gone / 1000 * 4 * Math.min(10, speed) + (ms - was - gone * speed) / 6e4 * 8;
/* Low clouds with depth. Each is a group of soft puffs at 70 to 190 m, so high buildings stand in them. They drift with the wind and part around those buildings.
   drift: metres the wind has gone. share: how cloudy it is, 0 to 1. me: { x, z }, land: height of the ground there. site: buildings { x, z, r, y, height, ring }. lift: metres to add to their height. */
export const SIDE = 1000, BASE = 110; const GROUPS = 46, PARTS = 6, hash = (i, k) => mod(Math.sin(i * 91.7 + k * 47.3) * 43758.5453), wrap = v => v - Math.floor(v / SIDE + .5) * SIDE;
export function puffsAt(drift, share, me, land, site, lift = 0) {
  const out = [], high = site.filter(b => b.height > 45);
  for (let g = 0; g < GROUPS; g++) {
    const thick = Math.min(1, (share - (g + .5) / GROUPS) * 8); if (thick <= 0) break;
    const X = wrap(hash(g, 1) * SIDE + drift - me.x), Z = wrap(hash(g, 2) * SIDE + drift * .3 - me.z), Y = land + lift + 75 + hash(g, 3) * 95, far = Math.max(Math.abs(X), Math.abs(Z)); if (far > 480) continue;
    for (let i = 0; i < PARTS; i++) {
      const n = g * 9 + i, r = 14 + hash(n, 4) * 20; let x = me.x + X + (hash(n, 5) - .5) * 125, z = me.z + Z + (hash(n, 6) - .5) * 80; const y = Y + (hash(n, 7) - .5) * 26;
      for (const b of high) {
        const deep = Math.min(1, (b.y + b.height - y + r) / 20), R = Math.min(b.r, 90) + r; if (deep <= 0) continue;
        // Air parts before a round tower: what comes straight at it is led past on one side, and all that is near moves out.
        let a = x - b.x, c = z - b.z; if (a * a + c * c > R * R * 9) continue; const w = 1.04403, side = (c - a * .3) / w, along = (a + c * .3) / w, s = (side < 0 ? -1 : 1) * Math.hypot(side, R * .45 * deep), k = Math.hypot(1, R * deep / Math.max(1, Math.hypot(along, s)));
        const p = along * k, q = s * k, t = 1 - Math.max(0, Math.hypot(a, c) / R - 2); x += (b.x + (p - q * .3) / w - x) * t; z += (b.z + (q + p * .3) / w - z) * t;
      }
      // What is still too close to a wall is left out, or the wall would cut the cloud with a hard edge.
      let clear = 1; for (const b of high) { if (b.y + b.height < y - r) continue; const d = Math.hypot(x - b.x, z - b.z); if (d - b.r > r * 1.5) continue; clear = Math.min(clear, ((b.ring ? gap(b.ring, x, z) : d - b.r) / r - 1) / .4); if (clear <= 0) break; } if (clear <= 0) continue;
      out.push({ x, y, z, r, seed: hash(n, 8), a: thick * clear * Math.min(1, (480 - far) / 120) });
    }
  }
  return out;
}
/* How a puff is seen: it is a flattened ball, 1.45 r wide and .95 r high. across and up span its outline, square to the line from the eye to it, tall is how high that outline is.
   A pixel at u, b of the outline shows the point across u + rise b - away √(1 - u² - b²) of the ball, and the pattern hangs on that point. So neither turning the view nor walking moves the pattern on the cloud.
   The shader in app.js does the same. */
export function stance(q, eye) {
  const x = q.x - eye.x, y = q.y - eye.y, z = q.z - eye.z, l = Math.hypot(x, z) || 1e-6, d = Math.hypot(l, y), up = Y => { const D = Math.hypot(l, Y); return [-x * Y / l / D, l / D, -z * Y / l / D]; }, Y = y * 1.45 / .95, D = Math.hypot(l, Y);
  return { across: [-z / l, 0, x / l], up: up(y), rise: up(Y), away: [x / D, Y / D, z / D], tall: Math.hypot(.95 * l, 1.45 * y) / d, dist: d };
}
// Metres from a point to the outline of a building, 0 inside it.
function gap(ring, x, z) {
  let best = Infinity, inside = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [a, b] = ring[j], [c, d] = ring[i], p = c - a, q = d - b, t = Math.max(0, Math.min(1, ((x - a) * p + (z - b) * q) / (p * p + q * q || 1))); best = Math.min(best, Math.hypot(a + p * t - x, b + q * t - z)); if (b > z !== d > z && x < a + (z - b) / (d - b) * (c - a)) inside = !inside; }
  return inside ? 0 : best;
}
// The same puffs seen from above, 64 by 64 squares around the visitor, 0 to 255. Walls and ground take their shade and the light thrown back from it. Returns the corner of the picture.
export const NET = 64; export function shadeMap(map, puffs, me) {
  const cell = SIDE / NET, x0 = (Math.round(me.x / cell) - NET / 2) * cell, z0 = (Math.round(me.z / cell) - NET / 2) * cell; map.fill(0);
  for (const { x, z, r, a } of puffs) { const R = r * 1.5; for (let j = Math.max(0, Math.ceil((z - R - z0) / cell - .5)); j < Math.min(NET, (z + R - z0) / cell); j++) for (let i = Math.max(0, Math.ceil((x - R - x0) / cell - .5)); i < Math.min(NET, (x + R - x0) / cell); i++) { const d = 1 - Math.hypot((i + .5) * cell + x0 - x, (j + .5) * cell + z0 - z) / R; if (d > 0) map[j * NET + i] = Math.min(255, map[j * NET + i] + d * a * 230); } }
  return [x0, z0];
}
/* How clouds change the light on a surface. veil: { corner, slant: way of the sunlight per metre of height, height of the clouds, sun: how much shade by day, back: light thrown back at night, lo and hi: how hard the edges are }.
   Few clouds break the sunlight into patches with clear edges. Many make it soft, and throw the light of the city back down. Stands twice: here for the drawing without WebGL, and in VEIL. */
export function veilOf(share, sun, day, light, land, corner) {
  const dense = Math.max(0, Math.min(1, (share - .2) / .5)), up = Math.max(.3, sun.y);
  return { corner, slant: day > .5 && sun.y > 0 ? [sun.x / up, sun.z / up] : [0, 0], top: land + BASE, sun: sun.y > 0 ? day * (.6 - .2 * dense) : 0, back: light * (.25 + .75 * dense), lo: .22 * (1 - dense), hi: .4 + .5 * dense };
}
export const VEIL = `
uniform sampler2D shadeNet; uniform vec4 veilA, veilB; uniform vec2 veilC; varying vec3 vSpot;
vec2 veil() { float below = max( 0.0, veilA.z - vSpot.y ); vec2 p = ( vSpot.xz + veilB.xy * below - veilA.xy ) / ${SIDE}.0; float d = smoothstep( veilC.x, veilC.y, texture2D( shadeNet, p ).r ); return vec2( 1.0 - veilA.w * d, veilB.z * d * max( .25, 1.0 - below / 170.0 ) ); }
`;
// Puts it into a material that three.js lights.
export function veiled(s, uniforms) {
  Object.assign(s.uniforms, uniforms); s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec3 vSpot;\nvoid main() {').replace('#include <project_vertex>', '#include <project_vertex>\n vSpot = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
  s.fragmentShader = s.fragmentShader.replace('void main() {', VEIL + 'void main() {').replace('#include <aomap_fragment>', '#include <aomap_fragment>\n vec2 dim = veil(); reflectedLight.directDiffuse *= dim.x; reflectedLight.indirectDiffuse *= mix( 1.0, dim.x, .35 ); totalEmissiveRadiance += diffuseColor.rgb * dim.y * vec3( .42, .31, .2 );');
}
