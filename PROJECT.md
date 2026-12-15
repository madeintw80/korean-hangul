# PROJECT — korean-hangul

建立：2026-07-15（多腦 SSOT）｜v4.0.0 重構：2026-12-15
狀態：Active

## 目標

- 以 Candy 教學邏輯（象形口訣、口型漸小、衛生紙測送氣、響音／憋氣音分組、雙收音「公婆媽」口訣）搭配精準台灣注音，在約 60 分鐘順序課程建立韓文 40 音、母子組合、收尾音與標準音變的拼讀能力。
- 課後以**純 NMIXX** 實戰（團名／NSWER／6 位成員／應援短語＋15 首精選代表作）與本機「我的整首歌詞課本」繼續練韓文發音、變音與盲讀。
- 成功標準：手機能順著課程與歌詞教室快速跟唱、桌面清楚瀏覽完整 399 組合表，三套內建女聲、進度與離線 PWA 穩定。

## 架構

- `index.html` / `style.css`：A 版 K-pop Editorial Studio 視覺骨架與響應式排版。
- `js/version.js`：唯一版號與 Service Worker cache 名稱（`4.0.0` / `hangul-v4.0.0`）。
- `js/hangul-engine.js`：韓文組拆字、`《標準發音法》`音變引擎、羅馬拼音與重構後的精準台灣注音引擎（區分 `ㅓ/ㅡ`、`공/궁`、詞首鬆音微氣流 `˚`、`ㅈ/ㅉ/ㅊ` 與 `ㅣ` 系分流、不爆破與持續收尾音）。
- `js/audio-player.js`：Sarah／Olivia／Emily 三套內建 Supertonic 3 MP3 專屬播放器（含 `🔁 單句循環` 與選用本機歌詞包掛載；嚴禁 Web Speech／裝置 TTS fallback）。
- `js/course-data.js` / `js/course-ui.js`：9 關 Candy 速通課程、19×21 組合表、兩大組單收音＋雙收音口訣、兩層（新手 Top 6＋進階 6 類）標準發音、6 模式朗讀測驗（含三音辨別與連對兩次清除的弱點複習）。
- `js/songs-data.js` / `js/kpop-ui.js`：純 NMIXX 成員／應援＋15 首代表作（`🙈 盲讀挑戰`、`🔁 單句循環`、逐字跟讀）＋本機多首整首歌詞課本（含 JSON 匯出入、strict DOM 防 XSS）。
- `js/sw-register.js` / `sw.js` / `manifest.json`：PWA 離線快取與更新提示（修正初次安裝接管不誤觸重載）。
- `tools/extract_audio_texts.mjs`、`tools/sync_audio.py`、`tools/build_personal_songbook.py`：教材反推、語境化裁切補音與本機整首歌詞課本建置工具（個人全文歌本置於 gitignored `local-songbooks/`）。
- `audio/`：Sarah／Olivia／Emily 固定教材 MP3 與唯一對應表 `audio/manifest.js`。

## 執行方式

- 本機：在 repo 根目錄執行 `python -m http.server 8080`（或任意靜態 HTTP server），再開啟 `http://127.0.0.1:8080/`；若已建置 `local-songbooks/` 個人語音包，可開 `?local=1` 或於課本內按載入。
- 零前端 build、零前端套件相依。

## 測試

- `node pronunciation.test.js`：83 組標準音變＋29 組精準注音＋3,192×2 詞首／詞中組合。
- `node course.test.mjs`：9 關 Candy 課程、399 組合表、兩大組單收音、雙收音口訣、兩層 12 類標準發音、6 種測驗、15 首純 NMIXX（0 `aespa`／0 `ITZY`）。
- `node audio-assets.test.mjs`：783 段 manifest／2,349 個 MP3、1,542 核心快取檔、707 段語境化短音、磁碟無孤兒 MP3、零裝置 TTS。
- `node pwa-assets.test.mjs`：`js/version.js`、模組載入順序、PWA 圖示與 `sw.js` 一致性。
- `node cf-tts-worker/worker.test.mjs`：歷史 Worker 回歸（前端未使用）。

## 部署

- Push `main` 後由 GitHub Pages 自動發布：`https://madeintw80.github.io/korean-hangul/`。
- Push／發布屬對外動作：Batnini 有常設 push 授權（Boss 2026-06-13）；Echo／大黑 push 或發布前先問 Boss。

## 固定教材語音更新規則

- 新增或修改任何固定教材文字時，必須執行 `py -3.14 tools/sync_audio.py` 同步更新 Sarah／Olivia／Emily 三套預生成 MP3、`audio/manifest.js`、Service Worker 核心快取與 `node audio-assets.test.mjs`。
- 單字／短音節必須走韓文語境前導句生成並裁切，列入 `contextualShortTexts`；嚴禁退回裝置女聲。
