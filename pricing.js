'use strict';
/**
 * Global Vertical — Canada lane pricing engine.
 *
 * A quote is built around the customer's real address:
 *   1. resolve the destination (postal FSA -> province, city -> coordinates)
 *   2. pick the nearest Global Vertical Canada warehouse (Vancouver / Toronto)
 *   3. price four plans, each with an itemised breakdown:
 *        - warehouse pickup  (head-haul to the nearest warehouse, no last mile)
 *        - standard sea door (head-haul + last-mile from the nearest warehouse)
 *        - fast sea door
 *        - express air door
 *
 * Carrier cost is kept in RMB, converted at the company FX, then margin is
 * applied by volume. The margin is distributed proportionally across the
 * breakdown lines so the lines always add up to the all-in total.
 */

const REGION_META = {
  vancouver: { en: 'Vancouver / BC', zh: '温哥华 / BC', zone: 'metro' },
  calgary: { en: 'Calgary · Edmonton / AB', zh: '卡尔加里 · 埃德蒙顿 / AB', zone: 'metro' },
  winnipeg: { en: 'Winnipeg / MB', zh: '温尼伯 / MB', zone: 'extended' },
  toronto: { en: 'Toronto & GTA / ON', zh: '多伦多及大多地区 / ON', zone: 'metro' },
  ottawa: { en: 'Ottawa / ON', zh: '渥太华 / ON', zone: 'extended' },
  montreal: { en: 'Montreal / QC', zh: '蒙特利尔 / QC', zone: 'metro' },
  quebec: { en: 'Quebec City / QC', zh: '魁北克城 / QC', zone: 'extended' },
  other: { en: 'Other / remote Canada', zh: '其他 / 偏远地区', zone: 'remote' }
};

const PROVINCES = {
  vancouver: 'BC', calgary: 'AB', winnipeg: 'MB', toronto: 'ON',
  ottawa: 'ON', montreal: 'QC', quebec: 'QC', other: 'CA'
};

/** First letter of a Canadian postal code (FSA) -> lane region. */
const FSA_REGION = {
  A: 'other', B: 'other', C: 'other', E: 'other', G: 'quebec', H: 'montreal',
  J: 'montreal', K: 'ottawa', L: 'toronto', M: 'toronto', N: 'toronto',
  P: 'other', R: 'winnipeg', S: 'other', T: 'calgary', V: 'vancouver',
  X: 'other', Y: 'other'
};

const FSA_PROVINCE = {
  A: 'NL', B: 'NS', C: 'PE', E: 'NB', G: 'QC', H: 'QC', J: 'QC', K: 'ON',
  L: 'ON', M: 'ON', N: 'ON', P: 'ON', R: 'MB', S: 'SK', T: 'AB', V: 'BC',
  X: 'NU', Y: 'YT'
};

const CITY_HINTS = [
  [/vancouver|burnaby|richmond|surrey|coquitlam|delta|langley|victoria|kelowna|abbotsford/i, 'vancouver'],
  [/toronto|mississauga|brampton|markham|vaughan|scarborough|etobicoke|north york|oakville|hamilton|london|kitchener|waterloo|windsor|barrie/i, 'toronto'],
  [/ottawa|kanata|nepean|kingston/i, 'ottawa'],
  [/montreal|laval|longueuil|sherbrooke|gatineau/i, 'montreal'],
  [/quebec city|qu[eé]bec|trois-rivi/i, 'quebec'],
  [/calgary|edmonton|red deer|lethbridge|airdrie/i, 'calgary'],
  [/winnipeg|brandon/i, 'winnipeg'],
  [/regina|saskatoon/i, 'other'],
  [/halifax|moncton|fredericton|st\.? john|charlottetown|st\.? johns/i, 'other'],
  [/whitehorse|yellowknife|iqaluit/i, 'other']
];

/* ----------------------------- geography ------------------------------ */

