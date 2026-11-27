import { catalogAreas, type PlacesOption } from './location-catalog';

type AreaRow = { name: string; postcode?: string };

type CacheEntry = { at: number; rows: AreaRow[] };

const cache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 1000 * 60 * 60 * 12;
const INDIA_POST = 'https://api.postalpincode.in/postoffice';
const PHOTON = 'https://photon.komoot.io/api/';
const NOMINATIM = 'https://nominatim.openstreetmap.org/search';
const USER_AGENT = 'HookoohLeadDiscovery/1.0 (https://hookooh.com; lead-discovery areas)';
const PLACE_KINDS = new Set(['suburb', 'neighbourhood', 'neighborhood', 'quarter', 'city_block', 'district']);
const FAST_LETTERS = 'abcdefghijklmnoprstuvw'.split('');
const CITY_ALIASES: Record<string, string[]> = {
  bengaluru: ['Bangalore', 'Bengaluru'],
  bangalore: ['Bangalore', 'Bengaluru'],
  gurugram: ['Gurgaon', 'Gurugram'],
  gurgaon: ['Gurgaon', 'Gurugram'],
  mumbai: ['Mumbai', 'Bombay'],
  kolkata: ['Kolkata', 'Calcutta'],
  chennai: ['Chennai', 'Madras'],
  'new delhi': ['New Delhi', 'Delhi'],
  delhi: ['Delhi', 'New Delhi'],
  thiruvananthapuram: ['Thiruvananthapuram', 'Trivandrum'],
  kochi: ['Kochi', 'Cochin'],
  vadodara: ['Vadodara', 'Baroda'],
  mysuru: ['Mysuru', 'Mysore'],
  pune: ['Pune', 'Poona'],
};

function option(id: string, label: string, description?: string): PlacesOption {
  return { placeId: id, label, description, types: ['area'] };
}

function normalize(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function citySearchNames(city: string) {
  const aliases = CITY_ALIASES[normalize(city)] || [];
  return [...new Set([city, ...aliases].map((item) => item.trim()).filter(Boolean))];
}

function cacheKey(city: string, state: string, countryCode: string) {
  return `${countryCode}|${state}|${city}`.toLowerCase();
}

async function fetchJson(url: string, init?: RequestInit) {
  const res = await fetch(url, {
    ...init,
    headers: {
      Accept: 'application/json',
      'User-Agent': USER_AGENT,
      ...(init?.headers || {}),
    },
  });
  if (!res.ok) throw new Error(`Location lookup failed (${res.status})`);
  return res.json();
}

async function indiaPostAreas(city: string): Promise<AreaRow[]> {
  const seen = new Map<string, AreaRow>();
  const cityNorms = citySearchNames(city).map(normalize);

  for (const candidate of citySearchNames(city)) {
    try {
      const url = `${INDIA_POST}/${encodeURIComponent(candidate)}`;
      const payload = (await fetchJson(url)) as Array<{
        Status?: string;
        PostOffice?: Array<{
          Name?: string;
          Pincode?: string;
          District?: string;
          Block?: string;
        }>;
      }>;
      const offices = payload[0]?.Status === 'Success' ? payload[0].PostOffice || [] : [];
      for (const office of offices) {
        const name = String(office.Name || '').trim();
        if (!name) continue;
        const district = normalize(office.District || '');
        const block = normalize(office.Block || '');
        const nameNorm = normalize(name);
        const tiedToCity = cityNorms.some(
          (cityNorm) =>
            district.includes(cityNorm) ||
            cityNorm.includes(district) ||
            block.includes(cityNorm) ||
            cityNorm.includes(block) ||
            nameNorm.includes(cityNorm)
        );
        if (!tiedToCity && offices.length > 40) continue;
        const cleanName = name.replace(/\s*\([^)]*\)\s*$/, '').trim() || name;
        const key = cleanName.toLowerCase();
        if (seen.has(key)) continue;
        seen.set(key, { name: cleanName, postcode: office.Pincode || undefined });
      }
      if (seen.size >= 8) break;
    } catch {
      // try next alias
    }
  }

  return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
}

