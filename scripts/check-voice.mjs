// check-voice.mjs — every spoken key has a clip, and every clip has a key.
//
// ⚠️⚠️ THE FAILURE THIS CATCHES IS SILENT. A recorded line whose wording is edited, or a key
//    renamed, leaves the app asking for a file that is not there — and the only symptom is
//    that the app goes quiet on that one line. Nobody notices until a student does.
//
//   npx vite-node scripts/check-voice.mjs
//
// ⚠️ vite-node, not node. content.js imports a module without a file extension, which Vite
//    resolves and bare Node does not — the same reason the other scripts in here use it.
//
// Exits non-zero on a mismatch, so it can gate a build or a commit.
import { readdirSync } from 'node:fs';
import { VOICE_KEYS } from '../src/data/voiceChrome.js';
import { WD_VOICE_SCRIPT } from '../src/modes/wildest-dreams/content.js';

const expected = new Set([...VOICE_KEYS, ...WD_VOICE_SCRIPT.map(l => l[0])]);
const onDisk = new Set(
  readdirSync('public/voice').filter(f => f.endsWith('.m4a')).map(f => f.slice(0, -4)),
);

const missing = [...expected].filter(k => !onDisk.has(k));
const orphan  = [...onDisk].filter(k => !expected.has(k));

console.log(`${expected.size} keys · ${onDisk.size} clips`);
if (missing.length) {
  console.error(`\n✗ ${missing.length} key(s) the app asks for with no clip — it will be SILENT on these:`);
  missing.forEach(k => console.error(`    ${k}`));
}
if (orphan.length) {
  console.error(`\n✗ ${orphan.length} clip(s) nothing asks for — a key was renamed or a line removed:`);
  orphan.forEach(k => console.error(`    ${k}`));
}
if (missing.length || orphan.length) {
  console.error('\nRe-record with:  npm run dev  →  http://localhost:5173/wd-recorder?pack=chrome');
  process.exit(1);
}
console.log('✓ every key has a clip, and every clip has a key');
