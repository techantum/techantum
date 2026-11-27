import { City, State } from 'country-state-city';
import { listAreasForCity as lookupAreasForCity } from './areas-lookup';
import { catalogCities as indiaBoostCities, type PlacesOption } from './location-catalog';

function option(id: string, label: string, description?: string): PlacesOption {
  return { placeId: id, label, description, types: ['catalog'] };
}

function matchesQuery(label: string, query: string) {
  const q = query.trim().toLowerCase();
  return !q || label.toLowerCase().includes(q);
}

function normalizeName(value: string) {
  return value
    .toLowerCase()
    .replace(/\b(emirate|province|state|region|county|governorate|district|territory|republic)\b/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function findState(countryCode: string, stateName: string) {
  const wanted = normalizeName(stateName);
  const raw = stateName.trim().toLowerCase();
  const states = State.getStatesOfCountry(countryCode);
  return (
    states.find((row) => row.name.toLowerCase() === raw) ||
    states.find((row) => normalizeName(row.name) === wanted) ||
    states.find((row) => {
      const name = normalizeName(row.name);
      return name.includes(wanted) || wanted.includes(name);
    }) ||
    null
  );
}

export function listStatesForCountry(countryCode: string, query = ''): PlacesOption[] {
  const code = countryCode.trim().toUpperCase();
  if (!code) return [];

  const rows = State.getStatesOfCountry(code)
    .filter((row) => City.getCitiesOfState(code, row.isoCode).length > 0)
    .map((row) => row.name)
    .filter((name, index, all) => all.findIndex((item) => item.toLowerCase() === name.toLowerCase()) === index)
    .filter((name) => matchesQuery(name, query))
    .sort((a, b) => a.localeCompare(b));

  return rows.map((name) => option(`state:${code}:${name}`, name));
}

export function listCitiesForState(countryCode: string, stateName: string, query = ''): PlacesOption[] {
  const code = countryCode.trim().toUpperCase();
  const state = stateName.trim();
  if (!code || !state) return [];

  const matched = findState(code, state);
  const fromPackage = matched
    ? City.getCitiesOfState(code, matched.isoCode).map((row) => row.name)
    : [];

  const boost =
    code === 'IN'
      ? indiaBoostCities(code, state, query).map((row) => row.label)
      : [];

  const seen = new Set<string>();
  const rows: string[] = [];
  for (const name of [...boost, ...fromPackage]) {
    const key = name.toLowerCase();
    if (seen.has(key) || !matchesQuery(name, query)) continue;
    seen.add(key);
    rows.push(name);
  }

  rows.sort((a, b) => a.localeCompare(b));
  return rows.map((name) => option(`city:${code}:${state}:${name}`, name, state));
}

export async function listAreasForCity(input: {
  city: string;
  state?: string;
  country?: string;
  countryCode?: string;
  query?: string;
}) {
  const code = (input.countryCode || '').toUpperCase();
  const matched = code && input.state ? findState(code, input.state) : null;
  return lookupAreasForCity({
    ...input,
    stateCode: matched?.isoCode,
  });
}
