/* The 3D scenes of the showcase video. This runs inside the page, on the parts of app.js that chrome.mjs hands out as APP.
   Every picture is drawn by the site's own code. Only camera, clock and the building steps in "rise" are led from here. */
(() => {
  const { THREE, S, cam, renderer, scene } = APP, FPS = 30, ease = t => (t = Math.max(0, Math.min(1, t))) * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t;
  const [W, H] = [1920, 1080], MALL = { x: 40, z: -25 }; let clock = 0;
  // Along the street, in metres east and south of the start point.
  const ROAD = [[250, 72], [215, 75], [107, 81], [93, 83], [-19, 94], [-49, 101], [-97, 140]];
  const along = m => { for (let i = 1; i < ROAD.length; i++) { const [a, b] = ROAD[i - 1], [c, d] = ROAD[i], l = Math.hypot(c - a, d - b); if (m <= l || i === ROAD.length - 1) return { x: mix(a, c, m / l), z: mix(b, d, m / l) }; m -= l; } };
  const me = (x, z) => { APP.W().me = { x, z }; APP.shell.position.set(x, APP.land(x, z), z); APP.gather(APP.W()); while (APP.dirty().length) APP.work(); };
  const minute = m => { const { day } = APP.seen(); APP.choose(day, m); };
  const round = (angle, far, up, at = 55, c = MALL) => { const a = angle * Math.PI / 180; cam.position.set(c.x + Math.sin(a) * far, up, c.z + Math.cos(a) * far); cam.lookAt(c.x, at, c.z); };
  const air = () => { APP.setWalk(false); me(MALL.x, MALL.z); APP.lowMesh.visible = true; }, foot = () => { APP.setWalk(true); APP.lowMesh.visible = true; };
  let outline, wire, clay, red, own;
  // The mall and its two towers, by where they stand. They are red while the models are plain.
  const mall = b => [[25, -24], [25, -4], [79, -33], [16, -72]].some(([x, z]) => Math.hypot(b.x - x, b.z - z) < 4);
  const TICK = 20 / FPS, half = b => Math.floor(b * 2) + 1, VIEWS = [[165, 330, 120, 60, 6], [80, 260, 90, 60, -6], [250, 380, 210, 40, 6], [120, 240, 60, 70, 6], [20, 420, 260, 30, -6], [200, 300, 95, 65, 6], [100, 420, 330, 20, 8], [300, 330, 160, 55, -8], [185, 350, 190, 45, 9], [40, 420, 230, 40, -9], [130, 300, 110, 60, 9], [215, 360, 170, 50, 9]]; let order, hour, punch = 1;
  const scenes = {
    // b counts beats of 20 pictures, see music.js.
    rise: { seconds: 16 * TICK, start() {
      air(); minute(600); APP.lowMesh.visible = false; outline ??= new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#e5383b' })); wire ??= new THREE.MeshBasicMaterial({ color: '#17439b', wireframe: true }); clay ??= new THREE.MeshLambertMaterial({ color: '#d9dde3', side: THREE.DoubleSide }); red ??= new THREE.MeshLambertMaterial({ color: '#e5383b', side: THREE.DoubleSide });
      const list = S.site.map(b => [Math.hypot(b.x - MALL.x, b.z - MALL.z), b]).sort((a, b) => a[0] - b[0]), p = []; for (const [, b] of list) for (let i = 1; i < b.ring.length; i++) p.push(b.ring[i - 1][0], b.y + .6, b.ring[i - 1][1], b.ring[i][0], b.y + .6, b.ring[i][1]);
      outline.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); outline.frustumCulled = false; scene.add(outline); own ??= new Map(); for (const [, b] of list) for (const m of b.meshes) own.set(m, m.material);
      order = S.site.map(b => Math.hypot(b.x - MALL.x, b.z - MALL.z)).sort((a, b) => a - b);
    }, draw(s) {
      const b = s / TICK; round(mix(215, 115, b / 16), mix(450, 330, b / 16), mix(340, 180, ease(b / 16)), 40); outline.geometry.setDrawRange(0, Math.floor(outline.geometry.attributes.position.count / 2 * Math.min(1, half(b) / 8)) * 2); outline.visible = b < 12;
      // Eight rings around the mall. One more ring takes the next step on each half beat.
      for (const h of S.site) { const d = Math.hypot(h.x - MALL.x, h.z - MALL.z), ring = mall(h) ? 0 : Math.floor(order.findIndex(x => x >= d) / order.length * 8), up = ease((b - 4 - ring / 2) * 3), step = b < 8 + ring / 2 ? 0 : b < 12 + ring / 2 ? 1 : 2; for (const m of h.meshes) { m.visible = up > 0 && (step === 2 || !m.isLineSegments); m.scale.y = Math.max(.001, up); if (!m.isLineSegments) { m.material = [wire, mall(h) ? red : clay, own.get(m)][step]; m.castShadow = step > 0; } } }
      APP.shade.stale = true;
    }, end() { scene.remove(outline); for (const [m, o] of own) { m.material = o; m.visible = true; m.scale.y = 1; m.castShadow = !m.isLineSegments; } } },
    // A new camera on each beat, then on every second beat.
    drop: { seconds: 16 * TICK, start() { air(); minute(630); }, draw(s) { const b = s / TICK, k = b < 8 ? Math.floor(b) : 8 + Math.floor((b - 8) / 2), t = b < 8 ? b % 1 : b % 2, [a, far, up, at, turn] = VIEWS[k]; round(a + turn * t, far * (1 - .05 * t), up, at); punch = b % 1; } },
    // One hour on each tick, for 24 ticks.
    hours: { seconds: 24 * TICK, start() { air(); minute(0); hour = S.time; S.run = true; S.speed = 1; }, draw(s) { const b = s / TICK; S.time = hour + (Math.floor(b) + ease(b % 1 * 3.5)) * 36e5; round(mix(205, 95, b / 24), 310, mix(200, 115, ease(b / 20)), 60); } },
    // The same steps down the same street by day and by night.
    streetday: { seconds: 16 * TICK, foot: true, start() { foot(); minute(960); }, draw: s => stroll(30 + s * 11, mix(-28, 22, ease(s / 16 / TICK))) },
    streetnight: { seconds: 16 * TICK, foot: true, start() { foot(); minute(1230); }, draw: s => stroll(30 + s * 11, mix(-28, 22, ease(s / 16 / TICK))) },
    evening: { seconds: 8 * TICK, start() { air(); minute(1220); }, draw(s) { const b = s / TICK; round(mix(172, 210, b / 8), mix(310, 430, ease(b / 8)), mix(135, 215, ease(b / 8)), 55); punch = b % 1; } },
  };
  function stroll(m, side) { const a = along(m), b = along(m + 6); me(a.x, a.z); const y = APP.land(a.x, a.z) + 2.2, h = Math.atan2(b.x - a.x, b.z - a.z) - side * Math.PI / 180; cam.position.set(a.x, y, a.z); cam.lookAt(a.x + Math.sin(h) * 40, y + 11, a.z + Math.cos(h) * 40); }
  globalThis.film = async (name, only) => {
    const q = scenes[name]; renderer.setAnimationLoop(null); await new Promise(r => setTimeout(r, 100)); clock ||= performance.now(); performance.now = () => clock; S.run = false; S.speed = 1; q.start(); renderer.setPixelRatio(1); renderer.setSize(W, H, false); APP.pin.visible = APP.iconMat.visible = false; const n = q.seconds * FPS, info = [];
    const c = renderer.domElement; for (let i = 0; i < n; i++) {
      clock += 1000 / FPS; punch = 1; if (only && !only.includes(i)) { if (S.run) { q.draw(i / FPS); APP.shine(); } continue; } q.draw(i / FPS); cam.aspect = W / H; cam.fov = q.foot ? 68 : 50 - 3 * Math.exp(-punch * 7); cam.near = q.foot ? .3 : 2; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      APP.shade.at = 0; APP.shine(); renderer.render(scene, cam); const { min } = APP.seen(), blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', .9)); info.push([i, min]); await fetch(`frames/${name}/${i}`, { method: 'POST', body: blob });
    } q.end?.(); await fetch(`frames/${name}/info`, { method: 'POST', body: JSON.stringify(info) }); return info.length;
  };
})();
