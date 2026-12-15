/* =====================================================================
   한글 Studio — 韓文組字、標準發音變化、羅馬拼音與精準台灣注音引擎
   - 依韓國國立國語院《標準發音法》將書寫字轉為實際讀音
   - v4.0.0 重構注音引擎：
     1. 區分 ㅓ(ㄜ) 與 ㅡ(~ㄜ)、공(ㄍ˚ㄛㄥ) 與 궁(ㄍ˚ㄨㄥ)
     2. 區分 ㅈ/ㅉ/ㅊ 在 ㅣ系母音前(ㄐ/ㄑ) 與 非ㅣ母音前(ㄗ/ㄘ)
     3. 標註詞首鬆音 ㄱ/ㄷ/ㅂ/ㅈ 的微氣流(˚)，與詞中濁化、緊音(•)、強送氣分流
     4. 收尾阻塞音 (ㄍ)/(ㄉ)/(ㄅ) 與持續響音 -ㄌ/-ㄇ/ㄣ/ㄥ 分明
   ===================================================================== */
(function (global) {
  'use strict';

  // 韓文組字用的三組字母（標準 Unicode 順序）
  const CHO  = ['ㄱ','ㄲ','ㄴ','ㄷ','ㄸ','ㄹ','ㅁ','ㅂ','ㅃ','ㅅ','ㅆ','ㅇ','ㅈ','ㅉ','ㅊ','ㅋ','ㅌ','ㅍ','ㅎ']; // 初聲 19
  const JUNG = ['ㅏ','ㅐ','ㅑ','ㅒ','ㅓ','ㅔ','ㅕ','ㅖ','ㅗ','ㅘ','ㅙ','ㅚ','ㅛ','ㅜ','ㅝ','ㅞ','ㅟ','ㅠ','ㅡ','ㅢ','ㅣ']; // 中聲 21
  const JONG = ['','ㄱ','ㄲ','ㄳ','ㄴ','ㄵ','ㄶ','ㄷ','ㄹ','ㄺ','ㄻ','ㄼ','ㄽ','ㄾ','ㄿ','ㅀ','ㅁ','ㅂ','ㅄ','ㅅ','ㅆ','ㅇ','ㅈ','ㅊ','ㅋ','ㅌ','ㅍ','ㅎ']; // 終聲 28（含「無」）

  /* 韓文組字公式：把 初聲+中聲+終聲 合成一個方塊字
     code = 0xAC00 + (初聲序 × 21 + 中聲序) × 28 + 終聲序 */
  function composeHangul(choChar, jungChar, jongChar) {
    const ci = CHO.indexOf(choChar);
    const ji = JUNG.indexOf(jungChar);
    const ki = JONG.indexOf(jongChar || '');
    if (ci < 0 || ji < 0 || ki < 0) return '';
    return String.fromCharCode(0xAC00 + (ci * 21 + ji) * 28 + ki);
  }

  // 反向：把一個完成型韓文字拆回 初聲/中聲/終聲
  function decompose(ch) {
    if (!ch) return null;
    const code = ch.charCodeAt(0) - 0xAC00;
    if (code < 0 || code > 11171) return null;
    return {
      cho:  CHO[Math.floor(code / 588)],
      jung: JUNG[Math.floor(code / 28) % 21],
      jong: JONG[code % 28],
    };
  }

  // 받침中和表：每個 받침 在音節尾只發 7 個代表音之一
  const JONG_NEUTRAL = {
    'ㄱ':'ㄱ','ㄲ':'ㄱ','ㅋ':'ㄱ','ㄳ':'ㄱ','ㄺ':'ㄱ',
    'ㄴ':'ㄴ','ㄵ':'ㄴ','ㄶ':'ㄴ',
    'ㄷ':'ㄷ','ㅅ':'ㄷ','ㅆ':'ㄷ','ㅈ':'ㄷ','ㅊ':'ㄷ','ㅌ':'ㄷ','ㅎ':'ㄷ',
    'ㄹ':'ㄹ','ㄼ':'ㄹ','ㄽ':'ㄹ','ㄾ':'ㄹ','ㅀ':'ㄹ',
    'ㅁ':'ㅁ','ㄻ':'ㅁ',
    'ㅂ':'ㅂ','ㅍ':'ㅂ','ㄿ':'ㅂ','ㅄ':'ㅂ',
    'ㅇ':'ㅇ', '':'',
  };

  // 雙받침遇母音的拆法：[留在原字的, 滑過去的]
  const JONG_SPLIT = {
    'ㄳ':['ㄱ','ㅆ'], 'ㄵ':['ㄴ','ㅈ'], 'ㄺ':['ㄹ','ㄱ'], 'ㄻ':['ㄹ','ㅁ'],
    'ㄼ':['ㄹ','ㅂ'], 'ㄽ':['ㄹ','ㅆ'], 'ㄾ':['ㄹ','ㅌ'], 'ㄿ':['ㄹ','ㅍ'], 'ㅄ':['ㅂ','ㅆ'],
  };

  const ASPIRATE = { 'ㄱ':'ㅋ', 'ㄷ':'ㅌ', 'ㅈ':'ㅊ', 'ㅅ':'ㅆ' }; // ㅎ받침＋這些 → 送氣/緊音
  const ASP_BY_JONG = { 'ㄱ':'ㅋ', 'ㄷ':'ㅌ', 'ㅂ':'ㅍ', 'ㅈ':'ㅊ' }; // 單받침＋ㅎ → 送氣
  const ASP_SPLIT_H = { 'ㄺ':['ㄹ','ㅋ'], 'ㄵ':['ㄴ','ㅊ'], 'ㄼ':['ㄹ','ㅍ'] }; // 겹받침＋ㅎ
  const TENSE = { 'ㄱ':'ㄲ', 'ㄷ':'ㄸ', 'ㅂ':'ㅃ', 'ㅅ':'ㅆ', 'ㅈ':'ㅉ' }; // 緊音化
  const NASAL = { 'ㄱ':'ㅇ', 'ㄷ':'ㄴ', 'ㅂ':'ㅁ' }; // 鼻音化

  /* 표준 발음법 제11항 但書：用言（動詞/形容詞）語幹末尾的 ㄺ 遇 ㄱ 語尾時唸 [ㄹ]＋緊音 ㄲ */
  const LG_VERB_STEMS = new Set([
    '읽', '맑', '밝', '붉', '늙', '굵', '묽', '얽', '긁', '갉', '낡',
  ]);

  /* 無法單靠純字形判斷詞性／詞源／複合詞邊界的標準發音詞典 */
  const STANDARD_PRON_OVERRIDES = new Map([
    ['앉다', ['안따', '用言緊音化', 'ㄵ 用言語幹後的 ㄷ 念成 ㄸ']],
    ['넓다', ['널따', '겹받침緊音化', 'ㄼ 用言語幹後的 ㄷ 念成 ㄸ']],
    ['넓죽하다', ['넙쭈카다', '겹받침例外', '넓죽- 的 ㄼ 念 ㅂ，後面的 ㅈ 緊音化']],
    ['맛없다', ['마덥따', '代表音後移', '實詞 없다 前先把 ㅅ 變代表音 ㄷ 再後移']],
    ['겉옷', ['거돋', '代表音後移', '實詞 옷 前先把 ㅌ 變代表音 ㄷ 再後移']],
    ['값어치', ['가버치', '代表音後移', '雙收尾只把 ㅂ 移到下一個實詞前']],
    ['디귿이', ['디그시', '字母名稱連音', '字母名稱 디귿 接 이 時特別念 디그시']],
    ['지읒이', ['지으시', '字母名稱連音', '字母名稱 지읒 接 이 時特別念 지으시']],
    ['치읓이', ['치으시', '字母名稱連音', '字母名稱 치읓 接 이 時特別念 치으시']],
    ['키읔이', ['키으기', '字母名稱連音', '字母名稱 키읔 接 이 時念 키으기']],
    ['티읕이', ['티으시', '字母名稱連音', '字母名稱 티읕 接 이 時特別念 티으시']],
    ['피읖이', ['피으비', '字母名稱連音', '字母名稱 피읖 接 이 時念 피으비']],
    ['히읗이', ['히으시', '字母名稱連音', '字母名稱 히읗 接 이 時特別念 히으시']],
    ['의견란', ['의견난', '流音化例外', '這類漢字詞讓 ㄹ 反向變成 ㄴ']],
    ['임진란', ['임진난', '流音化例外', '這類漢字詞讓 ㄹ 反向變成 ㄴ']],
    ['생산량', ['생산냥', '流音化例外', '생산량 的 ㄹ 反向變成 ㄴ']],
    ['결단력', ['결딴녁', '流音化例外', '先緊音化，再把 ㄹ 反向變成 ㄴ']],
    ['공권력', ['공꿘녁', '流音化例外', '先緊音化，再把 ㄹ 反向變成 ㄴ']],
    ['동원령', ['동원녕', '流音化例外', '這類漢字詞讓 ㄹ 反向變成 ㄴ']],
    ['상견례', ['상견녜', '流音化例外', '這類漢字詞讓 ㄹ 反向變成 ㄴ']],
    ['횡단로', ['횡단노', '流音化例外', '這類漢字詞讓 ㄹ 反向變成 ㄴ']],
    ['이원론', ['이원논', '流音化例外', '這類漢字詞讓 ㄹ 反向變成 ㄴ']],
    ['입원료', ['이붠뇨', '流音化例外', '先連音，再把 ㄹ 反向變成 ㄴ']],
    ['구근류', ['구근뉴', '流音化例外', '這類漢字詞讓 ㄹ 反向變成 ㄴ']],
    ['앉고', ['안꼬', '用言緊音化', 'ㄵ 用言語幹後的 ㄱ 念成 ㄲ']],
    ['닮고', ['담꼬', '用言緊音化', 'ㄻ 用言語幹後的 ㄱ 念成 ㄲ']],
    ['넓게', ['널께', '겹받침緊音化', 'ㄼ 用言語幹後的 ㄱ 念成 ㄲ']],
    ['핥다', ['할따', '겹받침緊音化', 'ㄾ 用言語幹後的 ㄷ 念成 ㄸ']],
    ['갈등', ['갈뜽', '漢字語緊音化', '漢字詞 ㄹ 收尾後的 ㄷ 念成 ㄸ']],
    ['발전', ['발쩐', '漢字語緊音化', '漢字詞 ㄹ 收尾後的 ㅈ 念成 ㅉ']],
    ['할걸', ['할껄', '冠形詞尾緊音化', '-(으)ㄹ 開頭語尾中的 ㄱ 念成 ㄲ']],
    ['할수록', ['할쑤록', '冠形詞尾緊音化', '-(으)ㄹ 開頭語尾中的 ㅅ 念成 ㅆ']],
    ['문고리', ['문꼬리', '複合名詞緊音化', '複合名詞後半的 ㄱ 念成 ㄲ']],
    ['맘속', ['맘쏙', '複合名詞緊音化', '複合名詞後半的 ㅅ 念成 ㅆ']],
    ['꿈속', ['꿈쏙', '複合名詞緊音化', '複合名詞「꿈＋속」後半的 ㅅ 變成緊音 ㅆ']],
    ['불꽃', ['불꼳', '複合名詞緊音化', '複合名詞「불＋꽃」後半緊音化，末尾 ㅊ 收成代表音 ㄷ']],
    ['빌게', ['빌께', '語尾緊音化', '動詞詞尾 -(으)ㄹ게 後的 ㄱ 一律緊音化成 ㄲ']],
    ['할게', ['할께', '語尾緊音化', '動詞詞尾 -(으)ㄹ게 後的 ㄱ 一律緊音化成 ㄲ']],
    ['촛불에', ['촏뿌레', '사이시옷＋連音', '사이시옷 ㅅ 讓 ㅂ 變緊音 ㅃ，ㄹ 再連音到 에']],
    ['꽃잎', ['꼰닙', 'ㄴ添加音', '잎 前加 ㄴ，再發生鼻音化']],
    ['담요', ['담뇨', 'ㄴ添加音', '요 前加入 ㄴ']],
    ['물약', ['물략', 'ㄴ添加音', '약 前加 ㄴ，再受 ㄹ 收尾同化']],
    ['냇가', ['내까', '사이시옷', '後半 ㄱ 念成緊音 ㄲ；낻까 也可']],
    ['깻잎', ['깬닙', '사이시옷', '이 音前形成 ㄴㄴ']],
  ]);

  // 把一個純韓文單字轉成實際唸法，回傳 { pron, changes:[{from,to,rule,desc}] }
  function applyPronWord(word) {
    const override = STANDARD_PRON_OVERRIDES.get(word);
    if (override) {
      const [pron, rule, desc] = override;
      return { pron, changes: [{ from: word, to: pron, rule, desc }] };
    }
    const syl = [...word].map(decompose);
    if (syl.some(s => !s)) return { pron: word, changes: [] };
    const changes = [];
    const sylStr = s => composeHangul(s.cho, s.jung, s.jong);
    const record = (idxs, before, rule, desc) => {
      const after = idxs.map(i => sylStr(syl[i])).join('');
      if (before !== after) changes.push({ from: before, to: after, rule, desc });
    };

    /* === Pass 0：母音本身的強制讀法 === */
    for (let i = 0; i < syl.length; i++) {
      if ((syl[i].cho === 'ㅈ' || syl[i].cho === 'ㅉ' || syl[i].cho === 'ㅊ') && syl[i].jung === 'ㅕ') {
        const before = sylStr(syl[i]);
        syl[i].jung = 'ㅓ';
        record([i], before, '母音標準讀法', '活用形 져／쪄／쳐 必須念 저／쩌／처');
      }
      if (syl[i].jung !== 'ㅢ' || syl[i].cho === 'ㅇ') continue;
      const before = sylStr(syl[i]);
      syl[i].jung = 'ㅣ';
      record([i], before, 'ㅢ簡化', '子音初聲後的 ㅢ 必須唸 ㅣ');
    }

    /* === Pass A：要用「原始받침」判斷的規則（由左到右）=== */
    for (let i = 0; i < syl.length - 1; i++) {
      const a = syl[i], b = syl[i + 1];
      const before = sylStr(a) + sylStr(b);

      // ① 口蓋音化：받침 ㄷ/ㅌ ＋ 이/여 → 지/치（굳이→구지、같이→가치）
      if ((a.jong === 'ㄷ' || a.jong === 'ㅌ') && b.cho === 'ㅇ' && (b.jung === 'ㅣ' || b.jung === 'ㅕ')) {
        b.cho = (a.jong === 'ㄷ') ? 'ㅈ' : 'ㅊ';
        a.jong = '';
        record([i, i + 1], before, '口蓋音化', '받침 ㄷ/ㅌ 遇「이」變 지/치');
        continue;
      }
      // ①-2 ㄷ/ㅌ ＋ 히/혀 → 치/쳐（닫힌→다친、굳히다→구치다；標準發音法第 17 條附則）
      if ((a.jong === 'ㄷ' || a.jong === 'ㅌ') && b.cho === 'ㅎ' && (b.jung === 'ㅣ' || b.jung === 'ㅕ')) {
        b.cho = 'ㅊ';
        a.jong = '';
        record([i, i + 1], before, '激音＋口蓋音化', '받침 ㄷ 遇 히 先合成 ㅌ 再口蓋音化成 ㅊ');
        continue;
      }
      // ② ㅎ받침 遇母音 → ㅎ 脫落（좋아→조아；않아→아나）
      if ((a.jong === 'ㅎ' || a.jong === 'ㄶ' || a.jong === 'ㅀ') && b.cho === 'ㅇ') {
        if (a.jong === 'ㅎ') { a.jong = ''; }
        else { b.cho = (a.jong === 'ㄶ') ? 'ㄴ' : 'ㄹ'; a.jong = ''; }
        record([i, i + 1], before, 'ㅎ脫落', '받침 ㅎ 遇母音不發音');
        continue;
      }
      // ② ㅎ받침 ＋ ㄱ/ㄷ/ㅈ/ㅅ → 送氣/緊音（놓지→노치、않다→안타）
      if ((a.jong === 'ㅎ' || a.jong === 'ㄶ' || a.jong === 'ㅀ') && ASPIRATE[b.cho]) {
        b.cho = ASPIRATE[b.cho];
        a.jong = (a.jong === 'ㅎ') ? '' : (a.jong === 'ㄶ' ? 'ㄴ' : 'ㄹ');
        record([i, i + 1], before, '激音化', 'ㅎ 跟下一個子音合體變送氣音');
        continue;
      }
      // ② 겹받침 ㄺ/ㄵ/ㄼ ＋ ㅎ → 送氣（밝히다→발키다）
      if (b.cho === 'ㅎ' && ASP_SPLIT_H[a.jong]) {
        const [stay, merged] = ASP_SPLIT_H[a.jong];
        a.jong = stay;
        b.cho = merged;
        record([i, i + 1], before, '激音化', '겹받침的後子音跟 ㅎ 合體變送氣音、前子音留在받침');
        continue;
      }
      // ② 單받침 ＋ ㅎ → 送氣（완벽하니까→완벼카니까、꽂히다→꼬치다）
      if (b.cho === 'ㅎ' && !JONG_SPLIT[a.jong] && (ASP_BY_JONG[a.jong] || ASP_BY_JONG[JONG_NEUTRAL[a.jong]])) {
        b.cho = ASP_BY_JONG[a.jong] || ASP_BY_JONG[JONG_NEUTRAL[a.jong]];
        a.jong = '';
        record([i, i + 1], before, '激音化', '받침 跟 ㅎ 合體變送氣音');
        continue;
      }
      // ⑧ 用言 ㄺ 但書（붉게→불께；名詞 닭과→닥꽈）
      if (a.jong === 'ㄺ' && b.cho === 'ㄱ' && LG_VERB_STEMS.has(sylStr(a))) {
        a.jong = 'ㄹ';
        b.cho = 'ㄲ';
        record([i, i + 1], before, '겹받침發音＋緊音化', '用言語幹的 ㄺ 遇 ㄱ 開頭語尾時，ㄺ 唸 [ㄹ]、後面的 ㄱ 繃成緊音 ㄲ');
        continue;
      }
      // ③ 連音：받침 滑到下一個字當開頭（걸어→거러；없어→업써）
      if (b.cho === 'ㅇ' && a.jong && a.jong !== 'ㅇ') {
        if (JONG_SPLIT[a.jong]) {
          b.cho = JONG_SPLIT[a.jong][1];
          a.jong = JONG_SPLIT[a.jong][0];
        } else {
          b.cho = a.jong;
          a.jong = '';
        }
        record([i, i + 1], before, '連音', '받침 滑到下一個字當開頭（遇母音）');
      }
    }

    // 連音後才新出現的「子音初聲＋ㅢ」也必須念 ㅣ（안의→아니）
    for (let i = 0; i < syl.length; i++) {
      if (syl[i].jung !== 'ㅢ' || syl[i].cho === 'ㅇ') continue;
      const before = sylStr(syl[i]);
      syl[i].jung = 'ㅣ';
      record([i], before, 'ㅢ簡化', '連音後成為子音初聲的 ㅢ 必須念 ㅣ');
    }

    /* === Pass B：받침中和（剩下的받침一律變 7 個代表音）=== */
    for (let i = 0; i < syl.length; i++) {
      const s = syl[i];
      if (!s.jong) continue;
      const before = sylStr(s);
      const neutral = (sylStr(s) === '밟') ? 'ㅂ' : JONG_NEUTRAL[s.jong];
      if (neutral !== s.jong) {
        s.jong = neutral;
        record([i], before, '받침代表音', '받침實際只發 7 個代表音');
      }
    }

    /* === Pass C：用「代表音받침」判斷的規則（由左到右）=== */
    for (let i = 0; i < syl.length - 1; i++) {
      const a = syl[i], b = syl[i + 1];
      const before = sylStr(a) + sylStr(b);

      // ⑤ 流音化
      if (a.jong === 'ㄴ' && b.cho === 'ㄹ') {
        a.jong = 'ㄹ';
        record([i, i + 1], before, '流音化', 'ㄴ 遇 ㄹ 被同化成 ㄹ');
        continue;
      }
      if (a.jong === 'ㄹ' && b.cho === 'ㄴ') {
        b.cho = 'ㄹ';
        record([i, i + 1], before, '流音化', 'ㄹ 後面的 ㄴ 被同化成 ㄹ');
        continue;
      }
      // ⑥ 鼻音化
      if ((b.cho === 'ㄴ' || b.cho === 'ㅁ') && NASAL[a.jong]) {
        a.jong = NASAL[a.jong];
        record([i, i + 1], before, '鼻音化', '받침 ㄱ/ㄷ/ㅂ 遇 ㄴ/ㅁ 變鼻音');
        continue;
      }
      if (b.cho === 'ㄹ' && NASAL[a.jong]) {
        a.jong = NASAL[a.jong];
        b.cho = 'ㄴ';
        record([i, i + 1], before, '鼻音化', '받침＋ㄹ → 兩邊都變鼻音');
        continue;
      }
      if (b.cho === 'ㄹ' && (a.jong === 'ㅁ' || a.jong === 'ㅇ')) {
        b.cho = 'ㄴ';
        record([i, i + 1], before, '鼻音化', 'ㅁ/ㅇ받침 後面的 ㄹ 唸 ㄴ');
        continue;
      }
      // ⑦ 緊音化
      if ((a.jong === 'ㄱ' || a.jong === 'ㄷ' || a.jong === 'ㅂ') && TENSE[b.cho]) {
        b.cho = TENSE[b.cho];
        record([i, i + 1], before, '緊音化', '받침 ㄱ/ㄷ/ㅂ 後面的子音要用力唸（變緊音）');
      }
    }

    return { pron: syl.map(sylStr).join(''), changes };
  }

  // 整句處理：按空白切成單字，韓文字處理、英文/標點原樣保留
  function applyPronLine(text) {
    const changes = [];
    const tokens = String(text || '').split(' ').filter(t => t.length).map(tok => {
      const m = tok.match(/^([^가-힣]*)([가-힣]+)([^가-힣]*)$/);
      if (!m) return { w: tok, p: tok, isKo: false };
      const r = applyPronWord(m[2]);
      changes.push(...r.changes);
      return { w: tok, p: m[1] + r.pron + m[3], ko: m[2], koPron: r.pron, isKo: true };
    });
    return { pron: tokens.map(t => t.p).join(' '), changes, tokens };
  }

  /* ---------------------------------------------------------------------
     羅馬拼音 + 精準台灣注音引擎（都吃「實際唸法」的字）
     --------------------------------------------------------------------- */
  const ROM_CHO  = ['g','kk','n','d','tt','r','m','b','pp','s','ss','','j','jj','ch','k','t','p','h'];
  const ROM_JUNG = ['a','ae','ya','yae','eo','e','yeo','ye','o','wa','wae','oe','yo','u','wo','we','wi','yu','eu','ui','i'];
  const ROM_JONG = { '':'', 'ㄱ':'k','ㄴ':'n','ㄷ':'t','ㄹ':'l','ㅁ':'m','ㅂ':'p','ㅇ':'ng' };

  function romWord(word) {
    let out = '';
    let prevKo = false;
    for (const ch of word) {
      const d = decompose(ch);
      if (!d) {
        out += ch;
        prevKo = false;
      } else {
        if (prevKo) out += '-';
        out += ROM_CHO[CHO.indexOf(d.cho)] + ROM_JUNG[JUNG.indexOf(d.jung)] + (ROM_JONG[d.jong] ?? '');
        prevKo = true;
      }
    }
    return out;
  }

  // 注音基本表：非 ㅣ 系母音前的 ㅈ/ㅉ/ㅊ 維持 ㄗ/ㄗ/ㄘ，避免台灣讀者誤多出一個「ㄧ」
  const ZHU_CHO_PLAIN = {
    'ㄱ':'ㄍ','ㄲ':'ㄍ','ㄴ':'ㄋ','ㄷ':'ㄉ','ㄸ':'ㄉ','ㄹ':'ㄌ','ㅁ':'ㄇ',
    'ㅂ':'ㄅ','ㅃ':'ㄅ','ㅅ':'ㄙ','ㅆ':'ㄙ','ㅇ':'','ㅈ':'ㄗ','ㅉ':'ㄗ',
    'ㅊ':'ㄘ','ㅋ':'ㄎ','ㅌ':'ㄊ','ㅍ':'ㄆ','ㅎ':'ㄏ',
  };
  const ZHU_JUNG = {
    'ㅏ':'ㄚ','ㅐ':'ㄝ','ㅑ':'ㄧㄚ','ㅒ':'ㄧㄝ','ㅓ':'ㄜ','ㅔ':'ㄝ',
    'ㅕ':'ㄧㄜ','ㅖ':'ㄧㄝ','ㅗ':'ㄛ','ㅘ':'ㄨㄚ','ㅙ':'ㄨㄝ','ㅚ':'ㄨㄝ',
    'ㅛ':'ㄧㄛ','ㅜ':'ㄨ','ㅝ':'ㄨㄛ','ㅞ':'ㄨㄝ','ㅟ':'ㄨㄧ','ㅠ':'ㄧㄨ',
    'ㅡ':'~ㄜ','ㅢ':'~ㄜㄧ','ㅣ':'ㄧ',
  };
  // 阻塞收尾用括號表示「卡住不爆破」，流音/鼻音維持持續韻尾
  const ZHU_JONG = {
    '':'', 'ㄱ':'(ㄍ)', 'ㄴ':'ㄣ', 'ㄷ':'(ㄉ)', 'ㄹ':'-ㄌ', 'ㅁ':'-ㄇ', 'ㅂ':'(ㄅ)', 'ㅇ':'ㄥ',
  };
  const TENSE_SET = new Set(['ㄲ','ㄸ','ㅃ','ㅆ','ㅉ']);
  const LAX_INITIAL_ASP = new Set(['ㄱ','ㄷ','ㅂ','ㅈ']);
  const I_VOWELS = new Set(['ㅣ','ㅑ','ㅒ','ㅕ','ㅖ','ㅛ','ㅠ','ㅟ','ㅢ']);

  // 一個音節 → 精準台灣注音；isWordInitial=true 時為詞首鬆音 ㄱ/ㄷ/ㅂ/ㅈ 標微氣流 ˚
  function zhuSyl(d, isWordInitial = false) {
    let cho = ZHU_CHO_PLAIN[d.cho];
    if (I_VOWELS.has(d.jung)) {
      if (d.cho === 'ㅅ' || d.cho === 'ㅆ') cho = 'ㄒ';
      else if (d.cho === 'ㅈ' || d.cho === 'ㅉ') cho = 'ㄐ';
      else if (d.cho === 'ㅊ') cho = 'ㄑ';
    }
    const aspMark = (isWordInitial && LAX_INITIAL_ASP.has(d.cho)) ? '˚' : '';
    let fin = ZHU_JUNG[d.jung] + (ZHU_JONG[d.jong] ?? '');
    // 只合併 ㅏ+ㄴ(ㄢ) 與 ㅏ+ㅇ(ㄤ)；刻意不把 ㄛ+ㄥ 併成 ㄨㄥ，才能區分 공(ㄍ˚ㄛㄥ) 與 궁(ㄍ˚ㄨㄥ)
    fin = fin.replace('ㄚㄣ', 'ㄢ').replace('ㄚㄥ', 'ㄤ');
    return (TENSE_SET.has(d.cho) ? '•' : '') + cho + aspMark + fin;
  }

  // 一個單字 → 注音（以純韓文字為首字判斷詞首微氣流，僅在相鄰韓文音節間加 ·）
  function zhuWord(word) {
    let out = '';
    let sylIdx = 0;
    let prevKo = false;
    for (const ch of word) {
      const d = decompose(ch);
      if (!d) {
        out += ch;
        prevKo = false;
      } else {
        if (prevKo) out += '·';
        out += zhuSyl(d, sylIdx === 0);
        sylIdx++;
        prevKo = true;
      }
    }
    return out;
  }

  const ZHUYIN_LEGEND = [
    { mark: '•', label: '緊音（繃緊短促）' },
    { mark: '˚', label: '詞首鬆音微氣流（詞中會變輕濁）' },
    { mark: '~ㄜ', label: 'ㅡ 咬齒拉平嘴角（不同於 ㅓ 的 ㄜ）' },
    { mark: '(ㄍㄉㄅ)', label: '收尾憋氣不爆破' },
    { mark: '-ㄌ / -ㄇ', label: '舌尖貼齒齦 / 雙唇閉合收尾' },
  ];

  const api = {
    CHO, JUNG, JONG,
    composeHangul, decompose,
    applyPronWord, applyPronLine,
    romWord, zhuSyl, zhuWord,
    ZHUYIN_LEGEND,
  };

  global.HangulEngine = api;
  // 保留頂層函式相容（供模組與回歸測試直接呼叫）
  global.CHO = CHO;
  global.JUNG = JUNG;
  global.JONG = JONG;
  global.composeHangul = composeHangul;
  global.decompose = decompose;
  global.applyPronWord = applyPronWord;
  global.applyPronLine = applyPronLine;
  global.romWord = romWord;
  global.zhuSyl = zhuSyl;
  global.zhuWord = zhuWord;
}(typeof window !== 'undefined' ? window : globalThis));
