$ErrorActionPreference = "Stop"

function Invoke-Step {
  param(
    [string]$Label,
    [scriptblock]$Command
  )
  Write-Host "==> $Label" -ForegroundColor Cyan
  $global:LASTEXITCODE = 0
  & $Command
  if ($LASTEXITCODE -ne 0) {
    throw "Failed: $Label (exit code: $LASTEXITCODE)"
  }
}

Invoke-Step "gem install kramdown-asciidoc" {
  gem install kramdown-asciidoc --no-document
}

Push-Location docs
try {
  Invoke-Step "npm install" {
    npm install --no-package-lock
  }
  Invoke-Step "npm run build:site" {
    npm run build:site
  }
}
finally {
  Pop-Location
}

Write-Host "==> Serving ./site at http://localhost:8000 (Ctrl+C to stop)" -ForegroundColor Green
python -m http.server 8000 --directory site
