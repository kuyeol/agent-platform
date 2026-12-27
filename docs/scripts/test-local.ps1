[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'

$docsDirectory = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$nodeCommand = Get-Command node -ErrorAction SilentlyContinue
$npmCommand = Get-Command npm -ErrorAction SilentlyContinue

if (-not $nodeCommand) {
    throw 'Node.js is required. Install Node.js 22.23.4 or newer, then rerun this script.'
}
if (-not $npmCommand) {
    throw 'npm is required. Install npm with Node.js, then rerun this script.'
}

$nodeVersionText = (& node --version).Trim()
if ($LASTEXITCODE -ne 0) {
    throw 'Could not read the Node.js version.'
}
$nodeVersion = [version]($nodeVersionText -replace '^v', '')
if ($nodeVersion -lt [version]'22.23.4') {
    throw "Node.js 22.23.4 or newer is required; found $nodeVersionText."
}

if (-not (Test-Path (Join-Path $docsDirectory 'node_modules\astro\package.json'))) {
    Write-Host 'Installing documentation dependencies with npm ci...'
    & npm --prefix $docsDirectory ci
    if ($LASTEXITCODE -ne 0) {
        throw "npm ci failed with exit code $LASTEXITCODE."
    }
}

Write-Host 'Building the Starlight site...'
& npm --prefix $docsDirectory run build
if ($LASTEXITCODE -ne 0) {
    throw "npm run build failed with exit code $LASTEXITCODE."
}

Write-Host 'Validating generated pages, links, API Reference, and Pagefind...'
& npm --prefix $docsDirectory run validate
if ($LASTEXITCODE -ne 0) {
    throw "npm run validate failed with exit code $LASTEXITCODE."
}

Write-Host 'Local documentation tests passed.'

Write-Host 'Building the Starlight site...'
& npm --prefix $docsDirectory run dev
if ($LASTEXITCODE -ne 0) {
  throw "npm run ailed with exit code $LASTEXITCODE."
}
