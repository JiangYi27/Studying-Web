$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$pool = (Get-Content (Join-Path $PSScriptRoot 'charpool.txt') -Raw).Trim()
$enc = [uri]::EscapeDataString($pool)
$out = Join-Path $root 'public\fonts'
New-Item -ItemType Directory -Force -Path $out | Out-Null

$hdr = @{
  'User-Agent' = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36'
  'Accept' = 'text/css,*/*;q=0.1'
}

$blocks = New-Object System.Collections.Generic.List[string]

function Get-FontAttr($block, $rx) {
  $m = [regex]::Match($block, $rx)
  if ($m.Success) { return $m.Groups[1].Value }
  return ''
}

# ---------- Noto Serif SC：text 子集（每字重单个 woff2） ----------
foreach ($w in 500,600,700,900) {
  $url = "https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@$w&text=$enc&display=swap"
  $css = (Invoke-WebRequest -Uri $url -UseBasicParsing -Headers $hdr -TimeoutSec 40).Content
  $m = [regex]::Match($css, '@font-face\s*\{[^}]*\}')
  $block = $m.Value
  $fontUrl = Get-FontAttr $block 'url\(([^)]+)\)'
  $uni = Get-FontAttr $block 'unicode-range:\s*([^;]+)'
  $fname = "NotoSerifSC-$w.woff2"
  Invoke-WebRequest -Uri $fontUrl -UseBasicParsing -Headers $hdr -OutFile (Join-Path $out $fname) -TimeoutSec 120
  $size = (Get-Item (Join-Path $out $fname)).Length
  Write-Output "OK NotoSerifSC-$w ($size B)"
  $local = "@font-face {`n  font-family: 'Noto Serif SC';`n  font-style: normal;`n  font-weight: $w;`n  font-display: swap;`n  src: url('./$fname') format('woff2');`n  unicode-range: $uni;`n}"
  $blocks.Add($local)
}

# ---------- Instrument Serif：拉丁全量（regular + italic，可能多子集） ----------
$css2 = (Invoke-WebRequest -Uri 'https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&display=swap' -UseBasicParsing -Headers $hdr -TimeoutSec 40).Content
$i = 0
foreach ($m in [regex]::Matches($css2, '@font-face\s*\{[^}]*\}')) {
  $block = $m.Value
  $fontUrl = Get-FontAttr $block 'url\(([^)]+)\)'
  $uni = Get-FontAttr $block 'unicode-range:\s*([^;]+)'
  $wgt = Get-FontAttr $block 'font-weight:\s*([^;]+)'
  $sty = Get-FontAttr $block 'font-style:\s*([^;]+)'
  $fname = "InstrumentSerif-$sty-$i.woff2"
  Invoke-WebRequest -Uri $fontUrl -UseBasicParsing -Headers $hdr -OutFile (Join-Path $out $fname) -TimeoutSec 120
  $size = (Get-Item (Join-Path $out $fname)).Length
  Write-Output "OK InstrumentSerif ($sty/$wgt) ($size B)"
  $local = "@font-face {`n  font-family: 'Instrument Serif';`n  font-style: $sty;`n  font-weight: $wgt;`n  font-display: swap;`n  src: url('./$fname') format('woff2');`n  unicode-range: $uni;`n}"
  $blocks.Add($local)
  $i++
}

$header = "/* 自托管字体：替代 index.html 的外部 Google Fonts 链接 */`n/* Noto Serif SC 为登录页汉字 text 子集；Instrument Serif 为拉丁全量 */`n"
Set-Content -Path (Join-Path $out 'fonts.css') -Value ($header + ($blocks -join "`n`n") + "`n") -Encoding UTF8
Write-Output "DONE total blocks=$($blocks.Count) -> public/fonts/fonts.css"