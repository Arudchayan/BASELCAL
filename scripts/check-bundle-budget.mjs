// Frozen production baseline: BASELCAL main 540bbe1, Node's default gzip.
import { readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const TOTAL_LIMIT = Math.floor(277591 * 1.10);
const ENTRY_LIMIT = Math.floor(204006 * 1.01);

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
  console.log(`Total JavaScript gzip: ${totalBytes} / ${TOTAL_LIMIT} bytes`);
  console.log(`Entry JavaScript gzip: ${entryBytes} / ${ENTRY_LIMIT} bytes`);
  if (totalBytes > TOTAL_LIMIT || entryBytes > ENTRY_LIMIT) {
    throw new Error('gzip budget exceeded');
  }
} catch (error) {
  console.error(`Bundle budget: ${error.message}`);
  process.exitCode = 1;
}
