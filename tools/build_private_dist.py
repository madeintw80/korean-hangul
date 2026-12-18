"""한글 Studio — 私人部署建置腳本（打包乾淨 dist/ 供 Cloudflare Pages Direct Upload）

功能：
1. 若存在 local-songbooks/*.txt（未傳 --no-local），先呼叫 build_personal_songbook.py 產出全曲與三女聲 MP3。
2. 清空重建 dist/，僅複製執行期必要靜態檔（絕不包含 .git、測試檔、tools、.md、原始 .txt）。
3. 若有本機歌詞包（songs-pack.js / manifest.js），複製進 dist/local-songbooks/，計算 build hash，
   自動注入 dist/index.html 並同步更新 dist/js/version.js 與 dist/sw.js 快取版本與離線清單。
4. 檢查 Cloudflare Pages Direct Upload 免費上限（< 20,000 檔、單檔 < 25 MiB）。
"""
from __future__ import annotations

import argparse
import hashlib
import re
import shutil
import subprocess
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
DIST_DIR = REPO_ROOT / "dist"
LOCAL_DIR = REPO_ROOT / "local-songbooks"
CF_MAX_FILES = 20000
CF_MAX_FILE_BYTES = 25 * 1024 * 1024


def read_app_version() -> str:
    txt = (REPO_ROOT / "js" / "version.js").read_text(encoding="utf-8")
    m = re.search(r"HANGUL_VERSION\s*=\s*'([^']+)'", txt)
    if not m:
        raise ValueError("無法從 js/version.js 讀取 HANGUL_VERSION")
    return m.group(1)


def copy_glob(src_dir: Path, pattern: str, dst_dir: Path) -> int:
    dst_dir.mkdir(parents=True, exist_ok=True)
    count = 0
    for item in sorted(src_dir.glob(pattern)):
        if item.is_file():
            shutil.copy2(item, dst_dir / item.name)
            count += 1
    return count


def compute_local_hash(files: list[Path]) -> str:
    h = hashlib.sha256()
    for path in files:
        if path.exists():
            h.update(path.name.encode("utf-8"))
            h.update(path.read_bytes())
    return h.hexdigest()[:8]


