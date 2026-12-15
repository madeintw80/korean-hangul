# 內建韓文語音

本資料夾收錄 korean-hangul v4.0.0 的固定教材音檔，讓母音、子音、399 格組合表、單／雙收尾音、標準發音、NMIXX 團名／成員／應援語、15 首 NMIXX 歌詞與逐字跟讀全程使用同一組內建女聲。

目前 `manifest.js` 共有 783 段、三套聲線，共 2,349 個 MP3；其中 514 段（1,542 個 MP3）為課程核心離線快取，707 段單詞／單音節以「完整韓文提示句＋目標字」語境化生成後裁切，避免孤立音節讓神經 TTS 音色漂移；歌詞整句採首次點擊後 cache-first。

- 產生工具：Supertonic 3 / `supertonic` Python package 1.3.1（`tools/sync_audio.py`）
- 官方專案：https://github.com/supertone-inc/supertonic
- 模型：https://huggingface.co/Supertone/supertonic-3
- 聲線：Sarah = F1、Olivia = F4、Emily = F5
- 格式：44.1 kHz mono MP3
- 授權：程式碼 MIT；模型依官方 Model Card 的 OpenRAIL-M。repo 不包含模型權重，只包含本 App 的產生音檔。

`manifest.js` 是 App 與 Service Worker 的音檔 SSOT；新增或修改任何固定教材文字時，請執行 `py -3.14 tools/sync_audio.py` 同批補齊 Sarah／Olivia／Emily 三套 MP3 並清理孤兒檔，再執行 `node audio-assets.test.mjs`。不得使用裝置聲線 fallback 代替任何播放內容。
