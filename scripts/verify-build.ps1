param([string]$BuildDir = 'portable')
$ErrorActionPreference = 'Stop'
$pkg = Get-Content -Raw package.json | ConvertFrom-Json
$files = foreach ($name in 'Axeron-Browser.exe','Axeron-Browser-Setup.exe','win-unpacked\Axeron Browser.exe') {
  $file = Get-Item -LiteralPath (Join-Path $BuildDir $name)
  $info = $file.VersionInfo
  if ($info.ProductName -ne $pkg.productName -or $info.ProductVersion -notin @($pkg.version, "$($pkg.version).0") -or $info.CompanyName -ne 'Xolzp Code Labs') {
    throw "Unexpected metadata in $name, $($info.ProductName) $($info.ProductVersion) $($info.CompanyName)"
  }
  [ordered]@{file=$name; product=$info.ProductName; version=$info.ProductVersion; company=$info.CompanyName; sha256=(Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash}
}
$report = [ordered]@{commit=(git rev-parse HEAD); run=$env:GITHUB_RUN_ID; files=$files}
$report | ConvertTo-Json -Depth 5 | Set-Content -Encoding utf8 (Join-Path $BuildDir 'build-evidence.json')
