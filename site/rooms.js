/* Which rooms are lit. Every room has its own times, so no two buildings and no two floors switch together.
   The rules stand here twice: in JavaScript for browsers without WebGL and for tests, and as a shader. Change both. */
/* Lit rooms. Buildings come in 16 groups: 0 to 7 are offices and 8 to 15 are homes. This is the share of rooms with light at a minute of the day. */
export function litShare(group, min) {
  // Offices start from 8:00. Five of the eight groups go dark from 18:00, the others at 23:00.
  if (group < 8) return min >= 480 + group % 4 * 10 && min < (group < 5 ? 1080 + group * 6 : 1380) ? (min < 1080 ? .34 : .42) : .13;
  return min < 60 ? .32 : min < 300 ? .18 : min < 480 ? .28 : min < 1020 ? .12 : min < 1080 ? .24 : min < 1380 ? .45 : .34;
}
/* How bright a room is t seconds after its switch, from 0 to 1: one or two dim blinks, then it grows bright. A quarter of the rooms, by h, light up at once. */
export function flicker(t, h) {
  if (t < 0) return 0; if (h < .25) return 1; if (t < .1) return .28; if (t < .32) return .03; if (h > .6) { if (t < .42) return .34; if (t < .7) return .05; }
  const k = Math.min(1, (t - (h > .6 ? .7 : .32)) / .9); return .18 + .82 * k * k * (3 - 2 * k);
}
const mod = (a, b) => a - Math.floor(a / b) * b;
export const rnd = (a, b, c) => { let p = mod(a * .1031, 1), q = mod(b * .103, 1), r = mod(c * .0973, 1); const d = p * (q + 33.33) + q * (p + 33.33) + r * (r + 33.33); p += d; q += d; r += d; return mod((p + q) * r, 1); };
// BLINK: a light is steady after so many seconds. GAP: minutes of the shown time between neighbours on a floor.
export const BLINK = 1.7, GAP = .1;
/* Room x on floor y of the building with number own. c: { minute, pace, blink }. minute runs over four days, and it alone decides which rooms are lit,
   so they follow a dragged clock and stand still while time is paused. pace: minutes that pass in a real second. blink: 0 for no blinking. Gives how bright it is and the numbers h and k that set its colour. */
