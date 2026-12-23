#requires -Version 7.0
param(
    [string]$MakeNSIS = "${env:ProgramFiles(x86)}\NSIS\makensis.exe",
    [string]$RuntimeVersion = '10.0.16',
    [switch]$QA
)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$compiler = (Resolve-Path -LiteralPath $MakeNSIS).Path
Push-Location "$PSScriptRoot/.."
try {
    $version = ([xml](Get-Content Peek/Peek.csproj -Raw)).Project.PropertyGroup.Version
    if ($version -notmatch '^\d+\.\d+\.\d+$' -or $version -ne (Get-Content package.json -Raw | ConvertFrom-Json).version) {
        throw 'Check project and npm versions.'
    }
    ./build.ps1 -SelfContained -RuntimeVersion $RuntimeVersion
    $nativeMode = if ($QA) { 'qa' } else { 'release' }
    & ./explorer/build.cmd $nativeMode
    if ($LASTEXITCODE -ne 0) { throw 'Explorer integration build failed' }
    $payload = 'dist/self-contained'
    $manifest = Get-Content Peek/bin/Release/net10.0-windows/win-x64/VRMPeek.runtimeconfig.json -Raw | ConvertFrom-Json
    $frameworks = $manifest.runtimeOptions.includedFrameworks
    if ($frameworks.Count -lt 2 -or ($frameworks | Where-Object version -ne $RuntimeVersion)) { throw 'Runtime mismatch' }
    $size = [math]::Ceiling((Get-ChildItem $payload -File | Where-Object Extension -ne '.xml' | Measure-Object Length -Sum).Sum/1KB) + 128
    if ($size -lt 1024) { throw 'Invalid payload size' }
    $params = @('/INPUTCHARSET','UTF8',"/DVERSION=$version","/DSIZE_KB=$size")
    $file = "VRMPippi-$version-Setup-x64.exe"
    if ($QA) { $params += '/DQA'; $file = 'Setup-QA.exe' }
    & $compiler /V2 @params installer/setup.nsi
    if ($LASTEXITCODE -ne 0) { throw 'NSIS compilation failed' }
    $hash = (Get-FileHash "dist/$file" -Algorithm SHA256).Hash.ToLowerInvariant()
    Set-Content "dist/$file.sha256" "$hash  $file" -Encoding ascii
    Write-Host "$hash  $file"
} finally { Pop-Location }