const WAREHOUSES = [
  {
    id: 'van', code: 'CA-ONH-YVR', city: 'Vancouver', cityZh: '温哥华',
    name: 'GV Vancouver warehouse', nameZh: 'GV 温哥华海外仓',
    region: 'vancouver', lat: 49.2827, lng: -123.1207,
    storageDays: 3
  },
  {
    id: 'tor', code: 'CA-ONH-YYZ', city: 'Toronto', cityZh: '多伦多',
    name: 'GV Toronto warehouse', nameZh: 'GV 多伦多海外仓',
    region: 'toronto', lat: 43.6532, lng: -79.3832,
    storageDays: 3
  }
];

const CITY_COORDS = {
  vancouver: [49.2827, -123.1207], victoria: [48.4284, -123.3656], kelowna: [49.888, -119.496],
  abbotsford: [49.0504, -122.3045], 'prince george': [53.9171, -122.7497],
  calgary: [51.0447, -114.0719], edmonton: [53.5461, -113.4938], 'red deer': [52.2681, -113.8112],
  lethbridge: [49.6956, -112.8451], 'fort mcmurray': [56.7264, -111.3810],
  winnipeg: [49.8951, -97.1384], brandon: [49.8483, -99.9501],
  toronto: [43.6532, -79.3832], mississauga: [43.5890, -79.6441], brampton: [43.7315, -79.7624],
  hamilton: [43.2557, -79.8711], london: [42.9849, -81.2453], windsor: [42.3149, -83.0364],
  kitchener: [43.4516, -80.4925], waterloo: [43.4643, -80.5204], barrie: [44.3894, -79.6903],
  ottawa: [45.4215, -75.6972], kingston: [44.2312, -76.4860], sudbury: [46.4917, -80.9930],
  montreal: [45.5019, -73.5674], laval: [45.6066, -73.7124], 'quebec city': [46.8139, -71.2080],
  gatineau: [45.4765, -75.7013], sherbrooke: [45.4042, -71.8929],
  halifax: [44.6488, -63.5752], moncton: [46.0878, -64.7782], fredericton: [45.9636, -66.6431],
  'saint john': [45.2733, -66.0633], charlottetown: [46.2382, -63.1311], "st. john's": [47.5615, -52.7126],
  regina: [50.4452, -104.6189], saskatoon: [52.1332, -106.6700],
  whitehorse: [60.7212, -135.0568], yellowknife: [62.4540, -114.3718], iqaluit: [63.7467, -68.5170]
};

const PROVINCE_CENTROID = {
  BC: [53.7, -127.6], AB: [53.9, -116.6], SK: [54.0, -106.0], MB: [53.8, -98.8],
  ON: [50.0, -85.0], QC: [52.0, -72.0], NB: [46.6, -66.4], NS: [45.0, -63.0],
  PE: [46.4, -63.2], NL: [53.1, -57.6], YT: [64.0, -135.0], NT: [64.8, -124.0],
  NU: [70.0, -90.0], CA: [56.1, -106.3]
};

/** The lane rate already covers linehaul to the regional hub; last-mile is local cartage. */
const REGION_HUB = {
  vancouver: { city: 'Vancouver', cityZh: '温哥华', lat: 49.2827, lng: -123.1207 },
  calgary: { city: 'Calgary', cityZh: '卡尔加里', lat: 51.0447, lng: -114.0719 },
  toronto: { city: 'Toronto', cityZh: '多伦多', lat: 43.6532, lng: -79.3832 },
  ottawa: { city: 'Ottawa', cityZh: '渥太华', lat: 45.4215, lng: -75.6972 },
  montreal: { city: 'Montreal', cityZh: '蒙特利尔', lat: 45.5019, lng: -73.5674 },
  quebec: { city: 'Quebec City', cityZh: '魁北克城', lat: 46.8139, lng: -71.2080 },
  winnipeg: { city: 'Winnipeg', cityZh: '温尼伯', lat: 49.8951, lng: -97.1384 },
  other: null
};

