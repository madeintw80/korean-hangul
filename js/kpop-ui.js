/* =====================================================================
   한글 Studio v4.0.0 — 純 NMIXX 實戰與整首歌詞教室
   - Sub-tab 1：NMIXX 團名、粉絲名 NSWER、6 位成員與應援短語
   - Sub-tab 2：15 首 NMIXX 代表作精華教室 ＋「我的整首歌詞課本」（支援分區與自動配對本機靜態音檔）
   - 全程嚴格使用 DOM el()/createTextNode() 呈現歌詞文字，杜絕 self-XSS
   ===================================================================== */
(function (global) {
  'use strict';

  const ENGINE = global.HangulEngine;
  const AUDIO = global.HangulAudio;
  const DATA = global.HANGUL_NMIXX_DATA;
  if (!ENGINE || !AUDIO || !DATA) return;

  const { applyPronLine, romWord, zhuWord } = ENGINE;
  const { speak, speakSeq, stopSpeak, toggleLoop, hasAudio, getCurrentRate } = AUDIO;

  const PRACTICED_KEY = 'nmixxPracticedLinesV4';
  const SONGBOOK_KEY = 'nmixxPersonalSongbookV4';
  const META_LINE_RE = /^@(id|title|album|year|level|difficulty|tags)\s*:/i;

  let lyricsMode = 'songs';      // 'songs' | 'songbook'
  let songFilter = 'all';        // 'all' | 'beginner' | 'recent' | 'full'
  let currentSongId = DATA.songs[0].id;
  let blindMode = false;
  let practicedMap = loadJson(PRACTICED_KEY, {});
  let personalBooks = loadPersonalBooks();
  let currentBookId = personalBooks.length ? personalBooks[0].id : null;
  let editingBookId = null;      // null | 'new' | bookId

  function normalizeSongTitle(title) {
    return String(title || '').trim().toLowerCase();
  }

  // 自動整合內建歌單與 local-songbooks/songs-pack.js（同歌名／同 id 以完整全曲取代精華卡）
  function getAllSongs() {
    const builtIns = Array.isArray(DATA.songs) ? DATA.songs : [];
    const locals = Array.isArray(global.HANGUL_LOCAL_SONGS) ? global.HANGUL_LOCAL_SONGS : [];
    if (!locals.length) return builtIns;

    const merged = builtIns.map(item => ({ ...item }));
    const extraSongs = [];
    locals.forEach(localSong => {
      if (!localSong || !Array.isArray(localSong.lines) || !localSong.lines.length) return;
      const matchIdx = merged.findIndex(
        b => b.id === localSong.id || normalizeSongTitle(b.song) === normalizeSongTitle(localSong.song)
      );
      if (matchIdx >= 0) {
        const base = merged[matchIdx];
        const useCustomTags = Array.isArray(localSong.focusTags)
          && localSong.focusTags.length
          && !(localSong.focusTags.length === 1 && localSong.focusTags[0] === '全曲');
        merged[matchIdx] = {
          ...base,
          ...localSong,
          album: localSong.album && localSong.album !== '個人全曲課本' ? localSong.album : base.album,
          year: localSong.year || base.year,
          level: localSong.level && localSong.level !== '全曲練習' ? localSong.level : base.level,
          difficulty: localSong.difficulty || base.difficulty,
          focusTags: useCustomTags ? localSong.focusTags : (base.focusTags || ['全曲']),
          isFullSong: true,
        };
      } else {
        extraSongs.push({ ...localSong, isFullSong: true });
      }
    });
    return [...extraSongs, ...merged];
  }

  function loadJson(key, fallback) {
    try {
      const val = JSON.parse(localStorage.getItem(key) || 'null');
      return val && typeof val === 'object' ? val : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function savePracticed() {
    localStorage.setItem(PRACTICED_KEY, JSON.stringify(practicedMap));
  }

  function loadPersonalBooks() {
    const saved = loadJson(SONGBOOK_KEY, null);
    if (Array.isArray(saved)) return saved;
    // 若使用者在舊版曾貼過歌詞，自動匯入成為個人課本第一本
    const legacy = localStorage.getItem('pastedLyrics');
    if (legacy && legacy.trim()) {
      const migrated = [{
        id: 'book-legacy',
        title: '我上次貼上的歌詞筆記',
        raw: legacy.trim(),
        updatedAt: Date.now(),
      }];
      localStorage.setItem(SONGBOOK_KEY, JSON.stringify(migrated));
      return migrated;
    }
    return [];
  }

  function savePersonalBooks() {
    localStorage.setItem(SONGBOOK_KEY, JSON.stringify(personalBooks));
  }

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function makeInteractive(element, action, label) {
    element.setAttribute('role', 'button');
    element.setAttribute('tabindex', '0');
    if (label) element.setAttribute('aria-label', label);
    element.onclick = action;
    element.onkeydown = event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        action(event);
      }
    };
    return element;
  }

  /* ---------------------------------------------------------------------
     Sub-tab 1：NMIXX 團名、粉絲名 NSWER、6 位成員與追星實用語
     --------------------------------------------------------------------- */
  function renderNmixxMembers() {
    const root = document.getElementById('tab-idols');
    if (!root) return;
    root.innerHTML = '';

    root.appendChild(el('h3', 'group-title', 'NMIXX 團名・粉絲名・6 位成員（點一下唸給你聽）'));
    const grid = el('div', 'grid group-grid nmixx-member-grid');
    DATA.cards.forEach(item => {
      const card = el('div', 'card group-card nmixx-card');
      const pron = applyPronLine(item.han).pron;
      card.append(
        el('div', 'name', `${item.name} · ${item.role}`),
        el('div', 'han', item.han),
        el('div', 'card-zhu', zhuWord(pron)),
        el('div', 'rom', item.rom),
        el('div', 'hint', item.tip)
      );
      makeInteractive(card, () => speak(item.han), `播放 ${item.name} ${item.han}`);
      grid.appendChild(card);
    });
    root.appendChild(grid);

    root.appendChild(el('h3', 'group-title', 'NMIXX 應援與追星常用語'));
    const grid2 = el('div', 'grid phrase-grid');
    DATA.phrases.forEach(p => {
      const card = el('div', 'card phrase-card');
      const pron = applyPronLine(p.han).pron;
      card.append(
        el('div', 'han', p.han),
        el('div', 'card-zhu', zhuWord(pron)),
        el('div', 'rom', p.rom),
        el('div', 'mean', p.mean)
      );
      makeInteractive(card, () => speak(p.han), `播放應援短句 ${p.han}`);
      grid2.appendChild(card);
    });
    root.appendChild(grid2);
  }

  /* ---------------------------------------------------------------------
     共用的歌詞句卡分析與渲染（同時服務內建 15 首與我的整首歌詞課本）
     --------------------------------------------------------------------- */
  function analyzeLine(line) {
    if (line.pron) {
      const wTok = line.han.split(' ').filter(Boolean);
      const pTok = line.pron.split(' ').filter(Boolean);
      const tokens = wTok.map((w, i) => {
        const p = pTok[i] || w;
        const m = p.match(/^([^가-힣]*)([가-힣]+)([^가-힣]*)$/);
        return { w, p, isKo: Boolean(m), koPron: m ? m[2] : p };
      });
      return { pron: line.pron, changes: line.changes || [], tokens };
    }
    return applyPronLine(line.han);
  }

  function makeLyricCard(line, opts) {
    const { practiceKey, showMean, onPracticeChange } = opts;
    const a = analyzeLine(line);
    const practiced = Boolean(practiceKey && practicedMap[practiceKey]);
    const card = el('div', 'card lyric-card' + (practiced ? ' practiced' : '') + (blindMode ? ' blind' : ''));

    // ① 歌詞原文逐字 chips（只對確實有內建或本機靜態 MP3 的單字開放點讀）
    const wordsRow = el('div', 'lyric-words');
    const chipEls = [];
    const playableTokens = [];
    a.tokens.forEach(t => {
      const chip = el('span', 'w-chip' + (t.isKo ? '' : ' w-en'), t.w);
      const tokenAudio = t.isKo ? (t.koPron || t.p) : '';
      if (t.isKo && hasAudio(tokenAudio)) {
        chip.onclick = () => speak(tokenAudio, Math.max(0.88, getCurrentRate() * 0.95));
        playableTokens.push({ text: tokenAudio, el: chip });
      } else {
        chip.classList.add('audio-disabled');
      }
      wordsRow.appendChild(chip);
      chipEls.push(chip);
    });
    card.appendChild(wordsRow);

    // 盲讀模式下把解答區收起，點「偷看答案」可單獨展開
    const answerBox = el('div', 'lyric-answer-box');

    // ② 實際唸法（嚴格使用 DOM 節點組合，禁止 innerHTML）
    if (a.pron !== line.han) {
      const pr = el('div', 'pron-row', '🗣 實際唸：');
      a.tokens.forEach((t, i) => {
        if (i) pr.appendChild(document.createTextNode(' '));
        pr.appendChild(t.p !== t.w ? el('b', null, t.p) : document.createTextNode(t.p));
      });
      answerBox.appendChild(pr);
    }

    // ③ 精準台灣注音 ＋ ④ 羅馬拼音
    const zhu = a.tokens.map(t => (t.isKo ? zhuWord(t.p) : t.w)).join('　');
    answerBox.appendChild(el('div', 'zhu-row', '🇹🇼 ' + zhu));
    const rom = a.tokens.map(t => (t.isKo ? romWord(t.p) : t.w)).join('  ');
    answerBox.appendChild(el('div', 'rom', rom));

    // ⑤ 中文意思
    if (showMean && line.mean) {
      answerBox.appendChild(el('div', 'mean', '💬 ' + line.mean));
    }
    card.appendChild(answerBox);

    // ⑥ 動作按鈕列
    const btns = el('div', 'line-btns');
    const mkBtn = (label, fn, cls) => {
      const b = el('button', 'mini-btn' + (cls ? ' ' + cls : ''), label);
      b.type = 'button';
      b.onclick = fn;
      btns.appendChild(b);
      return b;
    };

    const fullAudioKey = hasAudio(line.han) ? line.han : (hasAudio(a.pron) ? a.pron : '');
    if (fullAudioKey) {
      mkBtn('🔊 整句', () => speak(fullAudioKey));
      mkBtn('🐢 慢速', () => speak(fullAudioKey, 0.65));
    }
    const koCount = a.tokens.filter(t => t.isKo).length;
    if (koCount > 0 && playableTokens.length === koCount) {
      mkBtn('🎯 逐字跟讀', () => speakSeq(playableTokens, 0.92, 300));
    }
    if (fullAudioKey) {
      const loopBtn = mkBtn('🔁 單句循環', () => {
        toggleLoop(fullAudioKey, getCurrentRate(), loopBtn);
      }, 'loop-btn');
      loopBtn.setAttribute('aria-pressed', 'false');
    }

    let chgPanel = null;
    if (a.changes.length) {
      chgPanel = el('div', 'chg-panel');
      a.changes.forEach(c => {
        const item = el('div', 'chg-item');
        item.append(
          el('b', null, c.from),
          document.createTextNode(' → '),
          el('b', null, c.to),
          document.createTextNode('　'),
          el('span', 'chg-rule', c.rule),
          document.createElement('br'),
          el('span', 'chg-desc', c.desc)
        );
        chgPanel.appendChild(item);
      });
      chgPanel.style.display = 'none';
      const tg = mkBtn(`⚡ 為什麼變音 ×${a.changes.length}`, () => {
        const open = chgPanel.style.display === 'none';
        chgPanel.style.display = open ? '' : 'none';
        tg.classList.toggle('on', open);
      }, 'chg-btn');
    }

    if (blindMode) {
      const peekBtn = mkBtn('👁 偷看答案', () => {
        const revealed = card.classList.toggle('revealed');
        peekBtn.textContent = revealed ? '🙈 蓋回答案' : '👁 偷看答案';
      }, 'peek-btn');
    }

    if (practiceKey) {
      const doneBtn = mkBtn(practiced ? '✓ 已練完' : '○ 標記已練', () => {
        if (practicedMap[practiceKey]) delete practicedMap[practiceKey];
        else practicedMap[practiceKey] = true;
        savePracticed();
        const nowDone = Boolean(practicedMap[practiceKey]);
        card.classList.toggle('practiced', nowDone);
        doneBtn.classList.toggle('on', nowDone);
        doneBtn.textContent = nowDone ? '✓ 已練完' : '○ 標記已練';
        if (typeof onPracticeChange === 'function') onPracticeChange();
      }, 'done-btn' + (practiced ? ' on' : ''));
    }

    if (btns.children.length) card.appendChild(btns);
    if (chgPanel) card.appendChild(chgPanel);
    return card;
  }

  /* ---------------------------------------------------------------------
     Sub-tab 2：模式切換 + NMIXX 15 首歌曲教室
     --------------------------------------------------------------------- */
  function renderLyrics() {
    const root = document.getElementById('tab-lyrics');
    if (!root) return;
    root.innerHTML = '';
    stopSpeak();

    const allSongs = getAllSongs();
    const modeRow = el('div', 'mode-chips');
    [
      ['songs', `🎵 NMIXX ${allSongs.length} 首精選教室`],
      ['songbook', `📖 我的整首歌詞課本${personalBooks.length ? ` (${personalBooks.length})` : ''}`],
    ].forEach(([mode, label]) => {
      const btn = el('button', 'mode-chip' + (lyricsMode === mode ? ' active' : ''), label);
      btn.type = 'button';
      btn.onclick = () => { lyricsMode = mode; renderLyrics(); };
      modeRow.appendChild(btn);
    });
    root.appendChild(modeRow);

    if (lyricsMode === 'songs') renderSongMode(root);
    else renderSongbookMode(root);
  }

  function getFilteredSongs(allSongs) {
    const list = allSongs || getAllSongs();
    if (songFilter === 'beginner') return list.filter(s => s.difficulty === 'beginner');
    if (songFilter === 'recent') return list.filter(s => s.year >= 2025);
    if (songFilter === 'full') return list.filter(s => Boolean(s.isFullSong));
    return list;
  }

  function renderSongMode(root) {
    const allSongs = getAllSongs();
    const fullCount = allSongs.filter(s => Boolean(s.isFullSong)).length;
    if (songFilter === 'full' && fullCount === 0) songFilter = 'all';

    const intro = el('p', 'tab-intro');
    intro.textContent = `${allSongs.length} 首純 NMIXX 歌曲教室${fullCount ? `（含 ${fullCount} 首個人全曲歌詞）` : ''}：點單字聽語境化原音、🔁 單句循環練到熟，或開 🙈 盲讀挑戰測試自己看不看拼音唸不唸得出來。`;
    root.appendChild(intro);

    // 難度、年代與全曲篩選
    const filterRow = el('div', 'filter-chips nmixx-song-filters');
    const filters = [
      ['all', `全部 ${allSongs.length} 首`],
      ['beginner', '入門慢歌 ★'],
      ['recent', '2025–2026 新歌'],
    ];
    if (fullCount > 0) filters.push(['full', `全曲 (${fullCount})`]);
    filters.forEach(([fid, label]) => {
      const b = el('button', 'filter-chip' + (songFilter === fid ? ' active' : ''), label);
      b.type = 'button';
      b.onclick = () => {
        songFilter = fid;
        const list = getFilteredSongs(allSongs);
        if (!list.some(s => s.id === currentSongId) && list.length) currentSongId = list[0].id;
        renderLyrics();
      };
      filterRow.appendChild(b);
    });
    root.appendChild(filterRow);

    const visibleSongs = getFilteredSongs(allSongs);
    const song = visibleSongs.find(s => s.id === currentSongId) || visibleSongs[0] || allSongs[0];
    currentSongId = song.id;

    // 選歌橫列（箭頭＋滾輪＋滑鼠拖曳＋置中）
    const picker = el('div', 'song-picker');
    const previous = el('button', 'song-scroll-btn', '←');
    previous.type = 'button';
    previous.setAttribute('aria-label', '往左看更多歌曲');
    const chips = el('div', 'song-chips');
    chips.setAttribute('role', 'list');
    chips.setAttribute('aria-label', 'NMIXX 歌曲選擇，可左右拖曳');
    chips.tabIndex = 0;

    let activeChip = null;
    visibleSongs.forEach(s => {
      const b = el('button', 'song-chip' + (s.id === song.id ? ' active' : ''));
      b.type = 'button';
      const metaSpan = el('span', 'sc-group', `${s.year} · ${s.level}`);
      if (s.isFullSong) metaSpan.appendChild(el('span', 'full-song-badge', '全曲'));
      b.append(
        metaSpan,
        document.createTextNode(s.song)
      );
      b.onclick = () => { currentSongId = s.id; renderLyrics(); };
      chips.appendChild(b);
      if (s.id === song.id) activeChip = b;
    });

    const next = el('button', 'song-scroll-btn', '→');
    next.type = 'button';
    next.setAttribute('aria-label', '往右看更多歌曲');

    const updateScrollButtons = () => {
      const max = Math.max(0, chips.scrollWidth - chips.clientWidth);
      previous.disabled = chips.scrollLeft <= 2;
      next.disabled = chips.scrollLeft >= max - 2;
    };
    const scrollSongs = direction => {
      chips.scrollBy({ left: direction * Math.max(260, chips.clientWidth * 0.72), behavior: 'smooth' });
    };
    previous.onclick = () => scrollSongs(-1);
    next.onclick = () => scrollSongs(1);
    chips.addEventListener('scroll', updateScrollButtons, { passive: true });
    chips.addEventListener('wheel', event => {
      if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
        chips.scrollLeft += event.deltaY;
        event.preventDefault();
      }
    }, { passive: false });

    let pointerActive = false;
    let isDragging = false;
    let dragStartX = 0;
    let dragStartLeft = 0;
    let suppressClick = false;
    const finishDrag = event => {
      if (!pointerActive) return;
      pointerActive = false;
      window.removeEventListener('pointerup', finishDrag);
      window.removeEventListener('pointercancel', finishDrag);
      if (isDragging) {
        isDragging = false;
        chips.classList.remove('dragging');
        if (event && typeof event.pointerId === 'number' && chips.hasPointerCapture(event.pointerId)) {
          chips.releasePointerCapture(event.pointerId);
        }
        setTimeout(() => { suppressClick = false; }, 0);
      } else {
        suppressClick = false;
      }
    };
    chips.addEventListener('pointerdown', event => {
      if (event.pointerType !== 'mouse' || event.button !== 0) return;
      pointerActive = true;
      isDragging = false;
      dragStartX = event.clientX;
      dragStartLeft = chips.scrollLeft;
      suppressClick = false;
      // 必須等滑鼠真的拖移超過門檻才 capture；若在 pointerdown 立刻 setPointerCapture，
      // Chromium 會把 pointerup／click 改派到父層 .song-chips，導致所有 .song-chip 按鈕點不動。
      window.addEventListener('pointerup', finishDrag, { once: true });
      window.addEventListener('pointercancel', finishDrag, { once: true });
    });
    chips.addEventListener('pointermove', event => {
      if (!pointerActive) return;
      const delta = event.clientX - dragStartX;
      if (!isDragging) {
        if (Math.abs(delta) <= 5) return;
        isDragging = true;
        suppressClick = true;
        chips.classList.add('dragging');
        chips.setPointerCapture(event.pointerId);
      }
      chips.scrollLeft = dragStartLeft - delta;
    });
    chips.addEventListener('pointerup', finishDrag);
    chips.addEventListener('pointercancel', finishDrag);
    chips.addEventListener('lostpointercapture', finishDrag);
    chips.addEventListener('click', event => {
      if (!suppressClick) return;
      event.preventDefault();
      event.stopPropagation();
    }, true);

    picker.append(previous, chips, next);
    root.appendChild(picker);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (activeChip) activeChip.scrollIntoView({ block: 'nearest', inline: 'center' });
        updateScrollButtons();
      });
    });

    // 歌曲教室標頭＋進度條＋盲讀開關
    const progressEl = el('strong', 'song-progress-count');
    const updateCount = () => {
      const done = song.lines.filter((_, idx) => practicedMap[`${song.id}:${idx}`]).length;
      progressEl.textContent = `已練完 ${done} / ${song.lines.length} 句`;
    };
    updateCount();

    const banner = el('div', 'song-classroom-banner');
    const bannerTop = el('div', 'song-classroom-meta');
    const metaLeft = el('div', null, `${song.album} · ${song.year} · ${song.level}`);
    if (song.isFullSong) metaLeft.appendChild(el('span', 'full-song-badge', '全曲'));
    bannerTop.append(metaLeft, progressEl);
    const titleEl = el('h3', 'song-classroom-title', `${song.group} — ${song.song}`);
    const tagsRow = el('div', 'song-focus-tags');
    (song.focusTags || []).forEach(tag => tagsRow.appendChild(el('span', 'focus-tag', `# ${tag}`)));

    const toolbar = el('div', 'song-classroom-toolbar');
    const blindBtn = el('button', 'mini-btn blind-toggle-btn' + (blindMode ? ' on' : ''), blindMode ? '🙈 盲讀模式：開啟中' : '🙈 開啟盲讀挑戰');
    blindBtn.type = 'button';
    blindBtn.onclick = () => { blindMode = !blindMode; renderLyrics(); };
    toolbar.appendChild(blindBtn);

    banner.append(bannerTop, titleEl, tagsRow, toolbar);
    root.appendChild(banner);

    // 依段落（Verse / Pre-Chorus / Chorus / Bridge）分組呈現
    let lastSection = '';
    song.lines.forEach((ln, idx) => {
      const secName = ln.section || 'Chorus';
      if (secName !== lastSection) {
        lastSection = secName;
        root.appendChild(el('div', 'lyric-section-badge', `[ ${secName} ]`));
      }
      root.appendChild(makeLyricCard(ln, {
        practiceKey: `${song.id}:${idx}`,
        showMean: true,
        onPracticeChange: updateCount,
      }));
    });
  }

  /* ---------------------------------------------------------------------
     我的整首歌詞課本（個人 Multi-Song 筆記本，永不上公開 Git）
     --------------------------------------------------------------------- */
  function extractMetaTitle(raw) {
    const lines = String(raw || '').replace(/^\uFEFF/, '').split(/\r?\n/);
    for (const line of lines) {
      const m = line.trim().match(/^@title\s*:\s*(.+)$/i);
      if (m && m[1].trim()) return m[1].trim();
    }
    return '';
  }

  function parseSongbookRaw(raw) {
    const sections = [];
    let current = { name: '歌詞練習', lines: [] };
    String(raw || '').replace(/^\uFEFF/, '').split(/\r?\n/).forEach(rawLine => {
      const trimmed = rawLine.trim();
      if (!trimmed || META_LINE_RE.test(trimmed)) return;
      const secMatch = trimmed.match(/^\[(.+)\]$/);
      if (secMatch) {
        if (current.lines.length) sections.push(current);
        current = { name: secMatch[1].trim(), lines: [] };
        return;
      }
      const sepIdx = trimmed.indexOf('|');
      if (sepIdx >= 0) {
        const han = trimmed.slice(0, sepIdx).trim();
        const mean = trimmed.slice(sepIdx + 1).trim();
        if (han) current.lines.push({ han, mean });
      } else {
        current.lines.push({ han: trimmed, mean: '' });
      }
    });
    if (current.lines.length) sections.push(current);
    return sections;
  }

  function renderSongbookMode(root) {
    const intro = el('p', 'tab-intro');
    intro.textContent = '把任何整首 NMIXX 歌詞貼上或匯入 .txt 到自己的本機課本（支援 [Verse 1]／[Chorus] 分段、@title: 與「韓文 | 中文」格式），自動標註實際唸法、精準台灣注音與變音拆解。';
    root.appendChild(intro);

    // 課本管理列
    const topBar = el('div', 'songbook-topbar');
    const addBtn = el('button', 'big-btn', '＋ 新增整首歌');
    addBtn.type = 'button';
    addBtn.onclick = () => { editingBookId = 'new'; renderLyrics(); };

    const txtInput = el('input');
    txtInput.type = 'file';
    txtInput.accept = '.txt,text/plain';
    txtInput.hidden = true;
    txtInput.onchange = async () => {
      const file = txtInput.files && txtInput.files[0];
      if (!file) return;
      try {
        const raw = (await file.text()).replace(/^\uFEFF/, '').trim();
        txtInput.value = '';
        if (!raw) return;
        const parsedTitle = extractMetaTitle(raw) || file.name.replace(/\.txt$/i, '');
        const newBook = { id: 'book-' + Date.now(), title: parsedTitle, raw, updatedAt: Date.now() };
        personalBooks.unshift(newBook);
        currentBookId = newBook.id;
        editingBookId = null;
        savePersonalBooks();
        renderLyrics();
      } catch (_) {}
    };

    const importTxtBtn = el('button', 'mini-btn import-txt-btn', '📂 匯入 .txt 歌詞');
    importTxtBtn.type = 'button';
    importTxtBtn.onclick = () => txtInput.click();

    const exportBtn = el('button', 'mini-btn', '⬇ 匯出備份');
    exportBtn.type = 'button';
    exportBtn.disabled = personalBooks.length === 0;
    exportBtn.onclick = () => {
      const blob = new Blob([JSON.stringify(personalBooks, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'nmixx-personal-songbook.json';
      a.click();
      URL.revokeObjectURL(url);
    };

    const importInput = el('input');
    importInput.type = 'file';
    importInput.accept = 'application/json';
    importInput.hidden = true;
    importInput.onchange = async () => {
      const file = importInput.files && importInput.files[0];
      if (!file) return;
      try {
        const imported = JSON.parse(await file.text());
        if (Array.isArray(imported)) {
          const valid = imported.filter(b => b && typeof b.title === 'string' && typeof b.raw === 'string');
          if (valid.length) {
            personalBooks = valid;
            currentBookId = personalBooks[0].id;
            savePersonalBooks();
            editingBookId = null;
            renderLyrics();
          }
        }
      } catch (_) {}
    };

    const importBtn = el('button', 'mini-btn', '⬆ 匯入備份');
    importBtn.type = 'button';
    importBtn.onclick = () => importInput.click();

    const blindBtn = el('button', 'mini-btn blind-toggle-btn' + (blindMode ? ' on' : ''), blindMode ? '🙈 盲讀：開' : '🙈 盲讀挑戰');
    blindBtn.type = 'button';
    blindBtn.onclick = () => { blindMode = !blindMode; renderLyrics(); };

    topBar.append(addBtn, importTxtBtn, txtInput, exportBtn, importBtn, importInput, blindBtn);
    root.appendChild(topBar);

    // 歌本清單 chips
    if (personalBooks.length) {
      const listRow = el('div', 'filter-chips songbook-list');
      personalBooks.forEach(book => {
        const chip = el('button', 'filter-chip' + (book.id === currentBookId && editingBookId !== 'new' ? ' active' : ''), book.title);
        chip.type = 'button';
        chip.onclick = () => {
          currentBookId = book.id;
          editingBookId = null;
          renderLyrics();
        };
        listRow.appendChild(chip);
      });
      root.appendChild(listRow);
    }

    // 新增／編輯表單
    if (editingBookId !== null || !personalBooks.length) {
      const editingBook = editingBookId && editingBookId !== 'new'
        ? personalBooks.find(b => b.id === editingBookId)
        : null;
      const form = el('section', 'songbook-editor');
      form.appendChild(el('h3', null, editingBook ? `編輯：${editingBook.title}` : '新增整首歌詞到個人課本'));

      const titleInput = el('input', 'songbook-title-input');
      titleInput.type = 'text';
      titleInput.placeholder = '歌名（例：NMIXX - Papillon 完整版）';
      titleInput.value = editingBook ? editingBook.title : '';

      const area = el('textarea', 'paste-area');
      area.id = 'pasteArea';
      area.placeholder = '[Verse 1]\n깨진 손톱 위에 검은 매니큐어 칠 | 在裂開的指甲上塗著黑色指甲油\n\n[Chorus]\n수수수…\n（支援 [段落] 標題，以及「韓文 | 中文」格式；一行一句）';
      area.value = editingBook ? editingBook.raw : '';

      const actions = el('div', 'songbook-editor-actions');
      const saveBtn = el('button', 'big-btn', '✨ 儲存並轉成逐句教室');
      saveBtn.type = 'button';
      saveBtn.onclick = () => {
        const raw = area.value.trim();
        const title = titleInput.value.trim() || `未命名歌詞 ${personalBooks.length + 1}`;
        if (!raw) return;
        if (editingBook) {
          editingBook.title = title;
          editingBook.raw = raw;
          editingBook.updatedAt = Date.now();
          currentBookId = editingBook.id;
        } else {
          const newBook = { id: 'book-' + Date.now(), title, raw, updatedAt: Date.now() };
          personalBooks.unshift(newBook);
          currentBookId = newBook.id;
        }
        savePersonalBooks();
        editingBookId = null;
        renderLyrics();
      };
      actions.appendChild(saveBtn);

      if (personalBooks.length) {
        const cancelBtn = el('button', 'mini-btn', '取消');
        cancelBtn.type = 'button';
        cancelBtn.onclick = () => { editingBookId = null; renderLyrics(); };
        actions.appendChild(cancelBtn);
      }

      form.append(titleInput, area, actions);
      root.appendChild(form);
    }

    // 呈現目前選中的個人課本內容
    const activeBook = personalBooks.find(b => b.id === currentBookId) || personalBooks[0];
    if (activeBook && editingBookId === null) {
      const bookHead = el('div', 'song-classroom-banner');
      const headBtns = el('div', 'songbook-head-actions');
      const editBtn = el('button', 'mini-btn', '✏️ 編輯這首');
      editBtn.type = 'button';
      editBtn.onclick = () => { editingBookId = activeBook.id; renderLyrics(); };
      const delBtn = el('button', 'mini-btn', '🗑 刪除');
      delBtn.type = 'button';
      delBtn.onclick = () => {
        personalBooks = personalBooks.filter(b => b.id !== activeBook.id);
        currentBookId = personalBooks.length ? personalBooks[0].id : null;
        savePersonalBooks();
        renderLyrics();
      };
      headBtns.append(editBtn, delBtn);

      const sections = parseSongbookRaw(activeBook.raw);
      const totalLines = sections.reduce((sum, sec) => sum + sec.lines.length, 0);
      bookHead.append(
        el('div', 'song-classroom-meta', `個人課本 · 共 ${sections.length} 段 / ${totalLines} 句`),
        el('h3', 'song-classroom-title', activeBook.title),
        headBtns
      );
      root.appendChild(bookHead);

      // 段落快速跳轉列
      const sectionNodes = [];
      if (sections.length > 1) {
        const jumpRow = el('div', 'filter-chips songbook-jumps');
        sections.forEach((sec, sIdx) => {
          const jBtn = el('button', 'filter-chip', sec.name);
          jBtn.type = 'button';
          jBtn.onclick = () => {
            if (sectionNodes[sIdx]) sectionNodes[sIdx].scrollIntoView({ behavior: 'smooth', block: 'start' });
          };
          jumpRow.appendChild(jBtn);
        });
        root.appendChild(jumpRow);
      }

      sections.forEach((sec, sIdx) => {
        const secHead = el('div', 'lyric-section-badge', `[ ${sec.name} ]`);
        sectionNodes.push(secHead);
        root.appendChild(secHead);
        sec.lines.forEach((ln, lIdx) => {
          root.appendChild(makeLyricCard(ln, {
            practiceKey: `${activeBook.id}:${sIdx}:${lIdx}`,
            showMean: Boolean(ln.mean),
          }));
        });
      });
    }

    // 摺疊式說明：如何用本機小工具幫個人整首歌產生 Sarah/Olivia/Emily MP3
    const details = el('details', 'songbook-voice-guide');
    const summary = el('summary', null, '🎧 想讓整首個人歌詞 100% 都有 Sarah／Olivia／Emily 唸給你聽？');
    const guideBody = el('div', 'songbook-guide-body');
    const loadPackBtn = el('button', 'mini-btn', '🔌 載入本機歌詞語音包（local-songbooks）');
    loadPackBtn.type = 'button';
    loadPackBtn.onclick = async () => {
      const ok = await AUDIO.loadLocalPack();
      loadPackBtn.textContent = ok ? '✅ 已掛載本機語音包！' : '⚠️ 尚未找到 local-songbooks/manifest.js，請先執行建置腳本';
      if (ok) renderLyrics();
    };
    guideBody.append(
      el('p', null, '為了避免把整首有版權的歌詞上傳到公開 GitHub，這個課本把歌詞存於你自己的裝置；若希望新貼上的整首歌也具備三套自然女聲（逐句＋逐字），可在本機資料夾執行：'),
      el('pre', null, '1. 把歌詞存進 local-songbooks/<歌名>.txt（支援 [Chorus] 分段）\n2. 執行 python tools/build_personal_songbook.py\n3. 點下方按鈕或開 ?local=1，每句立刻解鎖 🔊 / 🐢 / 🎯 / 🔁 語音！'),
      loadPackBtn
    );
    details.append(summary, guideBody);
    root.appendChild(details);
  }

  function setupKpopTabs() {
    const tabs = document.querySelectorAll('.tab-btn');
    tabs.forEach(tab => tab.setAttribute('aria-selected', String(tab.classList.contains('active'))));
    tabs.forEach(tab => {
      tab.onclick = () => {
        tabs.forEach(t => {
          t.classList.remove('active');
          t.setAttribute('aria-selected', 'false');
        });
        tab.classList.add('active');
        tab.setAttribute('aria-selected', 'true');
        const target = tab.dataset.target;
        document.querySelectorAll('.tab-content').forEach(c => c.classList.toggle('active', c.id === target));
        if (target === 'tab-lyrics') renderLyrics();
        stopSpeak();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      };
    });
  }

  function refreshKpopLayout() {
    if (document.getElementById('tab-lyrics')?.classList.contains('active')) {
      renderLyrics();
    }
  }

  function initKpopUi() {
    AUDIO.initAudioControls();
    renderNmixxMembers();
    renderLyrics();
    setupKpopTabs();
  }

  global.refreshKpopLayout = refreshKpopLayout;
  global.initKpopUi = initKpopUi;
  document.addEventListener('DOMContentLoaded', initKpopUi);
}(typeof window !== 'undefined' ? window : globalThis));
