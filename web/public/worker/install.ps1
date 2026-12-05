<#
Merry Frames Studio: set up a studio's own laptop, in one go. Started by the setup file from the app (More -> Laptops
-> Set up this laptop), which passes the studio, the login and the clips folder. Safe to run again (it updates the
worker and skips what is already done).

  1. Signs in to the studio with a one-time pairing code (in the setup file, or typed: More -> Laptops shows it),
     which gives this laptop its own login; or, without a code, with the app password (kept locked on this laptop).
  2. Fetches the worker into %LOCALAPPDATA%\MerryFramesStudio\app.
  3. Google Drive (if chosen): installs Google Drive for desktop, waits for the sign-in, makes the clips folder.
     Without Drive: the clips folder is Videos\<folder> on this laptop.
  4. Installs the free tools (Python, ffmpeg ...) and starts the worker at every Windows sign-in.
#>
param(
    [Parameter(Mandatory = $true)][string]$App,
    [Parameter(Mandatory = $true)][string]$Tenant,
    [string]$Email = "",
    [string]$Code = "",
    [Parameter(Mandatory = $true)][string]$SbUrl,
    [Parameter(Mandatory = $true)][string]$SbKey,
    [string]$Folder = "Merry Frames Clips",
    [string]$Studio = "",
    [int]$Drive = 0,
    [int]$Voice = 0
)
$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$ProgressPreference = "SilentlyContinue"  # much faster downloads in Windows PowerShell
function Step($text) { Write-Host "`n== $text" -ForegroundColor Green }
function Say($text) { Write-Host $text }
function Fail($text) { Write-Host "`n$text" -ForegroundColor Red; Read-Host "Press Enter to close"; exit 1 }

Write-Host "Merry Frames Studio - setting up this laptop$(if ($Studio) { " for $Studio" })" -ForegroundColor Cyan
Say "This takes 10 to 20 minutes the first time. Keep the laptop on and online."

Step "1. Sign in to your studio"
$token = $null
$plain = $null
function Redeem([string]$c) {
    # the one-time code gives this laptop its own login (web/supabase/2026-12-06-laptop-pairing.sql)
    try {
        return Invoke-RestMethod -Method Post -Uri "$SbUrl/rest/v1/rpc/redeem_pairing" -Headers @{ apikey = $SbKey } `
            -ContentType "application/json" -Body (@{ code = $c } | ConvertTo-Json)
    } catch { return $null }
}
$got = $null
if ($Code) { $got = Redeem $Code; if (-not $got) { Say "The code in this setup file has been used or is more than an hour old." } }
for ($try = 1; $try -le 3 -and -not $got; $try++) {
    $typed = Read-Host "Pairing code (in the app: More -> Laptops), or press Enter to use your app password instead"
    if (-not $typed.Trim()) { break }
    $got = Redeem $typed
    if (-not $got) { Write-Host "That code did not work (wrong, used, or more than an hour old). Make a new one in the app." -ForegroundColor Yellow }
}
if ($got -and $got.email) {
    $Email = $got.email
    $plain = $got.password
    try {
        $r = Invoke-RestMethod -Method Post -Uri "$SbUrl/auth/v1/token?grant_type=password" -Headers @{ apikey = $SbKey } `
            -ContentType "application/json" -Body (@{ email = $Email; password = $plain } | ConvertTo-Json)
        $token = $r.access_token
        Say "paired: this laptop has its own login"
    } catch { $plain = $null; Say "Pairing worked but signing in did not; use your app password instead." }
}
if (-not $token -and -not $Email) { $Email = (Read-Host "Your email in the app").Trim() }
for ($try = 1; $try -le 3 -and -not $token; $try++) {
    $secure = Read-Host "Password for $Email (the one you use in the app; not shown)" -AsSecureString
    $plain = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
    try {
        $body = @{ email = $Email; password = $plain } | ConvertTo-Json
        $r = Invoke-RestMethod -Method Post -Uri "$SbUrl/auth/v1/token?grant_type=password" -Headers @{ apikey = $SbKey } `
            -ContentType "application/json" -Body $body
        $token = $r.access_token
    } catch { Write-Host "That password did not work. Try again." -ForegroundColor Yellow }
}
if (-not $token) { Fail "Could not sign in. Check the password in the app (Forgot password), then run the setup file again." }
Say "signed in"

Step "2. Get the worker"
$Home2 = Join-Path $env:LOCALAPPDATA "MerryFramesStudio"
$AppDir = Join-Path $Home2 "app"
$zip = Join-Path $env:TEMP "merry-frames-worker.zip"
try {
    Invoke-WebRequest -UseBasicParsing -Uri "$App/api/worker/code" -Headers @{ authorization = "Bearer $token" } -OutFile $zip
} catch { Fail "Could not download the worker from $App ($($_.Exception.Message)). Check the internet and try again." }
New-Item -ItemType Directory -Force $AppDir | Out-Null
$pidFile = Join-Path $env:LOCALAPPDATA "MerryFarmsWorker\worker.pid"   # written by the running worker (tools/worker.py)
if (Test-Path $pidFile) {
    $was = Get-Process -Id ([int](Get-Content $pidFile)) -ErrorAction SilentlyContinue
    if ($was) { Say "stopping the running worker to update it"; $was | Stop-Process -Force; Start-Sleep -Seconds 2 }
}
Expand-Archive $zip $AppDir -Force   # resources\ (the tools already installed) is kept
Set-Content -Path (Join-Path $AppDir "app-url.txt") -Value $App -Encoding ascii   # where the worker updates itself from
Remove-Item $zip -Force
Say "worker $(Get-Content (Join-Path $AppDir 'worker-version.txt'))"

Step "3. Where your videos go"
$ClipsDir = ""
function Find-MyDrive {
    foreach ($l in [char[]](67..90)) { $p = "$($l):\My Drive"; if (Test-Path $p) { return $p } }
    return $null
}
if ($Drive -eq 1) {
    $gd = @("$env:ProgramFiles\Google\Drive File Stream", "${env:ProgramFiles(x86)}\Google\Drive File Stream") | Where-Object { Test-Path $_ }
    if (-not $gd -and -not (Find-MyDrive)) {
        Say "Installing Google Drive for desktop (free, from Google)..."
        try { winget install --id Google.GoogleDrive -e --accept-source-agreements --accept-package-agreements }
        catch { Say "Could not install it by itself: get it from https://www.google.com/drive/download/ and sign in." }
    }
    $my = Find-MyDrive
    if (-not $my) {
        Write-Host "`nNow sign in to Google Drive (the window or the Drive icon near the clock), with the Google account" -ForegroundColor Yellow
        Write-Host "you will use for your clips. Waiting for it (up to 15 minutes)..." -ForegroundColor Yellow
        $until = (Get-Date).AddMinutes(15)
        while (-not $my -and (Get-Date) -lt $until) { Start-Sleep -Seconds 5; $my = Find-MyDrive }
    }
    if ($my) {
        $ClipsDir = Join-Path $my $Folder
        New-Item -ItemType Directory -Force $ClipsDir | Out-Null
        Say "Clips folder: $ClipsDir"
    } else {
        Say "Google Drive is not signed in yet. The worker finds '$Folder' in My Drive by itself once it is."
    }
} else {
    $ClipsDir = Join-Path ([Environment]::GetFolderPath("MyVideos")) $Folder
    New-Item -ItemType Directory -Force $ClipsDir | Out-Null
    Say "Clips folder: $ClipsDir"
}

