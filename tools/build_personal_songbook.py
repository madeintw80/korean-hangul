"""한글 Studio — 個人整首歌詞本本機語音建置腳本（不會進入公開 Git）

用法：
1. 把整首歌詞存成 `local-songbooks/<歌名>.txt`（支援 `[Verse 1]` / `[Chorus]` 標題，
   每行支援 `韓文歌詞 | 中文意思`，或純韓文歌詞）。
2. 執行：`python tools/build_personal_songbook.py`
3. 腳本會用本機 Supertonic 3 為每句與每個逐字 chip 產出 Sarah／Olivia／Emily 三套 MP3，
   存於 `local-songbooks/audio/` 並更新 `local-songbooks/manifest.js`。
4. 開啟 App 時網址加上 `?local=1` 或在「我的整首歌詞課本」按「載入本機歌詞語音包」，即可離線全句＋逐字唸！
"""
from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

# 複用 sync_audio 的 Supertonic 3 裁切與合成引擎，避免重複邏輯
sys.path.insert(0, str(Path(__file__).resolve().parent))
import sync_audio as sa  # noqa: E402

SONGBOOK_DIR = sa.REPO_ROOT / "local-songbooks"


def parse_txt_songs() -> list[str]:
    if not SONGBOOK_DIR.exists():
        return []
    lines: list[str] = []
    for txt in sorted(SONGBOOK_DIR.glob("*.txt")):
        for raw_line in txt.read_text(encoding="utf-8").splitlines():
            s = raw_line.strip()
            if not s or (s.startswith("[") and s.endswith("]")):
                continue
            han = s.split("|", 1)[0].strip()
            if han and sa.HANGUL_RE.search(han):
                lines.append(han)
    return lines


def extract_tokens_via_node(lines: list[str]) -> list[str]:
    if not lines:
        return []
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
    tmp_json.write_text(json.dumps(lines, ensure_ascii=False), encoding="utf-8")
    try:
        res = subprocess.run(
            [str(sa.NODE_EXE), "-e", js, str(sa.REPO_ROOT / "js" / "hangul-engine.js"), str(tmp_json)],
            check=True,
            capture_output=True,
            text=True,
            encoding="utf-8",
        )
        return json.loads(res.stdout)
    finally:
        if tmp_json.exists():
            tmp_json.unlink()


def main() -> None:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    SONGBOOK_DIR.mkdir(parents=True, exist_ok=True)
    lines = parse_txt_songs()
    if not lines:
        print(f"No .txt songs found in {SONGBOOK_DIR}. Drop <song>.txt files there and re-run.")
        return

    public_manifest = sa.read_manifest(sa.REPO_ROOT / "audio" / "manifest.js")
    public_texts = set(public_manifest.get("texts", {}).keys())
    all_targets = [t for t in extract_tokens_via_node(lines) if t not in public_texts]

    short_targets = [t for t in all_targets if sa.is_short_clip(t)]
    long_targets = [t for t in all_targets if not sa.is_short_clip(t)]
    print(f"Personal songbook targets not in public manifest: {len(short_targets)} short + {len(long_targets)} long")

    sa.sync_voices_to_dir(short_targets, long_targets, SONGBOOK_DIR / "audio", progress_label="personal")

    text_map = {}
    for t in all_targets:
        tid = sa.audio_id(t)
        text_map[t] = {vid: f"local-songbooks/audio/{vid}/{tid}.mp3" for vid in sa.VOICES}

    manifest_path = SONGBOOK_DIR / "manifest.js"
    manifest_path.write_text(
        "self.HANGUL_LOCAL_AUDIO = " + json.dumps({"texts": text_map}, ensure_ascii=False, separators=(",", ":")) + ";\n",
        encoding="utf-8",
    )
    print(f"Written {manifest_path} ({len(text_map)} local texts × 3 voices)")


if __name__ == "__main__":
    main()
