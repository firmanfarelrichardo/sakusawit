# Backup terenkripsi/terkompresi PostgreSQL / Supabase via DIRECT_URL (port 5432)
# Cara pakai: $env:DIRECT_URL="postgresql://..."; .\apps\api\scripts\backup-postgres.ps1

param(
    [string]$OutputDir = "backups"
)

if (-not $env:DIRECT_URL) {
    Write-Error "DIRECT_URL belum disetel. Setel DIRECT_URL (port 5432) sebelum menjalankan backup."
    exit 1
}

if (-not (Get-Command pg_dump -ErrorAction SilentlyContinue)) {
    Write-Error "pg_dump tidak ditemukan di PATH. Pastikan PostgreSQL 17 client tools terpasang."
    exit 1
}

New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null
$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$targetFile = Join-Path $OutputDir "sawitkalkulator-$timestamp.dump"

pg_dump --format=custom --no-owner --no-privileges --file="$targetFile" "$env:DIRECT_URL"
if ($LASTEXITCODE -ne 0) {
    Write-Error "Backup gagal dengan exit code $LASTEXITCODE"
    exit $LASTEXITCODE
}

Write-Output "Backup berhasil disimpan ke $targetFile"
