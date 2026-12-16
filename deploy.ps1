$ErrorActionPreference = 'Stop'
$repoStatus = git -C $PSScriptRoot status --porcelain --untracked-files=all
if ($LASTEXITCODE) { throw 'Could not inspect the repository state.' }
if ($repoStatus) { throw 'Commit all deployment changes before running pre-deployment checks.' }
Push-Location $PSScriptRoot
try {
    node --test tests/*.test.cjs
    if ($LASTEXITCODE) { throw 'Pre-deployment checks failed.' }
} finally {
    Pop-Location
}
$stage = New-Item -ItemType Directory -Path (Join-Path ([IO.Path]::GetTempPath()) ('incomeproof-' + [guid]::NewGuid()))
$archive = Join-Path $stage.FullName 'site.zip'
$site = Join-Path $stage.FullName 'site'
try {
    git -C $PSScriptRoot archive --format=zip --output=$archive HEAD
    if ($LASTEXITCODE) { throw 'Could not export the committed site.' }
    Expand-Archive -LiteralPath $archive -DestinationPath $site
    if (!(Test-Path (Join-Path $site 'index.html')) -or (Test-Path (Join-Path $site 'tests'))) {
        throw 'Unexpected production asset inventory.'
    }
    pnpm.cmd dlx wrangler@3.114.0 pages deploy $site --project-name incomeproof --branch main
    if ($LASTEXITCODE) { throw 'Cloudflare deployment failed.' }
} finally {
    $resolved = (Resolve-Path -LiteralPath $stage.FullName).Path
    if ($resolved -eq $stage.FullName -and (Split-Path $resolved -Leaf) -like 'incomeproof-*') {
        Remove-Item -LiteralPath $resolved -Recurse -Force
    }
}
