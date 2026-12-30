#!/usr/bin/env node

// Adds a Mega Menu Pro release to ai-connector/mmpro-ai-abilities/release-checksums.json.
// MMPro AI Abilities reads that file to know the original code of a header's version, so it can update the
// header without overwriting code that was changed on the site. Run it for every release, then push the file.
//
//   node tools/release-checksums.mjs "<path to MMPRO-BRICKS>"           add the releases that are missing
//   node tools/release-checksums.mjs "<path to MMPRO-BRICKS>" --check   only check that none is missing or wrong
//
// A release that is already in the file never changes: a header out there may use it.

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const src = process.argv[2];
const checkOnly = process.argv.includes('--check');
if (!src || src.startsWith('--')) {
  console.error('usage: node tools/release-checksums.mjs "<path to MMPRO-BRICKS>" [--check]');
  process.exit(2);
}
const FILE = join(resolve(dirname(fileURLToPath(import.meta.url)), '..'), 'ai-connector/mmpro-ai-abilities/release-checksums.json');

// The same blocks and label patterns as PRODUCT_BLOCKS in the plugin
const BLOCKS = {
  full: { mediaQuery: /media\s*query/i, megaMenuCodes: /mega\s*menu\s*codes/i, sidebarCodes: /sidebar\s*codes/i },
  lite: { mediaQuery: /media\s*query/i, megaMenuCodes: /mega\s*menu\s*codes/i },
};
const md5 = (text) => createHash('md5').update(text || '', 'utf8').digest('hex');
const byVersion = (a, b) => a.localeCompare(b, undefined, { numeric: true });

function checksums(file, variant) {
  const code = JSON.parse(readFileSync(file, 'utf8')).header.filter((e) => e.name === 'code');
  return Object.fromEntries(Object.entries(BLOCKS[variant]).map(([name, label]) => {
    const found = code.filter((e) => label.test(e.label || ''));
    if (found.length !== 1) throw new Error(`${file}: ${found.length} "${name}" code blocks, expected 1`);
    return [name, [md5(found[0].settings.cssCode), md5(found[0].settings.javascriptCode)]];
  }));
}

const list = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {};
const problems = [];
const added = [];
for (const name of readdirSync(join(src, 'RELEASE')).sort(byVersion)) {
  const [, version, lite] = name.match(/^Bricks-Mega-Menu-Pro-Template v(\d+(?:\.\d+)+)(--Lite)?\.json$/) || [];
  if (!version) continue;
  const variant = lite ? 'lite' : 'full';
  const sums = checksums(join(src, 'RELEASE', name), variant);
  const listed = list[variant]?.[version];
  if (listed) {
    if (JSON.stringify(listed) !== JSON.stringify(sums)) problems.push(`${name} differs from its checksums. A released template must not change: give the new code a new version.`);
  } else if (checkOnly) {
    problems.push(`${name} is not in release-checksums.json. Run: node tools/release-checksums.mjs "${src}"`);
  } else {
    (list[variant] ||= {})[version] = sums;
    added.push(name);
  }
}
if (problems.length) {
  problems.forEach((p) => console.error('  FAIL  ' + p));
  process.exit(1);
}
if (added.length) {
  const sorted = Object.fromEntries(Object.keys(BLOCKS).map((v) => [v, Object.fromEntries(Object.entries(list[v] || {}).sort(([a], [b]) => byVersion(a, b)))]));
  writeFileSync(FILE, JSON.stringify(sorted, null, 2) + '\n');
}
console.log(added.length ? `added: ${added.join(', ')}` : 'release-checksums.json has every release');
