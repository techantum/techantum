import { NextResponse } from 'next/server';
import { requireLeadDiscoveryAccess } from '@/lib/places/lead-discovery-access';
import { listAreasForCity, listCitiesForState, listStatesForCountry } from '@/lib/places/geo-data';
import { discoverSegmentsForLocation } from '@/lib/places/segment-discovery';

export async function GET(request: Request) {
  const auth = await requireLeadDiscoveryAccess();
  if ('error' in auth) return auth.error;

  const { searchParams } = new URL(request.url);
  const type = String(searchParams.get('type') || '').trim();
  const country = String(searchParams.get('country') || '').trim().toUpperCase();
  const countryName = String(searchParams.get('countryName') || '').trim();
  const state = String(searchParams.get('state') || '').trim();
  const city = String(searchParams.get('city') || '').trim();
  const area = String(searchParams.get('area') || '').trim();
  const query = String(searchParams.get('q') || '').trim();

  try {
    if (type === 'states') {
      if (!country) return NextResponse.json({ error: 'country is required' }, { status: 400 });
      return NextResponse.json({ options: listStatesForCountry(country, query) });
    }

    if (type === 'cities') {
      if (!country || !state) {
        return NextResponse.json({ error: 'country and state are required' }, { status: 400 });
      }
      return NextResponse.json({ options: listCitiesForState(country, state, query) });
    }

    if (type === 'areas') {
      if (!city) return NextResponse.json({ error: 'city is required' }, { status: 400 });
      const options = await listAreasForCity({
        city,
        state,
        country: countryName,
        countryCode: country,
        query,
      });
      return NextResponse.json({ options });
    }

    if (type === 'segments') {
      if (!city) return NextResponse.json({ error: 'city is required' }, { status: 400 });
      const options = await discoverSegmentsForLocation({
        country: countryName,
        countryCode: country,
        state,
        city,
        area,
        query,
      });
      return NextResponse.json({ options });
    }

    return NextResponse.json({ error: 'Invalid type. Use states, cities, areas, or segments.' }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load locations' },
      { status: 400 }
    );
  }
}
