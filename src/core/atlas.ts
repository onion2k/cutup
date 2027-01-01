/**
 * The land there is and the towns on it, for the map of a card, and how a place is found by its name. All of it is read out of
 * `atlas.data.ts` once it is first asked for, as most videos have no map. Places are in degrees, east and north of nought.
 */
import { LANDS, LINES } from './atlas.data';

export type Place = readonly [east: number, north: number];
export interface Land {
  readonly name: string;
  /** Where its name goes, which is somewhere on it. */
  readonly at: Place;
  /** Its outline as SVG writes one, in steps of which there are `FINE` to a degree, down from nought. One that is too small has none. */
  readonly path: string;
  /** The parts of it that it is known by, such as both of the large islands of New Zealand, but not what a country has far away. */
  readonly parts: readonly { readonly west: number; readonly east: number; readonly south: number; readonly north: number }[]; // prettier-ignore
}
export const FINE = 20;
/** A part of a country that is smaller than this beside the largest is none that it is known by: Alaska, or what France has in America. */
const LARGE = 0.3;

/** Points as letters, each from the one before, as `build/atlas.mjs` writes them. */
function pointsOf(letters: string): (readonly [number, number])[] {
  const all: number[] = [];
  for (let i = 0, value = 0, by = 0; i < letters.length; i++) {
    const code = letters.charCodeAt(i) - 63;
    value |= (code & 31) << by;
    by += 5;
    if (code >= 32) continue;
    all.push(value & 1 ? ~(value >> 1) : value >> 1);
    [value, by] = [0, 0];
  }
  let [x, y] = [0, 0];
  return Array.from({ length: all.length / 2 }, (_, i) => [(x += all[2 * i]!), (y += all[2 * i + 1]!)] as const);
}
type Points = readonly (readonly [number, number])[];
const written = (points: Points) =>
  points.map(([x, y], i) => (i ? `l${x - points[i - 1]![0]} ${points[i - 1]![1] - y}` : `M${x} ${-y}`)).join('');
/** How large what goes round is, as it lies on the ground. */
function areaOf(ring: Points): number {
  const sum = ring.reduce((so, [x, y], i) => {
    const [nextX, nextY] = ring[(i + 1) % ring.length]!;
    return so + x * nextY - nextX * y;
  }, 0);
  const middle = ring.reduce((so, [, y]) => so + y, 0) / ring.length / FINE;
  return Math.abs(sum) * Math.cos((middle * Math.PI) / 180);
}

interface Atlas {
  readonly lands: readonly Land[];
  /** All of the land, and what is between two countries. */
  readonly land: string;
  readonly borders: string;
  readonly named: ReadonlyMap<string, Land>;
  /** The towns of a name, the largest first. */
  readonly towns: ReadonlyMap<string, readonly { readonly at: Place; readonly land: Land; readonly many: number }[]>;
}
let read: Atlas | undefined;
export const atlas = (): Atlas => (read ??= readAtlas());

function readAtlas(): Atlas {
  const lines = LINES.split(' ').map(pointsOf);
  const uses = lines.map(() => 0);
  const named = new Map<string, Land>();
  const towns = new Map<string, { at: Place; land: Land; many: number }[]>();
  const lands = LANDS.split('\n').map((line): Land => {
    const [name = '', where = '', rings = '', ...its] = line.split(';');
    const placeOf = (letters: string): Place => {
      const [x, y] = pointsOf(letters)[0]!;
      return [x / FINE, y / FINE];
    };
    const parts = rings ? rings.split('+').map((part) => part.split('/').map((ring) => ringOf(ring.split(',').map(Number)))) : []; // prettier-ignore
    const sizes = parts.map(([outer]) => areaOf(outer!));
    const land: Land = {
      name,
      at: placeOf(where),
      path: parts.flat().map((ring) => `${written(ring)}Z`).join(''),
      parts: parts.filter((_, i) => sizes[i]! >= LARGE * Math.max(...sizes)).map(([outer]) => {
        const [xs, ys] = [0, 1].map((k) => outer!.map((at) => at[k]! / FINE)) as [number[], number[]];
        return { west: Math.min(...xs), east: Math.max(...xs), south: Math.min(...ys), north: Math.max(...ys) };
      }),
    }; // prettier-ignore
    named.set(plain(name), land);
    for (const town of its) {
      const [called = '', at = '', many = ''] = town.split(':');
      const key = plain(called);
      towns.set(key, [...(towns.get(key) ?? []), { at: placeOf(at), land, many: Number(many) }]);
    }
    return land;
  });
  for (const all of towns.values()) all.sort((a, b) => b.many - a.many);
  const borders = lines.filter((_, i) => uses[i]! > 1).map(written).join(''); // prettier-ignore
  return { lands, land: lands.map(({ path }) => path).join(''), borders, named, towns };

  /** What is round a part, out of its lines, one of which goes the other way where its number is below nought. */
  function ringOf(all: readonly number[]): Points {
    return all.flatMap((nth) => {
      const line = lines[nth < 0 ? ~nth : nth]!;
      uses[nth < 0 ? ~nth : nth]!++;
      // The next begins where this one ends.
      return (nth < 0 ? line.toReversed() : line).slice(0, -1);
    });
  }
}

