/* =====================================================================
   한글 Studio v4.0.0 — 課程、組合表、收尾音、兩層音變與六模式測驗 UI
   - 支援「精準台灣注音」即時切換與統一圖例列
   - 測驗新增「三音辨別（鬆／緊／送）」與「弱點複習（答對兩次自動清除）」
   ===================================================================== */
(function (global) {
  'use strict';

  const COURSE = global.HANGUL_COURSE_DATA;
  const ENGINE = global.HangulEngine;
  if (!COURSE || !ENGINE) return;

  const { composeHangul, romWord, zhuWord, ZHUYIN_LEGEND } = ENGINE;
  const STORAGE_KEY = 'hangulCourseV4';
  const LEGACY_STORAGE_KEY = 'hangulCourseV3';
  const DEFAULT_STATE = {
    completed: [],
    currentLesson: 'blocks',
    matrixGroup: 'basic',
    soundChangeTier: 'core',
    soundChangeRule: 'liaison',
    mistakes: {},
    showZhuyin: true,
    showRoman: true,
  };

  let state = loadState();
  let currentQuizMode = 'split';
  let courseQuiz = { answer: '', key: '', correct: 0, total: 0, locked: false, audio: '', explanation: '' };

  function loadState() {
    try {
      let raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        // 舊版 v3.3 使用者升上 v4.0 時，無痛繼承已完成的關卡與弱點紀錄
        const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
        if (legacy) raw = legacy;
      }
      const parsed = JSON.parse(raw || '{}');
      return {
        ...DEFAULT_STATE,
        ...parsed,
        completed: Array.isArray(parsed.completed) ? parsed.completed : [],
        mistakes: parsed.mistakes && typeof parsed.mistakes === 'object' ? parsed.mistakes : {},
        showZhuyin: parsed.showZhuyin !== false,
        showRoman: parsed.showRoman !== false,
      };
    } catch (_) {
      return { ...DEFAULT_STATE };
    }
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  // 共用精準注音圖例條（課程、組合表、NMIXX 歌詞皆可複用）
  function renderZhuyinLegend(container) {
    if (!container) return;
    container.innerHTML = '';
    const bar = document.createElement('div');
    bar.className = 'zhuyin-legend';
    const title = document.createElement('strong');
    title.className = 'zhuyin-legend-title';
    title.textContent = '台灣注音標記說明';
    bar.appendChild(title);

    const list = document.createElement('div');
    list.className = 'zhuyin-legend-items';
    ZHUYIN_LEGEND.forEach(item => {
      const chip = document.createElement('span');
      chip.className = 'zhuyin-legend-chip';
      const mark = document.createElement('b');
      mark.textContent = item.mark;
      chip.appendChild(mark);
      chip.appendChild(document.createTextNode(' ' + item.label));
      list.appendChild(chip);
    });
    bar.appendChild(list);
    container.appendChild(bar);
  }

  global.renderZhuyinLegend = renderZhuyinLegend;

  function safeZhuPron(text) {
    // 含斜線或長音記號 ː 的規範教學詞，分段轉注音避免雜訊
    return String(text)
      .split('／')
      .map(part => zhuWord(part.replace(/ː/g, '').trim()))
      .join('／');
  }

  function pick(list) {
    return list[Math.floor(Math.random() * list.length)];
  }

  function mixed(list) {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function uniqueOptions(answer, candidates, count = 4) {
    const values = [...new Set([answer, ...mixed(candidates).filter(v => v !== answer)])].slice(0, count);
    return mixed(values);
  }

  function switchView(viewId) {
    document.querySelectorAll('.primary-tab').forEach(button => {
      const on = button.dataset.view === viewId;
      button.classList.toggle('active', on);
      button.setAttribute('aria-selected', String(on));
    });
    document.querySelectorAll('.view-panel').forEach(panel => {
      panel.classList.toggle('active', panel.id === viewId);
    });
    if (typeof stopSpeak === 'function') stopSpeak();
    if (viewId === 'toolbox-view' && typeof global.refreshKpopLayout === 'function') {
      global.refreshKpopLayout();
    }
    if (viewId === 'course-quiz-view' && !courseQuiz.answer && currentQuizMode !== 'mistakes') {
      newCourseQuestion();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  global.switchView = switchView;

  function setupPrimaryTabs() {
    document.querySelectorAll('.primary-tab').forEach(button => {
      button.onclick = () => switchView(button.dataset.view);
    });
    document.addEventListener('click', event => {
      const opener = event.target.closest('[data-open-view]');
      if (opener) switchView(opener.dataset.openView);
    });
  }

  function updateCourseProgress() {
    const done = COURSE.lessons.filter(lesson => state.completed.includes(lesson.id)).length;
    const percent = Math.round(done / COURSE.lessons.length * 100);
    document.getElementById('courseProgressText').textContent = `${done} / ${COURSE.lessons.length} 關`;
    document.getElementById('coursePercent').textContent = `${percent}%`;
    document.getElementById('courseProgressBar').style.width = `${percent}%`;
    const start = document.getElementById('courseStart');
    start.textContent = done === 0 ? '開始第一關' : done === COURSE.lessons.length ? '重新看課程' : '繼續上次進度';
  }

  function renderLessonMap() {
    const root = document.getElementById('lessonList');
    root.innerHTML = '';
    COURSE.lessons.forEach(lesson => {
      const completed = state.completed.includes(lesson.id);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `lesson-ticket${completed ? ' completed' : ''}${state.currentLesson === lesson.id ? ' current' : ''}`;
      button.innerHTML = `<span class="lesson-no">${completed ? '✓' : lesson.number}</span>
        <span class="lesson-copy"><small>${lesson.minutes} MIN · ${lesson.kicker}</small><strong>${lesson.title}</strong></span>
        <span class="lesson-arrow" aria-hidden="true">→</span>`;
      button.setAttribute('aria-label', `${completed ? '已完成，' : ''}第 ${lesson.number} 關 ${lesson.title}`);
      button.onclick = () => openLesson(lesson.id);
      root.appendChild(button);
    });
  }

  function makeSoundButton(sound) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'course-sound-card';
    const zhuLine = state.showZhuyin ? `<em class="card-zhu">${zhuWord(sound.sample)}</em>` : '';
    const mnemonicLine = sound.mnemonic ? `<span class="card-mnemonic">${sound.mnemonic}</span>` : '';
    button.innerHTML = `<strong>${sound.letter}</strong>
      ${zhuLine}
      <span>${sound.roman}</span>
      <small>${sound.hint}</small>
      ${mnemonicLine}`;
    button.setAttribute('aria-label', `播放 ${sound.sample}`);
    button.onclick = () => speak(sound.sample);
    return button;
  }

  function makeComparisonRow(values) {
    const row = document.createElement('div');
    row.className = 'compare-row';
    const playAll = document.createElement('button');
    playAll.type = 'button';
    playAll.className = 'compare-play';
    playAll.textContent = '▶ 比較';
    playAll.onclick = () => speakSeq(values.map(text => ({ text })), 0.85, 320);
    row.appendChild(playAll);
    values.forEach(value => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'compare-item-btn';
      button.innerHTML = state.showZhuyin
        ? `<span>${value}</span><small>${zhuWord(value)}</small>`
        : `<span>${value}</span>`;
      button.onclick = () => speak(value);
      row.appendChild(button);
    });
    return row;
  }

  function openLesson(lessonId, shouldScroll = true) {
    const lesson = COURSE.lessons.find(item => item.id === lessonId) || COURSE.lessons[0];
    state.currentLesson = lesson.id;
    saveState();
    renderLessonMap();

    const root = document.getElementById('lessonStage');
    const tieInHtml = lesson.nmixxTieIn
      ? `<section class="lesson-tiein">
          <div class="lesson-tiein-copy">
            <p class="eyebrow">NMIXX REAL PRACTICE</p>
            <h3>這關直接派上用場：${lesson.nmixxTieIn.word}（${lesson.nmixxTieIn.meaning}）</h3>
            <p>${lesson.nmixxTieIn.note}${state.showZhuyin ? `｜注音：<b>${zhuWord(lesson.nmixxTieIn.word)}</b>` : ''}</p>
          </div>
          <button type="button" class="big-btn" id="lessonTieInPlay">🔊 唸 ${lesson.nmixxTieIn.word}</button>
        </section>`
      : '';

    root.innerHTML = `<header class="lesson-stage-head">
        <div><p class="eyebrow">LESSON ${lesson.number} / ${lesson.minutes} MIN</p><h2>${lesson.title}</h2><p>${lesson.goal}</p></div>
        <div class="lesson-stamp">${lesson.number}</div>
      </header>
      ${lesson.tipBadge ? `<div class="lesson-tip-badge">${lesson.tipBadge}</div>` : ''}
      <div class="lesson-note"><strong>先抓這個：</strong>${lesson.note}</div>
      <div class="lesson-toolbar">
        <label><input id="courseZhuyinToggle" type="checkbox" ${state.showZhuyin ? 'checked' : ''}> 顯示精準台灣注音</label>
      </div>
      <section><h3>點一下，把聲音與聯想對起來</h3><div class="course-sound-grid" id="lessonSounds"></div></section>
      <section><h3>放在一起比較</h3><div class="comparison-list" id="lessonComparisons"></div></section>
      ${tieInHtml}
      <footer class="lesson-actions">
        <button class="mini-btn" type="button" data-open-view="course-quiz-view">去做測驗</button>
        <button id="completeLesson" class="big-btn" type="button">${state.completed.includes(lesson.id) ? '已完成・再往下一關' : '完成這一關'}</button>
      </footer>`;

    const soundRoot = root.querySelector('#lessonSounds');
    lesson.sounds.forEach(sound => soundRoot.appendChild(makeSoundButton(sound)));
    const comparisonRoot = root.querySelector('#lessonComparisons');
    lesson.compare.forEach(values => comparisonRoot.appendChild(makeComparisonRow(values)));

    const zhuyinToggle = root.querySelector('#courseZhuyinToggle');
    if (zhuyinToggle) {
      zhuyinToggle.onchange = () => {
        state.showZhuyin = zhuyinToggle.checked;
        saveState();
        syncZhuyinToggles();
        openLesson(lesson.id, false);
        renderMatrix();
        renderBatchimCourse();
        renderSoundChangeCourse();
      };
    }

    const tieBtn = root.querySelector('#lessonTieInPlay');
    if (tieBtn && lesson.nmixxTieIn) {
      tieBtn.onclick = () => speak(lesson.nmixxTieIn.word);
    }

    root.querySelector('#completeLesson').onclick = () => completeLesson(lesson.id);
    if (shouldScroll) root.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function syncZhuyinToggles() {
    const mZ = document.getElementById('matrixZhuyin');
    if (mZ) mZ.checked = state.showZhuyin;
    const cZ = document.getElementById('courseZhuyinToggle');
    if (cZ) cZ.checked = state.showZhuyin;
  }

  function completeLesson(lessonId) {
    if (!state.completed.includes(lessonId)) state.completed.push(lessonId);
    const index = COURSE.lessons.findIndex(lesson => lesson.id === lessonId);
    const next = COURSE.lessons[index + 1];
    state.currentLesson = next ? next.id : lessonId;
    saveState();
    updateCourseProgress();
    renderLessonMap();
    if (next) openLesson(next.id, true);
    else {
      const button = document.getElementById('completeLesson');
      if (button) button.textContent = '九關完成！去挑戰總測驗';
      switchView('course-quiz-view');
    }
  }

  function setupCourse() {
    renderZhuyinLegend(document.getElementById('zhuyinLegendCourse'));
    updateCourseProgress();
    renderLessonMap();
    document.getElementById('courseStart').onclick = () => {
      const next = COURSE.lessons.find(lesson => !state.completed.includes(lesson.id));
      openLesson((next || COURSE.lessons[0]).id, true);
    };
  }

  function setupMatrix() {
    renderZhuyinLegend(document.getElementById('zhuyinLegendMatrix'));
    const filters = document.getElementById('matrixFilters');
    COURSE.matrixGroups.forEach(group => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `filter-chip${group.id === state.matrixGroup ? ' active' : ''}`;
      button.textContent = group.label;
      button.dataset.group = group.id;
      button.onclick = () => {
        state.matrixGroup = group.id;
        saveState();
        filters.querySelectorAll('.filter-chip').forEach(item => item.classList.toggle('active', item === button));
        renderMatrix();
      };
      filters.appendChild(button);
    });

    const mZhuyin = document.getElementById('matrixZhuyin');
    const mRoman = document.getElementById('matrixRoman');
    if (mZhuyin) {
      mZhuyin.checked = state.showZhuyin;
      mZhuyin.onchange = () => {
        state.showZhuyin = mZhuyin.checked;
        saveState();
        syncZhuyinToggles();
        renderMatrix();
      };
    }
    if (mRoman) {
      mRoman.checked = state.showRoman;
      mRoman.onchange = () => {
        state.showRoman = mRoman.checked;
        saveState();
        renderMatrix();
      };
    }
    renderMatrix();
  }

  function renderMatrix() {
    const group = COURSE.matrixGroups.find(item => item.id === state.matrixGroup) || COURSE.matrixGroups[0];
    const showZhuyin = state.showZhuyin;
    const showRoman = state.showRoman;
    const wrap = document.getElementById('syllableMatrix');
    const table = document.createElement('table');
    table.className = 'syllable-table';

    const thead = document.createElement('thead');
    const header = document.createElement('tr');
    header.innerHTML = '<th scope="col" class="matrix-corner">子 ＋ 母</th>';
    group.vowels.forEach(vowel => {
      const th = document.createElement('th');
      th.scope = 'col';
      th.innerHTML = `<strong>${vowel}</strong>`;
      header.appendChild(th);
    });
    thead.appendChild(header);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');
    group.consonants.forEach(consonant => {
      const row = document.createElement('tr');
      const th = document.createElement('th');
      th.scope = 'row';
      const rowButton = document.createElement('button');
      rowButton.type = 'button';
      rowButton.className = 'matrix-row-play';
      rowButton.innerHTML = `<strong>${consonant}</strong><small>▶ 整列</small>`;
      rowButton.onclick = () => {
        const syllables = group.vowels.map(vowel => composeHangul(consonant, vowel, ''));
        speakSeq(syllables.map(text => ({ text })), 0.85, 240);
      };
      th.appendChild(rowButton);
      row.appendChild(th);

      group.vowels.forEach(vowel => {
        const syllable = composeHangul(consonant, vowel, '');
        const zhu = zhuWord(syllable);
        const rom = romWord(syllable);
        const td = document.createElement('td');
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'matrix-cell';
        button.innerHTML = `<strong>${syllable}</strong>`
          + (showZhuyin ? `<small class="cell-zhu">${zhu}</small>` : '')
          + (showRoman ? `<small class="cell-rom">${rom}</small>` : '');
        button.setAttribute('aria-label', `播放 ${syllable}，${consonant} 加 ${vowel}，注音 ${zhu}`);
        button.onclick = () => {
          speak(syllable);
          document.getElementById('matrixNow').textContent = `${consonant} ＋ ${vowel} ＝ ${syllable} · ${zhu} · ${rom}`;
        };
        td.appendChild(button);
        row.appendChild(td);
      });
      tbody.appendChild(row);
    });
    table.appendChild(tbody);
    wrap.innerHTML = '';
    wrap.appendChild(table);
  }

  function renderBatchimCourse() {
    const root = document.getElementById('batchimCourse');
    root.innerHTML = '';

    const topHead = document.createElement('div');
    topHead.className = 'batchim-section-head';
    topHead.innerHTML = `<div><p class="eyebrow">STEP 1 · SEVEN SOUNDS IN 2 GROUPS</p>
      <h3 class="content-title">單收音 7 音分兩組：能拉長 vs 要憋氣</h3>
      <p class="section-lead">先按粉紅色的「單獨音」，用耳朵分清「鼻音／流音能拉長」和「ㄱㄷㅂ 卡住絕不爆破」。</p></div>
      <div class="batchim-head-btns">
        <button class="mini-btn batchim-brothers" type="button">▶ 鼻音三兄弟 앙·안·암</button>
        <button class="mini-btn batchim-play-all" type="button">▶ 連續聽七音</button>
      </div>`;
    topHead.querySelector('.batchim-brothers').onclick = () => speakSeq(['앙', '안', '암'].map(text => ({ text })), 0.88, 380);
    topHead.querySelector('.batchim-play-all').onclick = () => speakSeq(COURSE.singleBatchim.map(item => ({ text: item.standalone })), 0.85, 380);
    root.appendChild(topHead);

    COURSE.singleBatchimGroups.forEach(group => {
      const sec = document.createElement('section');
      sec.className = `single-batchim-section batchim-group-${group.id}`;
      sec.innerHTML = `<div class="batchim-group-banner"><h4>${group.title}</h4><p>${group.subtitle}</p></div>`;
      const grid = document.createElement('div');
      grid.className = 'single-batchim-grid';
      group.items.forEach(item => {
        const card = document.createElement('article');
        card.className = 'single-batchim-card';
        const standaloneZhu = state.showZhuyin ? ` <em>${zhuWord(item.standalone)}</em>` : '';
        const exampleZhu = state.showZhuyin ? ` (${zhuWord(item.example.word)})` : '';
        card.innerHTML = `<div class="single-batchim-title"><strong>${item.sound}</strong><span>${item.roman}</span></div>
          <p>${item.cue}</p>
          <div class="spelling-label">這些寫法都收成 ${item.sound}</div>
          <div class="spelling-strip">${item.spellings.map(letter => `<b>${letter}</b>`).join('')}</div>
          <div class="single-batchim-actions">
            <button class="standalone-play" type="button"><small>先聽單獨音</small><strong>🔊 ${item.standalone}${standaloneZhu}</strong></button>
            <button class="example-play" type="button"><small>再聽例字</small><strong>${item.example.word}</strong><span>${item.example.mean}${exampleZhu}</span></button>
          </div>`;
        card.querySelector('.standalone-play').onclick = () => speak(item.standalone);
        card.querySelector('.example-play').onclick = () => speak(item.example.word);
        grid.appendChild(card);
      });
      sec.appendChild(grid);
      root.appendChild(sec);
    });

    const doubleBlock = document.createElement('section');
    doubleBlock.className = 'double-batchim-section';
    doubleBlock.innerHTML = `<header class="double-batchim-intro">
      <div><p class="eyebrow">STEP 2 · DOUBLE BATCHIM</p><h3>雙收音：先背口訣，再看後面接什麼</h3>
      <p>一個音節底下寫兩個子音時，字尾或接子音時只唸其中一個音；後面接母音 ㅇ 時才會把第二個音搬到下一格。</p></div>
      <div class="double-rule-key"><b>字尾／子音前</b><span>口訣秒選左或右</span><i>→</i><b>母音前</b><span>一留、一搬</span></div>
    </header>
    <div class="double-mnemonic-banner">
      <strong>${COURSE.doubleBatchimMeta.mnemonicRule}</strong>
      <p>${COURSE.doubleBatchimMeta.mnemonicNote}</p>
    </div>
    <section class="double-rule-block">
      <div class="double-rule-heading"><div><p class="eyebrow">RULE 01</p><h4>字尾或子音前：歸成五種代表音</h4></div><p>方括號內是實際讀音，點例字直接聽。</p></div>
      <div class="double-group-grid"></div>
    </section>
    <section class="double-rule-block liaison-block">
      <div class="double-rule-heading"><div><p class="eyebrow">RULE 02</p><h4>後面接母音：前音留下，後音搬家</h4></div><p>ㄶ／ㅀ 例外：ㅎ 消失，再由 ㄴ／ㄹ 接到下一格。</p></div>
      <div class="double-liaison-grid"></div>
    </section>
    <section class="double-exception-block">
      <div><p class="eyebrow">REMEMBER THESE</p><h4>兩個「叛徒」例外另外記</h4></div>
      <div class="double-exception-list"></div>
    </section>`;

    const groupGrid = doubleBlock.querySelector('.double-group-grid');
    COURSE.doubleBatchimGroups.forEach(group => {
      const card = document.createElement('article');
      card.className = 'double-group-card';
      card.innerHTML = `<header><strong>${group.sound}</strong><span>${group.label}</span></header><div class="double-example-list"></div>`;
      const list = card.querySelector('.double-example-list');
      group.items.forEach(item => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'double-example';
        button.innerHTML = `<b>${item.letters}</b><span>${item.word}</span><i>→</i><strong>[${item.pronounced}]</strong><small>${item.mean}${state.showZhuyin ? ` · ${zhuWord(item.pronounced)}` : ''}</small>`;
        button.onclick = () => speak(item.word);
        list.appendChild(button);
      });
      groupGrid.appendChild(card);
    });

    const liaisonGrid = doubleBlock.querySelector('.double-liaison-grid');
    COURSE.doubleBatchimLiaison.forEach(item => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'double-liaison-card';
      button.innerHTML = `<b>${item.letters}</b><span>${item.word}</span><i>→</i><strong>[${item.pronounced}]</strong><small>${item.note}${state.showZhuyin ? ` · ${zhuWord(item.pronounced)}` : ''}</small>`;
      button.onclick = () => speak(item.word);
      liaisonGrid.appendChild(button);
    });

    const exceptionList = doubleBlock.querySelector('.double-exception-list');
    COURSE.doubleBatchimExceptions.forEach(item => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'double-exception-card';
      button.innerHTML = `<span><b>${item.title}</b><small>${item.note}</small></span><strong>🔊 ${item.word} <i>[${item.pronounced}]</i></strong>`;
      button.onclick = () => speak(item.word);
      exceptionList.appendChild(button);
    });
    root.appendChild(doubleBlock);

    const action = document.createElement('div');
    action.className = 'view-action';
    action.innerHTML = '<button class="mini-btn" type="button" data-open-view="course-quiz-view">挑戰收尾音測驗</button><button class="big-btn" type="button" data-open-view="sound-change-view">下一步：連音與音變</button>';
    root.appendChild(action);
  }

  function setupSoundChangeCourse() {
    const tierBar = document.getElementById('soundChangeTiers');
    const tiers = [
      { id: 'core', label: '🔥 新手必學 Top 6' },
      { id: 'advanced', label: '📚 進階補充 6 類' },
      { id: 'all', label: '全部 12 類' },
    ];
    if (tierBar) {
      tierBar.innerHTML = '';
      tiers.forEach(tier => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `filter-chip${tier.id === state.soundChangeTier ? ' active' : ''}`;
        btn.textContent = tier.label;
        btn.dataset.tier = tier.id;
        btn.onclick = () => {
          state.soundChangeTier = tier.id;
          const visible = getVisibleSoundChangeRules();
          if (!visible.some(r => r.id === state.soundChangeRule) && visible.length) {
            state.soundChangeRule = visible[0].id;
          }
          saveState();
          tierBar.querySelectorAll('.filter-chip').forEach(b => b.classList.toggle('active', b === btn));
          renderSoundChangeFilterChips();
          renderSoundChangeCourse();
        };
        tierBar.appendChild(btn);
      });
    }
    renderSoundChangeFilterChips();
    renderSoundChangeCourse();
  }

  function getVisibleSoundChangeRules() {
    if (state.soundChangeTier === 'all') return COURSE.soundChanges;
    return COURSE.soundChanges.filter(rule => rule.tier === state.soundChangeTier);
  }

  function renderSoundChangeFilterChips() {
    const filters = document.getElementById('soundChangeFilters');
    if (!filters) return;
    filters.innerHTML = '';
    const visible = getVisibleSoundChangeRules();
    visible.forEach(rule => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `filter-chip${rule.id === state.soundChangeRule ? ' active' : ''}`;
      button.textContent = rule.label;
      button.dataset.rule = rule.id;
      button.onclick = () => {
        state.soundChangeRule = rule.id;
        saveState();
        filters.querySelectorAll('.filter-chip').forEach(item => item.classList.toggle('active', item === button));
        renderSoundChangeCourse();
      };
      filters.appendChild(button);
    });
  }

  function renderSoundChangeCourse() {
    const visible = getVisibleSoundChangeRules();
    const rule = visible.find(item => item.id === state.soundChangeRule) || visible[0] || COURSE.soundChanges[0];
    const root = document.getElementById('soundChangeCourse');
    root.innerHTML = `<header class="sound-change-head"><div><p class="eyebrow">${rule.badge}</p><h3>${rule.title}</h3><p>${rule.summary}</p></div><div class="sound-change-rule">${rule.article}</div></header>
      <div class="sound-change-cue"><strong>耳朵提示：</strong>${rule.cue}</div>
      <div class="sound-change-examples" id="soundChangeExamples"></div>
      <div class="sound-change-now" id="soundChangeNow" aria-live="polite">點「標準發音」先聽整個單字，再用慢速確認實際念法。</div>
      <footer class="sound-change-actions"><button class="mini-btn" id="soundChangePlayAll" type="button">▶ 連續聽這一組</button><button class="big-btn" id="soundChangeQuizStart" type="button">挑戰音變測驗</button></footer>`;

    const examples = root.querySelector('#soundChangeExamples');
    rule.examples.forEach(example => {
      const card = document.createElement('article');
      card.className = 'sound-change-card';
      const zhuHtml = state.showZhuyin
        ? `<div class="sound-change-zhu"><span>${safeZhuPron(example.written)}</span><i aria-hidden="true">→</i><strong>${safeZhuPron(example.pronounced)}</strong></div>`
        : '';
      card.innerHTML = `<div class="sound-change-pair"><span>${example.written}</span><i aria-hidden="true">→</i><strong>${example.pronounced}</strong></div>
        ${zhuHtml}
        <p>${example.note}</p>
        <div class="sound-change-card-actions"><button class="mini-btn standard" type="button">🔊 標準發音</button><button class="mini-btn slow" type="button">🐢 拆慢聽</button></div>`;
      card.querySelector('.standard').onclick = () => {
        speak(example.written);
        root.querySelector('#soundChangeNow').textContent = `${example.written} 實際聽起來像 ${example.pronounced}（${safeZhuPron(example.pronounced)}）｜${example.note}`;
      };
      card.querySelector('.slow').onclick = () => speak(example.written, 0.72);
      examples.appendChild(card);
    });
    root.querySelector('#soundChangePlayAll').onclick = () => speakSeq(rule.examples.map(example => ({ text: example.written })), 0.85, 420);
    root.querySelector('#soundChangeQuizStart').onclick = () => {
      switchView('course-quiz-view');
      setCourseQuizMode('sound');
    };
  }

  /* ---------------------------------------------------------------------
     六種全朗讀測驗：拆字、聽音、三音辨別、收尾、音變、弱點複習
     --------------------------------------------------------------------- */
  const QUIZ_MODES = [
    { id: 'split', label: '拆字', kicker: '聽音節，再把它拆開' },
    { id: 'hear', label: '聽音', kicker: '只聽聲音，選出正確字' },
    { id: 'triad', label: '三音辨別', kicker: '聽清 鬆音／緊音／送氣音 的氣流差別' },
    { id: 'final', label: '收尾', kicker: '聽單字，判斷代表收尾音' },
    { id: 'sound', label: '音變', kicker: '聽單字，選出實際念法' },
    { id: 'mistakes', label: '弱點複習', kicker: '專攻錯題，連對兩次自動清除' },
  ];
  const QUIZ_CONSONANTS = ['ㄱ','ㄴ','ㄷ','ㄹ','ㅁ','ㅂ','ㅅ','ㅇ','ㅈ','ㅎ','ㄲ','ㅋ','ㅆ','ㅊ'];
  const QUIZ_VOWELS = ['ㅏ','ㅓ','ㅗ','ㅜ','ㅡ','ㅣ','ㅑ','ㅕ','ㅛ','ㅠ','ㅐ','ㅔ'];
  const TRIAD_FAMILIES = [
    ['ㄱ', 'ㄲ', 'ㅋ'],
    ['ㄷ', 'ㄸ', 'ㅌ'],
    ['ㅂ', 'ㅃ', 'ㅍ'],
    ['ㅅ', 'ㅆ', 'ㅊ'],
    ['ㅈ', 'ㅉ', 'ㅊ'],
  ];
  const TRIAD_VOWELS = ['ㅏ', 'ㅓ', 'ㅗ', 'ㅜ', 'ㅣ'];
  const ALL_TRIAD_CONSONANTS = ['ㄱ','ㄲ','ㅋ','ㄷ','ㄸ','ㅌ','ㅂ','ㅃ','ㅍ','ㅅ','ㅆ','ㅈ','ㅉ','ㅊ'];
  const FINAL_WORDS = [
    { word: '밖', answer: 'ㄱ' }, { word: '부엌', answer: 'ㄱ' }, { word: '옷', answer: 'ㄷ' }, { word: '낮', answer: 'ㄷ' },
    { word: '꽃', answer: 'ㄷ' }, { word: '밥', answer: 'ㅂ' }, { word: '앞', answer: 'ㅂ' }, { word: '손', answer: 'ㄴ' },
    { word: '밤', answer: 'ㅁ' }, { word: '공', answer: 'ㅇ' }, { word: '말', answer: 'ㄹ' },
  ];
  const SOUND_CHANGE_WORDS = COURSE.soundChanges.flatMap(rule => rule.examples
    .filter(example => example.quiz !== false)
    .map(example => ({
      ...example,
      ruleId: rule.id,
      ruleLabel: rule.label,
    })));

  function updateMistakeTabLabel() {
    const count = Object.keys(state.mistakes).length;
    const btn = document.querySelector('#courseQuizModes .filter-chip[data-mode="mistakes"]');
    if (btn) btn.textContent = count > 0 ? `弱點複習 (${count})` : '弱點複習';
    const clearBtn = document.getElementById('courseQuizClearMistakes');
    if (clearBtn) clearBtn.hidden = count === 0;
  }

  function setCourseQuizMode(modeId) {
    if (!QUIZ_MODES.some(mode => mode.id === modeId)) return;
    currentQuizMode = modeId;
    document.querySelectorAll('#courseQuizModes .filter-chip').forEach(button => {
      button.classList.toggle('active', button.dataset.mode === modeId);
    });
    newCourseQuestion();
  }

  function setupCourseQuiz() {
    const modes = document.getElementById('courseQuizModes');
    QUIZ_MODES.forEach(mode => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `filter-chip${mode.id === currentQuizMode ? ' active' : ''}`;
      button.textContent = mode.label;
      button.dataset.mode = mode.id;
      button.onclick = () => setCourseQuizMode(mode.id);
      modes.appendChild(button);
    });
    updateMistakeTabLabel();

    document.getElementById('courseQuizNext').onclick = newCourseQuestion;
    document.getElementById('courseQuizReplay').onclick = () => {
      if (courseQuiz.audio) speak(courseQuiz.audio);
    };
    const clearBtn = document.getElementById('courseQuizClearMistakes');
    if (clearBtn) {
      clearBtn.onclick = () => {
        state.mistakes = {};
        saveState();
        updateMistakeTabLabel();
        if (currentQuizMode === 'mistakes') newCourseQuestion();
        else document.getElementById('courseQuizScore').textContent = `答對 ${courseQuiz.correct} ／ 共 ${courseQuiz.total} 題 · 已記錄 0 個弱點`;
      };
    }
  }

  function buildSyllableOptions(cho, jung, answer) {
    const candidates = [];
    QUIZ_CONSONANTS.forEach(c => candidates.push(composeHangul(c, jung, '')));
    QUIZ_VOWELS.forEach(v => candidates.push(composeHangul(cho, v, '')));
    return uniqueOptions(answer, candidates);
  }

  function buildTriadOptions(cho, jung) {
    const family = TRIAD_FAMILIES.find(set => set.includes(cho)) || TRIAD_FAMILIES[0];
    const extras = mixed(ALL_TRIAD_CONSONANTS.filter(c => !family.includes(c)));
    const pool = [...family, extras[0]].map(c => composeHangul(c, jung, ''));
    return mixed([...new Set(pool)]).slice(0, 4);
  }

  function buildQuestionFromKey(targetMode, keyOverride) {
    if (targetMode === 'sound') {
      const item = keyOverride
        ? (SOUND_CHANGE_WORDS.find(w => w.written === keyOverride) || pick(SOUND_CHANGE_WORDS))
        : pick(SOUND_CHANGE_WORDS);
      return {
        prompt: `<span class="quiz-word">${item.written}</span><small>先聽標準發音，再選實際聽到的念法</small>`,
        answer: item.pronounced,
        options: uniqueOptions(item.pronounced, SOUND_CHANGE_WORDS.map(c => c.pronounced)),
        key: `sound:${item.written}`,
        audio: item.written,
        explanation: `${item.ruleLabel}：${item.note}`,
      };
    }
    if (targetMode === 'final') {
      const item = keyOverride
        ? (FINAL_WORDS.find(w => w.word === keyOverride) || pick(FINAL_WORDS))
        : pick(FINAL_WORDS);
      return {
        prompt: `<span class="quiz-word">${item.word}</span><small>先聽單字，最後歸到哪個代表收尾音？</small>`,
        answer: item.answer,
        options: uniqueOptions(item.answer, ['ㄱ','ㄴ','ㄷ','ㄹ','ㅁ','ㅂ','ㅇ']),
        key: `final:${item.word}`,
        audio: item.word,
        explanation: `代表音 ${item.answer}（${zhuWord(item.word)}）`,
      };
    }
    if (targetMode === 'triad') {
      let cho, jung;
      if (keyOverride && keyOverride.includes(':')) {
        [cho, jung] = keyOverride.split(':');
      } else {
        const fam = pick(TRIAD_FAMILIES);
        cho = pick(fam);
        jung = pick(TRIAD_VOWELS);
      }
      const syllable = composeHangul(cho, jung, '');
      return {
        prompt: '<span class="quiz-listen">♪</span><small>仔細聽氣流與喉嚨鬆緊，選出聽到的那個音節</small>',
        answer: syllable,
        options: buildTriadOptions(cho, jung),
        key: `triad:${cho}:${jung}`,
        audio: syllable,
        explanation: `${syllable}（${zhuWord(syllable)}）`,
      };
    }
    let cho, jung;
    if (keyOverride && keyOverride.includes(':')) {
      [cho, jung] = keyOverride.split(':');
    } else {
      cho = pick(QUIZ_CONSONANTS);
      jung = pick(QUIZ_VOWELS);
    }
    const syllable = composeHangul(cho, jung, '');
    if (targetMode === 'split') {
      const answer = `${cho} ＋ ${jung}`;
      const candidates = [];
      QUIZ_CONSONANTS.forEach(c => candidates.push(`${c} ＋ ${jung}`));
      QUIZ_VOWELS.forEach(v => candidates.push(`${cho} ＋ ${v}`));
      return {
        prompt: `<span class="quiz-word">${syllable}</span><small>先聽音節，再拆回初聲與母音</small>`,
        answer,
        options: uniqueOptions(answer, candidates),
        key: `split:${cho}:${jung}`,
        audio: syllable,
        explanation: `${syllable} ＝ ${cho} ＋ ${jung}（${zhuWord(syllable)}）`,
      };
    }
    return {
      prompt: '<span class="quiz-listen">♪</span><small>先聽，再選出正確音節</small>',
      answer: syllable,
      options: buildSyllableOptions(cho, jung, syllable),
      key: `hear:${cho}:${jung}`,
      audio: syllable,
      explanation: `${syllable}（${zhuWord(syllable)}）`,
    };
  }

  function newCourseQuestion() {
    courseQuiz.locked = false;
    courseQuiz.audio = '';
    courseQuiz.explanation = '';
    const mode = QUIZ_MODES.find(item => item.id === currentQuizMode) || QUIZ_MODES[0];
    document.getElementById('courseQuizKicker').textContent = mode.kicker;
    const root = document.getElementById('courseQuizOptions');
    root.innerHTML = '';
    document.getElementById('courseQuizFeedback').textContent = '';
    document.getElementById('courseQuizNext').hidden = true;

    let built = null;
    if (currentQuizMode === 'mistakes') {
      const keys = Object.keys(state.mistakes);
      if (!keys.length) {
        courseQuiz.answer = '';
        courseQuiz.key = '';
        document.getElementById('courseQuizReplay').hidden = true;
        document.getElementById('courseQuizPrompt').innerHTML = '<div class="quiz-empty"><strong>目前沒有待複習的弱點！</strong><small>先到「三音辨別」或「音變」挑戰，答錯的題目會自動收到這裡；在弱點複習連對兩次就卒業。</small></div>';
        return;
      }
      const chosenKey = pick(keys);
      const colonIdx = chosenKey.indexOf(':');
      const subMode = chosenKey.slice(0, colonIdx);
      const subRest = chosenKey.slice(colonIdx + 1);
      built = buildQuestionFromKey(subMode, subRest);
      built.key = chosenKey;
    } else {
      built = buildQuestionFromKey(currentQuizMode, null);
    }

    courseQuiz.answer = built.answer;
    courseQuiz.key = built.key;
    courseQuiz.audio = built.audio;
    courseQuiz.explanation = built.explanation;
    document.getElementById('courseQuizPrompt').innerHTML = built.prompt;
    document.getElementById('courseQuizReplay').hidden = !courseQuiz.audio;

    built.options.forEach(option => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'course-quiz-option';
      button.textContent = option;
      button.onclick = () => answerCourseQuestion(option, button);
      root.appendChild(button);
    });
    if (courseQuiz.audio) speak(courseQuiz.audio);
  }

  function answerCourseQuestion(choice, button) {
    if (courseQuiz.locked) return;
    courseQuiz.locked = true;
    courseQuiz.total++;
    const correct = choice === courseQuiz.answer;
    let mistakeNote = '';

    if (correct) {
      courseQuiz.correct++;
      if (state.mistakes[courseQuiz.key]) {
        const remaining = Number(state.mistakes[courseQuiz.key]) - 1;
        if (remaining <= 0) {
          delete state.mistakes[courseQuiz.key];
          mistakeNote = ' · ✨ 這個弱點已清空！';
        } else {
          state.mistakes[courseQuiz.key] = remaining;
          mistakeNote = ` · 再答對 ${remaining} 次就能清空這個弱點`;
        }
      }
    } else {
      // 記錄為需連續答對兩次才能清除
      state.mistakes[courseQuiz.key] = Math.max(2, Number(state.mistakes[courseQuiz.key] || 0));
      mistakeNote = ' · 已收進弱點複習（連對 2 次清空）';
    }
    saveState();
    updateMistakeTabLabel();

    document.querySelectorAll('.course-quiz-option').forEach(option => {
      option.disabled = true;
      if (option.textContent === courseQuiz.answer) option.classList.add('correct');
    });
    if (!correct) button.classList.add('wrong');

    const feedback = document.getElementById('courseQuizFeedback');
    feedback.className = `course-quiz-feedback ${correct ? 'good' : 'bad'}`;
    const explanation = courseQuiz.explanation ? `｜${courseQuiz.explanation}` : '';
    feedback.textContent = (correct ? `答對！${courseQuiz.answer}` : `這題要回到：${courseQuiz.answer}`) + explanation + mistakeNote;
    document.getElementById('courseQuizScore').textContent = `答對 ${courseQuiz.correct} ／ 共 ${courseQuiz.total} 題 · 已記錄 ${Object.keys(state.mistakes).length} 個弱點`;
    document.getElementById('courseQuizNext').hidden = false;
  }

  function initCourseV4() {
    setupPrimaryTabs();
    setupCourse();
    setupMatrix();
    renderBatchimCourse();
    setupSoundChangeCourse();
    setupCourseQuiz();
    renderZhuyinLegend(document.getElementById('zhuyinLegendNmixx'));
  }

  global.initCourseV4 = initCourseV4;
  document.addEventListener('DOMContentLoaded', initCourseV4);
}(typeof window !== 'undefined' ? window : globalThis));
