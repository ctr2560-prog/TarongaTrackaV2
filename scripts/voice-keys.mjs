// Prints the recording keys for one pack, in order. Used by scripts/finish-wd-voice.sh so the
// shell never keeps its own copy of the list.
//   npx vite-node scripts/voice-keys.mjs wd
//   npx vite-node scripts/voice-keys.mjs chrome
// ⚠️ vite-node, not node: the app's modules import without file extensions.
const pack = process.argv[2] || 'chrome';
if (pack === 'wd') {
  const m = await import('../src/modes/wildest-dreams/content.js');
  console.log(m.WD_VOICE_SCRIPT.map(l => l[0]).join('\n'));
} else {
  const m = await import('../src/data/voiceChrome.js');
  console.log(m.VOICE_KEYS.join('\n'));
}
