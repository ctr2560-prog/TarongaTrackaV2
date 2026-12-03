// check-voice.mjs — every spoken key has a clip, and every clip has a key.
//
// ⚠️⚠️ THE FAILURE THIS CATCHES IS INVISIBLE. A recorded line whose wording is edited, or a
//    key renamed, leaves the app asking for a file that is not there. It does NOT go quiet —
//    speak() falls back to the device synthesiser — so the only symptom is one line reverting
//    to a robot voice among the human ones, which nobody notices until a student hears it.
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

// Which pack a key belongs to, so a missing one names the page that records it.
const PACK = new Map([
  ...VOICE_KEYS.map(k => [k, 'chrome']),
  ...WD_VOICE_SCRIPT.map(l => [l[0], 'wd']),
]);
const expected = new Set(PACK.keys());
const onDisk = new Set(
  readdirSync('public/voice').filter(f => f.endsWith('.m4a')).map(f => f.slice(0, -4)),
);

const missing = [...expected].filter(k => !onDisk.has(k));
const orphan  = [...onDisk].filter(k => !expected.has(k));

console.log(`${expected.size} keys · ${onDisk.size} clips`);
if (missing.length) {
  console.error(`\n✗ ${missing.length} key(s) the app asks for with no clip — these fall back to the robot voice:`);
  missing.forEach(k => console.error(`    ${k}   (pack=${PACK.get(k)})`));
}
if (orphan.length) {
  console.error(`\n✗ ${orphan.length} clip(s) nothing asks for — a key was renamed or a line removed:`);
  orphan.forEach(k => console.error(`    ${k}`));
}
if (missing.length || orphan.length) {
  const packs = [...new Set(missing.map(k => PACK.get(k)))];
  packs.forEach(p => console.error(`\nRecord them:  http://localhost:5173/wd-recorder?pack=${p}   then  PACK=${p} bash scripts/finish-wd-voice.sh`));
  process.exit(1);
}
console.log('✓ every key has a clip, and every clip has a key');