export const room = { on: 0, h: 0, k: 0 };
export function light(x, y, own, group, c) {
  // On three of ten office floors all rooms follow one plan, one room after another along the walls.
  const office = group < 8, whole = office && rnd(y, own, 31) < .3, id = whole ? 0 : x, h = room.h = rnd(id, y, own), k = room.k = rnd(id, y, own + 17), step = mod(x, 64);
  const lag = whole ? step * GAP : 0, shift = rnd(own, 1, 61) * 12 + rnd(y, own, 62) * 10 + rnd(id, y, own + 63) * 8, eats = office && rnd(y, own, 23) < .5, noon = eats ? rnd(y, own, 64) * 20 + rnd(id, y, own + 65) * 8 : 0, h2 = rnd(x, y, own + 71), k2 = rnd(x, y, own + 72);
  // On an office floor two to four dark rooms lie between lit ones: of twelve in a row only three can be lit.
  const slot = mod(x + Math.floor(rnd(y, own, 73) * 12), 12), place = !office || slot === 0 || slot === 3 || slot === 7;
  const lit = at => {
    const m = at - lag, turn = Math.floor(m / (30 + 30 * k) + h), few = Math.floor(at / (8 + 17 * k2) + h2); if (eats) { const a = mod(m - noon, 1440); if (a >= 720 && a < 780) return false; }
    // Now and then someone switches off a single room for 8 to 25 minutes.
    return place && rnd(id + turn * 7, y + turn * 7, own + turn) <= litShare(group, mod(m - shift, 1440)) * (office ? 1.8 : .7) && rnd(x + few * 3, y + few * 5, own + few + 50) >= .16;
  };
  const ago = s => lit(c.minute - s * c.pace);
  room.on = +ago(0); if (!room.on || !c.blink || ago(BLINK)) return room;
  let lo = 0, hi = BLINK; for (let i = 0; i < 5; i++) { const s = (lo + hi) / 2; if (ago(s)) lo = s; else hi = s; } room.on = flicker(lo, rnd(x, y, own + 5)); return room;
}
export const SHADER = `
uniform float minute, pace, blink;
float rnd( vec3 p ) { p = fract( p * vec3( .1031, .1030, .0973 ) ); p += dot( p, p.yxz + 33.33 ); return fract( ( p.x + p.y ) * p.z ); }
float litShare( float g, float m ) {
  if ( g < 7.5 ) return m >= 480.0 + mod( g, 4.0 ) * 10.0 && m < ( g < 4.5 ? 1080.0 + g * 6.0 : 1380.0 ) ? ( m < 1080.0 ? .34 : .42 ) : .13;
  return m < 60.0 ? .32 : m < 300.0 ? .18 : m < 480.0 ? .28 : m < 1020.0 ? .12 : m < 1080.0 ? .24 : m < 1380.0 ? .45 : .34;
}
float flicker( float t, float h ) {
  if ( h < .25 ) return 1.0; if ( t < .1 ) return .28; if ( t < .32 ) return .03; if ( h > .6 ) { if ( t < .42 ) return .34; if ( t < .7 ) return .05; }
  return .18 + .82 * smoothstep( 0.0, 1.0, ( t - ( h > .6 ? .7 : .32 ) ) / .9 );
}
struct Room { float x, y, own, group, id, h, k, lag, shift, noon, h2, k2; bool eats, office, place; };
bool ago( Room r, float s ) {
  float at = minute - s * pace, m = at - r.lag, turn = floor( m / ( 30.0 + 30.0 * r.k ) + r.h ), few = floor( at / ( 8.0 + 17.0 * r.k2 ) + r.h2 ), a = mod( m - r.noon, 1440.0 );
  if ( r.eats && a >= 720.0 && a < 780.0 ) return false;
  return r.place && rnd( vec3( r.id + turn * 7.0, r.y + turn * 7.0, r.own + turn ) ) <= litShare( r.group, mod( m - r.shift, 1440.0 ) ) * ( r.office ? 1.8 : .7 ) && rnd( vec3( r.x + few * 3.0, r.y + few * 5.0, r.own + few + 50.0 ) ) >= .16;
}
// How bright it is, h and k.
vec3 light( vec2 cell, float own, float group ) {
  Room r; r.x = cell.x; r.y = cell.y; r.own = own; r.group = group; bool office = group < 7.5, whole = office && rnd( vec3( r.y, own, 31.0 ) ) < .3; float step = mod( r.x, 64.0 );
  float slot = mod( r.x + floor( rnd( vec3( r.y, own, 73.0 ) ) * 12.0 ), 12.0 ); r.office = office; r.place = ! office || slot < .5 || abs( slot - 3.0 ) < .5 || abs( slot - 7.0 ) < .5;
  r.id = whole ? 0.0 : r.x; r.h = rnd( vec3( r.id, r.y, own ) ); r.k = rnd( vec3( r.id, r.y, own + 17.0 ) ); r.lag = whole ? step * ${GAP} : 0.0; r.eats = office && rnd( vec3( r.y, own, 23.0 ) ) < .5;
  r.shift = rnd( vec3( own, 1.0, 61.0 ) ) * 12.0 + rnd( vec3( r.y, own, 62.0 ) ) * 10.0 + rnd( vec3( r.id, r.y, own + 63.0 ) ) * 8.0; r.noon = r.eats ? rnd( vec3( r.y, own, 64.0 ) ) * 20.0 + rnd( vec3( r.id, r.y, own + 65.0 ) ) * 8.0 : 0.0;
  r.h2 = rnd( vec3( r.x, r.y, own + 71.0 ) ); r.k2 = rnd( vec3( r.x, r.y, own + 72.0 ) );
  float on = ago( r, 0.0 ) ? 1.0 : 0.0;
  if ( on > .5 && blink > .5 && ! ago( r, ${BLINK} ) ) { float lo = 0.0, hi = ${BLINK}; for ( int i = 0; i < 5; i ++ ) { float s = ( lo + hi ) * .5; if ( ago( r, s ) ) lo = s; else hi = s; } on = flicker( lo, rnd( vec3( cell, own + 5.0 ) ) ); }
  return vec3( on, r.h, r.k );
}
`;
