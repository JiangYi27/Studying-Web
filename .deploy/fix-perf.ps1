$ErrorActionPreference='Stop'
$css='D:\Studying Web\frontend\src\pages\login\login.css'
$c=[System.IO.File]::ReadAllText($css)

# 1) video preload 策略：就绪前用静态帧，减少首屏下载
$old='.login-hero-video {'
$new='.login-hero-video { visibility: hidden; '
if($c.Contains('.login-hero-video.active') -and -not $c.Contains('visibility')){$c=$c.Replace('.login-hero-video.active { opacity: 1; }','.login-hero-video.active { opacity: 1; visibility: visible; }')}
[System.IO.File]::WriteAllText($css,$c,(New-Object System.Text.UTF8Encoding($false)))
Write-Output 'css video visibility updated'