def main(argv: list[str] | None = None) -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    parser = argparse.ArgumentParser(description="Build clean static dist/ directory for Cloudflare Pages Direct Upload.")
    parser.add_argument("--skip-tts", action="store_true", help="Pass --skip-tts to build_personal_songbook.py.")
    parser.add_argument("--no-local", action="store_true", help="Exclude local-songbooks/ from dist/ build.")
    args = parser.parse_args(argv)

    # 1. 若有本機歌詞 .txt 且未停用 local，先產生/同步本機全曲包
    local_txts = sorted(p for p in LOCAL_DIR.glob("*.txt") if not p.name.startswith("_")) if LOCAL_DIR.exists() else []
    if not args.no_local and local_txts:
        cmd = [sys.executable, str(REPO_ROOT / "tools" / "build_personal_songbook.py")]
        if args.skip_tts:
            cmd.append("--skip-tts")
        subprocess.run(cmd, check=True)

    # 2. 重建乾淨 dist/
    if DIST_DIR.exists():
        shutil.rmtree(DIST_DIR)
    DIST_DIR.mkdir(parents=True, exist_ok=True)

    for fname in ("index.html", "style.css", "manifest.json", "sw.js"):
        shutil.copy2(REPO_ROOT / fname, DIST_DIR / fname)

    copy_glob(REPO_ROOT / "js", "*.js", DIST_DIR / "js")
    copy_glob(REPO_ROOT / "icons", "*.png", DIST_DIR / "icons")

    shutil.copy2(REPO_ROOT / "audio" / "manifest.js", DIST_DIR / "audio" / "manifest.js") if (DIST_DIR / "audio").mkdir(parents=True, exist_ok=True) or True else None
    for voice in ("sarah", "olivia", "emily"):
        copy_glob(REPO_ROOT / "audio" / voice, "*.mp3", DIST_DIR / "audio" / voice)

    # 3. 嵌入 local-songbooks（僅打包編譯後 JS 與 MP3，絕不複製原始 .txt / .md）
    version = read_app_version()
    local_js_sources: list[Path] = []
    if not args.no_local and LOCAL_DIR.exists():
        for name in ("manifest.js", "songs-pack.js"):
            p = LOCAL_DIR / name
            if p.exists():
                local_js_sources.append(p)

    if local_js_sources:
        dist_local = DIST_DIR / "local-songbooks"
        dist_local.mkdir(parents=True, exist_ok=True)
        for src in local_js_sources:
            shutil.copy2(src, dist_local / src.name)
        for voice in ("sarah", "olivia", "emily"):
            vdir = LOCAL_DIR / "audio" / voice
            if vdir.exists():
                copy_glob(vdir, "*.mp3", dist_local / "audio" / voice)

        build_hash = compute_local_hash(local_js_sources)
        tagged_ver = f"{version}-{build_hash}"
        cache_name = f"hangul-v{tagged_ver}"

        # 在 dist/index.html 的 audio/manifest.js 之後自動插入 local-songbooks scripts
        dist_index = DIST_DIR / "index.html"
        index_txt = dist_index.read_text(encoding="utf-8")
        anchor = f'<script src="audio/manifest.js?v={version}"></script>'
        if anchor not in index_txt:
            raise RuntimeError(f"在 index.html 找不到錨點：{anchor}")
        injected = "\n".join(
            f'<script src="local-songbooks/{src.name}?v={tagged_ver}"></script>' for src in local_js_sources
        )
        dist_index.write_text(index_txt.replace(anchor, f"{anchor}\n{injected}", 1), encoding="utf-8")

        # 同步更新 dist/js/version.js 與 dist/sw.js 快取名稱及離線清單
        dist_ver = DIST_DIR / "js" / "version.js"
        ver_txt = dist_ver.read_text(encoding="utf-8")
        ver_txt = ver_txt.replace(f"'hangul-v{version}'", f"'{cache_name}'")
        dist_ver.write_text(ver_txt, encoding="utf-8")

        dist_sw = DIST_DIR / "sw.js"
        sw_txt = dist_sw.read_text(encoding="utf-8")
        sw_txt = sw_txt.replace(f"'hangul-v{version}'", f"'{cache_name}'")
        extra_assets = "".join(f"\n  './local-songbooks/{src.name}?v={tagged_ver}'," for src in local_js_sources)
        sw_txt = sw_txt.replace("  `./audio/manifest.js?v=${V}`,", f"  `./audio/manifest.js?v=${{V}}`,{extra_assets}", 1)
        dist_sw.write_text(sw_txt, encoding="utf-8")
        print(f"Embedded {len(local_js_sources)} local packs into dist/ (cache={cache_name})")

    # 4. 檢查 Cloudflare Pages Direct Upload 限制
    all_files = [p for p in DIST_DIR.rglob("*") if p.is_file()]
    total_bytes = sum(p.stat().st_size for p in all_files)
    max_file = max(all_files, key=lambda p: p.stat().st_size)
    max_bytes = max_file.stat().st_size

    if len(all_files) >= CF_MAX_FILES:
        raise RuntimeError(f"dist/ 檔案數 {len(all_files)} 超出 Cloudflare Pages 上限 {CF_MAX_FILES}")
    if max_bytes >= CF_MAX_FILE_BYTES:
        raise RuntimeError(f"單檔過大 {max_file.name}: {max_bytes} bytes >= {CF_MAX_FILE_BYTES}")

    print(
        f"dist built cleanly: {len(all_files)} files, {total_bytes / (1024 * 1024):.2f} MB "
        f"(max file={max_bytes / 1024:.1f} KB | CF Pages limit: {CF_MAX_FILES} files / 25 MiB)"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
