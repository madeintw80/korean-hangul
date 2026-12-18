/* PWA manifest、圖示、Service Worker 與 v4.1.0 模組版本一致性測試。 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const versionJs = fs.readFileSync(path.join(root, 'js', 'version.js'), 'utf8');
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
const generator = fs.readFileSync(path.join(root, 'generate_icons.py'), 'utf8');

assert.match(versionJs, /HANGUL_VERSION = '4\.1\.0'/);
assert.match(versionJs, /HANGUL_CACHE_NAME = 'hangul-v4\.1\.0'/);
assert.match(index, /<title>한글 Studio v4\.1\.0/);
assert.doesNotMatch(index, /PUBLIC PREVIEW|v\d+\.\d+\.\d+-preview|Preview —/i);

const expectedIcons = [
  { src: 'icons/favicon-32.png', size: 32 },
  { src: 'icons/apple-touch-icon-180.png', size: 180 },
  { src: 'icons/icon-192.png', size: 192, purpose: 'any' },
  { src: 'icons/icon-512.png', size: 512, purpose: 'any' },
  { src: 'icons/icon-maskable-512.png', size: 512, purpose: 'maskable' },
];

function pngSize(filePath) {
  const data = fs.readFileSync(filePath);
  assert.deepEqual([...data.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  return { width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
}

for (const icon of expectedIcons) {
  const dimensions = pngSize(path.join(root, icon.src));
  assert.deepEqual(dimensions, { width: icon.size, height: icon.size });
  assert.match(sw, new RegExp(icon.src.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
}

assert.deepEqual(
  manifest.icons,
  expectedIcons.slice(2).map(icon => ({
    src: icon.src,
    sizes: `${icon.size}x${icon.size}`,
    type: 'image/png',
    purpose: icon.purpose,
  }))
);

for (const mod of [
  'style.css?v=4.1.0',
  'js/version.js?v=4.1.0',
  'audio/manifest.js?v=4.1.0',
  'js/hangul-engine.js?v=4.1.0',
  'js/audio-player.js?v=4.1.0',
  'js/course-data.js?v=4.1.0',
  'js/songs-data.js?v=4.1.0',
  'js/course-ui.js?v=4.1.0',
  'js/kpop-ui.js?v=4.1.0',
  'js/sw-register.js?v=4.1.0',
]) {
  assert.ok(index.includes(mod), `index.html 缺少 ${mod}`);
  const bare = mod.split('?')[0];
  assert.ok(sw.includes(bare), `sw.js ASSETS 缺少 ${bare}`);
}

assert.ok(index.indexOf('js/version.js') < index.indexOf('js/hangul-engine.js'));
assert.ok(index.indexOf('audio/manifest.js') < index.indexOf('js/audio-player.js'));
assert.ok(index.indexOf('js/hangul-engine.js') < index.indexOf('js/course-ui.js'));
assert.ok(index.indexOf('js/songs-data.js') < index.indexOf('js/kpop-ui.js'));
assert.doesNotMatch(generator, /BASE\s*=\s*r?["']C:\\\\Users/i);

console.log('PASS: favicon, v4.1.0 modules, sw.js cache, and PWA icons are wired');
