$ErrorActionPreference = 'SilentlyContinue'

$projectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$publicDir = Join-Path $projectRoot 'public'
$distDir = Join-Path $projectRoot 'dist'

$sourceIco = Join-Path $publicDir 'desktop_icon.ico'
if (-not (Test-Path $sourceIco)) {
    $sourceIco = Join-Path $publicDir 'favicon.ico'
}
if (-not (Test-Path $sourceIco)) {
    Write-Host "[TIME Icon Sync] No source .ico found in public\."
    exit 0
}

# 1. Keep dist\desktop_icon.ico synced if dist exists
if (Test-Path $distDir) {
    Copy-Item -Path $sourceIco -Destination (Join-Path $distDir 'desktop_icon.ico') -Force
}

# 2. Sync Edge PWA cached TIME.ico & MD5 checksum + Manifest icons
$edgeAppDir = Join-Path $env:LOCALAPPDATA 'Microsoft\Edge\User Data\Default\Web Applications\_crx__bcmoapcalnlobkogngbckdeaabbinlen'
$currentEdgeAppDir = Join-Path $env:LOCALAPPDATA 'Microsoft\Edge\User Data\Default\Web Applications\_crx__cpmmkcgafdopefdacnbejjibhjpobjdo'
if (Test-Path -LiteralPath $currentEdgeAppDir) { $edgeAppDir = $currentEdgeAppDir }
if (Test-Path $edgeAppDir) {
    $edgeIco = Join-Path $edgeAppDir 'TIME.ico'
    Copy-Item -Path $sourceIco -Destination $edgeIco -Force

    $md5 = [System.Security.Cryptography.MD5]::Create()
    $icoBytes = [System.IO.File]::ReadAllBytes($edgeIco)
    $hashBytes = $md5.ComputeHash($icoBytes)
    [System.IO.File]::WriteAllBytes((Join-Path $edgeAppDir 'TIME.ico.md5'), $hashBytes)
}

$manifestIconsDir = Join-Path $env:LOCALAPPDATA 'Microsoft\Edge\User Data\Default\Web Applications\Manifest Resources\bcmoapcalnlobkogngbckdeaabbinlen\Icons'
$currentManifestIconsDir = Join-Path $env:LOCALAPPDATA 'Microsoft\Edge\User Data\Default\Web Applications\Manifest Resources\cpmmkcgafdopefdacnbejjibhjpobjdo\Icons'
if (Test-Path -LiteralPath $currentManifestIconsDir) { $manifestIconsDir = $currentManifestIconsDir }
if (Test-Path $manifestIconsDir) {
    $icon192 = Join-Path $publicDir 'icon-192.png'
    $icon512 = Join-Path $publicDir 'icon-512.png'
    if (Test-Path $icon192) { Copy-Item -Path $icon192 -Destination (Join-Path $manifestIconsDir '192.png') -Force }
    if (Test-Path $icon512) { Copy-Item -Path $icon512 -Destination (Join-Path $manifestIconsDir '512.png') -Force }
}

# 3. Update desktop and Start shortcuts for the local launcher.
$wscriptExe = "$env:WINDIR\System32\wscript.exe"
$silentVbs = Join-Path $projectRoot 'Launch_TIME_Silent.vbs'
$desktopDir = [Environment]::GetFolderPath('Desktop')
$startMenuDir = [Environment]::GetFolderPath('Programs')

$shortcutPaths = @(
    (Join-Path $desktopDir 'TIME.lnk'),
    (Join-Path $startMenuDir 'TIME (Local).lnk'),
    (Join-Path $projectRoot 'TIME.lnk')
) | Select-Object -Unique

$wsh = New-Object -ComObject WScript.Shell
foreach ($lnkPath in $shortcutPaths) {
    if (-not $lnkPath) { continue }
    $sc = $wsh.CreateShortcut($lnkPath)
    if (Test-Path $silentVbs) {
        $sc.TargetPath = $wscriptExe
        $sc.Arguments = "`"$silentVbs`""
        $sc.WorkingDirectory = $projectRoot
    } else {
        $sc.TargetPath = "$env:WINDIR\explorer.exe"
        $sc.Arguments = 'shell:AppsFolder\127.0.0.1-9BBB1E10_tz517vvf8m8yt!App'
        $sc.WorkingDirectory = $projectRoot
    }
    $sc.IconLocation = "$sourceIco,0"
    $sc.Description = 'TIME Chronometer (Direct Silent App)'
    $sc.Save()
}

$pinnedDir = Join-Path $env:APPDATA 'Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar'
foreach ($link in (Get-ChildItem -LiteralPath $pinnedDir -Filter 'TIME*.lnk' -File)) {
    $sc = $wsh.CreateShortcut($link.FullName)
    if ($sc.Arguments -match 'Launch_TIME_Silent\.vbs|bcmoapcalnlobkogngbckdeaabbinlen|cpmmkcgafdopefdacnbejjibhjpobjdo|127\.0\.0\.1-9BBB1E10_tz517vvf8m8yt!App') {
        $sc.IconLocation = "$sourceIco,0"
        $sc.Save()
        $shortcutPaths += $link.FullName
    }
}

# 4. Notify Windows Shell & flush icon cache immediately
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class WinShellIconRefresh {
    [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
    public static extern void SHChangeNotify(int wEventId, uint uFlags, IntPtr dwItem1, IntPtr dwItem2);
    public static void RefreshShortcut(string path) {
        IntPtr ptr = Marshal.StringToHGlobalUni(path);
        try {
            SHChangeNotify(0x00002000, 0x0005, ptr, IntPtr.Zero); // SHCNE_UPDATEITEM | SHCNF_PATHW
        } finally {
            Marshal.FreeHGlobal(ptr);
        }
    }
    public static void RefreshAll() {
        SHChangeNotify(0x08000000, 0x0000, IntPtr.Zero, IntPtr.Zero); // SHCNE_ASSOCCHANGED | SHCNF_IDLIST
    }
}
"@

foreach ($lnkPath in $shortcutPaths) {
    if (Test-Path $lnkPath) {
        [WinShellIconRefresh]::RefreshShortcut($lnkPath)
    }
}
[WinShellIconRefresh]::RefreshAll()

$ie4uinit = "$env:WINDIR\System32\ie4uinit.exe"
if (Test-Path $ie4uinit) {
    Start-Process -FilePath $ie4uinit -ArgumentList '-show' -WindowStyle Hidden
}

Write-Host "[TIME Icon Sync] Desktop and Start shortcuts refreshed."
