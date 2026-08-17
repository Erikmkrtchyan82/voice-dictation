#!/usr/bin/env node
/**
 * Validates that dist/ is loadable as an unpacked Chrome MV3 extension.
 * Checks manifest shape and that every path the manifest references exists.
 *
 * Usage: node scripts/verify-extension.mjs [distDir]
 */
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const distDir = resolve(root, process.argv[2] ?? 'dist')
const errors = []

function fail(message) {
  errors.push(message)
}

function requireFile(relPath, label) {
  if (typeof relPath !== 'string' || !relPath.trim()) {
    fail(`${label}: missing path`)
    return
  }
  if (isAbsolute(relPath) || relPath.includes('..') || relPath.includes('\\')) {
    fail(`${label}: invalid path "${relPath}" (must be a relative forward-slash path inside the package)`)
    return
  }
  const abs = join(distDir, relPath)
  if (!existsSync(abs) || !statSync(abs).isFile()) {
    fail(`${label}: referenced file not found: ${relPath}`)
  }
}

function isChromeVersion(value) {
  return typeof value === 'string' && /^\d+(\.\d+){0,3}$/.test(value)
}

if (!existsSync(distDir) || !statSync(distDir).isDirectory()) {
  console.error(`Extension package directory not found: ${relative(root, distDir) || distDir}`)
  process.exit(1)
}

const manifestPath = join(distDir, 'manifest.json')
if (!existsSync(manifestPath)) {
  console.error('manifest.json is missing from the package root (Chrome cannot Load unpacked).')
  process.exit(1)
}

let manifest
try {
  manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
} catch (error) {
  console.error(`manifest.json is not valid JSON: ${error instanceof Error ? error.message : error}`)
  process.exit(1)
}

if (manifest.manifest_version !== 3) {
  fail(`manifest_version must be 3 (got ${JSON.stringify(manifest.manifest_version)})`)
}
if (typeof manifest.name !== 'string' || !manifest.name.trim()) {
  fail('name is required')
}
if (!isChromeVersion(manifest.version)) {
  fail(`version must be a Chrome-compatible version string (got ${JSON.stringify(manifest.version)})`)
}

const worker = manifest.background?.service_worker
if (typeof worker !== 'string') {
  fail('background.service_worker is required for this extension')
} else {
  requireFile(worker, 'background.service_worker')
  if (manifest.background?.type === 'module') {
    const source = readFileSync(join(distDir, worker), 'utf8')
    // Bundled ESM workers are fine; bare-specifier imports are not resolvable by Chrome.
    if (/\bfrom\s+['"](?!\.?\.?\/)[^'"]+['"]/.test(source) || /\bimport\s*\(\s*['"](?!\.?\.?\/)[^'"]+['"]/.test(source)) {
      fail('background service worker appears to import bare module specifiers (not loadable as a Chrome extension module)')
    }
  }
}

if (Array.isArray(manifest.content_scripts)) {
  for (const [i, entry] of manifest.content_scripts.entries()) {
    if (!Array.isArray(entry.matches) || entry.matches.length === 0) {
      fail(`content_scripts[${i}].matches must be a non-empty array`)
    }
    for (const [j, js] of (entry.js ?? []).entries()) {
      requireFile(js, `content_scripts[${i}].js[${j}]`)
      if (existsSync(join(distDir, js))) {
        const source = readFileSync(join(distDir, js), 'utf8')
        // Classic MV3 content scripts cannot use ES module import/export.
        if (/^\s*import\s/m.test(source) || /^\s*export\s/m.test(source)) {
          fail(`content_scripts[${i}].js[${j}] (${js}) looks like an ES module; MV3 content scripts must be classic scripts (e.g. IIFE)`)
        }
      }
    }
    for (const [j, css] of (entry.css ?? []).entries()) {
      requireFile(css, `content_scripts[${i}].css[${j}]`)
    }
  }
} else {
  fail('content_scripts is required for this extension')
}

if (typeof manifest.options_page === 'string') {
  requireFile(manifest.options_page, 'options_page')
}
if (typeof manifest.action?.default_popup === 'string') {
  requireFile(manifest.action.default_popup, 'action.default_popup')
}
if (manifest.icons && typeof manifest.icons === 'object') {
  for (const [size, path] of Object.entries(manifest.icons)) {
    requireFile(path, `icons[${size}]`)
  }
}

const webResources = manifest.web_accessible_resources
if (Array.isArray(webResources)) {
  for (const [i, entry] of webResources.entries()) {
    for (const [j, path] of (entry.resources ?? []).entries()) {
      // Globs are allowed; only verify concrete relative files.
      if (!path.includes('*')) {
        requireFile(path, `web_accessible_resources[${i}].resources[${j}]`)
      }
    }
  }
}

if (errors.length > 0) {
  console.error(`Chrome package check failed (${errors.length}):`)
  for (const error of errors) {
    console.error(`  - ${error}`)
  }
  process.exit(1)
}

console.log(`Chrome package OK: ${relative(root, distDir) || '.'}`)
console.log(`  ${manifest.name} v${manifest.version} (MV${manifest.manifest_version})`)
console.log(`  service_worker: ${worker}`)
console.log(`  content scripts: ${manifest.content_scripts.flatMap((e) => e.js ?? []).join(', ') || '(none)'}`)
console.log('  Ready for chrome://extensions → Load unpacked')