const TIERS = {
  pickup: {
    nameEn: 'Warehouse pickup', nameZh: '海外仓自提', code: 'CA-海A · PICKUP',
    transitEn: '25–45 days to warehouse', transitZh: '25–45 天到仓',
    blurbEn: 'Collected by you at the nearest Global Vertical warehouse. 3 days free storage.',
    blurbZh: '货物到最近的我司海外仓，客户自提。免仓 3 天。'
  },
  seaStd: {
    nameEn: 'Standard sea · door', nameZh: '普船到门', code: 'CA-海A',
    transitEn: '25–45 days door to door', transitZh: '25–45 天门到门',
    blurbEn: 'Ocean freight with local truck delivery — the value lane.',
    blurbZh: '海运 + 本地卡车派送，性价比首选。'
  },
  seaFast: {
    nameEn: 'Fast sea · door', nameZh: '快船到门', code: 'CA-KS',
    transitEn: '17–27 days door to door', transitZh: '17–27 天门到门',
    blurbEn: 'Matson CLX priority vessel with UPS / truck delivery.',
    blurbZh: '美森 CLX 正班船，UPS / 卡车派送。'
  },
  airExpr: {
    nameEn: 'Express air · door', nameZh: '特快空运到门', code: 'CA-HKUPS',
    transitEn: '4–8 days door to door', transitZh: '4–8 天门到门',
    blurbEn: 'Hong Kong UPS blue-label — the fastest DDP lane.',
    blurbZh: '香港 UPS 蓝单直发，最快门到门 DDP。'
  }
};

/* ------------------------------ helpers ------------------------------- */

