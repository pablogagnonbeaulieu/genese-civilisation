// Tests planète 3D : projection orthographique, texture procédurale,
// rendu sphère pixel par pixel, grands cercles. Module pur, aucun DOM.
import {
  worldToLatLon, projectLatLon, inverseProject,
  createPlanetTexture, renderSpherePixels, greatCirclePoints,
} from '../src/planet.js';

let failures = 0;
const check = (name, cond, detail = '') => {
  console.log(`${cond ? '✓' : '✗ ÉCHEC'} ${name}${detail ? ' — ' + detail : ''}`);
  if (!cond) failures++;
};
const approx = (a, b, eps) => Math.abs(a - b) < eps;

// --- monde joué → lat/lon ---
{
  const cap = worldToLatLon(1, 1);
  check('centre du monde = capitale (lat 0.42, lon -0.6)',
    cap.lat === 0.42 && cap.lon === -0.6, JSON.stringify(cap));
  const coin = worldToLatLon(2, 0);
  check('coin (2,0) : lon -0.05, lat 0.84',
    approx(coin.lon, -0.05, 1e-12) && approx(coin.lat, 0.84, 1e-12), JSON.stringify(coin));
  check('lat clampée à ±1.45', worldToLatLon(1, -10).lat === 1.45 && worldToLatLon(1, 10).lat === -1.45);
}

// --- projection : capitale centrée, antipode invisible ---
{
  const cap = worldToLatLon(1, 1);
  const p = projectLatLon(cap.lat, cap.lon, 0.6, 0.42);
  check('capitale centrée avec rot=0.6, tilt=0.42 (x≈0, y≈0, z>0.95)',
    Math.abs(p.x) < 1e-9 && Math.abs(p.y) < 1e-9 && p.z > 0.95 && p.visible,
    `x=${p.x.toFixed(6)} y=${p.y.toFixed(6)} z=${p.z.toFixed(6)}`);
  const anti = projectLatLon(-cap.lat, cap.lon + Math.PI, 0.6, 0.42);
  check('point antipodal invisible (z<0)', !anti.visible && anti.z < -0.95, `z=${anti.z.toFixed(6)}`);
  const pole = projectLatLon(Math.PI / 2, 0, 0, 0);
  check('pôle nord en haut du disque sans inclinaison',
    approx(pole.y, 1, 1e-12) && approx(pole.x, 0, 1e-12), JSON.stringify(pole));
}

// --- aller-retour project → inverse ---
{
  let maxErr = 0, tested = 0;
  for (const [rot, tilt] of [[0, 0], [0.6, 0.42], [2.3, -0.5], [-1.2, 0.9], [7.5, 0.3]]) {
    for (let lat = -1.2; lat <= 1.2; lat += 0.3) {
      for (let lon = -3; lon <= 3; lon += 0.5) {
        const p = projectLatLon(lat, lon, rot, tilt);
        if (!p.visible || p.z < 0.05) continue; // bord du disque : inverse instable, hors sujet
        const inv = inverseProject(p.x, p.y, rot, tilt);
        // Écart angulaire entre le point d'origine et le point retrouvé.
        const dot = Math.sin(lat) * Math.sin(inv.lat) +
          Math.cos(lat) * Math.cos(inv.lat) * Math.cos(lon - inv.lon);
        maxErr = Math.max(maxErr, Math.acos(Math.min(1, Math.max(-1, dot))));
        tested++;
      }
    }
  }
  check(`aller-retour project→inverse < 1e-6 (${tested} points)`, maxErr < 1e-6,
    `erreur max ${maxErr.toExponential(2)} rad`);
  check('inverse hors disque = null',
    inverseProject(1.01, 0, 0.6, 0.42) === null &&
    inverseProject(0.8, 0.8, 0, 0) === null &&
    inverseProject(0, -1.5, 1, 0.2) === null);
  const centre = inverseProject(0, 0, 0.6, 0.42);
  check('centre du disque (rot=0.6, tilt=0.42) = capitale',
    approx(centre.lat, 0.42, 1e-9) && approx(centre.lon, -0.6, 1e-9) && approx(centre.z, 1, 1e-12),
    JSON.stringify(centre));
}

