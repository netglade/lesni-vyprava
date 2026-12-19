import {writeFileSync} from 'node:fs'
import {versionScript} from './version.mjs'

writeFileSync(new URL('../dist/version.js',import.meta.url),versionScript())
