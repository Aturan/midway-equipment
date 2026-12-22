import { test } from 'node:test'
import assert from 'node:assert/strict'
import { files, parseVersion, releaseFlags } from './common.mjs'

test('versions accept one optional v and three bounded integers', () => {
  assert.equal(parseVersion('v2.0.0'), parseVersion('2.0.0'))
  for (const raw of ['2', 'v2.0.0-rc', '1.0.0+meta', '01.2.3', '1.0.65536', 'vv2.0.0'])
    assert.throws(() => parseVersion(raw))
})

test('stable and preview flags are separate CLI arguments', () => {
  assert.deepEqual(releaseFlags(false), ['--latest'])
  assert.deepEqual(releaseFlags(true), ['--prerelease', '--latest=false'])
})

test('Windows installer, updater signature and portable names', () => {
  assert.deepEqual(files('2.0.0'), {
    installer: 'release-out/MidwayEquipment-2.0.0-x64-setup.exe',
    signature: 'release-out/MidwayEquipment-2.0.0-x64-setup.exe.sig',
    portable: 'release-out/MidwayEquipment-2.0.0-portable.exe',
  })
})
