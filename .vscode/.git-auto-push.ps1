
Set-Location (Split-Path $PSScriptRoot -Parent)

git add -A

git diff --cached --quiet
if ($LASTEXITCODE -eq 0) {
    exit 0
}

$timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
git commit -m "Auto-save: $timestamp"

if ($LASTEXITCODE -eq 0) {
    git push origin HEAD
}
