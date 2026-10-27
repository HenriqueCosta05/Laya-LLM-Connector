# Register (or with -Uninstall remove) a Windows logon task that runs
# scripts/autostart.sh inside WSL, so the Laya daemon is up before Claude Code starts and the
# local portal is served. Also adds a 'Laya Portal' Start Menu shortcut to it (skip it with -NoShortcut).
# Usage, from Windows or from WSL via powershell.exe:
#   powershell -ExecutionPolicy ByPass -File scripts\install-autostart.ps1 [-Distro Ubuntu] [-Repo /home/me/laya] [-PortalPort 8765] [-NoShortcut] [-Uninstall]
param([string]$Distro, [string]$Repo, [int]$PortalPort = 8765, [switch]$NoShortcut, [switch]$Uninstall)
$ErrorActionPreference = 'Stop'
$TaskName = 'Laya Connector'
$Programs = [Environment]::GetFolderPath('Programs')
$Shortcut = Join-Path $Programs 'Laya Portal.url'
$OldShortcut = Join-Path $Programs 'Laya Dashboard.url'  # pointed at the retired static dashboard

if ($Uninstall) {
    Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $Shortcut, $OldShortcut -ErrorAction SilentlyContinue
    Write-Host "removed task '$TaskName' and the portal shortcut"
    exit 0
}

# Run from \\wsl.localhost\<distro>\... (or \\wsl$\...), the distro and repo path come from this script's location.
$root = Split-Path -Parent $PSScriptRoot
if ($root -match '^\\\\wsl(\.localhost|\$)\\([^\\]+)(\\.*)$') {
    if (-not $Distro) { $Distro = $Matches[2] }
    if (-not $Repo) { $Repo = $Matches[3] -replace '\\', '/' }
}
if (-not $Distro -or -not $Repo) {
    throw 'run this from the repo inside WSL (\\wsl.localhost\...), or pass -Distro and -Repo'
}

# conhost --headless keeps the console hidden for as long as the task holds WSL open.
$action = New-ScheduledTaskAction -Execute 'conhost.exe' `
    -Argument "--headless wsl.exe -d $Distro --cd `"$Repo`" --exec sh scripts/autostart.sh"
$trigger = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
$settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew `
    -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable `
    -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1)
$principal = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings `
    -Principal $principal -Description 'Starts the Laya daemon in WSL for Claude Code' -Force | Out-Null
Write-Host "registered task '$TaskName': wsl -d $Distro, $Repo/scripts/autostart.sh at logon"

# The portal listens on 127.0.0.1 inside WSL; WSL forwards Windows' localhost to it.
Remove-Item -LiteralPath $OldShortcut -ErrorAction SilentlyContinue
if (-not $NoShortcut) {
    $uri = "http://localhost:$PortalPort/"
    Set-Content -LiteralPath $Shortcut -Encoding ASCII -Value "[InternetShortcut]`r`nURL=$uri`r`n"
    Write-Host "portal shortcut: Start Menu > Laya Portal ($uri)"
}
Write-Host "start it now with: Start-ScheduledTask -TaskName '$TaskName'"
