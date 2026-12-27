[CmdletBinding(SupportsShouldProcess = $true, ConfirmImpact = 'Medium')]
param(
    [Parameter(Mandatory = $true)]
    [ValidateNotNullOrEmpty()]
    [string]$Message,

    [Parameter(Mandatory = $true)]
    [ValidateNotNullOrEmpty()]
    [string[]]$Paths
)

$ErrorActionPreference = 'Stop'

if ([string]::IsNullOrWhiteSpace($Message)) {
    throw 'A non-empty commit message is required.'
}

$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$validatedPaths = [System.Collections.Generic.List[string]]::new()
$uniquePaths = [System.Collections.Generic.HashSet[string]]::new([System.StringComparer]::Ordinal)

foreach ($inputPath in $Paths) {
    $relativePath = $inputPath.Trim().Replace('\', '/')
    if ([string]::IsNullOrWhiteSpace($relativePath) -or
        $relativePath.StartsWith('/') -or
        $relativePath -match '^[A-Za-z]:' -or
        $relativePath -match '(^|/)\.\.?(/|$)' -or
        $relativePath -match '[:*?\[\]]') {
        throw "Invalid repository-relative path: $inputPath"
    }

    $relativePath = $relativePath.TrimEnd('/')
    $isDocumentationPath = $relativePath -eq 'docs' -or $relativePath.StartsWith('docs/', [System.StringComparison]::Ordinal)
    $isWorkflowPath = $relativePath -eq '.github/workflows/deploy-docs.yml'
    if (-not ($isDocumentationPath -or $isWorkflowPath)) {
        throw "Path is outside the permitted documentation scope: $inputPath"
    }

    if ($uniquePaths.Add($relativePath)) {
        $validatedPaths.Add($relativePath)
    }
}

$gitRoot = (& git -C $repositoryRoot rev-parse --show-toplevel).Trim()
if ($LASTEXITCODE -ne 0 -or -not $gitRoot) {
    throw 'The documentation directory is not inside a Git working tree.'
}
if ([System.IO.Path]::GetFullPath($gitRoot) -ne [System.IO.Path]::GetFullPath($repositoryRoot)) {
    throw 'The resolved Git root does not match the expected project root.'
}

Write-Host 'Running local documentation tests before preparing the commit...'
& (Join-Path $PSScriptRoot 'test-local.ps1')
if ($LASTEXITCODE -ne 0) {
    throw "Local documentation tests failed with exit code $LASTEXITCODE."
}

$status = & git -C $repositoryRoot status --porcelain -- @validatedPaths
if ($LASTEXITCODE -ne 0) {
    throw 'Could not inspect Git status for the selected paths.'
}
if (-not $status) {
    throw 'There are no Git changes in the explicitly selected paths.'
}

& git -C $repositoryRoot diff --check -- @validatedPaths
if ($LASTEXITCODE -ne 0) {
    throw 'Whitespace validation failed for the selected paths.'
}
& git -C $repositoryRoot diff --cached --check -- @validatedPaths
if ($LASTEXITCODE -ne 0) {
    throw 'Staged whitespace validation failed for the selected paths.'
}

$targetDescription = $validatedPaths -join ', '
if (-not $PSCmdlet.ShouldProcess($targetDescription, "Create commit: $Message")) {
    return
}

& git -C $repositoryRoot add -- @validatedPaths
if ($LASTEXITCODE -ne 0) {
    throw 'Could not stage the explicitly selected paths.'
}
& git -C $repositoryRoot diff --cached --check -- @validatedPaths
if ($LASTEXITCODE -ne 0) {
    throw 'Staged whitespace validation failed for the selected paths.'
}

& git -C $repositoryRoot commit --only --message $Message --trailer 'Co-authored-by: Junie <junie@jetbrains.com>' -- @validatedPaths
if ($LASTEXITCODE -ne 0) {
    throw "Git commit failed with exit code $LASTEXITCODE. No push was attempted."
}

Write-Host 'Documentation commit created. No push was attempted.'