// --- texture procédurale ---
const SEED = 42;
const texA = createPlanetTexture(SEED, 'Été');
{
  check('texture 720×360 RGBA par défaut',
    texA.width === 720 && texA.height === 360 && texA.data.length === 720 * 360 * 4);
  const texB = createPlanetTexture(SEED, 'Été');
  let identical = texA.data.length === texB.data.length;
  for (let i = 0; identical && i < texA.data.length; i++) identical = texA.data[i] === texB.data[i];
  check('texture déterministe (deux appels identiques)', identical);
  const texC = createPlanetTexture(SEED + 1, 'Été');
  let diffs = 0;
  for (let i = 0; i < texA.data.length; i += 4) if (texA.data[i] !== texC.data[i]) diffs++;
  check('graine différente = texture différente', diffs > 5000, `${diffs} pixels différents (canal R)`);

  // Présence d'océan, de terre verte, de banquise (échantillons de couleurs).
  let ocean = 0, green = 0, total = texA.width * texA.height;
  for (let i = 0; i < texA.data.length; i += 4) {
    const r = texA.data[i], g = texA.data[i + 1], b = texA.data[i + 2];
    if (b > r + 25 && b > 60 && b >= g) ocean++;
    if (g > r + 8 && g > b + 8) green++;
  }
  check('océan présent en quantité', ocean / total > 0.25, `${(100 * ocean / total).toFixed(1)} % de la surface`);
  check('terres vertes présentes', green / total > 0.03, `${(100 * green / total).toFixed(1)} % de la surface`);

  // Banquise : les rangées polaires sont claires (r,g,b élevés).
  let polarBright = 0, polarTotal = 0;
  for (const py of [0, 1, 2, texA.height - 3, texA.height - 2, texA.height - 1]) {
    for (let px = 0; px < texA.width; px += 3) {
      const i = (py * texA.width + px) * 4;
      if (texA.data[i] > 190 && texA.data[i + 1] > 190 && texA.data[i + 2] > 190) polarBright++;
      polarTotal++;
    }
  }
  check('banquise aux deux pôles', polarBright / polarTotal > 0.9,
    `${(100 * polarBright / polarTotal).toFixed(0)} % de pixels clairs aux pôles`);

  // La capitale tombe sur de la terre (continent principal).
  const cap = worldToLatLon(1, 1);
  const cx = Math.floor(((cap.lon + Math.PI) / (2 * Math.PI)) * texA.width);
  const cy = Math.floor(((Math.PI / 2 - cap.lat) / Math.PI) * texA.height);
  let landAround = 0, around = 0;
  for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
    const i = ((cy + dy) * texA.width + cx + dx) * 4;
    const r = texA.data[i], g = texA.data[i + 1], b = texA.data[i + 2];
    if (!(b > r + 25 && b >= g)) landAround++;
    around++;
  }
  check('capitale sur le continent principal', landAround / around > 0.8,
    `${landAround}/${around} pixels de terre autour de la capitale`);

  // Saisons : hiver plus blanc que l'été, automne différent de l'été.
  const meanBright = tex => {
    let s = 0;
    for (let i = 0; i < tex.data.length; i += 16) s += tex.data[i] + tex.data[i + 1] + tex.data[i + 2];
    return s;
  };
  const texWinter = createPlanetTexture(SEED, 'Hiver');
  const texAutumn = createPlanetTexture(SEED, 'Automne');
  check('hiver plus blanc que l’été', meanBright(texWinter) > meanBright(texA) * 1.05,
    `été=${meanBright(texA)} hiver=${meanBright(texWinter)}`);
  let autumnDiffs = 0;
  for (let i = 0; i < texA.data.length; i += 4) if (texA.data[i] !== texAutumn.data[i]) autumnDiffs++;
  check('automne teinté différemment de l’été', autumnDiffs > 3000, `${autumnDiffs} pixels différents (canal R)`);
}

