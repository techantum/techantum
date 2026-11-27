import dns from 'node:dns';
import { GOOGLE_PLACE_SEGMENTS } from './place-types';
import type { PlacesOption } from './location-catalog';

dns.setDefaultResultOrder('ipv4first');

const SEARCH_URL = 'https://places.googleapis.com/v1/places:searchText';
const CACHE_TTL_MS = 1000 * 60 * 30;
const GENERIC_TYPES = new Set([
  'point_of_interest',
  'establishment',
  'political',
  'geocode',
  'food',
  'food_store',
  'health',
  'finance',
  'service',
  'association_or_organization',
  'place_of_worship',
  'sports_activity_location',
  'lodging',
  'tourist_attraction',
]);

type DiscoveredType = {
  value: string;
  label: string;
  count: number;
};

type CacheEntry = { at: number; rows: PlacesOption[] };

const cache = new Map<string, CacheEntry>();
const SEGMENT_BY_VALUE = new Map(GOOGLE_PLACE_SEGMENTS.map((item) => [item.value, item.label]));

function getApiKey() {
  const key = process.env.GOOGLE_PLACES_API_KEY?.trim();
  if (!key) throw new Error('GOOGLE_PLACES_API_KEY is not configured in environment variables.');
  return key;
}

function humanizeType(value: string) {
  const known = SEGMENT_BY_VALUE.get(value);
  if (known) return known;
  const words = value.replace(/_/g, ' ').trim();
  if (!words) return value;
  const titled = words.replace(/\b\w/g, (char) => char.toUpperCase());
  if (/s$/i.test(titled) || /ies$/i.test(titled)) return titled;
  if (/y$/i.test(titled)) return `${titled.slice(0, -1)}ies`;
  return `${titled}s`;
}

function parentType(value: string) {
  if (value.endsWith('_restaurant') || value === 'cafe' || value === 'coffee_shop' || value === 'bakery') {
    return value === 'cafe' || value === 'coffee_shop' || value === 'bakery' ? value : 'restaurant';
  }
  if (value.endsWith('_store') && SEGMENT_BY_VALUE.has(value)) return value;
  if (['medical_clinic', 'medical_center', 'general_hospital'].includes(value)) return 'hospital';
  if (['massage_spa', 'massage'].includes(value)) return 'spa';
  if (value === 'fitness_center') return 'gym';
  if (['hair_salon', 'hair_care', 'barber_shop'].includes(value)) return value;
  return value;
}

async function searchPlaces(textQuery: string, regionCode?: string | null) {
  const body: Record<string, unknown> = {
    textQuery,
    languageCode: 'en',
    maxResultCount: 20,
  };
  if (regionCode) body.regionCode = regionCode.toUpperCase();

  const res = await fetch(SEARCH_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': getApiKey(),
      'X-Goog-FieldMask': 'places.primaryType,places.primaryTypeDisplayName,places.types',
    },
    body: JSON.stringify(body),
  });
  const payload = (await res.json()) as {
    places?: Array<{
      primaryType?: string;
      primaryTypeDisplayName?: { text?: string };
      types?: string[];
    }>;
    error?: { message?: string };
  };
  if (!res.ok) throw new Error(payload.error?.message || `Google Places lookup failed (${res.status})`);
  return payload.places || [];
}

function discoveryQueries(location: string) {
  return [
    `restaurants cafes food in ${location}`,
    `shops stores malls in ${location}`,
    `hotels hostels lodging in ${location}`,
    `hospitals doctors clinics dentists in ${location}`,
    `schools colleges universities in ${location}`,
    `gyms salons spas beauty in ${location}`,
    `banks ATMs finance in ${location}`,
    `real estate lawyers accountants consultants in ${location}`,
    `car repair dealers car wash in ${location}`,
    `temples churches mosques places of worship in ${location}`,
    `pharmacies grocery supermarket in ${location}`,
    `electronics clothing jewelry furniture stores in ${location}`,
  ];
}

function collectTypes(
  places: Array<{
    primaryType?: string;
    primaryTypeDisplayName?: { text?: string };
    types?: string[];
  }>
) {
  const counts = new Map<string, DiscoveredType>();

  const bump = (value: string, weight = 1) => {
    const normalized = parentType(value);
    if (!normalized || GENERIC_TYPES.has(normalized)) return;
    const label = SEGMENT_BY_VALUE.get(normalized) || humanizeType(normalized);
    const current = counts.get(normalized);
    if (current) {
      current.count += weight;
      return;
    }
    counts.set(normalized, { value: normalized, label, count: weight });
  };

  for (const place of places) {
    if (place.primaryType) bump(place.primaryType, 3);
    for (const type of place.types || []) bump(type, 1);
  }

  return [...counts.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

export async function discoverSegmentsForLocation(input: {
  country?: string;
  countryCode?: string;
  state?: string;
  city?: string;
  area?: string;
  query?: string;
}): Promise<PlacesOption[]> {
  const city = (input.city || '').trim();
  if (!city) return [];

  const location = [input.area, city, input.state, input.country].filter((part) => part && String(part).trim()).join(', ');
  const cacheId = `${(input.countryCode || '').toUpperCase()}|${location}`.toLowerCase();
  const cached = cache.get(cacheId);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return filterOptions(cached.rows, input.query);
  }

  const places = (
    await Promise.all(
      discoveryQueries(location).map((textQuery) =>
        searchPlaces(textQuery, input.countryCode).catch(() => [])
      )
    )
  ).flat();

  const discovered = collectTypes(places);
  const rows: PlacesOption[] = discovered.map((item) => ({
    placeId: `segment:${item.value}`,
    label: item.label,
    description: `${item.count} found nearby`,
    types: [item.value],
  }));

  cache.set(cacheId, { at: Date.now(), rows });
  return filterOptions(rows, input.query);
}

function filterOptions(rows: PlacesOption[], query?: string) {
  const q = (query || '').trim().toLowerCase();
  if (!q) return rows;
  return rows.filter(
    (row) =>
      row.label.toLowerCase().includes(q) ||
      (row.types || []).some((type) => type.replace(/_/g, ' ').includes(q)) ||
      (row.description || '').toLowerCase().includes(q)
  );
}
