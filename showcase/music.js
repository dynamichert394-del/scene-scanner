/* "Every Tick": the original music of the beat video, for orchestra and synthesizer. The notes are written here; no other song is used.
   The orchestra is VSCO 2 Community Edition by Versilian Studios (Sam Gossner, Simon Dalzell), recorded notes given to the public domain (CC0 1.0).
   They come from its public repository when the video is cut. Clock, deep hits, risers and pads are made here from noise and simple tones.
   90 beats a minute at 30 pictures a second: one beat is exactly 20 pictures and a half beat 10, so cuts can fall exactly on it. */
const BEAT = 20, BEATS = 112, TICK = BEAT / 30, LIBRARY = 'https://raw.githubusercontent.com/sgossner/VSCO-2-CE/440300901dfe9275fd84e0b7763af1f8443ae62e/';
// File name with * for the note, recorded notes, how the library counts octaves (C4 is 12 * (4 + this)), volume, place from left to right, share of the hall.
const PLAYERS = {
  violins: ['Strings/Violin Section/susVib/VlnEns_susVib_*_v2.wav', 'G2 A2 B2 D3 F#3 A3 C4 E4 G4 B4 D5', 2, .52, -.45, .5],
  violas: ['Strings/Viola Section/susvib/ViolaEns_susvib_*_v2_1.wav', 'C2 D2 E2 G2 B2 D3 F3 A3 C4 E4 G4', 2, .24, -.1, .5],
  cellos: ['Strings/Cello Section/susvib/susvib_*_v3_1.wav', 'C1 E1 G1 B1 D2 F2 A2 C3 E3 G3', 2, .3, .35, .45],
  basses: ['Strings/Solo Contrabass/SusVib/BKCtbss_SusVib_*_v3_rr1.wav', 'F#0 G0 A#0 C1 D1 E1', 2, .34, .45, .3],
  short: ['Strings/Cello Section/spic/spic_*_v2_RR1.wav', 'C1 E1 G1 B1 D2 F2 A2 C3 E3 G3', 2, .34, .3, .3],
  short2: ['Strings/Cello Section/spic/spic_*_v2_RR2.wav', 'C1 E1 G1 B1 D2 F2 A2 C3 E3 G3', 2, .34, .3, .3],
  high: ['Strings/Violin Section/Spic/VlnEns_Spic_*_v2_rr1.wav', 'G2 A2 B2 D3 F#3 A3 C4 E4 G4 B4', 2, .3, -.4, .35],
  horns: ['Brass/F Horn/sus/MOHorn_sus_*_v3_1.wav', 'G1 A#1 D2 F2 A2 C3', 2, .3, -.3, .6],
  trombones: ['Brass/Tenor Trombone/sus/tenortbn_sus_*_v3_1.wav', 'F1 A#1 D2 F2 C3', 2, .26, .35, .5],
  trumpets: ['Brass/Trumpet/sus/Sum_SHTrumpet_sus_*_v3_rr1.wav', 'G3 A#3 D4 F4 A4', 2, .22, .15, .55],
  flute: ['Woodwinds/Flute/susvib/LDFlute_susvib_*_v1_1.wav', 'C4 E4 A4 C5', 2, .3, -.1, .6],
  harp: ['Strings/Harp/KSHarp_*_mf.wav', 'A2 C3 E3 G3 B3 D4 F4 A4 C5 E5', 1, .3, -.5, .45],
  bells: ['Percussion/Glock/glock_medium_*.wav', 'G4 C5 G5 C6', 2, .12, .5, .6],
  timpani: ['Percussion/Timpani/Timpani*_Hit_v3_rr1_Sum.wav', { 1: 42, 2: 46.7, 3: 49.5, 4: 52.4 }, 0, .5, .1, .4],
  drum: ['VSCO 1 Percussion/drums/bass/bdrum_fff_1.wav', 0, 0, .8, 0, .4], crash: ['VSCO 1 Percussion/varMetal/Cymbals/clash/crash_hit_fff_loose.wav', 0, 0, .3, 0, .4],
  snare: ['VSCO 1 Percussion/drums/snare/drum1/snare1_f_1.wav', 0, 0, .3, .1, .35], wood: ['VSCO 1 Percussion/varWood/wood_click_mp.wav', 0, 0, .3, 0, .3],
  swell: ['VSCO 1 Percussion/varMetal/Cymbals/susp/susp_hit_softmall_roll2_cresc.wav', 0, 0, .3, 0, .4],
};
async function music(rate = 48000) {
  const c = new OfflineAudioContext(2, Math.round(BEATS * TICK * rate), rate); let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647 * 2 - 1;
  const master = new GainNode(c, { gain: .8 }), press = new DynamicsCompressorNode(c, { threshold: -12, ratio: 2.5, attack: .01, release: .25 }); master.connect(new BiquadFilterNode(c, { type: 'highshelf', frequency: 2800, gain: 5 })).connect(press).connect(c.destination);
  master.gain.setValueAtTime(.8, (BEATS - 2) * TICK); master.gain.linearRampToValueAtTime(0, BEATS * TICK);
  const hiss = c.createBuffer(1, rate * 2, rate); hiss.getChannelData(0).forEach((_, i, d) => { d[i] = rnd(); });
  const room = c.createBuffer(2, rate * 3, rate); for (const k of [0, 1]) room.getChannelData(k).forEach((_, i, d) => { d[i] = rnd() * (1 - i / d.length) ** 4; });
  const hall = new GainNode(c); hall.connect(new BiquadFilterNode(c, { type: 'lowpass', frequency: 5200 })).connect(new ConvolverNode(c, { buffer: room })).connect(new GainNode(c, { gain: .5 })).connect(master);
  // Sounds are set up half a beat before their beat. All of them at once would make the render many times slower.
  const due = {}, later = (b, set) => (due[Math.floor(b)] ??= []).push(set);
  const place = (v, pan, wet) => { const p = new StereoPannerNode(c, { pan }); v.connect(p).connect(master); if (wet) p.connect(new GainNode(c, { gain: wet })).connect(hall); };
  // One made sound: a source, a filter and a volume that starts within a millisecond and fades out. b counts beats.
  const play = (src, b, long, vol, { type = 'lowpass', freq = 18000, to = freq, q = .7, pan = 0, wet = 0, rise = .001 } = {}) => later(b, () => {
    const t = b * TICK, f = new BiquadFilterNode(c, { type, Q: q, frequency: freq }), v = new GainNode(c, { gain: 0 }); f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(to, t + long);
    v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(vol, t + rise); v.gain.setTargetAtTime(0, t + rise, Math.max(.004, (long - rise) / 4)); src.connect(f).connect(v); place(v, pan, wet); src.start(t, src.buffer ? Math.abs(rnd()) : undefined); src.stop(t + long * 1.6 + .1);
  });
  // One recorded note. Each file is fetched once, cut to where its sound begins (long bows swell in slowly, so later there), brought to full level, and tuned from the nearest recorded note.
  const files = {}, get = async (path, left = 5) => { try { const r = await fetch(LIBRARY + encodeURI(path).replaceAll('#', '%23')); if (!r.ok) throw new Error(path + ': ' + r.status); return await r.arrayBuffer(); } catch (e) { if (!left) throw e; await new Promise(r => setTimeout(r, 2000)); return get(path, left - 1); } }, load = path => files[path] ??= get(path).then(d => c.decodeAudioData(d)).then(buffer => {
    const d = buffer.getChannelData(0); let top = 0; for (const x of d) top = Math.max(top, Math.abs(x)); return { buffer, top, from: Math.max(0, d.findIndex(x => Math.abs(x) > top * (/susvib/i.test(path) ? .3 : .1)) / rate - .003) }; });
  const NOTE = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 }, loads = [];
  const note = (who, b, n, beats, vol = 1, rise = .004) => {
    const [path, notes, octave, level, pan, wet] = PLAYERS[who], all = !notes ? [['', n]] : typeof notes === 'string' ? notes.split(' ').map(k => [k, NOTE[k.slice(0, -1)] + 12 * (+k.at(-1) + octave)]) : Object.entries(notes), [name, own] = all.reduce((p, q) => Math.abs(q[1] - n) < Math.abs(p[1] - n) ? q : p), wait = load(path.replace('*', name)); loads.push(wait);
    later(b, () => { const { buffer, top, from } = wait.done, t = b * TICK, long = beats * TICK, s = new AudioBufferSourceNode(c, { buffer, playbackRate: 2 ** ((n - own) / 12) }), v = new GainNode(c, { gain: 0 }), g = level * vol / top; v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + rise); v.gain.setValueAtTime(g, t + Math.max(rise, long)); v.gain.setTargetAtTime(0, t + Math.max(rise, long), .12); s.connect(v); place(v, pan, wet); s.start(t, from); s.stop(t + long + .9); });
    wait.then(w => { wait.done = w; });
  };
  const noise = () => new AudioBufferSourceNode(c, { buffer: hiss, loop: true }), tone = (freq, type = 'sine', detune = 0) => new OscillatorNode(c, { type, frequency: freq, detune }), hz = n => 440 * 2 ** ((n - 69) / 12);
  // Made by the synthesizer: the clock, a soft pad under the strings, a deep hit and a rising wind.
  const tick = (b, high, vol = 1) => { play(noise(), b, .03, .8 * vol, { type: 'bandpass', freq: high ? 4200 : 3000, q: 3, wet: .25 }); play(tone(high ? 2350 : 1650, 'triangle'), b, .045, .26 * vol, { wet: .3 }); play(tone(high ? 620 : 470), b, .06, .2 * vol, { wet: .2 }); note('wood', b, 0, .2, vol); };
  const pad = (b, notes, beats, vol = 1, bright = 700) => { for (const [i, n] of notes.entries()) for (const d of [-9, 8]) play(tone(hz(n), 'sawtooth', d), b, beats * TICK * 1.6, .022 * vol, { freq: bright, to: bright * .5, rise: .15, wet: .5, pan: (i - 1) * .35 }); };
  const boom = b => { const o = tone(120), t = b * TICK; o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(41, t + .12); play(o, b, 2.4, .6); note('drum', b, 0, 4); note('crash', b, 0, 5); };
  const sweep = (b, beats, vol = .2) => { const t = b * TICK, end = t + beats * TICK, n = noise(), f = new BiquadFilterNode(c, { type: 'bandpass', Q: 1.4, frequency: 300 }), v = new GainNode(c, { gain: 0 }); f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(6000, end); v.gain.setValueAtTime(.001, t); v.gain.exponentialRampToValueAtTime(vol, end - .02); v.gain.linearRampToValueAtTime(0, end); n.connect(f).connect(v).connect(master); v.connect(hall); n.start(t); n.stop(end); };
  // One chord a bar of four beats, 28 bars. low: the bass note, then three notes in the middle.
  const HARMONY = { a: [33, 57, 60, 64], F: [29, 57, 60, 65], C: [36, 55, 60, 64], G: [31, 55, 59, 62], d: [38, 57, 62, 65], E: [28, 56, 59, 64] }, BARS = [...'aaFE aFdE aFdE FCdadE aFCGdE dEaa'.replaceAll(' ', '')], at = b => HARMONY[BARS[Math.floor(b / 4)]];
  const strings = (b, beats, vol) => { const [low, ...mid] = at(b); note('basses', b, low, beats, vol, .05); note('cellos', b, low + 12, beats, vol, .08); mid.forEach(n => note('violas', b, n, beats, vol * .8, .1)); };
  const brass = (b, beats, vol) => { const [low, ...mid] = at(b); note('trombones', b, low + 12 < 41 ? low + 24 : low + 12, beats, vol, .02); note('trombones', b, mid[0], beats, vol * .7, .02); mid.slice(1).forEach(n => note('horns', b, n, beats, vol * .8, .02)); };
  // The motor: short bows on every half or quarter beat, the first of each beat stronger.
  const motor = (from, to, step, vol, high) => { for (let b = from, i = 0; b < to; b += step, i++) { const [low, x, y, z] = at(b), v = vol(b) * (b % 1 ? .62 : 1); note(i % 2 ? 'short2' : 'short', b, [low + 12, x, low + 24, x][i % 4], .3, v); if (high) note('high', b, [x, y, z, y][i % 4] + 12, .25, v); } };
  const tune = (from, list, who, vol, up = 0) => { for (const [b, long, n] of list) for (const w of who) note(w, from + b, n + (w === 'horns' ? -12 : up), long, vol, .03); };
  const THEME = [[0, 1.5, 69], [1.5, .5, 72], [2, 2, 76], [4, 1.5, 77], [5.5, .5, 76], [6, 2, 72], [8, 1.5, 74], [9.5, .5, 77], [10, 2, 81], [12, 1.5, 80], [13.5, .5, 76], [14, 1, 71], [15, 1, 76]];
  const BIG = [...THEME.slice(0, 6), [8, 1.5, 79], [9.5, .5, 76], [10, 1, 72], [11, 1, 76], [12, 1.5, 74], [13.5, .5, 71], [14, 1, 67], [15, 1, 71], [16, 1, 74], [17, 1, 77], [18, 2, 81], [20, 2, 83], [22, 1, 80], [23, 1, 76]];
  const CALM = [[0, 3, 72], [3, 1, 74], [4, 3, 76], [7, 1, 72], [8, 3, 77], [11, 1, 76], [12, 4, 72], [16, 2, 74], [18, 2, 77], [20, 3.5, 76]];
  const roll = (from, to) => { for (let b = from, i = 0; b < to - .01; b += b < from + 2 ? .5 : .25, i++) { const v = .3 + (b - from) / (to - from) * .7; note('snare', b, 0, .3, v); note('timpani', b, at(to - .1)[0] + 12, .4, v * .7); } }, swell = to => { const long = 3; note('swell', to - long, 0, long, 1, .3); };

  // The clock never stops: a tick on each beat, a softer tock on each half beat.
  for (let b = 0; b < BEATS - 1; b++) { const full = b >= 32 && b < 48 || b >= 72 && b < 104; tick(b, b % 2 === 0, full ? .7 : 1); if (b < 104) tick(b + .5, false, full ? .2 : .4); }
  // Title and Street View: low strings and harp, violins far above.
  note('basses', 0, 33, 4, .3, .6); for (const [i, n] of [57, 64, 69].entries()) note('harp', i + 1, n, 3, .8);
  for (let b = 4; b < 16; b += 4) { strings(b, 4, .2 + b / 50); pad(b, at(b).slice(1), 4, 1); note('violins', b, 76, 4, .25 + b / 60, .5); [0, 1, 2, 3, 2, 1].forEach((k, i) => note('harp', b + i * .5, k ? at(b)[k] : at(b)[0] + 12, 2, .9)); } sweep(12, 4, .1); swell(16);
  // Outlines, polygons, models, fronts: the motor starts, then horns, then drums.
  note('drum', 16, 0, 3, .7); motor(16, 24, .5, b => .4 + (b - 16) * .03); motor(24, 31, .25, b => .5 + (b - 24) * .05, true); for (let b = 16; b < 32; b += 4) { strings(b, b < 28 ? 4 : 3, .4 + (b - 16) / 32); pad(b, at(b).slice(1), 4, 1.2, 600 + (b - 16) * 40); if (b >= 20) brass(b, b < 28 ? 4 : 3, (b - 12) / 24); note('timpani', b, at(b)[0] + 12, 2, .6); }
  tune(16, [[8, 4, 77], [12, 3, 80]], ['violins'], .7); roll(28, 31); sweep(24, 7.5); swell(32);
  // The whole orchestra. big adds trumpets and violins an octave higher.
  const tutti = (from, to, list, big) => { motor(from, to, .25, () => .75, true); for (let b = from; b < to; b += 4) { strings(b, 4, .8); brass(b, 3.8, .75); pad(b, at(b).slice(1), 4, 1.4, 1500); for (const [d, v] of [[0, 1], [1.5, .6], [2, .8], [3.5, .6]]) { note('timpani', b + d, at(b)[0] + 12, 1, v); note('drum', b + d, 0, 1.5, v * .6); } for (const d of [1, 3, 3.75]) note('snare', b + d, 0, .3, d > 3 ? .4 : .7); if (b % 8 === 0 && b > from) note('crash', b, 0, 4, .7); }
    tune(from, list, big ? ['violins', 'horns', 'trumpets'] : ['violins', 'horns'], 1); if (big) tune(from, list, ['violins'], .7, 12); };
  boom(32); tutti(32, 48, THEME);
  // A day in 24 ticks: flute and harp at night, strings with the sun, everything towards midnight.
  boom(48); tune(48, CALM, ['flute'], .8); for (let b = 48; b < 72; b++) { const k = (b - 48) / 24; note('harp', b, at(b)[1 + b % 3], 2, .8); note('harp', b + .5, at(b)[1 + (b + 1) % 3] + 12, 2, .6); if (b % 4 === 0) { strings(b, b < 68 ? 4 : 3, .3 + k * .5); pad(b, at(b).slice(1), 4, 1, 450 + k * 900); if (b >= 60) brass(b, b < 68 ? 4 : 3, k * .8); if (b >= 56) note('timpani', b, at(b)[0] + 12, 2, k); } if (b % 2 === 0) note('bells', b, at(b)[1 + b / 2 % 3] + 24, 2, .7); }
  motor(56, 64, .5, b => .35 + (b - 56) * .02); motor(64, 71, .25, b => .45 + (b - 64) * .05, true); tune(48, CALM.slice(6), ['violins'], .8, 12); roll(68, 71); sweep(64, 7.5); swell(72);
  boom(72); tutti(72, 96, BIG, true);
  // Look back: one short chord on each half beat, then the last long one, and the clock runs out alone.
  for (let b = 96; b < 104; b += .5) { const v = b % 1 ? .7 : 1; strings(b, .3, v); brass(b, .3, v); note('timpani', b, at(b)[0] + 12, .5, v); note('drum', b, 0, .6, v * .7); note('violins', b, at(b)[3] + 12, .3, v, .01); note('trumpets', b, at(b)[2] + 12, .3, v * .9); } motor(96, 103.5, .25, () => .7, true); swell(104);
  boom(104); strings(104, 5, .9); brass(104, 4, .9); note('violins', 104, 81, 5, .8, .03); note('violins', 104, 76, 5, .7, .03); note('timpani', 104, 45, 3); pad(104, [57, 60, 64], 6, 1.4, 900); for (const [i, n] of [81, 76, 72, 69].entries()) note('harp', 106 + i, n, 3, .8);
  await Promise.all(loads);
  for (const [b, sets] of Object.entries(due)) { const set = () => sets.forEach(s => s()); if (+b) c.suspend((b - .5) * TICK).then(() => { set(); c.resume(); }); else set(); }
  const a = await c.startRendering(); let top = 0; for (const k of [0, 1]) for (const x of a.getChannelData(k)) top = Math.max(top, Math.abs(x)); for (const k of [0, 1]) a.getChannelData(k).forEach((x, i, d) => { d[i] = Math.tanh(x / top * 1.8) * .92; }); // louder, with soft peaks
  return a;
}
