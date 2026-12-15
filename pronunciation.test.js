/* 韓文發音／精準台灣注音回歸測試：直接載入 js/hangul-engine.js 與 js/songs-data.js。 */
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = __dirname;
const context = vm.createContext({
  console,
  window: {},
  globalThis: null,
});
context.globalThis = context;

vm.runInContext(fs.readFileSync(path.join(root, 'js', 'hangul-engine.js'), 'utf8'), context, { filename: 'js/hangul-engine.js' });
vm.runInContext(fs.readFileSync(path.join(root, 'js', 'songs-data.js'), 'utf8'), context, { filename: 'js/songs-data.js' });

const evaluate = expression => vm.runInContext(expression, context);

const pronunciationCases = {
  '가져': '가저',
  '다쳐': '다처',
  '굳이': '구지',
  '좋아': '조아',
  '밝히다': '발키다',
  '붉게': '불께',
  '닭과': '닥꽈',
  '신라': '실라',
  '왔나': '완나',
  '학교': '학꾜',
  '희망': '히망',
  '띄어쓰기': '띠어쓰기',
  '주의': '주의',
  '안의': '아니',
  '닦다': '닥따',
  '옷': '옫',
  '앞': '압',
  '앉다': '안따',
  '넓다': '널따',
  '밟다': '밥따',
  '넓죽하다': '넙쭈카다',
  '닭': '닥',
  '삶': '삼',
  '읊다': '읍따',
  '놓는': '논는',
  '많아': '마나',
  '꽃을': '꼬츨',
  '넋이': '넉씨',
  '값을': '갑쓸',
  '맛없다': '마덥따',
  '겉옷': '거돋',
  '값어치': '가버치',
  '디귿이': '디그시',
  '지읒이': '지으시',
  '치읓이': '치으시',
  '키읔이': '키으기',
  '티읕이': '티으시',
  '피읖이': '피으비',
  '히읗이': '히으시',
  '먹어': '머거',
  '집에': '지베',
  '읽어': '일거',
  '없어': '업써',
  '국물': '궁물',
  '먹는': '멍는',
  '앞문': '암문',
  '먹다': '먹따',
  '잡지': '잡찌',
  '좋다': '조타',
  '축하': '추카',
  '입학': '이팍',
  '같이': '가치',
  '앞마당': '암마당',
  '담력': '담녁',
  '석류': '성뉴',
  '난로': '날로',
  '칼날': '칼랄',
  '생산량': '생산냥',
  '공권력': '공꿘녁',
  '앉고': '안꼬',
  '닮고': '담꼬',
  '넓게': '널께',
  '핥다': '할따',
  '갈등': '갈뜽',
  '발전': '발쩐',
  '할걸': '할껄',
  '할수록': '할쑤록',
  '문고리': '문꼬리',
  '맘속': '맘쏙',
  '꽃잎': '꼰닙',
  '담요': '담뇨',
  '물약': '물략',
  '냇가': '내까',
  '깻잎': '깬닙',
  '콧날': '콘날',
  // NMIXX 歌詞新增詞彙標準發音回歸
  '닫힌': '다친',
  '촛불에': '촏뿌레',
  '불꽃': '불꼳',
  '꿈속': '꿈쏙',
  '빌게': '빌께',
  '끝나지': '끈나지',
  '잃지': '일치',
  '않게': '안케',
};

for (const [written, expected] of Object.entries(pronunciationCases)) {
  assert.equal(evaluate(`window.HangulEngine.applyPronWord(${JSON.stringify(written)}).pron`), expected, `${written} 的實際唸法`);
}

// 精準台灣注音回歸（區分 ㅓ/ㅡ、공/궁、詞首微氣流 ˚、ㅈ/ㅊ 與 ㄧ 系分流、收尾持續音/憋氣音）
const zhuyinCases = {
  '어': 'ㄜ',
  '으': '~ㄜ',
  '의': '~ㄜㄧ',
  '공': 'ㄍ˚ㄛㄥ',
  '궁': 'ㄍ˚ㄨㄥ',
  '용': 'ㄧㄛㄥ',
  '융': 'ㄧㄨㄥ',
  '자': 'ㄗ˚ㄚ',
  '지': 'ㄐ˚ㄧ',
  '차': 'ㄘㄚ',
  '치': 'ㄑㄧ',
  '시': 'ㄒㄧ',
  '쉬': 'ㄒㄨㄧ',
  '바보': 'ㄅ˚ㄚ·ㄅㄛ',
  '까다': '•ㄍㄚ·ㄉㄚ',
  '언': 'ㄜㄣ',
  '은': '~ㄜㄣ',
  '엉': 'ㄜㄥ',
  '응': '~ㄜㄥ',
  '언니': 'ㄜㄣ·ㄋㄧ',
  '안': 'ㄢ',
  '강': 'ㄍ˚ㄤ',
  '악': 'ㄚ(ㄍ)',
  '앋': 'ㄚ(ㄉ)',
  '압': 'ㄚ(ㄅ)',
  '알': 'ㄚ-ㄌ',
  '암': 'ㄚ-ㄇ',
  '어때?': 'ㄜ·•ㄉㄝ?',
  'Step을': 'Step~ㄜ-ㄌ',
};

for (const [hangul, expected] of Object.entries(zhuyinCases)) {
  assert.equal(evaluate(`window.HangulEngine.zhuWord(${JSON.stringify(hangul)})`), expected, `${hangul} 的精準注音`);
}

const allMappingsAreDefined = evaluate(`window.HangulEngine.CHO.every(cho => window.HangulEngine.JUNG.every(jung =>
  ['', 'ㄱ', 'ㄴ', 'ㄷ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅇ'].every(jong => {
    const a = window.HangulEngine.zhuSyl({ cho, jung, jong }, true);
    const b = window.HangulEngine.zhuSyl({ cho, jung, jong }, false);
    return typeof a === 'string' && a.length > 0 && !a.includes('undefined')
      && typeof b === 'string' && b.length > 0 && !b.includes('undefined');
  })
))`);
assert.equal(allMappingsAreDefined, true, '19×21×8 詞首／詞中注音組合都必須有輸出');

assert.equal(
  evaluate(`window.HANGUL_NMIXX_DATA.songs.find(item => item.id === 'birthday-wish').lines[0].pron`),
  '서로 다른 차워네 트메 널 마주해'
);
assert.equal(
  evaluate(`window.HANGUL_NMIXX_DATA.songs.find(item => item.id === 'blue-valentine').lines.find(line => line.han.startsWith('붉게')).pron`),
  '불께 타오르다 한순가네 시거가'
);
assert.equal(
  evaluate(`window.HANGUL_NMIXX_DATA.songs.find(item => item.id === 'love-me-like-this').lines.find(line => line.han.startsWith('맘속')).pron`),
  '맘쏙 Fireworks'
);
assert.equal(
  evaluate(`window.HANGUL_NMIXX_DATA.songs.find(item => item.id === 'oo').lines[0].pron`),
  '영과 이레 미로가 보여?'
);

console.log(`PASS: ${Object.keys(pronunciationCases).length} 組變音、${Object.keys(zhuyinCases).length} 組精準注音與 3,192×2 組合覆蓋`);
