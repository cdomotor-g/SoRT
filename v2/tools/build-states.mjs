#!/usr/bin/env node
/* SoRT v2 — build-states.mjs
   Writes v2/data/states.json: a light outline of each Australian state and
   territory, so the page can tell which state a site is in and use that
   state's map services (js/regions.js).

     node v2/tools/build-states.mjs

   Source: the Australian Bureau of Statistics' state and territory boundaries
   (ASGS Edition 3, 2021), © Commonwealth of Australia, CC BY 4.0.

   Only the borders between states need to be close: a point that lands in
   none of the outlines (offshore, or in a bay the simplified coast cut off)
   goes with the nearest state. So small islands are dropped, the borders are
   simplified to within about 250 m and the coast to about 2 km. Re-run it
   only if a border moves. */
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, '..', 'data', 'states.json');
const LAYER = 'https://geo.abs.gov.au/arcgis/rest/services/ASGS2021/STE/MapServer/0';
const CODES = { 1: 'nsw', 2: 'vic', 3: 'qld', 4: 'sa', 5: 'wa', 6: 'tas', 7: 'nt', 8: 'act' };   // 9: Other Territories, left out
const TOL = 0.0025;          // degrees (~250 m), along a border with another state
const COAST_TOL = 0.02;      // degrees (~2 km), along the coast: a point off it goes to the nearest state anyway
const NEAR = 0.03;           // a vertex this close to another state's outline is on a border
const MIN_AREA = 0.004;      // square degrees (~40 km²): smaller islands are dropped

async function getJson(url, tries = 4) {
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(180000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const j = await res.json();
      if (j.error) throw new Error(JSON.stringify(j.error));
      return j;
    } catch (e) {
      if (i >= tries - 1) throw e;
      await new Promise(r => setTimeout(r, 2000 * 2 ** i));
    }
  }
}
function area(ring) {
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) a += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1]);
  return Math.abs(a / 2);
}
// Douglas–Peucker, in degrees (fine for deciding which state).
function simplify(pts, tol) {
  if (pts.length < 4) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    let best = -1, bi = -1;
    const [ax, ay] = pts[a], [bx, by] = pts[b], dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = pts[i];
      let t = L ? ((px - ax) * dx + (py - ay) * dy) / L : 0; t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
      if (d > best) { best = d; bi = i; }
    }
    if (best > tol) { keep[bi] = 1; stack.push([a, bi], [bi, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

// Simplify a ring, keeping border runs close and coast runs coarse.
function simplifyRing(ring, isBorder) {
  const flags = ring.map(isBorder), out = [];
  let i = 0;
  while (i < ring.length) {
    let j = i;
    while (j + 1 < ring.length && flags[j + 1] === flags[i]) j++;
    const run = ring.slice(Math.max(0, i - 1), j + 1);         // overlap one vertex so the runs join
    const s = simplify(run, flags[i] ? TOL : COAST_TOL);
    (out.length ? s.slice(1) : s).forEach(p => out.push(p));
    i = j + 1;
  }
  return out;
}
// A coarse grid of every state's vertices, to tell border vertices from coast ones.
function gridOf(all) {
  const g = new Map(), k = (x, y) => `${Math.floor(x / NEAR)},${Math.floor(y / NEAR)}`;
  all.forEach(({ code, rings }) => rings.forEach(r => r.forEach(([x, y]) => { const key = k(x, y); if (!g.has(key)) g.set(key, new Set()); g.get(key).add(code); })));
  return (code, [x, y]) => {
    const cx = Math.floor(x / NEAR), cy = Math.floor(y / NEAR);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const s = g.get(`${cx + dx},${cy + dy}`); if (s && [...s].some(c => c !== code)) return true; }
    return false;
  };
}

async function main() {
  const raw = [];
  for (const [num, code] of Object.entries(CODES)) {
    const q = new URLSearchParams({ where: `state_code_2021='${num}'`, outFields: 'state_code_2021,state_name_2021', returnGeometry: 'true',
      outSR: '4326', maxAllowableOffset: String(TOL / 2), geometryPrecision: '4', f: 'geojson' });
    const j = await getJson(`${LAYER}/query?${q}`);
    const f = (j.features || [])[0];
    if (!f) throw new Error(`no outline for ${code}`);
    const g = f.geometry, polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
    raw.push({ code, name: f.properties.state_name_2021, rings: polys.map(p => p[0]).filter(r => area(r) >= MIN_AREA) });
  }
  const onBorder = gridOf(raw);
  const states = raw.map(({ code, name, rings }) => {
    const out = rings.map(r => simplifyRing(r, p => onBorder(code, p)).map(([x, y]) => [+x.toFixed(3), +y.toFixed(3)]));
    console.log(code, out.length, 'rings,', out.reduce((n, r) => n + r.length, 0), 'points');
    return { code, name, rings: out };
  });
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, JSON.stringify({ source: 'ABS ASGS 2021 states and territories, simplified (borders ~250 m, coast ~2 km); © Commonwealth of Australia, CC BY 4.0', states }) + '\n');
  console.log('wrote', OUT);
}
main().catch(e => { console.error(e); process.exit(1); });