/** A name as it is looked for, however it was typed. */
const plain = (name: string) =>
  name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replaceAll('ø', 'o').replaceAll('ł', 'l').replaceAll('ı', 'i').replaceAll('ß', 'ss').replace(/['’.]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/^the /, '').replace(/^st /, 'saint ').replace(/^ft /, 'fort '); // prettier-ignore
/** What else people call a place. */
const ALSO: Readonly<Record<string, string>> = {
  ...{ uk: 'united kingdom', gb: 'united kingdom', britain: 'united kingdom', 'great britain': 'united kingdom' },
  ...{ us: 'united states', usa: 'united states', america: 'united states', 'united states of america': 'united states' }, // prettier-ignore
  ...{ uae: 'united arab emirates', emirates: 'united arab emirates', 'czech republic': 'czechia', holland: 'netherlands' }, // prettier-ignore
  ...{ turkiye: 'turkey', korea: 'south korea', burma: 'myanmar', 'cote divoire': 'ivory coast', swaziland: 'eswatini', 'timor leste': 'east timor' }, // prettier-ignore
  ...{ drc: 'democratic republic of the congo', 'dr congo': 'democratic republic of the congo', congo: 'democratic republic of the congo' }, // prettier-ignore
  ...{ bosnia: 'bosnia and herzegovina', macedonia: 'north macedonia', trinidad: 'trinidad and tobago', 'cape verde': 'cabo verde' }, // prettier-ignore
  ...{ micronesia: 'federated states of micronesia', macau: 'macao', vatican: 'vatican', ksa: 'saudi arabia' },
  ...{ nyc: 'new york', 'new york city': 'new york', la: 'los angeles', sf: 'san francisco', washington: 'washington dc', 'washington d c': 'washington dc', vegas: 'las vegas' }, // prettier-ignore
  ...{ copenhagen: 'kobenhavn', bombay: 'mumbai', calcutta: 'kolkata', madras: 'chennai', bangalore: 'bengaluru', 'new delhi': 'delhi' }, // prettier-ignore
  ...{ kiev: 'kyiv', saigon: 'ho chi minh city', hcmc: 'ho chi minh city', peking: 'beijing', mecca: 'makkah', astana: 'nur sultan', benghazi: 'banghazi' }, // prettier-ignore
  ...{ hull: 'kingston upon hull', 'newcastle upon tyne': 'newcastle', 'stoke on trent': 'stoke', southend: 'southend on sea', derry: 'londonderry' }, // prettier-ignore
  ...{ cracow: 'krakow', 'tel aviv yafo': 'tel aviv', 'quebec city': 'quebec', 'xi an': 'xian', gaza: 'gaza city' },
};
export interface Found {
  readonly at: Place;
  /** The country, where it is all of one. */
  readonly land?: Land;
}
/** So far east and north, as a map on the web writes it: north first. */
const WRITTEN = /^(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)$/;
/** Where a place is: a country, the largest town of that name, or that in a country, such as `Birmingham, US`, or by its latitude and longitude. */
export function placeOf(name: string): Found | undefined {
  const [, north, east] = WRITTEN.exec(name.trim()) ?? [];
  if (north !== undefined) return Math.abs(Number(east)) <= 180 && Math.abs(Number(north)) <= 85 ? { at: [Number(east), Number(north)] } : undefined; // prettier-ignore
  const { named, towns } = atlas();
  const known = (words: string) => {
    const its = plain(words);
    return Object.hasOwn(ALSO, its) ? ALSO[its]! : its;
  };
  const its = known(name);
  const land = named.get(its);
  if (land) return { at: land.at, land };
  const town = towns.get(its)?.[0];
  if (town) return { at: town.at };
  const comma = name.lastIndexOf(',');
  if (comma < 0) return undefined;
  const within = named.get(known(name.slice(comma + 1)));
  const there = within && towns.get(known(name.slice(0, comma)))?.find((one) => one.land === within);
  return there && { at: there.at };
}
