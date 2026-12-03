/* SoRT v2 — regions.js
   Which state a site is in, and that state's map services — in one table, so
   the map (js/map.js), the distance to the sea (js/coast.js) and the acid
   sulfate soil maps (js/soil.js) work wherever a station is.

   Which state: data/states.json (made by tools/build-states.mjs from the ABS's
   state boundaries), loaded once. Until it arrives, a rough box per state
   stands in. A point inside no outline (offshore, an island left out) goes
   with the nearest state within 700 km (Lord Howe and Willis Islands
   included); further out, none.

   The services. Each state lists what it has; anything it leaves out falls
   back to NATIONAL (world imagery and place names), or to nothing (the map
   says that layer isn't available there). To add a state: fill in its entry
   below — the field names say what each part is, and Queensland and New South
   Wales show both ways a layer can be described. The `kind` on marks,
   bridges and soil picks the code that reads that state's data (map.js and
   soil.js each have one reader per kind). */
(function (G) {
  'use strict';
  const S = G.SoRT = G.SoRT || {};
  const U = () => S.util;

  const NAMES = { qld: 'Queensland', nsw: 'New South Wales', vic: 'Victoria', sa: 'South Australia', wa: 'Western Australia', tas: 'Tasmania', nt: 'the Northern Territory', act: 'the ACT' };
  const SHORT = { qld: 'Queensland', nsw: 'NSW', vic: 'Victoria', sa: 'South Australia', wa: 'Western Australia', tas: 'Tasmania', nt: 'the Northern Territory', act: 'the ACT' };
  const NSW_SIX = 'https://portal.spatial.nsw.gov.au/server/rest/services';
  const VIC_AGOL = 'https://services-ap1.arcgis.com/P744lA0wf4LlBZ84/arcgis/rest/services';

  /* ---------------- each state's services ---------------- */
  const SERVICES = {
    qld: {
      imagery: { url: 'https://spatial-img.information.qld.gov.au/arcgis/rest/services/Basemaps/LatestStateProgram_AllUsers/ImageServer', type: 'image', label: 'Queensland’s State imagery' },
      labels: { url: 'https://spatial-gis.information.qld.gov.au/arcgis/rest/services/Basemaps/QldImageryLabel/MapServer', type: 'map' },
      contours: { url: 'https://spatial-gis.information.qld.gov.au/arcgis/rest/services/Elevation/Contours/MapServer',
        // Each interval its own sublayer (probed by name too; these are v1's confirmed ids).
        options: { 1: { sublayer: 30 }, 5: { sublayer: 20 }, 10: { sublayer: 10 } }, preferred: '5', probe: true, lidar: true },
      cadastre: { url: 'https://spatial-gis.information.qld.gov.au/arcgis/rest/services/PlanningCadastre/LandParcelPropertyFramework/MapServer',
        parcels: 4, lot: 'lot', plan: 'plan', road: 'resolve' },   // the road reserve: found by v1's resolver (a road sublayer, else road parcels)
      rail: { url: 'https://spatial-gis.information.qld.gov.au/arcgis/rest/services/Transportation/OtherTransport/MapServer', resolve: true, fallback: [155, 156, 157, 158] },
      marks: { kind: 'qld', url: 'https://spatial-gis.information.qld.gov.au/arcgis/rest/services/Location/SurveyControl/MapServer',
        reportBase: 'https://qspatial.information.qld.gov.au/SurveyReport/', source: 'QSpatial',
        credit: 'State survey marks © State of Queensland (Department of Resources)' },
      bridges: { kind: 'qld', authority: 'Transport and Main Roads', authorityShort: 'TMR',
        stateRoads: 'https://spatial-gis.information.qld.gov.au/arcgis/rest/services/Transportation/StateRoadInformation/MapServer',
        roadsAndTracks: 'https://spatial-gis.information.qld.gov.au/arcgis/rest/services/Transportation/RoadsAndTracks/MapServer',
        // QLDTraffic's road lookup: for a point, the council, the TMR district and
        // TMR's state centre, each with a phone and an email. Keyless and open to
        // other sites, but not a published interface (Flood-Net's docs/road-owners.md).
        roadLookup: 'https://r8s97t2t19.execute-api.ap-southeast-2.amazonaws.com/prod/lookuproad',
        parks: 'Queensland Parks and Wildlife Service',
        note: 'Bridges © State of Queensland (Transport and Main Roads; Department of Natural Resources and Mines, Manufacturing and Regional and Rural Development): TMR’s register of State-controlled bridges and Queensland Roads and Tracks. A bridge not on TMR’s register is managed with the road it carries. Contacts from QLDTraffic’s road lookup. A guide to who to ask, not a permit.' },
      coast: { url: 'https://spatial-gis.information.qld.gov.au/arcgis/rest/services/Oceans/CoastalWaters/MapServer/17',
        where: "feature_type IN ('Coastline','Coastline Junction')", surf: 'data/surf-coast.json', source: 'QSpatial’s Queensland coastline',
        credit: 'Coastline: QSpatial, © State of Queensland, CC BY 4.0.' },
      soil: { kind: 'qld', url: 'https://spatial-gis.information.qld.gov.au/arcgis/rest/services/GeoscientificInformation/SoilsAndLandResource/MapServer',
        maps: [{ id: 1902, scale: '1:25 000' }, { id: 1952, scale: '1:50 000' }, { id: 2002, scale: '1:100 000' }], atlas: 2052, sites: 1850,
        source: 'Queensland’s acid sulfate soil maps', short: 'Queensland' },
      attribution: '© State of Queensland (Department of Natural Resources and Mines; Department of Resources; Transport and Main Roads) — CC BY 4.0',
      credit: '© State of Queensland — CC BY 4.0'
    },
    nsw: {
      imagery: { url: 'https://maps.six.nsw.gov.au/arcgis/rest/services/public/NSW_Imagery/MapServer', type: 'tile', label: 'NSW imagery (SIX Maps)' },
      // No NSW place-name layer to lay over imagery: the national one stands in.
      contours: { url: `${NSW_SIX}/NSW_Elevation_and_Depth_Theme/MapServer`, layer: 2,
        // One layer at 2 m (rural areas often coarser), thinned by height for the wider intervals.
        options: { 2: { where: null }, 10: { where: 'MOD(elevation,10)=0' }, 20: { where: 'MOD(elevation,20)=0' } }, preferred: '10' },
      cadastre: { url: `${NSW_SIX}/NSW_Land_Parcel_Property_Theme/MapServer`, parcels: 8, lot: 'lotnumber', plan: 'planlabel',
        road: { sublayer: 6, where: '1=1', source: 'NSW cadastre “Road” layer' } },
      rail: { url: `${NSW_SIX}/NSW_Transport_Theme/MapServer`, sublayers: [7] },
      marks: { kind: 'nsw', url: `${NSW_SIX}/SurveyMarkGDA2020/MapServer/0`, source: 'NSW SCIMS',
        credit: 'State survey marks © Spatial Services, NSW Department of Customer Service (SCIMS), CC BY 4.0' },
      bridges: { kind: 'nsw', authority: 'Transport for NSW', authorityShort: 'TfNSW',
        roads: `${NSW_SIX}/NSW_Transport_Theme/MapServer/5`,
        // Transport for NSW's road network categorisation: State roads (layer 0, TfNSW's)
        // and Regional roads (layer 1, the councils', with State funding).
        categorised: 'https://services6.arcgis.com/LHYr6B7cFUs40aCx/arcgis/rest/services/NSW_Roads_Network_Categorisation_vw/FeatureServer',
        admin: `${NSW_SIX}/NSW_Administrative_Boundaries_Theme/MapServer`, lga: 8, npws: 6, forest: 3,
        parks: 'NSW National Parks and Wildlife Service', forests: 'Forestry Corporation of NSW',
        note: 'Bridges © Spatial Services, NSW Department of Customer Service (NSW Transport Theme road segments on bridges) and Transport for NSW (road network categorisation), CC BY 4.0. A State road is Transport for NSW’s; a Regional or local road the council’s. A guide to who to ask, not a permit.' },
      coast: { url: `${NSW_SIX}/NSW_Water_Theme/MapServer/4`, where: '1=1', surf: 'data/surf-coast-nsw.json', source: 'NSW Spatial Services’ coastline',
        credit: 'Coastline: NSW Spatial Services, © NSW Department of Customer Service, CC BY 4.0.' },
      soil: { kind: 'nsw', url: 'https://mapprod3.environment.nsw.gov.au/arcgis/rest/services/Soil/AcidSulfateSoilRisk_Probability/MapServer/2',
        plan: 'https://mapprod3.environment.nsw.gov.au/arcgis/rest/services/Planning/Protection/MapServer/1',
        source: 'NSW’s acid sulfate soil risk maps', short: 'NSW' },
      attribution: '© Spatial Services, NSW Department of Customer Service; Transport for NSW — CC BY 4.0',
      credit: '© NSW Spatial Services — CC BY 4.0'
    },
    vic: {
      // Victoria's imagery (Vicmap Basemaps) needs a login, so world imagery stands in. Everything below is
      // Vicmap's open data on the State's ArcGIS Online host — features you can query, not drawn maps.
      contours: { url: `${VIC_AGOL}/Vicmap_Elevation_STATEWIDE_10_to_20_metre/FeatureServer`, layer: 6,
        // One layer at 10 m (metro areas have finer 1–5 m contours in another service, not used yet), thinned for the wider intervals.
        options: { 10: { where: null }, 20: { where: 'MOD(altitude,20)=0' }, 50: { where: 'MOD(altitude,50)=0' } }, preferred: '10' },
      cadastre: { url: `${VIC_AGOL}/Vicmap_Parcel/FeatureServer`, parcels: 0, lot: 'parcel_lot_number', plan: 'parcel_plan_number',
        road: { sublayer: 0, where: "parcel_road = 'Y'", source: 'Vicmap parcels marked as road' } },
      rail: { url: `${VIC_AGOL}/Vicmap_Transport/FeatureServer`, layer: 3, where: "feature_type_code IN ('railway','rail_siding','rail_tourist')" },
      marks: { kind: 'vic', url: `${VIC_AGOL}/Vicmap_Position/FeatureServer/0`, source: 'Vicmap Position',
        credit: 'State survey marks © State of Victoria (Department of Transport and Planning), CC BY 4.0' },
      bridges: { kind: 'vic', authority: 'Department of Transport and Planning', authorityShort: 'DTP',
        roads: `${VIC_AGOL}/Vicmap_Transport/FeatureServer/1`, lga: `${VIC_AGOL}/Vicmap_Admin/FeatureServer/9`,
        note: 'Bridges © State of Victoria (Department of Transport and Planning, Vicmap Transport), CC BY 4.0. A freeway, highway or arterial road is the Department of Transport and Planning’s (VicRoads); any other road, the council’s. A guide to who to ask, not a permit.' },
      // No Victorian coastline or acid sulfate soil service found that answers without a login: the page says so.
      attribution: '© State of Victoria (Department of Transport and Planning; Vicmap) — CC BY 4.0',
      credit: '© State of Victoria — CC BY 4.0'
    },
    sa: {
      // South Australia: imagery has no statewide open service (world imagery stands in); survey marks, bridges, coastline and
      // soil maps wait on services that need no login. These come from Location SA's open map servers (licence not stated there).
      contours: { url: 'https://maps.sa.gov.au/arcgis/rest/services/BaseMaps/Topographic_wmas/MapServer', layer: 93,
        // Spacing varies (rural 10 m; towns finer), so the choices thin by height rather than promise an interval.
        options: { 10: { where: 'MOD(ELEVATION,10)=0' }, 50: { where: 'MOD(ELEVATION,50)=0' } }, preferred: '10' },
      // The full land parcel database, as carried by an electricity-assets service: the only keyless copy found, so it may move.
      cadastre: { url: 'https://location.sa.gov.au/server6/rest/services/Transport/ElectricalAssets/MapServer', parcels: 8, lot: 'parcel', plan: 'planparcel', road: false },
      rail: { url: 'https://maps.sa.gov.au/arcgis/rest/services/BaseMaps/Topographic_wmas/MapServer', layer: 40, where: '1=1' },
      attribution: '© Government of South Australia (Location SA)',
      credit: '© Government of South Australia'
    }
    // wa, tas, nt, act: not filled in yet — the national layers stand in.
  };
  const NATIONAL = {
    imagery: { url: 'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer', type: 'tile', label: 'world imagery (Esri)' },
    labels: { url: 'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer', type: 'tile' },
    attribution: 'Imagery and place names: Esri, Maxar, Earthstar Geographics and the GIS User Community',
    credit: 'Imagery © Esri and its partners'
  };
  // What the map does with a state: its own layers where it has them, the national ones where it doesn't.
  function services(code) {
    const own = SERVICES[code] || {};
    return Object.assign({ code: code || '', name: code ? NAMES[code] : 'Australia', short: code ? SHORT[code] : 'Australia', own: !!SERVICES[code] },
      { imagery: NATIONAL.imagery, labels: NATIONAL.labels }, own,
      { attribution: [own.attribution, own.imagery && own.labels ? null : NATIONAL.attribution].filter(Boolean).join(' · '),
        credit: [own.credit, own.imagery && own.labels ? null : NATIONAL.credit].filter(Boolean).join(' · ') });
  }

  /* ---------------- which state ---------------- */
  // Rough boxes for before the outlines arrive (first match wins: the small ones first).
  // The Queensland–NSW border, roughly (west to east), for the box guess.
  const QLD_NSW = [[141, -29], [148.9, -29], [149.5, -28.6], [150.8, -28.6], [151.6, -28.85], [152.1, -28.6], [152.6, -28.3], [153.0, -28.3], [153.6, -28.16]];
  const borderLat = lon => { for (let i = 1; i < QLD_NSW.length; i++) { const [x0, y0] = QLD_NSW[i - 1], [x1, y1] = QLD_NSW[i]; if (lon <= x1) return y0 + (y1 - y0) * Math.max(0, (lon - x0) / (x1 - x0)); } return QLD_NSW[QLD_NSW.length - 1][1]; };
  const BOXES = [
    ['act', 148.76, -35.93, 149.4, -35.12], ['tas', 143.5, -44, 148.6, -39.2],
    ['qld', 138, -29.2, 154, -9, (lat, lon) => lon < 141 || lat > borderLat(lon)], ['nsw', 141, -37.6, 154, -28.15], ['vic', 140.96, -39.2, 150.1, -33.98],
    ['sa', 129, -38.1, 141, -26], ['nt', 129, -26, 138, -10.5], ['wa', 112, -35.2, 129, -13.6]
  ];
  const R = { outlines: null, p: null, listeners: [] };
  const V = ((G.document && document.currentScript && /[?&]v=([^&]+)/.exec(document.currentScript.src)) || [])[1] || '';

  function load() {
    if (R.p) return R.p;
    R.p = U().fetchJson(`data/states.json${V ? '?v=' + V : ''}`, { timeoutMs: 20000 })
      .then(d => {
        if (!d || !Array.isArray(d.states)) throw new Error('the state outlines are unreadable');
        // ACT first: NSW's outline goes round it.
        R.outlines = d.states.slice().sort((a, b) => (a.code === 'act' ? -1 : b.code === 'act' ? 1 : 0))
          .map(s => ({ code: s.code, rings: s.rings.map(r => ({ r, box: r.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [Infinity, Infinity, -Infinity, -Infinity]) })) }));
        R.listeners.slice().forEach(fn => { try { fn(); } catch (_) { /* a listener's own trouble */ } });
        return R.outlines;
      })
      .catch(e => { R.p = null; throw e; });
    return R.p;
  }
  function inRing(x, y, r) {
    let c = false;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [xi, yi] = r[i], [xj, yj] = r[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  // Kilometres from a point to a ring's edge (flat, fine at this scale).
  function toRingKm(lon, lat, r) {
    const kx = 111.32 * Math.cos(lat * Math.PI / 180), ky = 110.57;
    let best = Infinity;
    for (let i = 1; i < r.length; i++) {
      const ax = (r[i - 1][0] - lon) * kx, ay = (r[i - 1][1] - lat) * ky, bx = (r[i][0] - lon) * kx, by = (r[i][1] - lat) * ky;
      const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, t = l2 > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
      best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
    }
    return best;
  }
  const memo = new Map();
  // The state code ('qld', 'nsw', …) for a point, or '' (outside Australia, or not known).
  function at(lat, lon) {
    if (lat == null || lon == null || !isFinite(lat) || !isFinite(lon)) return '';
    if (!R.outlines) { load().catch(() => null); const b = BOXES.find(([, x0, y0, x1, y1, ok]) => lon >= x0 && lon <= x1 && lat >= y0 && lat <= y1 && (!ok || ok(lat, lon))); return b ? b[0] : ''; }
    const k = `${lat.toFixed(4)},${lon.toFixed(4)}`;
    if (memo.has(k)) return memo.get(k);
    let code = '';
    for (const s of R.outlines) {
      if (s.rings.some(({ r, box }) => lon >= box[0] && lon <= box[2] && lat >= box[1] && lat <= box[3] && inRing(lon, lat, r))) { code = s.code; break; }
    }
    if (!code) {
      let best = 700;
      R.outlines.forEach(s => s.rings.forEach(({ r, box }) => {
        if (lon < box[0] - 8 || lon > box[2] + 8 || lat < box[1] - 7 || lat > box[3] + 7) return;
        const d = toRingKm(lon, lat, r); if (d < best) { best = d; code = s.code; }
      }));
    }
    if (memo.size > 500) memo.clear();
    memo.set(k, code);
    return code;
  }
  // Called once the outlines have arrived (a state may then read differently from the box guess).
  function onReady(fn) { R.listeners.push(fn); if (R.outlines) fn(); }

  S.regions = { at, services, onReady, load, ready: () => !!R.outlines, name: code => (code ? NAMES[code] || code : 'Australia'), short: code => (code ? SHORT[code] || code : 'Australia'),
    has: (code, part) => !!(SERVICES[code] && SERVICES[code][part]), covered: () => Object.keys(SERVICES), SERVICES, NATIONAL };
  load().catch(() => null);
})(window);
