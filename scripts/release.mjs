import { execFileSync } from 'node:child_process'
import { readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { files, nativePlatform, releaseFlags, releaseVersion, targets } from './common.mjs'

const action = process.argv[2]
if (!['dry-run', 'publish'].includes(action)) throw Error('Expected dry-run or publish')
const publish = action === 'publish'
const { PLATFORM, GITHUB_REPOSITORY: repo, GITHUB_SHA: sha, NOTES, PREVIEW } = process.env
if (!repo || !sha) throw Error('Set GITHUB_REPOSITORY and GITHUB_SHA')
const version = releaseVersion()
const tag = 'v' + version
const selected = PLATFORM === 'all' ? Object.keys(targets) :
  [!PLATFORM || PLATFORM === 'native' ? nativePlatform() : PLATFORM]
const platforms = {}
const assets = []
for (const name of selected) {
  if (!Object.hasOwn(targets, name)) throw Error('Unknown platform ' + name)
  const dir = join('release-out', name)
  const { installer, signature, portable } = files(name, version)
  const sig = readFileSync(join(dir, signature), 'utf8').trim()
  if (!sig) throw Error('Missing signature for ' + name)
  platforms[targets[name].key] = {
    signature: sig,
    url: `https://github.com/${repo}/releases/download/${tag}/${installer}`,
  }
  assets.push(join(dir, installer), join(dir, signature))
  if (name === 'windows') assets.push(join(dir, portable))
}
for (const path of assets) {
  const stat = statSync(path)
  if (!stat.isFile() || !stat.size) throw Error('Invalid package ' + path)
}

let notes = NOTES || ''
if (publish) {
  const generated = execFileSync('gh', ['api', `repos/${repo}/releases/generate-notes`,
    '-f', 'tag_name=' + tag, '-f', 'target_commitish=' + sha, '--jq', '.body'], { encoding: 'utf8' })
  notes = [notes, generated].join('\n\n').trim()
}
const manifest = 'release-out/latest.json'
writeFileSync(manifest, JSON.stringify({ version, notes, pub_date: new Date().toISOString(), platforms }, null, 2))
writeFileSync('release-out/notes.md', notes)
const args = ['release', 'create', tag, ...assets, manifest, '--repo', repo, '--target', sha,
  '--title', '迷乱奇境装备合成图 ' + tag, '--notes-file', 'release-out/notes.md', ...releaseFlags(PREVIEW === 'true')]
if (publish) execFileSync('gh', args, { stdio: 'inherit' })
else console.log('Dry run: gh', ...args)
