param(
    [string]$TaskName = "SawitKalkulator-Daily-Postgres-Backup",
    [string]$RunAt = "02:00"
)

$ErrorActionPreference = "Stop"
$scriptPath = (Resolve-Path (Join-Path $PSScriptRoot "backup-postgres.ps1")).Path

$action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$scriptPath`""
$trigger = New-ScheduledTaskTrigger -Daily -At $RunAt
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -DontStopIfGoingOnBatteries

Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings -Description "Backup harian database produksi Supabase PostgreSQL SawitKalkulator (pg_dump terkompresi)." -Force | Out-Null
Write-Host "Tugas terjadwal '$TaskName' berhasil didaftarkan untuk berjalan setiap hari pukul $RunAt."
