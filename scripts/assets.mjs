import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { files } from './common.mjs'

const { version, bundle } = JSON.parse(readFileSync('build-version.json', 'utf8'))
const release = resolve(process.env.CARGO_TARGET_DIR || 'src-tauri/target', 'release')
const nsis = join(release, 'bundle', 'nsis')
const matches = readdirSync(nsis).filter(file => file.endsWith(`_${version}_x64-setup.exe`))
if (matches.length !== 1) throw Error('Expected one Windows x64 installer in ' + nsis)
const pkg = join(nsis, matches[0])
const { installer, signature, portable } = files(version)
mkdirSync('release-out', { recursive: true })
rmSync(signature, { force: true })
copyFileSync(pkg, installer)
copyFileSync(join(release, 'midway_equipment.exe'), portable)
if (bundle.createUpdaterArtifacts) copyFileSync(pkg + '.sig', signature)
console.log(installer, portable)
