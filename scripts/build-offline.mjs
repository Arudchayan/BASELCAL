import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const out = resolve(process.argv[2] ?? 'dist');
const read = (file) => readFileSync(resolve(out, file));
const manifest = JSON.parse(read('.vite/manifest.json'));
const files = new Set(['index.html', 'favicon.svg', 'manifest.webmanifest', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png']);
const visited = new Set();
function include(id) {
  if (visited.has(id)) return;
  visited.add(id);
  const { file, css = [], assets = [], imports = [] } = manifest[id];
  for (const asset of [file, ...css, ...assets]) {
    if (!asset.startsWith('assets/')) throw new Error(`Unexpected offline asset: ${asset}`);
    files.add(asset);
  }
  for (const imported of imports) include(imported);
}
// Only these views must open on an offline first navigation. Keep optional
// map, QR, and other dynamic chunks out of install-time network requests.
// Snapshot comparison and course information are lazy in the page, but must also open on a cold offline reload.
for (const id of ['index.html', 'src/CourseExplorer.tsx', 'src/Timetable.tsx', 'src/OfflineStatus.tsx', 'src/UnicalImportModal.tsx', 'src/ImportReportModal.tsx', 'src/planFile.tsx', 'src/CalendarPreview.tsx', 'src/TimetableChanges.tsx', 'src/CourseDetailsBody.tsx']) include(id);
const worker = readFileSync(new URL('./offline-worker.js', import.meta.url), 'utf8');
// Cache Storage preserves the HTML response headers as well as its bytes.
const hosting = readFileSync(new URL('../vercel.json', import.meta.url));
const hash = createHash('sha256').update(worker).update(hosting);
for (const file of [...files].sort()) hash.update(file).update(read(file));
const version = hash.digest('hex').slice(0, 20);
writeFileSync(resolve(out, 'sw.js'), `const VERSION = ${JSON.stringify(version)};\nconst PRECACHE = ${JSON.stringify([...files].map((file) => '/' + file))};\n${worker}`);
console.log(`Offline shell ${version}: ${files.size} files`);
