# TASKS — korean-hangul

## In progress

- 無。

## Todo（依優先順序）

- 無。

## Done

- [x] PM 選定 A 版視覺方向。
- [x] Echo 建立完整互動 prototype 並通過 build／responsive 檢查。
- [x] Echo 將 A 版整合至 vanilla JS PWA，保留既有功能。
- [x] Echo 完成手機／桌面、測驗、拼字、PWA 靜態檢查與無障礙補強。
- [x] Echo commit `63836d4`、push `main` 並驗證 GitHub Pages v2.1.0 已公開。
- [x] Batnini 已把 korean-hangul 更新為 ✅ dual-agent，`brain/BRAIN.md` 可查。
- [x] Echo 改善裝置最佳聲線排序、1.00x 自然語速與完整句試聽。
- [x] Echo 全面修正台灣注音近似規則與 ㅢ 標準發音，新增 3,192 組合回歸測試。
- [x] Echo 建立功能 commit `555a0de`；未 push。
- [x] Echo 將 Cloudflare Worker 改接免費 Gemini 3.1 Flash TTS，加入 WAV、語速指令與安全 fallback。
- [x] Echo 新增 Worker mock 測試並建立本機 commit `bf28d38`；未部署、未 push。
- [x] Echo 建立獨立 AI Studio Free project／API key，解除 Cloud Billing 連結並確認 Free tier。
- [x] Echo 將 key 存為 Cloudflare `GEMINI_API_KEY` encrypted secret，部署 Worker v2.3.0。
- [x] 線上健康檢查與完整韓文 WAV 測試通過：Gemini provider、24 kHz、4.44 秒。
- [x] Echo push `main` 並驗證公開 GitHub Pages 為 v2.3.0、HTTP 200、Gemini 標示已上線。
- [x] PM 決定 Sarah／Olivia／Emily 三個免費聲線全部上架。
- [x] Echo 產生 134 段固定教材 × 3 聲線，共 402 個 44.1 kHz mono MP3。
- [x] Echo 將內建聲線改為預設，Gemini 降為每日限額的自由句選用模式。
- [x] PM 明確授權 push v2.4.0。
- [x] Echo push `main`，驗證 GitHub Pages v2.4.0、manifest 與三聲線 MP3 皆 HTTP 200。
- [x] Echo 新增 4 首 NMIXX、每首 2 句，共 8 句教材；NMIXX 內建歌曲增至 9 首。
- [x] Echo 移除 3 句全英文歌詞與 9 個對應 MP3，並加入「內建歌詞必須含韓文」回歸測試。
- [x] Echo 完成 editorial 客製 PWA／Apple／favicon／maskable 圖示與 v2.5.0 本機驗收；未 push。
- [x] PM 明確授權直接 push v2.5.0。
- [x] Echo push `main`，驗證 GitHub Pages v2.5.0、9 首 NMIXX、圖示與三聲線新 MP3 皆正常。
- [x] Echo 完成 v3.0.0-preview：九關 40 音、399 母子組合、七種代表收尾音、鼻音／流音收尾章節與本機進度。
- [x] Echo 依 PM 回饋移除簡單的組字測驗；拆字、聽音、收尾三種題型全部自動朗讀並可重播，版本更新為 v3.0.1-preview。
- [x] PM 拍板工具箱只保留女團與歌詞拼音；Echo 將七頁工具箱收斂成兩頁「K-pop 實戰」，移除五個重複入口及其初始化接線。
- [x] Echo 修正拆字干擾項重複問題，確保每題固定四個不同選項；版本更新為 v3.0.2-preview。
- [x] Echo 完成 v3 桌機／手機 Browser smoke、既有工具箱七頁回歸與完整自動測試；僅本機、未 push／deploy。
- [x] PM 明確授權 v3.0.2 push／deploy；Echo push `main` 並觸發 GitHub Pages 發布。
- [x] Echo 驗證公開版三種朗讀測驗、K-pop 兩頁、舊 PWA「立即更新」流程與乾淨頁面 console error／warning 0。
- [x] Echo 將公開畫面改標 `PUBLIC PREVIEW`，發布 commit `b8cfb69` 已上線；Worker 無變更未重部署。
- [x] Echo 新增連音、鼻音化、緊音化、送氣化、口蓋音化共 15 個例字與第四種全朗讀音變測驗。
- [x] Echo 為 15 個音變例字補齊 Sarah／Olivia／Emily 共 45 個 MP3，manifest 更新為 154 段／462 檔並納入核心離線快取。
- [x] Echo 完成 v3.1.0-preview 桌機／390×844 Browser 驗收與全部自動測試，建立 implementation commit `6065e00`；僅本機、未 push／deploy。
- [x] PM 明確授權 push／deploy v3.1.0-preview；Echo 已將本機 commits push 至 GitHub `main`。
- [x] Echo 發布 `c2db777`，並驗證公開首頁、v3.1 PWA cache、154 段／462 個 MP3 manifest 與三套新音變語音皆正常。
- [x] Echo 完成 v3.2.0-preview：七個單收音均可獨立播放，11 個雙收音加入字尾、母音前連音與高頻例外規則。
- [x] Echo 為 20 段新雙收音教材補齊 Sarah／Olivia／Emily 共 60 個 MP3；manifest 更新為 174 段／522 檔／267 個核心檔。
- [x] Echo 完成 v3.2 桌機／390×844 Browser 驗收與全部自動測試，建立本機 implementation commit `ab054ec`；未 push／deploy。
- [x] Echo 在音變篇新增流音化：`난로`、`신라`、`칼날`、`물난리` 四組例字及第 20 條規則，並自動納入音變測驗。
- [x] Echo 為四個流音化例字補齊 Sarah／Olivia／Emily 共 12 個 MP3；manifest 更新為 178 段／534 檔／279 個核心檔。
- [x] Echo 完成 v3.2.1 桌機／390×844 Browser 驗收與全部自動測試，建立本機 implementation commit `8b2995f`；未 push／deploy。
- [x] Echo 將標準發音篇擴充為 12 類、59 組例字，並完成 52／52 個唯一答案案例稽核。
- [x] Echo 補正四個歌曲標準讀音與慢速播放路徑，維持 Sarah／Olivia／Emily 內建女聲。
- [x] Echo 為 43 段新固定教材補齊三聲線共 129 個 MP3；manifest 更新為 221 段／663 檔／408 個核心檔。
- [x] Echo 完成 v3.3.0-preview 全套自動測試、桌機／390×844 Browser 驗收與 PWA 更新驗證。
- [x] Echo 建立本機 implementation commit `2919998`；未 push／deploy。
- [x] PM 明確授權 push v3.3.0-preview 至 GitHub `main`，由 GitHub Pages 自動發布。
- [x] Echo push `main`，公開程式 commit `22bb269` 已由 GitHub Pages 上線。
- [x] Echo 驗證公開首頁、v3.3 public cache、221 段／663 個 MP3 manifest、12 類標準發音與三套新女聲樣本皆正常。
- [x] Echo 修正桌機歌曲橫列，加入左右按鈕、可見 scrollbar、滾輪、滑鼠拖曳與 active song 自動置中。
- [x] Echo 移除 Web Speech／裝置女聲與 Gemini 前端切換，只保留 Sarah／Olivia／Emily。
- [x] Echo 盤點 719 段實際可點擊固定內容，找出並補齊 511 段缺音，共新增三聲線 1,533 個 MP3。
- [x] Echo 將音檔測試改為由 UI 資料反推全覆蓋，防止組合表或歌詞逐字再次悄悄掉回其他聲線。
- [x] Echo 發布 v3.3.2：以韓文語境重製 511 段短音 × 三聲線，修正測驗、歌詞點讀與逐字跟讀的音色漂移，並完成公開驗收。
- [x] DaHey（v4.0.0）將 `app.js`/`course.js`/`course-data.js` 拆為 `js/` 8 支模組，清掉停用死碼與 PREVIEW 字樣，修正 `sw-register.js` 初裝不誤重載，修復 v3.3.3 遺留測試與覆蓋漏洞。
- [x] DaHey（v4.0.0）重構台灣注音引擎（區分 `ㅓ/ㅡ`、`공/궁`、詞首 `˚`、`ㅈ/ㅉ/ㅊ` 與 `ㅣ` 系分流、收尾 `(ㄍㄉㄅ)` 與 `-ㄌ/-ㄇ`）並於課程／組合表補齊即時開關與共用圖例。
- [x] DaHey（v4.0.0）對照 Candy 教學片（`ri7EdX6cPcM`）1,285 段逐字稿重寫 9 關課程（含 NMIXX 實戰彩蛋）、兩組單收音＋雙收音口訣、兩層 12 類音變與 6 模式測驗（新增三音辨別＋弱點連對兩次清除）。
- [x] DaHey（v4.0.0）轉為純 NMIXX 實戰（8 成員／應援卡＋15 首代表作含 2026 新曲＋`🔁 單句循環`＋`🙈 盲讀挑戰`＋個人整首歌詞課本＋`tools/build_personal_songbook.py`），移除舊團並以 Supertonic 3 同步 783 段／2,349 MP3。
- [x] DaHey（v4.0.0）本機 5 支 Node 測試與手機 `390×844`／桌機 `1280×720` Playwright 煙霧驗收全數通過（僅本機、尚未 push）。
- [x] Boss 2026-12-16 18:57 明確授權直接 push v4.0.0；DaHey push main（758ee97）並完成公開站首頁、v4.0.0 SW/manifest、783 段／2,349 MP3 與三聲線 NMIXX 新曲實檔驗收。
- [x] DaHey（v4.0.1）修復 NMIXX 歌單橫列在 pointerdown 立即 setPointerCapture 導致桌機滑鼠點不動任何歌曲的問題，升版 hangul-v4.0.1，補靜態與 Chromium 全 15 首＋拖曳回歸測試全數通過（僅本機、尚未 push）。
- [x] DaHey（v4.1.0）完成私有 Cloudflare Pages 直傳管線（`tools/build_personal_songbook.py`＋`tools/build_private_dist.py`＋`tools/deploy_cf_pages.ps1`＋`PRIVATE_DEPLOY.md`）、主歌單自動併入全曲與「全曲」標籤篩選、網頁 `.txt` 一鍵匯入及 Cloudflare Access PWA 防護；5 支 Node 測試、`dist/` 乾跑與完整 Playwright 全數過關（僅本機、未部署）。
- [x] Boss 2026-12-18 13:11 明確授權 push；DaHey push main（8dc491c，含 v4.0.1 15 首歌單點擊修復與 v4.1.0 .txt 匯入／私有打包工具）並完成公開站首頁、v4.1.0 SW、version.js 與 kpop-ui.js 實測驗收。

## Pending（待 Boss 確認）

- 無（若日後想加整首全歌詞並改走私有站點，依 PRIVATE_DEPLOY.md 進行即可）。

## Backlog / 之後再說

- 依實際使用回饋評估錯題複習與自適應出題；目前只做本機弱點計數。
- 收集 PM 的 iPhone 實機試聽回饋，再決定是否更換 Gemini 預設 voice（目前 `Kore`）。
