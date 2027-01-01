/**
 * Writes `src/core/atlas.data.ts`, the land and the towns that the map of a card is drawn from, out of two files of Natural Earth,
 * version 5.1, which are in the public domain. It is run by hand, and only when the map is to be another:
 *
 *     node build/atlas.mjs <ne_10m_admin_0_countries_deu.shp> <ne_10m_populated_places_simple.shp>
 *
 * Both come from https://www.naturalearthdata.com. The borders are as the German government sees them, which is as most of Europe does:
 * Ukraine with all of its land, and Kosovo by itself. The usual file goes by whoever holds a place. Mapshaper, by npx, leaves out all that is too small to be seen on a card.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [lands, towns] = process.argv.slice(2);
const at = mkdtempSync(join(tmpdir(), 'atlas-'));
const shaped = (from, name, ...how) => {
  const to = join(at, `${name}.json`);
  execFileSync('npx', ['--yes', 'mapshaper@0.8.41', from, ...how, '-o', to, ...(name === 'lands' ? ['format=topojson', 'no-quantization'] : ['format=json'])], { stdio: 'inherit' }); // prettier-ignore
  return JSON.parse(readFileSync(to, 'utf8'));
};
/** So many to a degree. */
const FINE = 20;

/** How far apart its points are, in kilometres: nearer where people are likely to look from nearer, as the towns are. */
const apart = `/^(United Kingdom|Ireland|Jersey|Guernsey|Isle of Man)$/.test(ADMIN) ? 4000 : /^(${['Austria', 'Belgium', 'Bulgaria', 'Switzerland', 'Czechia', 'Germany', 'Denmark', 'Spain', 'Estonia', 'France', 'Greece', 'Croatia', 'Hungary', 'Italy', 'Lithuania', 'Luxembourg', 'Latvia', 'Netherlands', 'Poland', 'Portugal', 'Romania', 'Slovakia', 'Slovenia', 'Sweden', 'Norway', 'Finland', 'Iceland', 'New Zealand', 'Japan', 'South Korea'].join('|')})$/.test(ADMIN) ? 11000 : 26000`;
const map = shaped(lands, 'lands', '-filter', 'ADMIN!="Antarctica"', '-dissolve2', 'ADMIN', 'copy-fields=LABEL_X,LABEL_Y', '-simplify', 'variable', 'weighted', `interval=${apart}`, 'keep-shapes', '-filter-islands', 'min-area=300km2', '-filter-fields', 'ADMIN,LABEL_X,LABEL_Y'); // prettier-ignore

/** A whole number as letters, five bits in each, as Google's polylines are. */
const coded = (value) => {
  let left = value < 0 ? ~(value << 1) : value << 1;
  let all = '';
  for (; left >= 32; left >>= 5) all += String.fromCharCode((32 | (left & 31)) + 63);
  return all + String.fromCharCode(left + 63);
};
const codedAll = (points) => {
  let was = [0, 0];
  return points.map(([x, y]) => {
    const by = coded(x - was[0]) + coded(y - was[1]);
    was = [x, y];
    return by;
  }).join(''); // prettier-ignore
};
const rounded = ([x, y]) => [Math.round(x * FINE), Math.round(y * FINE)];
const arcs = map.arcs.map((arc) => arc.map(rounded).filter(([x, y], i, all) => !i || x !== all[i - 1][0] || y !== all[i - 1][1])); // prettier-ignore

