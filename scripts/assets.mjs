import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { files, nativePlatform, targets } from './common.mjs'

const name = nativePlatform()
const { version, bundle } = JSON.parse(readFileSync('build-version.json', 'utf8'))
const signed = bundle.createUpdaterArtifacts
const release = resolve(process.env.CARGO_TARGET_DIR || 'src-tauri/target', 'release')
const { dir, suffix } = targets[name]
const source = join(release, 'bundle', dir)
const archive = dir === 'macos' && !signed
const matches = readdirSync(source).filter(file =>
  file.endsWith(archive ? '.app' : suffix) && (dir === 'macos' || file.includes('_' + version + '_')))
if (matches.length !== 1) throw Error('Expected one package in ' + source + ', found ' + matches)
const out = join('release-out', name)
mkdirSync(out, { recursive: true })
const { installer, signature, portable } = files(name, version)
const pkg = join(source, matches[0])
rmSync(join(out, signature), { force: true })
if (archive) execFileSync('tar', ['-czf', resolve(out, installer), '-C', source, matches[0]])
else copyFileSync(pkg, join(out, installer))
if (signed) copyFileSync(pkg + '.sig', join(out, signature))
if (name === 'windows') copyFileSync(join(release, 'midway_equipment.exe'), join(out, portable))
console.log(join(out, installer))
