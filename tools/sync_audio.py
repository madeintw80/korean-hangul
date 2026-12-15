"""한글 Studio v4.0.0 — 固定教材語音同步工具（Supertonic 3）

用途：
1. 呼叫 tools/extract_audio_texts.mjs 反推出所有可點擊韓文教材與 NMIXX 歌詞。
2. 清理已移除的舊團（aespa / ITZY）孤兒 MP3，避免 repo 殘留無用音檔。
3. 針對缺少音檔的文字，以 Sarah(F1) / Olivia(F4) / Emily(F5) 三聲線補齊 MP3：
   - 單詞或短音（無空白且韓文字 ≤ 6）一律放入韓文語境前導句後裁切，防止音色漂移。
   - 完整歌詞句子以自然語速直接合成並修剪前後靜音。
4. 更新 audio/manifest.js 並檢查所有檔案 > 1000 bytes。
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import subprocess
import sys
from pathlib import Path

# 讓 Python 直接使用本機已準備好的 Supertonic 3 套件（不污染專案目錄）
SUPERTONIC_PYDEPS = Path(r"C:\Users\User\Documents\Codex\2026-07-15\new-chat-3\work\supertonic-pydeps")
MODEL_DIR = Path(r"C:\Users\User\Documents\Codex\2026-07-15\new-chat-3\work\supertonic-model")
NODE_EXE = Path(r"C:\Users\User\AppData\Local\cursor-agent\versions\2026.12.14-b001b4d\node.exe")

if str(SUPERTONIC_PYDEPS) not in sys.path:
    sys.path.insert(0, str(SUPERTONIC_PYDEPS))

import numpy as np
import soundfile as sf
from supertonic import TTS

REPO_ROOT = Path(__file__).resolve().parent.parent
VOICES = {
    "sarah": {"model": "F1", "label": "Sarah", "tone": "沉穩放鬆"},
    "olivia": {"model": "F4", "label": "Olivia", "tone": "清楚自信"},
    "emily": {"model": "F5", "label": "Emily", "tone": "柔和輕聲"},
}
CONTEXT_PREFIXES = (
    "천천히 따라 말해 보세요.\n\n",
    "천천히 따라 말해 보세요.......... ",
    "천천히 따라 말해 보세요... ",
)
BATCH_SIZE = 8
HANGUL_RE = re.compile(r"[가-힣]")


def audio_id(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()[:16]


def is_short_clip(text: str) -> bool:
    """無空白且韓文字數 <= 6 的短詞／單音節，必須走語境化裁切防音色漂移。"""
    stripped = text.strip()
    if " " in stripped:
        return False
    hangul_count = len(HANGUL_RE.findall(stripped))
    return 0 < hangul_count <= 6


def trim_silence(wave: np.ndarray, sample_rate: int) -> np.ndarray:
    mono = np.asarray(wave, dtype=np.float32).reshape(-1)
    if mono.size == 0:
        raise ValueError("Empty waveform")
    peak = float(np.max(np.abs(mono)))
    if peak <= 0:
        raise ValueError("Silent waveform")
    threshold = max(0.0008, peak * 0.008)
    active = np.flatnonzero(np.abs(mono) >= threshold)
    if active.size == 0:
        return mono
    lead = int(sample_rate * 0.10)
    tail = int(sample_rate * 0.14)
    start = max(0, int(active[0]) - lead)
    end = min(mono.size, int(active[-1]) + tail + 1)
    return mono[start:end]


def speech_segments(wave: np.ndarray, sample_rate: int) -> list[tuple[int, int]]:
    mono = np.asarray(wave, dtype=np.float32).reshape(-1)
    frame = max(1, int(sample_rate * 0.01))
    padded = np.pad(np.abs(mono), (0, (-mono.size) % frame))
    energy = padded.reshape(-1, frame).mean(axis=1)
    threshold = max(0.0005, float(energy.max()) * 0.015)
    active = energy >= threshold

    # 合併字詞內部極短停頓，保留雙換行產生的句間長停頓
    max_gap = int(0.16 / 0.01)
    active_indexes = np.flatnonzero(active)
    for left, right in zip(active_indexes, active_indexes[1:]):
        if 1 < right - left <= max_gap:
            active[left : right + 1] = True

    changes = np.diff(np.pad(active.astype(np.int8), (1, 1)))
    starts = np.flatnonzero(changes == 1)
    ends = np.flatnonzero(changes == -1)
    return [
        (int(start * frame), min(mono.size, int(end * frame)))
        for start, end in zip(starts, ends)
    ]


def crop_batch_targets(wave: np.ndarray, sample_rate: int, texts: list[str]) -> list[np.ndarray]:
    mono = np.asarray(wave, dtype=np.float32).reshape(-1)
    segments = speech_segments(mono, sample_rate)
    if len(segments) != len(texts) + 1:
        raise ValueError(f"expected {len(texts) + 1} speech segments, got {len(segments)}")

    targets: list[np.ndarray] = []
    for text, (start, end) in zip(texts, segments[1:]):
        start = max(0, start - int(sample_rate * 0.025))
        end = min(mono.size, end + int(sample_rate * 0.14))
        target = mono[start:end]
        seconds = target.size / sample_rate
        if seconds < 0.14 or seconds > 3.20:
            raise ValueError(f"unexpected cropped duration {seconds:.3f}s: {text}")
        targets.append(target)
    return targets


def crop_context_target(wave: np.ndarray, sample_rate: int, text: str) -> np.ndarray:
    mono = np.asarray(wave, dtype=np.float32).reshape(-1)
    if mono.size == 0:
        raise ValueError(f"empty waveform: {text}")
    frame = max(1, int(sample_rate * 0.01))
    padded = np.pad(np.abs(mono), (0, (-mono.size) % frame))
    energy = padded.reshape(-1, frame).mean(axis=1)
    threshold = max(0.0005, float(energy.max()) * 0.015)
    active = energy >= threshold
    active_indexes = np.flatnonzero(active)
    if active_indexes.size == 0:
        raise ValueError(f"silent waveform: {text}")

    inactive = ~active
    changes = np.diff(np.pad(inactive.astype(np.int8), (1, 1)))
    gap_starts = np.flatnonzero(changes == 1)
    gap_ends = np.flatnonzero(changes == -1)
    last_active = int(active_indexes[-1])
    minimum_gap = int(0.10 / 0.01)
    minimum_target = int(0.12 / 0.01)
    candidates = [
        (int(start), int(end))
        for start, end in zip(gap_starts, gap_ends)
        if end - start >= minimum_gap
        and start > int(active_indexes[0]) + int(0.70 / 0.01)
        and last_active - end >= minimum_target
    ]
    if not candidates:
        raise ValueError(f"context separator not found: {text}")

    _gap_start, gap_end = candidates[-1]
    start_sample = max(0, gap_end * frame - int(sample_rate * 0.025))
    end_sample = min(mono.size, (last_active + 1) * frame + int(sample_rate * 0.14))
    target = mono[start_sample:end_sample]
    seconds = target.size / sample_rate
    if seconds < 0.14 or seconds > 3.20:
        raise ValueError(f"unexpected cropped duration {seconds:.3f}s: {text}")
    return target


def write_mp3(out_path: Path, samples: np.ndarray, sample_rate: int) -> None:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = out_path.with_suffix(".sync.tmp")
    sf.write(tmp_path, samples, sample_rate, format="MP3", subtype="MPEG_LAYER_III")
    if tmp_path.stat().st_size <= 1000:
        raise ValueError(f"generated MP3 too small: {tmp_path}")
    os.replace(tmp_path, out_path)


def load_plan() -> dict:
    completed = subprocess.run(
        [str(NODE_EXE), str(REPO_ROOT / "tools" / "extract_audio_texts.mjs")],
        check=True,
        capture_output=True,
        text=True,
        encoding="utf-8",
    )
    return json.loads(completed.stdout)


def read_manifest(path: Path) -> dict:
    if not path.exists():
        return {"contextualShortTexts": []}
    source = path.read_text(encoding="utf-8")
    prefix = "self.HANGUL_AUDIO = "
    if not source.startswith(prefix):
        raise ValueError("unexpected manifest prefix")
    return json.loads(source[len(prefix) :].rstrip().removesuffix(";"))


def sync_voices_to_dir(
    short_texts: list[str],
    long_texts: list[str],
    out_audio_root: Path,
    progress_label: str = "sync",
) -> None:
    """用 Supertonic 3 為三套聲線補齊缺少的短音（語境裁切）與長句（自然合成）MP3。"""
    if not short_texts and not long_texts:
        return
    tts = TTS(model_dir=MODEL_DIR, auto_download=True)
    for voice_id, cfg in VOICES.items():
        style = tts.get_voice_style(cfg["model"])
        vdir = out_audio_root / voice_id
        for start in range(0, len(short_texts), BATCH_SIZE):
            batch = [
                t for t in short_texts[start : start + BATCH_SIZE]
                if not (vdir / f"{audio_id(t)}.mp3").exists()
            ]
            if not batch:
                continue
            prompt = CONTEXT_PREFIXES[0] + "\n\n".join(batch)
            wave, _ = tts.synthesize(prompt, voice_style=style, total_steps=8, speed=1.0, lang="ko")
            try:
                targets = crop_batch_targets(wave, tts.sample_rate, batch)
            except ValueError:
                targets = []
                for t in batch:
                    target = None
                    for prefix in CONTEXT_PREFIXES:
                        w, _ = tts.synthesize(prefix + t, voice_style=style, total_steps=8, speed=1.0, lang="ko")
                        try:
                            target = crop_context_target(w, tts.sample_rate, t)
                            break
                        except ValueError:
                            continue
                    if target is None:
                        w, _ = tts.synthesize(t, voice_style=style, total_steps=8, speed=1.0, lang="ko")
                        target = trim_silence(w, tts.sample_rate)
                    targets.append(target)
            for t, samples in zip(batch, targets):
                write_mp3(vdir / f"{audio_id(t)}.mp3", samples, tts.sample_rate)
        print(f"[{progress_label}] {voice_id}: short clips ready ({len(short_texts)})", flush=True)

        for t in long_texts:
            out_path = vdir / f"{audio_id(t)}.mp3"
            if out_path.exists():
                continue
            wave, _ = tts.synthesize(t, voice_style=style, total_steps=8, speed=1.0, lang="ko")
            write_mp3(out_path, trim_silence(wave, tts.sample_rate), tts.sample_rate)
        print(f"[{progress_label}] {voice_id}: long lines ready ({len(long_texts)})", flush=True)


def main() -> None:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    plan = load_plan()
    all_texts: list[str] = plan["allTexts"]
    core_set = set(plan["coreTexts"])
    manifest_path = REPO_ROOT / "audio" / "manifest.js"
    old_manifest = read_manifest(manifest_path)
    old_contextual = set(old_manifest.get("contextualShortTexts", []))

    needed_short: list[str] = []
    needed_long: list[str] = []
    contextual_all: list[str] = []

    for text in all_texts:
        tid = audio_id(text)
        missing_any = any(not (REPO_ROOT / "audio" / vid / f"{tid}.mp3").exists() for vid in VOICES)
        short_flag = (text in old_contextual) or is_short_clip(text)
        if short_flag:
            contextual_all.append(text)
        if missing_any:
            if short_flag:
                needed_short.append(text)
            else:
                needed_long.append(text)

    print(
        f"Plan v{plan['version']}: {len(all_texts)} texts ({len(core_set)} core) | "
        f"Missing: {len(needed_short)} short + {len(needed_long)} long",
        flush=True,
    )

    sync_voices_to_dir(needed_short, needed_long, REPO_ROOT / "audio", progress_label="main")

    # 建置最新 manifest 並刪除已淘汰的孤兒音檔（如舊團 aespa / ITZY）
    kept_rel_paths: set[str] = set()
    text_map: dict[str, dict[str, str]] = {}
    files: list[str] = []
    core_files: list[str] = []

    for text in all_texts:
        tid = audio_id(text)
        voice_paths = {}
        for voice_id in VOICES:
            rel_path = f"audio/{voice_id}/{tid}.mp3"
            full_path = REPO_ROOT / rel_path
            if not full_path.exists() or full_path.stat().st_size <= 1000:
                raise FileNotFoundError(f"Missing or invalid audio file: {rel_path} ({text})")
            voice_paths[voice_id] = rel_path
            files.append(rel_path)
            kept_rel_paths.add(rel_path)
            if text in core_set:
                core_files.append(rel_path)
        text_map[text] = voice_paths

    pruned = 0
    for voice_id in VOICES:
        vdir = REPO_ROOT / "audio" / voice_id
        for mp3 in vdir.glob("*.mp3"):
            rel = f"audio/{voice_id}/{mp3.name}"
            if rel not in kept_rel_paths:
                mp3.unlink()
                pruned += 1

    manifest = {
        "version": plan["version"],
        "defaultVoice": "sarah",
        "previewText": plan["previewText"],
        "voices": {vid: {"label": cfg["label"], "tone": cfg["tone"]} for vid, cfg in VOICES.items()},
        "texts": text_map,
        "files": files,
        "coreFiles": core_files,
        "contextualShortTexts": contextual_all,
    }
    manifest_js = "self.HANGUL_AUDIO = " + json.dumps(manifest, ensure_ascii=False, separators=(",", ":")) + ";\n"
    manifest_path.write_text(manifest_js, encoding="utf-8")
    print(
        f"SYNC COMPLETE: {len(all_texts)} texts × 3 = {len(files)} MP3s | "
        f"core={len(core_files)} | contextual={len(contextual_all)} | pruned={pruned}",
        flush=True,
    )


if __name__ == "__main__":
    main()
