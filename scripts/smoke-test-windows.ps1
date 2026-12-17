param(
    [ValidateSet("sidecar", "bundle")]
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

if ($Phase -eq "bundle") {
    $releaseDir = "src-tauri\target\x86_64-pc-windows-msvc\release"
    $appExe = Join-Path $releaseDir "wapp-client.exe"
    $bundledSidecar = Join-Path $releaseDir "wapp-backend.exe"
    $nsisDir = Join-Path $releaseDir "bundle\nsis"

    Assert-PeExecutable -FilePath $appExe
    Assert-PeExecutable -FilePath $bundledSidecar

    $setupInstallers = Get-ChildItem -Path $nsisDir -Filter "*-setup.exe" -ErrorAction Stop
    if (-not $setupInstallers -or $setupInstallers.Count -lt 1) {
        throw "No NSIS *-setup.exe installer found in $nsisDir"
    }
    foreach ($installer in $setupInstallers) {
        Assert-PeExecutable -FilePath $installer.FullName
    }

    # Verify wapp-client.exe launches and brings up the bundled sidecar on 127.0.0.1:3210
    $tempDataDir = Join-Path $env:TEMP ("wapp-app-smoke-" + [guid]::NewGuid().ToString("N"))
    New-Item -ItemType Directory -Path $tempDataDir -Force | Out-Null

    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = (Resolve-Path $appExe)
    $psi.WorkingDirectory = (Resolve-Path $releaseDir)
    $psi.UseShellExecute = $false
    $psi.EnvironmentVariables["WAPP_DATA_DIR"] = $tempDataDir

    $appProc = New-Object System.Diagnostics.Process
    $appProc.StartInfo = $psi

    try {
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
            throw "wapp-client.exe did not bring up sidecar on http://127.0.0.1:3210/health within 15s."
        }
        Write-Host "[OK] wapp-client.exe launched and started bundled wapp-backend.exe on 127.0.0.1:3210"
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
            throw "Orphan wapp-backend.exe process remained after closing wapp-client.exe!"
        }
        Write-Host "[OK] Clean shutdown verified (zero orphan wapp-backend.exe processes)"
        Remove-Item -LiteralPath $tempDataDir -Recurse -Force -ErrorAction SilentlyContinue
    }
    exit 0
}
