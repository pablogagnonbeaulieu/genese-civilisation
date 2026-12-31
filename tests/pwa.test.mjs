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

function pngSize(path) {
  const buf = readFileSync(root + path);
  assert.equal(buf.subarray(1, 4).toString(), 'PNG', `${path} est un PNG`);
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
}
const bySrc = Object.fromEntries(manifest.icons.map(i => [i.src, i]));
assert.deepEqual(pngSize('icons/icon-192.png'), [192, 192]);
assert.deepEqual(pngSize('icons/icon-512.png'), [512, 512]);
assert.deepEqual(pngSize('icons/icon-maskable-512.png'), [512, 512]);
assert.deepEqual(pngSize('icons/apple-touch-icon.png'), [180, 180]);
assert.equal(bySrc['icons/icon-192.png'].sizes, '192x192');
assert.equal(bySrc['icons/icon-512.png'].sizes, '512x512');
assert.equal(bySrc['icons/icon-maskable-512.png'].purpose, 'maskable');
assert.ok(existsSync(root + 'icons/icon.svg'), 'icône SVG source');

const html = read('index.html');
for (const needle of [
  'rel="manifest" href="manifest.webmanifest"',
  'rel="apple-touch-icon" sizes="180x180" href="icons/apple-touch-icon.png"',
  'apple-mobile-web-app-capable',
  'apple-mobile-web-app-title" content="GENÈSE"',
  'id="installHelp"',
  'id="introImportFile"',
  'id="pwaUpdate"',
]) assert.ok(html.includes(needle), `index.html contient ${needle}`);

const sw = read('sw.js');
for (const asset of ['./index.html', './style.css', './src/main.js', './src/sim.js',
  './manifest.webmanifest', './icons/icon-512.png', './icons/apple-touch-icon.png']) {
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

console.log('PWA OK : manifeste, icônes 192/512/maskable/180, SW hors ligne, transfert.');
