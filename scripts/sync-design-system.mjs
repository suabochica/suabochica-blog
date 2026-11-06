#!/usr/bin/env node
/**
 * Sync the published design-system styles tree into static/design-system/.
 *
 * The design system ships CSS, hashed variable-font assets, and license notices
 * under dist/styles/. Those font URLs are relative to the stylesheet, so the
 * whole tree must stay adjacent. This script copies that tree verbatim and
 * writes a VERSION file for auditability.
 */
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { cp, readdir, readFile, writeFile } from 'node:fs/promises';
import { basename, join, relative } from 'node:path';

const PACKAGE_NAME = 'suabochica-design-system';
const SOURCE_DIR = join(process.cwd(), 'node_modules', PACKAGE_NAME, 'dist', 'styles');
const ICONS_SOURCE_DIR = join(process.cwd(), 'node_modules', PACKAGE_NAME, 'dist', 'icons');
const TARGET_DIR = join(process.cwd(), 'static', 'design-system');
const ICONS_TARGET_DIR = join(process.cwd(), 'assets', 'design-system', 'icons');
const VERSION_FILE = join(TARGET_DIR, 'VERSION');

async function sha256(filePath) {
  const buffer = await readFile(filePath);
  return createHash('sha256').update(buffer).digest('hex');
}

async function main() {
  if (!existsSync(SOURCE_DIR)) {
    console.error(`Source directory not found: ${SOURCE_DIR}`);
    console.error(`Run "pnpm install" first.`);
    process.exit(1);
  }

  // Read the package version for the VERSION stamp.
  const pkgPath = join(process.cwd(), 'node_modules', PACKAGE_NAME, 'package.json');
  const pkg = JSON.parse(await readFile(pkgPath, 'utf8'));
  const version = pkg.version;

  // Remove previous trees so deletions in the upstream package are reflected.
  const { rm } = await import('node:fs/promises');
  if (existsSync(TARGET_DIR)) {
    await rm(TARGET_DIR, { recursive: true, force: true });
  }
  if (existsSync(ICONS_TARGET_DIR)) {
    await rm(ICONS_TARGET_DIR, { recursive: true, force: true });
  }

  await cp(SOURCE_DIR, TARGET_DIR, { recursive: true, preserveTimestamps: true });
  await cp(ICONS_SOURCE_DIR, ICONS_TARGET_DIR, { recursive: true, preserveTimestamps: true });
  await writeFile(VERSION_FILE, `${version}\n`, 'utf8');

  const cssPath = join(TARGET_DIR, 'suabochica.css');
  const cssHash = await sha256(cssPath);

  console.log(`Synced ${PACKAGE_NAME}@${version}`);
  console.log(`  styles → ${TARGET_DIR}`);
  console.log(`  icons  → ${ICONS_TARGET_DIR}`);
  console.log(`  sha256(${basename(cssPath)}) = ${cssHash}`);

  // Quick inventory.
  const entries = await readdir(TARGET_DIR, { recursive: true, withFileTypes: true });
  const files = entries.filter((e) => e.isFile()).map((e) => relative(TARGET_DIR, join(e.parentPath, e.name)));
  const iconEntries = await readdir(ICONS_TARGET_DIR, { recursive: true, withFileTypes: true });
  const iconFiles = iconEntries
    .filter((e) => e.isFile())
    .map((e) => relative(ICONS_TARGET_DIR, join(e.parentPath, e.name)));
  console.log(`  ${files.length + iconFiles.length} file(s) copied`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
