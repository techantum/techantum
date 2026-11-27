import workingCountries from '@/lib/places/working-countries.json';

export type CountryRow = { code: string; name: string };

export const ISO_COUNTRIES: CountryRow[] = workingCountries as CountryRow[];

export const POPULAR_COUNTRIES = ['IN', 'US', 'AE', 'GB', 'SG', 'AU', 'CA', 'SA', 'DE', 'MY'];

export function countryFlag(code: string) {
  const iso = code.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(iso)) return '';
  return Array.from(iso)
    .map((char) => String.fromCodePoint(127397 + char.charCodeAt(0)))
    .join('');
}

export function countryOptions(query = '') {
  const q = query.trim().toLowerCase();
  const popularRank = new Map(POPULAR_COUNTRIES.map((code, index) => [code, index]));

  const rows = ISO_COUNTRIES.filter(
    (item) => !q || item.name.toLowerCase().includes(q) || item.code.toLowerCase() === q
  );

  rows.sort((a, b) => {
    const aRank = popularRank.has(a.code) ? popularRank.get(a.code)! : 1000;
    const bRank = popularRank.has(b.code) ? popularRank.get(b.code)! : 1000;
    if (aRank !== bRank) return aRank - bRank;
    return a.name.localeCompare(b.name);
  });

  return rows.map((item) => ({
    placeId: `iso:${item.code}`,
    label: item.name,
    flag: countryFlag(item.code),
    types: ['country'],
  }));
}
