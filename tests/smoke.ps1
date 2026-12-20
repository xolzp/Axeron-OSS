param([string]$BuildDir = 'portable')
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$exe = Join-Path (Join-Path $root $BuildDir) 'win-unpacked\Axeron Browser.exe'
if (!(Test-Path -LiteralPath $exe)) { throw 'Run npm.cmd run dist first.' }
$previous = $env:BX_TEST_RUN
try {
    $env:BX_TEST_RUN = [guid]::NewGuid().ToString('N')
    $dir = Join-Path ([IO.Path]::GetTempPath()) ("bx-results-" + $env:BX_TEST_RUN)
    New-Item -ItemType Directory -Path $dir | Out-Null
    Write-Output "Results in $dir"
    foreach ($flag in '--bx-switch', '--bx-alt', '--bx-recheck') {
        $step = New-Item -ItemType Directory -Path (Join-Path $dir $flag.TrimStart('-'))
        $process = Start-Process -FilePath $exe -ArgumentList @('--bx-test',$flag) -WorkingDirectory $step.FullName -WindowStyle Hidden -Wait -PassThru
        $result = Get-Content -LiteralPath (Join-Path $step.FullName 'test-result.txt') -Raw
        Write-Output $result
        if ($process.ExitCode -ne 0 -or $result -notmatch '^OK ') { throw "Failed $flag" }
    }
} finally {
    $env:BX_TEST_RUN = $previous
}
