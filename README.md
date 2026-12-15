# 한글 Studio v4.0.0 — Candy 速通 × 精準台灣注音 × NMIXX 實戰教室

純靜態 vanilla HTML／CSS／JS PWA（無框架、無 build step），發音全程只使用 Sarah／Olivia／Emily 三套內建 Supertonic 3 韓文女聲，絕不呼叫裝置 Web Speech。

**公開站（目前線上為 v3.3.3；v4.0.0 本機待 Boss 確認後 push）**：https://madeintw80.github.io/korean-hangul/

## v4.0.0 重構亮點

- **模組化架構與測試修復**：將舊版 1,464 行單一 `app.js` 拆為 `js/` 8 支職責清楚的模組，清掉約 250 行已停用死碼，並修復 v3.3.3 遺留的測試與 `audio-assets.test.mjs` 課程欄位覆蓋漏洞。
- **Candy 教學法落地 9 關課程**：融入象形聯想（鐮刀 ㄱ、半杯 ㅂ、鼻子 ㄴ、嘴巴 ㅁ、0 小透明 ㅇ）、鬆音「哥德不識字」、送氣音「衛生紙測試法」、母音 `ㅓ→ㅗ→ㅜ` 口型漸小、`ㅡ`「嘶—」尾音法與 W/Y 行同音減負；每關皆附可點擊的 NMIXX 實戰彩蛋。
- **精準台灣注音重構**：
  - `ㅓ(ㄜ)` 與 `ㅡ(~ㄜ)` 徹底分開；移除 `ㄛㄥ→ㄨㄥ` 錯誤合併，區分 `공(ㄍ˚ㄛㄥ)` 與 `궁(ㄍ˚ㄨㄥ)`。
  - 非 `ㅣ` 系母音前的 `ㅈ/ㅉ/ㅊ` 維持 `ㄗ/ㄗ/ㄘ`，僅在 `ㅣ/ㅑ/ㅕ/ㅛ/ㅠ/ㅟ/ㅢ` 前轉 `ㄐ/ㄐ/ㄑ`，避免多加幻影「ㄧ」。
  - 詞首鬆音 `ㄱ/ㄷ/ㅂ/ㅈ` 標註微氣流 `˚`，區分詞中輕濁音與緊音 `•`；收尾分明標記 `(ㄍ)(ㄉ)(ㄅ)` 不爆破與 `-ㄌ/-ㄇ` 持續音。
  - 課程卡與 399 組合表皆支援「顯示精準台灣注音」即時開關與共用圖例說明。
- **收尾音與音變分層**：單收音分為「響亮持續音 4 個（附鼻音三兄弟 `앙·안·암` 一鍵對比）」與「不爆破憋氣音 3 個」；雙收音加入「老公 `ㄺ`／老婆 `ㄿ`／老媽 `ㄻ` 讀右邊，其餘 8 個讀左邊」口訣；12 類標準發音分為「新手必學 Top 6」與「進階補充 6 類」。
- **六模式全朗讀測驗**：新增「三音辨別（鬆／緊／送）」與「弱點複習（答對兩次自動清除）」。
- **純 NMIXX 實戰教室**：移除非 NMIXX 團體，收錄 NMIXX 團名、NSWER、6 位成員拼讀與 15 首 NMIXX 代表作（從 2026《Strange Muse》〈긴 소원〉〈너는 달〉、《Heavy Serenade》到出道曲《O.O》）；新增 `🔁 單句循環`、`🙈 盲讀挑戰` 與 `📖 我的整首歌詞課本`（多首管理、分段與 JSON 匯出入）。

## 本機執行與個人整首歌詞語音包

```powershell
# 啟動本機預覽
python -m http.server 8080
```

若想把整首有版權的完整歌詞放入本機學習並擁有 100% Sarah／Olivia／Emily 語音（不上傳公開 GitHub）：
1. 把歌詞放入已 gitignore 的 `local-songbooks/<歌名>.txt`（支援 `[Verse 1]`／`[Chorus]` 分段與 `韓文 | 中文`）。
2. 執行 `py -3.14 tools/build_personal_songbook.py` 產出本機三聲線 MP3 與 `local-songbooks/manifest.js`。
3. 開啟 `http://127.0.0.1:8080/?local=1` 或於課本內按「載入本機歌詞語音包」。

## 測試

- `node pronunciation.test.js`（83 組標準音變＋29 組精準注音＋3,192×2 組合）
- `node course.test.mjs`（9 關課程、399 組合表、兩大組單收音、雙收音口訣、兩層 12 類音變、6 測驗、15 首純 NMIXX）
- `node audio-assets.test.mjs`（783 段／2,349 個 MP3 全覆蓋、無孤兒 MP3、無裝置 TTS）
- `node pwa-assets.test.mjs`（PWA 圖示、模組載入與 `sw.js` 版本一致）
- `node cf-tts-worker/worker.test.mjs`（歷史 Worker 回歸）
