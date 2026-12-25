import assert from 'node:assert/strict';
import * as c from './site/core.js';
const near_ = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m}: got ${a}, want ${b} ±${tol}`);

assert.deepEqual(c.parseLatLon('3.1579, 101.7116'), [3.1579, 101.7116]); assert.deepEqual(c.parseLatLon(' -33.8568 151.2153 '), [-33.8568, 151.2153]);
for (const bad of ['95, 10', '10, 190', 'Kuala Lumpur', '', '12 Main Street', 'https://maps.app.goo.gl/abc123', 'https://www.google.com/maps/@95.1,10.2,17z']) assert.equal(c.parseLatLon(bad), null, bad);
const g = 'https://www.google.com/maps/';
assert.deepEqual(c.parseLatLon(g + '@48.8578,2.2952,3a,75y,315.42h,90t/data=!3m6!1e1!3m4!1sabc!2e0'), [48.8578, 2.2952, 315.42], 'Street View link');
assert.deepEqual(c.parseLatLon(g + '@48.8578,2.2952,3a,75y,90t/data=!3m6'), [48.8578, 2.2952], 'facing north, Google leaves the heading out');
assert.deepEqual(c.parseLatLon(g + '@48.1,2.1,3a,75y,20h,90t/data=!8m2!3d48.9!4d2.9'), [48.1, 2.1, 20], 'the photo, not the place beside it');
assert.deepEqual(c.parseLatLon(g + 'place/X/@3.1,101.6,17z/data=!3d3.1579!4d101.7116'), [3.1579, 101.7116], 'the pin, not the screen centre');
assert.deepEqual(c.parseLatLon(g + '@3.1,101.6,17z'), [3.1, 101.6]); assert.deepEqual(c.parseLatLon(g + '@?api=1&map_action=pano&viewpoint=-1.5%2C-2.5'), [-1.5, -2.5]);

const b = c.buildings({ elements: [{ tags: { 'building:levels': '10' }, geometry: [{ lat: 0, lon: 0 }, { lat: .001, lon: 0 }, { lat: .001, lon: .001 }, { lat: 0, lon: 0 }] }, { tags: {} }] }, 0, 0);
assert.equal(b.length, 1); near_(b[0].height, 32, .01, 'levels'); near_(b[0].ring[1][1], -110.5, 1, 'north is -z');
assert.deepEqual(c.tileXY(0, 0, 1), [1, 1]); assert.deepEqual(c.tileXY(51.5, -.12, 10), [511, 340]);
// 100 px right and 60 px down of the Empire State Building at zoom 18, measured against Google's own picture.
const e = c.toPx(40.74844, -73.985664, 18), q = c.fromPx(e[0] + 100, e[1] + 60, 18); near_(q[0], 40.748196, 1e-6, 'down is south'); near_(q[1], -73.985128, 1e-6, 'right is east');
for (const p of [[0, 0], [-33.8568, 151.2153], [70, -179.9]]) c.fromPx(...c.toPx(...p, 20), 20).forEach((v, i) => near_(v, p[i], 1e-9, 'there and back'));
console.log('core ok');
