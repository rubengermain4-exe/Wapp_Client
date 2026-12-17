param(
    [ValidateSet("sidecar", "release")]
    [string]$Phase = "sidecar"
)

$ErrorActionPreference = "Stop"

function Assert-PeExecutable {
    param([string]$FilePath)
    if (-not (Test-Path -LiteralPath $FilePath)) {
        throw "Missing expected Windows executable: $FilePath"
    }
    $info = Get-Item -LiteralPath $FilePath
    if ($info.Length -lt 102400) {
        throw "Executable looks unexpectedly small ($($info.Length) bytes): $FilePath"
    }
    $bytes = [System.IO.File]::ReadAllBytes($FilePath)
    if ($bytes[0] -ne 0x4D -or $bytes[1] -ne 0x5A) {
        throw "File is not a valid Windows PE executable (missing MZ header): $FilePath"
    }
    Write-Host "[OK] PE executable verified: $FilePath ($([math]::Round($info.Length / 1MB, 2)) MB)"
}

Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class Win32IconCheck {
    [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
    public static extern uint ExtractIconEx(string lpszFile, int nIconIndex, IntPtr[] phiconLarge, IntPtr[] phiconSmall, uint nIcons);
}
"@

function Assert-ExeHasEmbeddedIcon {
    param([string]$FilePath)
    $resolved = (Resolve-Path -LiteralPath $FilePath).Path
    $count = [Win32IconCheck]::ExtractIconEx($resolved, -1, $null, $null, 0)
    if ($count -lt 1) {
        throw "No embedded Windows icon resource found in: $resolved"
    }
    Write-Host "[OK] Embedded icon resource verified ($count icon group(s)): $resolved"
}

if ($Phase -eq "sidecar") {
    $sidecarPath = Resolve-Path "src-tauri\binaries\wapp-backend-x86_64-pc-windows-msvc.exe"
    Assert-PeExecutable -FilePath $sidecarPath

    $tempDataDir = Join-Path $env:TEMP ("wapp-smoke-" + [guid]::NewGuid().ToString("N"))
    New-Item -ItemType Directory -Path $tempDataDir -Force | Out-Null

    $shutdownToken = ([guid]::NewGuid().ToString("N") + [guid]::NewGuid().ToString("N"))
    $outLog = Join-Path $tempDataDir "sidecar-stdout.log"
    $errLog = Join-Path $tempDataDir "sidecar-stderr.log"

    $env:WAPP_PORT = "3299"
    $env:WAPP_DATA_DIR = $tempDataDir
    $env:WAPP_SUPERVISED = "1"
    $env:WAPP_SHUTDOWN_TOKEN = $shutdownToken

    $proc = $null
    try {
        $proc = Start-Process -FilePath $sidecarPath -NoNewWindow -PassThru `
            -RedirectStandardOutput $outLog -RedirectStandardError $errLog
        $healthy = $false
        for ($i = 0; $i -lt 30; $i++) {
            if ($proc.HasExited) {
                $stderr = if (Test-Path $errLog) { Get-Content $errLog -Raw } else { "" }
                throw "Sidecar exited prematurely (code $($proc.ExitCode)). Stderr: $stderr"
            }
            try {
                $resp = Invoke-RestMethod -Uri "http://127.0.0.1:3299/health" -TimeoutSec 2
                if ($resp.ok -eq $true -and $resp.service -eq "wapp-local-backend") {
                    $healthy = $true
                    break
                }
            } catch {
                Start-Sleep -Milliseconds 500
            }
        }
        if (-not $healthy) {
            throw "Sidecar did not respond on http://127.0.0.1:3299/health within 15s."
        }
        Write-Host "[OK] Sidecar /health responded with ok=true"

        # Verify Socket.IO accepts Tauri Windows WebView2 origin
        $tauriResp = Invoke-WebRequest -Uri "http://127.0.0.1:3299/socket.io/?EIO=4&transport=polling" `
            -Headers @{ Origin = "http://tauri.localhost" } -UseBasicParsing -TimeoutSec 5
        if ($tauriResp.StatusCode -ne 200) {
            throw "Expected HTTP 200 for http://tauri.localhost origin, got $($tauriResp.StatusCode)"
        }
        Write-Host "[OK] Socket.IO accepted http://tauri.localhost origin"

        # Verify untrusted origin is rejected
        $rejected = $false
        try {
            Invoke-WebRequest -Uri "http://127.0.0.1:3299/socket.io/?EIO=4&transport=polling" `
                -Headers @{ Origin = "https://evil.example" } -UseBasicParsing -TimeoutSec 5 | Out-Null
        } catch {
            $statusCode = [int]$_.Exception.Response.StatusCode
            if ($statusCode -eq 403) {
                $rejected = $true
            } else {
                throw "Expected HTTP 403 for untrusted origin, got $statusCode"
            }
        }
        if (-not $rejected) {
            throw "Untrusted origin was unexpectedly accepted!"
        }
        Write-Host "[OK] Untrusted origin rejected with HTTP 403"

        # Verify /__shutdown rejects invalid token with HTTP 403
        $badTokenRejected = $false
        try {
            Invoke-WebRequest -Method Post -Uri "http://127.0.0.1:3299/__shutdown" `
                -Headers @{ "x-wapp-shutdown-token" = "wrong-token-value" } -UseBasicParsing -TimeoutSec 5 | Out-Null
        } catch {
            if ([int]$_.Exception.Response.StatusCode -eq 403) { $badTokenRejected = $true }
        }
        if (-not $badTokenRejected) {
            throw "Expected HTTP 403 for invalid shutdown token!"
        }
        Write-Host "[OK] Invalid shutdown token rejected with HTTP 403"

        # Verify graceful shutdown with valid per-launch supervisor token
        $shutResp = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:3299/__shutdown" `
            -Headers @{ "x-wapp-shutdown-token" = $shutdownToken } -TimeoutSec 5
        if ($shutResp.ok -ne $true) {
            throw "Unexpected /__shutdown response"
        }
        if (-not $proc.WaitForExit(8000)) {
            $outTxt = if (Test-Path $outLog) { Get-Content $outLog -Raw } else { "" }
            $errTxt = if (Test-Path $errLog) { Get-Content $errLog -Raw } else { "" }
            throw "Sidecar did not exit cleanly within 8s after /__shutdown. Stdout: $outTxt | Stderr: $errTxt"
        }
        if ($proc.ExitCode -ne 0) {
            throw "Sidecar exited with non-zero code: $($proc.ExitCode)"
        }
        Write-Host "[OK] Supervised sidecar exited cleanly (code 0)"
    } finally {
        Remove-Item Env:WAPP_PORT, Env:WAPP_DATA_DIR, Env:WAPP_SUPERVISED, Env:WAPP_SHUTDOWN_TOKEN -ErrorAction SilentlyContinue
        if ($proc -and -not $proc.HasExited) {
            Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
        }
        Remove-Item -LiteralPath $tempDataDir -Recurse -Force -ErrorAction SilentlyContinue
    }
    exit 0
}

if ($Phase -eq "release") {
    $assetsDir = Resolve-Path "release-assets"
    $setupExe = Join-Path $assetsDir "WApp-Setup-x64.exe"
    $portableZip = Join-Path $assetsDir "WApp-Portable-x64.zip"

    # 1. Verify the exact asset set. Tag releases also contain signed updater files.
    $entries = Get-ChildItem -LiteralPath $assetsDir -Force
    $entryNames = ($entries | Select-Object -ExpandProperty Name | Sort-Object)
    $hasUpdaterManifest = Test-Path -LiteralPath (Join-Path $assetsDir "latest.json")

    if ($hasUpdaterManifest) {
        $expectedAssets = @(
            "WApp-Portable-x64.zip",
            "WApp-Setup-x64.exe",
            "WApp-Setup-x64.nsis.zip",
            "WApp-Setup-x64.nsis.zip.sig",
            "latest.json"
        ) | Sort-Object
    } else {
        $expectedAssets = @("WApp-Portable-x64.zip", "WApp-Setup-x64.exe") | Sort-Object
    }

    if (($entryNames -join ",") -ne ($expectedAssets -join ",")) {
        throw "Unexpected files in release-assets/: $($entryNames -join ', '). Expected strictly: $($expectedAssets -join ', ')"
    }
    Write-Host "[OK] release-assets/ contains the expected assets: $($entryNames -join ', ')"

    if ($hasUpdaterManifest) {
        $manifest = Get-Content -LiteralPath (Join-Path $assetsDir "latest.json") -Raw | ConvertFrom-Json
        $windowsUpdate = $manifest.platforms.'windows-x86_64'
        $signatureFile = Join-Path $assetsDir "WApp-Setup-x64.nsis.zip.sig"

        if (-not $manifest.version -or -not $windowsUpdate.signature -or -not $windowsUpdate.url) {
            throw "latest.json is missing version, Windows signature, or update URL."
        }
        if (-not (Test-Path -LiteralPath $signatureFile)) {
            throw "Signed NSIS updater signature asset is missing."
        }
        if ($windowsUpdate.url -notmatch 'WApp-Setup-x64\.nsis\.zip$') {
            throw "latest.json does not point to the NSIS updater archive: $($windowsUpdate.url)"
        }
        Write-Host "[OK] latest.json contains a signed windows-x86_64 updater archive."
    }

    Assert-PeExecutable -FilePath $setupExe
    Assert-ExeHasEmbeddedIcon -FilePath $setupExe

    # 2. Verify WApp-Portable-x64.zip has a completely flat structure: strictly WApp.exe + wapp-backend.exe
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zip = [System.IO.Compression.ZipFile]::OpenRead($portableZip)
    try {
        $zipEntries = ($zip.Entries | Select-Object -ExpandProperty FullName | Sort-Object)
    } finally {
        $zip.Dispose()
    }
    $expectedZipEntries = (@("WApp.exe", "wapp-backend.exe") | Sort-Object)
    if (($zipEntries -join ",") -cne ($expectedZipEntries -join ",")) {
        throw "Unexpected entries inside WApp-Portable-x64.zip: $($zipEntries -join ', '). Expected strictly flat: $($expectedZipEntries -join ', ')"
    }
    $zipInfo = Get-Item -LiteralPath $portableZip
    Write-Host "[OK] WApp-Portable-x64.zip structure verified flat ($([math]::Round($zipInfo.Length / 1MB, 2)) MB): $($zipEntries -join ', ')"

    # 3. Extract WApp-Portable-x64.zip into an isolated directory and smoke-test WApp.exe from there
    $extractDir = Join-Path $env:TEMP ("wapp-portable-test-" + [guid]::NewGuid().ToString("N"))
    $tempDataDir = Join-Path $env:TEMP ("wapp-data-test-" + [guid]::NewGuid().ToString("N"))
    New-Item -ItemType Directory -Path $extractDir -Force | Out-Null
    New-Item -ItemType Directory -Path $tempDataDir -Force | Out-Null

    $appProc = $null
    try {
        Expand-Archive -LiteralPath $portableZip -DestinationPath $extractDir -Force
        $portableAppExe = Join-Path $extractDir "WApp.exe"
        $portableBackendExe = Join-Path $extractDir "wapp-backend.exe"
        Assert-PeExecutable -FilePath $portableAppExe
        Assert-ExeHasEmbeddedIcon -FilePath $portableAppExe
        Assert-PeExecutable -FilePath $portableBackendExe

        $psi = New-Object System.Diagnostics.ProcessStartInfo
        $psi.FileName = $portableAppExe
        $psi.WorkingDirectory = $extractDir
        $psi.UseShellExecute = $false
        $psi.EnvironmentVariables["WAPP_DATA_DIR"] = $tempDataDir

        $appProc = New-Object System.Diagnostics.Process
        $appProc.StartInfo = $psi
        [void]$appProc.Start()

        $backendUp = $false
        for ($i = 0; $i -lt 30; $i++) {
            try {
                $resp = Invoke-RestMethod -Uri "http://127.0.0.1:3210/health" -TimeoutSec 2
                if ($resp.ok -eq $true -and $resp.service -eq "wapp-local-backend") {
                    $backendUp = $true
                    break
                }
            } catch {
                Start-Sleep -Milliseconds 500
            }
        }
        if (-not $backendUp) {
            throw "Extracted portable WApp.exe did not bring up wapp-backend.exe on http://127.0.0.1:3210/health within 15s."
        }
        Write-Host "[OK] Extracted portable WApp.exe launched and silently started wapp-backend.exe on 127.0.0.1:3210"
    } finally {
        if ($appProc -and -not $appProc.HasExited) {
            $appProc.CloseMainWindow() | Out-Null
            if (-not $appProc.WaitForExit(5000)) {
                $appProc.Kill()
                $appProc.WaitForExit(3000) | Out-Null
            }
        }
        $orphans = $null
        for ($w = 0; $w -lt 12; $w++) {
            $orphans = Get-Process -Name "wapp-backend" -ErrorAction SilentlyContinue
            if (-not $orphans) { break }
            Start-Sleep -Milliseconds 500
        }
        if ($orphans) {
            $orphans | Stop-Process -Force -ErrorAction SilentlyContinue
            throw "Orphan wapp-backend.exe process remained after closing WApp.exe!"
        }
        Write-Host "[OK] Clean shutdown verified (zero orphan wapp-backend.exe processes)"
        Remove-Item -LiteralPath $extractDir -Recurse -Force -ErrorAction SilentlyContinue
        Remove-Item -LiteralPath $tempDataDir -Recurse -Force -ErrorAction SilentlyContinue
    }
    exit 0
}
