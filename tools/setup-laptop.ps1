<#
Set up the Merry Frames video worker on a Windows laptop, in one go (docs/app-plan.md, "Any laptop").
Everything it installs is free. Safe to run again: steps already done are skipped.

A studio's own laptop: nothing to do by hand here. The app's More -> Laptops -> "Set up this laptop" gives a setup file
that fetches the worker (web/public/worker/install.ps1) and runs this script with -Tenant and -Email.

A portal laptop:
  1. Get this project:  git clone https://github.com/amalvanathaiyan/merry-farms-youtube   (private: sign in when asked)
  2. In the project folder:  powershell -ExecutionPolicy Bypass -File tools\setup-laptop.ps1
     (add -NoWorker to install the tools only, without setting up and starting the worker)

It installs Python, Node.js and Git with winget if missing, then into resources\ (not in git): ffmpeg, a Python
with faster-whisper and edge-tts, and puppeteer-core for the animations. Then it sets up the worker for this laptop,
makes it start at every sign-in and starts it.

Before a portal laptop can see clips: Google Drive for desktop, signed in as the Merry Farms account
(docs/setup-google-drive.md). A studio's own laptop uses the studio's own Google Drive, or none. Optional, for automatic Claude: Claude Code, signed in (https://claude.com/claude-code).
#>
param([switch]$NoWorker, [string]$Name = $env:COMPUTERNAME, [string]$Tenant = "", [string]$FamilyId = "", [string]$Email = "", [string]$ClipsDir = "")
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$Res = Join-Path $Root "resources"
function Step($text) { Write-Host "`n== $text" -ForegroundColor Green }
function Have($cmd) { [bool](Get-Command $cmd -ErrorAction SilentlyContinue) }
function Refresh-Path { $env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User") }

Step "Programs (winget)"
$programs = @(@{cmd = "py"; id = "Python.Python.3.12"})
if (-not $Tenant) { $programs += @(@{cmd = "git"; id = "Git.Git"}, @{cmd = "node"; id = "OpenJS.NodeJS.LTS"}) }  # the portal's art tools
foreach ($p in $programs) {
    if (Have $p.cmd) { Write-Host "$($p.cmd): already installed" }
    else { winget install --id $p.id -e --accept-source-agreements --accept-package-agreements; Refresh-Path }
}

Step "ffmpeg"
$ff = Join-Path $Res "ffmpeg"
if (Test-Path (Join-Path $ff "ffmpeg.exe")) { Write-Host "already there" }
else {
    New-Item -ItemType Directory -Force $ff | Out-Null
    $zip = Join-Path $env:TEMP "ffmpeg-mf.zip"
    $url = "https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-n8.1-latest-win64-gpl-8.1.zip"
    Invoke-WebRequest $url -OutFile $zip
    $tmp = Join-Path $env:TEMP "ffmpeg-mf"
    Expand-Archive $zip $tmp -Force
    Get-ChildItem $tmp -Recurse -Filter *.exe | Where-Object { $_.Directory.Name -eq "bin" } | Copy-Item -Destination $ff
    Remove-Item $zip, $tmp -Recurse -Force
}

Step "Python tools"
$py = Join-Path $Res "python\Scripts\python.exe"
if (-not (Test-Path $py)) { py -3 -m venv (Join-Path $Res "python") }
& $py -m pip install --disable-pip-version-check -q -r (Join-Path $PSScriptRoot "requirements.txt")
Write-Host "ok"

Step "Animation helper (puppeteer-core)"
$node = Join-Path $Res "node"
if ($Tenant) { Write-Host "not needed on a studio's laptop" }
elseif (Test-Path (Join-Path $node "node_modules\puppeteer-core")) { Write-Host "already there" }
else {
    New-Item -ItemType Directory -Force $node | Out-Null
    Push-Location $node
    npm init -y | Out-Null
    npm install puppeteer-core@23.11.1
    Pop-Location
}

Step "Channel sounds (made from scratch, for the openings and endings)"
& $py (Join-Path $PSScriptRoot "sounds.py")

if ($NoWorker) { Step "Done (tools only)"; exit 0 }

Step "Worker for '$Name'"
if (-not $env:MF_WORKER_PASSWORD) {
    if ($Tenant) { Write-Host "Sign in the laptop to your studio (the password you use in the app):" }
    else { Write-Host "Sign in the worker to Supabase (password of merryfarms4u+worker@gmail.com, from the password manager):" }
}
$extra = @()
if ($ClipsDir) { $extra += @("--clips-dir", $ClipsDir) }
if ($Tenant) { $extra += @("--tenant", $Tenant) }    # a studio's own laptop (docs/channel-onboarding-plan.md)
if ($FamilyId) { $extra += @("--family-id", $FamilyId) }
if ($Email) { $extra += @("--email", $Email) }
& $py (Join-Path $PSScriptRoot "worker.py") setup --name $Name @extra
& $py (Join-Path $PSScriptRoot "worker.py") install
Write-Host "The worker is running and will start at every sign-in. Log: $env:LOCALAPPDATA\MerryFarmsWorker\worker.log"
if (-not (Have "claude")) { Write-Host "Claude Code is not installed: suggestions from this laptop will use the manual (copy) way." -ForegroundColor Yellow }
Step "Done"