async function zippopotamAreas(countryCode: string, stateCode: string, city: string): Promise<AreaRow[]> {
  const code = countryCode.toLowerCase();
  const state = stateCode.toLowerCase();
  const url = `https://api.zippopotam.us/${code}/${state}/${encodeURIComponent(city.toLowerCase())}`;
  try {
    const data = (await fetchJson(url)) as {
      places?: Array<{ 'place name'?: string; 'post code'?: string }>;
    };
    const seen = new Map<string, AreaRow>();
    for (const place of data.places || []) {
      const postcode = String(place['post code'] || '').trim();
      const placeName = String(place['place name'] || city).trim();
      // Prefer showing pincode as selectable area identity for US-style results.
      const label = postcode || placeName;
      const key = label.toLowerCase();
      if (!label || seen.has(key)) continue;
      seen.set(key, { name: label, postcode: postcode || undefined });
    }
    return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
  } catch {
    return [];
  }
}

async function geocodeCity(input: {
  city: string;
  state?: string;
  country?: string;
  countryCode?: string;
}): Promise<{ lat: number; lon: number; bbox?: [number, number, number, number] } | null> {
  const q = [input.city, input.state, input.country].filter(Boolean).join(', ');
  try {
    const nominatimUrl = new URL(NOMINATIM);
    nominatimUrl.searchParams.set('format', 'json');
    nominatimUrl.searchParams.set('limit', '1');
    nominatimUrl.searchParams.set('city', input.city);
    if (input.state) nominatimUrl.searchParams.set('state', input.state);
    if (input.country) nominatimUrl.searchParams.set('country', input.country);
    if (input.countryCode) nominatimUrl.searchParams.set('countrycodes', input.countryCode.toLowerCase());

    const rows = (await fetchJson(nominatimUrl.toString())) as Array<{
      lat?: string;
      lon?: string;
      boundingbox?: [string, string, string, string];
    }>;
    const hit = rows[0];
    if (hit?.lat && hit?.lon) {
      const bb = hit.boundingbox;
      return {
        lat: Number(hit.lat),
        lon: Number(hit.lon),
        bbox: bb ? [Number(bb[2]), Number(bb[0]), Number(bb[3]), Number(bb[1])] : undefined,
      };
    }
  } catch {
    // fall through
  }

  try {
    const photonUrl = new URL(PHOTON);
    photonUrl.searchParams.set('q', q);
    photonUrl.searchParams.set('limit', '1');
    const data = (await fetchJson(photonUrl.toString())) as {
      features?: Array<{ geometry?: { coordinates?: [number, number] } }>;
    };
    const coords = data.features?.[0]?.geometry?.coordinates;
    if (!coords) return null;
    return { lon: coords[0], lat: coords[1] };
  } catch {
    return null;
  }
}

function bboxFromPoint(lat: number, lon: number, delta = 0.12): [number, number, number, number] {
  return [lon - delta, lat - delta, lon + delta, lat + delta];
}

async function photonAreasInBbox(bbox: [number, number, number, number]): Promise<AreaRow[]> {
  const [minLon, minLat, maxLon, maxLat] = bbox;
  const bboxParam = `${minLon},${minLat},${maxLon},${maxLat}`;
  const seen = new Map<string, AreaRow>();

  const runLetter = async (letter: string) => {
    const url = new URL(PHOTON);
    url.searchParams.set('bbox', bboxParam);
    url.searchParams.set('q', letter);
    url.searchParams.set('limit', '50');
    try {
      const data = (await fetchJson(url.toString())) as {
        features?: Array<{
          properties?: { name?: string; postcode?: string; osm_value?: string; type?: string };
        }>;
      };
      for (const feature of data.features || []) {
        const props = feature.properties || {};
        const kind = String(props.osm_value || props.type || '').toLowerCase();
        if (!PLACE_KINDS.has(kind)) continue;
        const name = String(props.name || '').trim();
        if (name.length < 2) continue;
        const key = name.toLowerCase();
        if (seen.has(key)) continue;
        seen.set(key, { name, postcode: props.postcode || undefined });
      }
    } catch {
      // ignore letter failures
    }
  };

  for (let i = 0; i < FAST_LETTERS.length; i += 3) {
    await Promise.all(FAST_LETTERS.slice(i, i + 3).map(runLetter));
    if (i + 3 < FAST_LETTERS.length) await new Promise((resolve) => setTimeout(resolve, 200));
  }

  return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
}

