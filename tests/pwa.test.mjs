// Garde-fou PWA : manifeste, icônes, service worker, transfert de sauvegarde.
import { readFileSync, existsSync } from 'node:fs';
import assert from 'node:assert';

const root = new URL('..', import.meta.url).pathname;
const read = p => readFileSync(root + p, 'utf8');

const manifest = JSON.parse(read('manifest.webmanifest'));
assert.equal(manifest.name.startsWith('GENÈSE'), true, 'nom GENÈSE');
assert.equal(manifest.short_name, 'GENÈSE');
assert.equal(manifest.lang, 'fr');
assert.equal(manifest.display, 'standalone');
assert.equal(manifest.scope, './', 'scope relatif, correct en sous-chemin Pages');
assert.equal(manifest.start_url.startsWith('./'), true, 'start_url relatif');
assert.equal(manifest.background_color, '#0c120c');
assert.equal(manifest.theme_color, '#0c120c');

function pngSizeFromDataUri(uri, label) {
  assert.ok(uri.startsWith('data:image/png;base64,'), `${label} : PNG en data URI`);
  const buf = Buffer.from(uri.split(',')[1], 'base64');
  assert.equal(buf.subarray(1, 4).toString(), 'PNG', `${label} est un PNG`);
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
}
const pngIcons = manifest.icons.filter(i => i.type === 'image/png');
assert.deepEqual(pngIcons.map(i => [i.sizes, i.purpose]),
  [['192x192', 'any'], ['512x512', 'any'], ['512x512', 'maskable']]);
assert.deepEqual(pngSizeFromDataUri(pngIcons[0].src, 'icône 192'), [192, 192]);
assert.deepEqual(pngSizeFromDataUri(pngIcons[1].src, 'icône 512'), [512, 512]);
assert.deepEqual(pngSizeFromDataUri(pngIcons[2].src, 'icône maskable'), [512, 512]);
assert.ok(existsSync(root + 'icons/icon.svg'), 'icône SVG source');

const html = read('index.html');
for (const needle of [
  'rel="manifest" href="manifest.webmanifest"',
  'rel="apple-touch-icon" sizes="180x180" href="data:image/png;base64,',
  'apple-mobile-web-app-capable',
  'apple-mobile-web-app-title" content="GENÈSE"',
  'id="installHelp"',
  'id="introImportFile"',
  'id="pwaUpdate"',
]) assert.ok(html.includes(needle), `index.html contient ${needle}`);

const appleUri = html.match(/rel="apple-touch-icon"[^>]*href="([^"]+)"/)[1];
assert.deepEqual(pngSizeFromDataUri(appleUri, 'apple-touch-icon'), [180, 180]);

const sw = read('sw.js');
for (const asset of ['./index.html', './style.css', './src/main.js', './src/sim.js',
  './manifest.webmanifest', './icons/icon.svg']) {
  assert.ok(sw.includes(`'${asset}'`), `service worker précache ${asset}`);
  assert.ok(existsSync(root + asset.slice(2)), `${asset} existe`);
}
assert.ok(sw.includes("request.mode === 'navigate'"), 'repli navigation hors ligne');
assert.ok(!sw.includes('localStorage.'), 'le SW ne touche pas aux sauvegardes');

const main = read('src/main.js');
for (const needle of ['beforeinstallprompt', 'isStandaloneApp', 'registerServiceWorker',
  'introImportFile', 'Exporter la sauvegarde', 'Sur l’écran d’accueil']) {
  assert.ok(main.includes(needle), `main.js contient ${needle}`);
}

// Safe-area iPhone standalone : viewport-fit=cover + black-translucent
// dessinent sous la barre de statut ; l'en-tête, les modales, la feuille et
// la navigation doivent appliquer les quatre insets (bug Pablo 2026-12-31 :
// GENÈSE et les boutons de vitesse sous l'heure et la batterie).
assert.ok(html.includes('viewport-fit=cover'), 'viewport-fit=cover');
assert.ok(html.includes('black-translucent'), 'barre de statut translucide');
const css = read('style.css');
for (const needle of [
  '--safe-top:env(safe-area-inset-top,0px)',
  '--safe-right:env(safe-area-inset-right,0px)',
  '--safe-bottom:env(safe-area-inset-bottom,0px)',
  '--safe-left:env(safe-area-inset-left,0px)',
  'padding:calc(8px + var(--safe-top))',
  'padding:calc(6px + var(--safe-top))',
  'calc(18px + var(--safe-top))',
  'calc(6px + var(--safe-bottom)) calc(4px + var(--safe-left))',
  '100dvh - 68px - var(--safe-bottom) - var(--safe-top) - 118px',
]) assert.ok(css.includes(needle), `style.css contient ${needle}`);

console.log('PWA OK : manifeste, icônes 192/512/maskable/180, SW hors ligne, transfert, safe-area.');
