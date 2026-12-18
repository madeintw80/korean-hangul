"""한글 Studio — 個人整首歌詞本與私人全曲語音建置腳本（不會進入公開 Git）

用法：
1. 把整首歌詞存成 `local-songbooks/<歌名>.txt`（支援頂部 `@title:` / `@id:` metadata、
   `[Verse 1]` / `[Chorus]` 段落標題，以及 `韓文歌詞 | 中文意思` 或純韓文歌詞）。
2. 執行：`python tools/build_personal_songbook.py`（測試可加 `--skip-tts` 略過 MP3 合成）
3. 腳本會產出：
   - `local-songbooks/songs-pack.js`（可自動併入 App 主歌單教室的結構化全曲資料）
   - `local-songbooks/audio/`＋`local-songbooks/manifest.js`（Sarah／Olivia／Emily 三女聲 MP3）
4. 本機預覽可開 `?local=1` 或在課本按「載入本機歌詞語音包」；私人上線請執行 `tools/build_private_dist.py` 或 `tools/deploy_cf_pages.ps1`。
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

# 複用 sync_audio 的 Supertonic 3 裁切與合成引擎，避免重複邏輯
sys.path.insert(0, str(Path(__file__).resolve().parent))
import sync_audio as sa  # noqa: E402

SONGBOOK_DIR = sa.REPO_ROOT / "local-songbooks"
README_TEMPLATE = """# 私人整首歌詞資料夾（不會進入公開 Git）

把你整理好的韓文整首歌詞 `.txt` 放在這個資料夾（檔名不要用 `_` 開頭）：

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

