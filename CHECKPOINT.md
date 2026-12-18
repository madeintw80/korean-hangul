# CHECKPOINT

Updated: 2026-12-18T13:13:30+08:00
Task Lead: DaHey
Status: complete（Boss 2026-12-18 13:11「push」授權 → 已 push v4.1.0 並驗證公開站上線，15 首點歌修復已生效）
Branch: main
Last verified implementation commit: 8dc491c
Last published commit: 8dc491c

## v4.1.0 public publication receipt

- Boss 2026-12-18 13:11 明確授權「push」後執行 `git push origin main`：`66fecdb..8dc491c  main -> main`（快轉推送，僅含程式碼與工具；`local-songbooks/` 與 `dist/` 未進入版控）。
- 公開站 `https://madeintw80.github.io/korean-hangul/`（以 `?verify=<epoch>` ＋ `Cache-Control: no-cache` 實測全數過關）：
  - 首頁 `index.html`：HTTP `200`，標題為 `한글 Studio v4.1.0` 並引入 `js/kpop-ui.js?v=4.1.0`。
  - `js/version.js`：HTTP `200`，含 `4.1.0` 與 `hangul-v4.1.0`。
  - `sw.js`：HTTP `200`，含 `v=4.1.0` 與 `response.type === 'basic'` 快取防護。
  - `js/kpop-ui.js`：HTTP `200`，含 `getAllSongs`、`import-txt-btn`，且 `pointerdown` 區段無 `.setPointerCapture(` 誤捕。

## v4.1.0 私有 Cloudflare Pages 直傳與個人全曲自動併入（本機完工，未部署）

- **架構轉向（不經公開 GitHub）**：改走 `bunx wrangler pages deploy` 本機直傳至私有 Cloudflare Pages（搭配 Cloudflare Access Email 白名單只給 Boss 與 1–2 位朋友存取），`.gitignore` 排除 `local-songbooks/` 與 `dist/`。
- **全曲與音檔自動化工具**：
  - `tools/build_personal_songbook.py`：解析 `local-songbooks/*.txt`（支援 `@id`/`@title`/`@album`/`@year`/`@level`/`@difficulty`/`@tags` 與 `[Section]`/`韓文 | 中文`），產出可自動併入主歌單的 `songs-pack.js` 及 Sarah／Olivia／Emily 三女聲 `manifest.js`＋MP3（含 `--skip-tts` 乾跑模式與 Node/Bun 自動備援）。
  - `tools/build_private_dist.py`：產出乾淨 `dist/`（不含 `.git`/測試檔/`tools`/`.md`/`.txt`），若有 `local-songbooks/` 則計算 build hash 並注入 `dist/index.html`、`dist/js/version.js`、`dist/sw.js` 離線快取清單，同時驗算 Cloudflare Pages 上限（`< 20,000` 檔、單檔 `< 25 MiB`）。
  - `tools/deploy_cf_pages.ps1`（UTF-8 BOM）與 `PRIVATE_DEPLOY.md`：提供一鍵建置並直傳至 `korean-hangul-private`（及 Cloudflare Access 上鎖說明）。
- **前端整合與 Cloudflare Access 防護（`v4.1.0`）**：
  - `js/audio-player.js` 與 `js/kpop-ui.js`：`getAllSongs()` 自動合併內建 15 首與 `HANGUL_LOCAL_SONGS`（同歌名／`id` 以全曲取代並標示「全曲」標籤與篩選鈕），「我的整首歌詞課本」新增「📂 匯入 .txt 歌詞」按鈕（含 `@meta` 跳過），`loadLocalPack()` 同時支援載入全曲與音檔包。
  - `sw.js` 動態快取限制 `response.type === 'basic'` 防 opaque 重導污染；`index.html` `<link rel="manifest">` 加 `crossorigin="use-credentials"` 支援 Access Cookie。
- **驗收（僅本機、未部署／未 push）**：
  - `node --check`、`py_compile` 與 5 支 Node 測試全數 PASS。
  - `build_private_dist.py --skip-tts` 乾跑實測產出 2,369 檔 / 16.23 MB（無 `.git`/`.test.`/`tools`/`.txt`），Chromium 實測 `全曲` badge 與篩選 PASS（0 error / 0 404）；清掉測試暫存後 `--no-local` 輸出乾淨 `dist/`（2,367 檔）。
  - Playwright 完整煙霧（390×844 ＋ 1280×720）包含 `.txt` 檔案匯入、15 首滑鼠點擊與拖曳皆 PASS；`chrome-headless-shell_count=0`。
  - `bunx wrangler --version` 為 `4.176.0`；`bunx wrangler whoami` 目前為未登入（需 Boss 執行 `bunx wrangler login`）。