function normalizePostal(value) {
  return String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function validPostal(value) {
  const p = normalizePostal(value);
  return /^[A-Z]\d[A-Z]\d[A-Z]\d$/.test(p) || /^[A-Z]\d[A-Z]$/.test(p);
}

function detectRegion({ postal, city }) {
  let region = 'other';
  let source = 'none';
  const p = normalizePostal(postal);
  if (p && FSA_REGION[p[0]]) {
    region = FSA_REGION[p[0]];
    source = 'postal';
  } else if (city) {
    for (const [re, key] of CITY_HINTS) {
      if (re.test(city)) { region = key; source = 'city'; break; }
    }
  }
  return { region, source };
}

function detectProvince({ postal, city }) {
  const p = normalizePostal(postal);
  if (p && FSA_PROVINCE[p[0]]) return FSA_PROVINCE[p[0]];
  const region = detectRegion({ postal, city }).region;
  return PROVINCES[region] || 'CA';
}

function haversine(a, b) {
  const R = 6371;
  const dLat = (b.lat - a.lat) * Math.PI / 180;
  const dLng = (b.lng - a.lng) * Math.PI / 180;
  const la1 = a.lat * Math.PI / 180;
  const la2 = b.lat * Math.PI / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Coordinates for the destination: known city -> exact, else province centroid. */
function locateDestination({ postal, city }) {
  const province = detectProvince({ postal, city });
  const key = String(city || '').toLowerCase().trim();
  let coords = CITY_COORDS[key];
  if (!coords && key) {
    const hit = Object.keys(CITY_COORDS).find((k) => key.includes(k) || k.includes(key));
    if (hit) coords = CITY_COORDS[hit];
  }
  if (!coords) coords = PROVINCE_CENTROID[province] || PROVINCE_CENTROID.CA;
  return { province, lat: coords[0], lng: coords[1] };
}

function nearestWarehouse({ postal, city, region }) {
  const dest = locateDestination({ postal, city });
  let best = null;
  for (const w of WAREHOUSES) {
    const km = haversine(dest, w);
    if (!best || km < best.distanceKm) best = { warehouse: w, distanceKm: km };
  }
  const hubCfg = REGION_HUB[region] || {
    city: best.warehouse.city, cityZh: best.warehouse.cityZh,
    lat: best.warehouse.lat, lng: best.warehouse.lng
  };
  const localKm = haversine(dest, hubCfg);
  return { ...dest, ...best, hub: hubCfg, localKm };
}

function cbmToKg(cbm, divisor) {
  return (Number(cbm) || 0) * 1000000 / (divisor || 6000);
}

function pickBand(chargeable, bands) {
  let idx = 0;
  for (let i = 0; i < bands.length; i++) if (chargeable >= bands[i]) idx = i;
  return idx;
}

function marginFor(kg, table) {
  const tiers = table && table.length ? table : [];
  for (const t of tiers) if (t.upTo == null || kg < t.upTo) return Math.min(20, Math.max(8, Number(t.pct)));
  return 8;
}

function doorBand(distanceKm, settings) {
  const bands = (settings.door && settings.door.bands) || [];
  for (const b of bands) {
    if (b.maxKm == null || distanceKm <= b.maxKm) return b;
  }
  return bands[bands.length - 1] || null;
}

function doorFee(distanceKm, addressType, chargeableKg, settings) {
  const band = doorBand(distanceKm, settings);
  if (!band) return { usd: 0, label: '' };
  const bucket = addressType === 'residential' ? (band.res || band.comm) : band.comm;
  if (!bucket) return { usd: 0, label: '' };
  return {
    usd: Math.max(Number(bucket.min) || 0, (Number(bucket.perKg) || 0) * chargeableKg),
    label: band.label || ''
  };
}

function cargoSurcharge(cargoType) {
  if (cargoType === 'battery') return { rmbPerKg: 2, label: 'Battery handling' };
  if (cargoType === 'liquid') return { rmbPerKg: 1, label: 'Liquid handling' };
  return { rmbPerKg: 0, label: '' };
}

function fmtRegion(region, lang) {
  const m = REGION_META[region] || REGION_META.other;
  return lang === 'zh' ? m.zh : m.en;
}

/** Distribute a rounded total across components so the displayed lines sum. */
function allocate(parts, price) {
  const keys = Object.keys(parts).filter((k) => parts[k] > 0);
  const total = keys.reduce((a, k) => a + parts[k], 0) || 1;
  const out = { freight: 0, clearance: 0, door: 0, handling: 0 };
  let used = 0;
  // the largest component absorbs the rounding remainder, never a zero line
  const ordered = keys.slice().sort((a, b) => parts[b] - parts[a]);
  ordered.forEach((k, i) => {
    if (i === ordered.length - 1) {
      out[k] = Math.max(0, price - used);
    } else {
      out[k] = Math.round((parts[k] / total) * price);
      used += out[k];
    }
  });
  return out;
}

function buildPlan(kind, channel, input, location, rates, settings) {
  const meta = TIERS[kind];
  const divisor = channel.divisor || 6000;
  const volumetric = cbmToKg(input.cbm, divisor);
  const chargeable = Math.max(Number(input.weightKg) || 0, volumetric, 21);
  const bands = channel.bands || [21];
  const idx = Math.min(pickBand(chargeable, bands), bands.length - 1);

  // pickup is rated to the warehouse port; door plans to the destination region.
  // For pickup we take the lower of the two lane rates so collecting at the
  // warehouse is never dearer than delivering to the door.
  let rateRegion = kind === 'pickup' ? location.warehouse.region : input.region;
  const laneRates = (channel.rates || {})[rateRegion] || (channel.rates || {}).other;
  const pickRate = (arr) => {
    if (!arr) return null;
    const v = arr[Math.min(idx, arr.length - 1)];
    return v == null ? arr[arr.length - 1] : v;
  };
  let rate = pickRate(laneRates);
  if (kind === 'pickup') {
    const destRate = pickRate((channel.rates || {})[input.region]);
    if (destRate != null && (rate == null || destRate < rate)) {
      rate = destRate;
      rateRegion = input.region;
    }
  }
  if (rate == null) return null;

  const freightRmb = rate * chargeable;
  const fixedRmb = Number(channel.fixedRmb) || 0;
  const cargo = cargoSurcharge(input.cargoType);
  const surchargeRmb = cargo.rmbPerKg * chargeable;
  const door = kind === 'pickup'
    ? { usd: 0, label: 'Warehouse collection' }
    : doorFee(location.localKm, input.addressType, chargeable, settings);
  const pickupCfg = settings.pickup || { perPieceUsd: 5, minUsd: 15 };
  const pieces = Math.max(1, Number(input.pieces) || 1);
  const handlingUsd = kind === 'pickup'
    ? Math.max(Number(pickupCfg.minUsd) || 15, (Number(pickupCfg.perPieceUsd) || 5) * pieces)
    : 0;

  const fx = Number(settings.fx) || 6.5;
  const costUsd = (freightRmb + fixedRmb + surchargeRmb) / fx + door.usd + handlingUsd;
  const marginPct = marginFor(chargeable, settings.margin && settings.margin.kgTiers);
  const priceUsd = Math.ceil(costUsd * (1 + marginPct / 100));

  const breakdown = allocate({
    freight: freightRmb / fx,
    clearance: fixedRmb / fx,
    door: door.usd,
    handling: handlingUsd
  }, priceUsd);

  let available = true;
  let blockedReason = '';
  if (input.cargoType === 'liquid' && kind === 'airExpr') {
    available = false;
    blockedReason = 'Liquids are not accepted on air lanes. Ask us about sea options.';
  }

  return {
    key: kind,
    code: channel.code,
    nameEn: meta.nameEn,
    nameZh: meta.nameZh,
    transitEn: meta.transitEn,
    transitZh: meta.transitZh,
    blurbEn: meta.blurbEn,
    blurbZh: meta.blurbZh,
    available,
    blockedReason,
    chargeableKg: Math.round(chargeable * 10) / 10,
    volumetricKg: Math.round(volumetric * 10) / 10,
    rateRmb: rate,
    rateRegion,
    freightRmb,
    fixedRmb,
    surchargeRmb,
    surchargeLabel: cargo.label,
    marginPct,
    priceUsd,
    unitUsd: Math.round((priceUsd / chargeable) * 100) / 100,
    doorUsd: Math.round(door.usd * 100) / 100,
    handlingUsd: Math.round(handlingUsd * 100) / 100,
    breakdown: {
      freightUsd: breakdown.freight,
      clearanceUsd: breakdown.clearance,
      doorUsd: breakdown.door,
      handlingUsd: breakdown.handling
    },
    distanceKm: Math.round(location.distanceKm),
    doorKm: Math.round(location.localKm),
    warehouse: {
      id: location.warehouse.id,
      code: location.warehouse.code,
      city: location.warehouse.city,
      cityZh: location.warehouse.cityZh,
      name: location.warehouse.name,
      nameZh: location.warehouse.nameZh,
      storageDays: location.warehouse.storageDays
    }
  };
}

function computeQuote(input, rates, settings) {
  const lang = input.lang === 'zh' ? 'zh' : 'en';
  const { region, source } = detectRegion(input);
  const normalized = {
    product: String(input.product || '').trim().slice(0, 120),
    customer: String(input.customer || '').trim().slice(0, 80),
    weightKg: Math.max(0, Number(input.weightKg) || 0),
    cbm: Math.max(0, Number(input.cbm) || 0),
    pieces: Math.max(0, Math.floor(Number(input.pieces) || 0)),
    postal: String(input.postal || '').trim().toUpperCase().slice(0, 12),
    city: String(input.city || '').trim().slice(0, 60),
    addressType: ['fba', 'business', 'residential'].includes(input.addressType) ? input.addressType : 'residential',
    cargoType: ['general', 'battery', 'liquid', 'branded'].includes(input.cargoType) ? input.cargoType : 'general',
    region
  };

  const location = nearestWarehouse(normalized);
  const channels = rates.channels || {};
  const specs = [
    ['pickup', channels.seaStd],
    ['seaStd', channels.seaStd],
    ['seaFast', channels.seaFast],
    ['airExpr', channels.airPriority || channels.airExpr]
  ];
  const plans = [];
  for (const [kind, channel] of specs) {
    if (!channel) continue;
    const plan = buildPlan(kind, channel, normalized, location, rates, settings);
    if (plan) plans.push(plan);
  }

  const warnings = [];
  const actualVolumetric = cbmToKg(normalized.cbm, 6000);
  const actual = Math.max(normalized.weightKg, actualVolumetric);
  if (actual < 21) warnings.push('min21');
  if (normalized.postal && !validPostal(normalized.postal)) warnings.push('postal');
  if (region === 'other') warnings.push('remote');
  if (actualVolumetric > normalized.weightKg * 1.05) warnings.push('volumetric');
  if (normalized.cargoType === 'battery') warnings.push('battery');
  if (normalized.cargoType === 'liquid') warnings.push('liquid');
  if (normalized.cargoType === 'branded') warnings.push('branded');
  if (normalized.addressType === 'residential') warnings.push('residential');
  if (location.localKm > 500) warnings.push('doorFar');

  return {
    region: normalized.region,
    regionLabel: fmtRegion(normalized.region, lang),
    regionLabelEn: fmtRegion(normalized.region, 'en'),
    regionLabelZh: fmtRegion(normalized.region, 'zh'),
    province: location.province,
    zone: (REGION_META[normalized.region] || REGION_META.other).zone,
    regionSource: source,
    location: {
      province: location.province,
      lat: Math.round(location.lat * 10000) / 10000,
      lng: Math.round(location.lng * 10000) / 10000,
      distanceKm: Math.round(location.distanceKm),
      localKm: Math.round(location.localKm),
      hubCity: location.hub.city,
      hubCityZh: location.hub.cityZh,
      warehouse: {
        id: location.warehouse.id,
        code: location.warehouse.code,
        city: location.warehouse.city,
        cityZh: location.warehouse.cityZh,
        name: location.warehouse.name,
        nameZh: location.warehouse.nameZh,
        storageDays: location.warehouse.storageDays
      }
    },
    chargeableKg: plans.length ? plans[0].chargeableKg : Math.max(actual, 21),
    volumetricKg: Math.round(actualVolumetric * 10) / 10,
    plans,
    options: plans,
    warnings,
    input: normalized
  };
}

/** Reference "from" prices for the marketing table (commercial, 100 kg). */
function sampleRates(rates, settings) {
  const out = {};
  const regions = ['vancouver', 'calgary', 'toronto', 'ottawa', 'montreal', 'winnipeg'];
  for (const r of regions) {
    const input = {
      product: 'sample', weightKg: 100, cbm: 0.6, postal: '', city: '',
      addressType: 'business', cargoType: 'general', region: r, lang: 'en'
    };
    const wh = (r === 'vancouver' || r === 'calgary' || r === 'winnipeg') ? WAREHOUSES[0] : WAREHOUSES[1];
    const list = [];
    for (const key of ['seaStd', 'seaFast', 'airExpr', 'airPriority']) {
      const ch = (rates.channels || {})[key];
      if (!ch) continue;
      const opt = buildPlan(key === 'airPriority' ? 'airExpr' : key, ch, input,
        { region: r, distanceKm: 15, localKm: 15, warehouse: wh }, rates, settings);
      if (opt) { opt.key = key; list.push(opt); }
    }
    out[r] = list;
  }
  return out;
}

window.GVPricing = {
  REGION_META, TIERS, WAREHOUSES, detectRegion, detectProvince, validPostal, normalizePostal,
  computeQuote, sampleRates, marginFor, cbmToKg, fmtRegion, nearestWarehouse, haversine
};
