import { test } from 'node:test'
import assert from 'node:assert/strict'
import { files, nativePlatform, parseVersion, releaseFlags, targets } from './common.mjs'

test('versions accept one optional v and three bounded integers', () => {
  assert.equal(parseVersion('v2.0.0'), parseVersion('2.0.0'))
  for (const raw of ['2', 'v2.0.0-rc', '1.0.0+meta', '01.2.3', '1.0.65536', 'vv2.0.0'])
    assert.throws(() => parseVersion(raw))
})

test('stable and preview flags are separate CLI arguments', () => {
  assert.deepEqual(releaseFlags(false), ['--latest'])
  assert.deepEqual(releaseFlags(true), ['--prerelease', '--latest=false'])
})

test('native packages have distinct updater names', () => {
  assert.equal(targets[nativePlatform()].host, process.platform + '-' + process.arch)
  assert.throws(() => nativePlatform('unknown'))
  const names = Object.keys(targets).map(name => files(name, '2.0.0').installer)
  assert.equal(new Set(names).size, 4)
  assert.ok(names.includes('MidwayEquipment-2.0.0-windows-x86_64-setup.exe'))
})