說明：
- 所有 `@...` 行都是選填，省略時預設會用 `.txt` 檔名當歌名。
- 若 `@id` 或歌名與內建 15 首相同，打包時會自動取代原本的 4–6 句精華卡，顯示「全曲」標記。
- 寫完後執行 `python tools/build_private_dist.py` 即可一次產出語音包與可直傳 Cloudflare Pages 的 `dist/` 資料夾。
"""

META_KEYS = {"id", "title", "album", "year", "level", "difficulty", "tags"}


def find_js_runtime() -> Path:
    """依序尋找可用來執行 hangul-engine.js 的 Node 或 Bun 執行檔。"""
    if sa.NODE_EXE.exists():
        return sa.NODE_EXE
    for name in ("node", "bun"):
        hit = shutil.which(name)
        if hit:
            return Path(hit)
    raise FileNotFoundError("找不到 node 或 bun 執行檔，無法拆解韓文逐字讀音。")


def slugify_id(raw_text: str, fallback_seed: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", raw_text.lower()).strip("-")
    if slug:
        return slug
    return "local-" + hashlib.sha1(fallback_seed.encode("utf-8")).hexdigest()[:8]


def ensure_local_readme() -> None:
    SONGBOOK_DIR.mkdir(parents=True, exist_ok=True)
    readme_path = SONGBOOK_DIR / "README.md"
    if not readme_path.exists():
        readme_path.write_text(README_TEMPLATE, encoding="utf-8")


def parse_txt_song_file(txt_path: Path) -> dict | None:
    """解析單一 .txt 全曲歌詞檔，回傳可直接併入 HANGUL_NMIXX_DATA.songs 的結構。"""
    meta: dict[str, str] = {}
    lines: list[dict[str, str]] = []
    current_section = "Verse 1"

    for raw_line in txt_path.read_text(encoding="utf-8-sig").splitlines():
        s = raw_line.strip()
        if not s:
            continue

        # 僅支援指定 metadata 鍵值，避免把一般符號當成設定
        meta_match = re.match(r"^@([a-zA-Z]+)\s*:\s*(.+)$", s)
        if meta_match and meta_match.group(1).lower() in META_KEYS:
            meta[meta_match.group(1).lower()] = meta_match.group(2).strip()
            continue

        sec_match = re.match(r"^\[(.+)\]$", s)
        if sec_match:
            current_section = sec_match.group(1).strip() or current_section
            continue

        if "|" in s:
            han, mean = s.split("|", 1)
            han = han.strip()
            mean = mean.strip()
        else:
            han, mean = s, ""

        if han:
            lines.append({"section": current_section, "han": han, "mean": mean})

    if not lines:
        return None

    title = meta.get("title") or txt_path.stem
    song_id = meta.get("id") or slugify_id(txt_path.stem, title)

    year_val = 2026
    if "year" in meta:
        try:
            year_val = int(meta["year"])
        except ValueError:
            year_val = 2026

    difficulty = meta.get("difficulty", "standard").lower()
    if difficulty not in ("beginner", "standard", "challenge"):
        difficulty = "standard"

    raw_tags = meta.get("tags", "")
    focus_tags = [t.strip() for t in re.split(r"[,、，]+", raw_tags) if t.strip()] or ["全曲"]

    return {
        "id": song_id,
        "group": "NMIXX",
        "song": title,
        "album": meta.get("album") or "個人全曲課本",
        "year": year_val,
        "level": meta.get("level") or "全曲練習",
        "difficulty": difficulty,
        "focusTags": focus_tags,
        "isFullSong": True,
        "lines": lines,
    }


def extract_tokens_via_js(korean_lines: list[str]) -> list[str]:
    if not korean_lines:
        return []
    runtime_exe = find_js_runtime()
    js = """
    const fs = require('fs'), vm = require('vm');
    const ctx = { window: {} };
    vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(process.argv[1], 'utf8'), ctx);
    const lines = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
    const out = new Set();
    for (const ln of lines) {
      out.add(ln);
      for (const tok of ctx.window.HangulEngine.applyPronLine(ln).tokens) {
        if (tok.isKo) out.add(tok.koPron || tok.p);
      }
    }
    process.stdout.write(JSON.stringify([...out]));
    """
    tmp_json = SONGBOOK_DIR / "_lines.tmp.json"
    tmp_json.write_text(json.dumps(korean_lines, ensure_ascii=False), encoding="utf-8")
    try:
        res = subprocess.run(
            [str(runtime_exe), "-e", js, str(sa.REPO_ROOT / "js" / "hangul-engine.js"), str(tmp_json)],
            check=True,
            capture_output=True,
            text=True,
            encoding="utf-8",
        )
        return json.loads(res.stdout)
    finally:
        if tmp_json.exists():
            tmp_json.unlink()


def main(argv: list[str] | None = None) -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    parser = argparse.ArgumentParser(description="Build local full-song NMIXX pack and optional Supertonic 3 MP3s.")
    parser.add_argument("--skip-tts", action="store_true", help="Skip Supertonic 3 MP3 synthesis (fast dry-run or text-only).")
    args = parser.parse_args(argv)

    ensure_local_readme()
    txt_files = sorted(p for p in SONGBOOK_DIR.glob("*.txt") if not p.name.startswith("_"))
    if not txt_files:
        print(f"No .txt songs found in {SONGBOOK_DIR}. Drop <song>.txt files there and re-run.")
        return 0

    songs: list[dict] = []
    korean_lines: list[str] = []
    for txt in txt_files:
        parsed = parse_txt_song_file(txt)
        if not parsed:
            print(f"Skipped empty song file: {txt.name}")
            continue
        songs.append(parsed)
        for ln in parsed["lines"]:
            if sa.HANGUL_RE.search(ln["han"]):
                korean_lines.append(ln["han"])

    if not songs:
        print("No valid song lines found in local-songbooks/*.txt.")
        return 0

    songs_pack_path = SONGBOOK_DIR / "songs-pack.js"
    songs_pack_path.write_text(
        "self.HANGUL_LOCAL_SONGS = " + json.dumps(songs, ensure_ascii=False, separators=(",", ":")) + ";\n",
        encoding="utf-8",
    )
    print(f"Written {songs_pack_path} ({len(songs)} full songs)")

    public_manifest = sa.read_manifest(sa.REPO_ROOT / "audio" / "manifest.js")
    public_texts = set(public_manifest.get("texts", {}).keys())
    all_targets = [t for t in extract_tokens_via_js(korean_lines) if t not in public_texts]

    short_targets = [t for t in all_targets if sa.is_short_clip(t)]
    long_targets = [t for t in all_targets if not sa.is_short_clip(t)]
    print(f"Personal songbook targets not in public manifest: {len(short_targets)} short + {len(long_targets)} long")

    audio_root = SONGBOOK_DIR / "audio"
    if not args.skip_tts:
        sa.sync_voices_to_dir(short_targets, long_targets, audio_root, progress_label="personal")
    else:
        print("Skipped Supertonic 3 synthesis (--skip-tts); registering only existing local MP3s.")

    text_map: dict[str, dict[str, str]] = {}
    for t in all_targets:
        tid = sa.audio_id(t)
        voice_paths = {vid: f"local-songbooks/audio/{vid}/{tid}.mp3" for vid in sa.VOICES}
        if all((SONGBOOK_DIR.parent / rel).exists() and (SONGBOOK_DIR.parent / rel).stat().st_size > 1000 for rel in voice_paths.values()):
            text_map[t] = voice_paths

    manifest_path = SONGBOOK_DIR / "manifest.js"
    manifest_path.write_text(
        "self.HANGUL_LOCAL_AUDIO = " + json.dumps({"texts": text_map}, ensure_ascii=False, separators=(",", ":")) + ";\n",
        encoding="utf-8",
    )
    print(f"Written {manifest_path} ({len(text_map)} local texts × 3 voices)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
