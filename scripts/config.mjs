import { writeFileSync } from 'node:fs'
import { baseline, nativePlatform, releaseVersion } from './common.mjs'

nativePlatform()
const signed = process.argv[2] === 'sign'
if (signed && !process.env.TAURI_SIGNING_PRIVATE_KEY) throw Error('Missing updater private key')
const version = signed ? releaseVersion() : baseline
writeFileSync('build-version.json', JSON.stringify({ version, bundle: { createUpdaterArtifacts: signed } }))