async function loadRemoteAreas(input: {
  city: string;
  state?: string;
  stateCode?: string;
  country?: string;
  countryCode?: string;
}): Promise<AreaRow[]> {
  const code = (input.countryCode || '').toUpperCase();
  const key = cacheKey(input.city, input.stateCode || input.state || '', code);
  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.rows;

  let rows: AreaRow[] = [];

  if (code === 'IN' || !code) {
    try {
      rows = await indiaPostAreas(input.city);
    } catch {
      rows = [];
    }
  }

  if (rows.length < 5 && input.stateCode && ['US', 'CA', 'DE', 'FR', 'ES', 'IT', 'NL'].includes(code)) {
    try {
      const zipRows = await zippopotamAreas(code, input.stateCode, input.city);
      const seen = new Set(rows.map((row) => row.name.toLowerCase()));
      for (const row of zipRows) {
        const k = row.name.toLowerCase();
        if (seen.has(k)) continue;
        seen.add(k);
        rows.push(row);
      }
    } catch {
      // continue
    }
  }

  if (rows.length < 5) {
    try {
      const geo = await geocodeCity(input);
      if (geo) {
        const bbox = geo.bbox || bboxFromPoint(geo.lat, geo.lon);
        const osmRows = await Promise.race([
          photonAreasInBbox(bbox),
          new Promise<AreaRow[]>((resolve) => setTimeout(() => resolve([]), 10000)),
        ]);
        const seen = new Set(rows.map((row) => row.name.toLowerCase()));
        for (const row of osmRows) {
          const k = row.name.toLowerCase();
          if (seen.has(k)) continue;
          seen.add(k);
          rows.push(row);
        }
      }
    } catch {
      // keep whatever we have
    }
  }

  rows.sort((a, b) => a.name.localeCompare(b.name));
  cache.set(key, { at: Date.now(), rows });
  return rows;
}

export async function listAreasForCity(input: {
  city: string;
  state?: string;
  stateCode?: string;
  country?: string;
  countryCode?: string;
  query?: string;
}): Promise<PlacesOption[]> {
  const city = input.city.trim();
  if (!city) return [];
  const query = (input.query || '').trim().toLowerCase();

  const localNames = citySearchNames(city);
  const local = localNames.flatMap((name) => catalogAreas(name, input.query || ''));
  const localSeen = new Set<string>();
  const localUnique = local.filter((row) => {
    const key = row.label.toLowerCase();
    if (localSeen.has(key)) return false;
    localSeen.add(key);
    return true;
  });

  let remote: AreaRow[] = [];
  try {
    remote = await loadRemoteAreas({
      city,
      state: input.state,
      stateCode: input.stateCode,
      country: input.country,
      countryCode: input.countryCode,
    });
  } catch {
    remote = [];
  }

  const seen = new Set(localUnique.map((row) => row.label.toLowerCase()));
  const merged = [...localUnique];
  for (const row of remote) {
    const key = row.name.toLowerCase();
    if (seen.has(key)) continue;
    if (query && !key.includes(query) && !(row.postcode || '').includes(query)) continue;
    seen.add(key);
    merged.push(option(`area:${city}:${row.name}`, row.name, row.postcode || city));
  }

  if (!query) return merged;
  return merged.filter(
    (row) =>
      row.label.toLowerCase().includes(query) || (row.description || '').toLowerCase().includes(query)
  );
}
