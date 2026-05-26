# Publica branch e abre PR no GitHub (requer: gh auth login)
# Uso: .\scripts\publish-pr.ps1 -Owner "sua-org-ou-user" [-Repo "si-dashboard"]

param(
    [Parameter(Mandatory = $true)]
    [string]$Owner,
    [string]$Repo = "si-dashboard"
)

$ErrorActionPreference = "Stop"
$gh = "C:\Program Files\GitHub CLI\gh.exe"
$featureBranch = "feat/energimp-design-system-migration"

if (-not (Test-Path $gh)) {
    Write-Error "GitHub CLI não encontrado. Instale com: winget install GitHub.cli"
}

& $gh auth status 2>&1 | Out-Null
if ($LASTEXITCODE -ne 0) {
    Write-Host "Execute primeiro: gh auth login"
    exit 1
}

Set-Location (Split-Path $PSScriptRoot -Parent)

$fullRepo = "$Owner/$Repo"
if (-not (git remote get-url origin 2>$null)) {
    git remote add origin "https://github.com/$fullRepo.git"
}

& $gh repo view $fullRepo 2>$null
if ($LASTEXITCODE -ne 0) {
    & $gh repo create $fullRepo --private --description "Dashboard SI COG/ENERGIMP"
}

# Branch main vazia no remoto (base do PR)
if (-not (git show-ref --verify --quiet refs/heads/main)) {
    git branch main
}
git push origin main 2>$null
if ($LASTEXITCODE -ne 0) {
    git checkout --orphan main-empty
    git reset --hard
    git commit --allow-empty -m "chore: init repository"
    git branch -M main
    git push -u origin main
    git checkout $featureBranch
}

git push -u origin $featureBranch

$body = @"
## Summary
- Dashboard FastAPI + PostgreSQL para visualização de SIs do COG/ENERGIMP
- Migração visual completa para o ENERGIMP Design System (tema dark, tokens, Inter/Roboto Mono)
- Backend com cache em memória, health check, auto-refresh e abertura automática do navegador
- CSS/JS modularizados, logo e favicon em ``static/assets/``

## Test plan
- [ ] Copiar ``.env.example`` para ``.env`` e configurar credenciais PostgreSQL
- [ ] ``python main.py`` — dashboard abre em http://localhost:8000
- [ ] ``GET /api/health`` retorna status ok + info do cache
- [ ] ``GET /api/sis`` carrega SIs; filtros, busca e sort funcionam
- [ ] Header, KPIs, complexos, toolbar e tabela seguem tema dark consistente
- [ ] Badges e progress bar usam cores semânticas (success/warning/error/primary)
- [ ] Tab navega com focus visible; ``prefers-reduced-motion`` respeitado
"@

& $gh pr create `
    --base main `
    --head $featureBranch `
    --title "feat: dashboard SI ENERGIMP com migração visual ao Design System" `
    --body $body

Write-Host "Concluído."
