# 한글 Studio 私人直傳部署指南（Cloudflare Pages ＋ Cloudflare Access）

這份指南給想**完全不經過公開 GitHub**、只給自己與 1–2 位朋友使用的版本：

- 免費額度：**Cloudflare Pages Direct Upload** 免費支援單專案最多 **20,000 個檔案**、單檔 **25 MiB**，加上 **Cloudflare Access** 免費 **50 人** Email 白名單門鎖。
- 版權安全：完整歌詞 `.txt` 只留在這台電腦的 `local-songbooks/`（已列入 `.gitignore`），只把打包後的靜態網頁直接上傳給 Cloudflare。

---

## 第一步：把整首歌詞放到 `local-songbooks/`

在 `C:\Users\User\projects\korean-hangul\local-songbooks\` 放入任意 `.txt` 檔（例如 `birthday-wish.txt`）：

```text
@id: birthday-wish
@title: 긴 소원 (Birthday Wish)
@album: 《Strange Muse》
@year: 2026
@level: 進階 ★★
@difficulty: standard
@tags: 助詞의, 連音, 全曲

[Verse 1]
서로 다른 차원의 틈에 널 마주해 | 在截然不同次元的縫隙裡與你相遇
흔들리는 촛불에 | 在搖曳的燭火裡

[Chorus]
잊지 않길 널 위한 긴 소원을 빌게 | 願你不曾忘懷，我會為你許下長久的心願
```

- 上面 `@id` 到 `@tags` 全都是選填；不寫 `@title` 時預設使用檔名當歌名。
- 如果 `@id` 或歌名跟內建 15 首相同，App 歌單會自動升級成這份完整歌詞並標上 **「全曲」** 標籤。

---

## 第二步：第一次登入 Cloudflare

在 PowerShell 執行一次即可（瀏覽器會跳出 Cloudflare 登入確認畫面）：

```powershell
bunx wrangler login
```

檢查登入狀態：

```powershell
bunx wrangler whoami
```

---

## 第三步：一鍵產出語音包並部署到私有網站

切到專案資料夾執行：

```powershell
cd C:\Users\User\projects\korean-hangul
.\tools\deploy_cf_pages.ps1 -ProjectName korean-hangul-private
```

腳本會自動完成：
1. 掃描 `local-songbooks/*.txt`，用本機 Supertonic 3 為新句子與每個單字產生 **Sarah／Olivia／Emily** 三套 MP3。
2. 清空重建乾淨的 `dist/` 資料夾（只放執行期網頁、JS 與 MP3，絕不上傳 `.git`、測試檔或原始 `.txt`）。
3. 透過 `bunx wrangler pages deploy dist --project-name korean-hangul-private` 直接上傳上線（首次會自動建立專案並顯示專屬 `*.pages.dev` 網址）。

---

## 第四步：用 Cloudflare Access 上鎖（只給自己＋1–2 位朋友）

1. 登入 [Cloudflare Zero Trust Dashboard](https://one.dash.cloudflare.com/)（第一次點開會引導選免費 **Zero Trust Free** 方案）。
2. 到 **Access → Applications → Add an application → Self-hosted**。
3. **Application domain** 填入剛拿到的 Pages 網域（例如 `korean-hangul-private.pages.dev`）。
4. 新增一條 **Allow** 規則：選擇 **Include → Emails**，填入 **Boss 自己與 1–2 位朋友的 Email**。
5. 認證方式預設就包含 **One-time PIN**（寄 6 位數驗證碼到信箱，不用管密碼也不會看到任何其他人）。
6. 儲存後生效！只有白名單信箱收完驗證碼才打得開網站與下載語音；iPhone Safari／Android Chrome 登入後一樣可加到主畫面當 PWA 離線使用。

---

## 加映：怎麼處理原本公開的 GitHub 倉庫？

如果不想繼續公開在 GitHub，到 `github.com/madeintw80/korean-hangul` → **Settings → Danger Zone → Change repository visibility → Make private** 即可（公開版 GitHub Pages 會自動下線，完全不影響本機開發與 Cloudflare Pages 私人網站）。
