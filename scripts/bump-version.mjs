#!/usr/bin/env node
// Reads .version-bump.json and either sets every registered location to a new
// version (bump-version.sh <version>) or checks they all already agree
// (bump-version.sh --check). See .version-bump.json's own description.

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const registryPath = join(root, '.version-bump.json');
const registry = JSON.parse(readFileSync(registryPath, 'utf8'));

function getField(obj, path) {
  return path.split('.').reduce((value, key) => (value == null ? undefined : value[/^\d+$/.test(key) ? Number(key) : key]), obj);
}
function setField(obj, path, value) {
  const keys = path.split('.');
  const last = keys.pop();
  const target = keys.reduce((value, key) => value[/^\d+$/.test(key) ? Number(key) : key], obj);
  target[/^\d+$/.test(last) ? Number(last) : last] = value;
}
// Only the major.minor part, for a display string like "v2.16" that doesn't
// carry a patch digit.
const short = version => version.split('.').slice(0, 2).join('.');

function readVersion(entry) {
  const text = readFileSync(join(root, entry.path), 'utf8');
  if (entry.type === 'json') return getField(JSON.parse(text), entry.field);
  const match = text.match(new RegExp(entry.pattern));
  if (!match) throw new Error(`${entry.path}: pattern not found: ${entry.pattern}`);
  return match[1];
}

function writeVersion(entry, version) {
  const value = entry.short ? short(version) : version;
  const full = join(root, entry.path);
  if (entry.type === 'json') {
    const data = JSON.parse(readFileSync(full, 'utf8'));
    setField(data, entry.field, value);
    writeFileSync(full, JSON.stringify(data, null, 2) + '\n');
    return;
  }
  const text = readFileSync(full, 'utf8');
  const re = new RegExp(entry.pattern);
  const match = text.match(re);
  if (!match) throw new Error(`${entry.path}: pattern not found: ${entry.pattern}`);
  const replaced = match[0].replace(match[1], value);
  writeFileSync(full, text.slice(0, match.index) + replaced + text.slice(match.index + match[0].length));
}

const [arg] = process.argv.slice(2);
if (!arg) {
  console.error('Usage: scripts/bump-version.sh <new-version>\n       scripts/bump-version.sh --check');
  process.exit(1);
}

if (arg === '--check') {
  const source = registry.files[0];
  const expected = readVersion(source);
  let ok = true;
  for (const entry of registry.files) {
    const want = entry.short ? short(expected) : expected;
    const got = readVersion(entry);
    const match = got === want;
    if (!match) ok = false;
    console.log(`${match ? '✔' : '✘'} ${entry.path} — ${got}${match ? '' : ` (expected ${want})`}`);
  }
  if (!ok) {
    console.error(`\nOut of sync. Run: scripts/bump-version.sh ${expected}`);
    process.exit(1);
  }
  console.log(`\nAll ${registry.files.length} locations agree on ${expected}.`);
  process.exit(0);
}

if (!/^\d+\.\d+\.\d+$/.test(arg)) {
  console.error(`"${arg}" doesn't look like a version (expected e.g. 2.17.0).`);
  process.exit(1);
}
for (const entry of registry.files) writeVersion(entry, arg);
console.log(`Set ${registry.files.length} locations to ${arg}.`);
