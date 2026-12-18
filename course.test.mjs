/* v4.0.0 課程結構、Candy 口訣、兩層音變與純 NMIXX 實戰接線測試。 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const sandbox = { window: {}, self: {} };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(root, 'js', 'version.js'), 'utf8'), sandbox);
vm.runInContext(fs.readFileSync(path.join(root, 'js', 'course-data.js'), 'utf8'), sandbox);
vm.runInContext(fs.readFileSync(path.join(root, 'js', 'songs-data.js'), 'utf8'), sandbox);

const course = sandbox.window.HANGUL_COURSE_DATA;
const nmixx = sandbox.window.HANGUL_NMIXX_DATA;
const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const courseUi = fs.readFileSync(path.join(root, 'js', 'course-ui.js'), 'utf8');
const kpopUi = fs.readFileSync(path.join(root, 'js', 'kpop-ui.js'), 'utf8');

assert.equal(sandbox.self.HANGUL_VERSION, '4.1.0');
assert.equal(course.version, '4.0.0');
assert.equal(nmixx.version, '4.0.0');

// 課程 9 關與 Candy 教學元素
assert.equal(course.lessons.length, 9);
for (const lesson of course.lessons) {
  assert.ok(lesson.tipBadge, `第 ${lesson.number} 關缺少 tipBadge`);
  assert.ok(lesson.nmixxTieIn && lesson.nmixxTieIn.word, `第 ${lesson.number} 關缺少 nmixxTieIn`);
  for (const sound of lesson.sounds) {
    assert.ok(sound.mnemonic, `音卡 ${sound.letter} 缺少象形/口訣 mnemonic`);
  }
}
assert.deepEqual(
  Array.from(course.lessons.find(lesson => lesson.id === 'aspirated').sounds, item => item.letter),
  ['ㅋ', 'ㅌ', 'ㅍ', 'ㅊ', 'ㅎ']
);
assert.deepEqual(
  Array.from(course.lessons.find(lesson => lesson.id === 'resonants').sounds, item => item.letter),
  ['ㄴ', 'ㅁ', 'ㄹ', 'ㅇ']
);

// 399 組合表
const full = course.matrixGroups.find(group => group.id === 'all');
assert.equal(full.consonants.length, 19);
assert.equal(full.vowels.length, 21);
assert.equal(full.consonants.length * full.vowels.length, 399);

// 單收音兩大組 + 7 獨立代表音 + 雙收音 11 種與口訣
assert.equal(course.singleBatchimGroups.length, 2);
assert.equal(course.singleBatchimGroups[0].items.length, 4);
assert.equal(course.singleBatchimGroups[1].items.length, 3);
assert.deepEqual(Array.from(course.singleBatchim, item => item.sound), ['ㄱ', 'ㄴ', 'ㅁ', 'ㅇ', 'ㄹ', 'ㄷ', 'ㅂ']);
assert.deepEqual(Array.from(course.singleBatchim, item => item.standalone), ['악', '안', '암', '앙', '알', '앋', '압']);
assert.match(course.doubleBatchimMeta.mnemonicRule, /老公.*老婆.*老媽/);

assert.deepEqual(Array.from(course.doubleBatchimGroups, group => group.sound), ['ㄱ', 'ㄴ', 'ㅁ', 'ㄹ', 'ㅂ']);
assert.deepEqual(
  Array.from(course.doubleBatchimGroups.flatMap(group => group.items), item => item.letters).sort(),
  ['ㄳ','ㄵ','ㄶ','ㄺ','ㄻ','ㄼ','ㄽ','ㄾ','ㄿ','ㅀ','ㅄ'].sort()
);
assert.equal(course.doubleBatchimLiaison.length, 8);
assert.equal(course.doubleBatchimExceptions.length, 2);

// 12 類標準發音兩層分類（Top 6 + 進階 6 類）
assert.deepEqual(
  Array.from(course.soundChanges, rule => rule.id),
  ['liaison', 'lexical-boundary', 'nasal', 'tense', 'aspiration', 'palatal', 'liquid', 'n-insertion', 'saisiot', 'vowel-rules', 'letter-names', 'vowel-length']
);
assert.equal(course.soundChanges.filter(rule => rule.tier === 'core').length, 6);
assert.equal(course.soundChanges.filter(rule => rule.tier === 'advanced').length, 6);
assert.equal(course.soundChanges.flatMap(rule => rule.examples).length, 59);
assert.equal(course.soundChanges.flatMap(rule => rule.examples).filter(example => example.quiz !== false).length, 52);

// 6 主分頁與 NMIXX 實戰、注音開關、六種測驗接線
for (const id of ['course-view', 'matrix-view', 'final-view', 'sound-change-view', 'course-quiz-view', 'toolbox-view']) {
  assert.match(index, new RegExp(`id=["']${id}["']`));
}
for (const id of ['track-idols', 'track-lyrics', 'tab-idols', 'tab-lyrics', 'matrixZhuyin', 'matrixRoman', 'soundChangeTiers']) {
  assert.match(index, new RegExp(`id=["']${id}["']`));
}
assert.doesNotMatch(index, /PUBLIC PREVIEW|v\d+\.\d+\.\d+-preview|Preview —/i, '正式版 v4.0.0 不應再有 PREVIEW 預覽字樣');

for (const mode of ['split', 'hear', 'triad', 'final', 'sound', 'mistakes']) {
  assert.match(courseUi, new RegExp(`id:\\s*['"]${mode}['"]`));
}
assert.doesNotMatch(courseUi, /id:\s*['"]compose['"]/);
assert.match(kpopUi, /toggleLoop/);
assert.match(kpopUi, /nmixxPersonalSongbookV4/);

// 防止歌單橫列在 pointerdown 立即 setPointerCapture，否則 Chromium 會吃掉子按鈕 .song-chip 的 click
const pointerDownIdx = kpopUi.indexOf("chips.addEventListener('pointerdown'");
const pointerMoveIdx = kpopUi.indexOf("chips.addEventListener('pointermove'");
const pointerUpIdx = kpopUi.indexOf("chips.addEventListener('pointerup'");
assert.ok(pointerDownIdx > 0 && pointerMoveIdx > pointerDownIdx && pointerUpIdx > pointerMoveIdx);
const pointerDownBlock = kpopUi.slice(pointerDownIdx, pointerMoveIdx).replace(/\/\/.*$/gm, '');
const pointerMoveBlock = kpopUi.slice(pointerMoveIdx, pointerUpIdx).replace(/\/\/.*$/gm, '');
assert.doesNotMatch(pointerDownBlock, /\.setPointerCapture\s*\(/, 'pointerdown 不可直接呼叫 setPointerCapture');
assert.match(pointerMoveBlock, /Math\.abs\(delta\)[\s\S]*\.setPointerCapture\s*\(/, '須等拖移超過門檻才在 pointermove 呼叫 setPointerCapture');

// v4.1.0 私有全曲整合、.txt 匯入與 Cloudflare Access PWA 安全防護檢查
assert.match(kpopUi, /HANGUL_LOCAL_SONGS/);
assert.match(kpopUi, /import-txt-btn/);
assert.match(kpopUi, /META_LINE_RE/);
const swSrc = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
assert.match(swSrc, /response\.type\s*===\s*'basic'/);
assert.match(index, /<link\s+rel="manifest"\s+href="manifest\.json"\s+crossorigin="use-credentials">/);

// 純 NMIXX 驗證（0 aespa / 0 ITZY）
assert.equal(nmixx.cards.length, 8);
assert.equal(nmixx.songs.length, 15);
for (const song of nmixx.songs) {
  assert.equal(song.group, 'NMIXX', `${song.song} 必須是 NMIXX`);
  assert.ok(song.lines.length >= 4, `${song.song} 至少需 4 句歌詞`);
}
for (const file of ['index.html', 'js/course-data.js', 'js/songs-data.js', 'js/course-ui.js', 'js/kpop-ui.js']) {
  const txt = fs.readFileSync(path.join(root, file), 'utf8');
  assert.doesNotMatch(txt, /aespa|ITZY|있지|에스파/i, `${file} 不應殘留非 NMIXX 團體`);
}

console.log('PASS: v4.0.0 9 Candy lessons, 399 matrix, 2-group batchim, 2-tier 12 sound changes, 6 quiz modes, and 15 pure NMIXX songs verified');
