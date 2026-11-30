// The app's spoken chrome — the fixed lines a student hears read aloud.
//
// ⚠️⚠️ FIXED WORDING ONLY. These are recorded in a real voice, so a line that changes orphans
//    a clip and the app simply goes quiet on it with nothing to say so. Anything that varies
//    by animal, stage or subject — questions, prompts, feedback — is NOT recorded and is read
//    by the device's own synthesiser instead. 🚫 Never add a per-animal or per-stage string
//    here. If a line below needs rewording, re-record that one clip in the same breath.
//
// ⚠️ THIS FILE IS THE SINGLE SOURCE OF TRUTH. The recorder page (tools/wd-recorder) builds its
//    script from it and the app plays by key, so a key cannot exist in one and not the other.
//    scripts/check-voice.mjs fails if a key here has no clip, or a clip has no key.
//
// Keys are kebab-case and become filenames: public/voice/{key}.m4a.
export const VOICE_CHROME = [
  { group: 'Joining', items: [
    { key: 'ui-join-code',     text: 'Enter your class code to get started' },
    { key: 'ui-join-pick',     text: 'Choose your animal alias' },
    { key: 'ui-join-confirm',  text: 'Does that sound like you?' },
    { key: 'ui-join-go',       text: 'Join the expedition' },
  ]},
  { group: 'The map', items: [
    { key: 'ui-map-find',      text: 'Find the animals' },
    { key: 'ui-map-closer',    text: 'Get closer to unlock this animal' },
    { key: 'ui-map-unlock',    text: 'Tap to unlock' },
    { key: 'ui-map-found',     text: 'You found it' },
    { key: 'ui-map-progress',  text: 'Your progress' },
  ]},
  { group: 'Writing what you saw', items: [
    { key: 'ui-obs-write',     text: 'Write what you saw' },
    { key: 'ui-obs-hint',      text: 'Need a hint?' },
    { key: 'ui-obs-more',      text: 'Keep going, a few more words' },
    { key: 'ui-obs-enough',    text: 'That is enough words. You can keep going if you want to.' },
  ]},
  { group: 'Badges', items: [
    { key: 'ui-badge-earned',  text: 'Badge earned!' },
    { key: 'ui-badge-well',    text: 'What you did well' },
    { key: 'ui-badge-next',    text: 'Next time, try this' },
    { key: 'ui-badge-points',  text: 'Points' },
  ]},
  { group: 'Finishing', items: [
    { key: 'ui-col-badges',    text: 'Badges earned' },
    { key: 'ui-col-points',    text: 'Total points' },
    { key: 'ui-col-notyet',    text: 'Not found yet' },
    { key: 'ui-done',          text: 'All done. Nice work.' },
  ]},
  { group: 'Buttons', items: [
    { key: 'ui-next',          text: 'Next' },
    { key: 'ui-back',          text: 'Back' },
    { key: 'ui-start',         text: 'Start' },
    { key: 'ui-finish',        text: 'Finish' },
    { key: 'ui-yes',           text: 'Yes' },
    { key: 'ui-no',            text: 'No' },
    { key: 'ui-again',         text: 'Try again' },
    { key: 'ui-help',          text: 'I need help' },
  ]},
];

// Flat lookup: key -> text. What the app reads, and what the synthesiser falls back to.
export const VOICE_TEXT = Object.fromEntries(
  VOICE_CHROME.flatMap(g => g.items.map(i => [i.key, i.text])),
);
export const VOICE_KEYS = Object.keys(VOICE_TEXT);
