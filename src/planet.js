// GENÈSE — planète 3D (échelle « Planète »).
// Module PUR : aucun DOM, aucune dépendance, testable sous Node.
// Rendu : canvas 2D côté main.js, projection orthographique maison,
// texture équirectangulaire procédurale précalculée, sphère rendue
// pixel par pixel en résolution réduite (cache côté main.js).
//
// Conventions :
// - lat/lon en radians. lat ∈ [-π/2, π/2] (nord positif),
//   lon ∈ [-π, π] (est positif).
// - Le monde joué (0..2 × 0..2) est un continent centré sur la capitale
//   à lat 0.42, lon -0.6.
// - projectLatLon : rot tourne la sphère autour de l'axe polaire
//   (rot = 0.6 met la capitale, lon -0.6, face caméra), tilt incline
//   autour de l'axe X écran : tilt positif fait basculer le pôle nord
//   vers le spectateur et vers le bas de l'écran (le point lat=tilt,
//   lon=-rot se retrouve au centre du disque) ; tilt = 0.42 centre
//   donc la capitale exactement au milieu.

const CAPITAL_LAT = 0.42;
const CAPITAL_LON = -0.6;
const TAU = Math.PI * 2;

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
// Mélange de deux couleurs [r,g,b] dans out (évite les allocations).
const mix3 = (out, a, b, t) => {
  out[0] = lerp(a[0], b[0], t);
  out[1] = lerp(a[1], b[1], t);
  out[2] = lerp(a[2], b[2], t);
  return out;
};

// ---------------------------------------------------------------- monde
// Monde joué 0..2 → {lat, lon} radians. Centre (1,1) = capitale.
export function worldToLatLon(x, y) {
  return {
    lat: clamp(CAPITAL_LAT - (y - 1) * 0.42, -1.45, 1.45),
    lon: CAPITAL_LON + (x - 1) * 0.55,
  };
}

// ----------------------------------------------------------- projection
// Projection orthographique unité. Retourne {x, y, z, visible} avec
// x,y ∈ [-1,1] (y vers le haut), z profondeur (> 0 = face visible).
export function projectLatLon(lat, lon, rot, tilt) {
  const lonP = lon + rot;
  const cosLat = Math.cos(lat);
  const x = cosLat * Math.sin(lonP);
  const y0 = Math.sin(lat);
  const z0 = cosLat * Math.cos(lonP);
  const cosT = Math.cos(tilt), sinT = Math.sin(tilt);
  const y = y0 * cosT - z0 * sinT;
  const z = y0 * sinT + z0 * cosT;
  return { x, y, z, visible: z > 0 };
}

// Inverse exact de projectLatLon : point écran unité (x,y) dans le
// disque → {lat, lon, z} (lon normalisé dans [-π, π]), ou null si le
// point est hors du disque (x² + y² > 1).
export function inverseProject(x, y, rot, tilt) {
  const r2 = x * x + y * y;
  if (r2 > 1) return null;
  const z = Math.sqrt(1 - r2);
  const cosT = Math.cos(tilt), sinT = Math.sin(tilt);
  // Rotation inverse autour de X.
  const y0 = y * cosT + z * sinT;
  const z0 = -y * sinT + z * cosT;
  const lat = Math.asin(clamp(y0, -1, 1));
  let lon = Math.atan2(x, z0) - rot;
  lon = ((lon + Math.PI) % TAU + TAU) % TAU - Math.PI;
  return { lat, lon, z };
}

