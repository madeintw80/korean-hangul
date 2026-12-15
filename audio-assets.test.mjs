/* 三聲線音檔全覆蓋與無裝置 TTS 回歸測試（單一來源反推自 tools/extract_audio_texts.mjs）。 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractAudioPlan, loadAppModules } from './tools/extract_audio_texts.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const manifestSource = fs.readFileSync(path.join(root, 'audio', 'manifest.js'), 'utf8');
const manifest = JSON.parse(
  manifestSource.replace(/^self\.HANGUL_AUDIO = /, '').replace(/;\s*$/, '')
);

const plan = extractAudioPlan();
const { nmixxData } = loadAppModules();

assert.equal(manifest.version, '4.0.0');
assert.deepEqual(Object.keys(manifest.voices), ['sarah', 'olivia', 'emily']);
assert.equal(Object.keys(manifest.texts).length, plan.allTexts.length);
assert.equal(manifest.files.length, plan.allTexts.length * 3);
assert.equal(manifest.coreFiles.length, plan.coreTexts.length * 3);

for (const text of plan.allTexts) {
  assert.ok(manifest.texts[text], `缺少固定教材／NMIXX 音檔：${text}`);
  assert.deepEqual(Object.keys(manifest.texts[text]), ['sarah', 'olivia', 'emily']);
}

for (const text of plan.coreTexts) {
  for (const relPath of Object.values(manifest.texts[text])) {
    assert.ok(manifest.coreFiles.includes(relPath), `核心音檔未進 PWA coreFiles：${relPath}`);
  }
}

// 確認磁碟無孤兒 MP3，且每個 MP3 均有效 > 1000 bytes
let diskMp3Count = 0;
for (const voiceId of ['sarah', 'olivia', 'emily']) {
  const files = fs.readdirSync(path.join(root, 'audio', voiceId)).filter(f => f.endsWith('.mp3'));
  diskMp3Count += files.length;
}
assert.equal(diskMp3Count, manifest.files.length, `磁碟 MP3 數量 (${diskMp3Count}) 應等於 manifest (${manifest.files.length})`);

for (const relPath of manifest.files) {
  const fullPath = path.join(root, relPath);
  assert.ok(fs.existsSync(fullPath), `missing file: ${relPath}`);
  assert.ok(fs.statSync(fullPath).size > 1000, `audio file too small: ${relPath}`);
}

// 確認語境化短音標記均存在且在可點擊範圍內
const allTextSet = new Set(plan.allTexts);
const contextualSet = new Set(manifest.contextualShortTexts);
assert.equal(contextualSet.size, manifest.contextualShortTexts.length);
for (const text of contextualSet) {
  assert.ok(allTextSet.has(text), `contextual short text 不在教材內：${text}`);
  assert.ok(manifest.texts[text], `contextual short text 缺少 manifest 條目：${text}`);
}

// 確認所有內建 NMIXX 歌詞都含韓文字元且無舊團殘留
for (const song of nmixxData.songs) {
  for (const line of song.lines) {
    assert.ok(/[가-힣]/.test(line.han), `發現無韓文的內建歌詞：${song.song} -> ${line.han}`);
  }
}
for (const removedGroupText of ['에스파', '있지', '블랙핑크', '트와이스']) {
  assert.equal(manifest.texts[removedGroupText], undefined, `已移除舊團名不應留於 manifest：${removedGroupText}`);
}

// 確認任何前端檔皆未引入裝置 TTS / Web Speech
const frontendFiles = [
  'index.html',
  'sw.js',
  'js/version.js',
  'js/hangul-engine.js',
  'js/audio-player.js',
  'js/course-data.js',
  'js/songs-data.js',
  'js/course-ui.js',
  'js/kpop-ui.js',
  'js/sw-register.js',
];
for (const rel of frontendFiles) {
  const source = fs.readFileSync(path.join(root, rel), 'utf8');
  assert.doesNotMatch(
    source,
    /speechSynthesis|SpeechSynthesisUtterance|speakSystem|playCloud|ttsMode/,
    `禁止出現裝置或舊雲端 TTS API：${rel}`
  );
}

const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
assert.match(sw, /version\.js\?v=4\.0\.0/);
assert.match(sw, /CORE_AUDIO/);

console.log(`PASS: v4.0.0 ${Object.keys(manifest.texts).length} texts × 3 voices = ${manifest.files.length} MP3 files (${manifest.coreFiles.length} core, ${contextualSet.size} contextual)`);