## v4.0.1 歌單點擊修復（本機完工，未 push）

- **根因**：`js/kpop-ui.js` 沿用舊版 `v3.3` 的歌單橫列拖曳邏輯，在桌機滑鼠剛按下（`pointerdown`）就對父層 `.song-chips` 立即呼叫 `setPointerCapture`，導致 Chromium 把 `pointerup`／`click` 改派給 `.song-chips`，15 顆子按鈕 `.song-chip` 全部點不動（按上方捲動條外的 `入門慢歌 ★` 篩選鈕會自動選該分類第 1 首 `너는 달 (Sing to the Moon)`，因此看起來像只能點這首）。
- **修復**：改為滑鼠真的橫向拖曳超過 `5px` 才進入 `isDragging` 並呼叫 `setPointerCapture`（含 `window` `pointerup`/`pointercancel` 與 `lostpointercapture` 清理）；`js/version.js`、`sw.js`、`index.html` 升版為 `4.0.1`／`hangul-v4.0.1`。
- **驗收（僅本機、未 push）**：
  - `node --check` 與 5 支 Node 測試全數 PASS（`course.test.mjs` 新增靜態回歸斷言防止 `pointerdown` 再誤用 `setPointerCapture`，`pwa-assets.test.mjs` 與 `audio-assets.test.mjs` 同步驗收 `v4.0.1`）。
  - Playwright Chromium（桌機 `1280×720` ＋ 手機 `390×844`）實測全部 15 首歌皆可用滑鼠點開切換、篩選切換正常、滑鼠拖曳捲動不會誤切歌曲、拖完後立刻點擊下一首也正常，console error 與 HTTP >= 400 均為 `0`，殘留無頭進程 `0`。

## v4.0.0 public publication receipt

- Boss 2026-12-16 18:57 明確授權「直接push吧」後執行 `git push origin main`：`15370aa..758ee97  main -> main`（快轉推送）。
- 公開站 `https://madeintw80.github.io/korean-hangul/`（以 `?verify=<epoch>` ＋ `Cache-Control: no-cache` 實測全數過關）：
  - 首頁 `index.html`：HTTP `200`，標題為 `한글 Studio v4.0.0`，無 `PUBLIC PREVIEW` 字樣、無 `app.js` 引用。
  - `js/version.js`：HTTP `200`，含 `HANGUL_VERSION = '4.0.0'` 與 `hangul-v4.0.0`。
  - `sw.js`：HTTP `200`，含 `js/version.js` 與 `audio/manifest.js`。
  - `audio/manifest.js`：HTTP `200`，JSON 解析 `version = 4.0.0`、`783` 段 texts、`2,349` 個 MP3 檔。
  - NMIXX 新曲實檔 `40ed47f39bd035fb.mp3`（〈긴 소원〉`잊지 않길 널 위한 긴 소원을 빌게`）：`sarah`（`23,829` bytes）、`olivia`（`21,346` bytes）、`emily`（`23,323` bytes）三聲線皆 HTTP `200`。
  - 已移除舊單體 `app.js`：HTTP `404`。

## v4.0.0 Candy × 精準注音 × 純 NMIXX 全面重構（本機完工）

- **模組化拆分與死碼清理（1A）**：移除舊版單一 `app.js`（1,464 行含約 250 行停用 v1/v2 死碼）、`course.js`、`course-data.js`，改拆為 `js/` 8 支單一職責模組（`version.js`、`hangul-engine.js`、`audio-player.js`、`course-data.js`、`songs-data.js`、`course-ui.js`、`kpop-ui.js`、`sw-register.js`），維持零 build 靜態 PWA 與 A 版黑／乳白／電光粉雜誌視覺；修正 `js/sw-register.js` 初次安裝接管不誤觸重載。
- **精準台灣注音引擎重構（2A）**：
  - 徹底分開 `ㅓ(ㄜ)` 與 `ㅡ(~ㄜ)`、`공(ㄍ˚ㄛㄥ)` 與 `궁(ㄍ˚ㄨㄥ)`、`용(ㄧㄛㄥ)` 與 `융(ㄧㄨㄥ)`（移除舊版 `ㄛㄥ→ㄨㄥ` 錯誤合併）。
  - 僅在 `ㅣ/ㅑ/ㅕ/ㅛ/ㅠ/ㅟ/ㅢ` 前將 `ㅈ/ㅉ/ㅊ` 轉為 `ㄐ/ㄐ/ㄑ`，其餘非 `ㅣ` 母音前維持 `ㄗ/ㄗ/ㄘ`。
  - 詞首鬆音 `ㄱ/ㄷ/ㅂ/ㅈ` 標註微氣流 `˚`（與詞中輕濁、緊音 `•`、送氣音分流），收尾憋氣音 `(ㄍ)(ㄉ)(ㄅ)` 與持續音 `-ㄌ/-ㄇ` 明確分開。
  - 課程卡片與 399 組合表加入「顯示精準台灣注音」開關＋統一圖例說明條。
