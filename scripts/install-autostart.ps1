# Register (or with -Uninstall remove) a Windows logon task that runs
# scripts/autostart.sh inside WSL, so the Laya daemon is up before Claude Code starts.
# Usage, from Windows or from WSL via powershell.exe:
#   powershell -ExecutionPolicy ByPass -File scripts\install-autostart.ps1 [-Distro Ubuntu] [-Repo /home/me/laya] [-Uninstall]
param([string]$Distro, [string]$Repo, [switch]$Uninstall)
$ErrorActionPreference = 'Stop'
$TaskName = 'Laya Connector'

if ($Uninstall) {
    Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue
    Write-Host "removed task '$TaskName'"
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
Write-Host "start it now with: Start-ScheduledTask -TaskName '$TaskName'"