// ------------------------------------------------- hasard déterministe
// Graine nombre ou chaîne → entier 32 bits.
function hashSeed(seed) {
  if (typeof seed === 'string') {
    let h = 2166136261;
    for (let i = 0; i < seed.length; i++) {
      h ^= seed.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  let h = (seed | 0) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  h = Math.imul(h ^ (h >>> 13), 3266489917);
  return (h ^ (h >>> 16)) >>> 0;
}

// PRNG mulberry32 : déterministe, rapide, suffisant pour la géographie.
function makeRng(seedInt) {
  let a = seedInt >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Bruit de valeur sur réseau, périodique en u (longitude) pour une
// texture sans couture : period = nombre de cellules autour du globe.
function latticeHash(ix, iy, salt, seedInt) {
  let h = seedInt ^ Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(salt, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function valueNoise(u, v, period, salt, seedInt) {
  const gx = u * period, gy = v * period;
  const ix = Math.floor(gx), iy = Math.floor(gy);
  const fx = gx - ix, fy = gy - iy;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const x0 = ((ix % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const a = latticeHash(x0, iy, salt, seedInt);
  const b = latticeHash(x1, iy, salt, seedInt);
  const c = latticeHash(x0, iy + 1, salt, seedInt);
  const d = latticeHash(x1, iy + 1, salt, seedInt);
  return lerp(lerp(a, b, sx), lerp(c, d, sx), sy);
}

// fBm : octaves de bruit de valeur, période doublée à chaque octave.
function fbm(u, v, basePeriod, octaves, salt, seedInt) {
  let sum = 0, amp = 0.5, norm = 0, period = basePeriod;
  for (let o = 0; o < octaves; o++) {
    sum += amp * valueNoise(u, v, period, salt + o * 101, seedInt);
    norm += amp;
    amp *= 0.5;
    period *= 2;
  }
  return sum / norm; // ∈ [0,1]
}

// ------------------------------------------------------------- texture
// DA « Chronique vivante » : forêt profonde, parchemin, bleu rivière.
const COL = {
  oceanDeep: [29, 66, 88],      // bleu rivière profond
  ocean: [36, 83, 110],         // #24536e
  oceanShallow: [74, 143, 163], // turquoise côtier
  beach: [222, 205, 164],       // parchemin sable (parchment #E6DCC4 assombri)
  desert: [201, 168, 106],
  desertHot: [222, 190, 128],
  plain: [110, 148, 82],        // sprout-deep #7FB069 assombri
  plainDry: [156, 152, 92],
  forest: [46, 93, 58],         // forêt profonde
  forestLight: [54, 102, 62],
  tundra: [138, 148, 120],
  mountain: [125, 122, 114],
  mountainHigh: [154, 150, 140],
  snow: [242, 239, 227],        // encre parchemin #F2EFE3
  ice: [232, 238, 240],         // banquise
  iceShadow: [198, 216, 222],
  autumn: [176, 106, 53],       // roux
  autumnGold: [192, 127, 62],
  spring: [127, 176, 105],      // sprout-deep #7FB069
};

// Continents : le principal (monde joué) + 3-5 autres + îlots, tous
// déterministes par graine. Chaque blob : centre, rayon angulaire,
// amplitude. L'élévation de base retombe en cosinus de la distance
// angulaire (1 au centre, 0 au rayon, négative au-delà).
function makeContinents(rng) {
  const blobs = [{ lat: CAPITAL_LAT, lon: CAPITAL_LON, r: 0.82, amp: 1.0 }];
  const dist = (a, b) => Math.acos(clamp(
    Math.sin(a.lat) * Math.sin(b.lat) +
    Math.cos(a.lat) * Math.cos(b.lat) * Math.cos(a.lon - b.lon), -1, 1));
  const nCont = 3 + Math.floor(rng() * 3); // 3..5
  let guard = 0;
  while (blobs.length < 1 + nCont && guard++ < 200) {
    const cand = {
      lat: -0.95 + rng() * 1.95,
      lon: -Math.PI + rng() * TAU,
      r: 0.4 + rng() * 0.3,
      amp: 0.78 + rng() * 0.2,
    };
    // Pas collé au continent principal ni aux autres.
    if (blobs.every(b => dist(b, cand) > b.r + cand.r * 0.55)) blobs.push(cand);
  }
  const nIsles = 4 + Math.floor(rng() * 4); // 4..7 îlots
  guard = 0;
  let added = 0;
  while (added < nIsles && guard++ < 200) {
    const cand = {
      lat: -1.05 + rng() * 2.1,
      lon: -Math.PI + rng() * TAU,
      r: 0.16 + rng() * 0.16,
      amp: 0.55 + rng() * 0.2,
    };
    if (dist(blobs[0], cand) > 1.15) { blobs.push(cand); added++; }
  }
  // Chaque continent devient une grappe : blob principal + satellites
  // décalés, pour des côtes moins rondes. Le blob de la capitale reste
  // tel quel (amp 1 au centre) : le monde joué est toujours sur terre.
  const expanded = [];
  for (const b of blobs) {
    expanded.push(b);
    const nSat = b.r > 0.35 ? 2 + Math.floor(rng() * 2) : 0;
    for (let k = 0; k < nSat; k++) {
      const ang = rng() * TAU, off = b.r * (0.3 + rng() * 0.35);
      expanded.push({
        lat: clamp(b.lat + Math.sin(ang) * off, -1.25, 1.25),
        lon: b.lon + Math.cos(ang) * off / Math.max(0.35, Math.cos(b.lat)),
        r: b.r * (0.4 + rng() * 0.25),
        amp: b.amp * (0.8 + rng() * 0.15),
      });
    }
  }
  for (const b of expanded) {
    b.sinLat = Math.sin(b.lat);
    b.cosLat = Math.cos(b.lat);
    b.cosR = Math.cos(b.r);
  }
  return expanded;
}

// Texture équirectangulaire procédurale : lon de -π (gauche) à +π,
// lat de +π/2 (haut) à -π/2. season ∈ 'Printemps' | 'Été' | 'Automne'
// | 'Hiver' (autre valeur = rendu neutre type été).
// Déterministe : même graine + même saison = même texture, octet pour octet.
export function createPlanetTexture(seed, season, width = 720, height = 360) {
  const seedInt = hashSeed(seed);
  const rng = makeRng(seedInt);
  const blobs = makeContinents(rng);
  const data = new Uint8ClampedArray(width * height * 4);
  const winter = season === 'Hiver';
  const autumn = season === 'Automne';
  const spring = season === 'Printemps';
  const SEA = 0.36; // niveau de la mer dans le champ d'élévation

  // Précalculs par colonne : lon, u, cos(lon - lon_blob) par blob.
  const colU = new Float64Array(width);
  const colCosDelta = blobs.map(() => new Float64Array(width));
  for (let px = 0; px < width; px++) {
    const lon = -Math.PI + ((px + 0.5) / width) * TAU;
    colU[px] = (px + 0.5) / width;
    for (let bi = 0; bi < blobs.length; bi++) {
      colCosDelta[bi][px] = Math.cos(lon - blobs[bi].lon);
    }
  }

  const rgb = [0, 0, 0], tmp = [0, 0, 0];
  for (let py = 0; py < height; py++) {
    const v = (py + 0.5) / height;
    const lat = Math.PI / 2 - v * Math.PI;
    const sinLat = Math.sin(lat), cosLat = Math.cos(lat);
    const absLat = Math.abs(lat);
    for (let px = 0; px < width; px++) {
      const u = colU[px];

      // Élévation : max des blobs + bruit côtier organique (3 octaves).
      let base = -1.4;
      for (let bi = 0; bi < blobs.length; bi++) {
        const b = blobs[bi];
        const cosD = sinLat * b.sinLat + cosLat * b.cosLat * colCosDelta[bi][px];
        const e = b.amp * (cosD - b.cosR) / (1 - b.cosR);
        if (e > base) base = e;
      }
      const coastNoise = fbm(u, v, 5, 4, 11, seedInt);
      const elev = base + (coastNoise - 0.5) * 0.95;
      const detail = fbm(u, v, 24, 2, 47, seedInt);

      // Banquise : bord irrégulier vers |lat| ≈ 1.15 (plus bas l'hiver).
      const iceNoise = absLat > 0.78
        ? fbm(u, v * 0.35 + (lat > 0 ? 0 : 0.5), 14, 2, 71, seedInt) : 0.5;
      const iceLine = (winter ? 1.02 : 1.15) + (iceNoise - 0.5) * 0.3;

      if (absLat > iceLine) {
        mix3(rgb, COL.iceShadow, COL.ice, 0.35 + detail * 0.45);
      } else if (elev < SEA) {
        // Océan : profondeur → du turquoise côtier au bleu rivière profond.
        const depth = clamp((SEA - elev) / 0.5, 0, 1);
        if (depth < 0.3) mix3(rgb, COL.oceanShallow, COL.ocean, depth / 0.3);
        else mix3(rgb, COL.ocean, COL.oceanDeep, (depth - 0.3) / 0.7);
        const varn = 0.94 + detail * 0.12;
        rgb[0] *= varn; rgb[1] *= varn; rgb[2] *= varn;
        if (winter) mix3(rgb, rgb, COL.iceShadow, smoothstep(0.85, 1.1, absLat) * 0.45);
      } else {
        // Terre.
        const alt = elev - SEA;
        const moisture = fbm(u, v, 5, 3, 29, seedInt) + (detail - 0.5) * 0.18;
        // Base végétale selon humidité et latitude.
        mix3(rgb, COL.plainDry, COL.plain, smoothstep(0.3, 0.55, moisture));
        mix3(tmp, COL.forestLight, COL.forest, detail);
        mix3(rgb, rgb, tmp, smoothstep(0.42, 0.62, moisture));
        if (spring) mix3(rgb, rgb, COL.spring, 0.35 * smoothstep(0.35, 0.7, moisture));
        // Déserts chauds : près de l'équateur et sec.
        const desert = smoothstep(0.45, 0.25, absLat) * smoothstep(0.48, 0.3, moisture);
        mix3(tmp, COL.desert, COL.desertHot, detail);
        mix3(rgb, rgb, tmp, desert);
        // Toundra des hautes latitudes.
        mix3(rgb, rgb, COL.tundra, smoothstep(0.82, 1.08, absLat) * 0.8);
        // Plage parchemin au ras de l'eau.
        mix3(rgb, COL.beach, rgb, 0.35 + 0.65 * smoothstep(0.0, 0.03, alt));
        // Montagnes grises en altitude, neiges éternelles au sommet.
        const ridge = fbm(u, v, 8, 3, 53, seedInt);
        const mtn = smoothstep(0.62, 0.78, ridge) * smoothstep(0.02, 0.12, alt);
        mix3(tmp, COL.mountain, COL.mountainHigh, detail);
        mix3(rgb, rgb, tmp, mtn * 0.8);
        const snowAmt = Math.max(
          smoothstep(0.76, 0.87, ridge) * smoothstep(0.05, 0.15, alt),
          smoothstep(0.62, 0.85, alt) * 0.55);
        mix3(rgb, rgb, COL.snow, snowAmt);
        const grain = 0.92 + detail * 0.16;
        rgb[0] *= grain; rgb[1] *= grain; rgb[2] *= grain;
        // Saisons.
        if (autumn) {
          // Teintes rousses en plaques, surtout forêt/plaine tempérées.
          const patch = smoothstep(0.42, 0.68, fbm(u, v, 7, 2, 97, seedInt));
          mix3(tmp, COL.autumn, COL.autumnGold, detail);
          const amt = patch * (1 - desert) * (1 - mtn) * smoothstep(0.12, 0.4, absLat) * 0.75;
          mix3(rgb, rgb, tmp, amt);
        } else if (winter) {
          // Terres blanchies, davantage vers les pôles.
          const amt = clamp(0.3 + absLat * 0.42, 0, 0.82) * (1 - desert * 0.55);
          mix3(rgb, rgb, COL.snow, amt);
        }
      }

      const i = (py * width + px) * 4;
      data[i] = rgb[0];
      data[i + 1] = rgb[1];
      data[i + 2] = rgb[2];
      data[i + 3] = 255;
    }
  }
  return { width, height, data };
}

// --------------------------------------------------------------- rendu
// Rend la sphère en pixels RGBA (size × size), prête pour ImageData.
// Ombrage terminateur doux, lumière par défaut de la gauche-haute
// (opts.sun = [x,y,z] ou {x,y,z} pour surcharger), léger
// assombrissement du limbe, alpha 0 hors disque / 255 dedans.
// Boucle sans allocation par pixel ; size 384 vise < ~25 ms.
const sphereBuffers = new Map();
const sphereLuts = new Map();
export function renderSpherePixels(texture, size, rot, tilt, opts = {}) {
  const { width: tw, height: th, data: tex } = texture;
  let data = opts.reuseBuffer ? sphereBuffers.get(size) : null;
  if (!data || data.length !== size * size * 4) {
    data = new Uint8ClampedArray(size * size * 4);
    if (opts.reuseBuffer) sphereBuffers.set(size, data);
  } else data.fill(0);

  let sun = opts.sun || [-0.55, 0.45, 0.7];
  let lx = sun.x !== undefined ? sun.x : sun[0];
  let ly = sun.y !== undefined ? sun.y : sun[1];
  let lz = sun.z !== undefined ? sun.z : sun[2];
  const llen = Math.sqrt(lx * lx + ly * ly + lz * lz) || 1;
  lx /= llen; ly /= llen; lz /= llen;

  const cosT = Math.cos(tilt), sinT = Math.sin(tilt);
  const invSize2 = 2 / size;
  // Décalage de longitude en fraction de tour, normalisé une fois :
  // u = atan2(x,z0)/2π + uBase ∈ [-0.5, 1.5), un seul recalage suffit.
  let uBase = (Math.PI - rot) / TAU;
  uBase -= Math.floor(uBase);
  const invTau = 1 / TAU;
  const thOverPi = th / Math.PI;

  // LUT asin(y0) → ligne de texture (float), 8192 entrées sur [-1,1] :
  // précision largement suffisante pour un échantillonnage nearest.
  const LUT_N = 8192;
  let rowLut = sphereLuts.get(th);
  if (!rowLut) {
    rowLut = new Float32Array(LUT_N + 1);
    for (let i = 0; i <= LUT_N; i++) {
      const y0 = (i / LUT_N) * 2 - 1;
      rowLut[i] = (Math.PI / 2 - Math.asin(clamp(y0, -1, 1))) * thOverPi;
    }
    sphereLuts.set(th, rowLut);
  }

  // Précalculs par colonne : x écran et x².
  const colKey = 'col' + size;
  let colX = sphereLuts.get(colKey), colX2 = sphereLuts.get(colKey + '2');
  if (!colX || colX.length !== size) {
    colX = new Float64Array(size); colX2 = new Float64Array(size);
    sphereLuts.set(colKey, colX); sphereLuts.set(colKey + '2', colX2);
  }
  for (let px = 0; px < size; px++) {
    const x = (px + 0.5) * invSize2 - 1;
    colX[px] = x;
    colX2[px] = x * x;
  }

  for (let py = 0; py < size; py++) {
    const y = 1 - (py + 0.5) * invSize2; // y écran vers le haut
    const y2 = y * y;
    if (y2 > 1) continue;
    const xMax = Math.sqrt(1 - y2);
    // Bornes de colonnes dans le disque pour cette ligne.
    let px0 = Math.ceil(((1 - xMax) / invSize2) - 0.5);
    let px1 = Math.floor(((1 + xMax) / invSize2) - 0.5);
    if (px0 < 0) px0 = 0;
    if (px1 >= size) px1 = size - 1;
    const yCos = y * cosT;   // base de y0 = y·cos(tilt) + z·sin(tilt)
    const ySin = -y * sinT;  // base de z0 = -y·sin(tilt) + z·cos(tilt)
    const lyTerm = y * ly;
    let di = (py * size + px0) * 4;
    for (let px = px0; px <= px1; px++, di += 4) {
      const x = colX[px];
      const r2 = colX2[px] + y2;
      if (r2 > 1) continue; // coins de ligne : alpha reste 0
      const z = Math.sqrt(1 - r2);
      const y0 = yCos + z * sinT;
      const z0 = ySin + z * cosT;

      // Échantillonnage bilinéaire (point 29) : plus de pixels nearest.
      let u = Math.atan2(x, z0) * invTau + uBase;
      if (u >= 1) u -= 1; else if (u < 0) u += 1;
      const fx = u * tw - 0.5;
      const tx0 = Math.floor(fx), txFrac = fx - tx0;
      const txA = ((tx0 % tw) + tw) % tw, txB = (txA + 1) % tw;
      const lutIdx = ((y0 * 0.5 + 0.5) * LUT_N) | 0;
      const fy = rowLut[lutIdx < 0 ? 0 : lutIdx > LUT_N ? LUT_N : lutIdx] - 0.5;
      const ty0 = Math.floor(fy), tyFrac = fy - ty0;
      const tyA = clamp(ty0, 0, th - 1), tyB = clamp(ty0 + 1, 0, th - 1);
      const i00 = (tyA * tw + txA) * 4, i10 = (tyA * tw + txB) * 4;
      const i01 = (tyB * tw + txA) * 4, i11 = (tyB * tw + txB) * 4;
      const w00 = (1 - txFrac) * (1 - tyFrac), w10 = txFrac * (1 - tyFrac);
      const w01 = (1 - txFrac) * tyFrac, w11 = txFrac * tyFrac;
      let r = tex[i00] * w00 + tex[i10] * w10 + tex[i01] * w01 + tex[i11] * w11;
      let g = tex[i00 + 1] * w00 + tex[i10 + 1] * w10 + tex[i01 + 1] * w01 + tex[i11 + 1] * w11;
      let b = tex[i00 + 2] * w00 + tex[i10 + 2] * w10 + tex[i01 + 2] * w01 + tex[i11 + 2] * w11;

      const dot = x * lx + lyTerm + z * lz;
      let f = 0.30 + 0.88 * (dot > 0 ? dot : 0);
      if (f > 1.12) f = 1.12;
      f *= 0.78 + 0.22 * z;
      r *= f; g *= f; b *= f;
      // Nuages dérivants + lumières urbaines côté nuit, procéduraux et
      // bornés : hash spatial stable, pas de texture supplémentaire.
      const cloudSeed = Math.sin((u * 37 + (opts.cloudShift || 0)) * 12.9898 + fy * 0.11) * 43758.5453;
      const cloud = cloudSeed - Math.floor(cloudSeed);
      if (cloud > 0.93 && dot > -0.1) {
        const a = (cloud - 0.93) * 2.2 * Math.max(0.25, f);
        r += (242 - r) * a; g += (246 - g) * a; b += (248 - b) * a;
      }
      const landish = g > b * 0.82 && r < 205;
      if (dot < 0.08 && landish) {
        const citySeed = Math.sin(txA * 12.9898 + tyA * 78.233) * 43758.5453;
        if (citySeed - Math.floor(citySeed) > 0.965) {
          const glow = (0.08 - dot) * 1.5 * (opts.cityLights ?? 1);
          r += 255 * glow; g += 190 * glow; b += 80 * glow;
        }
      }
      // Reflet spéculaire océanique discret.
      if (b > g + 12 && dot > 0.72) { const spec = (dot - 0.72) * 34; r += spec; g += spec; b += spec; }
      data[di] = r; data[di + 1] = g; data[di + 2] = b; data[di + 3] = 255;
    }
  }
  return { width: size, height: size, data };
}

// ------------------------------------------------------- grands cercles
// n+1 points {lat, lon} le long du grand cercle de a vers b (slerp),
// extrémités exactes. Pour les routes commerciales animées.
export function greatCirclePoints(a, b, n = 24) {
  const toVec = p => {
    const c = Math.cos(p.lat);
    return [c * Math.sin(p.lon), Math.sin(p.lat), c * Math.cos(p.lon)];
  };
  const va = toVec(a), vb = toVec(b);
  const dot = clamp(va[0] * vb[0] + va[1] * vb[1] + va[2] * vb[2], -1, 1);
  const omega = Math.acos(dot);
  const sinOmega = Math.sin(omega);
  const points = new Array(n + 1);
  points[0] = { lat: a.lat, lon: a.lon };
  points[n] = { lat: b.lat, lon: b.lon };
  if (n <= 1) return points;

  if (sinOmega < 1e-9) {
    if (omega < Math.PI / 2) {
      // Points confondus : interpolation linéaire en lat/lon.
      for (let i = 1; i < n; i++) {
        const t = i / n;
        points[i] = { lat: lerp(a.lat, b.lat, t), lon: lerp(a.lon, b.lon, t) };
      }
    } else {
      // Antipodes : grand cercle quelconque via un axe orthogonal à va.
      const ref = Math.abs(va[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
      let ox = va[1] * ref[2] - va[2] * ref[1];
      let oy = va[2] * ref[0] - va[0] * ref[2];
      let oz = va[0] * ref[1] - va[1] * ref[0];
      const ol = Math.sqrt(ox * ox + oy * oy + oz * oz);
      ox /= ol; oy /= ol; oz /= ol;
      for (let i = 1; i < n; i++) {
        const t = (i / n) * Math.PI;
        const c = Math.cos(t), s = Math.sin(t);
        const x = va[0] * c + ox * s, y = va[1] * c + oy * s, z = va[2] * c + oz * s;
        points[i] = { lat: Math.asin(clamp(y, -1, 1)), lon: Math.atan2(x, z) };
      }
    }
    return points;
  }

  for (let i = 1; i < n; i++) {
    const t = i / n;
    const ka = Math.sin((1 - t) * omega) / sinOmega;
    const kb = Math.sin(t * omega) / sinOmega;
    const x = va[0] * ka + vb[0] * kb;
    const y = va[1] * ka + vb[1] * kb;
    const z = va[2] * ka + vb[2] * kb;
    points[i] = { lat: Math.asin(clamp(y, -1, 1)), lon: Math.atan2(x, z) };
  }
  return points;
}