const OTHERS = { 'Congo (Kinshasa)': 'Democratic Republic of the Congo', 'Congo (Brazzaville)': 'Republic of the Congo', 'Guinea Bissau': 'Guinea-Bissau', 'Sao Tome and Principe': 'São Tomé and Principe', 'Cape Verde': 'Cabo Verde', Somaliland: 'Somalia' }; // prettier-ignore
const plain = (name) => (OTHERS[name] ?? name).replace(/ S\.A\.R\.?$/, '').replace(/^United Republic of Tanzania$/, 'Tanzania').replace(/^Republic of Serbia$/, 'Serbia').replace(/^United States of America$/, 'United States').replace(/^The /, ''); // prettier-ignore
const geometries = Object.values(map.objects)[0].geometries;
const countries = geometries.map(({ properties: { ADMIN, LABEL_X, LABEL_Y }, type, arcs = [] }) => {
  const parts = type === 'Polygon' ? [arcs] : arcs;
  // The sea and what lies in it are told apart by the way round each goes, so a hole is written as any other ring.
  const rings = parts.map((rings) => rings.map((ring) => ring.join(',')).join('/')).join('+');
  return { admin: ADMIN, name: plain(ADMIN), at: rounded([LABEL_X, LABEL_Y]), rings };
}); // prettier-ignore

const places = shaped(towns, 'towns', '-filter-fields', 'name,adm0name,adm0_a3,latitude,longitude,scalerank,pop_max,adm0cap'); // prettier-ignore
/** The capitals, the large ones, and more of them where more of those who watch are: in Europe and where English is spoken, and most of all where Cutup was made. */
const EUROPE = 'AUT BEL BGR CHE CZE DEU DNK ESP EST FIN FRA GRC HRV HUN ITA LTU LUX LVA NLD NOR POL PRT ROU SRB SVK SVN SWE UKR'.split(' '); // prettier-ignore
const least = (code) => (['GBR', 'IRL'].includes(code) ? 0 : EUROPE.includes(code) ? 2.5e5 : ['USA', 'CAN', 'AUS', 'NZL'].includes(code) ? 2e5 : code === 'CHN' ? 3e6 : 1.2e6); // prettier-ignore
const wanted = places.filter((one) => one.adm0cap === 1 || one.scalerank <= 2 || one.pop_max >= least(one.adm0_a3)).map((one) => (one.name === 'Sevastopol' ? { ...one, adm0name: 'Ukraine' } : one)); // prettier-ignore
/** How many live there, as a power of two, by which one of several of a name is chosen. One in Europe counts for four times as many, or York would be that in Pennsylvania. */
const known = ({ pop_max, adm0_a3 }) => Math.round(Math.log2(Math.max(1, pop_max))) + (least(adm0_a3) < 1e6 && !['USA', 'CAN', 'AUS', 'NZL'].includes(adm0_a3) ? 2 : 0); // prettier-ignore
const townsOf = (admin) => wanted.filter((one) => one.adm0name === admin || plain(one.adm0name) === plain(admin)).sort((a, b) => b.pop_max - a.pop_max); // prettier-ignore
const lost = wanted.filter(({ adm0name }) => !countries.some(({ admin }) => plain(admin) === plain(adm0name)));
console.log(
  `${arcs.length} lines of ${arcs.flat().length} points, ${countries.length} countries, ${wanted.length} towns.`,
);
console.log(
  'Towns in no country here:',
  lost.map(({ name, adm0name }) => `${name} (${adm0name})`).join(', ') || 'none',
);

const lines = countries.map(({ admin, name, at, rings }) => [name, codedAll([at]), rings, ...townsOf(admin).map((one) => `${one.name.replace(/\/.*$/, '').replace(/,? +/g, ' ')}:${codedAll([rounded([one.longitude, one.latitude])])}:${known(one)}`)].join(';')); // prettier-ignore
writeFileSync(
  new URL('../src/core/atlas.data.ts', import.meta.url),
  `/** Written by \`build/atlas.mjs\` from Natural Earth, and never by hand. \`atlas.ts\` reads it. */
/** The lines between land and sea, and between two countries, each once. */
export const LINES = ${JSON.stringify(arcs.map(codedAll).join(' '))};
/** A country to a line: its name, where that goes, the lines round it, and its towns from the largest. */
export const LANDS = ${JSON.stringify(lines.join('\n'))};
`,
);