- **Candy 教學法落地（對齊參考片 `ri7EdX6cPcM` 1,285 段逐字稿，100% 繁中＋注音原創）**：
  - 9 關課程補齊象形聯想、口訣（鬆音「哥德不識字」、送氣音「衛生紙測試法」、母音口型 `ㅓ→ㅗ→ㅜ`、`ㅡ` 拉長「嘶—」找尾音、Y/W 行推導與同音減負），每關附 NMIXX 實戰彩蛋。
  - 單收音分為「響亮持續音 4 個（附鼻音三兄弟 `앙·안·암` 一鍵聽）」與「不爆破憋氣音 3 個」；雙收音加入「老公 `ㄺ`／老婆 `ㄿ`／老媽 `ㄻ` 讀右邊，其餘 8 個讀左邊」口訣。
  - 12 類標準發音分為「新手必學 Top 6」＋「進階補充 6 類」；測驗擴充為 6 模式，新增「三音辨別（鬆／緊／送）」與「弱點複習（連對兩次清空）」。
- **純 NMIXX 實戰與整首歌詞課本（3B）**：
  - 完全移除 `aespa` 與 `ITZY` 及 366 個孤兒 MP3；保留 NMIXX 團名、NSWER、6 位成員拼讀與 10 句應援。
  - NMIXX 歌庫擴充為 15 首（含 2026《Strange Muse》〈긴 소원〉〈너는 달〉、《Heavy Serenade》至出道曲《O.O》），每首含分區標籤、難度與考點標籤；新增 `🔁 單句循環`、`🙈 盲讀挑戰` 與多首管理「我的整首歌詞課本」（支援 `[段落]`、`韓文 | 中文`、JSON 匯出入與 strict DOM 防 XSS）。
  - 版權全文隔離至 gitignored `local-songbooks/`，另附 `tools/build_personal_songbook.py` 供本機產生三女聲語音包（`?local=1` 或手動載入，正常造訪零 404）。

## Verification（本機已全部重跑通過）

- **JS / Python 語法檢查**：`node --check js/*.js sw.js` 與 `py -3.14 -m py_compile tools/sync_audio.py tools/build_personal_songbook.py` 全數通過。
- **Supertonic 3 語音同步（`tools/sync_audio.py`）**：783 段 × 3 聲線＝**2,349 個 MP3**（1,542 核心快取、707 段語境裁切短音；淘汰 366 個舊團孤兒檔），全部檔案 `> 1,000 bytes`。
- **5 支 Node 自動化測試全數 PASS**：
  - `node pronunciation.test.js`：83 組標準發音變音＋29 組精準注音＋3,192×2 詞首／詞中組合 PASS。
  - `node course.test.mjs`：9 關 Candy 課程、399 組合表、2 組單收音、雙收音口訣、兩層 12 類標準音變、6 模式測驗、15 首純 NMIXX（0 `aespa`／0 `ITZY`）PASS。
  - `node audio-assets.test.mjs`：783 段 × 3 聲線＝2,349 MP3 全覆蓋、無孤兒 MP3、無裝置 TTS API PASS。
  - `node pwa-assets.test.mjs`：v4.0.0 模組順序、PWA 圖示與 `sw.js` 版本一致 PASS。
  - `node cf-tts-worker/worker.test.mjs`：PASS。
- **Playwright 真實瀏覽器煙霧測試（`verify_browser.py`）**：
  - Mobile `390×844`：6 大分頁全測，零水平溢出（`scrollWidth <= clientWidth`），console error／warning `0`。
  - Desktop `1280×720`：Candy 第 1–2 關互動與 `지우` 播音、399 組合表與 `자`/`지`/`으` 注音驗證、收尾音兩大組與「公婆媽」口訣、兩層 12 類音變、6 測驗（三音辨別＋弱點複習連對兩次清空）、純 NMIXX 15 首（Olivia／Emily 實播 MP3 HTTP 200）、單句循環、盲讀挑戰與個人課本 self-XSS 防護＋重整持久化全數通過；console error／warning `0`、HTTP >= 400 `0`。
  - 對外：**已 push `origin/main`（`758ee97`）並完成 GitHub Pages 公開站 `v4.0.0` 與三聲線新 MP3 實測驗收**。
