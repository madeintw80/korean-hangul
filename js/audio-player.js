/* =====================================================================
   한글 Studio — 內建語音播放器（Supertonic 3 靜態 MP3 專屬）
   - 固定教材全程只使用 Sarah／Olivia／Emily 三套預生成 MP3
   - 嚴格不使用 Web Speech API／裝置 TTS fallback；缺檔時清楚提示
   - 若本機存在 local-songbooks/manifest.js，可作個人整首歌詞本的靜態音檔來源
   ===================================================================== */
(function (global) {
  'use strict';

  const DEFAULT_PREVIEW_TEXT = '안녕하세요. 오늘도 같이 한국어를 천천히 연습해 볼까요?';
  const STATIC_TTS = global.HANGUL_AUDIO || null;
  let localTts = global.HANGUL_LOCAL_AUDIO || null;
  const STATIC_TTS_ENABLED = Boolean(STATIC_TTS && STATIC_TTS.texts && STATIC_TTS.voices);

  let naturalVoice = localStorage.getItem('naturalVoice') || (STATIC_TTS && STATIC_TTS.defaultVoice) || 'sarah';
  if (STATIC_TTS_ENABLED && !STATIC_TTS.voices[naturalVoice]) {
    naturalVoice = STATIC_TTS.defaultVoice;
  }

  let currentRate = 1.0;
  let seqToken = 0;       // 世代編號：新播放或停止都會 +1，讓舊隊伍與循環立即停止
  let curAudio = null;
  let seqTimer = null;
  let loopState = { text: '', btn: null };
  let voiceStatusTimer = null;

  function getVoices() {
    return STATIC_TTS_ENABLED ? STATIC_TTS.voices : {};
  }

  function getNaturalVoice() {
    return naturalVoice;
  }

  function getCurrentRate() {
    return currentRate;
  }

  function getPreviewText() {
    return (STATIC_TTS && STATIC_TTS.previewText) || DEFAULT_PREVIEW_TEXT;
  }

  // 依序查主教材 manifest 與本機個人歌本 manifest（動態讀 global 以便支援 dist/ 預注入）
  function getLocalTts() {
    if (!localTts && global.HANGUL_LOCAL_AUDIO) {
      localTts = global.HANGUL_LOCAL_AUDIO;
    }
    return localTts;
  }

  function getStaticAudioPath(text) {
    const key = String(text ?? '').trim();
    if (!key) return null;
    if (STATIC_TTS_ENABLED) {
      const entry = STATIC_TTS.texts[key];
      if (entry && entry[naturalVoice]) return entry[naturalVoice];
    }
    const local = getLocalTts();
    if (local && local.texts) {
      const localEntry = local.texts[key];
      if (localEntry && localEntry[naturalVoice]) return localEntry[naturalVoice];
    }
    return null;
  }

  function hasAudio(text) {
    return Boolean(getStaticAudioPath(text));
  }

  function clearLoopUi() {
    if (loopState.btn) {
      loopState.btn.classList.remove('looping');
      loopState.btn.setAttribute('aria-pressed', 'false');
      if (loopState.btn.dataset.idleLabel) {
        loopState.btn.textContent = loopState.btn.dataset.idleLabel;
      }
    }
    loopState = { text: '', btn: null };
  }

  // 內建音檔在點擊當下直接交給 Audio，避免 iPhone Safari 非手勢直接觸發遭封鎖
  function playStatic(text, rate, myToken) {
    return new Promise((resolve, reject) => {
      const path = getStaticAudioPath(text);
      if (!path) {
        reject(new Error('static audio unavailable'));
        return;
      }
      if (myToken !== undefined && myToken !== seqToken) {
        resolve();
        return;
      }

      const audio = new Audio(path);
      const done = () => {
        if (curAudio === audio) curAudio = null;
        resolve();
      };
      audio.preload = 'auto';
      audio.playbackRate = Math.min(1.2, Math.max(0.6, Number(rate) || 1));
      audio.preservesPitch = true;
      audio.webkitPreservesPitch = true;
      audio.onended = done;
      audio.onerror = () => {
        if (curAudio === audio) curAudio = null;
        reject(new Error('static audio failed'));
      };
      curAudio = audio;
      const started = audio.play();
      if (started && typeof started.catch === 'function') {
        started.catch(audio.onerror);
      }
    });
  }

  function stopSpeak() {
    seqToken++;
    clearTimeout(seqTimer);
    seqTimer = null;
    clearLoopUi();
    if (curAudio) {
      try {
        curAudio.pause();
        curAudio.currentTime = 0;
      } catch (_) {}
      curAudio = null;
    }
    document.querySelectorAll('.w-chip.speaking').forEach(el => el.classList.remove('speaking'));
  }

  function showStaticAudioUnavailable() {
    const el = document.getElementById('voiceStatus');
    if (!el) return;
    el.className = 'voice-status warn';
    el.textContent = '⚠️ 這段沒有內建音檔；為維持單一聲線，已停用裝置 TTS 自動代唸';
    clearTimeout(voiceStatusTimer);
    voiceStatusTimer = setTimeout(updateVoiceStatus, 3600);
  }

  function speak(text, rate) {
    stopSpeak();
    const r = rate || currentRate;
    playStatic(text, r).catch(showStaticAudioUnavailable);
  }

  function speakSeq(items, rate, gapMs) {
    stopSpeak();
    const myToken = ++seqToken;
    let i = 0;
    const next = () => {
      if (myToken !== seqToken || i >= items.length) {
        document.querySelectorAll('.w-chip.speaking').forEach(el => el.classList.remove('speaking'));
        return;
      }
      const it = items[i++];
      document.querySelectorAll('.w-chip.speaking').forEach(el => el.classList.remove('speaking'));
      if (it.el) it.el.classList.add('speaking');
      const advance = () => {
        if (myToken === seqToken) seqTimer = setTimeout(next, gapMs);
      };
      playStatic(it.text, rate, myToken).then(advance).catch(() => {
        showStaticAudioUnavailable();
        advance();
      });
    };
    next();
  }

  // 單句循環跟讀：再按一次、播別句或切頁即停止
  function toggleLoop(text, rate, buttonEl) {
    const wasSame = loopState.text === text && loopState.btn === buttonEl;
    stopSpeak();
    if (wasSame) return false;

    if (!hasAudio(text)) {
      showStaticAudioUnavailable();
      return false;
    }

    const myToken = ++seqToken;
    if (buttonEl) {
      if (!buttonEl.dataset.idleLabel) buttonEl.dataset.idleLabel = buttonEl.textContent;
      buttonEl.classList.add('looping');
      buttonEl.setAttribute('aria-pressed', 'true');
      buttonEl.textContent = '⏹ 停止循環';
    }
    loopState = { text, btn: buttonEl || null };

    const step = () => {
      if (myToken !== seqToken) return;
      playStatic(text, rate || currentRate, myToken).then(() => {
        if (myToken === seqToken) seqTimer = setTimeout(step, 550);
      }).catch(() => {
        if (myToken === seqToken) stopSpeak();
      });
    };
    step();
    return true;
  }

  function populateNaturalVoiceSelect() {
    const sel = document.getElementById('naturalVoiceSelect');
    if (!sel || !STATIC_TTS_ENABLED) return;
    sel.innerHTML = '';
    Object.entries(STATIC_TTS.voices).forEach(([id, voice]) => {
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = `${voice.label} · ${voice.tone}`;
      opt.selected = id === naturalVoice;
      sel.appendChild(opt);
    });
  }

  function updateVoiceStatus() {
    const el = document.getElementById('voiceStatus');
    const preview = document.getElementById('voicePreview');
    if (!el) return;
    if (STATIC_TTS_ENABLED) {
      const voice = STATIC_TTS.voices[naturalVoice];
      const hasLocalAudio = Boolean(getLocalTts());
      const hasLocalSongs = Array.isArray(global.HANGUL_LOCAL_SONGS) && global.HANGUL_LOCAL_SONGS.length > 0;
      const localNote = hasLocalAudio ? '＋本機歌詞包' : (hasLocalSongs ? '＋個人全曲包' : '');
      el.className = 'voice-status ok';
      el.textContent = `🎙️ ${voice.label} 內建女聲${localNote}｜全程離線自然發音`;
      if (preview) preview.disabled = false;
      return;
    }
    el.className = 'voice-status warn';
    el.textContent = '⚠️ 內建女聲資源尚未載入，請重新整理 App';
    if (preview) preview.disabled = true;
  }

  function loadScriptOnce(src) {
    return new Promise(resolve => {
      const script = document.createElement('script');
      script.src = src + '?t=' + Date.now();
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.head.appendChild(script);
    });
  }

  // 只有網址帶 ?local=1 或使用者手動點擊時才載入本機語音包與全曲包，正常造訪零 404
  function loadLocalPack() {
    const hasAudioPack = Boolean(getLocalTts());
    const hasSongsPack = Array.isArray(global.HANGUL_LOCAL_SONGS) && global.HANGUL_LOCAL_SONGS.length > 0;
    if (hasAudioPack && hasSongsPack) return Promise.resolve(true);

    const tasks = [];
    if (!hasAudioPack) tasks.push(loadScriptOnce('local-songbooks/manifest.js'));
    if (!hasSongsPack) tasks.push(loadScriptOnce('local-songbooks/songs-pack.js'));
    return Promise.all(tasks).then(() => {
      localTts = global.HANGUL_LOCAL_AUDIO || null;
      updateVoiceStatus();
      const loadedSongs = Array.isArray(global.HANGUL_LOCAL_SONGS) && global.HANGUL_LOCAL_SONGS.length > 0;
      return Boolean(localTts || loadedSongs);
    });
  }

  function initAudioControls() {
    if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('local') === '1') {
      loadLocalPack().then(ok => {
        if (ok && typeof global.refreshKpopLayout === 'function') global.refreshKpopLayout();
      });
    }
    populateNaturalVoiceSelect();
    updateVoiceStatus();

    const naturalVoiceSel = document.getElementById('naturalVoiceSelect');
    if (naturalVoiceSel) {
      naturalVoiceSel.value = naturalVoice;
      naturalVoiceSel.onchange = () => {
        naturalVoice = naturalVoiceSel.value;
        localStorage.setItem('naturalVoice', naturalVoice);
        updateVoiceStatus();
        stopSpeak();
        playStatic(getPreviewText(), 1.0).catch(showStaticAudioUnavailable);
      };
    }

    const voicePreview = document.getElementById('voicePreview');
    if (voicePreview) {
      voicePreview.onclick = () => speak(getPreviewText(), 1.0);
    }

    const rate = document.getElementById('rate');
    const rateVal = document.getElementById('rateVal');
    if (rate && rateVal) {
      rate.oninput = () => {
        currentRate = parseFloat(rate.value);
        rateVal.textContent = currentRate.toFixed(2) + 'x' + (currentRate >= 0.95 && currentRate <= 1.05 ? '（自然）' : '');
      };
    }
  }

  const api = {
    getVoices,
    getNaturalVoice,
    getCurrentRate,
    getPreviewText,
    getStaticAudioPath,
    hasAudio,
    playStatic,
    speak,
    speakSeq,
    stopSpeak,
    toggleLoop,
    showStaticAudioUnavailable,
    updateVoiceStatus,
    loadLocalPack,
    initAudioControls,
  };

  global.HangulAudio = api;
  global.playStatic = playStatic;
  global.speak = speak;
  global.speakSeq = speakSeq;
  global.stopSpeak = stopSpeak;
  global.toggleLoop = toggleLoop;
  global.showStaticAudioUnavailable = showStaticAudioUnavailable;
}(typeof window !== 'undefined' ? window : globalThis));