Step "4. Install the tools and start the worker"
$env:MF_WORKER_PASSWORD = $plain
try {
    $args2 = @("-NoProfile", "-ExecutionPolicy", "Bypass", "-File", (Join-Path $AppDir "tools\setup-laptop.ps1"),
               "-Tenant", $Tenant, "-Email", $Email, "-Name", $env:COMPUTERNAME)
    if ($Drive -ne 1 -and $ClipsDir) { $args2 += @("-ClipsDir", $ClipsDir) }  # with Drive it is found by name, also later
    & powershell.exe @args2
    if ($LASTEXITCODE -ne 0) { throw "the setup stopped (code $LASTEXITCODE)" }
} catch {
    Remove-Item Env:\MF_WORKER_PASSWORD -ErrorAction SilentlyContinue
    Fail "Setup did not finish: $($_.Exception.Message). Run the setup file again; it carries on where it stopped."
}
Remove-Item Env:\MF_WORKER_PASSWORD -ErrorAction SilentlyContinue
$plain = $null

if ($Voice -eq 1) {
    Step "5. My voice (about 3.5 GB; 30 to 60 minutes)"
    $py = Join-Path $AppDir "resources\python\Scripts\python.exe"
    & $py (Join-Path $AppDir "tools\setup_myvoice.py")
    if ($LASTEXITCODE -ne 0) { Say "My voice did not finish: in the app, My voice -> Install on this laptop tries again." }
}

Write-Host "`n== Done. This laptop now makes your videos." -ForegroundColor Green
Say "It starts by itself whenever you sign in to Windows; in the app, More -> Laptops shows it with a green dot."
Say ""
Say "Where to put your videos:"
Say "  - From your phone: in the app, Clips -> Add clips -> From this phone or laptop (any size)."
if ($Drive -eq 1) { Say "  - Google Drive: into My Drive\$Folder (from the Drive app on your phone too), one folder per day is fine." }
if ($ClipsDir) { Say "  - On this laptop: $ClipsDir" }
Say "  - Or drop them in Videos\Merry Frames Inbox on this laptop: they are filed by the day they were filmed."
Read-Host "`nPress Enter to close"