// --- rendu sphère ---
{
  // Texture uniforme grise : isole l'ombrage de la géographie.
  const grey = { width: 64, height: 32, data: new Uint8ClampedArray(64 * 32 * 4).fill(200) };
  const img = renderSpherePixels(grey, 256, 0.6, 0.42);
  check('rendu 256×256 RGBA', img.width === 256 && img.height === 256 && img.data.length === 256 * 256 * 4);
  const alphaAt = (x, y) => img.data[(y * 256 + x) * 4 + 3];
  check('coins alpha 0', alphaAt(0, 0) === 0 && alphaAt(255, 0) === 0 &&
    alphaAt(0, 255) === 0 && alphaAt(255, 255) === 0);
  check('centre alpha 255', alphaAt(128, 128) === 255);
  // Lumière de la gauche-haute : haut-gauche du disque plus clair que bas-droite.
  const brightAt = (x, y) => {
    const i = (y * 256 + x) * 4;
    return img.data[i] + img.data[i + 1] + img.data[i + 2];
  };
  const day = brightAt(84, 84), night = brightAt(196, 196);
  check('côté jour (haut-gauche) plus clair que côté nuit (bas-droite)', day > night * 1.8,
    `jour=${day} nuit=${night}`);
  // opts.sun inverse l'éclairage.
  const imgSun = renderSpherePixels(grey, 256, 0.6, 0.42, { sun: [0.55, -0.45, 0.7] });
  const iDay2 = (196 * 256 + 196) * 4, iNight2 = (84 * 256 + 84) * 4;
  check('opts.sun surcharge la direction de lumière',
    imgSun.data[iDay2] > imgSun.data[iNight2],
    `bas-droite=${imgSun.data[iDay2]} haut-gauche=${imgSun.data[iNight2]}`);

  // Rendu réel avec la texture procédurale : le centre (capitale) est opaque.
  const real = renderSpherePixels(texA, 384, 0.6, 0.42);
  check('rendu réel 384 : centre opaque, coins transparents',
    real.data[(192 * 384 + 192) * 4 + 3] === 255 && real.data[3] === 0);
}

// --- performance rendu 384 ---
{
  renderSpherePixels(texA, 384, 0.6, 0.42); // échauffement JIT
  const times = [];
  for (let k = 0; k < 7; k++) {
    const t0 = performance.now();
    renderSpherePixels(texA, 384, 0.6 + k * 0.37, 0.42);
    times.push(performance.now() - t0);
  }
  times.sort((a, b) => a - b);
  const best = times[0], median = times[3];
  console.log(`  perf renderSpherePixels 384 : meilleur ${best.toFixed(2)} ms, médiane ${median.toFixed(2)} ms`);
  check('rendu 384 < ~25 ms', best < 25, `meilleur ${best.toFixed(2)} ms`);
  const t0 = performance.now();
  createPlanetTexture(SEED, 'Été');
  console.log(`  perf createPlanetTexture 720×360 : ${(performance.now() - t0).toFixed(1)} ms`);
}

// --- grands cercles ---
{
  const a = { lat: 0.42, lon: -0.6 };
  const b = { lat: -0.3, lon: 1.9 };
  const pts = greatCirclePoints(a, b, 24);
  check('grand cercle : n+1 points', pts.length === 25);
  check('grand cercle : extrémités exactes',
    pts[0].lat === a.lat && pts[0].lon === a.lon &&
    pts[24].lat === b.lat && pts[24].lon === b.lon);
  const angDist = (p, q) => Math.acos(Math.min(1, Math.max(-1,
    Math.sin(p.lat) * Math.sin(q.lat) +
    Math.cos(p.lat) * Math.cos(q.lat) * Math.cos(p.lon - q.lon))));
  const total = angDist(a, b);
  let onSphere = true, monotonic = true, prev = -1;
  for (const p of pts) {
    if (!(p.lat >= -Math.PI / 2 && p.lat <= Math.PI / 2)) onSphere = false;
    // Sur le grand cercle : dist(a,p) + dist(p,b) = dist(a,b), et progression régulière.
    if (Math.abs(angDist(a, p) + angDist(p, b) - total) > 1e-6) onSphere = false;
    const d = angDist(a, p);
    if (d < prev - 1e-12) monotonic = false;
    prev = d;
  }
  check('grand cercle : points sur la sphère et sur le trajet', onSphere);
  check('grand cercle : progression régulière de a vers b', monotonic &&
    approx(angDist(a, pts[12]), total / 2, 1e-9),
    `mi-parcours ${angDist(a, pts[12]).toFixed(6)} vs ${(total / 2).toFixed(6)}`);
  const anti = greatCirclePoints(a, { lat: -a.lat, lon: a.lon + Math.PI }, 10);
  check('grand cercle antipodal sans NaN',
    anti.length === 11 && anti.every(p => Number.isFinite(p.lat) && Number.isFinite(p.lon)));
}

console.log(failures === 0 ? '\nTous les tests planète passent.' : `\n${failures} échec(s).`);
process.exit(failures === 0 ? 0 : 1);
