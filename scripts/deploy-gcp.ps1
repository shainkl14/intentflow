# Deploy IntentFlow Intent API + reference solver to GCP Cloud Run.
# Requires: gcloud CLI authenticated, Cloud Run + Cloud Build + Artifact Registry enabled.

$ErrorActionPreference = "Stop"

function Invoke-Gcloud {
  param([Parameter(ValueFromRemainingArguments = $true)][string[]]$Args)
  $prev = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  & gcloud @Args
  $code = $LASTEXITCODE
  $ErrorActionPreference = $prev
  if ($code -ne 0) { throw "gcloud failed ($code): gcloud $($Args -join ' ')" }
}

$Project = (gcloud config get-value project 2>$null).Trim()
if (-not $Project) { throw "No GCP project set. Run: gcloud config set project YOUR_PROJECT" }

$Region = if ($env:GCP_REGION) { $env:GCP_REGION } else { "us-central1" }
$Repo = "intentflow"
$ApiService = "intentflow-api"
$SolverService = "intentflow-solver"
$Registry = "$Region-docker.pkg.dev/$Project/$Repo"

Write-Host "Project: $Project"
Write-Host "Region:  $Region"

# Ensure Artifact Registry repo exists
$prevEa = $ErrorActionPreference
$ErrorActionPreference = "Continue"
& gcloud artifacts repositories describe $Repo --location=$Region 2>$null | Out-Null
$repoExists = ($LASTEXITCODE -eq 0)
$ErrorActionPreference = $prevEa

if (-not $repoExists) {
  Write-Host "Creating Artifact Registry repo: $Repo"
  Invoke-Gcloud artifacts repositories create $Repo `
    --repository-format=docker `
    --location=$Region `
    --description="IntentFlow containers"
}

Invoke-Gcloud auth configure-docker "$Region-docker.pkg.dev" --quiet

$Root = Split-Path $PSScriptRoot -Parent
Push-Location $Root

try {
  Write-Host "`n=== Building Intent API ==="
  Invoke-Gcloud builds submit `
    --config cloudbuild.api.yaml `
    --substitutions "_IMAGE=$Registry/${ApiService}:latest" `
    .

  Write-Host "`n=== Deploying Intent API ==="
  Invoke-Gcloud run deploy $ApiService `
    --image "$Registry/${ApiService}:latest" `
    --region $Region `
    --platform managed `
    --allow-unauthenticated `
    --port 8080 `
    --min-instances 1 `
    --max-instances 1 `
    --memory 512Mi `
    --timeout 300 `
    --set-env-vars "STELLAR_NETWORK=testnet,DEMO_MODE=true,INDEXER_POLL_MS=30000"

  $prevEa = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  $ApiUrl = (gcloud run services describe $ApiService --region $Region --format="value(status.url)").Trim()
  $ErrorActionPreference = $prevEa
  if (-not $ApiUrl) { throw "Could not resolve Intent API URL after deploy" }
  Write-Host "Intent API URL: $ApiUrl"

  Write-Host "`n=== Building reference solver ==="
  Invoke-Gcloud builds submit `
    --config cloudbuild.solver.yaml `
    --substitutions "_IMAGE=$Registry/${SolverService}:latest" `
    .

  Write-Host "`n=== Deploying reference solver ==="
  Invoke-Gcloud run deploy $SolverService `
    --image "$Registry/${SolverService}:latest" `
    --region $Region `
    --platform managed `
    --no-allow-unauthenticated `
    --port 8080 `
    --min-instances 1 `
    --max-instances 1 `
    --memory 512Mi `
    --no-cpu-throttling `
    --timeout 300 `
    --set-env-vars "INTENT_API_URL=$ApiUrl,STELLAR_NETWORK=testnet,SOLVER_POLL_MS=1500,SOLVER_ID=reference-solver-1"

  Write-Host "`n=== Done ==="
  Write-Host "Intent API:  $ApiUrl"
  Write-Host "Health:      $ApiUrl/health"
  Write-Host ""
  Write-Host "Set on Vercel:"
  Write-Host "  NEXT_PUBLIC_INTENT_API_URL=$ApiUrl"
  Write-Host ""
  Write-Host "Smoke test:"
  Write-Host "  `$env:INTENT_API_URL='$ApiUrl'; npm run smoke"
}
finally {
  Pop-Location
}
