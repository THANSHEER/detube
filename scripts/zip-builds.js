#!/usr/bin/env node

import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
import { execSync } from 'child_process'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const rootDir = process.argv[2] ? path.resolve(process.argv[2]) : path.join(__dirname, '..')

const RELEASE_BROWSERS = ['chrome', 'firefox', 'edge', 'opera']

function resolveVersion() {
  const metadataPath = path.join(rootDir, 'metadata.json')
  const pkgPath = path.join(rootDir, 'package.json')
  const metaVersion = fs.existsSync(metadataPath)
    ? JSON.parse(fs.readFileSync(metadataPath, 'utf8')).version
    : null
  const pkgVersion = fs.existsSync(pkgPath)
    ? JSON.parse(fs.readFileSync(pkgPath, 'utf8')).version
    : null

  if (metaVersion && pkgVersion && metaVersion !== pkgVersion) {
    console.warn(`⚠️  Version mismatch: metadata.json (${metaVersion}) vs package.json (${pkgVersion}) — using metadata.json`)
  }
  const version = metaVersion || pkgVersion
  if (!version) {
    throw new Error('Could not determine version from metadata.json or package.json')
  }
  return version
}

function computeSha256(filePath) {
  const fileBuffer = fs.readFileSync(filePath)
  return crypto.createHash('sha256').update(fileBuffer).digest('hex')
}

try {
  const version = resolveVersion()
  console.log(`📦 Packaging release ZIPs for DeTube v${version}...`)

  // Clean up any old release zip/sha files before packaging
  const cleanupPatterns = [
    /^detube-.*\.zip(\.sha256)?$/,
    /^SHA256SUMS\.txt$/,
  ]

  for (const file of fs.readdirSync(rootDir)) {
    if (cleanupPatterns.some((pattern) => pattern.test(file))) {
      try {
        fs.unlinkSync(path.join(rootDir, file))
      } catch {
        // ignore
      }
    }
  }

  const checksumLines = []

  for (const browser of RELEASE_BROWSERS) {
    const sourceDir = path.join(rootDir, `dist-${browser}`)
    if (!fs.existsSync(sourceDir)) {
      throw new Error(`Build directory not found: dist-${browser}/. Run build for all browsers first.`)
    }

    const zipName = `detube-${browser}-v${version}.zip`
    const zipPath = path.join(rootDir, zipName)

    console.log(`   Zipping dist-${browser}/ -> ${zipName}...`)
    execSync(`cd "${sourceDir}" && zip -r "${zipPath}" . -x "*.DS_Store" "*__MACOSX*"`, { stdio: 'pipe' })

    const hash = computeSha256(zipPath)
    checksumLines.push(`${hash}  ${zipName}`)
    console.log(`   🔐 SHA-256 (${zipName}): ${hash}`)
  }

  const sumsPath = path.join(rootDir, 'SHA256SUMS.txt')
  fs.writeFileSync(sumsPath, checksumLines.join('\n') + '\n', 'utf8')
  console.log(`   📄 Checksums saved: SHA256SUMS.txt`)
  console.log('✅ All 4 browser ZIPs and SHA256SUMS.txt generated!')
} catch (error) {
  console.error('❌ Packaging failed:', error.message)
  process.exit(1)
}
