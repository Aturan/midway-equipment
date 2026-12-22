param([Parameter(Mandatory)][string]$Version)
$ErrorActionPreference = 'Stop'
if ($Version -cnotmatch '^v?(0|[1-9][0-9]{0,4})\.(0|[1-9][0-9]{0,4})\.(0|[1-9][0-9]{0,4})$') {
    throw '请输入 vX.Y.Z 格式的版本号'
}
$number = $Version.TrimStart('v')
$parsed = [version]$number
if (($number.Split('.') | Where-Object { [int]$_ -gt 65535 })) { throw '版本字段超过 Windows 限制' }
$base = (Get-Content src-tauri/tauri.conf.json -Raw | ConvertFrom-Json).version
if ($parsed -lt [version]$base) { throw "版本不能低于 $base" }
$tags = git tag --list
if ($LASTEXITCODE) { throw '无法检查已有版本' }
foreach ($tag in $tags) {
    if ($tag -match '^v(\d+\.\d+\.\d+)$' -and [version]$Matches[1] -ge $parsed) {
        throw "版本必须高于现有标签 $tag"
    }
}
@{version=$number} | ConvertTo-Json | Set-Content build-version.json -Encoding utf8NoBOM
