#!/usr/bin/env node
/**
 * Drift check: verify that static/design-system/ matches the installed package.
 */
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import { join, relative } from 'node:path';

const PACKAGE_NAME = 'suabochica-design-system';
const SOURCE_DIR = join(process.cwd(), 'node_modules', PACKAGE_NAME, 'dist', 'styles');
const ICONS_SOURCE_DIR = join(process.cwd(), 'node_modules', PACKAGE_NAME, 'dist', 'icons');
const TARGET_DIR = join(process.cwd(), 'static', 'design-system');
const ICONS_TARGET_DIR = join(process.cwd(), 'assets', 'design-system', 'icons');

async function sha256(filePath) {
  const buffer = await readFile(filePath);
  return createHash('sha256').update(buffer).digest('hex');
}

async function* walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      yield* walk(fullPath);
    } else {
      yield fullPath;
    }
  }
}

async function relativeFiles(dir) {
  const files = [];
  for await (const file of walk(dir)) {
    files.push(relative(dir, file));
  }
  return files.sort();
}

async function main() {
  if (!existsSync(SOURCE_DIR)) {
    console.error(`Source directory not found: ${SOURCE_DIR}`);
    process.exit(1);
  }
  if (!existsSync(TARGET_DIR)) {
    console.error(`Target directory not found: ${TARGET_DIR}`);
    console.error(`Run "pnpm sync:ds" first.`);
    process.exit(1);
  }
  if (!existsSync(ICONS_SOURCE_DIR)) {
    console.error(`Source directory not found: ${ICONS_SOURCE_DIR}`);
    process.exit(1);
  }
  if (!existsSync(ICONS_TARGET_DIR)) {
    console.error(`Target directory not found: ${ICONS_TARGET_DIR}`);
    console.error(`Run "pnpm sync:ds" first.`);
    process.exit(1);
  }

  const sourceFiles = await relativeFiles(SOURCE_DIR);
  const targetFiles = await relativeFiles(TARGET_DIR).then((files) =>
    files.filter((f) => f !== 'VERSION')
  );
  const iconSourceFiles = await relativeFiles(ICONS_SOURCE_DIR);
  const iconTargetFiles = await relativeFiles(ICONS_TARGET_DIR);

  const onlyInSource = sourceFiles.filter((f) => !targetFiles.includes(f));
  const onlyInTarget = targetFiles.filter((f) => !sourceFiles.includes(f));
  const onlyInIconSource = iconSourceFiles.filter((f) => !iconTargetFiles.includes(f));
  const onlyInIconTarget = iconTargetFiles.filter((f) => !iconSourceFiles.includes(f));

  if (onlyInSource.length > 0 || onlyInTarget.length > 0 || onlyInIconSource.length > 0 || onlyInIconTarget.length > 0) {
    console.error('File inventory mismatch:');
    onlyInSource.forEach((f) => console.error(`  missing in styles target: ${f}`));
    onlyInTarget.forEach((f) => console.error(`  extra in styles target:   ${f}`));
    onlyInIconSource.forEach((f) => console.error(`  missing in icons target: ${f}`));
    onlyInIconTarget.forEach((f) => console.error(`  extra in icons target:   ${f}`));
    process.exit(1);
  }

  const mismatches = [];
  for (const file of sourceFiles) {
    const sourceHash = await sha256(join(SOURCE_DIR, file));
    const targetHash = await sha256(join(TARGET_DIR, file));
    if (sourceHash !== targetHash) {
      mismatches.push(`styles/${file}`);
    }
  }
  for (const file of iconSourceFiles) {
    const sourceHash = await sha256(join(ICONS_SOURCE_DIR, file));
    const targetHash = await sha256(join(ICONS_TARGET_DIR, file));
    if (sourceHash !== targetHash) {
      mismatches.push(`icons/${file}`);
    }
  }

  if (mismatches.length > 0) {
    console.error('Content mismatch (run "pnpm sync:ds"):');
    mismatches.forEach((f) => console.error(`  ${f}`));
    process.exit(1);
  }

  const pkgPath = join(process.cwd(), 'node_modules', PACKAGE_NAME, 'package.json');
  const pkg = JSON.parse(await readFile(pkgPath, 'utf8'));
  console.log(`static/design-system/ and assets/design-system/icons/ are in sync with ${PACKAGE_NAME}@${pkg.version}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
