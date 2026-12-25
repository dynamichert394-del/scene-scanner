// Map helpers: no DOM, no network. Units are metres, x is east, z is south.
const rad = Math.PI / 180;

export const toLocal = (lat, lon, o) => [(lon - o.lon) * 111320 * Math.cos(o.lat * rad), -(lat - o.lat) * 110540];

// Building outlines from an Overpass reply, in metres around the origin.
export function buildings(json, lat, lon) {
  const o = { lat, lon };
  return (json.elements || []).filter(e => e.geometry?.length > 3).map(e => {
    const t = e.tags || {}, tall = parseFloat(t.height), lv = parseFloat(t['building:levels']);
    return { name: String(t.name || ''), known: tall > 0 || lv > 0, height: tall > 0 ? tall : lv > 0 ? lv * 3.2 : 7,
      ring: e.geometry.map(p => toLocal(p.lat, p.lon, o)) };
  });
}

// Reads "lat, lon" or a Google Maps link. Returns [lat, lon], plus the heading when a Street View link carries one.
export function parseLatLon(s) {
  const t = String(s).trim().replace(/%2C/gi, ','), n = '(-?\\d+(?:\\.\\d+)?)', at = p => t.match(new RegExp(p));
  const link = /^https?:/i.test(t), view = link && at(`@${n},${n},3a,`);
  // In a place link the pin (!3d!4d) is the place itself, while @ is only the middle of the screen.
  const m = link ? view || at(`!3d${n}!4d${n}`) || at(`@${n},${n}`) || at(`[?&](?:viewpoint|query|q|ll|cbll)=${n},\\+?${n}`) : at(`^${n}\\s*[, ]\\s*${n}$`);
  if (!m || Math.abs(m[1]) > 90 || Math.abs(m[2]) > 180) return null;
  const h = view && at(`3a,[^/]*?${n}h`); return h ? [+m[1], +m[2], +h[1]] : [+m[1], +m[2]];
}

// Web-map pixels at a zoom level, and back.
export const toPx = (lat, lon, z) => [(lon + 180) / 360 * 256 * 2 ** z, (1 - Math.asinh(Math.tan(lat * rad)) / Math.PI) / 2 * 256 * 2 ** z];
export const fromPx = (x, y, z) => [Math.atan(Math.sinh(Math.PI * (1 - 2 * y / (256 * 2 ** z)))) / rad, x / (256 * 2 ** z) * 360 - 180];
// Web-map tile that holds a point.
export const tileXY = (lat, lon, z) => toPx(lat, lon, z).map(v => Math.floor(v / 256));
