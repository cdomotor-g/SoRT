#!/usr/bin/env node
/* SoRT v2 — build-bureau-licences.mjs
   Writes v2/data/bureau-licences.json: the Bureau of Meteorology's ACMA radio
   licences (licence number, kind — point to point, point to multipoint —,
   site name and position, frequencies, power). The ACMA Licence question uses
   it to name the nearest Bureau licence within 30 km of a station when
   Flood-Net records none for the station itself (js/floodnet.js).

     node v2/tools/build-bureau-licences.mjs

   Source: Flood-Net's copy of the ACMA register (floodwarning.net/data/
   acma-licensing.json, refreshed daily from the ACMA's Spectra RRL bulk
   extract). It covers transmitters within 60 km of a Flood-Net repeater —
   where SoRT's stations are. The page can't read that file itself (the site
   doesn't allow other pages to), so this snapshot is kept here: re-run it
   now and then. Contains data from the Australian Communications and Media
   Authority, Register of Radiocommunications Licences (CC BY 4.0). */
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, '..', 'data', 'bureau-licences.json');
const SRC = 'https://floodwarning.net/data/acma-licensing.json';

const res = await fetch(SRC);
if (!res.ok) { console.error(`✗ ${SRC}: HTTP ${res.status}`); process.exit(1); }
const d = await res.json();
const C = d.meta.columns;
const col = (table, name) => C[table].indexOf(name);
const isBureau = c => /bureau of meteorology/i.test(`${c[col('clients', 'name')]} ${c[col('clients', 'trading_name')]}`);
const bureau = new Set(d.clients.map((c, i) => (isBureau(c) ? i : -1)).filter(i => i >= 0));
if (!bureau.size) { console.error('✗ no Bureau of Meteorology licensee in the extract'); process.exit(1); }

const byKey = new Map();
d.transmitters.forEach(t => {
  const li = t[col('transmitters', 'licence')], L = d.licences[li];
  if (!bureau.has(L[col('licences', 'client')])) return;
  const s = d.sites[t[col('transmitters', 'site')]];
  const key = `${L[col('licences', 'number')]}@${s[col('sites', 'id')]}`;
  let e = byKey.get(key);
  if (!e) {
    const kind = d.kinds[L[col('licences', 'kind')]] || [];
    e = { licence: L[col('licences', 'number')], kind: kind[1] || kind[0] || '', status: L[col('licences', 'status')],
      expiry: L[col('licences', 'expiry')], site: s[col('sites', 'name')], lat: s[col('sites', 'lat')], lon: s[col('sites', 'lon')],
      state: s[col('sites', 'state')], mhz: [], txW: null };
    byKey.set(key, e);
  }
  const f = t[col('transmitters', 'f_mhz')], w = t[col('transmitters', 'tx_w')];
  if (f != null && !e.mhz.includes(f)) e.mhz.push(f);
  if (w != null) e.txW = Math.max(e.txW || 0, w);
});
const licences = [...byKey.values()].map(e => ({ ...e, mhz: e.mhz.sort((a, b) => a - b) }))
  .sort((a, b) => a.licence.localeCompare(b.licence, 'en', { numeric: true }));
const out = { meta: { source: SRC, source_date: d.meta.source_date, built: new Date().toISOString().slice(0, 10),
  covers: 'Bureau of Meteorology transmitters within 60 km of a Flood-Net repeater', attribution: d.meta.attribution }, licences };
writeFileSync(OUT, JSON.stringify(out, null, 0).replace(/\},\{/g, '},\n{') + '\n');
console.log(`✓ ${OUT}: ${licences.length} licence sites (register extract of ${d.meta.source_date})`);
