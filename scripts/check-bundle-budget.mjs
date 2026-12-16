// Frozen production baseline: BASELCAL main 540bbe1, Node's default gzip.
import { readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const TOTAL_LIMIT = Math.floor(277591 * 1.10);
const ENTRY_LIMIT = Math.floor(204006 * 1.01);
// #44 can use static chunks without moving bytes out of budget coverage.
// Main at 148050f used 205,100 B for the full static entry graph.
const STARTUP_LIMIT = Math.floor(205100 * 1.02);

try {
  const dist = new URL('../dist/', import.meta.url);
  const manifest = JSON.parse(readFileSync(new URL('.vite/manifest.json', dist), 'utf8'));
  const entry = manifest['index.html'];
  if (!entry?.isEntry || !/^assets\/[^/]+\.js$/.test(entry.file)) {
    throw new Error('missing Vite JavaScript entry for index.html');
  }
  const assets = new URL('assets/', dist);
  const names = readdirSync(assets).filter((file) => file.endsWith('.js'));
  const sizes = new Map(names.map((file) => [file, gzipSync(readFileSync(new URL(file, assets))).length]));
  const entryBytes = sizes.get(entry.file.slice('assets/'.length));
  if (!entryBytes) throw new Error('entry asset is missing');
  const totalBytes = [...sizes.values()].reduce((sum, bytes) => sum + bytes, 0);
  const startupModules = new Set();
  const startupFiles = new Set();
  function visit(id) {
    if (startupModules.has(id)) return;
    startupModules.add(id);
    const chunk = manifest[id];
    const name = chunk?.file?.match(/^assets\/([^/]+\.js)$/)?.[1];
    if (!name || !sizes.has(name)) throw new Error(`missing static startup asset: ${id}`);
    startupFiles.add(name);
    for (const dependency of chunk.imports ?? []) visit(dependency);
  }
  visit('index.html');
  const startupBytes = [...startupFiles].reduce((sum, name) => sum + sizes.get(name), 0);
  console.log(`Total JavaScript gzip: ${totalBytes} / ${TOTAL_LIMIT} bytes`);
  console.log(`Entry JavaScript gzip: ${entryBytes} / ${ENTRY_LIMIT} bytes`);
  console.log(`Static startup JavaScript gzip: ${startupBytes} / ${STARTUP_LIMIT} bytes`);
  if (totalBytes > TOTAL_LIMIT || entryBytes > ENTRY_LIMIT || startupBytes > STARTUP_LIMIT) {
    throw new Error('gzip budget exceeded');
  }
} catch (error) {
  console.error(`Bundle budget: ${error.message}`);
  process.exitCode = 1;
}
