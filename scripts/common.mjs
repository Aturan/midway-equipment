import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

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

export function files(version) {
  const prefix = 'release-out/MidwayEquipment-' + version
  const installer = prefix + '-x64-setup.exe'
  return { installer, signature: installer + '.sig', portable: prefix + '-portable.exe' }
}

export const releaseFlags = preview => preview ? ['--prerelease', '--latest=false'] : ['--latest']
