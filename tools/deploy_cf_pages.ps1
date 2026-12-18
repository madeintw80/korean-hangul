﻿param(
    [string]$ProjectName = 'korean-hangul-private',
    [switch]$SkipBuild,
    [switch]$SkipTts
)

$ErrorActionPreference = 'Stop'
$RepoRoot = Split-Path -Parent $PSScriptRoot
Push-Location $RepoRoot

try {
    if (-not (Get-Command bunx -ErrorAction SilentlyContinue)) {
        Write-Error '找不到 bunx，請先確認 Bun 已安裝並在 PATH 中。'
        exit 1
    }

    if (-not $SkipBuild) {
        Write-Host '== 1. 建置私有 dist/ 與本機歌詞語音包 ==' -ForegroundColor Cyan
        $pyArgs = @((Join-Path $RepoRoot 'tools\build_private_dist.py'))
        if ($SkipTts) { $pyArgs += '--skip-tts' }
        & python @pyArgs
        if ($LASTEXITCODE -ne 0) {
            Write-Error '建置 dist/ 失敗，已中止部署。'
            exit $LASTEXITCODE
        }
    }

    Write-Host "== 2. 使用 Cloudflare Wrangler 直傳 dist/ 至 Pages 專案：$ProjectName ==" -ForegroundColor Cyan
    & bunx wrangler pages deploy (Join-Path $RepoRoot 'dist') --project-name $ProjectName
    if ($LASTEXITCODE -ne 0) {
        Write-Warning '若尚未登入 Cloudflare，請先執行：bunx wrangler login'
        exit $LASTEXITCODE
    }

    Write-Host '✅ 部署完成！記得在 Cloudflare Zero Trust Dashboard 為這個網域設定 Cloudflare Access Email 白名單。' -ForegroundColor Green
} finally {
    Pop-Location
}
