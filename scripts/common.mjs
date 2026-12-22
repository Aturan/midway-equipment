import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

export const targets = {
  windows: { host: 'win32-x64', key: 'windows-x86_64', dir: 'nsis', suffix: '-setup.exe' },
  linux: { host: 'linux-x64', key: 'linux-x86_64', dir: 'appimage', suffix: '.AppImage' },
  macos: { host: 'darwin-arm64', key: 'darwin-aarch64', dir: 'macos', suffix: '.app.tar.gz' },
  'macos-intel': { host: 'darwin-x64', key: 'darwin-x86_64', dir: 'macos', suffix: '.app.tar.gz' },
}

export function nativePlatform(request = process.env.PLATFORM) {
  const host = process.platform + '-' + process.arch
  const name = Object.keys(targets).find(k => targets[k].host === host)
  if (!name || (request && request !== 'native' && request !== name))
    throw Error(`Cannot package ${request} on ${host}. Select a matching GitHub Actions runner.`)
  return name
}

export function parseVersion(raw) {
  const value = (raw ?? '').replace(/^v/, '')
  if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(value) ||
      value.split('.').some(n => Number(n) > 65535)) throw Error('Expected version like v2.0.0')
  return value
}

export const baseline = parseVersion(JSON.parse(readFileSync('src-tauri/tauri.conf.json', 'utf8')).version)

export function releaseVersion() {
  const version = parseVersion(process.env.RELEASE_VERSION)
  const compare = other => version.localeCompare(other, 'en', { numeric: true })
  if (compare(baseline) < 0) throw Error('Version below ' + baseline)
  const tags = execFileSync('git', ['tag', '--list', 'v*'], { encoding: 'utf8' })
  for (const tag of tags.split(/\r?\n/)) {
    if (/^v\d+\.\d+\.\d+$/.test(tag) && compare(tag.slice(1)) <= 0)
      throw Error('Version must exceed ' + tag)
  }
  return version
}

export function files(name, version) {
  const { key, suffix } = targets[name]
  const installer = `MidwayEquipment-${version}-${key}${suffix}`
  return { installer, signature: installer + '.sig', portable: `MidwayEquipment-${version}-portable.exe` }
}

export const releaseFlags = preview => preview ? ['--prerelease', '--latest=false'] : ['--latest']
