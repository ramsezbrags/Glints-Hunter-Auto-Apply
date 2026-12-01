param(
  [Parameter(Position = 0)]
  [ValidateSet('run', 'install', 'update', 'uninstall', 'status', 'doctor', 'reset', 'help')]
  [string]$Command = 'help',
  [string]$Repo = $(if ($env:GLINTS_HUNTER_REPO) { $env:GLINTS_HUNTER_REPO } else { 'ramsezbrags/Glints-Hunter-Auto-Apply' }),
  [switch]$Confirm,
  [switch]$RemoveData
)
$ErrorActionPreference = 'Stop'
$AssetName  = 'Glints-Hunter-Auto-Apply-Portable-Windows-x64.exe'
$InstallDir = Join-Path $env:LOCALAPPDATA 'Programs\Glints-Hunter-Auto-Apply'
$ExePath    = Join-Path $InstallDir $AssetName
$DataDir    = Join-Path $env:APPDATA 'glints-hunter-auto-apply'

function Get-InstalledExe {
  $local = Join-Path $PSScriptRoot $AssetName
  if (Test-Path $local) { return $local }
  if (Test-Path $ExePath) { return $ExePath }
  return $null
}

function Install-FromGitHub([string]$TargetRepo) {
  if (-not [Environment]::Is64BitOperatingSystem) { Write-Error "64-bit Windows required."; exit 1 }
  $release = Invoke-RestMethod -Uri "https://api.github.com/repos/$TargetRepo/releases/latest" -Headers @{ 'User-Agent' = 'Glints-Hunter-CLI' }
  $asset = $release.assets | Where-Object { $_.name -eq $AssetName } | Select-Object -First 1
  $sums  = $release.assets | Where-Object { $_.name -eq 'SHA256SUMS.txt' } | Select-Object -First 1
  if (-not $asset -or -not $sums) { Write-Error "Release assets not found in $TargetRepo."; exit 1 }
  New-Item -ItemType Directory -Path $InstallDir -Force | Out-Null
  $tmpExe  = Join-Path $env:TEMP $AssetName
  $tmpSums = Join-Path $env:TEMP 'GlintsHunter-SHA256SUMS.txt'
  Invoke-WebRequest -Uri $asset.browser_download_url -OutFile $tmpExe -UseBasicParsing
  Invoke-WebRequest -Uri $sums.browser_download_url -OutFile $tmpSums -UseBasicParsing
  $line = Get-Content $tmpSums | Where-Object { $_ -match "\b$([regex]::Escape($AssetName))\b" } | Select-Object -First 1
  if (-not $line) { Write-Error "Checksum entry missing"; exit 1 }
  $expected = ($line -split '\s+')[0].Trim().ToUpperInvariant()
  $actual   = (Get-FileHash -Path $tmpExe -Algorithm SHA256).Hash.ToUpperInvariant()
  if ($actual -ne $expected) { Remove-Item $tmpExe -Force -ErrorAction SilentlyContinue; Write-Error "SHA-256 mismatch!"; exit 1 }
  Move-Item -Path $tmpExe -Destination $ExePath -Force
  Remove-Item $tmpSums -Force -ErrorAction SilentlyContinue
  Write-Host "Installed Glints-Hunter-Auto-Apply ($($release.tag_name)) to $ExePath" -ForegroundColor Green
}

switch ($Command) {
  'help'      { Write-Host "Usage: .\glints-hunter.ps1 <run|install|update|uninstall|status|doctor|reset> [-Repo owner/repo] [-Confirm] [-RemoveData]" }
  'run'       { $e = Get-InstalledExe; if (-not $e) { Write-Error "Not installed. Run '.\glints-hunter.ps1 install' first."; exit 1 }; Start-Process -FilePath $e }
  'install'   { Install-FromGitHub $Repo }
  'update'    { Install-FromGitHub $Repo }
  'uninstall' {
    if (-not $Confirm) { Write-Error "Pass -Confirm to uninstall."; exit 1 }
    if (Test-Path $InstallDir) { Remove-Item $InstallDir -Recurse -Force }
    if ($RemoveData -and (Test-Path $DataDir)) { Remove-Item $DataDir -Recurse -Force }
  }
  'status' {
    $e = Get-InstalledExe
    Write-Host "Executable: $(if ($e) { $e } else { 'Not installed' })"
    Write-Host "User Data : $(if (Test-Path $DataDir) { $DataDir } else { 'Not initialized' })"
  }
  'doctor' {
    [ordered]@{ osArch = if ([Environment]::Is64BitOperatingSystem) { 'x64' } else { 'x86' }; psVersion = $PSVersionTable.PSVersion.ToString(); executionPolicy = (Get-ExecutionPolicy).ToString(); installed = [bool](Get-InstalledExe); userData = (Test-Path $DataDir) } | ConvertTo-Json
  }
  'reset' {
    if (-not $Confirm) { Write-Error "Pass -Confirm to reset user config."; exit 1 }
    foreach ($f in @('.env', 'config.json', '.glints\session.json', '.glints\history.json')) {
      $p = Join-Path $DataDir $f; if (Test-Path $p) { Remove-Item $p -Force }
    }
  }
}