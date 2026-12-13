# Installs Antigravity Edit Bridge CEP panel for Adobe Premiere Pro (CSXS 11 / 12)
# and enables PlayerDebugMode for unsigned local CEP extensions.

$ErrorActionPreference = "Stop"

$sourcePanel = Join-Path $PSScriptRoot "cep-panel\AntigravityEditBridge"
$cepExtensionsDir = Join-Path $env:APPDATA "Adobe\CEP\extensions"
$targetPanel = Join-Path $cepExtensionsDir "AntigravityEditBridge"

if (-not (Test-Path $cepExtensionsDir)) {
  New-Item -ItemType Directory -Path $cepExtensionsDir -Force | Out-Null
}

if (Test-Path $targetPanel) {
  Remove-Item -Path $targetPanel -Recurse -Force
}

Copy-Item -Path $sourcePanel -Destination $targetPanel -Recurse -Force

# Enable PlayerDebugMode for CSXS 10, 11, 12 (Premiere Pro 2023-2026+)
foreach ($ver in @("CSXS.10", "CSXS.11", "CSXS.12")) {
  $regPath = "HKCU:\Software\Adobe\$ver"
  if (-not (Test-Path $regPath)) {
    New-Item -Path $regPath -Force | Out-Null
  }
  New-ItemProperty -Path $regPath -Name "PlayerDebugMode" -Value "1" -PropertyType String -Force | Out-Null
}

Write-Host "Installed AntigravityEditBridge CEP panel to: $targetPanel"
Write-Host "Enabled PlayerDebugMode for CSXS.10, CSXS.11, CSXS.12."
Write-Host "Restart Premiere Pro V26.0.2 and open: Window -> Extensions -> Antigravity Edit Bridge"
