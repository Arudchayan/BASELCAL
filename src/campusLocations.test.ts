import { describe, expect, it } from 'vitest';
import { openStreetMapDirectionsUrl, type CampusPlace } from './campusLocations';

const place = (kind: CampusPlace['kind'], lat: number, lng: number): CampusPlace => ({
  id: `synthetic-${kind}`, name: 'Synthetic stop', address: 'Not a real address', kind, lat, lng,
});

// Coordinates are synthetic; the test only parses strings and never visits OSM.
const home = place('home', 10.123, 20.456);
const campus = place('class', 10.789, 20.012);
const library = place('library', 10.345, 20.678);

describe('walking directions handoff', () => {
  it.each([[home, campus], [campus, home], [library, campus]])(
    'requests a pedestrian route with the selected endpoints in order',
    (from, to) => {
      const url = new URL(openStreetMapDirectionsUrl(from, to));
      expect(url.origin).toBe('https://www.openstreetmap.org');
      expect(url.pathname).toBe('/directions');
      expect(url.searchParams.get('engine')).toBe('fossgis_osrm_foot');
      expect(url.searchParams.get('route')).toBe(`${from.lat},${from.lng};${to.lat},${to.lng}`);
      expect([...url.searchParams.keys()].sort()).toEqual(['engine', 'route']);
    },
  );
});
