param([switch]$DryRun)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$version = (Get-Content build-version.json -Raw | ConvertFrom-Json).version
$tag = "v$version"
$repo = $env:GITHUB_REPOSITORY
$target = if ($env:CARGO_TARGET_DIR) { $env:CARGO_TARGET_DIR } else { 'src-tauri/target' }
$installers = @(Get-ChildItem "$target/release/bundle/nsis" -Filter "*_${version}_x64-setup.exe")
if ($installers.Count -ne 1) { throw '未找到唯一的安装包' }
$file = $installers[0].FullName
$signature = (Get-Content "$file.sig" -Raw).Trim()
if (!$signature) { throw '更新签名缺失' }
$notes = $env:NOTES
if (!$DryRun) {
    $generated = gh api "repos/$repo/releases/generate-notes" -f tag_name=$tag -f target_commitish=$env:GITHUB_SHA --jq .body
    $notes = (@($notes) + @($generated) -join "`n`n").Trim()
}
New-Item -ItemType Directory -Force release-out | Out-Null
$name = "MidwayEquipment-$version-x64-setup.exe"
Copy-Item $file "release-out/$name"
Copy-Item "$file.sig" "release-out/$name.sig"
Copy-Item "$target/release/midway_equipment.exe" "release-out/MidwayEquipment-$version-portable.exe"
@{
    version = $version
    notes = $notes
    pub_date = [DateTime]::UtcNow.ToString('yyyy-MM-ddTHH:mm:ssZ')
    platforms = @{ 'windows-x86_64' = @{
        signature = $signature
        url = "https://github.com/$repo/releases/download/$tag/$name"
    }}
} | ConvertTo-Json -Depth 5 | Set-Content release-out/latest.json -Encoding utf8NoBOM
$assets = @("release-out/$name", "release-out/$name.sig", "release-out/MidwayEquipment-$version-portable.exe", "release-out/latest.json")
foreach ($asset in $assets) {
    if (!(Test-Path -LiteralPath $asset -PathType Leaf)) { throw "发布文件缺失 $asset" }
}
if ($DryRun) { return }
$notes | Set-Content release-out/notes.md -Encoding utf8NoBOM

# Assign arrays directly so PowerShell does not unwrap a single flag into a string.
$flags = @('--latest')
if ($env:PREVIEW -eq 'true') {
    $flags = @('--prerelease', '--latest=false')
}
gh release create $tag @assets --repo $repo --target $env:GITHUB_SHA --title "迷乱奇境装备合成图 $tag" --notes-file release-out/notes.md @flags
