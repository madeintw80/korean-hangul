/* 從模組化資料檔案反推所有可點擊的固定韓文音檔清單，供 sync_audio.py 與測試共用。 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function loadAppModules() {
  const ctx = { window: {}, self: {} };
  vm.createContext(ctx);
  for (const rel of ['js/version.js', 'js/hangul-engine.js', 'js/course-data.js', 'js/songs-data.js']) {
    const code = fs.readFileSync(path.join(root, rel), 'utf8');
    vm.runInContext(code, ctx, { filename: rel });
  }
  return {
    version: ctx.self.HANGUL_VERSION,
    cacheName: ctx.self.HANGUL_CACHE_NAME,
    engine: ctx.window.HangulEngine,
    courseData: ctx.window.HANGUL_COURSE_DATA,
    nmixxData: ctx.window.HANGUL_NMIXX_DATA,
  };
}

export function extractAudioPlan() {
  const { version, engine, courseData, nmixxData } = loadAppModules();
  const previewText = '안녕하세요. 오늘도 같이 한국어를 천천히 연습해 볼까요?';
  const coreSet = new Set();
  const allSet = new Set();

  const add = (text, isCore = false) => {
    const normalized = String(text ?? '').trim();
    if (!normalized) return;
    allSet.add(normalized);
    if (isCore) coreSet.add(normalized);
  };

  add(previewText, true);

  for (const lesson of courseData.lessons) {
    for (const sound of lesson.sounds) add(sound.sample, true);
    for (const row of lesson.compare || []) {
      for (const value of row) add(value, true);
    }
    if (lesson.nmixxTieIn && lesson.nmixxTieIn.word) {
      add(lesson.nmixxTieIn.word, true);
    }
  }

  for (const cho of engine.CHO) {
    for (const jung of engine.JUNG) {
      add(engine.composeHangul(cho, jung, ''), true);
    }
  }

  for (const item of courseData.singleBatchim) {
    add(item.standalone, true);
    add(item.example.word, true);
  }
  for (const group of courseData.singleBatchimGroups || []) {
    for (const w of group.brotherCompare || []) add(w, true);
    for (const item of group.items || []) {
      add(item.standalone, true);
      add(item.example.word, true);
    }
  }
  for (const group of courseData.doubleBatchimGroups) {
    for (const item of group.items) add(item.word, true);
  }
  for (const item of courseData.doubleBatchimLiaison) add(item.word, true);
  for (const item of courseData.doubleBatchimExceptions) add(item.word, true);
  for (const rule of courseData.soundChanges) {
    for (const example of rule.examples) add(example.written, true);
  }

  for (const card of nmixxData.cards) add(card.han, true);
  for (const phrase of nmixxData.phrases) add(phrase.han, true);

  // 歌詞整句與逐字 chips：首次點擊後 cache-first，不塞進 PWA 安裝核心快取
  for (const song of nmixxData.songs) {
    for (const line of song.lines) {
      add(line.han, false);
      let tokens;
      if (line.pron) {
        tokens = line.pron.split(' ').filter(Boolean).map(p => {
          const m = p.match(/^([^가-힣]*)([가-힣]+)([^가-힣]*)$/);
          return { isKo: Boolean(m), koPron: m ? m[2] : p };
        });
      } else {
        tokens = engine.applyPronLine(line.han).tokens;
      }
      for (const tok of tokens) {
        if (tok.isKo) add(tok.koPron || tok.p, false);
      }
    }
  }

  return {
    version,
    previewText,
    coreTexts: [...coreSet],
    allTexts: [...allSet],
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.stdout.write(JSON.stringify(extractAudioPlan(), null, 2));
}
