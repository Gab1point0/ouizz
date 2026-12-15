// Génère la banque de cartes de « Point sur l'image » : public/maps/*.svg (monde + continents), sans aucun nom écrit
// (c'est aux joueurs de placer le point). Données : Natural Earth (domaine public) via le paquet world-atlas.
// Lancer : node scripts/make-maps.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { geoAzimuthalEqualArea, geoGraticule10, geoNaturalEarth1, geoPath } from 'd3-geo';
import { feature, mesh } from 'topojson-client';

/** Pays, frontières, côtes à une résolution donnée (50m pour les continents, 110m suffit pour le monde entier). */
function load(res) {
  const topo = JSON.parse(readFileSync(new URL(`../node_modules/world-atlas/countries-${res}.json`, import.meta.url)));
  return { countries: feature(topo, topo.objects.countries), borders: mesh(topo, topo.objects.countries, (a, b) => a !== b), land: feature(topo, topo.objects.land) };
}
const FINE = load('50m'), COARSE = load('110m');
const OUT = new URL('../public/maps/', import.meta.url);
mkdirSync(OUT, { recursive: true });

const OCEAN = '#bfe0f5', LAND = '#f4e7c5', COAST = '#6f6248', BORDER = '#a8987a', GRID = '#ffffff';

/** Points du contour d'un rectangle longitude/latitude (pour cadrer la carte). */
function frame([lo0, la0], [lo1, la1]) {
  const pts = [];
  for (let i = 0; i <= 40; i++) {
    const lo = lo0 + ((lo1 - lo0) * i) / 40, la = la0 + ((la1 - la0) * i) / 40;
    pts.push([lo, la0], [lo, la1], [lo0, la], [lo1, la]);
  }
  return { type: 'MultiPoint', coordinates: pts };
}

function render(file, projection, W, sphere = false, data = FINE) {
  const { countries, borders, land } = data;
  const path = geoPath(projection).digits(1);
  const svgPath = (o) => path(o) ?? '';
  const H = Math.ceil(projection._h);
  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`,
    sphere ? `<rect width="${W}" height="${H}" fill="#ffffff"/><path d="${svgPath({ type: 'Sphere' })}" fill="${OCEAN}"/>` : `<rect width="${W}" height="${H}" fill="${OCEAN}"/>`,
    `<path d="${svgPath(geoGraticule10())}" fill="none" stroke="${GRID}" stroke-width="0.8" stroke-opacity="0.7"/>`,
    `<path d="${svgPath(countries)}" fill="${LAND}" stroke="none"/>`,
    `<path d="${svgPath(borders)}" fill="none" stroke="${BORDER}" stroke-width="0.9" stroke-linejoin="round"/>`,
    `<path d="${svgPath(land)}" fill="none" stroke="${COAST}" stroke-width="1.2" stroke-linejoin="round"/>`,
    sphere ? `<path d="${svgPath({ type: 'Sphere' })}" fill="none" stroke="${COAST}" stroke-width="1.5"/>` : '',
    '</svg>',
  ];
  const svg = parts.join('\n');
  writeFileSync(new URL(file, OUT), svg);
  console.log(file, `${W}×${H}`, `${Math.round(svg.length / 1024)} Ko`);
}

/** Projection azimutale équivalente centrée sur le continent, cadrée sur un rectangle lon/lat. */
function continent(file, center, sw, ne, W = 1600) {
  const pr = geoAzimuthalEqualArea().rotate([-center[0], -center[1]]).precision(0.2);
  const box = frame(sw, ne);
  pr.fitWidth(W, box);
  const b = geoPath(pr).bounds(box);
  pr._h = b[1][1];
  pr.clipExtent([[0, 0], [W, b[1][1]]]);
  render(file, pr, W);
}

// monde entier
{
  const W = 2000;
  const pr = geoNaturalEarth1().precision(0.2);
  pr.fitWidth(W, { type: 'Sphere' });
  pr._h = geoPath(pr).bounds({ type: 'Sphere' })[1][1] + 1;
  render('monde.svg', pr, W, true, COARSE);
}
continent('europe.svg', [12, 52], [-25, 34], [45, 71]);
continent('afrique.svg', [18, 2], [-19, -36], [53, 38]);
continent('asie.svg', [90, 38], [26, -11], [150, 78]);
continent('amerique-nord.svg', [-98, 45], [-168, 7], [-52, 80]);
continent('amerique-sud.svg', [-60, -21], [-84, -56], [-33, 13]);
continent('oceanie.svg', [155, -22], [110, -48], [190, 2]);
// Antarctique : vue du pôle Sud
{
  const W = 1400;
  const pr = geoAzimuthalEqualArea().rotate([0, 90]).precision(0.2);
  const ring = { type: 'MultiPoint', coordinates: Array.from({ length: 120 }, (_, i) => [i * 3 - 180, -60]) };
  pr.fitWidth(W, ring);
  pr._h = geoPath(pr).bounds(ring)[1][1];
  pr.clipExtent([[0, 0], [W, pr._h]]);
  render('antarctique.svg', pr, W);
}
