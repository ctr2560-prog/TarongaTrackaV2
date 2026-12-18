# Taronga Tracka — CLAUDE.md

## What is this project?

Taronga Tracka is an educational field-study app for school excursions to Taronga Zoo Sydney. Students use the app to make animal observations, complete missions, earn badges, and participate in class challenges. Teachers manage classes and track progress through a portal. A staff portal (Taronga admin) manages codes, approves submissions, and oversees the whole program.

The zoo-visit programme itself is called **Tracka Trek** (it was "Daily" / "At the Zoo" until
2026-10-17). ⚠️ It is the only programme with **no** `sessionType` on its class documents — it is
the absence of the others — so its internal key is still `daily` and renaming that key would
orphan every class ever created. See **Programme names** below.

There is also **ZooSnooz** — a separate night-mode variant with NFC stations, keeper interactions, video recording, and a documentary stitching pipeline, sharing the same codebase.

There is also **ZooYard** — a self-attest, no-GPS "at school" program for classes that can't visit the zoo (built for NSW DoE devices, which block geolocation). Students work through **eight** habitats in their own schoolyard, each one ending in a real citizen science build. See the ZooYard Deep Reference section below.

There is also **Evolve** — a Stage 6 (Year 11/12) twilight excursion supporting the Life Ready course. Five animals are five chapters of one story about leaving school; students write a reflection and film a piece to camera at each, which stitch into a single short film they keep. Deliberately has no points, badges or marks. See the Evolve Deep Reference section below.

There is also **Wildest Dreams** — a video-first mode for diverse learners, particularly school support units. Students watch an animal, choose what they want to show about it, and film a short piece; the clips stitch into one documentary, "My Wildest Dreams", that they keep. No quiz, no score, no marks, no badges, no leaderboard, and no required writing **or speech**. Lives entirely under `src/modes/wildest-dreams/`. See the Wildest Dreams Deep Reference section below.

Live URLs: **tarongatracka.com.au** (GitHub Pages, auto-deploys from `main`) and
**tarongatracka.web.app** (Firebase Hosting, manual deploy). Firebase project: `tarongatracka`,
region: `australia-southeast1`. ⚠️ See **Build & Deploy** — these two drift apart.

---

## 📍 CURRENT STATE — every line checked against the source on 2026-12-19

⚠️⚠️ **THIS BLOCK IS THE AUTHORITATIVE STATUS. The dated "Where we left off" sections below are a
journal: each was true when written and several have been superseded.** The old "⚠️ Do these
first" list (still further down, kept for its reasoning) had items marked 🔴 open that shipped
weeks ago, and one that described a file as lacking a mechanism it now has. **Where this block
and a dated section disagree, this block wins** — every claim here was re-derived from the code
on 2026-12-19, not remembered.

🚫 **Do not add a new status list. Update this one, and date what you change.** A second status
list is how the first one went stale.

### Proven on a real device
| What | Evidence |
|---|---|
| ZooSnooz documentary, end to end | Safari + Chrome on iOS, with screen locks, Cameron 2026-11-07 |
| ZooSnooz film built on the server | the Taronga trial, 2026-11-17 |
| **Wildest Dreams, end to end** | ⚠️ **Found in the bucket on 2026-12-19, never recorded in this file.** `TTKUQ7/Bilby` completed a full run on **2026-11-29**: three clips stitched into a 3.1MB film, keepsake record written with a souvenir token. ✅ It also confirms the path migration works in WD — `filmURL` holds a bare storage path, not a URL |
| Evolve canvas viewfinder | Cameron, 2026-12-18 — the first run that held its size |
| Class code accepted first try | Cameron, 2026-12-18 |

### Live, but NEVER proven on a phone
- 🔴 **No iPhone has ever produced an Evolve clip.** Every clip in the bucket is Chromium-encoded,
  so every "iPhone test" on record was a laptop or device emulation. Evolve runs on student phones
  at a twilight excursion — that is precisely the exposure.
- 🔴 **No iPhone has produced a Wildest Dreams clip either.** ⚠️ The "exactly one clip in
  existence" line elsewhere in this file is **out of date** — as of 2026-12-19 the bucket holds
  four objects: `TTKUQ7/Wallaby/lion.webm` plus `TTKUQ7/Bilby/{koala,tiger,film}.webm`. But all
  four are **WebM**, and iOS records MP4, so all four came from Chromium. 🚫 Do not read "a film
  was produced" as "it works on a phone".
- 🟡 **The 39 Wildest Dreams voice clips have never been listened to.** They are verified by
  measurement only — real audio, sane duration, sane words/sec, decoded peak under -0.5 dBFS.
  The biggest trims, so the likeliest to have clipped a word: `wd-offline`, `wd-saved`,
  `animal-koala`, `animal-gorilla`.

### Open, in priority order

1. 🔴 **ZooSnooz AND Wildest Dreams still show a live `<video>` as the viewfinder, so both carry
   the WKWebView toggle bug Evolve just spent a week on.** Verified 2026-12-19:
   `EvolveScreen.jsx` is the **only** canvas preview (`previewCanvasRef`, `.ev-cam-canvas`);
   `ZooSnoozScreen.jsx:3770` and `modes/wildest-dreams/components/Recorder.jsx:201` both render
   the stream straight into a `<video>`. If either shrinks on record, **the canvas is the fix**,
   and copying it is mechanical — see the Evolve section directly below. 🚫 A fix in one does not
   reach the other.
2. 🔴 **Any student record can be read or altered by anyone, and App Check is the only thing in
   the way.** This is documented at length in `firestore.rules` and is not a rules tweak: closing
   it means routing student writes through a Cloud Function. Measured 2026-12-19: 134 student
   records across 16 classes. ⚠️ **Confirm App Check is set to *Enforced*, not *Monitored*, for
   both Firestore and Authentication** — the whole posture rests on it and it cannot be read from
   the CLI with local credentials.
3. 🟡 **Listen to the voice pack** (above).
4. 🟡 **Microsoft sign-in** is agreed with Taronga and not built — they supply a client ID and
   secret and allow the redirect; then it is one `defaultSupportedIdpConfigs` call and a button.
5. 🟡 **There is still no automatic deletion of anything.** The parent letters were corrected to
   describe that truthfully. 🚫 Never restore a retention claim to a letter before the job exists.
6. ⬜ **Carried over from earlier sessions, not re-verified on 2026-12-19:** the English story
   timeline reveals its MCQ underneath rather than on its own page, and the Stage 1–2 Dingo Quiz
   screen (`screens/missions/DingoMission.jsx`) has never been reworked.

### 🔒 Security check run 2026-12-19 — clean, and how it was done

Asked "how do I tell if Tracka has been hacked?", so this is the repeatable procedure.

| Checked | Result |
|---|---|
| Served bundle vs source | `index-BDDaXmyh.js` on tarongatracka.com.au is **byte-identical** to what `main` builds — Vite hashes on content, so this proves the live site is the source |
| Live HTML third-party origins | Google Fonts only; one script, one stylesheet |
| Commits / authors | all 519 from Cameron's four machines; no force-push in the reflog |
| Collaborators, deploy keys, webhooks, Actions secrets | one (him), none, none, none; workflow untouched since 3 May |
| Deployed functions vs source | **11 both sides, exact match** — no rogue function |
| `staffAdmins` | 5, all invited by Cameron or his DET account |
| `accessCodes` | 90, one still flagged active (`ROAR-1801`) but expired 7 July — dead |
| `adminAuthAttempts` | one entry, count of 1, 3 October — no brute force |

⚠️ **What this procedure CANNOT detect: a quiet read of student data.** Reads leave no trace in
Firestore, and open item 2 above is exactly that surface. "No evidence of compromise" here means
no evidence of **tampering**.

⚠️ **App Check enforcement cannot be read with local Application Default Credentials** — the API
returns `SERVICE_DISABLED` for want of a quota project. Check it in the Firebase Console.

**Two accounts worth a human's eye** (Cameron knows the names; the code cannot tell staff from
student, because NSW DET uses the same address format for both): `www@det.nsw.edu.au` signed up
2026-12-11 and created nothing, and five teacher accounts appeared 12-13 → 12-15, each creating
one class, with `8SCI2026` created twice by two different accounts.

### Verified counts (2026-12-19)
37 screens · 11 missions · 15 components · 17 utils · 11 Cloud Functions · 23 Firestore
collections · 16 classes · 134 student records · 16 teacher accounts · 5 staff admins.
🚫 Do not quote a count from a dated section below without re-checking it.

### ⚠️ This file is 5,500 lines and ~370KB

It loads into context in full, every session. Everything in it is hard-won and none of the bug
rules should be deleted — but the dated journal sections are the bulk of it and the oldest are
largely superseded by the rules they produced. **If it needs to come down, the split is
`CLAUDE-history.md` for the dated narrative, with every ⚠️/🚫 rule staying here.** Not done
unilaterally: the judgement of which line is a lesson and which is narrative is Cameron's.

---

## Where we left off (2026-12-16 → 12-18) — the viewfinder, and three ways to be locked out

### ⚠⚠⚠ THE EVOLVE VIEWFINDER IS A CANVAS NOW. DO NOT TURN IT BACK INTO A `<video>`.

**Symptom.** On the record screen the camera picture drew at roughly **58%** of its correct
size, centred, with black on all four sides. Cosmetic — the recorded clip was always right,
because the recorder reads the **MediaStream** and never the element — but it is the student's
entire view of what they are filming.

**It took SEVEN failed attempts, and every one of them was aimed at the wrong thing.** The
reflow, the `aspect-ratio` removal, `cover`, pixel sizing from JS, the flex item, sizing the
frame from the stream, the timed repaints. All of them adjusted the FRAME. Three measurements
from the device, taken in Safari Web Inspector with the phone plugged in, ended it:

| measured on the phone | before Record | after Record |
|---|---|---|
| `stage` / `cam` / `video` boxes | 335x314 / 275x314 / 275x314 | **identical** |
| `window` | 375x679 | **identical** |
| stream `videoWidth x videoHeight` | 720x1280 | **identical** |

Nothing moves. Not the layout, not the viewport, not the camera. The box was always correct and
the picture inside it was being painted wrong.

⚠⚠ **AND EVERY EVENT TOGGLES IT.** Flipping the camera flips it, pressing Record flips it, a
forced repaint flips it — normal to shrunk AND shrunk to normal. That is what makes it
unfixable from CSS: **you cannot settle a toggle by toggling it**, and nothing in JS can read
which of the two states the compositor is in, so no nudge, resize or re-timing can reliably land
on the right one.

✅ **The fix: stop asking WebKit to draw the video.** The stream is drawn to a `<canvas>` every
frame, at a size we choose, with the contain maths in code. There is no video layer on screen to
mis-scale. Same video-into-canvas pattern the ZooSnooz stitcher already uses on these devices.

🚫 **The `<video>` must stay in the DOM and stay PAINTED** — 2px at `opacity: 0.01`, never
`display:none`, `visibility:hidden` or zero size. Each of those stops the decode on iOS and
`drawImage` gets nothing. Same trap as rule 0z; it has now cost this project two days once and
a week of back-and-forth here.
⚠️ Only the **preview** is mirrored, inside the canvas. The clip is never mirrored.
⚠️ **ZooSnooz AND Wildest Dreams both still show a live `<video>`, and neither has been tested
for this.** Verified 2026-12-19: Evolve is the only canvas preview in the app. If either shrinks
on record, the canvas is the fix there too — and a fix in one does NOT reach the other, exactly
like the two client stitchers.

⚠⚠ **THE METHOD LESSON, WHICH IS THE EXPENSIVE PART.** Six of the seven attempts were shipped on
a plausible mechanism without ever observing the device. The bug is WKWebView-only: desktop
cannot reproduce it and automation cannot drive `getUserMedia`. **Chrome on iOS is WKWebView and
exposes no remote debugging at all**, so the only routes to real data are Safari on the phone
with the Mac's Web Inspector, or a temporary on-screen readout behind a URL flag. Reach for one
of those FIRST on any iOS-only rendering bug.

### Three ways a device could lock you out of the portals

⚠⚠ **A SAVED STUDENT SESSION USED TO MAKE THE STAFF AND TEACHER PORTALS UNREACHABLE.** Two
mechanisms swallowed them: `App.jsx` short-circuits on `sessionType` BEFORE the screen switch,
and `AppContext`'s initial screen returns `'map'` whenever a student session exists, BEFORE it
reads the URL. So anyone who had once joined a class as a student on that browser could type
`/adminLogin` and get the student's programme, with nothing on screen to say why. Both now defer
to `MODE_EXEMPT_SCREENS` in `src/constants/screens.js`. 🚫 Never add a student screen to that list
— a reload must still drop a student back into their session.

⚠️ **Tracka Trek had no way out of a session at all.** `clearStudentSession` had exactly one
caller for that programme, `SubmissionCompleteScreen`, so a session could only be ended by
finishing the excursion. Every other mode has a Leave control; the student map now has one too,
quiet and behind a confirm. ✅ It clears LOCAL keys only — the work is in Firestore under the
class code and alias, and re-joining restores it.

⚠️ **Clearing cache does not disable extensions.** A staff member could not reach the dashboard
in normal Chrome but could in incognito, after clearing everything. Incognito disables
extensions; clearing browsing data never does. An extension was injecting into the page and
crashing the dashboard. **"Works in incognito, fails normally, clearing data changes nothing" is
an extension, every time.**

### ⚠⚠ A CRASH USED TO LOOK LIKE A KOALA VIDEO

There was **no error boundary anywhere in this app**. The splash lives outside `#root` in
`index.html` and is only ever hidden by JavaScript, so any throw on any screen unmounted the
tree, left nothing to dismiss the splash, and the user sat looking at a full-screen animal video
with no message and nothing to click. `components/ErrorBoundary.jsx` now catches it, hides the
splash itself, and **shows the real error text** — a staff member who can read "X is not a
function" can report it; "Something went wrong" cannot be acted on.

### The class code field dropped characters on iOS

The field is controlled and uppercases every keystroke while iOS is auto-capitalising and
running predictive text: the keyboard inserts a character, React replaces the value, and the
pending composition is discarded. Students had found the workaround themselves — backspace and
retype. Fixed with `autoCapitalize="characters"` (so the keyboard produces what the transform
wants and there is nothing to replace) plus `autoCorrect`, `spellCheck` and `autoComplete` off.
🚫 Do not strip those because the field "looks fine on a laptop" — a desktop keyboard has no
composition step and cannot reproduce it.

### Also shipped

- **The Evolve How-to opens with the mode.** It was gated on the resume read (`readStudent()`
  with a retry, seconds on a poor connection), so it dropped on top of a student who had already
  started reading. The flag is in localStorage, so it is decided at mount. 🚫 Do not move it back
  behind the resume read.
- **"Before and after" is two class bars** on the teacher's class screen, with the "two separate
  tests" disclosure on an info control beside the heading. 🚫 Never label the gap as an
  improvement score. There is deliberately **no delta chip**: the difference of two percentages
  is percentage POINTS, and the real English class is 30 → 100, which a chip called "+70%
  growth" when the relative change is +233%.
- **The class sidebar lost its scaffolding**, not its content: four labelled sections to two, the
  duplicated class name and school gone, and the GPS panel reduced to a labelled switch. It fits
  without scrolling now — 732px of content in an 801px viewport.
- **Wildest Dreams speaks in a real human voice.** All 39 clips recorded and converted, closing
  the macOS "Karen" licensing problem. ⚠⚠ The trim needs DIFFERENT rules at the head and the
  tail: `silenceremove` stops at the first sample over its threshold, and a keyboard click is far
  over it, so `animal-kangaroo` shipped as 1.77s of which the first **1.08s** was a click and
  room tone. `start_duration` steps over the click — but the same value on the TAIL cut the ends
  off sentences. 🚫 Never collapse HEAD and TAIL into one variable.
- **"Take a photo instead" was removed** from Wildest Dreams at Cameron's call. It had been
  recording four seconds of live camera because the paint loop repainted from the live `<video>`
  rather than the grabbed frame. The recording ceiling (`WD_MAX_RECORD_SECONDS`) stays.

---

## Where we left off (2026-11-17 → 11-19) — the first ZooSnooz trial, and what it broke

**ZOO CREW SRHS, class `ZOR3FZ`, 17 November, 10:50am–12:30pm.** The first ZooSnooz run with a
real group. Twelve students joined, nine filmed, 26 clips reached Storage. Cameron's verdict on
the day was that the app had lost half the videos.

⚠️⚠️ **IT HAD LOST NOTHING. 25 of the 26 files were perfect** — about 300 frames each, a clean
ten seconds, audio intact. Every observation was saved. The single casualty was one sun-bear
clip of 7 frames, where the recording stopped early.

🚫 **EVERYTHING THAT FAILED, FAILED ON THE WAY BACK OUT, NOT ON THE WAY IN.** That is the lesson
of the whole day and it is the fourth time this codebase has produced it: capture works,
read-back is where the silent failures live. A first trial that looks like data loss and is not
is still a first trial that loses the room.

### ⚠️⚠️ ONE NAME PER STUDENT — THE BUG THAT MADE IT LOOK LIKE DATA LOSS (`427df78`)

The clip upload filed under a **stripped** alias while every reader looked under the Firestore
doc id, which keeps spaces:

```
zoosnooz/ZOR3FZ/Snow_Leopard/tiger.webm   ← what the upload wrote
zoosnooz/ZOR3FZ/Snow Leopard/tiger.webm   ← what the teacher's clip modal probed
```

So **single-word aliases played and two-word aliases showed nothing** — Cheetah, Giraffe and
Quokka fine; Snow Leopard, Red Panda, Red Kangaroo and Little Penguin empty. Three and three,
which is exactly what "some play and some don't" looked like from the teacher's chair.

The proof is in the data and it is worth knowing how it reads: **`Red Kangaroo`'s documentary
sits in `Red Kangaroo/` while their clips sit in `Red_Kangaroo/`** — same student, two folders,
because the documentary upload used `safeStudentId` and the clip upload did not.

✅ ZooSnooz now uses `safeStudentId` like Evolve, Wildest Dreams, ZooYard and its own
documentary. `legacyStoragePath()` in `utils/helpers.js` is the old form, and **readers must try
it second** — `findMediaPath` takes an array of bases for exactly this. Measured against the live
class: the teacher could reach **16 of 27 clips before, 27 of 27 after.**
🚫 Do not drop the legacy base until every pre-11-17 clip is migrated.

### The clip pointer was being erased, every time (same commit)

`zoosnooz.{animalId}` was written as a whole OBJECT on a dotted path, and **a dotted path given
an object replaces the entire map** — deleting the `videoURL` the upload handler had written
seconds earlier from a different code path. **22 of 23 clips had no pointer.** The one survivor
was a clip whose upload happened to finish last.

✅ It writes leaf paths now, which merge. ⚠️ `videoCompleted` is only ever raised, never lowered:
after a reload the in-memory URL is empty, and writing `false` there would deny a clip that is
sitting in Storage.

### ✅ `getMediaUrl` IS FIXED, AND THAT UNBLOCKED THE STITCHER

The student branch compared the Storage path against the doc id and so 403'd every alias with a
space — the 🔴 that sat open from 2026-11-02. It now accepts both spellings of **that student's
own** folder. 🚫 Not a wildcard: it is derived from their own id and cannot widen to anyone else.

That fix is what made the third recovery step possible. A clip lives in three places — page
memory, the device's IndexedDB cache, and Storage — and the stitcher could only ever reach the
first two, which is why Giraffe's documentary came out as **cards and no footage while all four
clips sat safely uploaded**. ⚠️ The Storage attempt is on an 8-second deadline: both calls are
network calls with no deadline of their own (the Storage SDK retries a failed `getMetadata` for
about two minutes) and it runs BEFORE the first frame is recorded.

### Clips run 20 seconds (`25de587`), and can be redone (`860b6cc`)

`ZZ_CLIP_SECONDS` is one constant now. ⚠️⚠️ **It is not a free number.** The student's film is
captured in REAL TIME, so this sets how long the phone must stay awake and in the app while the
film builds — about two minutes at 20s, three at 30s. 🚫 Do not raise it again without moving
the build off the phone.

**Film again** on the preview screen, and the part that would have bitten: both takes write the
SAME Storage path, so the retake **cancels the upload it replaces** or a slow first upload lands
afterwards and quietly reinstates the rejected take. A cancel is not reported as a failure, and
the rejected blob URL is revoked.

### ⚠️⚠️ THE NIGHT IS PICKED BACK UP NOW, NOT HELD IN MEMORY (`d435edf`)

`zzCompleted` started at `{}` on every mount and was **never read back**. Students filmed several
animals, left the app to use the phone's own camera, and came back to a blank map — while all of
it sat in Firestore. On a school handset this is routine, not an edge case: the OS kills a
backgrounded tab and the app reloads from nothing.

Three things return: the completed animals from Firestore, the clips from the **device's own
cache** (no network, so a student in the dark with no signal still gets their night back), and
the observation they were part way through typing, drafted to `localStorage` as they write.
⚠️ The draft matters more than it looks: ten words minimum, typed on a phone, in the cold, in
front of an animal that has moved on. 🚫 Never treat page memory as the record of what a student
has done.

✅ **PROVEN ON A REAL HANDSET, 2026-11-22.** Cameron ran a full ZooSnooz pass on an **iPhone**,
deliberately dropping in and out of signal and leaving the app for long stretches, and nothing was
lost: *"it worked so well ... it all worked well."* That is the first end-to-end confirmation of
this mechanism outside a desk, and it is the exact failure that lost the room on 17 November.
⚠️ It is **one person on one iPhone**. It says nothing about the **Oppos** (see the trial list
below), nothing about five animals at class scale, and nothing about the dark.

### ⚠️⚠️ A TEACHER BUILDS THE FILM ON THE SERVER (`41c4598`)

`buildZooSnoozFilm` — a Cloud Function that assembles a student's documentary from the clips
already in Storage. The button is at the foot of the student modal in `ClassDetailsScreen`.

🚫 **DO NOT "SIMPLIFY" THIS BY REUSING THE BROWSER STITCHER.** The student's own stitcher
captures a canvas in real time; doing that in a teacher's tab inherits every failure mode it
has, including the one that produced a cards-only film on the night. Here nothing is captured —
ffmpeg composes the frames as fast as the machine allows.

| piece | where |
|---|---|
| `functions/film/cards.js` | the intro, animal cards, header/footer overlay and outro, drawn with `@napi-rs/canvas` |
| `functions/film/build.js` | find clips, download, render, ffmpeg, upload |
| `functions/film/assets/` | DM Sans + Taronga Headline, the animal photos, badges and logo |

⚠️ `cards.js` is a **PORT** of the canvas code in `ZooSnoozScreen.jsx`, not a new design — every
number comes from there, and it was checked against a browser-rendered card of the same animal.
🚫 Changing a colour, size or offset on one side alone makes a class with one of each.
⚠️ Skia has no CSS filters and no `letterSpacing`: the photo's `brightness(0.46)` is a black veil
at the matching opacity, the white logo is punched out of a white rectangle, and the spaced label
is drawn a character at a time. ⚠️ Each weight of DM Sans is registered as **its own family**,
because Skia will not synthesise 600 from 400 the way a browser does.
⚠️ No `ffprobe` — `ffmpeg-static` ships ffmpeg alone, so the frame count is read off ffmpeg's own
stats line. ⚠️ Memory is 2GiB because `/tmp` is a RAM disk.

✅ **Output is MP4/H.264, not the WebM a phone records.** A WebM opens in neither QuickTime,
Safari, PowerPoint nor iMovie — the trial films had to be converted by hand before anyone could
watch them. Verified in production on `Red Panda`, whose clips are in the **legacy** folder: 43s,
13.6MB, both records repointed at the MP4.

### The writing, the questions and the clip brief (`8810425`, `dfb8208`, `b4c9d79`, `1d4b274`)

All from the students after the trial.

⚠️⚠️ **THE PROMPT, THE HINT PANEL AND THE SCORER ARE ONE INSTRUCTION IN THREE FILES.** The
prompts in `data/zoosnoozAnimals.js` all said *Explain how…* at Stages 3-5; the hint panel in
`ZooSnoozScreen.jsx` said "Why does this happen?"; and `calculateZzBehaviourScore` marks against
**behaviour verbs** — walk, rest, sniff, stalk — with `calculateZzDetailScore` marking body
parts, surroundings and senses. The students were being pulled away from exactly what earns
marks, which is visible in the trial: **behaviour averaged 2.4–2.9 out of 5** while the writing
itself was fine. 🚫 Change one of the three and you have given a class two different tasks.

✅ All twenty prompts ask for an observation now; the depth scales with the stage, the task does
not. The clip is a piece to camera with three choices — something they just watched, a fact from
the keeper or the signage, or why the animal is worth saving.
⚠️ **Only the FIRST LINE of `filmingGuidance` reaches the student**, so line one carries the
whole brief. ⚠️ `fact` and `filmingGuidance` need per-stage overrides or a Stage 2 rewrite lands
on Stage 5.

**The questions were too hard and the data says so: 17 of 29 right first time, the rhino 4 of 9,
against a 25% guess rate.** Every option was a full clause, so four of them made a reading
comprehension task out of a question about an animal standing in front of the student. Longest
option is now three words, average 1.6, and every stem names what the student just did with the
device.

⚠️ Two giveaways that short options make easy to introduce, and which are checked: the correct
answer is never conspicuously the longest, and the correct index is spread **exactly five each**
across the four positions. A class that learns to pick the long one has stopped looking at the
animal.

🚫 **NEVER WRITE AN OPTION THAT CAN ONLY BE REACHED BY QUOTING THE APP BACK AT ITSELF.** Stage 5
rhino asked students to recall the keeper insight's own metaphor ("armour and engine") — that
marks a turn of phrase, and it is unanswerable for a class whose keeper said it differently.

### What the trial did NOT test, and what to watch next

- It ran in daylight, one group, personal phones. Not dark, not tired, not thirty students, not
  the Taronga Oppos. ⚠️ An iPhone records **H.264 MP4** and the Oppos record **VP9 WebM** — a
  pass on one is not a pass on the other.
  🟡 **Partly closed 2026-11-22**: a clean solo run on an **iPhone**, across signal drops and long
  absences from the app (see the resume section above). 🚫 Do not read that as the Oppos passing —
  **no Android handset has ever been run**, and that is now the single biggest untested surface
  before a real night.
- **Nobody reached the fifth animal.** Every student did four or fewer. Content length or
  schedule — the fix differs and nobody knows which yet.
- **Three students shared one handset** (Quokka, Koala, Zebra, same `deviceUid`). Progress,
  "New device" and souvenir access are all per device.
- The **ten-word minimum** was set for an explanation task. Students wrote a median of 14 words,
  several landing on exactly 10. Worth revisiting after a run on the new prompts, not before.
- ✅ **Local development against Firestore WORKS NOW (2026-11-23).** App Check is enforced, so
  localhost had its reads refused. Fixed with a **fixed** debug token: `VITE_APPCHECK_DEBUG_TOKEN`
  in `.env.local` (gitignored by `*.local`), the same uuid registered under Firebase Console →
  App Check → the web app → Manage debug tokens. ✅ Proven from `localhost:5173`: a real
  `classes` query returned documents, and a Storage probe answered `storage/object-not-found`
  rather than `storage/unauthenticated` — i.e. it reached the rules.
  ⚠️ **Prefer the fixed token over `VITE_APPCHECK_DEBUG=true`**, which makes the SDK mint a new
  random one every time site data is cleared, each needing another trip to the Console.
  ⚠️⚠️ **BOTH ARE NOW GATED ON `import.meta.env.DEV`, and that guard closed a real hole**: the old
  flag had none, so a `VITE_APPCHECK_DEBUG=true` left in a build environment would have shipped a
  PRODUCTION bundle asking Firebase to accept a debug token — App Check off for every student,
  with nothing on screen to say so. Verified the token and the whole branch are absent from
  `npm run build` output.
  🚫 **A debug token is an App Check bypass for whoever holds it.** Never commit one, never put
  one in CI, and remove it from the Console when a machine stops needing it.
  ⚠️ Registering one needs the project owner (**thebiologybloke@gmail.com**) and is the one step
  that cannot be done from here — the sandbox refuses to mint a cloud access token. The exact
  `debugTokens` POST is in the session log; the Console does the same job.
  ⚠️ The `zz-*.mjs` scripts are still dead — they send no App Check token at all. This fixes the
  BROWSER on localhost, not Node scripts.

---

## Where we left off (2026-11-13 → 11-17) — the teacher portal

Three pieces, all on the teacher side, all shipped and live on tarongatracka.com.au.
Cameron redesigned the dashboard himself on 11-13 (`c4cecfe`); the class screen, the Wildly
panel and the tutorial followed here.

### Class details is three tabs now (`1b4db9d`)

**It was 4,217px of page — 6.2 screens — with three real headings.** Everything else was a
grey all-caps micro-label, so a teacher scrolled past entire sections without seeing them.
Measured rather than guessed, which is what made the case.

Split into **Overview / Students / Responses** (1.5 / 1.4 / 3.5 screens), one `CD_TABS`
array and an `onTab()` helper gating each section.

⚠️⚠️ **A MODE ONLY GETS A TAB IF IT HAS CONTENT FOR ONE.** `CD_TABS` is empty for Evolve
and Wildest Dreams (one table each, nothing to split) and is Overview + Students for
ZooSnooz and ZooYard (no MCQ analysis). 🚫 Do not "make it consistent" by giving every
mode three tabs: two of them would be empty, and an empty tab reads as missing data.

⚠️ **Wildest Dreams was rendering five stat cards of zeros, including "0% average quiz".**
It has no points, badges, quizzes or marks by design, so a class that was doing fine looked
like it had failed. Evolve had been excluded from those cards years ago; WD never was —
**the exclusion trap again, on a fourth surface.** 🚫 Never add stat cards back for a mode
that has nothing to total.

⚠️⚠️ **THE ACTIONS COLUMN IS A FIXED `296px` AND MUST STAY ONE.** `CD_COLS` is a grid
template, and `auto` or an `fr` track **floors at its content**: the single row carrying an
extra New device button widened its own column and that row alone fell out of alignment with
the other nine. **It has now been fixed twice** — the second time after `minmax(220px,auto)`
was used as the fix. Verified by measuring that all ten rows start their Points column at
exactly 549px. 🚫 Do not widen a column by making it `auto`.

Also fixed there: the radar chart's "Accuracy" label was clipped (the labels sit at 1.28x
the radius, outside a `0 0 160 160` box — the **viewBox is padded to `-16 -6 192 178`**, the
chart is not resized), `evolve-sydney` printed as a raw key, and Restore/Delete were icon
only and unreadable, now labelled buttons.

### The Wildly panel fills its column (`ffa606a`)

`.td-split` stretches and `.td-plan` is a flex column, so the promo takes `flex: 1` and both
columns end on the same line (measured: 737px each). It is the one **dark** panel in the main
column, which is the point — white lockup, headline, one line, and a gold Open Wildly button
pinned to the bottom. Uses `wildly-logo-white.png`, which was already on disk and unused.
🚫 The colour logo has a white background and would show as a white box on the green.

### ⚠️⚠️ THE TEACHER TUTORIAL IS LIVE NOW, NOT SCREENSHOTS (`63b82b8`)

**It was five `.webp` screenshots of a dashboard that no longer existed.** The portal was
redesigned on 11-13 and the pictures were not, so a first-time teacher was shown a layout
they could not find. **A screenshot tour goes stale silently** — that is the reason to stop
having one, and it is why `public/images/teacher-tutorial/` (18 files, 4.6MB) was deleted.

Nine steps spotlighting the real elements, with the page dimmed and **completely
unclickable** — Cameron's call: only Skip tutorial, Back and Next reach anything. Verified
by asking the browser what a real click would land on at each control, not by eye.

⚠️⚠️ **EVERY STEP ANCHORS ON A `data-tour` ATTRIBUTE, NEVER A CLASS NAME.** They are
load-bearing, in `TeacherDashboardScreen.jsx` (`hero`, `classes`, `plan`, `wildly`, `points`,
`nav`) and `TeacherHelpBot.jsx` (`help`). Remove one and that step **disappears with a green
build and nothing on screen to say so** — a missing target is dropped rather than shown
against nothing, which is the right failure and an invisible one.

⚠️⚠️ **THE TARGET LIST IS SETTLED ONE FRAME AFTER MOUNT, AND THAT FRAME IS NOT OPTIONAL.**
The component mounts in the **same commit** as the dashboard it describes, so at its first
render **none of its targets are in the document yet**. Filtering there left only the two
steps that have no target, and a nine step tour rendered as **"1 of 2"**. 🚫 Do not move that
work back into render.

⚠️ **The card never sits on top of what it points at**, and getting there took two passes: a
big target is scrolled to the **top** rather than centred (a centred target leaves half a
screen underneath and the card needs most of it), and where even that will not fit the
**spotlight shortens** instead of being covered. Checked on an empty account and on one with
17 classes: no overlap on any step, every card fully in view.

**"The first time you ever log in" is a fact about the ACCOUNT, not the laptop.** It writes
`tourSeen` on `teachers/{email}`, keeps localStorage as a fast local copy, and carries an old
`teacherTutorial_*` flag up to the account so nobody who sat through the old one gets this
one. ⚠️ It **waits for the teacher document** rather than guessing, and starts anyway after
4s if it never arrives — never showing it at all is the worse of the two failures.
✅ Proved by wiping every local flag on a real account: the tour still stays shut, which only
the stored record can be doing.

**The help bubble opens with "Show me around this page"**, which replays it. The two
components meet at one named event (`TOUR_EVENT`), so neither depends on the other, and the
button only renders where the tour has something to point at. A replay writes nothing.

⚠️ **`demo@zoo` always gets the tour and never records it.** That is how it is shown to a
room, and how to look at it without clearing anything.

### The help bot answers about the app that exists (`e349946`)

Rewritten against the real screens, 17 answers to 26. **It was telling teachers to enter a
"Taronga Access Code" that no longer exists**, pointing at a "Classes tab" and an "Analytics
tab" that are not there, putting Who's Who and teacher feedback on the wrong screens, and
claiming the zoo WiFi unlocks enclosures. A help bot that describes a previous version of
the app is worse than no help bot: the teacher believes it and goes looking.

⚠️⚠️ **FIRST KEYWORD MATCH WINS, SO THE ORDER OF `RESPONSES` IS BEHAVIOUR.** Specific
entries sit above general ones — consent above ZooSnooz (a filming question contains the
word *video*), school points above scores (it contains the word *points*), restore above
join — and the catch-all stays last. 🚫 Do not append a new answer at the top for
convenience. Found by running 29 real phrasings through the matcher in Node, which is how
"a student needs to re-join" and "how do students finish" were both landing on the join
answer.

### The class screen is one screen now, in two palettes (`d14021a`, `f3df23f`)

**ZooSnooz had a parallel implementation of the same screen.** `CD_CSS` is now tokenised
(`--cd-bg`, `--cd-card`, `--cd-line`, `--cd-ink`, `--cd-muted`, `--cd-accent`, `--cd-chip`,
the `--cd-good/warn/info/side-*` families) with one `.cd-root.is-night` block redefining the
tokens, so night mode is a palette and not a second screen. ZooSnooz now shares the header,
meta row, join-code button, tabs, stat cards, panels and table.

⚠️ **`<style>{CD_CSS}</style>` IS UNCONDITIONAL AND MUST STAY SO.** It used to be
`{!isZZ && ...}`, which is why ZooSnooz's own back buttons rendered as **grey default browser
buttons** — the sheet that styled them was deliberately withheld. `nightStyle()` and its nine
call sites are gone; those panels are `.cd-panel`.

⚠️ **An inline `color` beats the night rule**, every time. The topbar title was dark-on-dark
under `.cd-root.is-night` because of an inline `var(--t-deep)`; that is what `.cd-brand` and
`.cd-brand-sub` exist for. 🚫 Do not style anything inside `.cd-root` inline.

ZooSnooz's student table was rebuilt on `.cd-table`/`.cd-row` with its own
`CD_COLS_ZZ` and **gained Restore / New device / Delete, which it had never had** — a
ZooSnooz teacher previously had no way to restore a student. Measured: 22 rows all starting
at 583px.

**There is exactly one way back out of a class: `All classes` in the sidebar.** A `.cd-back`
pill above the class name was added and then removed at Cameron's request ("remove the
bubbles") — the sidebar control is on every class screen already, and two of them read as
two different destinations. 🚫 Do not add a second one.

### ⚠️ CREATE A CLASS SHOWS THE PROGRAMME, IT DOES NOT NAME IT (`5cdead9`, `c1ceb6c`)

**The programme was a row in a dropdown.** Five programmes that differ in where they happen,
who they are for and whether anyone is marked, chosen from five words. Rebuilt with `CC_CSS`
as three numbered steps: programme cards, a segmented stage/subject, then consent, with a
live summary above the Create button.

⚠️⚠️ **A PROGRAMME CARD NEEDS A PHOTOGRAPH AND A PLAIN LINE, NOT JUST A NAME.** Each entry
in `PROGRAMMES` carries `img` (16:9, from `/images/screenshots/`, under a bottom gradient
scrim with the name in Taronga Headline over it), `what` — one short line a teacher reads in
a second, "A day at the zoo", "A night at the zoo, on a sleepover", "At your school. No zoo
visit." — and three `chips`. 🚫 Adding a sixth programme by copying the name and colour
alone produces a card that cannot be told from the others.

The first attempt was tint-washed cards with no imagery and Cameron rejected it outright:
*"some teachers would have no idea what is what"*. **Teachers choosing this have often never
seen any of the five programmes run.** That is the brief for this screen.

Chip wording is Cameron's and was decided deliberately: ZooSnooz and Wildest Dreams both say
**Creative media** (not "Filming consent"), Evolve carries **no** "No marks" chip, and
Wildest Dreams says **Diverse learners**. The fifth card takes `.cc-prog.is-wide` because
five cards leave one odd; Dubbo sits in `.cc-soon-row` as not-yet.

### Still open on the dashboard, offered and not actioned

Cameron's call, none of them urgent:
- The school nudge (`!teacherProfile?.schoolName`) can contradict the points panel, which
  falls back to a class's `schoolName`.
- `MONTHLY_CHALLENGE.name` is trimmed by `.replace(/^.*?—\s*/, '')`, which strips the month.
- `programmeOf()` falls through to Tracka Trek for an unknown `sessionType` — **the exclusion
  trap waiting to happen a fifth time.**
- `.td-class-grid` is defined twice; `teacher.displayName` is never set anywhere in the repo,
  so the greeting's name half is dead.

---

## Where we left off (2026-11-03 → 11-07) — Evolve catches up, and consent

Three strands, all following from the ZooSnooz work in the section below.

### ✅ EVOLVE NOW HAS EVERYTHING ZOOSNOOZ LEARNED

🚫 **The client stitchers are deliberate copies and a fix in one does NOT reach the others.** That
is why Evolve was still carrying every fault, character for character, after ZooSnooz was fixed.
⚠️ **As of 2026-11-17 there are TWO client stitchers, not three** — `utils/evolveFilm.js` and
`modes/wildest-dreams/film.js`. ZooSnooz's documentary is composed server-side with ffmpeg by the
`buildZooSnoozFilm` Cloud Function; there is no ZooSnooz stitcher in `src/` to go looking for.

**`utils/evolveFilm.js`, all five ported (`7013b3c`):** the detached `<video>` (see rule 0z), the
`play()` promise escaping `try/catch`, the watchdog self-heal, the swallowed
`catch { /* frame not ready */ }`, and the `|| W` dimension fallback that throws IndexSizeError
every frame on a 0×0 element. A chapter that starts and draws nothing now names itself.

**The film takes ZooSnooz's look (`93d8a36`).** `EVOLVE_VIDEO_ASPECT` 0.857 → **0.5625**: the
footage is the whole frame and the solid bands are gradient scrims over it. Photo-led chapter
cards with a push-in and progress pips, in Evolve's gold-and-cream palette. `EVOLVE_FILM_TOP` /
`_BOT` survive as scrim depths and the caption origin, so the footer still carries the student's
reflection unchanged. ⚠️ `vidY` / `vidH` are gone — there is no video band.

**The filming screen is the camera app (`775af41`).** `EVOLVE_CAPTURE_ASPECT` (390/445) is its own
constant. ⚠️ **Without it the previous commit would have shrunk the viewfinder to a ~209px
sliver**, because the viewfinder reads the film aspect. Measured 309px instead.

⚠️ **`.ev-cam` had `aspect-ratio` + `max-height` on one element — the FOURTH time that trap has
bitten.** See the rule below. Rebuilt with the pinned-box construction.
⚠️ Stage height is **44vh by measurement**: at 58vh the record screen overflowed by 103px at
390×640 and the student had to scroll to reach the shutter. Now 0px at 640 and 844.
⚠️ **No backticks in that CSS block** — it lives in a JS template literal and a backtick in a
comment ends the string. The build failed on exactly that.

⚠️ **UNTESTED ON A DEVICE.** ZooSnooz's equivalents are verified on a handset; Evolve's are the
same edits, unproven. No iPhone has ever produced an Evolve clip.
⚠️ **`lion.jpg` (710×347) and `tiger.jpg` (1200×630) are too small for a full-bleed card** and
will look soft — 3.7× and 2.0× upscale. A file drop into `public/images/`, no code change.

### ⚠️⚠️ `aspect-ratio` + `max-height` ON ONE ELEMENT DOES NOT HOLD THE ASPECT

Four separate occurrences now, so it belongs here rather than in a commit message. The width
stretches, the aspect derives a height, `max-height` clamps it, and the shape is gone — or the
element stops stretching, gets a definite size, and falls to the start edge.

| Where | How it showed |
|---|---|
| ZooSnooz viewfinder | collapsed to zero, three attempts |
| ZooSnooz clip card | rendered **landscape 1.60** while declaring 3/4, and `cover` threw away 65% |
| ZooSnooz documentary player | correct shape, **left-aligned** against full-width stats |
| Evolve `.ev-cam` | would have become a 209px sliver |

✅ **The construction that works, every time:** a parent with a **definite height**, and the aspect
box pinned inside it with `top:0; bottom:0` so the height produces the width. Give the inner box
`max-width:100%` and the same bound expressed as `max-height`, so the two agree numerically and
the shape holds whichever one the engine applies first.
🚫 `align-self:center` is NOT the fix for the left-aligned case — it centres the box and the box
then shrink-wraps its content. Measured at 26px wide.
🚫 Never give the inner box a width.

### The ZooSnooz staff guide is a DOCUMENT, not a page (2026-11-08)

`docs/staff-guide/zoosnooz-staff-guide.html`, built by
`scripts/build-zoosnooz-staff-guide.py` from the crops in `docs/staff-guide/screenshots/`.

🚫 **It is deliberately NOT in `public/` and is NOT linked from the staff portal.** It briefly
was both; Cameron asked for a standalone document instead. Moving it back under `public/`
publishes it on tarongatracka.com.au, which is the opposite of what was asked for.

⚠️⚠️ **THREE PAGES, AND THE SPLIT IS THE POINT** (Cameron, 2026-11-08): page 1 is what it
is, page 2 is what to do, page 3 is what to do when it breaks. On the night a staff member holds
ONE page, so 🚫 nothing may straddle a page boundary and 🚫 nothing gets added without something
else coming out.

⚠️ **It was 8 pages first, fully illustrated** (git `c6dec10`), and the three-page cut is not
free: the screenshots went from readable figures to a 28mm labelled strip, the per-screen captions
went entirely, and the marking table became a paragraph. If a longer reference is ever wanted it is
in history rather than lost. Unused crops stay on disk and embed lazily, because recapturing one
means running the whole CDP harness again.

Everything it needs is a **data URI**, so the single ~1.1MB file can be emailed or opened from a
USB stick. ⚠️ The screenshots are deliberately larger than the layout needs: 680px into a 28mm
frame is about 600dpi, which is what makes them survive a school printer.

⚠️⚠️ **THE GEOMETRY IS HAND-FITTED** and at three pages there is no slack: a `.page-body`
has exactly **264.8mm**. 🚫 **Measuring in the browser is not enough** — a page that overflows
still reports its `min-height`, so it looks like it fits. **Print to PDF and count the pages**
after any edit.

⚠️ **Section numbers, page numbers and the page count are DERIVED** in `_renumber()`. They were
hand-written, and the first time a page was inserted two sections were both numbered 04 and three
footers still read "of 6" on an 8-page document. 🚫 Never hand-number anything in there.

⚠️ **No em dashes** (house style, and it now covers staff documents as well as Evolve and
ZooYard student copy). 🚫 Do not "fix" that with a blind swap to a comma: in about half the cases
the dash was carrying a clause break a comma cannot hold, and each one was recast.

⚠️⚠️ **THE SCREENSHOTS ARE REAL FRAMES OF THE RUNNING APP**, captured by
`scripts/capture-zoosnooz-screens.mjs` — a CDP harness that seeds a student session into
localStorage, overrides geolocation to each enclosure, and walks the whole six-phase flow
including a real recording and a real stitch. 🚫 **Never replace one with a mockup.** A staff
guide showing a screen the app does not have is worse than no screenshot at all.

**Three flags that each cost a round of debugging**, all in that script's header:
`--enable-unsafe-swiftshader` (without it MediaRecorder yields a zero-byte blob and the app
correctly reports "Recording failed"), `--use-file-for-fake-video-capture` with a y4m built from
an animal photo (the default fake camera is a green test pattern), and answering
`Page.javascriptDialogOpening` — ZooSnooz guards leaving a mission with a `confirm()`, and an
unanswered dialog wedges the renderer so every later CDP call times out and it looks like the
harness crashed.
⚠️ `/teacherLogin` is a deep-link screen, so the sign-up form can be captured with no account.
**Create Class cannot** — it needs a real teacher login, and there is no screenshot of it rather
than a teacher account created against production to take one.

🚫 **That harness proves NOTHING about the pipeline**, and the rule in Video & media pipeline §7
stands unchanged. It drove a stitch end to end, which is useful for pictures and is not evidence:
headless Chrome is not WKWebView and a y4m is not a phone sensor.

⚠️⚠️ **THE NIGHT IS BOOKENDED BY WIFI, AND ONLY TWO PLACES HAVE IT** (Cameron, 2026-11-08):
the **Institute of Science and Learning** and the **Food Market**. The group starts at one of them
so every phone is connected before anyone walks off, and comes back to one of them to finish.
🚫 Do not describe the return as being needed "for the stitch" — the film is built on the phone
and needs no signal at all. What needs the signal is the **upload**: every clip as it is filmed, and
the finished film on Submit. The practical instruction is the same; the reason is not, and a staff
member told the wrong one will panic when a student with no bars cannot finish.

⚠️ Every fact in the guide is read out of the code, and one of them contradicted this document:
the **sun bear DOES have an instrument** (`interaction.type: 'sketch'`, a labelled field sketch).
The ZooSnooz Deep Reference row below said "no interactive instrument" and has been corrected.

---

### Consent, and a letter that did not exist (2026-11-07)

**The checkbox is a commitment now, not a claim.** It read *"I confirm that appropriate consent
has been obtained"*, which asks a teacher to attest to something they have usually not done at
the point of creating the class. It now reads **"I confirm that I will obtain…"**.

⚠️ **The Privacy Policy described the old wording** and misdescribed the product the moment that
shipped — on a clause about filming children. 🚫 **Never change what a control asserts without
grepping for the places that describe it.** `LegalModal.jsx` is not near `CreateClassScreen.jsx`
and nothing links them; it was caught by grepping the deployed bundle afterwards.

**All three filming modes are covered**, through one `FILMING_MODES` descriptor so the block, the
letter link and the validation message cannot drift. 🚫 **A new mode that records video must be
added there**, or it creates classes with no consent step — which is exactly how Evolve and
Wildest Dreams went without one. ⚠️ ZooYard is deliberately absent: it photographs the schoolyard
and the student's build, not the student.

**`public/wildest-dreams-notification.html` is new.** Wildest Dreams had no parent letter at all.
A copy of the Evolve letter, not a shared template, per the standing rule that the letters are
independent so one cannot break the other.

⚠️⚠️ **ITS OPT-OUT CANNOT PROMISE WHAT EVOLVE'S DOES.** Evolve's says an opted-out student takes
part in full; Wildest Dreams is video from end to end with no written alternative, so the slip
says plainly that the student takes part as the **camera operator** for their group. 🚫 Do not
"align" the two letters by copying Evolve's promise into it.
⚠️ Written against what the mode actually does, read out of the code. 🚫 A letter may only state
what the system proves — the ZooSnooz letter once promised 48-hour deletion that was never built
and had already gone home to families.
⚠️ Caught in review: the opt-out header was dark-on-dark. Evolve styles `.optout-header p`, and
the text had been put straight in the div.

### Three ZooSnooz tweaks (`f57c0e7`)

- **The documentary player was left-aligned** — the aspect trap above. Centred, 248×441.
- **The observation timer is a 230px dial**, the same shape as Evolve's 60-second watch dial, so
  a student meets one idea rather than two. Uses `pathLength={1}` so the dash maths is in
  fractions; 🚫 do not hardcode the circumference.
- **The rhino reads like a rhino**: 20 canvas units per metre (was 8, which made an ordinary drag
  40m+), and a CHARGE needs 3.0 units/ms (was 1.2). ⚠️ **The live pad and the summary card used
  DIFFERENT thresholds** — the same drag could read WALK during the activity and CHARGE on the
  card. Both now read one `zzRhinoGait()` helper.
  ⚠️ Those numbers are judgement, not measured against a real finger on a real pad.

---

## Where we left off (2026-11-01 → 11-03) — the ZooSnooz phone pass

A long run of phone-first work on ZooSnooz, ending in **the first documentary ever verified end
to end on a real handset** — in Safari AND Chrome on iOS, with a screen lock mid-session and
again mid-stitch. That had never been true before; item 5 of the ZooSnooz list below said so for
a month.

### ⚠️⚠️⚠️ THE TWO-DAY BUG: A DETACHED `<video>` GIVES A CANVAS NO PIXELS ON iOS

**Symptom.** The documentary came out as cards with no footage. Every clip reached `started`, so
each one loaded and began playing, and then drew **ZERO frames**. All five identically. No screen
lock required. The clips themselves were perfect and played fine on the preview card.

**Cause.** The stitcher built its player with `document.createElement('video')` and **never
attached it to the document**. Safari decodes a detached video anyway. **WKWebView does not** — it
gives the element no drawable surface, so playback reports perfectly healthy while `drawImage`
receives nothing. **Chrome on iOS IS WKWebView.** Cameron had switched browsers between the run
that worked and the run that did not.

**Fix.** Append it, laid out and painted: a 2px box at `opacity:0.01`, `z-index:-1`,
`pointer-events:none`, with `playsinline` and `webkit-playsinline` set, removed again in
`finish()`. ✅ Verified by Cameron on Chrome on iOS.

🚫 **Never hide that element with `display:none`, `visibility:hidden` or zero width/height.** Each
stops the decode on iOS exactly as dead as being detached.

⚠️ **THE OPPO HANDSETS ARE ANDROID**, where Chrome is real Chromium and none of this applies. All
119 Evolve clips in the bucket are VP9/Opus, which only Chromium produces. 🚫 Do not read "Chrome
is broken" into this — Chrome on iPhone is Safari's engine under another name, and the two share
nothing but a logo.

### ⚠️⚠️ HOW TWO DAYS WERE LOST, WHICH IS THE MORE USEFUL LESSON

Four fixes were built and shipped against four wrong theories: dead blob URLs, a rejected
`play()`, decoder starvation from an image preload, and canvas state leaking out of a title card.
Two of them chased a **screen lock that a later no-lock test proved was never involved.** The new
title cards were reverted on suspicion and restored the next day, innocent.

**The reasoning that produced all four was a one-commit regression window.** The stitch worked on
`04b6cfe` and failed from `51d05bd` onward, and `51d05bd` was the only commit touching the
stitcher in between. That looks conclusive and is not.

🚫 **A one-commit regression window is not a cause.** Ask what else changed — the device, the
browser, the network, what was filmed. "Which browser were you using?" was one line and would have
ended it on the first evening. ⚠️ This document **already** warned that Chrome and Safari on iOS
are not interchangeable (see the iOS capture section) and it was not consulted.

🚫 **And never debug a pipeline through an empty `catch`.** `} catch(e) {}` around the `drawImage`
hid the real exception through three investigations. It is the fifth silent failure recorded in
this one pipeline and, like the previous four, it was a swallowed error in code trying to be
forgiving. It now records the first failure per clip with the element's
`videoWidth × videoHeight` and `readyState`.

### ⚠️ `play()` RETURNS A PROMISE AND `try/catch` DOES NOT CATCH IT

Found while chasing the above; real, and still worth having.

```js
try { active.video?.play(); } catch { /* nothing to resume */ }   // 🚫 catches nothing
```

A rejection escapes as an unhandled rejection and the video stays **paused**. `drawFrame` opens
with `if (videoEl.paused) return;`, so the clip contributes nothing while still counting as
started. iOS rejects `play()` with `NotAllowedError` routinely once a page has been backgrounded.
Now handled, with the watchdog retrying every 500ms while the page is visible.

🚫 Never call `play()`, `resume()` or `suspend()` without handling the promise. A `try/catch`
around them is not error handling, it only looks like it. Audited: two more bare `AudioContext`
calls were fixed at the same time. `mr.resume()` is synchronous and was already correct.

### What else shipped in this run

- **`utils/zzClipStore.js`** — every clip is written to IndexedDB as it is recorded, and the
  stitch restores any whose page memory the OS has reclaimed. Covers a screen lock and a reload.
  ✅ Verified by Cameron with a lock after filming.
  ⚠️ **The Storage copy became the THIRD recovery step on 2026-11-17**, once `getMediaUrl` was
  fixed — this file's header said it could not be, and that is no longer true. The cache still
  earns its place as step two: it needs no network, and a phone in a zoo at night often has none.
  Read the header of that file before changing any of this.
- **A canvas-blind pre-flight.** Before the recorder starts, one frame of the first clip is drawn
  into a 32×32 canvas and the pixels read back. If nothing arrives the student is told their clips
  are safe and to open the app in Safari — two seconds and an instruction, instead of 45 seconds
  and a ruined keepsake. 🚫 It never fails the stitch by itself; a black opening frame is a
  legitimate answer on a night programme, so it only explains a failure that then happens.
- **Honest failure messages.** An empty clip list is no longer reported as "your clips would not
  play" (that is a reload, and `zzVideoURLs` is never rehydrated); every reason is listed rather
  than just `issues[0]`; and a failure that recorded no reason now says so.
- **`ZZ_CAPTURE_ASPECT`** — the viewfinder and clip card are deliberately **not** the film's
  shape any more (0.8764 vs 0.5625). A 9:16 viewfinder is a 219px sliver on a phone; Cameron chose
  56% more picture over an exact match. 🚫 Do not "fix" them back to `ZZ_VIDEO_ASPECT`.
- **A framing control** — `0.5× / 1× / 1.5× / 2× / 3×`. 1× and up is digital, stored on the clip
  as `videoZoom` and re-applied by `drawFrame`. **0.5× is a different LENS** and only appears when
  an ultra-wide is actually found. 🚫 It can never be digital: at 1× the viewfinder is `contain`,
  so the whole sensor frame is already visible and there is nothing to uncover. ⚠️ Match
  `/ultra/i`, never `/wide/i` — Apple calls the MAIN rear camera "Back Wide Camera".
- **The badge overlay is `position:fixed`**, not `absolute`. There is no positioned ancestor, so
  it was sized to the viewport but anchored to the document and scrolled away to reveal the map.
- **The activity's continue button is sticky.** It does not exist until the activity finishes, so
  it was being created below the fold on all five animals.
- Photo-led title cards, and the clip card now wears the film's gradient scrims instead of solid
  bars.

### ✅ `getMediaUrl` WAS BROKEN FOR HALF OF ALL STUDENTS — found 2026-11-02, FIXED 2026-11-17

**Kept because the fault outlived the fix by a fortnight and cost a whole trial.** See the top
section: the same two spellings of a student's name made half of the first ZooSnooz class
unplayable for their teacher. The function now accepts either form of **that student's own**
folder, and ZooSnooz writes `safeStudentId` like every other mode.

What it used to do — its student branch used **one `studentId` for two incompatible things**:

```
classes/{code}/students/{studentId}      ← the Firestore doc id: safeStudentId(), keeps spaces
path must contain /{code}/{studentId}/   ← the Storage folder: ZooSnooz writes
                                           name.replace(/[^a-zA-Z0-9_-]/g, '_')
```

For `Quoll` they agree. For `Sumatran Tiger` they cannot both be satisfied, so it is a 404 or a
403 whichever value is sent. **15 of the 30 aliases in `constants/animals.js` contain a space.**

⚠️ Evolve escaped this only because it stores the alias unsanitised. ⚠️ While it stood it blocked
every student-side read-back of their own media, which is why the clip cache is a device store
and not a Storage fetch — and why a documentary could come out as cards while every clip sat
uploaded. Fixing it meant redeploying a security-sensitive Cloud Function; the ordering that
worked was **app first, function second**, so a client sending the new path met a function that
already accepted both.

### 🔴 EVOLVE AND WILDEST DREAMS STILL CARRY THESE BUGS

🚫 **The client stitchers are deliberate copies and a fix in one does NOT reach the others.**

⚠️ **Read the ZooSnooz row as history.** Since 2026-11-17 the ZooSnooz documentary is built
server-side with ffmpeg (`buildZooSnoozFilm`), so the client stitcher the row describes no longer
exists. **Two client stitchers remain: Evolve and Wildest Dreams.**

| | detached `<video>` | broken `play()` catch | visibility handling | iOS label trap |
|---|---|---|---|---|
| ZooSnooz | ✅ fixed | ✅ fixed | ✅ | ✅ fixed 11-07 |
| **Evolve** (`utils/evolveFilm.js`) | ✅ fixed 11-03 | ✅ fixed 11-03 | ✅ | ✅ fixed 11-12 |
| **Wildest Dreams** (`modes/wildest-dreams/film.js`) | ✅ fixed 11-12 | ✅ fixed 11-12 | ✅ fixed 11-12 | ✅ fixed 11-12 |

✅ **ALL THREE STITCHERS ARE NOW LEVEL (2026-11-12, `c682cf7`).** Wildest Dreams got the detached
element, the `visibilitychange` pause with the handled `play()` promise, the visible-time clock,
and the `|| W` dimension trap removed.

⚠️⚠️ **TWO CLAIMS IN THE ROW ABOVE WERE WRONG, AND THE SECOND COST REAL WORK:**

1. **"No visibility handling at all" overstated it.** The *draw loop* already had the hidden-tab
   timer and the 400ms watchdog. What was missing was the pause-and-resume half. 🚫 Do not read a
   "none at all" in this document as meaning a whole mechanism is absent — check the file.
2. ⚠️⚠️ **"Wildest Dreams keeps its OWN copy of the recorder" WAS FALSE.**
   `modes/wildest-dreams/components/Recorder.jsx` imports `startChapterRecording` from
   **`utils/evolveFilm.js`**. The copy that lived in `modes/wildest-dreams/film.js` was **dead
   code nothing ever imported** — so the label trap was first "fixed" in the dead copy, where it
   reached no student. **The dead copy has been deleted** and the file now carries a note saying
   why not to re-add it.
   🚫 **There is ONE place that labels a clip for BOTH Evolve and Wildest Dreams:**
   `startChapterRecording` in `utils/evolveFilm.js`. Fix it there, once.
   ⚠️ What this mode genuinely owns is the **stitcher**, which is a real separate copy.

**The label fix is `utils/containerSniff.js` everywhere now**, not a hand-rolled derivation:
bytes first, the recorder's own claim second, a default only as a last resort and it warns.
🚫 `pickMimeType()` no longer returns a label at all — it answers "what can this browser record",
which is the right question when constructing a MediaRecorder and the wrong one for a finished
blob. Both Wildest Dreams upload sites had been calling it **at upload time**, which is the tell.

⚠️ **No real clip was ever corrupted by this**, checked against the bucket: the only Wildest
Dreams media in existence ~~is~~ **was** `wildestDreams/TTKUQ7/Wallaby/lion.webm`, genuine WebM
(magic `1a45dfa3`), VP9/Opus, **1280x720 landscape** — a laptop webcam in Chrome.
⚠️ **STALE as of 2026-12-19: there are four objects now.** `TTKUQ7/Bilby` completed a full run on
2026-11-29 (`koala`, `tiger`, and a stitched `film.webm`). Still all WebM, so still all Chromium.
See 📍 CURRENT STATE at the top. Consistent with the
rest of this document: no iPhone has ever produced a clip in this project. **The fix is
preventive, so there is nothing to re-film.**

⚠️ **Verified in a Node harness against stubs, NOT in a browser** — a driven tab manufactures the
very bug (§7). What it proves is that the paths RUN, which a green build does not: under the iOS
condition (`isTypeSupported` false for everything, empty `mimeType`, mp4 bytes) the film is
labelled `video/mp4` where it would have been `video/webm`; a 0x0 element reports
`played 0 of 2` with a named cause instead of a silent cards-only film; and hidden-then-returning
pauses and resumes the recorder exactly once and still plays every stop.
⚠️ **The harness had to stub `window`, not just `globalThis`** — the code reads
`window.AudioContext`, so without it the entire audio branch was skipped and the first run
reported no audio issues from a stub designed to fail. A harness that proves nothing looks exactly
like a harness that passes.

✅ **`buildWildestDreamsFilm` NEVER RESOLVES TO A BARE null NOW.** It returns `{error}` or
`{blob, url, played, total, issues}`, matching Evolve's contract. 🚫 **A blob is not success** —
the caller must test `result.blob` and treat `played === 0` as a failure. The done screen shows
the reason and offers another go, instead of one line blaming the student's device.

⚠️ Evolve runs on student phones at a twilight excursion, which is precisely the exposure. It has
**never** been proven on a phone — every clip in the bucket is Chromium-encoded, so every
"iPhone" test on record was a laptop or device emulation.

---

## Where we left off (2026-10-16 → 10-18)

### Three things shipped, and one security fix that had been sitting uncommitted

**1. The final ZooYard map.** Replaced twice in two days — a 60MB export down to **12.7MB** with
nothing given up, then re-done when the Blue Mountains Bushwalk aviary was added. Full method, and
the reasons each step is in that order, is in **The 3D zoo map** section. The short version: the
win was `prune` and `weld`, not Draco tuning. 346 unused accessors were 18MB of dead weight.

**2. Every student-facing PNG is WebP.** 36 files, **37.3MB → 7.0MB**, format conversion only —
no resizing, no quality loss. The student download for a zoo visit went 46.7MB → 16.4MB. See
**Static Assets** for the one file that must stay PNG and why.

**3. The About page tells the truth now.** It listed three programmes while five were bookable, and
described ZooYard as three habitats when it has had eight since 2026-09-29. Evolve and Wildest
Dreams are on it, and the zoo visit is named Tracka Trek throughout the staff portal.

**4. `liveSessions` and `liveResponses` locked down** — committed 2026-10-18, **deployed
2026-10-17**. Both are the remains of a retired Wildly feature; both empty and unwritten-to, but
`liveResponses` had allowed `create, update: if true` (anyone, unauthenticated, could create or
overwrite a student response) and any signed-in teacher could delete any school's session.

⚠️ **A correction worth keeping, because it cuts both ways.** The rules file sat **uncommitted**
in the working tree for a day, and I read that as "never deployed" and told Cameron production was
still exposed. It was not: the live ruleset was created `2026-10-17T01:41:27Z` and already
contained the fix. **Deploy state and git state are independent, and neither implies the other.**

🚫 **Do not infer deploy state from `git status`, in either direction.** Ask the live project:
```bash
TOK=$(gcloud auth print-access-token)
curl -s -H "Authorization: Bearer $TOK" -H "X-Goog-User-Project: tarongatracka" \
  "https://firebaserules.googleapis.com/v1/projects/tarongatracka/releases"
# then GET the rulesetName it returns to read the ACTUAL deployed source + its createTime
```
⚠️ The `X-Goog-User-Project` header is required — without it the API 403s on a quota project.
⚠️ `firebase deploy` printing *"latest version already up to date, skipping upload"* is itself the
tell that the content was already live. It is easy to read as a no-op; it means the opposite.

⚠️ **The real hazard here is the reverse case**: a rules change deployed but never committed is
invisible to code review and gets silently reverted by the next person who deploys from a clean
checkout. Commit *and* deploy, and verify both.

### 🌙 ZooSnooz — what is waiting, ahead of the next block of work

Collected 2026-10-18 while converting the media read paths. **None of these is fixed.**

1. ✅ **FIXED 2026-10-29.** The stitcher contains rather than crops, and the capture constraints
   went with it. ⚠️ Since 2026-11-01 the CAPTURE shape is deliberately not the FILM shape — see
   `ZZ_CAPTURE_ASPECT` in the 11-01 → 11-03 section. 🚫 Do not "restore consistency" by pointing
   the viewfinder back at `ZZ_VIDEO_ASPECT`; that is a 56% reduction in what a student can see
   while filming, and it was asked for.

2. ⚠️ **No ZooSnooz souvenir link.** Evolve has `utils/evolveSouvenir.js` and a `?doc=` route, so
   a tag carries an **app** URL with a token and keeps working if the film is re-stitched. The
   ZooSnooz tab's button says *"Copy a URL to program it onto a student's NFC tag"* but copies a
   **media** link — which, as of 2026-10-18, expires in 60 minutes. ⚠️ **An NFC tag written from
   that button today is dead within the hour.** The interim fix (minting instead of copying a
   revoked permanent URL) is strictly better than what was there, but the button's stated purpose
   is still unmet. This is the single most misleading control in the staff portal right now.

3. ✅ **The MCQ is one tap now (2026-10-22).** Tapping an option reveals the result; the "Check
   Answer" button is gone. It had been offering a take-back that did not exist — the mark was
   already taken on the first tap. Retry-until-correct stays; the points do not come back.

   ⚠️⚠️ **It fixed a scoring bug, and the shape of it is worth remembering.** The guard read
   `if (mcqAnswer === null) setMcqFirstOk(...)`. The "Try Again" button resets `mcqAnswer` to
   null, so the guard **re-opened** and the next tap overwrote the mark. Wrong → retry → right
   scored a full 20 points and was recorded as correct on the first attempt.

   🚫 **Never guard a recorded value on UI state that something else resets.** Guard on the
   recorded value itself: `setMcqFirstOk(prev => (prev === null ? i === correct : prev))`, which
   is what `StudentContext` already did for the main zoo quiz
   (`if (prev[questionIndex] !== undefined) return prev`). Same intent, two implementations, one
   of them wrong for as long as the retry loop has existed.

   ⚠️ **No caption telling students their first answer counts.** One was added and removed the
   same day at Cameron's call — it adds pressure at 9pm on a sleepover, and ZooSnooz is
   deliberately the gentlest of the modes. 🚫 Do not reintroduce it as a helpful hint.

   ⚠️ **Historical ZooSnooz `quizCorrect` / `correctOnFirstAttempt` data is overstated** — every
   student who retried into a correct answer is recorded as a first-try success. That affects the
   staff portal's **"Quiz First Try"** figure, the per-animal **"✓ Quiz +20"** chip, and stored
   `quizPercentage`. There is no way to tell retried answers from genuine ones after the fact, so
   the old records cannot be repaired. 🚫 Do not compare ZooSnooz quiz figures from before and
   after 2026-10-22 and read the drop as a decline in performance — it is the number becoming
   honest.

4. ⚠️⚠️ **ZooSnooz's LION is scored by the day-zoo lion branch, and the word lists do not match
   the mission.** Found 2026-10-22 by scoring real answers after the badge screen began showing
   students their domain scores.

   `scoring.js` line ~345 catches `animalId === 'lion'` before anything else, and that branch is
   built for the **day-zoo conservation prompt**: its `conservationWords` are protect, ecosystem,
   biodiversity, poaching, savanna, apex… **ZooSnooz's lion mission is about sound and
   communication**, and the lists contain no `roar`, `roaring`, `sound`, `call`, `communicate`,
   `pride`, `contact`, `hear` or `listen`. So `conservationHits` is 0 and
   `behaviourBonus = min(0 + 1, 5) = 1`.

   | Answer (stage 4) | what you saw |
   |---|---|
   | "The lions were roaring to each other across the enclosure. This helps them stay in contact with the pride at night." | **2/5** |
   | "The tiger sat still." (four words) | **3/5** |

   ⚠️ **A four-word answer outscores a strong on-prompt one.** Students can now see this.

   **Why only the lion.** The fallback branch has `zzAnimalIds = new Set(['tiger','rhino',
   'binturong','sun-bear'])` — four of ZooSnooz's five animals, with its own
   `calculateZzBehaviourScore`. Those four score sensibly (3–4). The lion is missing from that
   set, and would be unreachable anyway because `if (animalId === 'lion')` catches it first.

   **Proposed fix, NOT applied** (changing the scorer changes students' marks — Cameron's call):
   add the sound/communication vocabulary to the lion branch's lists. It is safe for the day-zoo
   conservation prompt because those words rarely appear in a conservation answer, so no existing
   score inflates. 🚫 Do not instead add `lion` to `zzAnimalIds` — the `if` above wins and nothing
   would change.

   ⚠️ **This is the fault CLAUDE.md already warned about**, in the same shape: *"Rewriting a
   prompt means re-checking that animal's word list."* ZooSnooz reused `animalId: 'lion'` with a
   completely different prompt, which is the same mistake by another route. 🚫 **Reusing an
   animalId across modes silently inherits that animal's vocabulary list.**

5. ✅ **A ZooSnooz documentary HAS now been verified end to end (2026-11-03)** — on a real
   handset, in Safari and in Chrome on iOS, with a screen lock both after filming and mid-stitch.
   See the 2026-11-01 → 11-03 section at the top for what had to be fixed to get there.
   ⚠️ Still unverified: a five-clip film on a low-end Android, and anything at class scale.

6. **Where the data lives is not where you would guess** — see "ZooSnooz student data location"
   below before writing any query.

### ⚠️ Not verified, and I could not verify it

⚠️ **A deletion was prepared and NOT carried out.** 36 superseded PNGs (39.1MB) plus the three
unreferenced `screenshots/mode-*.png` (7.5MB) were confirmed unreferenced in source and confirmed
tracked in git — then the delete was blocked by the sandbox as irreversible local destruction.
**They are all still on disk.** If you want them gone: `git rm` them, nothing references them, and
git history keeps them recoverable.

⚠️ **The reference check needs `--exclude-dir=.firebase`.** Without it, every PNG looks referenced:
`.firebase/hosting.ZGlzdA.cache` is the Hosting upload cache and lists every file ever deployed. It
is not a source reference, and it will make any "is this asset still used?" audit answer "yes" for
everything. Cost ten minutes here.

The 3D map's camera framing and all eight marker positions are **unchecked by eye**. The marker
coordinates were derived from the GLB's own per-node bounding boxes and cross-checked against the
printed zoo map, and an occlusion pass caught two markers buried in foliage — but the Chrome
automation timed out five times across two sessions, so nobody has actually *looked* at the result
in a browser. **Open ZooYard on a real device and look at it before a class does.**

### Programme names — display label vs stored key

⚠️ The label a user reads and the key the data carries are **not** the same, and the keys are
frozen. Renaming a key orphans existing class documents.

| What a school sees | `sessionType` on the class doc | Admin view key | Public `MODES` id |
|---|---|---|---|
| **Tracka Trek** (was "Daily" / "At the Zoo") | `standard`, **or absent on old classes** | `daily` | `zoo` |
| **ZooSnooz** | `zoosnooz` | `zoosnooz` | `zoosnooz` |
| **ZooYard** | `zooyard` | `school` | `school` |
| **Evolve** | `evolve` | `evolve` | `evolve` |
| **Wildest Dreams** | `wildest-dreams` | *(no view — see below)* | `wildest-dreams` |

`CreateClassScreen.jsx:84` is the single place these are assigned. ⚠️ **`'standard'` and an absent
field both mean the zoo visit** — classes created before the dashboard redesign have no
`sessionType` at all, so anything reading it must handle both. Labels live in `VIEW_LABEL` /
`VIEW_ORDER` at the top of `AdminDashboardScreen.jsx` and in `MODES` at the top of
`HomeScreen.jsx`; the next rename is a one-line change in each.

⚠️ **`Daily Code` is not the Daily programme.** It means the code rotates daily. Leave it alone.

#### ⚠️ The exclusion trap — this has now bitten three times

The Tracka Trek analytics view is defined by **subtraction**: everything that is not one of the
other programmes. So a new programme that gets a `sessionType` and is *not* added to the exclusion
list is silently counted as a zoo visit. The number still looks plausible, which is why nobody
catches it.

| When | What was counted as the zoo visit |
|---|---|
| until 2026-10-01 | **Evolve** — invisible to every filter, still in Total |
| until 2026-10-18 | **Wildest Dreams** — had a `sessionType` from day one, nothing excluded it |
| until 2026-10-18 | **Wildest Dreams feedback badges** — `sessionTypeLabel` had no entry, so it fell through to the default and read "Tracka Trek" |

The exclusion list is now one named constant, `NOT_DAILY`, instead of a chain of `!==` inline in
the filter. ⚠️ **Adding a programme means three edits: `VIEW_LABEL`, `NOT_DAILY`, and
`sessionTypeLabel`.** A missing `sessionTypeLabel` entry does not render blank — it renders
"Tracka Trek", a wrong answer that looks like a right one.

✅ **Wildest Dreams now has its own VIEW** (`🎬 Wildest Dreams`, view key `wildest`), added
2026-10-18.

⚠️⚠️ **THE EXCLUSION EXISTS TWICE.** `viewClasses` filters classes and `viewStudents` filters
students, and each carries its **own copy** of the same list. Only the class-level one was fixed
first; the student-level one still had the wildest-dreams hole, so the class count and the student
count disagreed about what a zoo visit was. Both read `NOT_DAILY` now so they cannot drift apart
again. 🚫 **If you ever inline that list back into either filter, the two will diverge and nobody
will notice** — the numbers stay plausible.

⚠️ Wildest Dreams has no points, quizzes or marks by design, so most of the analytics panels in
its view will be empty. That is correct, not a fault — the same is true of Evolve.

⚠️ **The About page copy names its own programme count out loud** ("Five powerful ways"), and
ZooYard's paragraph names its habitat count and lists the habitat types. Both go stale silently.
There is a comment above `MODES` saying so.

---

## Earlier — 2026-10-03/04

### What happened on 2026-10-03 — the security day, and a two-day video bug

**43 commits.** Two threads ran together and they turned out to be connected.

**1. Security, taken from "wide open" to a defensible position.** Closed on the day: the staff
portal's authentication bypass, mass data harvesting, Storage browsing, arbitrary uploads,
anonymous deletes, privilege escalation, an open email relay, the shared staff access code, the
hardcoded Control Room password, and the permanent media links. Student records are now owned by
the device that created them. Retention runs. **Sign in with Google** gives staff MFA with nothing
to maintain. Each item has its own section below — read those before touching any of it.

**2. The cards-only film, and why it took two days.** A student's film came out with every title
card and none of the footage or audio. It was eventually explained by **three things combining**:
the `ensureStudentAuth` race (so the student's own writes, including `clipURL`, were refused), the
signed-URL fallback, and `revokeDownloadTokens` having just killed the stored links it fell back
to. Every one of those failures was **silent**.

⚠️⚠️ **THE LESSON WORTH CARRYING OUT OF THE WHOLE DAY:** the pipeline was full of forgiving
`catch` blocks that swallowed the evidence, and the UI reported a film with no footage as a
success. **Be forgiving AND loud.** Four silent failures are now on record in this one pipeline.

⚠️ **And on method:** three rounds of correct crop arithmetic were spent on the "zoomed in" camera
before anyone looked at a frame. `ffmpeg -ss 2 -i clip.webm -frames:v 1 out.png` answered it in
seconds — the camera was being told to crop itself. **When the complaint is about how something
LOOKS, extract the pixels before reasoning about the code.**

### 🔎 Security sweep, measured live 2026-10-04 (not theorised)

| Probe | Result |
|---|---|
| `manageStaffAdmins` / `generateStaffPasswordReset` / `getAdminTeacherRoster` / `cleanupRawClips` / `revokeDownloadTokens`, no auth | **403** |
| Same, with a junk bearer token | **403** |
| `adminWipeAllData`, correct confirm, no token / junk token / old access code | **"Staff sign-in required."** |
| `sendMagicLink`, `verifyAdminCode`, `setTeacherRole` (deleted) | **404** |
| Firestore `classes`, `students` (collection group), `teachers`, `staffAdmins`, `accessCodes`, `adminAccess`, `evolve_docs`, unauthenticated | **permission-denied, all seven** |
| Storage `listAll`, upload `text/html`, `deleteObject`, unauthenticated | **storage/unauthenticated, all three** |
| A revoked legacy download URL | **401** |
| Auth config | MFA enabled (TOTP), phone sign-in off, anonymous on (students need it) |

⚠️ **Re-run this sweep after any rules, functions or auth change.** It takes two minutes and it is
the difference between "we believe it is closed" and "it is closed". The commands are in the
sections below.

### ⚠️ Do these first

0. ✅ **DONE — a ZooSnooz documentary is verified end to end on a phone**, in Safari and in
   Chrome on iOS, with screen locks. ⚠️ It took TWO separate faults, found four days apart: the
   detached `<video>` (rule 0z, 11-03) and the iOS label trap that was never really fixed (rule
   0y, 11-07). Confirmed working by Cameron on Chrome for iOS on 2026-11-07. The crop was fixed on 10-29 and the reason it
   still produced empty films for two days afterwards is in the 11-01 → 11-03 section: a detached
   `<video>` gets no canvas pixels in WKWebView.
   ✅ **Evolve was ported on 2026-11-03** — all five fixes, plus the film's look and the camera
   screen. ⚠️ Still untested on a device, and no iPhone has ever produced an Evolve clip.
   ~~🔴 **The replacement for this item: WILDEST DREAMS.** It has the detached element and no
   visibility handling whatsoever, and it is entirely video.~~
   ✅ **SUPERSEDED — Wildest Dreams was levelled on 2026-11-12 (`c682cf7`).** Verified again
   2026-12-19: `modes/wildest-dreams/film.js` appends the element to the document and carries the
   `visibilitychange` pause/resume. ⚠️ The "no visibility handling whatsoever" above was also an
   overstatement when written — the draw loop already had the hidden-tab timer and watchdog.
   🚫 **Do not read a "none at all" in this document as meaning a mechanism is absent. Check the
   file.** The live replacement for this item is in 📍 CURRENT STATE at the top.
0a. ~~**`adminWipeAllData` deployed with no source in the repository.**~~ ✅ **FIXED 2026-10-04.**
   **Source and deployment match exactly.** ⚠️ It was **9** functions when this was written;
   re-verified 2026-12-19 it is **11** both sides (`buildZooSnoozFilm` and `getMp4` were added
   later). The check is what matters, not the number — re-run it, do not quote this.

   ⚠️ **HOW IT WAS RECOVERED, because this is the useful part.** It was NOT rewritten from memory:
   guessing at the scope of a deleter is how you delete the wrong thing. Cloud Functions keeps the
   deployed artefact, so the original came back verbatim:
   ```bash
   gcloud functions describe adminWipeAllData --region=australia-southeast1 --format=json
   # -> buildConfig.source.storageSource {bucket, object, generation}
   gcloud storage cp "gs://gcf-v2-sources-925190436532-australia-southeast1/adminWipeAllData/function-source.zip#<generation>" .
   unzip -o function-source.zip
   ```
   🚫 **Never reconstruct a destructive function from memory while the real one is recoverable.**

   **Two genuine faults found by reading it:**
   - ⚠️ **It validated the body BEFORE checking auth**, so an unauthenticated caller learned the
     request shape ("Confirmation text did not match"). Now authenticates first — verified: an
     unauthenticated call went from **400 → 403**.
   - ⚠️⚠️ **The button said "Wipe All Test Data". It deletes EVERY CLASS AND EVERY STUDENT in the
     project, for every school.** Relabelled "Wipe ALL Classes & Students". 🚫 Never let a control
     be labelled milder than what it does.

   **Also added:** a `dryRun` option that counts and deletes nothing, so the Control Room can show
   what is about to be destroyed. Deleting remains the default when `confirm` is right, so the
   existing call site is unchanged.

0b. **Newly uploaded media still gets a permanent link.** Revocation cleared the legacy ones; it
   does not stop new ones. The fix is storing storage *paths* instead of URLs.

   🟡 **STEP 1 OF 3 IS DONE (2026-10-04): every READER now understands both forms.** Nothing has
   changed about what is stored, so this is inert — and that is the point.

   ⚠️⚠️ **DO THE STEPS IN THIS ORDER. Flipping uploads first breaks every screen at once**, because
   a reader handed a bare path renders it as a broken element pointing at our own domain.
   1. ✅ **Readers accept both.** `storagePathFromUrl()` in `functions/index.js` takes a URL **or**
      a path (refusing anything with a scheme, a leading slash or a `..` segment, since the student
      path lets a caller supply this). `needsMinting()` in `utils/useSignedMedia.js` is the client
      side of the same question, used by the hook, `mintMediaUrl`, `mintStudentMedia` and the
      souvenir viewer. 🚫 Never test for `firebasestorage.googleapis.com` alone again — once paths
      are stored, that answers **false for exactly the values that most need minting**.
   2. 🟡 **Flip the 9 upload sites to store the path**, one mode at a time, testing each.
      ✅ **EVOLVE DONE (2026-10-04)** — clip and film both store the path now, and
      `getMediaUrl` was **deployed first**, which is the ordering that matters: the function has to
      understand paths *before* anything writes one. 🚫 Never flip an upload before deploying the
      reader; new media would be unplayable the moment it is saved.
      ✅ **ZooSnooz, Wildest Dreams and ZooYard all done (2026-10-04).** Every student-media
      upload in the app now stores a path. **Verified by Cameron end to end on Evolve** (film
      plays, souvenir link works, staff copy-link works) before the rest followed.
      🚫 **`challengeEvidence/` (`TeacherDashboardScreen.jsx` 286) is the ONE deliberate
      exception** — see the exclusion below. It is the only remaining `getDownloadURL` in an
      upload path, and it is correct.

      ⚠️⚠️ **`getDownloadURL()` does not merely RETURN a permanent link — it CREATES one**, by
      writing the download token onto the object. So Wildest Dreams and ZooYard do not call it at
      all any more; avoiding the call is the point, not just avoiding the stored value.

      ⚠️⚠️ **IN-SESSION STATE MUST KEEP A USABLE URL.** Three of these screens put the uploaded
      value straight into React state to display it. A path there would render as a broken image,
      and in Wildest Dreams the stitcher reads that same map — **it would have produced a
      cards-only film**, the exact failure that cost two days this week. So:
      - WD keeps the local blob URL already in `clips`; only Firestore gets the path.
      - ZooYard shows the habitat photo from `URL.createObjectURL(blob)` — the student just took
        it, so there is no reason to go back to the network at all.
      🚫 Never assume the value written to Firestore and the value rendered on screen can be the
      same thing.

      ⚠️ **`copyText` in the staff Evolve tab had to change too.** It copied the stored value
      straight to the clipboard, which would now paste a bare path — useless, and confusing
      because it almost looks like a link. It mints first, so what gets pasted into an email is a
      link that expires in an hour instead of one that works forever.

      **Verified live after the Evolve flip** (all four against the deployed function):
      | Check | Result |
      |---|---|
      | Legacy URL record + correct token (regression) | signed URL returned |
      | **Path** record + correct token | signed URL, and the file **streams: HTTP 206** |
      | Wrong token | `Not found.` |
      | `../../etc/passwd`, `evolve/../teachers/…`, `https://evil.example.com/…` | all refused |
      ⚠️ A **leading slash is stripped and accepted** (`/evolve/…` works). Deliberate — it resolves
      to the same object and rejecting it would be a trap for no gain.
   3. ✅ **DONE 2026-10-18 — the read sites no longer mint anything.** They were not "reads" at
      all: each used `getDownloadURL` in a try/catch as an **existence probe**, to discover whether
      a recording was saved as `.webm` or `.mp4`. 🚫 **`getDownloadURL()` CREATES a permanent link
      as a side effect of answering**, so expanding a ZooSnooz or Evolve row, or opening a
      ZooSnooz observation modal, minted fresh never-expiring public links to a child's video.
      `revokeDownloadTokens` cleared the old ones on 2026-10-03; these screens had been
      manufacturing new ones ever since.

      **`utils/mediaProbe.js` → `findMediaPath(base, name)`** answers the same question with
      `getMetadata`, which throws `storage/object-not-found` for a missing object and **writes
      nothing**. Same read permission, so no rules change. It returns a **path**, which is inert,
      and every consumer (`mintMediaUrl`, `<SignedVideo>`, `<SignedImage>`, `<SignedLink>`,
      `download`) already mints on demand.

      ⚠️ **Use `getMetadata`, never `getDownloadURL`, to ask whether a file exists.**

      Converted: the ZooSnooz documentary + clips and the Evolve film + clips in
      `AdminDashboardScreen.jsx`, and the ZooSnooz modal clips in `ClassDetailsScreen.jsx`.
      ⚠️ The staff tabs display these values as monospace text — a path reads *better* there than
      a 300-character URL, so nothing was lost. `fileFor()` still derives the extension correctly
      because a path contains `.mp4` just as a URL does.

      **Also fixed: two ZooSnooz copy buttons that never minted.** `handleCopy` and
      `handleCopyClip` wrote the stored value straight to the clipboard. The Evolve tab's
      `copyText` was fixed for this on 2026-10-04; these were missed because they are separate
      handlers in a separate tab. 🚫 **When you fix a pattern, grep for every instance of it** —
      "the Evolve one is fixed" is not "it is fixed".

   ⚠️ **`challengeEvidence/` is deliberately excluded** — those photos feed the public Conservation
   Gallery, which anonymous visitors view with no way to mint anything.
   ⚠️ **Old records keep their URLs forever.** There is no migration and none is needed: both forms
   work. 🚫 Do not write a migration that rewrites stored URLs into paths — the old URLs are already
   revoked and dead, so it would buy nothing and risk every keepsake record.
0c. **Microsoft sign-in** is agreed with Taronga, not built. They supply a client ID and secret from
   an Azure app registration, and allow the redirect `https://tarongatracka.firebaseapp.com/__/auth/handler`.
   Then it is one `defaultSupportedIdpConfigs` call and a second button.

1. ~~**`firebase deploy --only storage` has NOT been run.**~~ ✅ **DONE 2026-10-02** — deployed
   alongside the folder-listing fix, so the `wildestDreams/` rule is finally live and Wildest
   Dreams uploads should now work. **Untested with a real clip** — worth one upload to confirm.
2. ~~**Decide whether Taronga actually wants a retention policy.**~~ ✅ **DONE 2026-10-03** —
   `cleanupRawClips` is built, was run on real data, and the parent letters were updated **only
   after** that. Read the four safety rules before touching it. Original note kept below for the
   reasoning.
   (was:) **Decide whether Taronga actually wants a retention policy.** ⚠️ Until 2026-09-24 the ZooSnooz
   parent letter told families raw footage was "permanently deleted within 48 hours" and the
   documentary "hosted for up to 12 months, then deleted". **Neither was ever implemented** —
   there is no scheduled function and no `deleteObject` call anywhere in the codebase — and that
   letter had already gone home to families. The wording has been corrected to describe what the
   system really does: footage is retained, and deletion can be requested via the teacher. Both
   letters now say the same thing.
   **Nothing is promised that is not delivered, but there is still no automatic deletion.** If a
   retention policy is wanted, it is a scheduled Cloud Function, and it must be scoped carefully:
   it would be an automated deleter running against real student media. The paths make it
   feasible — clips are `zoosnooz/{code}/{sid}/{animalId}.{ext}` and the film is always
   `.../documentary.{ext}` — but get the filter wrong and you destroy the keepsakes.
   ⚠️ **Never restore a retention claim to a letter before the job exists and has been tested.**
3. ✅ **DONE 2026-12-13 — the Wildest Dreams voice is a real human now.** All 39 keys of the
   `wd` pack were recorded by Cameron and converted with `PACK=wd bash scripts/finish-wd-voice.sh`.
   That closes the licensing problem: the clips were macOS **"Karen"**, and Apple's system voices
   are licensed for use on a Mac, not for redistribution inside a product. They were live on the
   public domain until this.
   ⚠️ **The pack is 39 keys, not the 22 this note used to claim.** The list is derived from the
   app's own data by `scripts/voice-keys.mjs`, never from a list kept in the script — a second
   copy drifts the first time a line changes.
   ⚠⚠ **A FIXED LIMITER VALUE CANNOT HOLD THE PEAKS, AND THE FAULT IS INVISIBLE.** `loudnorm`'s
   `TP=-1.5` is only an estimate in a single pass, and AAC at 48kbps then reconstructs peaks
   ABOVE what it was encoded from. On the first real run 4 of 39 clips **decoded above full
   scale** — wd-welcome +2.8 dBFS, wd-making +2.0, wd-nofilm +1.3, wd-offline +1.1 — which is
   audible distortion on a phone speaker. Nothing looks wrong: the files are not flat-topped,
   `astats` reports a flat factor of 0, and only measuring the DECODED peak shows it. Tightening
   the limiter to -3 dBFS fixed three of them and left `word-happy` at +0.97, because a short,
   quietly read take gets boosted hardest. The script now **encodes, measures the decoded peak,
   and re-encodes 2 dB tighter** until it clears, up to four passes.
   🚫 Do not replace that loop with a single magic number; the next quiet one-word take breaks it.
   ⚠⚠ **THE TRIM NEEDS DIFFERENT RULES AT THE HEAD AND THE TAIL, AND ONE RULE FOR BOTH EATS
   WORDS.** `silenceremove` stops trimming at the first sample over its threshold, and the click
   of a keyboard or mouse starting the take is far over it — so `animal-kangaroo` shipped as
   1.77s of which the first **1.08s** was a click at 0.05s followed by room tone, played to the
   student before the word. `start_duration` fixes that by requiring non-silence to *last* before
   it counts as speech, stepping over the click. But the same 0.10s applied to the TAIL cut the
   ends off sentences: `wd-offline` came out at 2.95s for a twelve-word line (4.07 words/sec
   against a corpus norm of ~3.5) and needed a gentler 0.03s tail to come back to 3.90s.
   🚫 Never collapse HEAD and TAIL into one variable. Across the pack this removed **5.0s** of
   dead air; the first, too-aggressive attempt removed 9.6s and 4.6s of that was speech.
   ⚠️ **The 11kHz ceiling is in the SOURCE.** The browser's MediaRecorder band-limits the take,
   confirmed on a spectrogram of the raw `.webm`, so no re-encode recovers anything above it.
   Raising 48k → 96k removes codec grain below that ceiling; it does not add bandwidth.
   ⚠️ The clips were verified by measurement only — real audio, sane duration, sane words/sec,
   decoded peak under -0.5 dBFS — but **nobody has listened to them end to end in the app.**

4. ✅ **The ZooSnooz backgrounded-tab fix is PROVEN (2026-11-03)** — a screen lock mid-stitch
   now pauses and resumes correctly, verified on a handset. ⚠️ Getting there needed the `play()`
   promise fix; the original port had a rejection escaping a `try/catch`, which left the video
   paused for good. See the 11-01 → 11-03 section. (Original note below.)
4b. (was) **The ZooSnooz backgrounded-tab fix is LIVE BUT UNPROVEN.** Ported 2026-09-24 and pushed, but
   never validated by a real stitch. Automated testing cannot prove it — a driven tab reports
   itself hidden and manufactures the very bug under test. Needs a foreground run before the next
   ZooSnooz night: build a documentary from 2–3 clips, switch away ~10s mid-way, confirm every
   segment plays video and the console carries no `[zoosnooz] … drew only N frames` line.

### The first full Evolve run — Ingleburn HS, 2026-09-22 (class `LIF0AH`)
90 students, 30 groups of three, **one phone per group**, 2.5 hours, twilight. The numbers below
came out of Firestore afterwards and should shape every Evolve decision from here.

- **28 groups joined. 4 finished all five chapters (14%).**
- **13 groups never wrote a single word.** Not blocked, not stuck — never started. No mechanic
  explains that; it is facilitation, and it is the largest single number in the data.
- **A chapter genuinely takes 14–21 minutes.** Measured from the four who finished: 56–85 minutes
  for five chapters. So five chapters is 70–105 minutes of work, inside 2.5 hours that also has
  to cover briefing, walking and gathering. With three students sharing one device it does not
  fit at all — two thirds of each group are idle at any moment, which is where "reckless and
  silly" comes from. **The behaviour was structural, not disciplinary.**
- **19 of 37 chapter saves happened in the first 10 minutes** — everyone doing the kangaroo at
  once, from wherever they were standing, because it is the one chapter with no GPS. Then a cliff.
- ⚠️ **Do not read the kangaroo clustering as evidence of a GPS fault.** The sequence gate was on,
  which forces every partial walk to be a prefix starting at the kangaroo, so a drop-out from ANY
  cause looks identical. This was initially misread as a smoking gun; it is a confound. Seven
  groups did get past the koala, so GPS was working for plenty of them.

**What changed as a result:** the sequence gate was removed (see the Evolve reference). Still
open: group starting points so a cohort can be split into streams, the one-phone-per-three
question, red torches as standard kit, and whether the film should still require all five
chapters when 4 groups in 30 reached that point.

**Red torches were the night's best discovery.** Red light preserves night vision and is far less
disturbing to nocturnal animals, which is why it is standard in nocturnal houses. Red on the
animal gave good koala footage; red on the student made the piece to camera work. It is not yet
in the app's filming guidance or the teacher info sheet — it should be.

### Recently shipped (2026-09-28 → 10-01) — ZooYard: watch, build, explain
- **Habitat Hero was absorbed into every habitat.** The standalone end-of-session task is gone;
  each animal carries its own `citizenScience` block. See "Watch, build, explain".
- **Eight habitats** (was three). ⚠️ **That list is now out of date — the giraffe was replaced by
  `nura-diya` and six activities were rewritten on 2026-10-28.** See "Watch, build, explain" for
  the current eight and the two-kinds-of-action design.
- **A two-minute watch that records nothing.** The measurement step was added 09-26 and removed
  10-01 as one step too many. ⚠️ Do not reinstate a counting activity — read the reasoning first.
- **`habitatObservations` was built and then removed** with the measurement that fed it. Never
  deployed, never written to.
- **MCQ answers scattered.** All eight sat at `correct: 0`; now two per position.
- **Stage 1 writing prompts** on all eight, closing the silent fallback-to-Stage-4 bug.
- ✅ **Walked in a browser 2026-10-01**: map with 8 markers → unlock → video placeholder → quiz →
  watch (timer counts down, skip works) → build screen. No app errors in the console. The timer
  was validated in a *driven* tab, which Chrome reports as hidden — a rAF-based countdown would
  have frozen there, and the timestamp one did not.
- #### ⚠️ The stitch screen now reports WHY it failed (2026-10-03)

Every failure path in ZooSnooz's stitch used to end on the same screen reading **"Video stitching
is not supported on this device"** — a guess presented as a diagnosis, which blamed the device
even when the real cause was an empty recording or a recorder that would not start. On a phone
there is no console, so that message made an iPhone fault impossible to investigate.

`zzStitchError` now carries a reason (recorder would not start, or the byte and chunk count when
the output was empty) and the screen shows it, with "Every clip you filmed is still saved."
beneath. Add a reason to any new failure path rather than letting it fall through to the generic
line.

**Evolve got the same treatment, and its contract changed:** `buildEvolveFilm` now resolves to
`{blob, url}` **or `{error}`** and 🚫 **never a bare null**. Its three failure paths (no clips, the
recorder refusing to start, an empty output) each carry a sentence, and the film screen shows it
above "Every chapter you filmed is still saved." The caller must test `result?.blob`, not
`result`. Evolve's screen used to say *"Your device could not stitch the film"* for every cause —
blaming a student's phone for faults that were ours, and leaving nothing to act on when Cameron
reported it failing on an iPhone.

⚠️ **The two camera steps remain unverified.** Automation cannot drive `getUserMedia`, so the
  habitat unlock photo and the build photo have never actually been captured and uploaded. That
  is the one path left to check by hand, and both are required to finish a habitat.

### Recently shipped (2026-09-27 → 09-28) — ZooYard, the 3D zoo
- **The habitat picker is a 3D model of Taronga**, full screen, with a marker welded to each
  habitat. See "The 3D zoo map" in the ZooYard reference — the compression recipe there is not
  optional and is the most expensive thing in this document to rediscover.
- **Habitats are locked** until a student photographs the real spot, and that unlock happens in
  a sheet **over the map** rather than on a screen of its own.
- **`@google/model-viewer` added** — the first new runtime dependency in a long while. ZooYard
  only, dynamically imported.
- **`blue-mountains-bushwalk.jpg` was 7.4MB** (a 3543x2362 original) and is now 419KB. It was
  being served to every student on that mission.

### Recently shipped (2026-09-25 → 09-26) — ZooYard pass
- **Field study per habitat** — the change that moves ZooYard from nature appreciation to
  science. See the ZooYard reference, and note the never-score-the-measurement rule.
- **Dr. Cam** — first-run instructions plus the helper bot on all eight ZooYard screens.
- **Written feedback** on the badge screen, ZooYard's own wording, tiered by stage.
- **Immersive write-up screen** — habitat video carried through, field-notebook card.
- **Home screen** — the orange "Let's Track!" button now joins a class instead of opening a
  Coming Soon placeholder, and the duplicate Join a Class button is gone. Public mode already
  had no route in from the home screen, which makes the eventual public/school split cleaner
  than expected.

### Recently shipped (2026-09-18 → 09-24)
- **ZooSnooz stitcher hardened** — see items 1 and 2 of the Video & media pipeline section, plus
  a wake lock and a low-framerate warning it never had.
- **Evolve is free-flowing** — chapters unlock on proximity alone, in any order.
- **Evolve trail animation** — the arrival now runs in sequence, and lit runs fade at loose ends.
- **Evolve writing is saved independently of the clip upload**, so a dead spot no longer costs a
  student their reflection as well as their film.
- **"Make it again"** on the Evolve film, so one backgrounded tab no longer ruins the keepsake.
- **`EVOLVE_MIN_WORDS` 12 → 10.**

### Recently shipped (2026-09-07 → 09-17)
- **Wildest Dreams**, a whole new mode — see its Deep Reference below.
- **Recorded voice** for everything a student taps in Wildest Dreams, replacing reliance on
  `speechSynthesis`. See "Audio & speech" in the Video & media pipeline section — that section
  is the single most expensive thing in this doc to rediscover.
- **NSW Science Life Skills outcomes** surfaced on Create Class and on Curriculum Alignment
  (new **Programs** group in the sidebar), plus a Wildest Dreams teacher information sheet.
- **Evolve filming opt-out notification** — `public/evolve-notification.html`, linked from Class
  Details for Evolve classes. Also the only place families are now told about the Advice Wall.

### Recently shipped (2026-08-25 → 08-31)
- **ZooYard photos use a real camera** (`components/PhotoCapture.jsx`) and the self-attest photo
  is now **required** before continuing. Teachers see them all in a **📍 Where students went**
  grid on class details. See the ZooYard reference.
- **PDHPE and Stage 3 Science content passes** — prompts, MCQs, instructions and four scoring
  fairness fixes. See "Content rewrites" below and the Scoring System section.
- **Class ladder** on the badge collection screen (`components/ClassLadder.jsx`).
- **Highlights Package** — printable class report, `utils/highlightsPackage.js`.
- **GitHub Pages 404 fix** — reloading any sub-path used to show GitHub's error page.
  See Build & Deploy.

### Deploy state
- Everything is **pushed to `main`**, so **tarongatracka.com.au is current**.
- **tarongatracka.web.app is behind** — last manual `firebase deploy --only hosting` was
  2026-08-13, so it is still serving the **broken stitcher**. Run
  `npm run build && firebase deploy --only hosting` to resync. See Build & Deploy.
- Firestore rules and Cloud Functions are deployed and current.
  **Storage rules are NOT** — see item 1 above.
- **The Storage bucket's CORS policy is now set** and lives in `cors.json`. See the CORS rule in
  Video & media pipeline. Reapply with:
  `gcloud storage buckets update gs://tarongatracka.firebasestorage.app --cors-file=cors.json`
  ⚠️ The `tarongatracka` project belongs to **thebiologybloke@gmail.com**, not ctr2560@gmail.com —
  the latter cannot see the bucket at all and the command fails with a permissions error.

### Evolve — what is built
Student flow is complete and verified end to end: opener → winding map → per chapter
(insight → 60s watch → write → film) → upload gate → stitch → film → keepsake doc in
`evolve_docs`. Teacher side has its own table plus landscape A4 pledge certificates.

**Staff portal Evolve views** (2026-08-23) live at **Programmes → ✦ Evolve**, with two sub-tabs:
**🎬 Films** (per student: watch, download and copy the film, plus every chapter clip, plus the
souvenir link) and **🖨 Pledges** (per class: read the koala pledges, print certificates for a
whole class or one student). Both are deliberate copies of `ZooSnoozAdminTab`'s shape rather than
shared components — see the comment on `EvolveFilmsTab`.

**Chapters are gated by PROXIMITY ONLY** (2026-09-23). A chapter unlocks when the student is near
the animal, in any order. `EvolveScreen.jsx`, in the `EVOLVE_STORY_ORDER` map.

⚠️ They were also gated **in sequence** from 2026-08-20 to 2026-09-23 — a chapter needed the
previous one finished. **Do not reinstate it.** It is fine for one class and does not survive a
cohort: at the first full run (Ingleburn HS, 90 students in 30 groups, 2026-09-22) it forced every
group to start at the kangaroo, produced a 90-student jam at stop one, and only 4–5 groups
finished all five chapters.

**Removing it does not affect the film.** `buildEvolveFilm` is handed `EVOLVE_STORY_ORDER`
filtered to whichever chapters have a clip, so the film always assembles in narrative order no
matter what order it was shot in. Verified by filming in reverse: the film still reads
kangaroo → koala → giraffe → lion → tiger. Capture order and story order were always independent
— that is what `order` on each chapter is for.

The trail graphic now lights each leg from **that stop's own** completion rather than the previous
chapter's, or a free-flowing student would see a dashed leg beside a chapter they had finished.

### Evolve — what is NOT built
1. **Advice Wall.** The giraffe chapter already writes to `evolveAdvice` with
   `status: 'pending'`, `cohortYear`, and no student name — but **nothing reads that collection**.
   ⚠️ **The consent notice was removed from the giraffe write screen on 2026-08-20** at Cameron's
   request. It was the only place a student was told their writing might be shown to others, so
   the wall now takes writing from students who were never asked.
   **Partly addressed 2026-09-17**: `public/evolve-notification.html` discloses it to families —
   shared writing is attributed by year group only, never by name or alias, and moderated before
   anything is shown. That is now the ONLY place anyone is told. There is deliberately **no
   checkbox** for it (Cameron's call), so declining is a verbal arrangement with the teacher: no
   record is kept and the staff moderation view has nothing to filter on. Moderation still gates what
   appears and it stays alias-attributed, but if consent is wanted back the cheap version is a
   checkbox setting `consented: true` on the `evolveAdvice` doc so moderation can filter on it.
   Needs: staff moderation UI, and a standalone wall. Cameron wants it as its own page, on the
   teacher side and possibly Wildly's homepage. Because Wildly points at the same Firestore
   project, one collection can serve both with no API between them. This is the agreed next piece.
2. **Teacher/staff analytics for Evolve** beyond the class table — nothing in `AdminDashboardScreen`
   knows about `sessionType: 'evolve'` yet (the Analytics tab's view filters and aggregations have
   no Evolve branch).
3. **Class export** of the writing, for a school's own reflection ceremony.
4. ~~**Souvenir URL route.**~~ **BUILT 2026-08-20** — see "Souvenir route" in the Evolve deep
   reference. `?doc=ev_{classCode}_{studentId}_{token}` resolves through `evolve_docs`.
5. **Kangaroo GPS.** `latitude`/`longitude` are still `null` in `evolveAnimals.js`, so that
   chapter unlocks with no proximity check at all — from anywhere in the zoo. Needs capturing on
   site at the Australian Walkabout. The photo exists.
   ⚠️ Now that the sequence gate is gone (2026-09-23) this is no longer a blocker, but it is a
   bigger hole: with proximity as the ONLY lock, the kangaroo has no lock whatsoever.

### Open decisions Cameron has parked
- **Portrait vs landscape film.** Kept portrait: capture matches the film, students hold phones
  vertically, and the film is a personal keepsake. If it ever needs projecting at a school
  ceremony, the agreed option is a landscape output with the portrait clip centred and a blurred
  copy filling the sides — a change in the stitcher only, nothing students do changes.
- **"Skip the timer"** on the 60-second watch screen exists so thirty students on a schedule
  aren't locked in place for five minutes. Deliberately quiet. Remove if it gets abused.
- **Student attribution is by animal alias** (Quoll, Bilby). Evolve stores no real names, which is
  why pledge certificates and the Advice Wall are alias/cohort-attributed.

### ⚠️ Security posture (assessed against the LIVE project, 2026-10-02)

**Root cause, and the thing to understand before touching any of this:** students have no logins
and the staff portal had no real login, so the browser talks straight to Firestore and Storage.
For the app to work, the database had to be left open. Nearly every finding below follows from
that one decision.

Measured, not theorised. A 15-line script using only the public config from the JS bundle, **with
no login at all**, returned: `classes` 10, `students` (collection group) 104, `zoosnooz_docs` 38,
`studentFeedback` 32, `evolveAdvice` 21, `accessCodes` 90, `adminAccess` 1 — in **1.4 seconds**.
`teachers` was correctly DENIED.

#### ✅ FIXED and verified 2026-10-02
- **Staff portal authentication bypass.** `adminAccess` was `allow read: if true` and the document
  ID *is* the access code, so listing the collection returned the staff password. Now
  `read, write: if false`, verified denied from an unauthenticated client. Verification moved to
  the **`verifyAdminCode`** Cloud Function (Admin SDK, bypasses rules), with per-IP lockout in
  `adminAuthAttempts` after 10 failures in 15 minutes — because moving the check server-side
  without throttling just converts "read the code" into "guess it fast".
  ⚠️ **Never reopen `read` on `adminAccess` to debug a login problem. That IS the vulnerability.**
- **Storage folder listing closed, uploads restricted to media, deletes denied.** See item 1.
- **Destructive writes now need a login.** See item 2.
- **App Check scaffolding** in `src/firebase.js`, inert until `VITE_APPCHECK_SITE_KEY` is set.
  Read the rollout notes in that file before enabling — **Wildly shares this project and will go
  down if enforcement is switched on before Wildly sends tokens too.**

#### 🔴 STILL OPEN — in rough priority order
⚠️⚠️ **This heading is stale and kept only for the reasoning underneath it.** Re-checked
2026-12-19: the signed-URL item below was unblocked the same day it was written, the tokens were
revoked, and every upload site stores a path. **For what is actually open, read 📍 CURRENT STATE
at the top of this file.** 🚫 Do not plan work from this list.

#### ✅ Item 2 — signed URLs: STARTED 2026-10-03, BLOCKED ON AN IAM GRANT, THEN UNBLOCKED

`getMediaUrl` is built and deployed. It mints a **v4 signed URL valid for 60 minutes**, and takes
the storage path **out of the already-stored URL** rather than requiring a migration — so it can
be proven before anything in the database is rewritten.

Entitlement, two ways only:
- **souvenir** — verifies `souvenirToken` against the keepsake document. ⚠️ This is the point of
  the exercise: the token currently protects the *page*; this makes it protect the *file*.
- **staff** — a verified staff ID token.

✅ **UNBLOCKED and the souvenir path is live (2026-10-03).** The IAM grant was made and verified;
both souvenir viewers (Evolve and Wildest Dreams) now play from a signed URL. Proven end to end
on a real keepsake: `X-Goog-Expires=3600`, byte-range fetch returns **206**, and a wrong token
still returns "Code not found".

⚠️ **The viewers fall back to the stored permanent URL if minting fails.** A student opening their
keepsake must never meet a broken player because a function was cold. That is the pre-existing
behaviour, not a new hole — and it means the hole is not fully closed until the old download
tokens are revoked (see below).

**The blocker that was hit, for next time:**
🚫 **The Cloud Functions service account could not sign.** Confirmed by direct test:
`Permission 'iam.serviceAccounts.signBlob' denied`. This is **not a code bug** and no amount of
rewriting will fix it.

**The grant required** (Google Cloud Console → IAM & Admin → Service Accounts):
give `925190436532-compute@developer.gserviceaccount.com` the role
**Service Account Token Creator** *on itself*.

⚠️ Test signing FIRST on any future signed-URL work. Discovering this after rewiring every media
read path would mean unpicking the most fragile code in the repo. The guards were verified
working before this was found: missing token → 400, wrong token → 404, staff path unauthenticated
→ 403.

**Teacher and staff views converted too (2026-10-03).** `components/SignedMedia.jsx` provides
`SignedVideo` / `SignedImage` / `SignedLink`, backed by `utils/useSignedMedia.js`. Used in Class
Details (Evolve film modal, ZooYard habitat photos, citizen science thumbnails) and the staff
submissions list.

⚠️ **Teachers are scoped to classes they own.** `getMediaUrl`'s educator path checks
`classes/{code}.teacherEmail` against the caller; staff bypass that. Without the scoping any
signed-in teacher could mint a URL for any media in any school. Pass `classCode` or a teacher is
refused.

⚠️ **Every one of these falls back to the stored permanent URL** while minting and if minting
fails. Media must never blank out because a function was cold — a teacher staring at an empty
photo grid would reasonably conclude the app had lost their students' work. **This is also why
none of it closes the hole until the tokens are revoked.**

⚠️ `SignedVideo` re-keys the element on the signed URL. Swapping a `<video>` src after it has
started loading is unreliable — React reuses the node and the browser can keep the old stream.
Same class of trap as the recorder/playback issue in the Video & media pipeline section.

**Student minting path added (2026-10-03).** Students are anonymous, so they cannot use the
educator path; `kind: 'student'` matches the caller's uid against `deviceUid` on their own student
record, and additionally requires the requested object to sit under `/{classCode}/{studentId}/`.
Needed for RESUME: mid-session the stitchers use local blob URLs and never touch Storage, but on
resume they rehydrate from stored URLs.

⚠️ **A bug was caught here in testing and is worth remembering.** The first version also allowed
*unclaimed* records, mirroring the back-compat arm in `firestore.rules` — and it returned a signed
URL to a caller **with no authentication at all**. The rule's null arm permits *writes* to a
legacy record, which is a pre-existing state; copying it here would have handed out *read* access
to a legacy student's film, and the paths are guessable (class code + a short alias list + known
animal ids). **Do not mirror a permissive rule into a different context without asking what it
grants there.**

⚠️ **Precondition for revocation:** a legacy record with no `deviceUid` cannot mint. Those are
finished excursions; if one ever needs to resume, the teacher's "New device" flow re-claims it.

#### ✅ `revokeDownloadTokens` HAS BEEN RUN (2026-10-03). The permanent links are gone.

Cameron ran it. **Verified against the live bucket:** `evolve/LIF0AH/…` (the Ingleburn excursion)
has **no `firebaseStorageDownloadTokens`** and its old-style download URL returns **401**. The
media itself is untouched — this removes the key, not the file.

⚠️ **Objects uploaded SINCE still carry a fresh token**, because Firebase mints one on
`getDownloadURL()`. Revocation closed the legacy leak; it did not stop new permanent URLs
existing. Closing that properly means storing storage *paths* and never calling
`getDownloadURL()` — a change at every upload site, still not done.

#### ⚠️⚠️ THE FALLBACK INVERTED ITS MEANING THE MOMENT THIS RAN — fixed the same day

Every signed-URL helper was written to **fall back to the stored URL** if minting failed, on the
reasoning that "media must never blank out because a function was cold". That was right **while
the stored URL worked**. After revocation the stored URL is a guaranteed **401**, so the fallback
stopped being a graceful degradation and became a promise of a broken black player with no
message — the worst possible outcome, and indistinguishable from lost work.

Changed everywhere:
- `useSignedMedia` now returns **`{ url, failed }`**. `failed` means minting definitively failed.
- `SignedVideo` / `SignedImage` / `SignedLink` render a plain "the link needs renewing, the video
  itself is safe" note instead of a dead element.
- `mintMediaUrl` returns **null** rather than the stored URL, and the three staff handlers that
  used to `window.open(await mintMediaUrl(...))` now check it — otherwise they open a dead tab.
- Non-Storage URLs are passed through untouched and never treated as failures.

🚫 **Do not restore the silent fallback.** It now renders as data loss.

**The souvenir viewer got the same treatment, and it matters most** — it is the page a student or
family opens from an NFC tag, possibly years later. `mintSouvenirUrl` now **retries once** (a cold
Cloud Function is the common transient failure, and it stops retrying on a 400/404 where the token
is simply wrong), and returns **null** rather than a revoked Storage URL.
⚠️ The Evolve souvenir's failure message said **"This film is no longer available"**, which is
untrue and about the most alarming thing a keepsake page can say. The film is in Storage; the link
expired. Both viewers now say the film is safe and the link needs renewing. 🚫 Never word a media
failure as though the student's work is gone.

⚠️ **THIS IS ALSO THE LIKELY CAUSE OF THE CARDS-ONLY FILM**, which had been left as "cause
unknown". The failing run was a RESUME: clip URLs were rehydrated from Firestore, `mintStudentMedia`
failed (the `ensureStudentAuth` race meant the student's uid no longer matched `deviceUid`, so
`getMediaUrl` refused them), and the code then fell back to the stored URLs — which revocation had
just killed. Every clip 401s, so no audio and no picture, and both failures were swallowed. Films
built in-session worked throughout because they use local `blob:` URLs and never touch Storage.
**Two separate bugs plus a deliberate change, combining into one symptom with no error message.**

Converted: souvenir viewers, Class Details (Evolve film, ZooSnooz documentary + clips, ZooYard
photos, citizen science thumbnails), staff watch/download handlers, and the **resume paths** in
Evolve and Wildest Dreams. ZooSnooz needed none — it only ever uses local blob URLs in-session.

🚫 **DO NOT RUN `revokeDownloadTokens` UNTIL A HUMAN HAS WATCHED A FILM PLAY FROM A RESUMED
SESSION ON A REAL DEVICE.** It is irreversible: deleting the token kills every existing link for
that object permanently, and a replacement token is a *different* token, so links already handed
out stay dead. Automated testing cannot validate this — a driven tab reports itself hidden and
manufactures the very failure being tested for.

⚠️ **Scope excludes `challengeEvidence/`** — those photos feed the public Conservation Gallery,
which anonymous visitors view with no way to mint a URL.

⚠️ **WHAT REVOCATION DOES NOT FIX, and this matters for how it is described:** new uploads still
receive a fresh token from Firebase automatically. Revoking closes the **legacy** leak — links
that have already escaped. It does **not** stop new permanent URLs existing. Closing that
properly means never calling `getDownloadURL()` and storing storage paths instead, which is a
change to every upload site and a separate piece of work.

**Previously listed as remaining:**


**What is already closed:** enumeration, at both layers. The bucket cannot be browsed (Storage
`list` denied + App Check), and the URLs cannot be read out of Firestore (App Check enforced). So
the only way to hold a link now is to have been *given* one.

**What remains:** a download URL is permanent. A link that has leaked keeps working forever, and
⚠️ **the souvenir token protects the page, not the file** — anyone holding the raw file URL skips
the token entirely.

**Why it was deferred.** The fix touches every media read path: the stitchers (at the time
ZooSnooz, Evolve and Wildest Dreams; ZooSnooz's moved to the server on 2026-11-17),
`DocumentaryViewer`, the staff film tabs, the Class Details photo grids,
the Conservation Gallery and the ZooYard write-up screen. That is the most fragile code in this
repo — see the Video & media pipeline section, which records three separate silent failures
(audio with no picture, canvas tainting, CORS mistaken for a stitcher bug). Rewriting it in a
hurry is how a fourth happens.

**The design, when it is built:**
1. A Cloud Function mints a **short-lived signed URL** (`getSignedUrl`, ~1 hour) on demand.
2. Callers prove entitlement one of three ways: a valid **souvenir token** (which finally makes
   the token protect the *file*), a **staff ID token**, or an authenticated **teacher** for their
   own class.
3. Stored `filmURL` / `clipURL` fields become storage *paths*, not URLs.
4. ⚠️ **Revoke the existing `firebaseStorageDownloadTokens`** on every object — otherwise every
   old permanent link keeps working and the change buys nothing. This is all-or-nothing: the
   moment tokens are revoked, anything still using a stored URL breaks, so it ships together.
5. ⚠️ Re-check CORS: signed URLs are served from a different host, and `cors.json` must cover it.
6. ⚠️ Verify the stitchers **in a foreground browser**. Automated checks cannot validate this
   pipeline — a driven tab reports itself hidden and manufactures the very bug under test.

**Honest risk assessment at the time of deferring:** the realistic worst case is a student sharing
their own souvenir link and the recipient keeping it. That is a very different order of problem
from the 211 harvestable URLs this started as.

1. **Student media is still downloadable by anyone who knows a filename** — but 🟡 **folder
   browsing was closed 2026-10-02**, which was the serious half. `read` was split into `get`
   (kept) and `list` (denied) on all five student paths plus the catch-all; verified
   `storage/unauthorized` on all five from an unauthenticated client, while a real stored clip
   still returns 206. Neither app ever calls `listAll()`, so this cost nothing.
   ⚠️ Still only security-by-unguessable-URL. Real fix is short-lived signed URLs; that touches
   every media read path (stitchers, DocumentaryViewer, admin tabs) so it is its own piece of
   work, not a quick one.
   **Also hardened the same day:** uploads to student paths are now limited to `image/*` and
   `video/*` under 300MB (`isStudentMedia()` in `storage.rules`), and **delete is denied
   outright**. Before this, anyone could upload an HTML phishing page or an executable onto
   Taronga's bucket, or delete a student's film. Verified live: html/pdf/octet-stream rejected,
   `video/webm;codecs=vp9,opus` and `image/jpeg` accepted, delete blocked, folder listing blocked.
   ⚠️ A mitigation, not a cure — an attacker can still declare `video/mp4` and upload bytes. What
   it buys is that the file is then *served* as video, so it cannot work as a phishing page.
   ⚠️ Any new student upload MUST set `contentType` or it will fail **silently**.
#### Student device identity (2026-10-03) — STAGE 1 SHIPPED, RULE NOT YET TIGHTENED

Students now get an **anonymous Firebase Auth identity** on join, stamped onto their record as
`deviceUid`. `utils/studentAuth.js` is the entry point.

✅ **STAGE 2 SHIPPED 2026-10-03** — the rule is now tightened (below), after `deviceUid` was
confirmed appearing on real records in Firestore.

#### 🔴 STAGE 2 WAS ROLLED BACK THE SAME DAY — the auth-restore race. Read this before re-tightening.

**Symptom as reported:** "the stitching on my phone didn't work and I tried separately on my
laptop and I did the reload after the two. None of the videos will save, the draft won't save."

**Cause:** `ensureStudentAuth()` checked `auth.currentUser` *immediately*. That value is **null for
the first moments of every page load** — Firebase restores a persisted session asynchronously — so
it looked like nobody was signed in and called `signInAnonymously()`, minting a **brand new
anonymous user with a new uid on every single reload**.

`deviceUid` is stamped at JOIN and only at join, so the record kept the uid from the original
join while the device moved on to a throwaway one. The tightened rule then refused **every student
write**. Drafts stopped saving, clips stopped saving, and **silently**, because student writes are
backgrounded and nothing surfaces a rejection. It also created an orphaned anonymous account per
reload (Firebase's 30-day auto-cleanup is on, so those age out).

⚠️ **This is the second time in one day that a correct-looking tightening produced a silent
failure** (the other: a permissive rule mirrored into `getMediaUrl`). **A denied student write has
no user-visible symptom.** Anything that narrows a student write must be tested across a RELOAD on
a real device, not just on a fresh join — a fresh join passed every time, because `allow create`
was never touched.

**Fixed:** `ensureStudentAuth()` now awaits `auth.authStateReady()` (falling back to a one-shot
`onAuthStateChanged`) before deciding whether to sign in.

**Also added, and it is the precondition for re-tightening:** `claimStudentRecord()` in
`utils/studentAuth.js`, called on resume from `AppContext`. It stamps the current uid onto a record
that has **no uid yet**, which is what finally lets an unclaimed record become claimed — before
this, the uid was written at join and nowhere else, so a released or legacy record stayed unclaimed
for life.
🚫 **It never overwrites an existing claim.** Doing so would let any device that knew a class code
and an alias steal a record off the device holding it, which is the whole thing the uid prevents.
Releasing a claim stays a teacher action (Class Details → "New device").

✅ **RE-TIGHTENED AND DEPLOYED 2026-10-03**, after Cameron verified a save across a reload on a
laptop. The rule is back to `unclaimedStudentRecord() || ownsStudentRecord() || isEducator()`.
The relaxation to `allow update: if true` lasted about an hour — service was restored first on
purpose, since a student losing their film is worse than a window of exposure no wider than it had
been that morning.

⚠️ **If a student who joined during that window cannot save**, their record holds a uid that
device no longer uses. Repair is Class Details → **"New device"**, after which the resume-time
claim re-stamps it. Only test records should be affected: the feature shipped and broke the same
day, so no class had run on it.

⚠️ **NOT YET VERIFIED END-TO-END BY A REAL STUDENT RUN.** Browser automation could not complete a
join (keystrokes stopped reaching the page), so a human needs to join a class and confirm progress
saves. What *is* established by inspection: **joining cannot break**, because `allow create: if
true` is unchanged and a join writes a new document. The risk is confined to *updates* by a
student whose `deviceUid` no longer matches.

**Rollback if it misbehaves:** set `allow update: if true;` on `students` and redeploy rules. One
line, no client change needed.

The rule:

```
allow update: if resource.data.deviceUid == null
              || request.auth.uid == resource.data.deviceUid;
```

The `== null` arm is required for back-compat: every record created before today has no
`deviceUid`, and those classes must keep working. Protection applies to new classes; old ones age
out.

**Why anonymous auth and NOT a Cloud Function proxy** (considered and rejected):
- ⚠️ The Firestore SDK **queues writes while offline** and sends them when signal returns. Most of
  Taronga has no reception. An HTTP call to a function does **not** queue — it fails. The "safer"
  option would have cost students their work on a real excursion.
- It was ~45 call sites across every mode, against ~4 files here.

⚠️ **Never sign in anonymously over an existing session.** A teacher demonstrating the student
flow on their own device is signed in as themselves; replacing that would silently sign them out
of the teacher portal. `ensureStudentAuth()` returns the existing user if there is one.

⚠️ **Anonymous sign-in failing must never block a student.** It is caught and ignored — a locked
down school network or a browser blocking storage would otherwise strand a whole class at the
gate. They write without a uid, exactly as before.

**The escape hatch is not optional.** A student's record is claimed by the device that joined on
it, so a swapped tablet, a shared iPad, or a class resumed after Firebase's 30-day anonymous
auto-cleanup leaves them unable to save. **Class Details → "New device"** clears the claim.
🚫 Do not tighten the rule without that button in place.

2. **`students` create/update is still open** — 104 student records readable and *alterable* by
   anyone with no login. 🟡 **Deletion was closed 2026-10-02**: `classes` create/update/delete
   and `students` delete now require Firebase Auth, so the one irreversible action is gone.
   Verified live, unauthenticated: delete class / delete student / create class / change a class
   setting all BLOCKED, while student join and progress saves still work.
   ⚠️ `students` create/update **must** stay open until student writes are routed through a
   Cloud Function — students have no auth at all and every mode saves progress as they go. That
   is the remaining big piece and it is weeks of work, not a rules tweak.
   The staff Control Room's wipe-all-data relied on the open deletes and now goes through the
   `adminWipeAllData` function (access code re-verified server-side, explicit confirm string,
   batched, logged).
   ⚠️ **The Control Room's own password is HARDCODED IN THE CLIENT BUNDLE in plain text.** It is
   a UI speed bump, not a security control. Never let it be the only gate on a destructive
   action — which is why the function re-checks the real access code regardless.
3. 🟡 **Retention: half built 2026-10-03.** `cleanupRawClips` removes the RAW PER-CHAPTER CLIPS
   once they have been stitched into a film. **Stitched films are kept indefinitely** — they are
   the keepsake, and the Year 7 → Year 12 comparison depends on them surviving six years.
   Control Room → Old footage cleanup. **Preview first; the delete button only appears after one.**

   ⚠️⚠️ **THIS IS AN AUTOMATED DELETER POINTED AT CHILDREN'S MEDIA.** Four safety rules, all
   load-bearing, all in the function:
   1. **Dry run is the default.** Deleting needs an explicit `dryRun: false`.
   2. **Nothing is deleted from a folder with no film in it** — if the stitch failed, the clips
      are all the student has.
   3. **The film is never a candidate** (`KEEP_PATTERNS` = `film.*`, `documentary.*`).
   4. **Age threshold**, floored at 30 days, so a class mid-excursion is never affected.
   🚫 Do not add a "force" or "delete everything" mode. There is no legitimate use for one.

   **Still missing:** nothing runs this on a schedule — it is manual, which is the safer place to
   start.

   ✅ **Run and verified by Cameron on real data (2026-10-03).** Only then were the parent letters
   updated — both now state that raw clips are deleted after 12 months and the finished film is
   kept. ⚠️ That order matters and must be repeated for any future retention claim: the ZooSnooz
   letter once promised 48-hour deletion that was never built, and it had already gone home to
   families. **Built is not the same as proven, and a letter may only state what is proven.**

4. ~~**No consent record.**~~ **CLOSED BY DECISION, not by code (2026-10-03).** Filming consent
   stays with the school, not with Tracka. Both parent letters already run an opt-out model and
   already state what an opted-out student does instead. Cameron's position: a student who may not
   be filmed becomes **the crew** — they operate the camera rather than appear on it — and
   arranging that is the teacher's job on the day.
   🚫 **Do not build a consent flag into the app.** It would duplicate a process the school already
   owns, and "what does an opted-out student do" is a teaching decision, not a database field.
   Wildest Dreams is entirely video and has no non-filming version, which is precisely why this
   belongs with the teacher.
   ⚠️ **Updated 2026-11-07.** There IS a teacher-level checkbox on Create Class, now on all three
   filming modes, and it is a **commitment to obtain** consent rather than a claim that it
   exists. That is an attestation by the teacher, not a per-student flag, so the decision above
   stands. Wildest Dreams finally has its own parent letter; its opt-out makes the student the
   camera operator, because there is nothing else it could honestly promise.
4. **No consent record.** Filming opt-out is a verbal arrangement with the teacher; nothing in the
   data marks a student as not-to-be-filmed, so moderation has nothing to filter on.
5. Open writes on `accessCodes` (90 teacher invite codes), `settings`, `schools`, `prePostLinks`.
6. ~~**No real staff logins.**~~ ✅ **DONE 2026-10-03** — see "Staff portal sign-in" below.
   (was:) The portal is still one shared access code — now server-verified and
   rate-limited, but shared, so there is no accountability for who approved or deleted what, and
   no per-person revocation. 🟡 The groundwork landed 2026-10-03 (see the role-escalation fix
   below): `isWildlyStaff()` is now a trustworthy email allowlist. The remaining work is signing
   staff into the Tracka portal with Firebase Auth checked against that allowlist, then retiring
   the shared code and tightening the `if true` collections to `isWildlyStaff()`.

#### ⚠️ What App Check on Storage does and does NOT cover (verified 2026-10-03)

Enforcement was switched on for Cloud Storage. Measured against the live project:

| Unauthenticated, no App Check token | |
|---|---|
| Browse folders (`listAll`) | 🚫 blocked |
| Upload (`uploadBytes`) | 🚫 blocked — `storage/unauthenticated` |
| Read metadata / get a download URL via the SDK | 🚫 blocked |
| **Plain `fetch()` of an existing `?alt=media&token=…` download URL** | ✅ **still returns 200** |

⚠️ **App Check protects the Firebase Storage SDK, not the tokenised download URLs.** Those are
designed to be shareable — they are what goes in an `<img src>` and in every souvenir link — so
they keep working, which is exactly why nothing broke.

**The security consequence, and it matters:** harvesting is closed (you cannot browse the bucket,
and you cannot read the URLs out of Firestore any more because Firestore is enforced), but **a URL
that has already leaked still works forever.** Only short-lived signed URLs fix that, which is why
item 2 of the security list stays open even with App Check fully enforced.

⚠️ Enforcement took about **one minute to propagate**. A single test immediately after flipping the
switch will wrongly report that it did not work.

#### Staff portal sign-in (2026-10-03) — a real account, not a shared code
✅ **Verified in the field by Cameron**: real password set, sign-in works, portal functions.

The Taronga staff portal now signs in with **Firebase Auth email + password**, checked against an
email allowlist. The shared access code is gone from the portal entirely.

**Why.** The portal can approve submissions, read every class and school, and **wipe all data**.
With a shared code, "who did that?" had no answer, one person could not be revoked, and codes
spread quietly by email.

- `src/constants/tarongaStaff.js` — `TARONGA_STAFF_EMAILS`, used for the **UI only**.
- `isWildlyStaff()` in `firestore.rules` — the **real** control, enforced server-side.
- `TARONGA_STAFF_EMAILS` in `functions/index.js` — for the admin endpoints.

⚠️ **All three lists must agree.** Appointing a staff member means editing all three and
deploying rules + functions + client. `firestore.rules` is the one that actually protects data;
adding an email to the client alone grants nothing and just produces a dashboard where every
panel fails.

**The admin Cloud Functions verify an ID token**, not a code. `getAdminTeacherRoster` and
`adminWipeAllData` call `verifyStaff(req)`, which checks a `Bearer` token and the allowlist.
Verified live: both return 403 with no token, with a junk token, **and with the old access code**.
`adminWipeAllData` now logs the staff email that ran it, which is the entire point of the change.

🚫 **Never add "or a valid access code" back as a fallback** to those endpoints.

⚠️ The dashboard gate waits for `authLoading` before bouncing to the login screen — without that,
a page refresh throws a signed-in staff member out while Firebase is still restoring the session.
Sign Out now calls `auth.signOut()`; clearing local state alone would leave the account signed in
on a shared Taronga machine.

**No self-service password reset on the staff login, on purpose.** Self-service suits teachers
(many of them, and the account only reaches their own classes) and not staff (very few, and the
account reads every school and can wipe all data). A locked-out staff member contacts the
administrator, who issues a link from **Control Room → Staff accounts**.
🚫 Do not add a "Forgot password?" link back to `AdminLoginScreen`.

**`generateStaffPasswordReset`** does this, and makes **two** checks: the CALLER must be signed in
as staff, *and* the TARGET must itself be on the staff allowlist. ⚠️ Without the second check this
would be an account-takeover tool for every teacher account in the project. Verified live: 403
with no token, a junk token, the old access code, and for a non-staff target.

It **returns the link rather than emailing it**. Mail to DoE and zoo.nsw.gov.au addresses has been
silently dropped by their gateways before (see the mentor-report notes), and a reset that fails
silently is worse than one the administrator passes on through a channel they know works.

⚠️ **A rotatable code as a second gate on destructive actions is still open as an idea** — the
better version of "email + code", putting the second factor where the danger is rather than on the
front door. Firebase also supports proper TOTP MFA, which is what Taronga IT would recognise.

`verifyAdminCode` and the `adminAccess` collection still exist but are **no longer used by the
portal**. Safe to remove once the new sign-in has been exercised in the field.

#### ✅ The Control Room gate is a RE-AUTHENTICATION now (2026-10-03)

It was `if (input === 'Bowie')` — a literal string in the client bundle, readable by anyone who
opened the JavaScript, the same for every staff member, and impossible to revoke. It sat in front
of wipe-all-data.

Now the signed-in staff member re-enters **their own password** and Firebase verifies it
(`reauthenticateWithCredential`). That proves the person at the keyboard is the account holder
rather than someone who sat down at an unlocked laptop, it is per-person, it dies with the
account, and there is nothing in the bundle to read. **It re-locks after 15 minutes** — an unlock
that lasts as long as the tab defeats the point.

It also conveniently satisfies Firebase's "recent login" requirement, which is what lets the
two-step panel enrol a factor without prompting again.

🚫 **Never put a shared secret in front of a destructive action.**

#### ✅ SIGN IN WITH GOOGLE — the easiest MFA is the one someone else already runs (2026-10-03)

**`google.com` is enabled on the live project** (it already had a clientId provisioned, so unlike
the SMS saga this needed no console work):
```bash
curl -s -X PATCH -H "Authorization: Bearer $(gcloud auth print-access-token)" \
  -H "x-goog-user-project: tarongatracka" -H "Content-Type: application/json" \
  ".../admin/v2/projects/tarongatracka/defaultSupportedIdpConfigs/google.com?updateMask=enabled" \
  -d '{"enabled":true}'
```

**Why this is the right answer to "is there an easier way".** A Google account already carries
whatever two-step its owner has set, checked by Google before Firebase sees anything. The staff
member enrols nothing, types no codes, and Taronga maintains none of it. It is also the one option
that gets *easier* as the staff list grows.

⚠️ **The staff check still runs, and must.** A Google sign-in proves identity, not entitlement —
anyone with a Google account can press the button. A non-staff account is signed straight back out,
exactly as on the password path. 🚫 Never treat "signed in with Google" as "is staff".

⚠️ **The Google path handles `auth/multi-factor-auth-required` too.** An account can have both a
Google identity and an enrolled authenticator, and skipping that branch would strand them.

🚫 **DO NOT REMOVE EMAIL + PASSWORD.** Taronga staff on `@zoo.nsw.gov.au` are very likely a
Microsoft shop, not Google. The password path is the only thing standing between a provider problem
and a portal nobody can enter.

**MICROSOFT IS NOT BUILT, and cannot be from this side.** `microsoft.com` as an IdP needs an **app
registration in Taronga's own Azure AD** — a client ID and secret that only their IT can issue.
That is a meeting conversation, and a good one to have: it would mean Taronga's own identity team
controls staff access and revocation, with no credentials held by this project at all. Once they
provide the two values it is one `defaultSupportedIdpConfigs` call plus a second button.

#### 🔄 TOTP ENROLMENT WAS BUILT AND THEN REMOVED THE SAME DAY (2026-10-03)

It worked — Cameron enrolled successfully (`totpInfo`, 00:07:28Z). It was removed once **Sign in
with Google** landed, because Google does the same job with nothing to set up. `qrcode` was
uninstalled with it.

⚠️ **THE SIGN-IN CHALLENGE IN `AdminLoginScreen.jsx` WAS DELIBERATELY KEPT.** A second factor can
still exist on an account — enrolled before the panel went, added from the Firebase console, or
arriving with a future provider — and without that code Firebase throws
`auth/multi-factor-auth-required` at a screen that cannot answer it. That is a permanent lockout
for a portal with nobody above the root admin. 🚫 Do not delete it as dead code.

⚠️ **CHECK FOR ENROLLED FACTORS BEFORE REMOVING ANY MFA UI.** Cameron's account had one at the
time of this request, and deleting the screen without clearing it would have locked him out:
```bash
curl -s -X POST -H "Authorization: Bearer $(gcloud auth print-access-token)" \
  -H "x-goog-user-project: tarongatracka" -H "Content-Type: application/json" \
  https://identitytoolkit.googleapis.com/v1/projects/tarongatracka/accounts:query -d '{}'
```
and look for `mfaInfo`. Clear with `accounts:update` (see Recovery above).

**`mfa.state` is left ENABLED on the project.** Nothing can enrol through the app, so it is inert,
and leaving it on means a factor added from the console still works.

**What provides MFA now:** Google sign-in, carrying whatever two-step the account's owner has set.
⚠️ **A staff member using EMAIL AND PASSWORD has no second factor.** That is the honest position to
state — it is not "MFA everywhere", it is "MFA for anyone signing in with Google", and the
Microsoft route would extend it to the rest.

#### (historical) Two-step sign-in for staff (TOTP) — how it was built

**Control Room → Two-step sign-in** enrols an authenticator app against the staff member's own
account; `AdminLoginScreen` handles the `auth/multi-factor-auth-required` challenge on sign-in.

⚠️ **The CHALLENGE was shipped before anyone can enrol, deliberately.** Enrolling first, on a
build that could not answer the challenge, would lock that person out of the portal entirely.

**AUTHENTICATOR APP ONLY. SMS was built, hit a wall, and was removed the same day (2026-10-03).**

🚫 **DO NOT REBUILD SMS WITHOUT READING THE BLOCKER BELOW.** The client code worked; the project
could not be provisioned for it from the API, the enrolment succeeded while **sign-in could not
send a code**, and the net effect was Cameron **locked out of his own portal** with a phone factor
on his account. It was removed by clearing the factor through the Admin API (see Recovery), and
`signIn.phoneNumber` is switched back off so the SMS-fraud surface is closed again.

The usability argument for SMS was real and correct — *"if it's confusing me it's gonna confuse my
other staff members"*. It was defeated by the thing not working, not by the security ranking. What
removed the usability problem instead was the **QR code**: scan, six digits, done.

*(Historical: the original reasoning, still true, was that SIM-swap defeats SMS, it costs per
message, and it means holding a mobile number for every staff member in a project whose main
privacy claim is that it stores almost nothing personal.)*

The first version was TOTP only, on the reasoning that SIM-swap defeats SMS, SMS costs per
message, and it means holding a mobile number for every staff member in a project whose main
privacy claim is that it stores almost nothing personal. **All of that is still true.** It was
overruled by a better argument from Cameron: *"if it's confusing me it's gonna confuse my other
staff members."*

⚠️ **A control nobody turns on protects nothing.** The staff here are zoo educators, not security
engineers, and the realistic threat is a reused or phished password — which SMS stops just as well
as TOTP. SIM-swap is a targeted attack on a named individual; it is not what this portal faces.
🚫 Do not re-argue this back to TOTP-only on the strength of the theoretical ranking. The
authenticator app is still offered, one click away, for anyone who wants it.

**He asked for EMAIL codes first, and that is the one option that must never be built:**
Firebase supports only SMS and TOTP as second factors, so it would have to be hand-rolled — but
the decisive reason is that **mail to `@det.nsw.edu.au` and `@zoo.nsw.gov.au` is silently dropped
by their gateways**, confirmed on 2026-10-03 when a staff invite logged `emailed=true` and never
arrived. An email second factor would lock staff out of the portal with no error anywhere.
🚫 **Never put an authentication step on a mail path this project has already watched fail.**

**Implementation notes that cost time if rediscovered:**
- ⚠️⚠️ **`auth/invalid-app-credential` HAS TWO CAUSES AND BOTH BIT ON THE FIRST ATTEMPT.** The
  message sounds like a broken project and sends you into the console; it is not what it sounds
  like.
  1. **The phone provider was not enabled.** `signIn.phoneNumber` was `{}`. Enabling SMS as a
     second factor via `mfa.enabledProviders` is **not enough** — the phone sign-in provider has
     to be on as well, and it is in a different part of the config:
     `?updateMask=signIn.phoneNumber` with `{"signIn":{"phoneNumber":{"enabled":true}}}`.
  2. **A reCAPTCHA token is SINGLE USE.** Holding one `RecaptchaVerifier` in a ref and reusing it
     hands Firebase a spent token on the second attempt. 🚫 Never reuse a verifier — `clear()` the
     old widget and construct a fresh one for every send, on **both** screens.
- ⚠️⚠️ **A BARE "(error)" WITH NO CODE MEANS THE reCAPTCHA CONTAINER IS DIRTY.** `clear()`
  detaches the widget but **leaves its markup in the host element**, and constructing a second
  verifier on it throws a plain `Error` — "reCAPTCHA has already been rendered in this element" —
  with **no `.code`**. Every message in this flow was written as `err.code || 'error'`, so the
  only clue was the word "error". Empty the host (`host.innerHTML = ''`) before constructing, and
  🚫 **never format an auth error as `code || 'error'`** — fall through to `err.message`, or the
  person standing there has nothing to tell you.
- **App Check enforcement by service, checked 2026-10-03** (it is NOT the cause of phone failures,
  which was worth ruling out):
  `firebasestorage` ENFORCED · `firestore` ENFORCED · **`identitytoolkit` UNENFORCED**.
  Read it with:
  `curl -s -H "Authorization: Bearer $(gcloud auth print-access-token)" -H "x-goog-user-project: tarongatracka" https://firebaseappcheck.googleapis.com/v1/projects/tarongatracka/services`
  ⚠️ Enforcing App Check on `identitytoolkit` is a genuine hardening step still open — it would
  stop the sign-in API being hammered from outside the app. 🚫 Do not switch it on casually:
  **Wildly shares this project and this user pool**, and any client that does not send App Check
  tokens loses sign-in the moment it is enforced.
- 🔴 **SMS SECOND-FACTOR DOES NOT WORK YET, AND IT IS A CONSOLE-PROVISIONING PROBLEM, NOT CODE.**
  The console says `auth/invalid-app-credential`; the browser console says what is actually wrong:
  `Failed to initialize reCAPTCHA Enterprise config. Triggering the reCAPTCHA v2 verification.`
  then `mfaEnrollment:start` → **400**.

  **What that means:** Firebase Auth protects phone verification with reCAPTCHA. The project has
  `recaptchaConfig.recaptchaKeys` **empty**, so the SDK falls back to the legacy v2 flow, and the
  backend rejects that token too. Enabling the phone provider **through the admin API does not
  provision the reCAPTCHA key** — the Firebase console does that as a side effect, and nothing
  tells you it is missing.

  **What was tried and failed, so nobody repeats it:**
  - `recaptchaConfig.phoneEnforcementState: AUDIT` + `useSmsBotScore` + `useSmsTollFraudProtection`
    — accepted, but **no key is provisioned** by setting it.
  - Creating a reCAPTCHA Enterprise key by hand and attaching it:
    `type: "PHONE_PROVIDER"` → invalid enum; `type: "WEB"` → **`INVALID_SITE_KEY`**. Identity
    Platform only accepts a key its own provisioning created. The hand-made key was deleted again.
  - 🚫 **Do not attach the App Check key ("Tracka") to auth.** Different purpose and settings;
    breaking App Check would take down Firestore and Storage for every user.

  **The remaining path would be the Firebase console**, which must provision the key itself. Not
  pursued — see the removal note above.

  ⚠️ **Enrolment succeeded while sign-in did not**, which is the dangerous combination: a staff
  member can turn on a second factor and then be unable to get back in. 🚫 **Never ship a second
  factor without testing the SIGN-IN half on a real account first.**

  ⚠️ **TOTP needs none of this.** `generateSecret` takes a session and nothing else — no
  verifier, no reCAPTCHA, no console provisioning. It works today, and it now has a QR code to
  scan. **If SMS stalls again, the authenticator app is the working option, not the fallback.**

- ⚠️ **SMS is allow-listed to `AU` only** (`smsRegionConfig.allowlistOnly.allowedRegions: ["AU"]`).
  Enabling phone verification opens the door to **SMS pumping fraud** — an attacker triggers
  thousands of texts to premium numbers abroad and the project owner pays. 🚫 Do not widen this
  without a reason; every staff member is in Australia.
- ⚠️ Both screens need a host element for it (`#mfa-recaptcha`, `#login-recaptcha`). Invisible, so
  it only ever shows a challenge if the request looks automated.
- ⚠️ **Phone numbers are converted to E.164 for the user** (`0412…` → `+61412…`). Without it a
  staff member meets `auth/invalid-phone-number` with no idea why.
- ⚠️ **The sign-in challenge must branch on `hints[0].factorId`.** A phone factor needs the code
  SENT before the box is any use; a TOTP factor must not send anything. Assuming one shape breaks
  the other, and a text costs money so it is requested once, not per render.

✅ **BOTH FACTORS ARE ENABLED ON THE LIVE PROJECT (2026-10-03).** Verified:
`mfa: { state: ENABLED, enabledProviders: ["PHONE_SMS"], providerConfigs: [{ totpProviderConfig:
{ adjacentIntervals: 5 }, state: ENABLED }] }`.
⚠️ SMS and TOTP are configured in **two different fields** — `enabledProviders` for phone,
`providerConfigs` for TOTP. Setting one and expecting the other to appear is an easy half-hour.

⚠️⚠️ **DO NOT GO LOOKING FOR THIS IN THE FIREBASE CONSOLE. IT IS NOT THERE.** Authentication →
Sign-in method → Advanced offers **"SMS Multi-factor Authentication" ONLY**, and nothing on that
page mentions authenticator apps. TOTP exists on the same project but is reachable only through
the **Identity Platform admin API**. Cameron hit this and reasonably concluded SMS was the only
option.

Read the current state:
```bash
TOKEN=$(gcloud auth print-access-token)
curl -s -H "Authorization: Bearer $TOKEN" -H "x-goog-user-project: tarongatracka" \
  https://identitytoolkit.googleapis.com/admin/v2/projects/tarongatracka/config
```
Enable TOTP (this is the exact call that was run):
```bash
curl -s -X PATCH -H "Authorization: Bearer $TOKEN" -H "x-goog-user-project: tarongatracka" \
  -H "Content-Type: application/json" \
  "https://identitytoolkit.googleapis.com/admin/v2/projects/tarongatracka/config?updateMask=mfa" \
  -d '{"mfa":{"state":"ENABLED","providerConfigs":[{"state":"ENABLED","totpProviderConfig":{"adjacentIntervals":5}}]}}'
```
⚠️ **`x-goog-user-project` is required** or the call fails with a confusing `SERVICE_DISABLED` /
quota-project error that looks like the API is switched off. It is not; the header is missing.
⚠️ **`updateMask=mfa` is what keeps this safe** — without it the PATCH would replace the whole
auth config, including every sign-in provider.

**`state: ENABLED` only PERMITS enrolment. It does not force anyone to use it**, and no existing
sign-in changed. 🚫 Never set `MANDATORY` — teachers share this user pool, and it would lock out
every teacher account that has not enrolled.

**To undo:** the same PATCH with `{"mfa":{"state":"DISABLED"}}`.

⚠️⚠️ **RECOVERY, AND THIS MATTERS MOST FOR THE ROOT ADMIN.** There are **no backup codes**. A lost
authenticator cannot be fixed by the account holder, by another staff member, or through this app.

**It was needed for real on 2026-10-03** and the console is not the only way. As project owner:

```bash
TOKEN=$(gcloud auth print-access-token)
# find the uid and see what is enrolled
curl -s -X POST -H "Authorization: Bearer $TOKEN" -H "x-goog-user-project: tarongatracka" \
  -H "Content-Type: application/json" \
  https://identitytoolkit.googleapis.com/v1/projects/tarongatracka/accounts:lookup \
  -d '{"email":["someone@example.com"]}'
# clear every second factor on that account
curl -s -X POST -H "Authorization: Bearer $TOKEN" -H "x-goog-user-project: tarongatracka" \
  -H "Content-Type: application/json" \
  https://identitytoolkit.googleapis.com/v1/projects/tarongatracka/accounts:update \
  -d '{"localId":"<uid>","mfa":{"enrollments":[]}}'
```

The console equivalent is **Authentication → Users → the user → remove the second factor**.
⚠️ Either way it needs the **project owner** (`thebiologybloke@gmail.com`), which is the single
point of recovery for the root admin — there is nobody above them.

#### ⚠️ THE SETUP SCREEN NEEDS A QR CODE, AND SHIPPING WITHOUT ONE NEARLY COST THE FEATURE

The first version offered only a 32-character **setup key to copy by hand** — the reasoning being
that a QR needs a library and the `otpauth://` link covers phones. That reasoning ignored the
actual situation: the portal is open on a **laptop** and the authenticator is on a **phone**, so
the link is useless and the only path is retyping a long secret across devices. Cameron's response
was *"it's very confusing. I don't like it"* and a reasonable proposal to **switch to SMS instead**.

🚫 **Do not accept a weaker security control because the setup screen is unpleasant. Fix the
screen.** `qrcode` (1.5.x) is now a dependency, **dynamically imported** so the ~50KB encoder never
reaches a student's phone — same reasoning as model-viewer in ZooYard. The key is still there under
a "Can't scan it?" disclosure for anyone who needs it.

⚠️ **The QR is generated LOCALLY, in the browser.** 🚫 Never render an MFA secret through an
external QR service (api.qrserver.com, Google Charts and friends): that hands the second factor to
a third party and defeats the whole exercise. If the encoder ever fails to load, the panel falls
back to the manual key rather than showing a broken image.

**Why not SMS, when asked** — worth being able to answer this again: SIM-swap defeats it, it costs
per message forever, and it means holding a mobile number for every staff member, in a project
whose main privacy claim is that it stores almost nothing personal (students do not even give real
names). An authenticator app has none of those problems.

#### ⚠️ Privilege escalation via self-assigned staff role — FIXED 2026-10-03

`teachers/{email}.role` is what `isWildlyStaff()` reads to decide who is Taronga staff, and
**users write their own teacher document** (`allow write: if request.auth.token.email == email`).
Wildly's "About you" page offered **"Education Staff", "Curriculum Leader" and "School Leader" in
a self-select dropdown**, and saved it straight to that field.

So **any teacher who signed up could promote themselves to Taronga staff** and then `list` every
teacher's email, school and role; write `dashboardConfig`, `contentItems`, `professionalLearning`,
`tarongaTvVideos`, `upcomingEvents`; and **delete other teachers' accounts**.

The fix is in `firestore.rules`: a user may still write their own profile but may not *grant*
itself a staff role, and may not change one once set. Existing staff can set anyone's role.
⚠️ **Narrowing the dropdown is defence in depth, not the fix** — the rule is the control.

**Then the role check was removed entirely**, and replaced with a **root admin + a protected
collection**:

```
function isWildlyStaff() {
  return request.auth != null
    && (isRootAdmin() || exists(/databases/$(database)/documents/staffAdmins/$(request.auth.token.email)));
}
function isRootAdmin() {            // hard-coded, NOT removable through the app
  return request.auth != null && request.auth.token.email in ['thebiologybloke@gmail.com'];
}
```

**The difference that matters:** the old bug put staff status on `teachers/{email}.role` — a
field on a document **the subject could write**. `staffAdmins` can only be written by someone who
is *already* staff. The subject has no write access at all, so self-promotion is impossible by
construction.

⚠️ **The root admin cannot be removed through the app.** `manageStaffAdmins` refuses to delete it
and the UI shows no button. It is the guarantee that a mistake, or a compromised staff account
removing the others, can never lock Taronga out of its own project. Changing it means editing
`firestore.rules`, `functions/index.js` and `src/constants/tarongaStaff.js`, then deploying.

**Appointing a staff member** is now Control Room → Staff administrators → enter an email.
`manageStaffAdmins` creates the sign-in account if needed (with a long random password nobody
ever learns, so no weak interim credential sits on it), writes the `staffAdmins` doc, generates a
set-password link, and emails a branded invite via Resend.

**The invite email reuses the Friday mentor-report look** via `brandedEmailShell()` in
`functions/index.js`: deep green banner, white title, muted green subtitle, both product logos
right-aligned, and the "For the Wild" lockup in the footer banner. Rendered and eyeballed in a
browser before shipping.
⚠️ The techniques in there are not decoration — tables not flexbox (Outlook renders with Word),
inline styles (Gmail strips `<style>`), `bgcolor` attributes alongside `background-color` plus the
`color-scheme` meta so Outlook's dark mode does not invert the banners, and absolute image URLs
(a relative path is a broken image in every client).
⚠️ `buildMentorReportHtml` deliberately keeps its own copy of the shell. It is the one email
Cameron relies on weekly, and refactoring a working thing to remove duplication is not worth the
risk. **If the brand changes, change both.**
⚠️ **The link is always shown in the UI too, even on a successful send.** Mail to DoE and
zoo.nsw.gov.au addresses has been silently dropped by their gateways before, and an invite that
failed looks exactly like one that worked.

Verified live, unauthenticated: `list`, `invite`, and `remove` all 403; and a direct Firestore
write to `staffAdmins` is BLOCKED, as is listing it.

🚫 **`setTeacherRole` was built and then deleted the same day** (source removed, function deleted
from the project, endpoint now 404s). An always-on endpoint whose only job is handing out
privilege, gated by a shared secret, is the pattern being retired. **Do not reintroduce an
"appoint staff" endpoint or screen.**

⚠️ **`teachers/{email}.role` still exists as a profile field** and still drives some client-side
UI in Wildly. It now confers **no access whatsoever**. Never make it authoritative again. The
self-grant guard on it is kept as defence in depth.

#### Privacy — what is genuinely good, and worth defending
- **Students never enter real names**; they pick an animal alias. This is the single biggest
  protection in the system and it is deliberate. Do not let a future feature ask for real names.
- Evolve's Advice Wall stores cohort year only.
- Teacher enumeration was closed (2026-07-27) and still holds — `list` on `teachers` is denied.
- ⚠️ But **aliases do not survive video**. A clip of a child's face is identifiable regardless of
  what the document calls them, and class code → class doc → school name is public, so an alias is
  re-identifiable to anyone at that school.

### Test data sitting in Firebase (safe to delete)
- Class **`EVOLVE`** — students `Bilby`, `Quoll`, with webcam test clips under `evolve/EVOLVE/`.
- Class **`GAGA`** (`547DGJ`) — Cameron's own Evolve test class, stage 4.
- Class **`K8AH7Z`** ("ZYT") — ZooYard test class; several students hold keyboard-mash responses,
  which is why its writing scores read 1.0–1.5/5.
- `zz-*.mjs` in the repo root are untracked throwaway Firestore/Storage inspection scripts.
  They embed the public web API key, which is fine. Handy templates for reading live data.
  ⚠️ **They no longer work unauthenticated** — App Check is enforced on Firestore, so a plain Node
  script gets `permission-denied`. Use `gcloud storage` as the project owner
  (**thebiologybloke@gmail.com**) to inspect Storage instead; that is how the codec, token and
  frame checks of 2026-10-03 were done.
- ~~Two 1-byte probe files at `zoosnooz/_t/`.~~ **Deleted 2026-10-03.**

### Working practices that proved out
- **Build-check per change** (`npm run build`), and compare the lint count against
  `git stash` → lint → `git stash pop` rather than assuming a new error is yours — several files
  carry pre-existing lint errors.
- **Verify against live Firestore with a throwaway script** rather than trusting the UI, especially
  for anything write-shaped.
- **Never verify video in an automated browser session** — see Video & media pipeline §6.

---

## Tech Stack

| Layer | Choice |
|---|---|
| Framework | React 19 + Vite |
| State | React Context (no Redux/Zustand) |
| Backend | Firebase — Firestore, Auth (email + password), Storage, Functions v2 |
| Email | Resend API (via Cloud Functions) |
| 3D | `@google/model-viewer` — ZooYard only, dynamically imported. See the ZooYard reference. |
| Hosting | Firebase Hosting (`dist/` folder) |
| Runtime (Functions) | Node.js 22 |

No TypeScript. No router library — navigation is a custom `currentScreen` state string with Browser History API sync.

---

## Project Structure

```
taronga-tracka-vite/
├── src/
│   ├── firebase.js           # Firebase init — exports db, storage, auth, functions
│   ├── global.css            # Design tokens (CSS vars), LMS layout classes, animations
│   ├── App.jsx               # Root: AppProvider wrapping ScreenRouter
│   ├── context/
│   │   ├── AppContext.jsx    # All teacher/admin state + history routing
│   │   └── StudentContext.jsx
│   ├── constants/
│   │   ├── screens.js        # MODE_EXEMPT_SCREENS — the portals a mode must NOT swallow
│   │   ├── animals.js        # Animal aliases (⚠️ 15 of 30 contain a space)
│   │   └── tarongaStaff.js   # TARONGA_STAFF_EMAILS — UI only, never the gate
│   ├── modes/
│   │   └── wildest-dreams/   # Entire Wildest Dreams mode — see its Deep Reference
│   ├── screens/
│   │   ├── index.jsx         # Barrel export + screen router (switch on currentScreen)
│   │   ├── HomeScreen.jsx
│   │   ├── ZooSnoozScreen.jsx    # Entire ZooSnooz experience (~2500 lines)
│   │   ├── DocumentaryViewer.jsx # NFC souvenir card viewer
│   │   └── missions/             # Per-animal mission JSX files (daytime)
│   ├── components/
│   │   ├── DeviceBookingCalendar.jsx   # Shared calendar, mode='teacher'|'staff'
│   │   └── [other components...]
│   ├── data/
│   │   ├── zoosnoozAnimals.js    # All ZooSnooz animal configs (5 animals, stage-differentiated)
│   │   ├── animals.js            # Daytime animal configs
│   │   ├── animalsEnglish.js     # English subject animal configs
│   │   ├── animalsMaths.js       # Maths subject animal configs
│   │   ├── animalsPdhpe.js       # PDHPE subject animal configs
│   │   ├── tigerMCQ.js           # Tiger MCQ data
│   │   ├── subjectMeta.js        # SUBJ_META, STAGES, prePostDocId(), toCanvaEmbedUrl() — shared by admin Pre/Post tab + Resource Hub
│   │   └── nswPublicSchools.json # School name autocomplete list
│   └── utils/
│       ├── teacherInfoSheet.js         # EXHIBITS, SCORING, STAGE_EXPECTATIONS, NSW_OUTCOMES
│       ├── scoring.js                  # buildObservationScore + subject variants
│       ├── helpers.js                  # normaliseCode, safeStudentId, getMinWords, isLowQualityResponse
│       └── assessmentTaskNotification.js  # Generates unique printable AT Notification docs per task
├── functions/
│   ├── index.js              # Cloud Functions: sendMagicLink, onDeviceBookingCreated, sendMentorReport, buildZooSnoozFilm
│   └── film/                 # the server-side ZooSnooz film: cards.js, build.js, assets/ (fonts, photos, badges)
├── scripts/
│   ├── generate-wd-voice.sh  # rebuilds public/voice/*.m4a — lists every key and its line
│   └── generate-pptx.py      # Builds 32 downloadable PPTX lesson decks — legacy, not wired into the app anymore (see Pre/Post-Visit Lessons section)
├── public/                   # Static assets served as-is
│   ├── images/               # logo.png, taronga-zoo-white.png, animal photos, map, sound-*.mp3
│   ├── models/               # taronga-zoo.glb — the 3D zoo (6MB). See the ZooYard reference.
│   ├── draco/                # Self-hosted Draco decoder. Do not delete: model-viewer would
│   │                         # otherwise fetch it from a Google CDN, which schools block.
│   ├── voice/                # 22 Wildest Dreams recorded voice clips (see Audio & speech)
│   ├── zoosnooz-notification.html   # printable parent letter + opt-out slip
│   ├── evolve-notification.html     # ditto, for Evolve
│   ├── resources/pptx/       # 32 generated PPTX lesson decks (pre/post × subject × stage)
│   └── *.pdf                 # Venue safety, accessibility PDFs
├── firestore.rules
├── firebase.json             # Hosting, Functions, Firestore config
└── vite.config.js
```

---

## Navigation Architecture

There is **no React Router**. Navigation is a `currentScreen` string in `AppContext`.

- `setCurrentScreen('screenName')` navigates anywhere in the app.
- Browser History API is synced: each screen change calls `pushState` (or `replaceState` for transient screens).
- `DEEP_LINK_SCREENS` — screens that can be cold-loaded from a URL (e.g. `/teacherDashboard`).
- `TRANSIENT_SCREENS` — screens that auto-advance (`studentLoading`); use `replaceState` so back button skips them.
- Screen names map to URL paths via `screenToPath` / `pathToScreen` helpers in AppContext.
- All routes rewrite to `index.html` (Firebase Hosting SPA config).

**Screen name → component** mapping lives in `src/screens/index.jsx`.

### Staff portal tab structure (`AdminDashboardScreen.jsx`, restructured 2026-08-23)

| Tab | Contains |
|---|---|
| **Overview** | `OverviewTab` — all classes, filtered |
| **Analytics** | `AnalyticsTab` |
| **Programmes** | `🌙 ZooSnooz` · `✦ Evolve` · `🌳 ZooYard` |
| **Review** | `ReviewTab` — flagged observations, feedback |
| **Manage** | `Pre/Post Lessons` · `Challenges` · `Bookings` · `Users` |
| **🔒 Control Room** | `ControlRoomTab` — password-gated |

`✦ Evolve` nests one level further into `🎬 Films` / `🖨 Pledges`, the only place that nests
twice. If that ever feels buried, flatten it by promoting both to sit alongside ZooSnooz and
ZooYard.

It was **eleven** top-level tabs, scrolling sideways on a laptop, with configure-once screens at
the same level as daily ones. `ProgrammesTab` and `ManageTab` are **thin wrappers only** — they
hold a sub-tab value and render the existing components with the same props. No view's internals
changed, and the individual tab components are still the place to work.

**Left top-level on purpose:** Overview is the landing page; Analytics is a different job from
browsing classes; **Review is time-sensitive — burying flagged content is how it stops getting
checked**; Control Room is password-gated and dangerous, so being separate and slightly awkward is
a feature. Think hard before demoting any of those.

`SubTabs` is the shared segmented pill. It is deliberately **unlike** the underlined top-level bar
so the two levels never read as the same control. The Advice Wall belongs under `✦ Evolve` when
it is built, not as a new top-level tab.

---

## Design System

All tokens are CSS variables defined in `src/global.css`.

### Key colour variables
```css
--t-deep:        #0A2F1F   /* nav backgrounds */
--t-mid:         #1A5238   /* primary interactive */
--t-eucalyptus:  #2E7D55   /* lighter actions */
--t-foam:        #E8F2EC   /* hover states */
--t-stone:       #EDE9E2   /* borders */
--t-slate:       #6B6B62   /* meta text */
```

### Typography
- `font-family: var(--t-font)` — Inter (body)
- `font-family: 'Taronga Headline'` loaded from `/images/TarongaHeadline-Regular.ttf`
- Use the CSS class `taronga-title` for display headings in the Taronga brand font.

### LMS Layout Classes (for teacher portal screens)
Used on most teacher-facing pages to give a consistent LMS look:

| Class | Role |
|---|---|
| `lms-page` | Full-height flex container |
| `lms-topbar` | Fixed top bar with logo + brand |
| `lms-topbar-brand` | Inner flex row of topbar |
| `lms-two-col` | Sidebar + main two-column layout |
| `lms-sidebar` | Left nav column |
| `lms-main` | Scrollable main content area |
| `lms-main-inner` | Max-width wrapper inside main |
| `lms-nav` | Vertical nav list |
| `lms-nav-item` | Individual nav button |
| `lms-nav-active` | Active nav item state |
| `lms-nav-group-label` | Section label above nav groups |
| `lms-stat-card` | Metric card (used on dashboard) |

---

## Authentication Model

There are **three separate auth systems** — they do not share a Firebase Auth session.

| User type | Auth mechanism |
|---|---|
| **Teachers** | Firebase Auth — email + password (`TeacherLoginScreen.jsx`, client-side `signInWithEmailAndPassword`/`createUserWithEmailAndPassword`/`sendPasswordResetEmail`). Password-based on purpose — an earlier magic-link approach (`sendMagicLink` Cloud Function) was abandoned because NSW DoE email filtering breaks link-based sign-in; that function is still deployed but is dead code, not called from anywhere in `src/`. |
| **Students** | No auth — class code + chosen alias stored in `localStorage` |
| **Staff (Taronga admin)** | Code-based — access code checked against `adminAccess` Firestore collection; no Firebase Auth |

### Taronga Education ecosystem — shared login (live, deployed)
Tracka is the foundation of a wider "Taronga Education" ecosystem — one login (email + password, chosen over magic-link because NSW DoE email filtering breaks link-based sign-in) that grants access to Tracka, **Wildly by Taronga** (`/Users/cameronrodgers/wildly`, separate repo, separate GitHub Pages hosting at `wildlybytaronga.com.au`, has its own `CLAUDE.md` — read it before editing that repo), and future products. `TeacherLoginScreen.jsx` is branded accordingly (both product logos, "Multiple applications, one log-in") and every successful sign-in/registration merges `products: arrayUnion('tracka')` into the `teachers/{email}` doc — the collection is deliberately still called `teachers` (not `educators`), to avoid migrating live teacher data for a cosmetic rename.

**Current live state**: Wildly's `src/firebase.js` / `.firebaserc` point at this same `tarongatracka` Firebase project (no more `wildly-762f5`) — same Auth user pool, same Firestore. One email+password account works in both apps (though not true cross-domain SSO — each app still needs its own sign-in, just with the same credentials, since Tracka and Wildly live on different top-level domains). Wildly's identity model was reworked from `users/{uid}` to the shared `teachers/{email}`:
- `useSessionUser()` reads `teachers/{email}` instead of `users/{uid}`.
- Wildly's signup form was simplified to collect exactly what Tracka's does — email, password, confirm password, school — writing `email`/`schoolName`/`createdAt`/`products: arrayUnion('wildly')` to `teachers/{email}`. No name/country/role collection during signup.
- **No forced profile-completion gate.** Any authenticated user — whether their account originated on Tracka or Wildly — goes straight to Wildly's dashboard on login or session-restore. Wildly's `AboutYouPage` (optional name/country/role editor) still exists and is reachable via the profile pill in Wildly's header, but nothing routes there automatically anymore.
- `useUsers()` (Wildly's staff console user list) sorts client-side instead of via Firestore `orderBy("name")`, since Tracka-only teacher docs without a `name` field would otherwise be silently excluded from the query.
- No data migration was needed: Wildly's content collections (`contentItems`, `dashboardConfig`, etc.) all fall back to hardcoded JS defaults when Firestore is empty, and there were no real signed-up Wildly users at cutover.

**⚠️ Protections — read before touching anything ecosystem-related:**
1. **This repo's `firestore.rules` is the ONLY canonical rules file for the shared project.** Wildly's `firestore.rules`/`firebase.json` were deleted from its repo on purpose — it has no local rules file anymore. Deploying rules (`firebase deploy --only firestore:rules`) must only ever happen from *this* repo. If a `firestore.rules` file ever reappears in the Wildly repo, that's a sign someone tried to reintroduce standalone rules — delete it, don't deploy it.
2. **Never rename or remove the `teachers` collection**, or change what a document ID looks like there (must stay the lowercased email). Both apps' entire identity model depends on `teachers/{email}` being stable.
3. **Editing Wildly (content, UI, features) is completely safe and isolated** — Wildly's own collections (`contentItems`, `dashboardConfig`, `professionalLearning`, `tarongaTvVideos`, `upcomingEvents`, `liveSessions`, `liveResponses`) are separate from Tracka's and can't collide. ⚠️ `liveSessions` and `liveResponses` are a **retired** feature: both empty, nothing writes them, and both locked to staff on 2026-10-18 after being found wide open. If live sessions are ever revived, scope sessions to the owning teacher (`createdBy == auth email`) and validate response writes — do not reinstate `create, update: if true`. The only shared surface is the `teachers/{email}` doc itself and the rules file describing who can touch what.
4. **Ordinary git pushes to Wildly's repo auto-deploy to production** (`wildlybytaronga.com.au`) via its own GitHub Actions workflow — there's no separate "deploy" step to pause on there, unlike Tracka's manual `firebase deploy`. Treat a Wildly push as a live release.
5. If Wildly's identity/auth code is ever changed again, re-verify against this repo's `firestore.rules` `isWildlyStaff()` function and the `teachers/{email}` shape described above — don't let the two repos' assumptions about the shared doc drift apart.

### Firestore rules gotcha

⚠️ **This note used to say "security comes from the access code being secret". That access code
was deleted on 2026-10-03.** Do not reason from the old version of this paragraph.

Roughly 29 `if true` rules remain, and most of them are deliberate. The reason is that **students
have no Firebase Auth identity at all** — they join with a class code and an alias — so every path
a student touches (`classes` read, `students` create, `schools` write, the `*_docs` collections,
`studentFeedback`, `citizenScienceSubmissions`) cannot be gated on `request.auth`. Restricting
them would mean routing every student write through a Cloud Function.

**What actually protects those paths is App Check**: an unauthenticated REST call carries no App
Check token and is rejected before the rules are even evaluated. That is why the 2026-10-04 sweep
got `permission-denied` on seven collections whose rules read `if true`. Each open rule has a
comment above it in `firestore.rules` saying why it is open and what the worst case is — read the
comment before changing the rule.

⚠️ **"The staff portal needs it open" is no longer a valid reason.** The staff portal uses **Sign
in with Google** now, not a shared code, so staff-only paths can and should use `isWildlyStaff()`.
On 2026-10-18 `liveSessions` and `liveResponses` were still carrying the old permissive rules from
a retired Wildly feature — `liveResponses` allowed `create, update: if true`, so anyone could
overwrite a student response, and any signed-in teacher could delete any school's session. Both
are staff-only now. **If a rule is open, it must be open because a student with no auth needs it,
not because nobody has looked at it since.**

---

## Firestore Collections

| Collection | Purpose |
|---|---|
| `schools/{schoolId}` | School leaderboard points |
| `classes/{classCode}` | Class documents; subcollection `students/{studentId}` |
| `teachers/{email}` | Teacher profiles; subcollection `classes/{classCode}` |
| `accessCodes/{codeId}` | Daily teacher invite codes |
| `adminAccess/{docId}` | Staff portal access code verification |
| `settings/{settingId}` | App-wide toggles (GPS, etc.) |
| `studentFeedback/{docId}` | Student feedback submissions |
| `teacherFeedback/{docId}` | Teacher feedback |
| `challengeSubmissions/{submissionId}` | Class challenge photo + text submissions |
| `zoosnooz_docs/{docId}` | ZooSnooz portal/NFC summary records — doc ID: `{classCode}_{studentId}` |
| `wildestDreams_docs/{docId}` | Wildest Dreams keepsake records (film + souvenir token) — doc ID: `{classCode}_{studentId}` |
| `deviceBookings/{bookingId}` | Tracka device booking calendar entries |
| `resources/{docId}` | (Reserved for future resource library) |
| `prePostLinks/{subject}_{stage}_{timing}` | Admin-managed Canva pre/post-visit lesson links — see Pre/Post-Visit Lessons section |
| `citizenScienceSubmissions/{submissionId}` | ZooYard citizen science photo submissions, **one per habitat** — see ZooYard Deep Reference |
| `habitatObservations/{observationId}` | ZooYard field-study readings, **de-identified**, for cross-school aggregation — see ZooYard Deep Reference |
| `evolve_docs/{docId}` | Evolve keepsake records (film + souvenir token) — doc ID `{classCode}_{studentId}` |
| `evolveAdvice/{docId}` | Advice Wall submissions — data only, written by `EvolveScreen.jsx`, **no UI reads it yet** |
| `staffAdmins/{email}` | Staff admin roster. ⚠️ Only existing staff can write it — see `constants/tarongaStaff.js` |

### ⚠️ Collections this app does NOT own (audited live, 2026-12-19)

The project has **23** top-level collections; the table above covers Tracka's. The rest are not
orphans and 🚫 **must not be "cleaned up" from this repo:**

| Collection | Owner |
|---|---|
| `animals`, `contentItems`, `contentStats`, `dashboardConfig`, `resources` | **Wildly by Taronga** (`~/wildly`) — shares this Firebase project. See the Taronga Education ecosystem section. |
| `publicUsers` (56 docs), `publicSessions` (73 docs) | **Nothing in any current repo reads or writes these.** Almost certainly the pre-Vite vanilla app. ⚠️ Leave them: they are the only record of that era's users. |
| `adminAuthAttempts/{ip}` | Admin sign-in rate limiter. ⚠️ `allow read, write: if false` — **the client cannot touch it and no current code writes it.** One doc survives, from 2026-10-03. |

⚠️ **`deviceBookings`, `prePostLinks` and `habitatObservations` did not appear in the live listing
on 2026-12-19**, which means they are simply **empty** — `listCollectionIds` only returns
collections that hold documents. They are not missing; nothing has been written to them.

🚫 **Never assume a collection here belongs to Tracka because it is in this project.** Two apps
share it, plus one dead one.

### ZooSnooz student data location
ZooSnooz per-animal data lives on the **student document** at `classes/{classCode}/students/{studentId}` under the `zoosnooz` field:
```js
zoosnooz: {
  tiger: { completed: true, videoURL: '...', videoCompleted: true, observation: '...', observationScore: {...}, quizResults: [...], points: 87, videoTitle: '...' },
  lion: { ... },
  // etc.
}
```
A summary is also written to `zoosnooz_docs/{classCode}_{studentId}` for the NFC souvenir/portal display.

---

## Cloud Functions (`functions/index.js`)

| Function | Trigger | What it does |
|---|---|---|
| `onDeviceBookingCreated` | Firestore `onDocumentCreated` on `deviceBookings/{id}` | Emails `ctr2560@gmail.com` with booking details |
| `sendMentorReport` | HTTPS (public, token-gated via `MENTOR_REPORT_TOKEN` env var) | Sends the weekly mentor report email to `ctr2560@gmail.com` — see Weekly Mentor Report Automation section |
| `buildZooSnoozFilm` | HTTPS, teacher or staff ID token, 2GiB / 540s | Assembles a student's documentary from the clips in Storage with `@napi-rs/canvas` + ffmpeg, uploads it as **MP4**, repoints both records. Code in `functions/film/`. See the top section before changing the cards |
| `getMp4` | HTTPS, **staff ID token only**, 2GiB / 540s | Transcodes any student recording to H.264/AAC MP4 and returns a signed URL. Caches under a separate `mp4/` prefix and never touches the original. 🚫 No teacher branch, deliberately — see below |
| `getMediaUrl` | HTTPS; souvenir token, student uid, teacher (scoped to own class) or staff | Mints a **v4 signed URL valid 60 minutes** from a stored URL *or* a bare storage path. ⚠️ The most security-sensitive function here — read the signed-URL section before touching it, including why an *unclaimed* record must NOT be allowed to mint |
| `manageStaffAdmins` | HTTPS, staff ID token | Add/remove entries in `staffAdmins`. ⚠️ Only existing staff can write it — this is what stopped the self-assigned-staff-role escalation |
| `getAdminTeacherRoster` | HTTPS, staff ID token | Teacher roster for the staff portal |
| `generateStaffPasswordReset` | HTTPS, staff ID token | Generates a reset link for a staff account, for an administrator to pass on by hand. ⚠️ Deliberately not auto-sent — see the note above it in the source |
| `revokeDownloadTokens` | HTTPS, staff ID token | One-shot: strips `firebaseStorageDownloadTokens` from existing objects, killing permanent public links. ✅ Already run 2026-10-03 |
| `cleanupRawClips` | HTTPS, staff ID token | Retention deleter for raw clips. ⚠️ Read the four safety rules before touching it — it runs against real student media |
| `adminWipeAllData` | HTTPS, staff ID token | ⚠️⚠️ **Deletes EVERY CLASS AND EVERY STUDENT in the project, for every school.** Authenticates *before* validating the body, and supports `dryRun`. 🚫 The button must never be labelled milder than that |

⚠️ **11 functions deployed, 11 in source, verified 2026-12-19.** 🚫 Do not add one here without
deploying it, or deploy one without adding it — the mismatch is how `adminWipeAllData` came to be
live with no source in the repo. The check:
```bash
gcloud functions list --project tarongatracka --format='value(name)' | sort
grep -oE '^exports\.[a-zA-Z0-9_]+' functions/index.js | sed 's/exports\.//' | sort
```

~~**Note:** `sendMagicLink` is still deployed but is dead code.~~ ✅ **It was DELETED on
2026-10-03** during the security review and is not deployed — confirmed against the live function
list on 2026-12-19. `functions/index.js:49` carries the note saying why not to re-add it.

Deploy: `firebase deploy --only functions`

Resend API key stored in Firebase Functions config/environment.

### ⚠️ `getMp4` — the staff MP4 download (2026-11-22)

A phone records **WebM**, and a WebM opens in neither QuickTime, Safari, PowerPoint, iMovie nor
Premiere. Every clip from the 17 November trial was converted by hand before anyone could watch
one. The staff ZooSnooz and Evolve tabs now carry a **⬇ MP4** button on every video — the film
and each individual clip — which transcodes server-side and saves the result.

🚫 **STAFF ONLY, AND WITH NO TEACHER BRANCH ON PURPOSE** (Cameron's call). Every other media
endpoint scopes a teacher to their own class; this one refuses them outright, because a
transcode is minutes of CPU per call and an open door to the project's budget. If teachers ever
need it, give them their own class-scoped branch rather than loosening this one.

⚠️ **The original is never touched.** Output goes to a separate `mp4/<original path>.mp4`
prefix, so `cleanupRawClips` (which only scans the student folders) cannot see the cache, and a
stale cache is one prefix to delete. A second request for the same file is served from the cache
unless the source has been re-filmed since, which invalidates it by timestamp.

⚠️ `scale=trunc(iw/2)*2:trunc(ih/2)*2` is **load-bearing, not cosmetic** — H.264 cannot encode an
odd dimension and a phone crop produces them, so without it ffmpeg fails on exactly the files
this exists to rescue. `+faststart` is what makes it open instantly rather than after a scan.

✅ Verified before shipping: the endpoint returns **403 unauthenticated, 403 with a junk token**
and 405 on GET; and the exact arg list, run against the exact `ffmpeg-static` binary on a
**VP9/Opus WebM at 721x1281**, produced H.264 `yuv420p` 720x1280 + AAC with the `moov` atom ahead
of `mdat`. ⚠️ **The live conversion path has not been run by a signed-in staff member** — a
Firebase ID token cannot be minted from a script, so the first real click is the first real test.

⚠️ **A STUDENT's film is still built client-side; a TEACHER's is not** (changed 2026-11-17). The
student's stitcher captures a canvas in real time on the phone — which is why a screen that dims
mid-stitch produces a film of title cards — while `buildZooSnoozFilm` composes the same film with
ffmpeg and cannot fail that way. 🚫 Do not "unify" them by moving the teacher's build into the
browser; that is the direction that reintroduces the bug.

---

## Video & media pipeline — READ THIS BEFORE TOUCHING ANY FILMING CODE

Two modes record video and stitch it into a film: **ZooSnooz** (inline in `ZooSnoozScreen.jsx`)
and **Evolve** (`src/utils/evolveFilm.js`). Evolve's is a **deliberate copy**, not a shared
abstraction, so changing Evolve can never regress live ZooSnooz. **They do not inherit from each
other — a fix in one needs applying to the other by hand.**

Every rule below was learned by shipping something broken. None of it is stylistic.

### 0y. ⚠️⚠️⚠️ THE iOS LABEL TRAP WAS NEVER ACTUALLY FIXED (found and fixed 2026-11-07)

✅ **Verified working by Cameron on Chrome for iOS.** This is the second of the two faults that
made ZooSnooz unusable on a phone; rule 0z below is the first.

**The symptom that identifies it, and it is the only one that does:** the film comes out as cards
with no footage **AND the teacher cannot play the individual clips either**. That second half is
everything. A stitcher fault cannot stop a clip playing in the staff portal, so the moment both
are true the problem is the RECORDING and nothing in the stitcher will fix it.

**What was still there**, in BOTH ZooSnooz recorders, despite this document carrying a rule
against it since 2026-10-03:

```js
const actual   = chunks[0]?.type || mr.mimeType || mimeType;
const blobType = actual || 'video/webm';        // 🚫 a guessed default
const fileExt  = isMP4 ? 'mp4' : 'webm';
```

On iOS `MediaRecorder.isTypeSupported` returns false for **every** candidate, so `mimeType` is
empty — and `chunks[0].type` and `mr.mimeType` can be empty too. All three empty falls through to
**webm**, while MediaRecorder given no mimeType records **MP4**. mp4 bytes stored and served as
`video/webm` upload fine, download fine, fetch 200, and no browser will decode them.

⚠️ **The October fix was recorded as "fixed in all six places" and it was not.** Deriving from
`chunks[0]?.type` is correct *as far as it goes*, and the `|| 'video/webm'` on the end quietly
undid it in exactly the case that matters. 🚫 Do not trust "fixed everywhere" on this fault —
grep for `|| 'video/webm'` and for any default beside a label.

**The fix: ask the bytes.** `utils/containerSniff.js` reads the first 12 bytes —
`1A 45 DF A3` is WebM/Matroska, `ftyp` at offset 4 is MP4 — then falls back to the recorder's own
claim, and only then to a default, which now warns. Both `mr.onstop` handlers are `async` for the
12-byte read; nothing awaits them.

🚫 **Never label a recording from a default, and never from a capability probe.**
`isTypeSupported` answers "what could this browser record?" — the right question when building a
MediaRecorder, the wrong one when holding a finished blob.

🔴 **STILL CARRYING THIS FAULT: `utils/evolveFilm.js` and `modes/wildest-dreams/film.js`.** Evolve
films on student phones at a twilight excursion.

⚠️ **Clips already recorded on a phone stay broken.** The bytes are fine and only the stored
`contentType` is wrong, so they remain unplayable until it is corrected in Storage. The fix
applies to new recordings only — re-film rather than retrying an old clip.

---

### 0x. ⚠️⚠️⚠️ A REFUSED `play()` KILLED THE CHAPTER, AND LOW POWER MODE REFUSES IT (2026-11-12)

**Found on a real iPhone, by the counters added the same day.** The film came out as cards and
the screen reported:

```
kangaroo: the clip played but no picture was captured — the draw loop never ran
[drawCalls=0 pausedSkips=0 endedEarly=false paused=true ended=false
 readyState=4 size=720x1280 t=0.00 hiddenPauses=0]
```

Read it: `readyState=4` and `size=720x1280` mean the clip **loaded perfectly and had a picture
track**. `paused=true` with `t=0.00` means it never played a single millisecond. `drawCalls=0`
means the draw loop never ran once. `hiddenPauses=0` rules out a screen lock.

**The cause, and it is a design flaw rather than a typo.** The guard re-arm, `startAudio()`,
`tick()` and the **self-heal watchdog** all lived inside `videoEl.play().then(...)`, with
`.catch(finish)` on the end. So when `play()` was refused, the draw loop never started and
**the one mechanism built to retry a refused `play()` was never created**. It could only exist
once `play()` had already succeeded. A single refusal ended the chapter for good.

🚫 **NOTHING IN THE PER-CLIP SETUP MAY WAIT ON `play()` RESOLVING.** On iOS that promise can
reject *and* can simply never settle. Ask it to play, record the answer, and start the loop
regardless — a paused video contributes no frames, which `drawFrame` already handles, and the
watchdog keeps asking.

⚠️⚠️ **THE TRIGGER IS ALMOST CERTAINLY LOW POWER MODE, AND IT IS NOT AN EDGE CASE.** iOS blocks
video autoplay while Low Power Mode is on. **Evolve is a TWILIGHT excursion**, so a phone at the
end of a school day is exactly a phone on low battery: the student most likely to hit this is the
typical student. There is **no web API that reports Low Power Mode**, so the refusal itself is the
only signal available — which is why the message names it outright and tells the student which
switch to flick. 🚫 Do not soften that to "something went wrong".

✅ Fixed in **both** `utils/evolveFilm.js` and `modes/wildest-dreams/film.js`. ⚠️ Wildest Dreams
was worse: its watchdog had no `play()` retry at all, so a refusal was final with no recovery
path whatsoever.

⚠️ **`startAudio()` had to become idempotent** — the watchdog now retries `play()`, and every
success would otherwise start another overlapping copy of that clip's audio.

**Verified in the Node harness** with a stubbed `play()`: always-refused gives `played 0`,
`playAttempts=13` (it retried instead of dying) and the Low Power Mode message; refused-twice-
then-allowed recovers to **`played 2 of 2`**, which before the fix was permanently 0.

⚠️⚠️ **A HARNESS LESSON, because it made an earlier run look better than it was.** The harness
had no `requestAnimationFrame` stub. While `tick()` was called inside the promise chain, that
`ReferenceError` was swallowed as an unhandled rejection, so the draw loop **died after one
frame** and the run still reported success — `drawImage calls: 2` for two clips, which is one
each, and should have been read as a failure. With the loop moved out of the promise the same
error surfaced immediately. 🚫 Do not read a passing harness run without checking the counts are
the right ORDER OF MAGNITUDE; with the stub in place it is ~354.

---

#### ✅ EVOLVE PRODUCES A FILM AGAIN (2026-11-12) — AND iOS IS STILL NOT EVIDENCED

Verified against the bucket, not by eye: `evolve/9YZ71K/Wallaby/` holds five clips plus an
**8.5MB `film.webm` of 866 frames** (~29s), with `sessionCompleted: true` and a keepsake doc
carrying a souvenir token. 866 is the number that matters — the standing test is that **under
~400 frames for a five-chapter film means the clips did not contribute**, so this film really
contains footage rather than cards.

⚠️ **It is the first Evolve film since 2026-10-04**, and the first ever on the stitcher rewritten
on 11-03. Everything between those dates failed.

⚠️⚠️ **BUT THAT RUN WAS NOT AN iPHONE, SO THE LOW POWER MODE FIX IS STILL UNPROVEN ON iOS.**
The clips and the film are **VP9/Opus**, which WebKit cannot encode, so a Chromium browser made
them. **There is still not a single `.mp4` anywhere in the bucket**, which remains the only proof
that iOS has ever completed a recording here. 🚫 Do not record Evolve as "fixed on iPhone" —
what is fixed is a refused `play()` no longer killing the chapter, and the iPhone that produced
the diagnostic has not been run again since.

**The check, whenever this comes up again:** `gcloud storage ls -r "gs://tarongatracka.firebasestorage.app/**.mp4"`.
An `.mp4` appearing is the first evidence WebKit ever recorded anything in this project.

---

### 0z. ⚠️⚠️⚠️ THE `<video>` YOU DRAW FROM MUST BE IN THE DOCUMENT (2026-11-03)

The single most expensive bug this pipeline has produced. Two days.

```js
const videoEl = document.createElement('video');   // 🚫 and never appended
```

Safari decodes a detached video anyway. **WKWebView does not** — no drawable surface, so playback
reports perfectly healthy and `drawImage` receives nothing. **Chrome on iOS is WKWebView**, so the
film came out as cards with every clip reaching `started` and drawing zero frames.

**The rule:** append it, laid out and painted. 🚫 `display:none`, `visibility:hidden` and zero
width/height each stop the decode on iOS exactly as dead as being detached.

```js
videoEl.setAttribute('playsinline', '');
videoEl.setAttribute('webkit-playsinline', '');
videoEl.style.cssText = 'position:fixed;left:0;bottom:0;width:2px;height:2px;'
                      + 'opacity:0.01;pointer-events:none;z-index:-1;';
document.body.appendChild(videoEl);     // and .remove() it when the clip is done
```

⚠️ **`evolveFilm.js` and `modes/wildest-dreams/film.js` still do it the broken way.**

⚠️ **How to tell this fault from the others:** every clip reaches `started` and draws **0** frames,
all of them identically, with no screen lock involved and the clips playing fine on the preview
card. If one clip fails and others do not, it is not this.

🚫 **And the method lesson, which is worth more than the fix.** The failure began in the same
commit as an unrelated visual change, so a one-commit regression window pointed straight at it and
four fixes were built against that theory. **A regression window is not a cause.** Ask what else
changed — above all, **which browser**. One line would have replaced two days.

---

### 0aa. ⚠️⚠️ THE CARDS-ONLY FILM, AND THE FOURTH SILENT FAILURE (2026-10-03)

**Symptom:** the film builds, plays, and contains the title card and every chapter card — and
**none of the footage and none of the audio**. Reported on both an iPhone and a laptop.

**Measured, so this is not a guess.** The stored film (`evolve/547DGJ/Little Penguin/film.webm`,
2.4MB) holds **321 video frames ≈ 10 seconds** at 30fps. Five chapters of real footage would be
45s+. So the clips were not *played badly* — they were **skipped entirely**. The source clips are
fine: `kangaroo.webm` is genuine VP9/opus (magic `1a45dfa3`), 1920x1080, 144 frames, with audio.
The stored download URL returns **200** with `access-control-allow-origin` for the live domain,
and a CORS preflight on **both** `firebasestorage.googleapis.com` and `storage.googleapis.com`
(the signed-URL host) passes. **So it is not the iOS label trap, not CORS, and not a dead token.**

**Why neither of us could see the cause — and this is the real lesson.** Two failure paths were
swallowed, and they mask each other:

1. `videoEl.onerror = finish;` — a clip that cannot load went **straight to finish() with no
   record of it**. Worse, `started` stays false, so the low-fps warning (the one diagnostic this
   pipeline had) was skipped by its own `if (started && …)` guard.
2. The `decodeAudioData` catch was **empty** — `/* clip keeps its vision, loses its sound */`.

The picture and the sound fail for the **same** reasons (a 403, an expired signed URL, a CORS
miss, a container the browser will not decode), so one cause tripped both, and both were silent.
A whole film of cards, a clean console, and nothing to investigate.

⚠️ **And the screen called it a success.** The film rendered, so the student saw a finished film
and no warning. That is how this reached "I don't know why that is".

✅ **RESOLVED ON LAPTOP 2026-10-03** — Cameron: *"the laptop stitched film worked well"*, with a
**completely clean console** (no `[evolveFilm]` line at all, so no chapter failed to load).

⚠️ **WHICH CHANGE FIXED IT IS NOT KNOWN, and that is worth being honest about** rather than
claiming the instrumentation did it — instrumentation cannot fix anything. Several things moved
between the failing run and the working one, any of which could have been the cause:
- the `ensureStudentAuth` race (so the student's own writes, including `clipURL`, were being
  **denied** during the failing run — a chapter with no stored `clipURL` cannot contribute footage
  on a resume, and this is the leading candidate)
- the signed-URL minting on the resume path
- the Evolve film-upload label fix

🚫 **Do not record this as "the cards-only bug is fixed".** One successful run on one machine is
evidence it works, not evidence the cause is understood. If it recurs, the console now names the
chapter and the error code, which is what was missing the first time.

**✅ Verified by measurement, not by eye.** Two films made after the fixes:
`Orangutan/film.webm` **1112 frames** and `Wedge-tailed Eagle/film.webm` **1111 frames** (~37s at
30fps), against the broken one's **321 frames** (~10s, cards only).

⚠️ **FRAME COUNT IS THE RELIABLE TEST FOR THIS BUG, and it costs one command.** A cards-only film
still plays, still has audio cards, and still looks finished:
`ffprobe -v error -count_frames -select_streams v:0 -show_entries stream=nb_read_frames -of csv=p=0 film.webm`
Under ~400 frames for a five-chapter film means the clips did not contribute. Do not judge this by
watching the first few seconds — the title card is the part that always works.

#### ⚠️ iOS CAPTURE: WORKS IN THE FIELD, AND THE STORED CODECS DO NOT MATCH THE THEORY

Cameron ran a dedicated iPhone test (Evolve, class `547DGJ`, alias **Orangutan**, 2026-10-03
~21:39–21:43 UTC) and reported the whole flow working: record, upload, stitch, play.

**What the stored files actually say.** All five clips and the film are **WebM, VP9 video, Opus
audio** (`magic 1a45dfa3`), four clips at 1920x1080 landscape, one at 1080x1920 portrait, the film
720x1280. There is **no `.mp4` anywhere in the bucket** in any mode.

**✅ EXPLAINED: it was CHROME on the iPhone, and Chrome on iOS is no longer WebKit.**

🚫 **The old rule "on iPhone, Safari and Chrome are the same engine, so trying both is ONE data
point" is WRONG and must not be used as evidence again.** It was true for years and is not now:
Chrome on Cameron's iPhone produced **VP9/Opus WebM**, which is a Chromium output. WebKit does not
encode VP9. So the two browsers on iOS can and do behave differently, and "it fails in both"
is genuine corroboration rather than a single observation.

⚠️⚠️ **THEREFORE SAFARI ON iOS IS STILL UNVERIFIED, and it is the one that matters most** — it is
the default browser on every iPhone, so it is what a class will use. Cameron's report was *"it
wasn't working yesterday"* in **both**, and today's successful test was **Chrome only**. A WebKit
run would record H.264/AAC in MP4, which is a code path no stored file has ever exercised.
**Treat iOS Safari capture as untested.** The tell is the stored file: an `.mp4` in the bucket is
the first proof WebKit has ever completed a recording.

#### ⚠️⚠️ THREE "iOS" RUNS, ONE SIGNATURE — iOS CAPTURE IS STILL NOT EVIDENCED (2026-10-03)

Cameron reported, in order: Chrome on iPhone works (alias **Orangutan**, 21:39 UTC), then Safari
on iPhone works (alias **Red Panda**, 21:51 UTC). Both films are genuinely good — **1096 and 1112
frames** (~36s), real footage, verified by frame count.

**But all three runs carry the identical signature:**

| Run | Reported device | Codecs | Resolution |
|---|---|---|---|
| laptop | laptop Chrome | VP9 / Opus WebM | 1920x1080 landscape |
| Orangutan | Chrome on iPhone | VP9 / Opus WebM | 1920x1080 landscape |
| Red Panda | **Safari** on iPhone | VP9 / Opus WebM | 1920x1080 landscape |

**WebKit cannot encode VP9**, so the Safari run cannot have been recorded by iOS Safari, and
**there is still no `.mp4` anywhere in the bucket** after three "iPhone" tests.

⚠️ **The signature that fits all three is a desktop webcam in a Chromium browser** — which is also
what Chrome DevTools device emulation ("iPhone" responsive mode) produces. That is a very easy
thing to believe is a phone test, and it exercises none of the code paths that actually differ on
a phone: WebKit's MediaRecorder, MP4 output, iOS memory limits during a ~45s stitch, and the
screen locking mid-capture.

🚫 **DO NOT mark iOS capture verified.** Nothing in the bucket has ever come from WebKit.

**The check that needs no tooling and settles it in five seconds:** open the clip in the staff
portal and look at its shape. **A phone held upright films PORTRAIT.** Four of five clips in every
run are **landscape 1920x1080**, which is a laptop webcam that cannot honour the portrait `ideal`
constraint. If a student's clip is landscape, it was not filmed on an upright phone.

**How to settle it with tooling, next time iOS is touched:** the stored file is the evidence. Film one
chapter, then check the newest object's codec:
`ffprobe -v error -show_entries stream=codec_name,width,height -of csv=p=0 <file>`
H.264/AAC means iOS captured it. VP9/Opus means a Chromium browser did, whatever device was in
your hand.

🚫 **Do not "fix" the label-derivation code on the strength of this.** Deriving the extension and
content type from `chunks[0].type` is correct regardless of which browser is recording — it is
right precisely because it makes no assumption about what the device produces. That is the whole
point of it.

**What changed:**
- Every swallowed per-clip failure appends to an `issues` array and logs with `videoEl.error`'s
  code/message and the URL's **host** (which is what distinguishes a signed URL from a permanent
  one at a glance).
- `buildEvolveFilm` now returns **`played`** — how many chapters actually contributed picture —
  alongside `total` and `issues`. 🚫 **A blob is not success.** `played === 0` is a cards-only
  film and the caller must treat it as a failure; `played < total` means chapters are missing.
- The film screen says so, above the film that did render.

🚫 **Do not add an empty catch anywhere in this file.** Four silent failures are now on record in
this one pipeline (audio-no-picture, canvas tainting, CORS-mistaken-for-a-stitcher-bug, and this).
Every one cost hours, and every one was a swallowed error in code that was *trying* to be
forgiving. Be forgiving AND loud.

✅ **ZooSnooz's inline stitcher got the same treatment 2026-10-03.** It carried both empty catches
and the same `videoEl.onerror = finish`. It now records `issues`, counts `played`, logs
`[zoosnooz] …` with the error code and the URL host, and the preview screen shows the reason above
a documentary that rendered without footage.

✅ **ZooSnooz's crop was fixed on 2026-10-29** — capture constraints and `drawFrame` together,
as required. ⚠️ Its viewfinder deliberately differs in SHAPE from the film since 2026-11-01
(`ZZ_CAPTURE_ASPECT`); that is a decision, not the old bug returning. Fixing it means the same two changes made to Evolve (drop
the shape constraint at capture, contain-with-black in `drawFrame`) and it has not been done
because ZooSnooz is live and was not what was asked for. 🚫 Do not half-do it: changing the
capture without changing the crop makes the framing worse, not better.

### 0ab. ⚠️ NO iPHONE HAS EVER PRODUCED AN EVOLVE CLIP — measured 2026-10-03

Cameron reported the iPhone stitcher failing in **both Safari and Chrome**, while being able to
play the individual clips in the staff portal. Checked against the live bucket:

- **All 119 Evolve clips are VP9 video / Opus audio in WebM.** iOS Safari's MediaRecorder cannot
  produce either codec — it records **H.264/AAC in MP4**.
- **There is not a single `.mp4` in the bucket**, in `evolve/`, `zoosnooz/` or `wildestDreams/`.
  So the iOS label trap left no mislabelled file behind either.

⚠️ **Therefore the clips visible in the portal were filmed on a laptop, not the iPhone**, and no
iPhone recording has ever reached Storage. The iPhone fault is upstream of the stitcher, or the
iPhone run never got past recording. 🚫 Do not debug the iPhone stitcher against clips that a
laptop produced — the whole premise was wrong, and checking the codecs is what showed it.

**Useful identification trick:** the stored codec names tell you the device. VP9/Opus means
Chromium (desktop or Android). H.264/AAC in MP4 means Safari or iOS. Resolution helps too —
1920x1080 landscape is a laptop webcam ignoring the portrait `ideal` constraint.

### 0ac. ⚠️⚠️ A STITCH THAT THROWS USED TO SPIN FOREVER (fixed 2026-10-03)

`cvs.captureStream(30)` was called **bare, outside every `try`**, and the caller in
`EvolveScreen.jsx` had **no `try/catch`** around `buildEvolveFilm`. So anything thrown became an
unhandled rejection, `setFilmPhase('preview')` never ran, and the student was left on the building
screen with the dial spinning **indefinitely, with no message**. That is indistinguishable from a
slow stitch, which is exactly how it was reported: *"the stitcher for some reason in iPhone both
Safari and Chrome didn't work."*

Now: `MediaRecorder` and `captureStream` are **feature-checked up front** with a plain message
naming the laptop as the way through, the `captureStream` call is wrapped, and the caller catches
anything thrown and turns it into `{error}`.

⚠️ **Do NOT assume Safari and Chrome on iOS are the same engine.** That was true historically and
was used as a reasoning step here; it is wrong as of 2026 — Chrome on iOS recorded VP9/Opus WebM,
which WebKit cannot encode. See the iOS capture section above.

🚫 **Never leave the building screen reachable with no exit.** Any new failure must land on a
screen that says something.

### 0a. ⚠️ A RESUME THAT FAILS MUST SAY SO (2026-10-03)

Evolve raced its resume read against an **8 second** timeout and, on failure, logged to the
console and showed the student an **empty map**. A tester with two completed chapters — clips,
writing, `completed: true`, all present in Firestore — reloaded and saw nothing. The obvious
conclusion is "my work is gone", and the next thing a student does is film it all again.

**Cause:** App Check enforcement adds a mandatory reCAPTCHA round trip before the first Firestore
read (~700ms on a desktop, far more on mobile data). The read follows that. 8s was already tight
and enforcement pushed it over.

**Fixed:** timeout 8s → 20s, one automatic retry, and a **blocking screen** that says the work is
safe and offers Try again. Wildest Dreams had the same 8s race and was raised too.

🚫 **Never swallow a resume failure.** An empty screen where work should be is indistinguishable
from data loss, and it is worse than an error — it makes the student act on a false belief.
⚠️ ZooYard's resume has no timeout but still swallows its error (`console.warn` only); habitats
would silently re-lock. Worth the same treatment.

### 0. ⚠️⚠️ NEVER LABEL A RECORDING FROM A DEFAULT — the iOS trap (found 2026-10-03)

**Every film made on an iPhone was black and silent, and had been for as long as the code
existed.** It was found by accident while testing signed URLs.

`pickMimeType()` ended with `fileExt: isMP4 ? 'mp4' : 'webm'`. When `MediaRecorder.isTypeSupported`
returns false for **every** candidate — which is exactly what iOS does — `mimeType` is `''`, so it
fell through to **webm**. `MediaRecorder` was then constructed with no `mimeType`, so iOS recorded
**mp4**. The result: mp4 bytes stored and served as `video/webm`.

The file uploads fine. It downloads fine. It fetches 200. The browser simply refuses to decode it,
so every clip plays zero frames and contributes no audio, and the finished film is **black and
silent**.

⚠️ **That symptom is listed in this very document as pointing at CORS** ("no sound *and* no
picture points at CORS"). It can also mean this. Check the stored file's extension against the
recording device before chasing CORS: a `.webm` from an iPhone is impossible and is the tell.

**The rule:** derive the extension and content type from what the recorder ACTUALLY produced —
`chunks[0].type` first, then `MediaRecorder.mimeType` — never from a candidate you hoped for and
never from a default. `describeMime()` in `utils/evolveFilm.js` is the shared helper.

⚠️ **THE FIRST PASS AT THIS FIX MISSED TWO PLACES, found 2026-10-03 when Cameron reported the
iPhone still would not stitch.** It was recorded here as "fixed in all three recorders and both
stitcher outputs", and it was not:

1. **ZooSnooz's STITCHER OUTPUT** still did `const blobType = mimeType || 'video/webm'`. So the
   finished iPhone **documentary** was mp4 bytes labelled webm — and the upload a few hundred
   lines later derives its extension and `contentType` from `blob.type`, so the stored file was
   mislabelled too. The individual clips were fine by then; the film was not.
2. **Wildest Dreams keeps its OWN copy of the recorder** (`startChapterRecording` in
   `modes/wildest-dreams/film.js`), not the Evolve util. The note above claimed it imported it.
   It does not, so it never received the fix and every iPhone WD clip was mislabelled.

3. **Evolve's FILM UPLOAD** — `submitFilm` in `EvolveScreen.jsx` did
   `const { fileExt, contentType } = pickMimeType()`, i.e. it asked the browser what it *could*
   record instead of asking the blob in hand what it *was*. On iOS that returned webm for an mp4
   film. **This was the one that mattered**, because Evolve is the mode being tested. Now
   `describeMime(filmBlobRef.current.type)` — the blob is already labelled correctly by
   `buildEvolveFilm`, so read it from there.

🚫 **Do not trust "fixed everywhere" on this one. There are SIX places** that label a recording:
three clip recorders (ZooSnooz inline, Evolve util, **WD's own copy**), two stitcher outputs
(ZooSnooz inline, Evolve util), and **the Evolve film upload**. Grep for `|| 'video/webm'` **and
for `pickMimeType()` called anywhere near an upload** before believing it.

⚠️ **The tell that a label is being guessed: a capability probe used at UPLOAD time.**
`pickMimeType()` answers "what could this browser record?", which is a legitimate question when
constructing a MediaRecorder and the wrong question for anything holding a finished blob. If a
`Blob` is in scope, `blob.type` is the answer.

The rule in every one of them: `chunks[0]?.type || mr.mimeType` first, the candidate only as a
last resort.

🚫 Old `.webm` clips recorded on iOS are still mislabelled in Storage. They will stay broken
unless their content type is corrected — the bytes are fine, only the label is wrong.

### 0b. ⚠️⚠️ "THE CAMERA IS ZOOMED IN" — IT WAS THE CROP, NOT THE CAMERA (fixed 2026-10-03)

Students at the first Evolve run (Ingleburn HS, 2026-09-22) reported the camera being **zoomed
in**, and Cameron confirmed it on his own phone. **Nothing was wrong with the camera.** Two
separate crops were discarding most of the picture after the fact.

**The numbers, which are the whole story:**

| | aspect | of a 1920x1080 clip, width kept |
|---|---|---|
| Capture preview (`aspect-ratio: 9/16` + `object-fit: cover`) | 0.563 | **32%** |
| Film's video area (720 wide, 1280-80-180 = 1020 tall) | 0.706 | **40%** |

So a landscape clip lost ~60% of its width in the film, and the preview was **tighter still** —
the most zoomed-in view in the system was the one the student framed themselves in.

⚠️ **And the comments asserted the opposite.** Both the capture constraints and the preview CSS
carried a note saying `object-fit: cover` meant "the preview shows exactly the crop the stitcher
will take". It never did: 0.563 is not 0.706. 🚫 **Never state that two geometries match. Derive
one from the other.** `EVOLVE_VIDEO_ASPECT` is now exported from `utils/evolveFilm.js` and the
preview reads it through a CSS variable, so they cannot drift again.

**The fix to the film (Cameron's choice, 2026-10-03): a wide clip is no longer cropped.** When a
source is more than 5% wider than the window, the WHOLE frame is fitted to the full width and the
space above and below is filled with a **blurred, darkened enlargement of the same frame** — no
crop, and no black bars in a keepsake. Portrait and near-square sources keep the mild centre crop,
which loses almost nothing and fills the window properly.
⚠️ `ctx.filter` is not available in every engine. Where it is missing this degrades to an
unblurred enlargement, which still reads as a soft backdrop — **deliberately no feature branch**,
because the degraded form is acceptable and a branch would be a second thing to keep in step.

**The preview is now `object-fit: contain`** on the same aspect, which is what the stitcher does.

#### ⚠️⚠️ THE REAL CAUSE WAS THE CAPTURE CONSTRAINTS (found 2026-10-03 by looking at a frame)

The crop above made it worse, but it was not the cause. **A frame pulled out of a RAW stored clip
— before any stitching — was already an extreme close-up, forehead to mouth, in a 1920x1080
landscape frame.** The camera was handed `width 1080 / height 1920 / aspectRatio 9:16` to match the
portrait film; a phone sensor is natively landscape, so the browser satisfied that request by
**digitally cropping the sensor**. The zoom was baked in at capture.

🚫 **NEVER constrain the SHAPE of the camera.** Ask for a sensible `width` ideal and nothing else,
and let the camera give its natural field of view. Fixed in **both** `EvolveScreen.jsx` and
`modes/wildest-dreams/components/Recorder.jsx`, which carried an identical copy of the constraint.
🚫 And do not reach for `exact` instead — that fails the camera outright on a device that cannot
comply, which is worse than a bad shape.

⚠️ **THE LESSON ABOUT METHOD, which is the valuable part.** Three rounds of reasoning about crop
arithmetic were spent on this, all of it correct and all of it aimed at the wrong layer. **One
`ffmpeg` frame grab from the stored clip answered it immediately:**
`ffmpeg -ss 2 -i clip.webm -frames:v 1 out.png` — then look at it. When a complaint is about how
something LOOKS, extract the pixels before theorising about the code that produced them.

#### The card layout (2026-10-03, Cameron's direction)

Once the camera gave a proper wide shot, the blurred-video fill had to go: *"I don't like how the
bars for the background now are the actual video"*.

- The video is **contained, never cropped**, and the leftover space is **plain black**. Quiet,
  deliberate, and it never competes with the footage.
- **The strips grew to carry that space instead of the bars**: top 80 → **120**, bottom 180 →
  **320**. ⚠️ These drive `EVOLVE_VIDEO_ASPECT`, which the capture preview reads, so the preview
  follows automatically — that is exactly why it is derived rather than written twice.
- **The footer carries each chapter's OWN writing.** It was pledge-only for one round, on the
  reasoning that five reflections would turn a film into a document — wrong: it left the enlarged
  footer **empty under four of the five chapters**. The student wrote something at every stop, and
  the film is the only place all five are ever seen together.
  ⚠️ A stored reflection **already includes its sentence lead** ("I will ..."), so nothing prints a
  lead in front of it — the certificates shipped with exactly that bug and read "I will / I will
  plant something".
  ⚠️ **The text shrinks to fit before it truncates** (25 → 22 → 19 → 17px, then an ellipsis).
  `EVOLVE_MIN_WORDS` is only 10 but nothing caps the upper end and students write far more; cutting
  a student's own words off is the last resort, not the first.

### 1. Capture must match the film's aspect ratio

Evolve films are **720×1280 portrait**, so capture asks for portrait:

```js
video: { facingMode, width: { ideal: 1080 }, height: { ideal: 1920 }, aspectRatio: { ideal: 9/16 } }
```

It originally asked for `1280×720` **landscape**, and the stitcher then cropped the sides off to
fit the portrait canvas — roughly half of every frame was thrown away, and students framed
themselves in a shape that was not what ended up in the film.

Constraints are `ideal`, never `exact`, so a desktop webcam that cannot do portrait still works.
The preview box is `aspect-ratio: 9/16` with `object-fit: cover`, which crops **the same way the
stitcher will** — so what a student frames is what lands in the film on any device.

### 2. The draw loop must be rAF *with a timer watchdog*

This one produced films with **perfect audio and no picture at all**, twice.

- `requestAnimationFrame` **stops dead** when the tab is hidden or the screen sleeps. Title and
  chapter cards survive that (they draw once *synchronously* and the canvas holds the image, and
  `captureStream` keeps sampling it) but video needs continuous redraws, so the footage silently
  vanishes while the audio — played from buffers decoded up front — carries on perfectly.
- Replacing rAF with a bare `setInterval` fixes the freezing but **drifts and bunches up** when
  the per-frame work overruns the interval, which reads as badly choppy footage.
- The current loop therefore uses **rAF while visible, a timer while hidden**, plus a **watchdog**
  that restarts the loop if no frame has been drawn for 400ms.

A **Screen Wake Lock** is held for the whole stitch for the same reason. It is best-effort — not
supported everywhere — so the watchdog still matters.

**BOTH pipelines now have this** (ZooSnooz ported 2026-09-24). ZooSnooz additionally had no wake
lock at all until then, so a phone dimming and locking by itself was enough to ruin a documentary
without the student touching anything.

⚠️ They remain **separate copies on purpose**. A fix in one still needs applying to the other by
hand. Do not merge them into a shared module to avoid that — the independence is what stops a
change to Evolve regressing live ZooSnooz.

### 3. Clips read back from Storage need CORS **and** `crossOrigin`

Learned 2026-08-20, and it cost an afternoon because it looks exactly like a stitcher bug.

The bucket had **no CORS policy at all**. Uploading worked, so nothing looked wrong until a
student resumed a session — in one sitting `clipURLs` holds local `blob:` object URLs, but on
resume they are rehydrated as `https://firebasestorage.googleapis.com/…` download URLs
(`EvolveScreen.jsx`, the resume effect vs. `onComplete` in `beginRecord`). That is when the two
independent failures appear:

- **Audio** — `fetch(clipURLs[c.id])` for the up-front `decodeAudioData` is blocked outright.
- **Picture** — the `<video>` element loads fine without CORS, but `drawImage`ing it **taints the
  canvas**, and `captureStream` then stops producing picture. **The `drawImage` is inside a
  `try/catch`, so this fails completely silently.**

The result is a film of chapter cards with nothing between them. It is not the rAF bug, and the
low-fps warning misattributes it to a sleeping screen.

Both halves are needed:

1. `cors.json` in the repo root is the live policy. Apply with
   `gcloud storage buckets update gs://tarongatracka.firebasestorage.app --cors-file=cors.json`
   (project is owned by **thebiologybloke@gmail.com**). It lists `GET`/`HEAD` for localhost:5173,
   localhost:4173 and the live domains, and exposes the range headers video seeking needs.
   **A new origin — e.g. Wildly on its own domain — must be added here and the command re-run.**
2. `videoEl.crossOrigin = 'anonymous'` **set before `src`**, in both `evolveFilm.js` and
   `ZooSnoozScreen.jsx`. Order matters; after `src` it does nothing.

⚠️ Setting `crossOrigin` **without** the bucket policy live is worse than the bug — clips then
fail to load entirely. Deploy the CORS policy first.

To check a URL directly:
`curl -I -H "Origin: http://localhost:5173" "<clip url>" | grep -i access-control`
No `access-control-allow-origin` in the response means the policy is not live.

### 4. Every path carries `pathLength="1"`… (Evolve map only, see the Evolve section)

### 5. Other details that cost time

- `mr.start(500)` then an **80ms settle** before the first frame, or the opening frames drop.
- Each clip's guard timer is **re-armed to the real duration** once playback actually starts
  (`isFinite(videoEl.duration)` — MediaRecorder webm often reports `Infinity` or `null`).
- The `<video>` element is **released after every clip** (`removeAttribute('src'); load()`) or the
  browser's decoder pool runs out partway through a five-clip stitch.
- MIME candidates are tried in order; **Safari only has mp4/h264**.
- Audio is decoded for *all* clips up front into `AudioBuffer`s and played via
  `AudioBufferSourceNode`, kept alive by a looping silent buffer on the destination. This is why
  audio survives when video fails — the two paths are completely independent.
- Evolve's stitch canvas is **720×1280 portrait at 2.5 Mbps**. It was 1 Mbps (inherited from
  ZooSnooz) which looked blocky for a keepsake.
- A stitch takes **~45 seconds for five clips** on a desktop. Slower on a phone, and the screen
  must stay awake.

### 6. How to debug it

`evolveFilm.js` logs a warning naming any chapter that **played but drew under ~5fps**:

```
[evolveFilm] "giraffe" drew only 4 frames in 3.0s (~1.3fps) - its footage will look frozen.
```

Before that existed, this class of failure was completely silent. If a student reports a film with
sound but no picture, that warning is the first thing to look for.

**But check the console for CORS errors first.** The warning blames a sleeping screen, which is
only one cause — a blocked clip produces the same low frame count. `Access to fetch at
'https://firebasestorage.googleapis.com/…' has been blocked by CORS policy` means it is section 3,
not the draw loop. **No sound *and* no picture points at CORS; sound but no picture points at the
draw loop.**

### 7. ⚠️ Automated browser testing cannot validate this

**A CDP/automation-driven tab reports `document.visibilityState === "hidden"`.** That means:

- CSS animation timelines are **paused** (`anim.currentTime` stays at 0)
- `requestAnimationFrame` **does not fire**
- Chrome actively suspends playback: *"video-only background media was paused to save power"*

So an automated pass will manufacture exactly the frozen-footage bug it is trying to test, and a
green automated result means nothing here. Frame counts observed in a hidden tab (79, 59, 4, 4, 3
across five clips) are Chrome's background throttling ramping up, not a real defect.

**Anything touching capture, playback or stitching must be verified by a human with the window in
the foreground.** You can still prove *structure* from automation — element wiring, computed
styles, `getAnimations()` state, and stepping an animation manually via `anim.currentTime = n`.
Just never conclude the pipeline works from it.

**This applies to `speechSynthesis` too** — Chrome suppresses it in a hidden tab, so a probe from
an automated tab reports "no event at all" on a perfectly healthy engine. Confirmed 2026-09-16.

### 8. ⚠️ React will reuse ONE `<video>` node, and `srcObject` beats `src` (2026-09-09)

A live camera preview and a playback player are usually the same element type in the same position
of the same tree. React reconciles by position, so it keeps **one DOM node** and swaps the
attributes. That node still has `srcObject` pointing at the (now stopped) MediaStream, and
**`srcObject` takes precedence over `src`** — so the newly recorded blob URL is set and ignored,
and playback shows a dead black frame.

This cost a full round trip in Wildest Dreams: "it records but there is no playback". Fix is
distinct `key`s on the two elements, plus nulling `srcObject` on the player via a ref callback.
See `modes/wildest-dreams/components/Recorder.jsx`. **Evolve has the same latent trap** if its
preview and playback videos ever end up adjacent in one tree; they are not today.

### 9. ⚠️ Never restart the camera on the phase change that begins recording

`Recorder.jsx` ran its camera effect for both `ready` and `recording`. `startCamera()` opens with
`stopCamera()`, so the moment `begin()` set the phase to `recording`, the effect re-ran and
**stopped the very tracks MediaRecorder was recording**. The recorder carried on against dead
tracks and produced a blob under 500 bytes, which `startChapterRecording` rejects as
`empty-recording` — so every attempt showed "That did not record" with no other symptom.

Guard the effect to the idle phase only, and check `track.readyState === 'live'` before starting.

---

## Audio & speech — READ BEFORE TOUCHING ANYTHING THAT MAKES A NOISE

Learned the hard way across 2026-09-11 → 09-16 in Wildest Dreams, over several failed attempts.
**Every fault below fails silently** — no exception, no error event, just no sound.

### The conclusion first: prefer recorded audio to `speechSynthesis`

Wildest Dreams now plays **pre-recorded `<audio>` clips** for everything a student taps, because
that vocabulary is fixed and small (8 soundboard words, 6 focus prompts, 8 animal names). A plain
audio file is identical on every device, has no engine to wedge, no missing voice, no gesture
rules, and can be a warm human voice. `speechSynthesis` is now only a fallback and for dynamic
screen narration. **If you are adding spoken UI anywhere else in Tracka, do the same.**

Files: `public/voice/{key}.m4a`, regenerated by `scripts/generate-wd-voice.sh`. A missing file
falls through to the synthesiser, so the mode works with none, some or all of them present.

### `speechSynthesis` faults, in the order they bit

1. **`cancel()` in the same tick as `speak()` wedges Chrome.** The first implementation did
   `cancel(); speak(u)` on every line, and every screen change ran it. That alone meant nothing
   ever spoke. Cancel only when something is genuinely playing.
2. **A deferred `speak()` is rejected by Safari and iOS.** They only accept `speak()` from inside
   the user gesture that triggered it, so a `setTimeout` — even 60ms, added to dodge fault 1 —
   puts it outside and the utterance is dropped. **Keep the common path synchronous**; defer only
   when you genuinely had to cancel.
3. **An unreferenced `SpeechSynthesisUtterance` can be garbage collected mid-sentence.** Hold it.
4. **Voices load asynchronously.** Speaking before Chrome has them does nothing at all. Wait
   briefly for `voiceschanged`, capped, so a device with no voices does not hang.
5. **Chrome's engine can WEDGE outright**: `speak()` queues, `speechSynthesis.speaking` reports
   `true`, and no `onstart`, no `onerror` and no sound ever follow. **Confirmed on a real machine
   with plain `speechSynthesis` and none of our code involved** — it is a browser fault, and
   `cancel()` alone does not clear it. Quitting Chrome fully (Cmd+Q) does. The mode now runs a
   watchdog: if an utterance has not started in 1.2s, reset with `cancel()`+`resume()` and retry
   **once**.
6. **`pause()` while a `play()` promise is unresolved rejects with `AbortError`.** Treating that
   as "the audio file is missing" and falling back to the synthesiser made two voices talk over
   each other. Ignore `AbortError` and ignore results from a superseded request.
7. **Two sound sources need one channel.** Recorded clips and synthesised narration overlapped
   constantly, because tapping a button both plays a clip and changes the screen that then
   narrates itself. Rule that works: **a tap always wins and plays now; narration waits for the
   channel, or is dropped if a newer tap replaces it.**
8. **Suppress repeats by WHOLE SENTENCE only.** Stripping a just-spoken phrase wherever it
   appeared turned "Watch the Tiger. Take your time." into "Watch the . Take your time."
9. **Match the synthesiser voice to your clips** (`en-AU` here). Left alone it picks the system
   default, so the app ends up with two different speakers — a real accessibility problem, not a
   polish one.

### How to debug it

`speech.js` logs `[wildestDreams] speech failed: <reason>` and
`[wildestDreams] speech did not start; resetting the synthesiser`. Before those existed this whole
class of failure was invisible.

**Trace the module rather than guessing.** Bundling `speech.js` with esbuild and running it in Node
against a stubbed engine found the real fault in minutes after several wrong guesses:

```bash
npx esbuild src/modes/wildest-dreams/speech.js --bundle --format=esm --outfile=/tmp/sp.mjs
# then stub window.speechSynthesis / Audio / localStorage and assert what reaches the engine
```

---

## ZooSnooz — Deep Reference

ZooSnooz is the entire night-mode experience. It lives almost entirely in `src/screens/ZooSnoozScreen.jsx` (~2500 lines). Understanding this file is critical before touching it.

### Animals (`src/data/zoosnoozAnimals.js`)

5 animals, each fully configured with stage-differentiated content (stages 2–5):

| Animal ID | Name | Interaction type |
|---|---|---|
| `tiger` | Sumatran Tiger | Energy tracking (hold button while moving) |
| `lion` | African Lion | Sound/volume tracking (mic) |
| `rhino` | Rhino | Motion path tracking (DeviceMotion gyroscope) |
| `binturong` | Binturong | Bioluminescence/light sensor (camera brightness) |
| `sun-bear` | Sun Bear | Field sketch (`interaction.type: 'sketch'`) — draw and label the claws, tongue and chest patch |

Each animal has: `keeperInsight`, `interaction`, `question`, `options`, `correct`, `fact`, `conceptHeading`, `observationPrompt`, `conceptChips`, `keeperPrompts`, `filmingGuidance`, `behaviourWords`, `ideaWords`, and a `byStage` object overriding question/options/prompt/keeperQ per stage.

### ZooSnooz phases (per animal)
Each animal goes through 6 phases in order, tracked by `zzPhase` state:
1. `insight` — Keeper insight card (read only)
2. `interaction` — Sensor/instrument (tiger energy, lion sound, rhino motion, binturong light)
3. `mcq` — Multiple choice question (stage-differentiated)
4. `observation` — Free-text observation with keeper question prompt
5. `video` — 10-second video clip recording (optional)
6. `preview` — Summary + badge award

`INTER_DURATION` controls interaction timer: `{ tiger: 30, lion: 30, rhino: 0, binturong: 0, 'sun-bear': 0 }` (rhino/binturong/sun-bear are untimed sensor reads).

### Scoring formula
```
animalPoints = Math.round((obsScore.behaviour + obsScore.detail + obsScore.writing) / 15 * 100) + (quizCorrectOnFirstAttempt ? 20 : 0)
```
- Observation scores: `behaviour` /5, `detail` /5, `writing` /5 (max 15 → maps to 100 pts)
- MCQ bonus: +20 points if answered correctly on first attempt
- Max per animal: 120 points
- Scores computed by `buildObservationScore(text, animalId, classStage, 'science')` from `src/utils/scoring.js`

### Video recording pipeline

All video processing is **client-side only** — no server-side transcoding.

1. **Camera access**: `navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: 1280, height: 720 }, audio: true })`
2. **Codec selection**: tries `video/webm;codecs=vp9,opus` → `vp8,opus` → `webm` → `mp4;codecs=h264,aac` → `mp4` in order; falls back to `video/webm`
3. **Recording**: `MediaRecorder` at `videoBitsPerSecond: 2_000_000`; chunks collected in `zzChunksRef`
4. **On stop**: assembles `Blob`, creates `objectURL` for local preview (`zzVideoURLs[animalId]`)
5. **Upload**: `uploadBytesResumable` to Firebase Storage path `zoosnooz/{classCode}/{studentId}/{animalId}.{ext}`
6. **After upload**: `getDownloadURL` and writes `videoURL` + `videoCompleted: true` back to the student Firestore doc via `setDoc` merge

Upload progress shown as percentage. If no bytes after 30s, logs warning about Storage rules.

### Canvas stitching pipeline

Triggered when student taps "Create Documentary" from the ZooSnooz collection screen. Runs client-side in the browser using Canvas + MediaRecorder.

1. **Transition to stitch screen**: `zzScreen` set to `'stitch'`, `zzStitchPhase` set to `'stitching'`
2. **Canvas setup**: offscreen `<canvas>` at **720×1280 (portrait)** — this doc previously said 1280×720, which was wrong. Draws at ~30fps via **rAF while visible, a timer while hidden, plus a 400ms watchdog**, and the whole stitch pauses while the tab is hidden. See the Video & media pipeline section; it was rAF-only until 2026-09-24, which produced documentaries with audio and no picture.
3. **Audio setup**: `AudioContext` + `createMediaStreamDestination` collects audio from all video clips
4. **Intro card**: ~2s animated title card drawn to canvas ("ZooSnooz Night Documentary" + student name)
5. **Per animal**: fetches the blob URL, plays it in a hidden `<video>` element, draws frames to canvas while the video plays; overlays animal name and counter
6. **Credits card**: ~2s outro with Taronga branding
7. **Output**: `MediaRecorder` on the combined canvas+audio stream; chunks assembled into final `Blob`
8. **Result**: `zzStitchedURL` (objectURL for preview), `zzStitchedBlobRef` (blob for upload)
9. **Phase → `'preview'`**: student sees the stitched video and can submit or go back
10. **On submit (`zzFinalSubmit`)**: uploads stitched blob to Storage, writes full session summary to `zoosnooz_docs`, stamps NFC doc

**Device fallback**: if `MediaRecorder` is not supported or stitching fails, shows "Video stitching is not supported on this device. Your individual clips have been saved."

### NFC souvenir system

- Each animal mission completion stamps a Firestore doc at `zoosnooz_docs/{classCode}_{studentId}`
- NFC tags at each enclosure contain a URL: `https://tarongatracka.web.app/zzv_{animalId}_{classCode}_{studentId}`
- That URL is caught by the SPA rewrite → `DocumentaryViewer.jsx` reads the `docViewCode` from AppContext, parses the `zzv_` prefix, fetches the student's Firestore doc, and renders a souvenir card (animal photo, observation, badge, scores, conservation fact)
- `docViewCode` is set in AppContext and triggers `DocumentaryViewer` to render in place of the normal screen

⚠️ **ZooSnooz tags hold a raw Storage URL, which Evolve deliberately moved away from** — see
"Souvenir route" in the Evolve reference for why (tag capacity, and the tag dying if the file is
ever re-uploaded). ZooSnooz has not been migrated. If its tags are ever rewritten, use the same
token-and-lookup approach.

### Firebase Storage rules

**`storage.rules` now exists in the repo** (added 2026-08-12) and is wired into `firebase.json` under the `"storage"` key. Deploy with `firebase deploy --only storage`.

⚠️ The file is only honoured *because* of that `firebase.json` key. A `storage.rules` file without it is silently ignored.

**Every upload path the ecosystem uses must be listed there**, or writes fail with `storage/unauthorized` and — because uploads are backgrounded — the failure is invisible unless you check the console log:

| Path | Written by | Auth |
|---|---|---|
| `zoosnooz/` | ZooSnooz clips + documentary | none (students) |
| `evolve/` | Evolve clips + film | none (students) |
| `wildestDreams/` | Wildest Dreams clips + film | none (students) — ⚠️ **NOT YET DEPLOYED** |
| `zooyardHabitats/` | ZooYard attest photos | none (students) |
| `citizenScienceEvidence/` | ZooYard citizen science photos (one per habitat) | none (students) |
| `challengeEvidence/` | Class challenge photos | teacher (Firebase Auth) |
| `resources/` | **Wildly** resource PDFs | Wildly staff (Firebase Auth) |

`resources/` belongs to **Wildly**, which shares this Firebase project. Removing it breaks Wildly's PDF uploads — check both repos before narrowing this file.

**Correction (2026-08-12):** an earlier note here claimed the ZooYard `citizenScienceEvidence/` path "worked immediately in production with no manual Console rule change" and that the live rules were "broadly permissive". **That was never verified and is wrong.** A direct probe of every path found only `zoosnooz/` was writable; `citizenScienceEvidence/`, `zooyardHabitats/` and `evolve/` were all denied, and `citizenScienceSubmissions` had zero documents — so no student had ever completed the task to prove it. Never assume a new Storage path works; probe it.

**Storage rules are only half of it (2026-08-20).** Rules govern *whether* a file can be read;
**CORS governs whether the browser will hand the bytes to your JavaScript.** The `evolve/` path
passed its rules probe and uploads worked, yet every clip was unreadable from every origin because
the bucket had no CORS policy. Probe the read path from the app, not just the rule. See CORS in
Video & media pipeline.

---

## ZooYard — Deep Reference

ZooYard is a self-attest, single-session, no-GPS program built for classes that can't visit the zoo (NSW DoE devices block geolocation, so the daytime GPS-proximity flow can't run in a classroom). It's a third `sessionType` alongside `standard`/`zoosnooz`, fully isolated — it shares zero mutable state with the other two flows, only pure helpers like `buildObservationScore`.

### How a class becomes ZooYard
`CreateClassScreen.jsx`: teacher selects location **"Your School — ZooYard"** (`value="school"` — this option already existed in the dropdown, previously disabled as a "Coming Soon" placeholder for exactly this feature). This sets `isZooYard` → `sessionType: 'zooyard'`, `subject: 'science'` (hardcoded, subject dropdown hidden — Science-only for v1, same treatment as ZooSnooz's hidden dropdown), `location: 'school'` → venue label `"School"`. `EXPEDITION_AWARDS['school']` already existed too (20 pts, one-time per school).

### Routing
`App.jsx` `Router()`: `if (sessionType === 'zooyard') return <ZooYardScreen />;`, mirroring the ZooSnooz short-circuit — this means `ZooYardScreen.jsx` is fully self-contained and the daytime `currentScreen` switch never runs for a ZooYard class.

### Content (`src/data/zooyardAnimals.js`)

**Eight habitats as of 2026-09-29** (was three). The five added — `blue-mountains-bushwalk`,
`sea-lion`, `chimpanzee`, `gorilla`, `rhino` — are marked **DRAFT** in the file: the structure is
final, the wording is a first pass awaiting Cameron's review. Three design rules hold across all
eight and should survive any content edit:

1. Each habitat names ONE environmental quality the animal depends on, and the watch is about
   noticing whether the schoolyard has it.
2. **Each action is different from every other habitat's.** Five schoolyards of identical bird
   baths would be a worksheet. Ground layer · litter pickup · missing forest layer · plant variety
   · insect waterer.
3. Every prompt carries `{n}` and every animal has stages **1–5**.

🚫 **THE TABLE THAT WAS HERE IS HISTORY TWICE OVER** and has been removed rather than left to
mislead. Its "Measures" column described the counting step deleted on 2026-10-01, and its "Builds"
column described activities replaced on 2026-10-28 — including a `giraffe` habitat that no longer
exists. **The current eight are in "Watch, build, explain" above.** Generate the live content with
`scripts/zooyard-content-sheet.mjs` rather than trusting any table in this file.

⚠️ **`coast`, `forest` and `wetland` have `videoBg: null`** — no ambient clip exists for them.
The write-up screen checks for it and falls back to the theme gradient. A path to a file that
does not exist renders a broken `<video>`; null does not. Do not "fix" the null with a guess.

⚠️ **Eight habitats is a lot of session.** Each one is now video → MCQ → 2-min observation →
measurement → build → writing. Three was already a full lesson each. Nothing in the app lets a
teacher choose a subset, so a class currently sees all eight — that decision is open.

Ids are deliberately reused from `src/data/animals.js` (`koala`, `tiger`, `giraffe`) to get their existing photos/badge art for free, and because koala/giraffe already have hand-tuned keyword-scoring branches in `scoreObservation()` (tiger falls through to the generic fallback — fine, just less tailored feedback). Safe to reuse ids because a ZooYard class is a completely separate `classes/{code}` document — no student doc ever mixes ZooYard and daytime data.

Each entry: `habitatArea`/`habitatLabel` (bushland/rainforest/savannah), `selfAttestWhere` (the
short, very large "go and stand next to a tree" line) + `selfAttestPrompt` (supporting detail) +
`selfAttestQuestion`, **no GPS check at all**; `videoUrl` (still null — see Known gaps);
`activity` (single MCQ + fact); `observation` (`seconds`/`focus`/`title`/`instruction`/`lookFor`);
`citizenScience`; `writingPromptByStage` (**stages 1–5**, no `{n}` placeholders any more).

### ⚠️ Watch, build, explain (2026-10-01) — the current shape of a habitat

Five beats, each doing one job:

> photo unlock → video → quiz → **two-minute watch** → **build it** → write it up

**There is no measurement step and `fieldStudy` no longer exists.** One was added on 2026-09-26
(pace out the canopy gap, run a concealment test, count sightline blockers) and removed on
2026-10-01 as one step too many. It was the most fragile part of the mode: the tiger method
needed a partner, "blockers" needed interpreting, it was the one place a student could fake the
whole task with a plausible number, and it sat exactly between the watching and the building,
which is where a speed bump hurts most.

⚠️ **Do not reinstate a counting activity.** If quantitative data is ever wanted again, harvest it
from the watch itself ("how many birds landed?") so the counting *is* the watching, rather than
adding a sixth beat.

#### The organising rule — protect this when editing content

Each habitat names **one environmental quality the animal depends on**. The student spends two
minutes noticing where that quality exists in their schoolyard and where it does not, then builds
something that provides it. `observation.focus` names the quality, and `citizenScience` must
answer that same quality and nothing else (`primary`, `fallback`, `steps`, `photoPrompt`). **Watching and building have to be about the same
thing** or the habitat falls apart into two unrelated tasks.

| Animal | Quality (`observation.focus`) | Builds |
|---|---|---|
| koala | connected trees | plants into the gap, or waters one already there |
| tiger | what we throw away | checks wrappers for palm oil, makes the poster |
| **nura-diya** | what belongs here | **posts a letter to Taronga** about protecting it |
| blue-mountains-bushwalk | nowhere to nest | builds a nest box |
| sea-lion | where the water goes | collects **twenty** pieces before the drain |
| chimpanzee | nowhere for small things to live | builds a bug hotel |
| gorilla | where our devices come from | builds the phone collection box |
| rhino | where would anything drink | puts water out in the open |

⚠️ **Every action is deliberately different.** Eight schoolyards of identical bird baths would be
a worksheet. Check the table before adding a ninth habitat.

#### ⚠️⚠️ ALL EIGHT WERE REWRITTEN 2026-10-28 — read this before editing any of them

Six of the eight activities changed and one habitat was replaced outright. 🚫 Anything in git
history before this date describes a different mode.

**TWO KINDS OF ACTION, and which is which is the whole design.** This is what the long rewrite
settled, and it is the answer to "how does each activity support the local ecosystem or promote
conservation":

| Kind | What it does | Habitats |
|---|---|---|
| **Habitat action** | Physically improves the schoolyard for local wildlife | koala, nura-diya, bushwalk, sea-lion, chimpanzee, rhino |
| **Footprint action** | Reduces the school's impact on that animal's REAL habitat | **tiger** (palm oil), **gorilla** (phones) |

🚫 **Do not "fix" the two footprint habitats by giving them a schoolyard build.** That is what
they used to have and it is what made them feel hollow: planting a shrub in Sydney does nothing
for a Sumatran tiger, and the mode was pretending otherwise. The honest answer was to change what
those two ask for, not to dress them up.

⚠️ **THE GIRAFFE IS GONE.** Replaced by `nura-diya`. A schoolyard cannot recreate savannah —
wide mown open space is the one thing it already has too much of, so there was nothing to add.
Nura Diya is a **place**, not a species, which is also why its image is a kangaroo: the only
habitat whose image is not of the thing it is named after. `habitatArea: 'savannah'` became
`'country'`, it reuses the bushland video (there is no Nura Diya footage), and
`/videos/habitat-savannah.mp4` is now unreferenced.

⚠️ **THE NURA DIYA LETTER IS REAL POST, to a real address:**

```
Cameron Rodgers and Paul Maguire
Taronga Zoo, PO Box 20, Mosman NSW 2088
```

🚫 **Do not turn it into an in-app form.** Posting it IS the activity — it is the only thing in
the mode that leaves the school and reaches an adult who can act. ⚠️ The in-app photo still
happens as well: the photo earns the badge and the school points through the usual moderation
queue; the posted letter is what Taronga can actually use. Both, not either.

⚠️ **The gorilla's job is STARTING the drive, not running it.** A phone drive takes a term; the
box takes a lesson. That was the fix that let Taronga's own MobileMuster campaign fit the mode's
shape. It is also the only habitat whose "where" is indoors, and the only ongoing activity.

#### 🚫 The echidna swap — considered and declined 2026-10-29

Raised twice, so the reasoning is here rather than re-derived. Swapping the **gorilla** for an
echidna would cost Taronga's own phone campaign, the only ongoing activity, and a Critically
Endangered animal — in exchange for one that is **Least Concern**. Swapping the **chimpanzee**
was the better version (an echidna eats ants and termites, so it owns a bug hotel more honestly
than a chimp does) and was still declined to keep the set stable at eight.

⚠️ Everything is ready if it is ever revisited: `/images/stock-echidna.jpg` exists, and the model
carries `animals_echidnas` at (-168, -191), so the marker would be `-168 96 -191`.

🚫 **Nine habitats is not the answer.** Eight is already too many for a term, and there is still
no teacher control over which run (see known gaps).

#### ⚠️ Rewriting a prompt means rewriting that habitat's scorer vocabulary

**Fourth instance of this fault.** Six habitats changed what they are about on 2026-10-28, and
their `ZOOYARD_WORDS` entries in `scoring.js` were rewritten with them. The tiger's old list was
about hiding and ambush — it would have scored a good palm-oil answer at the floor.

⚠️ `nura-diya` is keyed as `nura` in that object and aliased, because the id carries a hyphen.
🚫 Do not rename the id to match — the id is what is written into every student record.

Measured after the rewrite: strong stage-5 answers score **93** on all eight, weak ones **33–47**.

#### 📄 The review sheet — read the content without clicking through the app

```bash
npx vite-node scripts/zooyard-content-sheet.mjs 4 > docs/zooyard-stage-4-content.md
```
Generated from `zooyardAnimals.js`, any stage. 🚫 Never hand-maintain a copy of the habitat list —
a reviewer reading a stale one is reviewing what the app USED to say. Re-run after any content
edit. `docs/zooyard-stage-4-content.md` is checked in so it can be read on GitHub.

#### ⚠️ Open before this is sold or run at scale

1. **The Nura Diya name needs Taronga's say-so.** It is used as a place label with **no
   translation and no cultural claim attached**, deliberately. 🚫 Do not add either without
   Taronga's own wording and protocol — the precinct was developed with Aboriginal community.
2. **Paul Maguire's name is in a schools app.** Cameron can consent for himself. Confirm Paul has.
3. **Letters are slower to moderate than photos**, and they arrive on paper as well. Decide what
   happens to them when they land — the whole value is in Taronga using them.
4. **Attribution is class-and-school, never a child's full name** (step 5 of the letter says so).
   Changing that is a separate consent conversation with the school.
5. **Still all eight videos missing.** Unchanged, and still the largest content gap.

#### The build screen (`zyPhase === 'action'`)

⚠️ **It is read standing outside, one-handed, by a kid about to pocket the phone and walk off.**
It is a memorise-and-go screen, not a reading screen, and that drives every decision:

- **One instruction**, `task.primary`, in the Taronga display face at display size. It previously
  competed with a task title, a recap sentence and a photo-prompt heading all saying the same
  thing four ways.
- **No card around it.** The habitat gradient IS the page, so each of the eight feels like a
  different place and the screen stops reading as a form. **Colour says what to do; the white
  panel is the tool.** Do not move instructions into the white panel.
- ⚠️ **Keep the scrim light.** Crush it for contrast and all six habitat gradients collapse into
  the same dark green, losing the only cue that says which place you are in. A radial pool of
  `theme.accent` behind the headline does the lifting instead.
- **Two disclosures, both shut by default**, in this order: **"How do I do it?"** (numbered
  `citizenScience.steps`, 5 per habitat) then **"Cannot do that here?"** (`citizenScience.
  fallback`). Steps come first because far more students need them than need the fallback.
  Neither may compete with the headline for a student who already knows what to do.
- **The step numerals carry information** — these are a real sequence worked through in order,
  which is the only thing that justifies numbering a list.
- 🚫 **No note field.** It used to carry an optional "tell us about it", which asked for the same
  thing the write-up screen asks for properly and scores. Two writing moments in one habitat
  means the first gets a shrug. Staff moderation therefore sees a photo with no words beside it;
  if that bites, copy the written response onto the submission afterwards rather than putting a
  box back here.

#### The watch (`zyPhase === 'observe'`)

Two minutes, per-animal `observation.seconds`, with `observation.focus` shown as a pill and the
`lookFor` prompts listed before it starts.

- 🚫 **Nothing is recorded, and there is no input on the screen at all.** A box to fill in means a
  student writes for two minutes instead of looking for two minutes, which is the opposite of the
  point. This is deliberate, not an omission.
- ⚠️ **Timestamp-based, never a tick counter.** A school tablet that locks, or a tab pushed to the
  background, stops firing intervals — a counter would freeze wherever it reached.
- **"Skip the timer" exists and is deliberately quiet**, same reasoning as Evolve's: thirty
  students outdoors on a bell cannot always be held still.

#### `habitatObservations` — built, then removed unused

A flat, de-identified collection for aggregating field-study readings across schools. It was
written on 2026-09-28 and removed on 2026-10-01 along with the measurement that fed it: with no
number there was nothing to aggregate. **Its Firestore rule was removed too, and it was never
deployed, so no document was ever written.** Nothing references it.

If a count ever returns on the watch screen, `ZooYardScreen.jsx` carries a comment at the old
write site. The design worth keeping if so: `schoolId`, `schoolName`, `stage`, `habitatId`,
`methodId`, `value`, `unit`, `visit` — and 🚫 **no student name, alias, studentId or photo**,
because that is the one ZooYard collection meant to be queried across schools.

#### What this changed elsewhere

- `citizenScienceSubmissions` now carries **`habitatId` and `habitatTitle`**, and there are
  **three per student** instead of one. `taskId` is the per-habitat task id, no longer always
  `'habitat-hero'`. The staff tab and the teacher panel on Class Details show the habitat as a
  pill; older submissions lack the field and simply show nothing. Both headings now read
  "Citizen Science Submissions".
- **`zooyard.sessionCompleted` moved.** It used to be written by the Habitat Hero submit; it is
  now written by `finishSession()` when all three habitats are done. The **+10 school
  leaderboard bonus moved with it**, so it stays once per student rather than firing three times.
- `zooyard.{animalId}.action` holds `{ taskId, status, photoUrl, note, submittedAt }`.
- The resume path no longer treats a legacy `zooyard.citizenScience` field as "session done".

### `ZooYardScreen.jsx` — self-contained sub-router
Mirrors `ZooSnoozScreen.jsx`'s pattern exactly: own local component state (no `StudentContext` badges/foundAnimals), cascading `if (phase === ...) return <JSX/>` blocks rather than a switch. Top-level phase (`zyScreen`/`setZyScreen`: `'habitats' | 'collection' | 'done'` — `'citizenScience'` was removed 2026-09-28) lives in `AppContext.jsx` next to `zzScreen` so it survives the screen's own re-renders; per-animal phase (`video → activity → observe → action → written → badge`) is local `useState`.

Flow: **first-run intro** (once) → **3D zoo map with a locked marker per habitat** → tap a
padlock → **unlock sheet over the map** (go and stand there, photograph it) → video/placeholder →
single MCQ → **two-minute watch, nothing recorded** → **build the thing and photograph it** →
**written analysis** (scored via `buildObservationScore(text,
animalId, classStage, 'science')`, points formula same as ZooSnooz:
`Math.round((behaviour+detail+writing)/15*100) + (quizCorrect?20:0)`) → badge reveal **with
feedback** → back to the map.

⚠️ There is **no `attest` phase any more**. `openAnimal()` always starts at `video`, because
proving where you are now happens on the map before you can enter at all. See "Locks" below. Each habitat's build collects a photo (client `uploadBytes` to `citizenScienceEvidence/{classCode}/{studentId}-{animalId}-{timestamp}.{ext}`) + optional note and writes to `citizenScienceSubmissions`. Once all 3 are done a banner offers **Finish**, which calls `finishSession()` to mark `zooyard.sessionCompleted`/`totalPoints` and award the one-off +10 school bonus, then a `ZzDoneScreen`-style completion screen with `StudentFeedbackModal`.

### Student doc shape
`classes/{code}/students/{id}`, field `zooyard`:
```js
zooyard: {
  koala: {
    habitatPhotoUrl, unlockedAt,          // written the moment the photo lands: this is the UNLOCK
    completed: true, points, behaviour, detail, writing, quizCorrect, observation, updatedAt,
  },
  tiger:  { ... }, 'nura-diya': { ... },   // ⚠️ `giraffe` until 2026-10-28; see known gaps
  sessionCompleted: true, totalPoints,
  citizenScience: { status: 'pending'|'approved'|'denied', photoUrl, note, submittedAt },
}
```
**Gotcha:** the per-animal write uses `updateDoc(ref, { [\`zooyard.${animalId}\`]: {...} })`, **not** `setDoc(ref, {...}, {merge:true})`. This matters: Firestore's `setDoc(...,{merge:true})` treats a dotted string key like `'zooyard.koala'` as a **literal field name containing dots**, not a nested path — it does NOT nest under a `zooyard` map. Only `updateDoc()` parses dotted keys as nested field paths.

**This exact bug was confirmed in production for ZooSnooz too (2026-07-23) and fixed.** `ZooSnoozScreen.jsx`'s two per-animal writes (`zoosnooz.{animalId}` badge data, and the later `zoosnooz.{animalId}.videoURL`/`videoCompleted` upload-completion write) used the same flawed `setDoc(...,{merge:true})` pattern — verified against real student documents showing literal top-level fields like `"zoosnooz.tiger"` instead of a nested map. Both call sites were switched to `updateDoc()`, live-tested end-to-end (joined the real "6t" class, completed Sun Bear, confirmed the resulting doc has a genuine nested `zoosnooz: { 'sun-bear': {...} }` map, confirmed `ZooSnoozAdminTab`'s clips list picks it up via the "primary" path). Existing pre-fix student documents keep their old flat dotted fields (harmless, untouched) — the admin analytics already had fallbacks reading `zzBadges`/`quizPercentage`/`zzTotalPoints` (written correctly and independently by `zzFinalSubmit` from in-memory state) for exactly this reason, so nothing was ever visibly broken; this fix just makes the "primary" per-animal path real again instead of always silently failing over.

### Photos — camera, required, and where teachers see them (2026-08-27)

Both ZooYard photo steps use **`components/PhotoCapture.jsx`**, a live `getUserMedia` camera with
preview, flip and capture — the same as every other student photo step in the app.

They previously used `<input type="file" capture="environment">`. **`capture` is only a hint**:
desktop ignores it entirely and mobile browsers honour it inconsistently, so students were being
dropped into their photo library. PhotoCapture falls back to a file picker if the camera cannot
start, which matters more here than anywhere — ZooYard exists *because* DoE devices behave
differently.

⚠️ **A canvas photo is a `Blob` and has no `.name`.** Both uploads derived the file extension from
`file.name`, so the camera change made every upload throw a TypeError into its catch block and
show "Could not save that photo". `photoExt()` now derives it from the MIME type. Probed while
diagnosing: `zooyardHabitats/`, `citizenScienceEvidence/` and `evolve/` are all writable and a
POST upload from localhost returns 200 — neither Storage rules nor CORS were involved.

**The self-attest photo is now REQUIRED**, reversing the earlier note that it was optional. It
uploads the moment it is taken ("Saving photo…" overlay), shows "✓ Photo saved", and only then
does "Yes, I'm ready" appear. A failed upload sends them back to the camera. Deliberate, at
Cameron's request — the file-picker fallback and upload retry soften it, but a student with
neither can no longer finish a habitat.

**Teacher side:** a **📍 Where students went** grid on class details shows every spot photo in the
class with student and habitat, click to enlarge. ZooYard runs with no GPS check, so these photos
are the only evidence anyone went outside — and the panel names students who finished without one
rather than letting a teacher assume.

### Dr. Cam in ZooYard (2026-09-26)

**A first-run instruction screen** (`ZooYardIntro`, local to `ZooYardScreen.jsx`): Dr. Cam, four
big steps, then a visually separate gold card saying the building is real.

- Gated on **both** a `localStorage` flag *and* no completed habitats, so a mid-session reload
  does not drop a student back on the welcome screen.
- The flag is keyed **per student** (`zooyardIntroSeen_{code}_{sid}`), not per device, because
  school tablets get shared and the next student still needs the instructions.
- ⚠️ The teaser says what the building **is** and deliberately does **not** frame the habitats
  as leading up to anything. Since 2026-09-28 every habitat ends in a build, so there is no
  final task to tease. Do not reword it back to "finish all three and X unlocks" — telling
  students the first tasks exist to unlock something else is a fast way to get them done badly.

**The helper bot on all eight working screens**, via the shared `StudentGuide` component with
ZooYard keys in `utils/studentGuideContent.js`: `zooyard`, `-attest`, `-video`, `-activity`,
`-written`, `-badge`, `-citizen`.

⚠️ **None of the pre-existing guide content works here.** It is all about walking to animals,
distances and GPS unlocking, none of which ZooYard has. The ZooYard answers keep pointing students
back outside at the real thing instead. The `-written` set also covers the two things the field
watch will actually produce: *"What am I looking for?"* and *"I cannot see anything"* (an empty
result is a real result, and students read it as failure).

The habitat picker is the **default return at the bottom of the file**, not a named `if` block —
it was the one screen missed on the first pass. Check it explicitly when adding anything global.

### Written feedback on the badge screen (2026-09-26)

`buildObservationScore` had always returned `overallFeedback` and per-domain `rationale`; ZooYard
computed it and threw it away, keeping only the three numbers. The badge screen now shows the same
**"What you did well" / "Next time, try to..."** pair as the daily `BadgeScreen` — strongest
domain becomes the praise, weakest becomes the next step.

- **The wording is ZooYard's own, not reused.** The daily science messages say things like "write
  down exactly what the animal is doing", which is quietly wrong when the task is describing a
  *place*.
- **Two tiers by stage.** ZooYard runs Stage 2 to Stage 5; "finish with a full stop" is right for
  a Year 3 and mildly insulting to a Year 10.
- **A stretch message when even the weakest domain is 4+.** The daily version tells a 5/4/5
  student to fix their weakest area, which reads as not having noticed how well they did.
- Below 3 there is nothing honest to praise, so it encourages the attempt rather than inventing a
  strength the student did not show.
- **"Behaviour" is labelled "Observation" on screen.** Display only; the stored field is unchanged.

### The write-up screen (2026-09-26)

The habitat video carries through from the attest screen, **blurred and darkened**, with the
writing on an opaque field-notebook card. Atmosphere at the edges, nothing moving behind the text
while a student types. Their photo is framed as a polaroid, the textarea is ruled like paper, and
the word count is a filling bar rather than a bare fraction.

⚠️ The ruled paper ties **28px rules, 28px line-height and 14px top padding** together, with
`background-attachment: local` so the rules scroll with the text. Change one and the text stops
sitting on the lines. The video is skipped entirely under `prefers-reduced-motion`.

**On the attest card**, the instruction is now the largest thing on screen, in its own tinted
panel. It used to be 0.95rem sitting *under* a 1.5rem habitat title — the one line a student has
to act on was the smallest text on the card, and kids skim instructions. Hence the split into a
short `selfAttestWhere` ("Go and stand next to a tree") plus supporting detail.

All student-facing ZooYard copy is **free of em dashes** (colons or full stops instead), matching
the Evolve house style. Code comments are exempt.

### Citizen science moderation (`citizenScienceSubmissions` collection)
```js
{
  classCode, studentId, studentName, teacherEmail, schoolName,  // denormalized at submit time
  program: 'zooyard', taskId: 'habitat-hero',
  photoUrl, note,
  status: 'pending' | 'approved' | 'denied',
  submittedAt, reviewedAt, reviewedBy,  // reviewedBy: 'staff' | teacherEmail
}
```
Rules: `allow read, write, delete: if true` — same open pattern as `challengeSubmissions` (staff portal is code-based, no Firebase Auth). Moderation split by UI, not database rules (matches the app's existing trust model):
- **Staff** (`ZooYardAdminTab` in `AdminDashboardScreen.jsx`, now **Programmes → 🌳 ZooYard**) can approve or deny any submission. Approving awards **+30 pts to the school leaderboard** (`schools/{schoolId}.totalPoints`), same pattern as `challengeSubmissions` approval — not a retroactive rewrite of the student's own record.
- **Teachers** (new section in `ClassDetailsScreen.jsx`, gated on `isZY = cls.sessionType === 'zooyard'`) can view their own class's submissions (query scoped to `classCode`) and **deny or delete** — no approve button rendered. This is a genuinely new capability; `challengeSubmissions` has no teacher-moderation precedent to compare against.

### The 3D zoo map (`components/ZooYardZoo3D.jsx`, 2026-09-28)

The habitat picker is a **GLB model of Taronga Zoo**, full screen, with a marker welded to each
habitat. Three earlier attempts are recorded so nobody repeats them: an abstract green island
(looked like nothing), the printed map tilted in CSS (better, still flat), and full-size cards
anchored in 3D (overlapped each other and hid behind hills when rotated).

**Why `@google/model-viewer` and not three.js.** Hotspots. It anchors slotted DOM to a 3D point
and tracks it as the camera moves, which is the entire feature, and it keeps every marker a real
`<button>` with a real label — a canvas-only approach would leave keyboard and screen reader
users with nothing. Camera orbit, clamping, lighting and tone mapping come free. It is
**dynamically imported**, so its ~290KB only reaches ZooYard students.

#### ⚠️ Regenerating the model — the recipe is not optional

**Replaced 2026-10-16 with the final map, bushwalk aviary added 2026-10-17.** 60MB as delivered
(THREE.GLTFExporter r184), shipped at **12.7MB**. The previous map was 33MB → 6.0MB; both sets of
numbers appear in older notes, so check which map a note is about before trusting a figure.

```bash
gltf-transform dedup <in>  a.glb     # 866 textures → 436, 521 materials → 461
gltf-transform prune a.glb b.glb     # ⚠️ 346 unused accessors = 18MB of dead weight
gltf-transform weld  b.glb c.glb     # the export is NON-INDEXED; Draco needs indices
gltf-transform webp  c.glb d.glb --lossless
gltf-transform draco d.glb <out> --quantize-position 16 --quantize-normal 16 \
                                 --quantize-texcoord 16
```

- ⚠️ **Textures are lossless on purpose. Do not "optimise" this later.** Every material is
  `KHR_materials_unlit` — there is no runtime lighting, the lighting is *painted into the
  textures*. Texture quality here is lighting quality, and a webp artefact lands as a smudge on a
  baked shadow. Lossless costs 1.2MB over `--quality 92`; it was 11.2MB with lossy textures and
  12/14-bit normals and UVs, 12.7MB without compromises. Take the 1.4MB.
- Draco is at its **16-bit maximum on all three attributes**. Dropping normals and UVs to 12/14
  saves only 230KB, and UV precision is what keeps the baked lighting atlas aligned to the
  geometry it was baked against.

- **`prune` and `weld` are where the win is**, not Draco settings. `prune` alone dropped 18MB of
  accessors nothing referenced. `weld` makes the intermediate file *bigger* (42 → 48MB) because
  it adds an index buffer; that is correct, and Draco then compresses the indexed mesh 4x better.
- **Bump `MODEL_CACHE` in `utils/zooyardModel.js` every single time.** It is
  `zooyard-model-v4-bushwalk` as of this map. The Cache API ignores HTTP headers, so without a bump every device that has
  ever opened ZooYard keeps serving the old zoo forever.

**This map is half Sydney.** 687 of its 1141 nodes are the CBD skyline, the harbour, the Opera
House, Milsons Point and the ferries. Two consequences:
1. The model's bbox centre is **open water**. `CAM_TARGET` is the centre of the eight habitat
   anchors, `24m 40m 23m`, not the model centre of `0 38 -59`. Camera radii were rescaled to
   match (rest 850 → 1000m, start 1500 → 2600m, max orbit 1200 → 2800m).
2. The city is most of the remaining weight. If 11.2MB ever becomes the problem, deleting the
   `cbd_*` / `harbour_*` / `opera_*` nodes is the lever — but it is also the best thing about the
   map, so ask first.

**Marker placement got much easier.** This export has **1141 named nodes**, including an
`animals_<species>` node per species holding only that species. Seven of the eight habitats
anchor straight onto one. No grid-clustering of vertex data, which the old map needed because
`aviary_mesh` was one primitive spanning the entire zoo.

Two judgement calls made on 2026-10-16 that someone should confirm:
- **Koala.** The old interpolated position (41, 160) turned out to be right — there is a real
  `koala_walkabout` building at (41, 162). But this map *also* has `animals_koala_tree_canopy` at
  (-198, 117), in the Australian precinct by Nocturnal Country. The marker points at the
  Walkabout building; move it if the koalas students actually watch are the western ones.
- ~~**Blue Mountains Bushwalk relocated**~~ **— resolved 2026-10-17.** The aviary was missing
  from the first cut of the final map, which briefly sent this marker to `backyard_to_bush`. It
  was added to the export and now anchors onto `blue_mountains_aviary_steel` at (-157, 6).
  Nothing else in the map changed between those two exports — the diff is exactly four new nodes.

**The old interpolation method is vindicated twice over.** Both positions that were derived off
the printed zoo map, back when neither structure existed in the model, landed within a few units
of where the real geometry turned out to be: koala interpolated (41, 160) against the actual
`koala_walkabout` at (41, 162), and bushwalk interpolated (-153, 5) against the actual
`blue_mountains_aviary` at (-157, 6). If a future map is missing something again, the printed-map
affine fit described below is trustworthy.

⚠️ **Marker height is max top y of EVERYTHING on that xz, + 9** — not the animals node's own top.
Using the animals node buried the giraffe marker inside `savannah_eucalypt_canopy` (top 74) and
the chimpanzee marker inside `chimp_palm_fronds` (top 80). Exclude `trees_canopy_eucalypt` and
`trees_canopy_dark` when measuring: both are merged canopies spanning the whole 717x564 map, so
they contain every point. Those two also mean a scattered tree can still occlude a marker at some
rotations; splitting them needs the 1.6M-vertex POSITION data clustered in xz and has not been
done.

- **Order matters.** Running `webp` *after* `draco` decompresses the geometry and blows it back
  out to 35MB.
- **The quantise flags are not optional.** Draco's defaults (position 14, normal 10) mean
  0.044-unit steps across a 717-unit zoo — enough to visibly wobble fence posts and roof trim.
  16-bit costs 189KB and is four times finer.
- **Never run `gltf-transform optimize`.** Its `simplify` and `join` steps flattened 225 nodes to
  4 and destroyed every named anchor, to save 228KB.
- Meshopt was tried: 4.1MB against Draco's 1.1MB unlit. Draco wins by a distance.

**Baked lighting costs ~5MB and that is NOT recoverable by compressing harder.** It rides on
per-face atlas UVs which have no spatial coherence, so Draco's prediction fails on them; dropping
UV precision from 12 to 8 bits saved only 240KB, and `weld` could not merge a single vertex. The
escape hatch, if the size ever bites, is asking for the lighting baked to **vertex colours**
instead of textures: same look, no UV atlas, and 198 fewer draw calls.

⚠️ **`public/draco/` is self-hosted on purpose.** model-viewer otherwise fetches the decoder from
a Google CDN at runtime, which is exactly the sort of request a school network blocks.

#### Downloading it once per device, ever (`utils/zooyardModel.js`)

HTTP caching cannot do this: GitHub Pages serves `max-age=600`, so a student returning after
lunch would refetch 6MB. The model goes through the **Cache API**, which survives reloads and
sessions regardless of host headers. Verified: warm read of the full 6.01MB in 1–2ms, zero bytes
transferred.

The loader is a **module-level singleton promise**, because the intro screen and the map are
different components that must share ONE request. Verified in a harness that a second caller
joins the first: **1 fetch, not 2**.

**The intro screen starts the download** while the student reads Dr. Cam's four steps, turning
dead time into a head start. The map's loading screen still appears if it has not finished, and
is seeded from the shared progress so the bar does not flash back to 0.

Progress comes from a **stream reader**, not model-viewer's `progress` event, which conflates
download with decode.

⚠️ **The object URL is deliberately never revoked.** It is shared between the intro and the map
and survives a student moving between habitats, so revoking on any one unmount breaks the next.
~6MB held for the session; the browser reclaims it on unload.

#### Markers, and the locks

`SPOTS` in the component holds a **3D coordinate per habitat**, read out of the GLB's scene graph
and keyed by animal id (not array position, so reordering `ZOOYARD_ANIMALS` cannot move a marker
to the wrong enclosure).

⚠️ **The model contains no koala exhibit** — nothing koala-named exists in it. That position was
derived from the printed map by interpolating between two things present in both (Corroboree
Frogs and the Hive, which sit either side of it), then checked to land inside `terrain_bushland`
so the marker stands on ground rather than floating.

#### Reading a position out of the GLB (2026-09-29)

**Every node's translation is zero** — the geometry is baked into the mesh vertices, so walking
the scene graph for transforms returns `0 0 0` for all 225 nodes and tells you nothing. A
position comes from the **centre of that node's POSITION accessor `min`/`max`**, with the marker
placed at the bounding box's **top y + 9**. That offset is not arbitrary: it is what the original
three already used (`animals_giraffes` tops out at y 65, its marker sits at 74), so a new marker
floats exactly as far above its exhibit as the existing ones.

⚠️ **Some nodes are merged meshes spanning the whole zoo, and their centroid is meaningless.**
`aviary_frames` and `aviary_mesh` look like the obvious way to locate an aviary and are a trap:
both hold *every* aviary as a single primitive, span x −176..220, z −114..109, and their centre
lands at (22, −3) — not an aviary at all, and sitting on top of the gorillas. **Check the
bounding-box size before trusting a centre.** To split one: round-trip through
`npx @gltf-transform/cli cp <in> <out>` (that decodes Draco), read the POSITION floats out of the
`.bin`, and grid-cluster in xz. That yields the nine separate aviaries.

#### ⚠️ Use the printed map, not a screenshot — the Blue Mountains Bushwalk took three attempts

Wrong twice before it was right, so do it this way:

1. ❌ **`backyard_to_bush`** — placed on an assumption that the zoo has no such exhibit. It does.
2. ❌ **`moore_park_aviary`** — the only *individually named* aviary, so it looked obvious. Wrong
   aviary. Also reached by fitting the camera projection from the existing markers and reading
   off a screenshot: that fit is fine *near* the markers and extrapolates badly, landing on the
   Wildlife Retreat lodges ~90 units out.
3. ✅ **The printed zoo map.** Render `tz-map-online.pdf` with `pdftoppm -r 200 -png`, then fit an
   affine map from map pixels to GLB xz on landmarks named in **both**: `function_centre`,
   `nocturnal_country`, `nura_diya_australia`, `tree_shelter`, `floral_clock_border`,
   `forest_adventure`. Residuals come in at **1–4 world units**.

**Validate the fit on a landmark you did not fit on.** This one solved the Function Centre
rotunda to (−183, 32) against the model's actual `retreat_pavilion_canopy` at (−185, 30), which
is what made the answer trustworthy rather than merely plausible.

The Bushwalk is the walk-through aviary beside that rotunda: **x −160..−145, y 52..64, z −1..10**,
marker at `-153 73 5`.

Three states: **locked** (slate disc + padlock, no animal photo), **unlocked** (animal photo,
habitat colour), **complete** (gold ring + tick).

#### Locks: proving where you are is the gate

Tapping a padlock raises a **sheet over the map**, not a separate screen — the zoo stays visible
behind it so the act reads as opening that enclosure rather than navigating away. The sheet
carries the big "go and stand next to a tree" instruction and the camera. A photo unlocks it, and
only then do the video and everything after become reachable.

Two things had to change for this to work, both worth knowing:

1. **The unlock had to persist.** The attest photo used to live in React state and only reach
   Firestore at badge time, so a student who photographed their spot and reloaded found the
   padlock back on. `onAttestPhoto` now writes `habitatPhotoUrl` and `unlockedAt` immediately,
   and the resume path loads them for **all** habitats rather than only completed ones.
2. ⚠️ **The badge write was assigning a whole `zooyard.{id}` object**, which replaces the map.
   Harmless while the photo was decorative; now that the photo IS the unlock, it would re-lock a
   habitat the student had earned. Converted to individual dotted fields — the same rule recorded
   for Evolve and ZooSnooz.

#### Layout

The zoo **is** the screen: `position:fixed; inset:0`, with the header floating over a gradient
scrim rather than sitting in a band above it. The scrim is `pointer-events:none` so a drag
started up there still swings the zoo; the name pill and points chip re-enable events on
themselves.

⚠️ There is a **card-grid fallback** if the model or model-viewer fails to load. It is not a
nicety: a 6MB GLB plus a WASM decoder is a lot to ask of a locked-down school device, and a
student who cannot render it still has to be able to pick a habitat.

### ZooYard — known gaps

⚠️ **It has never been run.** As of 2026-09-26 Firestore holds **one** ZooYard class (`A3BKK5`,
"TEST09", one student), zero completed habitats, zero finished sessions, and one pending Habitat
Hero submission. ⚠️ That emptiness is also what made the 2026-10-28 content rewrite and the
`giraffe` → `nura-diya` id change safe: there was no real student data to orphan. 🚫 An id change
will NOT be safe once a class has run. Everything above is built and unverified in the field. The two-minute watch in
particular needs a real class before it is trusted: it records nothing, so it is the easiest step
in the mode for a student to stand through without actually looking.

1. **The videos are still `videoUrl: null`** on every habitat, so every student hits "Video
   coming soon" on all eight. They have a clear job: each must set up the one
   quality that habitat is about, so a student knows what they are walking out to look for.
   That is the single highest-value missing asset.
   ⚠️ Do not confuse this with `ZOOYARD_HABITAT_THEME[x].videoBg` — those three files in
   `public/videos/` exist and are the ambient habitat backgrounds, a different thing. They are
   also heavy (savannah 3.5MB, bushland 2.8MB) for a school network with a class on it at once.
   ⚠️ They are also now **only used on the write-up screen**, since the habitat picker is the 3D
   model rather than a video-backed card list.
2. ✅ **DONE 2026-10-26 — outcomes, info sheet and Curriculum Alignment entry all exist.**
   `data/zooyardOutcomes.js`, `utils/zooyardInfoSheet.js`, `components/ZooYardOutcomesPanel.jsx`.

   ⚠️⚠️ **THE CLAIM IS OBSERVATION, DESIGNED SOLUTIONS AND CONSERVATION ACTION — NOT DATA.** The
   measurement step went on 2026-10-01, so ZooYard collects no quantitative data, runs no fair
   test and controls no variables. 🚫 Never map it to an outcome whose wording turns on
   collecting, graphing or interpreting data, however well the code seems to fit. This is stated
   above the outcome list in both the panel and the sheet so it cannot be skimmed past.

   ⚠️ **BOTH syllabuses are carried, and the switch is automatic.** Verified against the NSW
   curriculum site 2026-10-26: Science and Technology K–6 **(2017)** is current, schools plan
   during 2026, teach the **2024** syllabus **from 2027**, and 2017 is **withdrawn after December
   2028**. `zooyardOutcomesFor(stage)` picks by calendar year, so the panel and the sheet flip
   themselves on 1 January 2027. 🚫 **Do not delete the 2017 set before 2029** — a school still
   teaching it must be able to report against it. ⚠️ Stages 4–5 are Science 7–10 (2023), already
   current and still current in 2027, so they are identical in both sets and defined once.

   ⚠️⚠️ **THE 2024 SYLLABUS FITS ZOOYARD WORSE AT STAGE 2.** `ST2-SCI-01` (2024) is about the
   solar system and the effects of energy; `ST2-PQU-01` is fair tests, `ST2-DAT-01` is data,
   `ST2-DDT-02` is algorithms. That leaves **exactly one** honest Stage 2 outcome from 2027:
   `ST2-DDT-01`. 🚫 **Do not pad that list to make it look comparable.** Both surfaces carry a red
   note from 2027 saying a Stage 2 class is better served running ZooYard as a Design and
   Technology task.

   ⚠️ Where 2027 fits **better**: `ST3-SCI-01` ("uses evidence to explain how scientific knowledge
   can support sustainable practices") is the best match ZooYard has in either syllabus, and the
   `ST*-DDT-01` design outcomes give the build step a home at Stages 1–3 rather than Stage 1 alone.

   🚫 **The exclusion rule, enforced in both sets and covered by a test:** no `ST*-DAT-01` at any
   stage, and no `ST2-PQU-01` / `ST3-PQU-01`. ZooYard supports neither a data nor a fair-test
   claim.

   ⚠️ **Wording provenance differs by stage.** Stage 1 and Stage 2 of the **2024** set are
   **verbatim** from curriculum.nsw.edu.au. 🚫 Stage 3 (2024) and **all** 2017 wordings are
   paraphrases — Stage 3 was only reachable through NSW DoE secondary pages, and the 2017 set was
   inherited from the existing in-app lists. Both surfaces say so in a visible caution block.
   Someone needs to check each line against NESA before the mode is sold on its outcomes.

   ⚠️⚠️ **`ST2-5WT-T` in `CreateClassScreen.jsx` APPEARS NOT TO EXIST.** No source could be found
   for it on 2026-10-26; the nearest real code is `ST2-5LW-T`. It is **not** used in the ZooYard
   outcomes and was **not** changed in CreateClassScreen, because that is marks-facing content for
   other modes. Fix it there as its own change.

   ⚠️ Fixed at the same time: a ZooYard class was being offered the **day-zoo** Teacher Info
   Sheet, because the gate was on `cls.subject` and a ZooYard class still carries one (usually
   'science'). That sheet is built around exhibits, a zoo map and a route.

   ⚠️ The sheet's habitat table is generated from `ZOOYARD_ANIMALS`. 🚫 Do not hand-maintain a
   copy of the habitat list — that is the thing that goes stale and then gets handed to a school.
3. ~~**Stage 1 has no content.**~~ **CLOSED 2026-09-28** — all three animals now carry a stage 1
   writing prompt, so the silent fallback to Stage 4 wording is gone.
4. Three animals and **one MCQ each** is still thin next to Evolve's five chapters or Wildest
   Dreams' eight stops. The observe → measure → build → write flow lengthened each habitat
   considerably, so this is less pressing than it was.
4b. ✅ **MULTI-SESSION: the animal is now WHO IS LOGGED IN, not a permanent claim (2026-10-28).**
   ZooYard runs across several lessons on whatever tablet is free. Before this, a returning
   student saw their own animal crossed out as *"taken by a classmate"* and could not get back in
   without a teacher pressing Restore on them one at a time.

   The picker now shows progress (`Tiger — 5 of 8 done`) and tapping an in-use animal logs in and
   takes over the device claim. ⚠️ **ZooYard only** — `!isZooYardClass` in `StudentJoinScreen.jsx`
   is the whole behaviour change, and `sessionType` is already known before the picker renders.
   🚫 Do not extend it to ZooSnooz, Evolve or Wildest Dreams: they hold student video, are
   single-session, and none performs a claim-only write.

   ⚠️⚠️ **A DELIBERATE RELAXATION OF THE 2026-10-03 PROTECTION, deployed and verified live.**
   `isClaimOnlyWrite()` in `firestore.rules` permits a write whose `affectedKeys` are exactly
   `['deviceUid']` — an identity takeover, never an edit. 🚫 **Never add a data field to that
   `hasOnly` list**; it is the entire protection. The accepted trade: any child who can see the
   class code can log in as any animal.

   ⚠️ **Silent save failures had to go, and are now fatal to swallow.** Four ZooYard writes ended
   in a bare `console.warn`; there is no console on a tablet, so a student saw the badge and the
   points and lost both. Two children on one animal makes that reachable in NORMAL use — the
   second device owns the record and the first is refused. All four set `saveError`, shown on the
   badge screen **directly under the points**, because the points are the lie if the write failed.

   ⚠️ Caught before shipping: the log-in branch used `safeId` 24 lines above its `const` — a
   ReferenceError on every returning student, invisible to the build AND the lint. 🚫 Build green
   does not mean a new code path runs.

5. **Nothing persists a half-finished habitat.** `zyPhase` is local state, so a student who
   reloads after building but before writing returns to the map and re-enters that habitat from
   the video. Harmless today because a habitat is one sitting; it would matter the moment
   anything spans lessons.
6. **Teachers cannot see the dataset.** `habitatObservations` is written and nothing reads it.
   A staff-side view of readings across schools is the whole reason it is de-identified and flat.
7. ✅ **FIXED 2026-10-26 — ZooYard has its own writing vocabulary now.** The old note said five
   habitats scored harshly at Stage 5. Re-measuring found the picture had moved: **sea-lion and
   chimpanzee had come good on their own**, and the worst case was one the note never listed —
   **the tiger, at 1/5**.

   **The cause was the same one that bit the lion on 2026-10-22, for the third time.** ZooYard
   reuses the day-zoo animalIds but asks a different question: the day zoo asks what the animal is
   *doing*, ZooYard asks the student to explain why a change to their schoolyard *matters*. The
   shared lists are observable actions (walk, rest, eat, roar), so ecology answers matched nothing.
   The tiger is not in the per-animal chain at all, so it fell through to
   `calculateZzBehaviourScore` — the **ZooSnooz** scorer — to mark an answer about cover.

   `ZOOYARD_WORDS` in `scoring.js` holds one entry per habitat, keyed to that habitat's actual
   prompt, reached **only** when the caller passes `mode === 'zooyard'`. `ZooYardScreen.jsx` is the
   only caller that does.

   🚫 **Not fixed by widening the shared lists**, which is what the lion got. That was right there
   because the lion's two prompts do not overlap; here it would have moved day-zoo and ZooSnooz
   marks for eight animals at once.

   | Strong stage-5 answer | before | after |
   |---|---|---|
   | tiger | **1** | 5 |
   | gorilla | **2** | 5 |
   | blue-mountains-bushwalk | **2** | 5 |
   | koala, giraffe, sea-lion, chimpanzee | 5 | 5 |
   *(`giraffe` existed when this was measured; it became `nura-diya` on 2026-10-28.)*
   | rhino | 4 | 5 |

   ⚠️ **Checked that it discriminates, not just inflates** — every strong answer now maxes the
   behaviour sub-score, so quality tiers were scored on total points: tiger weak 33 / thin 53 /
   middle 80 / strong 93. Weak answers rise by at most one point and never above 3. ⚠️ Gorilla's
   middle and strong both land on 93, so the TOP of the range is flat — a property of the
   15-point scale, not these lists, and worth knowing before anyone reads a 93 as excellence.

   **Regression: 1875 non-ZooYard cases** (15 animals x 5 stages x 5 subjects x 5 texts, no mode
   flag) — zero changes.

   ⚠️ **Rewriting a habitat's `writingPromptByStage` means rewriting its `ZOOYARD_WORDS` entry**
   and scoring a real answer. 🚫 Reusing an animalId across modes silently inherits that animal's
   word lists — three modes have now been bitten by this.

8. **No teacher control over which habitats run.** See the warning on eight habitats above.

### Class details / GPS panel
`ClassDetailsScreen.jsx` gates the GPS toggle panel and the old daytime "Class Insights" (badge-array-based analytics) with `!isZY` — both are meaningless for ZooYard (no GPS check ever happens; badges live under `zooyard`, not the shared `badges` array). Stat cards get a ZooYard-specific branch: Students / Avg Points / Habitat Badges / Completed, reading `student.zooyard?.totalPoints`/`sessionCompleted`/`{animalId}.completed`. Note **Avg Points only reflects fully-submitted sessions** — `zooyard.totalPoints` is written once, at citizen science submission, not incrementally per animal, so an in-progress student shows 0 there even after earning badges.

---

## Evolve — Deep Reference

Evolve is a **Stage 6 (Year 11/12) twilight excursion** at Taronga Sydney, built to support the
mandatory Life Ready course. It is a reflection on leaving school, not a quiz mode.

**It is deliberately unlike every other mode: no points, no badges, no marks, no leaderboard,
no quizzes.** The writing is a memento the student keeps. Don't "improve" it by adding scoring.

### How a class becomes Evolve
`CreateClassScreen.jsx`: teacher picks location **"Taronga Sydney — Evolve (Stage 6)"**
(`value="evolve-sydney"`) → `sessionType: 'evolve'`, `subject: 'life-ready'`, `stage: 6` forced.
**Both the stage and subject pickers are hidden for Evolve** — it is Stage 6 by definition, and the
stage dropdown only ever offered Stages 1–5, so an Evolve class could never have been given the
right stage. Classes created before 2026-08-17 may carry the wrong stage (the `GAGA` test class is
Stage 4). Nothing in Evolve reads stage — the chapters are not stage-differentiated — so it is
cosmetic, but it shows wrong in staff analytics.

### The five chapters (`src/data/evolveAnimals.js`)
Each animal is a chapter in one narrative, and the metaphor is earned by the animal's real
behaviour, not decoration. The arc is **directional, not chronological** — forward (what I carry
with me), outward (what I owe), back down the path (advice to those still on it), home (who raised
me), onward (where I go):

| # | Animal | Chapter | Why |
|---|---|---|---|
| 1 | Kangaroo | Forward only | Physically cannot hop backwards |
| 2 | Koala | What I owe | Survival depends on human choices — **the pledge chapter** |
| 3 | Giraffe | The long view | Other animals watch giraffes for early warning — **the Advice Wall chapter** |
| 4 | Lion | Who I looked to | Cubs are raised by the whole pride and learn by watching |
| 5 | Tiger | The territory ahead | Marks and re-walks its territory until the ground answers to it |

The order follows the **walking route** through the zoo (~100m between each), not a timeline —
a student cannot reorder a zoo. That makes the arc directional rather than chronological:
forward, outward, back down the path, home, onward. It also puts lion immediately before
tiger, so the last two chapters run "no lion is raised by one animal" into "at two, a tiger
walks out alone". Do not reorder without walking the route.

`order` fixes the story sequence. Students unlock chapters by GPS in whatever order the zoo
allows, but `EVOLVE_STORY_ORDER` means **the film is always assembled in narrative order
regardless of filming order.** Capture order and story order are deliberately independent.

⚠️ **Kangaroo still has no coordinates.** The photo now exists (`/images/kangaroo.jpg`,
added 2026-08-13), but `latitude`/`longitude` are still `null` and it has no real map pin —
both need capturing on site (Australian Walkabout). Null coords mean that chapter unlocks
*without* a proximity check rather than becoming permanently unreachable.

Lion/tiger/giraffe/koala coordinates are lifted from `src/data/animals.js` so Evolve matches the
daytime map exactly.

### The map screen — a winding trail, not a list
The chapter list is drawn as a **route on a map**: a gold path winding down its own gutter with
a waypoint at each bend, solid behind you and dashed ahead (the standard cartographic
convention). Non-obvious bits, all load-bearing:

- **Each stop draws its own leg of the path**, entering and leaving at the horizontal centre of
  the gutter, so consecutive legs always join no matter how tall a card is. No measuring, no
  fixed row heights, no JS watching layout.
- Every path carries **`pathLength="1"`**, which normalises dash lengths and offsets to
  fractions of the leg. That is what lets the flow pulse and the draw-on-complete work at any
  card height.
- Waypoints are positioned as a **percentage of the gutter**, so the trail rescales on a phone
  (gutter 104px → 62px) with nothing to recompute.
- Each stop lights the path **through its own row** — half a leg above, half below — so two
  finished neighbours meet exactly on the row boundary and read as one continuous line with no
  extra work. Since chapters can be done in any order a lit run can stop mid-trail, so loose ends
  fade into the dashes; an island then reads as "I have been here" rather than a broken path, and
  the fade vanishes the moment a neighbour joins it.
- **The arrival runs in sequence** (2026-09-24): a bright head travels the leg, the line draws in
  behind it, and only on landing does the node pop and the tick appear. It used to run backwards —
  the node went gold on a 0.3s transition while the line took 1.1s to reach it. One `--ev-walk`
  variable on `.ev-trail` drives all of it so the parts cannot drift. The `ev-land` keyframe for
  the pop had been written when this was first built and never wired to anything.
- `justLit` is cleared ~1.7s after an arrival. Without that the just-drawn leg kept the `draw`
  flag forever and `{lit && !draw && <flow>}` left it as the one leg missing the shimmer.
- Finishing a chapter sets `justLit` to **that chapter's own index** — or to
  `EVOLVE_CHAPTERS.length`, lighting the leg to the film, if it was the last one outstanding.
  It used to be the *next* index, which only made sense while the walk was forced into order.
- Cards are a **fixed 146px** with the title clamped to two lines, so the five read as one set.

The palette is a **cool sky over a warm horizon** — deep indigo at the top through violet to
amber at the bottom, with the film's destination sitting in the horizon glow. An all-orange
twilight was tried first and reads as sepia, and leaves the gold accent nothing to sit against.
`evolveFilm.js`'s `drawBg()` mirrors this gradient so the film matches the map.

### Flow
`sessionType: 'evolve'` short-circuits in `App.jsx` to `EvolveScreen.jsx`, which sub-routes on
`evScreen` (`map | chapter | film`) in AppContext. Per chapter: **insight → watch → write →
record → preview**.

- **insight** is one big photo and one short idea, nothing else. The "what to look for" line
  deliberately lives on the next screen, where it is actually needed.
- **watch** is a 60-second dial. It replaced a typed "what did you see" step, which was asking
  students to write about the same animal twice. A quiet "Skip the timer" exists because thirty
  students on a schedule cannot always stand still for five minutes.
- **write** takes `chapter.minWords` (default `EVOLVE_MIN_WORDS`, 40).
- **Every chapter opens its writing step with a short first-person `writeLead`** set in the
  Taronga face — *I'm leaving · I will · I wish I'd known · I learned · I want* — which the
  student completes. The saved value includes the lead, so downstream reads a whole sentence
  rather than a fragment.
- `isPledge` (koala only) additionally uses a much lower `minWords`, labels the button
  "Make this my pledge", and shows the finished sentence back on the record screen to read
  into the lens. Watch it, write it, say it. The other four film prompts ask a *different*
  question than the writing did, so they deliberately do not recite the text back.

Student data lives at `classes/{code}/students/{id}` under `evolve`:
```js
evolve: {
  lion: { completed, observation, reflection, chapter, order, clipURL, updatedAt },
  kangaroo: {...}, tiger: {...}, giraffe: {...}, koala: {...},
  filmURL, sessionCompleted, completedAt,
}
```
Per-chapter writes use `updateDoc` with dotted keys — **not** `setDoc(...,{merge:true})`, which
would create a literal field named `"evolve.lion"`. Same trap as ZooYard and ZooSnooz.

⚠️ **Write individual dotted fields, never a whole `evolve.{id}` object.** Assigning the object
replaces the map and destroys `clipURL`, which the upload has already written by the time the
student can leave the chapter. This regressed once: it was masked while students could tap past
a still-uploading clip (the URL landed after the save), and only appeared when the upload gate
forced the save to happen last. Every chapter completed with its clip silently unreferenced.

On submit a keepsake record is written to `evolve_docs/{classCode}_{studentId}` holding the film
URL and every reflection. Nothing reads it yet — that's the souvenir-link/export surface.

### `src/utils/evolveFilm.js` — the stitching pipeline
See **Video & media pipeline** above — that section governs both ZooSnooz and Evolve and contains
every rule worth knowing. In short: a deliberate copy of ZooSnooz's pipeline, portrait 720×1280 at
2.5 Mbps, rAF-with-timer-watchdog draw loop, Screen Wake Lock held for the duration, and a
low-framerate warning so silent picture loss can't happen unnoticed again.

### Writing and filming steps
- **Every chapter opens with a `writeLead`** in the Taronga face that the student completes —
  *I'm leaving · I will · I wish I'd known · I learned · I want*. The lead is **saved with the
  response**, so the film, exports and the Advice Wall read a whole sentence, not a fragment.
  All five share one gold `.ev-write` panel that lights up when the response is valid.
- **`reflectionPrompt` may be a string or an array.** As an array, the first item renders bold and
  centred as the idea, and the rest as quieter paragraphs beneath. All five are arrays; they were
  split only at existing sentence boundaries, which is why the counts vary (2 or 3 parts).
- **`EVOLVE_MIN_WORDS` is 10** (was 40, then 12) — these are reflections, not essays. The counter shows
  `n / 10 words` while short and just `n words` once met, so a low floor doesn't read as the target
  and invite everyone to stop at exactly twelve. `chapter.minWords` can override per chapter.
- **The camera step leads with the personal ask, then `filmLink`** — "Then link it back to the
  lions: no lion is raised by one animal." An earlier version put a scripted opening line *first*;
  it was dropped because five students reciting the same sentence would be repetitive in a class
  screening.
- **Filming is portrait** — see the Video & media pipeline section.
- **The insight text is centred**, and **all student-facing Evolve copy avoids em dashes**
  (2026-08-20, Cameron's house style). Colons, semicolons or full stops instead. This covers
  `evolveAnimals.js`, `EvolveScreen.jsx`, the pledge sheet titles and the film's outro card in
  `evolveFilm.js`. Code comments were left alone.

### Upload gating, and what survives no reception

A student **cannot leave a chapter until its clip is fully in Storage** — the button reads
"Waiting for your clip…" and is disabled until the upload reports `done`. On failure they get
"Try saving again", which re-uploads the blob held in memory (no re-filming); there is
deliberately no skip.

**The writing no longer rides on that gate** (2026-09-17). It used to: `saveChapter` ran after the
upload, so with no signal the reflection sat in React state beside a blob in a ref and *neither*
was persisted. A reload, or a phone evicting a backgrounded tab, lost the student's writing as
well as their film. Now the reflection is kept in `localStorage` as they type (debounced, keyed
`evolveDrafts_{code}_{studentId}`) and pushed to Firestore when they leave the write step, and
restored from either on resume. `completed` still sits behind the clip gate.

⚠️ **The early write uses individual dotted fields only**, and its `setDoc` fallback relies on
deep-merge. Writing a whole `evolve.{id}` object replaces the map and destroys `clipURL` — that
regression has happened here before. Restoring also runs `stripLead`, because a stored reflection
already carries its lead but the textarea holds only the body.

**What is still fragile: the clip itself.** It lives in page memory only — there is no IndexedDB
and no retry-on-reconnect. It survives exactly as long as the tab does, which is why the failure
message says "safe as long as you keep this screen open" rather than the older, shorter, and
misleading "your recording is still here". Practical workaround for an excursion: a teacher
hotspot at the enclosure beats walking a student to wifi, because the app must stay on screen the
whole way. The real fixes, unbuilt: store clips on the device, and upload automatically when the
connection returns.

### Teacher view — deliberately just a table
Evolve has no points, badges or scores, so `ClassDetailsScreen` hides the stat cards **and**
Class Insights when `sessionType === 'evolve'` (`isEV`). What is left is one table: student,
pledge, film, and the same Restore/Delete actions as every other mode. Do not add stat cards
back — there is nothing numeric to report.

- **Pledge → View** opens all five reflections with the pledge highlighted, not just the pledge.
  Showing only the pledge would leave the other four pieces of writing unreachable.
- **Film → Watch** plays the stitched film in a portrait player, with an open-in-new-tab link.

### The stitch screen (`BuildingFilm` in `EvolveScreen.jsx`)
The film takes ~45s to build. The screen is centred in the viewport and reuses the **same dial as
the 60-second watch screen** — by then a student has watched that circle fill five times and it
already means "wait here, this is part of it". `buildEvolveFilm` has always passed a chapter index
as `onProgress`'s second argument; it now lights the five chapter titles one at a time from it.
`filmChapters` must match the stitcher's internal `clips` filter or the checklist names the wrong
chapter. The glow breathes because the percentage sits still for seconds at a time while a clip
plays through in real time, and a frozen number reads as a crashed app.

### Certificates (`src/utils/evolveCertificates.js`)
`openEvolveCertificates(cls, students)` builds a self-contained HTML document, opens it in a new
tab from a blob URL, and lets the teacher print it or save it as a PDF — the same pattern as
`teacherInfoSheet.js`. **No PDF library.** One landscape A4 certificate per page, so a sheet can
be handed to a student or pinned up; pass a single-item array to print just one (that is what
the per-student buttons do).

`students` is `[{ name, reflections }]`, where `reflections` is `{ [chapterId]: 'full text
including its lead' }`.

**It carries all five chapters, each under its own sentence starter** (rewritten 2026-08-23). It
used to print only the koala pledge, so every certificate read "I will" and threw away four fifths
of what the student wrote. The starters differ per animal — "I'm taking with me", "I will", "I wish
I'd known", "I was shaped by", "I want" — and the certificate shows all of them in walking order.

⚠️ **A stored reflection already carries its lead.** `EvolveScreen` saves `${writeLead} ${body}`,
and the certificate prints the lead itself in gold — so printing the reflection raw said it twice
("I will / I will plant something…"). That shipped in every certificate ever printed before
2026-08-23. `stripLead` removes it, falls back to the original if stripping would leave nothing,
and is `\b`-anchored so "I willow trees matter" is not mangled. **Anything else that renders a
reflection next to its lead needs the same treatment.**

Two columns, because a single column across 262mm gives unreadable line lengths. The lead runs
**inline** with the writing so it reads as the student wrote it, not as a label above a quote.
Checked against deliberately long reflections: five chapters plus the signature block fit one
landscape A4 with room to spare.

Renamed from `evolvePledgeSheet.js` / `openEvolvePledgeSheet` when it stopped being pledge-only.

Printed on warm cream rather than Evolve's twilight palette on purpose: a dark page eats toner,
school printers make a mess of it, and browsers strip backgrounds by default. The one dark
element is the seal, because the Taronga logo is a white lockup that vanishes on cream.

Students are attributed by their **animal alias** — Evolve stores no real names.

### Souvenir route — the NFC link (built 2026-08-20)

`?doc=ev_{classCode}_{studentId}_{token}` → `DocumentaryViewer.jsx`, which reads
`evolve_docs/{classCode}_{studentId}` and renders the student's film plus all five reflections in
Evolve's twilight palette. About **58 characters**.

**Why not just put the Storage URL on the tag** (the way ZooSnooz tags do):

1. A Firebase download URL is **~200 characters and does not fit an NTAG213** (144 bytes), the
   cheap sticker most people buy. NTAG215/216 fit. This alone may explain past failed writes.
2. It is **frozen to one file and one access token**. Re-stitch the film, move it, or revoke the
   token and every tag already handed out is dead. The souvenir link resolves through Firestore,
   so the tag survives the file underneath changing.
3. It drops the visitor into a raw video file rather than a page Taronga controls.

**The token is what makes shortening safe.** Without it the URL is trivially guessable — six
character class codes and aliases from a short list — so anyone holding one tag could walk a whole
cohort's films and reflections. 8 base36 chars (~41 bits) from `crypto.getRandomValues`, generated
in `EvolveScreen.jsx`'s `submitFilm`. **Re-submitting reuses the existing token** so tags already
written stay valid, and the viewer **refuses a doc with no token at all**.

`parseDocCode` takes the class code from the **left** and the token from the **right**, because
`safeStudentId` only strips `\ / # . $ [ ]` — it leaves underscores and spaces, so a "Sugar_Glider"
alias would break a naive `split('_')`.

`SOUVENIR_HOST` in `EvolveFilmsTab` is **hard-coded to `https://tarongatracka.com.au`**, not
`window.location.origin`. Staff browsing the portal from localhost would otherwise copy a localhost
link onto a physical tag handed to a student — unfixable afterwards. If the domain ever moves, that
line moves with it, and tags already written keep pointing at the old address regardless.

Existing docs were backfilled by `zz-evolve-tokens.mjs` (untracked, repo root). It skips docs that
already have a token, so it is safe to re-run and never invalidates a written tag.

### ⚠️ The URL sync will strip `?doc=` if you let it

`AppContext.jsx`'s screen-sync effect writes `screenToPath(currentScreen)` — a **bare path with no
query string**. Without a guard it rewrites `/?doc=ev_…` to `/map` on first render. **The page still
renders**, because `docViewCode` is already in memory, so this looks completely fine and is not: a
reload, bookmark, back button or shared link then lands on "Code not found".

For an NFC tag that is the entire point lost — a student taps it, and taps it again a year later.
The effect now returns early while `docViewCode` is set, with `docViewCode` in its dependency array
so dismissing the souvenir hands the URL back to the normal sync.

**Any future work touching that effect must preserve this.** Test by opening a souvenir link and
**reloading the page**, not just by looking at it.

### Writing tags from the app — parked until devices are on hand (2026-08-20)

Today the workflow is: copy the souvenir link from the staff portal, paste into **NFC Tools**,
write the tag. Web NFC (`NDEFReader.write()`) could remove that middle step and write the tag
straight from the portal. **Parked, not rejected** — Cameron wants to test on the real devices
first. Now a small job, because the link is already short and stable.

**The devices will be Oppo phones**, i.e. Android, so this is possible in principle. iOS is a hard
no and always will be: Safari has no Web NFC, and Apple restricts tag writing to native apps via
Core NFC, which is why NFC Tools exists as an app at all.

Three things must be true, only one of which is genuinely unknown:

1. **The phone has NFC hardware.** The real unknown. Many budget Oppo **A-series** models omit NFC
   entirely; **Reno** and **Find** series generally have it, and it can vary by region for the same
   model number. **If those phones already write tags with NFC Tools, this is settled** — the
   hardware is there.
2. **Staff use Chrome.** Web NFC is Chrome-for-Android only. Oppo's built-in browser is
   Chromium-based but does not reliably ship the API; Firefox for Android does not support it.
3. **Android 8+.** Any Oppo in service passes this.

Do not assume a school-managed device will allow it — DoE devices already block geolocation, which
is the entire reason ZooYard exists.

**Start here when the devices arrive:** add a feature-detect line to the Evolve tab
(`'NDEFReader' in window`) reading "Tap-to-write available on this device" or "Not available — use
Copy link and NFC Tools". Opening the portal on one Oppo then answers the question in seconds, and
it is worth keeping permanently so staff are not hunting for a button that cannot appear on their
device.

Then: feature-detected write button, Copy link staying as the fallback. `makeReadOnly()` can lock a
tag so a student cannot overwrite their own — permanent, so it would need a confirm.

### Advice Wall (`evolveAdvice`) — data only, no UI yet
The giraffe chapter's reflection is also written to `evolveAdvice` with
`{ classCode, chapterId, advice, cohortYear, status:'pending', submittedAt }`.
**Attributed by cohort year, never by student name** — it is written by 17-year-olds and intended
for 12-year-olds. Staff moderation and the wall itself are not built yet. Because Wildly shares
this Firestore project, one collection can serve both products.

---

## Wildest Dreams — Deep Reference

A **video-first** mode for diverse learners, particularly school support units. Built 2026-09-07
onwards under a strict additive-only brief: nothing about any existing mode was to change.

**It is deliberately unlike every other mode: no quiz, no score, no marks, no badges, no
leaderboard, no timers, and no required writing OR speech.** The film is the whole output. Do not
"improve" it by adding scoring — that is the entire point of it.

### Where it lives
Everything is under `src/modes/wildest-dreams/` — the only mode not in `src/screens/`:

```
src/modes/wildest-dreams/
├── index.jsx              # sub-router: welcome | stops | watch | choose | film | building | done | leaving
├── content.js             # EVERY string, stop, prompt, soundboard item, outcome. Edit ONLY this for content.
├── film.js                # its own stitcher (a copy of evolveFilm.js, adapted)
├── speech.js              # recorded-clip + speechSynthesis layer — see "Audio & speech"
├── infoSheet.js           # teacher information sheet (house printable pattern)
├── wildestDreams.css      # every selector prefixed .wd-*, scoped under .wd-root
└── components/            # Shell, BigChoice, Soundboard, Recorder, OutcomesPanel
```

Plus `public/voice/*.m4a` (22 clips) and `scripts/generate-wd-voice.sh`.

### The four files outside the mode that were touched
Additive registration only. Every existing mode behaves identically.

| File | Change |
|---|---|
| `App.jsx` | `if (sessionType === 'wildest-dreams') return <WildestDreamsScreen />;` |
| `CreateClassScreen.jsx` | `isWildest` flag, a location option, `subject: null`, and its own outcomes panel |
| `CurriculumAlignmentScreen.jsx` | a **Programs** sidebar group rendering `OutcomesPanel` |
| `ClassDetailsScreen.jsx` | (Evolve notification button — unrelated, same session) |
| `storage.rules` | additive `wildestDreams/` block |

`CurriculumAlignmentScreen` keeps `subjectId` as a real subject always and tracks the program in a
separate `programId`, so every existing lookup on that screen is untouched.

### How a class becomes Wildest Dreams
`CreateClassScreen.jsx`: location **"Taronga Sydney — Wildest Dreams"**
(`value="wildest-dreams-sydney"`) → `sessionType: 'wildest-dreams'`, `subject: null`, subject
picker hidden. **The stage picker stays visible** (Stages 1–5) and drives the outcomes shown.

### The flow
Welcome → pick an animal → Watch → Choose → Film → Keep/Record again → next animal → Make my film.
Screen state is **local to `index.jsx`**, not AppContext — nothing outside the mode needs it, which
is why AppContext required no change.

Eight stops, all in `WD_STOPS`: koala, kangaroo, giraffe, chimpanzee, lion, gorilla, rhino, tiger.
**No GPS and no proximity check** — a support unit moves as a group and a student must never be
blocked from filming because a signal put them 30m away. Any order, any of them skippable.

**Animal sounds** are real recordings (`/images/sound-{id}.mp3`) played from the Watch screen.
Kangaroo and rhino have no file, so the button is **hidden** for them rather than shown doing
nothing. A button that plays nothing teaches a student the button is broken.

### Student data
`classes/{code}/students/{id}`, field `wildestDreams`:
```js
wildestDreams: {
  koala: { clipURL, caption, filmedAt },
  ...,
  filmURL, completedAt,
}
```
Per-stop writes use `updateDoc` with dotted keys, with a `setDoc` merge fallback for the first
write — same Firestore dotted-key trap as ZooSnooz/ZooYard/Evolve.
Storage: `wildestDreams/{code}/{sid}/{stopId}.{ext}` and `.../film.{ext}`.

### Accessibility decisions that are load-bearing
Every one of these is a fix for something real. Do not undo them casually.

- **72px minimum targets**, one idea per screen, no timers anywhere, everything skippable.
- **Focus moves to the heading on every screen change** (`tabIndex={-1}`, programmatic so
  `:focus-visible` does not fire). Without it a screen reader user is dumped to the top of the
  document and a switch user's scan restarts — the classic SPA accessibility bug.
- **Selection is never colour-only.** Soundboard toggles carry a tick (WCAG 1.4.1).
- **`aria-pressed` only on real toggles.** The focus prompts navigate immediately, so the state
  could never be observed; they are plain buttons.
- **Progress dots count animals FILMED, not list position.** They used to count position, so
  filming the last animal first lit every dot and announced "Stop 8 of 8" — telling a student they
  had finished after one. The animal in progress is a ring, so "doing" never reads as "done".
- **The soundboard sits directly under Start recording, at full strength.** It was a quiet link
  below the camera, flip control and skip — the students the mode exists for had to scroll past
  the speaking-student interface to reach the part built for them.
- **Up to `WD_MAX_SOUNDS` (3) soundboard words per clip**, combined with the focus choice rather
  than replacing it.
- **Errors are spoken**, and leaving uses an in-page screen rather than `window.confirm`.

### Outcomes (`WD_OUTCOMES` in content.js)
Two NESA facts, both checked against the syllabus rather than assumed, and both of which look like
bugs if you do not know them:

1. **NSW Science Life Skills outcomes exist for Years 7–10 ONLY.** There are none for K–6 —
   primary students in support units work towards the ordinary Science and Technology K–6 outcomes
   with adjustments. Stages 1–3 therefore carry the K–6 codes with a note saying so.
   **Do not "complete the set" by inventing ST\*LS codes; they do not exist.**
2. **The Years 7–10 Life Skills outcomes are ONE set spanning Stage 4 and Stage 5**, not two.
   Stage 5 is aliased off Stage 4 in code so they cannot drift, and the UI states it.

Surfaced on Create Class and on Curriculum Alignment → Programs → Wildest Dreams. Both use a
**separate panel**, not the four-subject layout, because that layout carries "minimum words",
"points per observation" and a marking rubric — none of which exist here.

### Known gaps / next pieces
- **Emoji are not a symbol system.** 🔎 for "What I notice" means *search* to most people and
  nothing to a student on PODD, PCS/Boardmaker, Compic or Widgit, and renders differently per OS.
  **This is the biggest remaining accessibility barrier.** Needs a decision on which symbol set
  the schools actually use before it can be built.
- **No first-then structure within a stop, and no transition warning.**
- **The film says "A film by Quoll"** — `studentName` is the join-screen alias. Evolve does that
  deliberately for privacy of reflections; here the student's face is already in every clip, so
  the anonymity buys nothing and costs the personalisation. Left as-is on privacy grounds
  (decision 2026-09-11).
- **The film has no captions of what the student says** — it captions the chosen prompt only, so a
  Deaf viewer at a class screening gets the label, not the content.
- ~~**No souvenir route.**~~ ✅ **BUILT 2026-10-02.** `?doc=wd_{classCode}_{studentId}_{token}`
  resolves through `wildestDreams_docs/{classCode}_{studentId}`, the same shape and trust model
  as Evolve's. The done screen now shows the link in plain text plus a copy button.
  ⚠️ **"Save my film" alone was never enough** — it downloads to a borrowed school tablet that
  gets wiped. The link is what a student, teacher or parent can actually keep.
  ⚠️ The token is reused if one already exists: re-making a film must never invalidate a link
  already handed out.
- ✅ **TEACHERS CAN SEE THE FILMS (2026-11-12).** `ClassDetailsScreen` has a Wildest Dreams table
  (Student · Clips · Film · Actions) and a film modal, gated on `isWD`. Until then **nothing on
  the teacher or staff side read `wildestDreams` at all** — a mode that is entirely video had no
  screen anywhere that could play one.
  ⚠️ It is a **deliberate copy** of the Evolve table and modal, in this mode's green rather than
  Evolve's gold. 🚫 Do not refactor the two into one shared component: same reasoning as the three
  stitchers and the two parent letters.
  ⚠️ **No stat cards and nothing numeric**, the same as Evolve — there are no points, scores or
  marks to total. "Clips: 3 of 8" is what is AVAILABLE, not a target; every stop is skippable by
  design, so a student who filmed three has not failed at anything.
  ⚠️ The modal shows each clip with **the student's own caption** above it. For a student with
  little or no speech that caption may be the only language attached to their work.
  ⚠️ It also surfaces the **keepsake link**, which is the thing teachers get asked for: the
  student sees it once, on a borrowed tablet that gets wiped. 🚫 Only rendered when
  `souvenirToken` exists — a film made before 2026-10-02 has none, and a fabricated link sends a
  family to "Code not found".
  ⚠️ `clipURL` and `filmURL` are storage **paths**; `<SignedVideo>` / `<SignedLink>` mint them.
  🚫 Never render one of those values directly.
  **Still missing:** no **staff portal** view (`AdminDashboardScreen` has a `wildest` analytics
  view but no films tab like `EvolveFilmsTab`). ⚠️ And the teacher table is **unverified in a
  browser** — it needs a signed-in teacher who owns a Wildest Dreams class. The only one with any
  media is `TTKUQ7` (student `Wallaby`, one lion clip, no film), so the Watch column has never
  been exercised against a real film.
- **No still-photo alternative** for a student who will not tolerate video.
- **No recording length limit** — an eight-minute clip is a slow upload on zoo wifi.

---

## Assessment Ideas & AT Notifications

`AssessmentIdeasScreen.jsx` (screen: `assessmentIdeas`, launched from `teacherDashboard`) gives teachers two things per subject/stage: **in-app evidence** (what Tracka already captures — quiz + observation) and **post-visit tasks** — a curated bank of 20 hand-written tasks (5 per subject × 4 subjects: science, maths, english, pdhpe) defined in `POST_TASKS` inside the screen file.

Each task in `POST_TASKS` carries:
- `title`, `stages`, `format`, `desc`, `appLink` — the task card shown in the UI
- `steps` — 4–6 numbered "What You Need To Do" instructions, student-facing, unique per task
- `criteria` — 3 task-specific assessment criteria
- `marking` — 5 grade descriptors (A–E) unique to the task
- `resources` — a resources list unique to the task

**`assessmentTaskNotification.js`** (`openAssessmentTaskNotification(subject, stage, taskType, taskData)`) generates a printable, branded HTML document opened in a new tab (blob URL, same pattern as `teacherInfoSheet.js` and `TeacherGuideScreen.jsx`'s PDF export).

- `taskType: 'in-excursion'` → generic per-subject quiz+observation document (Part A quiz / Part B written, using `CRITERIA`/`MARKING_IN_EXCURSION`/`IN_EXCURSION_DESC` lookup tables).
- `taskType: 'post-visit'` → **unique document per task**, built entirely from `taskData` (the specific `POST_TASKS` entry): task description, "What You Need To Do" steps, task-specific criteria, and a single A–E marking table out of 25 marks — **no quiz/Part A structure at all**, since post-visit tasks aren't quiz-based.

**Gotcha:** these are two structurally different documents (excursion = two-part quiz+written; post-visit = single task, single mark scheme). Don't assume they share a template beyond the shared header/footer/declaration/feedback sections.

---

## Pre/Post-Visit Lessons — Canva Embed Links (replaced the old in-app slide decks, 2026-07-19)

The old 32 in-app slide decks (`src/data/slideDecks.js` + `SlidePlayer.jsx`) were **removed entirely**. Cameron builds the actual lesson content himself in Canva; the app now just stores and surfaces Canva share links.

- **Firestore collection**: `prePostLinks/{subject}_{stage}_{timing}` (e.g. `science_4_pre`) — fields: `subject`, `stage`, `timing` (`'pre'|'post'`), `title`, `description`, `canvaUrl`, `updatedAt`. Rules are open read/write (`firestore.rules`) since the staff portal is code-based with no Firebase Auth, same pattern as other staff-managed collections.
- **Admin side**: `PrePostLinksTab` in `AdminDashboardScreen.jsx` (now **Manage → Pre/Post Lessons**). One row per NSW stage (2–5) × subject tab, each row has Pre-Visit / Post-Visit mini-forms (title, description, Canva URL, Save). Saving with a blank URL deletes the Firestore doc — that's the mechanism that hides a subject/stage from teachers.
- **Teacher side**: `ResourceHubScreen.jsx` fetches `prePostLinks` on mount and only renders cards for docs that have a non-empty `canvaUrl` — teachers never see a subject/stage until Cameron has saved a link for it. Filter pills (When/KLA/Stage) are derived from whatever lessons actually exist, not a fixed list.
- **Presenting**: clicking a card opens `CanvaEmbedPlayer` (bottom of `ResourceHubScreen.jsx`), a full-screen overlay with an `<iframe>`. `toCanvaEmbedUrl()` in `src/data/subjectMeta.js` appends `?embed` (or `&embed`) to the saved Canva share link if not already present — Canva's iframe embed requires that param. There's also an "Open in Canva ↗" link in the overlay header as a fallback.
- **Shared metadata**: `src/data/subjectMeta.js` holds `SUBJ_META` (subject colors/labels), `STAGES`, `prePostDocId()`, `toCanvaEmbedUrl()`, and `IMAGE_LIBRARY` (curated list of existing `public/images/*` photos, grouped by category) — imported by both the admin tab and the Resource Hub so subject styling stays consistent.
- **Card image picker**: each Pre/Post entry in the admin tab has an optional `image` field (stored on the `prePostLinks` doc) chosen from `IMAGE_LIBRARY` via a thumbnail grid picker (no upload — just existing on-file assets). If set, `LessonCard` in `ResourceHubScreen.jsx` renders it as the card's background photo instead of the plain subject-color gradient. To add a new pickable image, just add an entry to `IMAGE_LIBRARY` in `subjectMeta.js` pointing at a file already in `public/images/`.
- **`IMAGE_LIBRARY` has 3 categories**: "Mission Animals" (the app's own `/images/{animalId}.jpg` assets, also used by missions elsewhere), "More Zoo Animals (stock)" (10 supplementary species not tied to any mission — elephant, meerkat, snow leopard, red panda, Tasmanian devil, echidna, wombat, platypus, Komodo dragon, Galápagos tortoise — sourced from Wikimedia Commons under CC licenses, files named `stock-*.jpg`, attribution in `public/images/STOCK_CREDITS.md`), and "Zoo & Habitat" (location/map shots). Real official Taronga Zoo photography wasn't used for the stock set since those are copyrighted zoo assets, not freely licensed — Wikimedia Commons CC-licensed wildlife photos were used instead as the closest safe substitute. If Cameron gets actual licensed Taronga photos later, they can just be dropped into `public/images/` and added to `IMAGE_LIBRARY` the same way.
- **`generate-pptx.py` / `public/resources/pptx/`** are untouched leftovers from the old deck system — not wired into anything in-app anymore, left as-is (out of scope for this change, ask before touching).

### PPTX export — `scripts/generate-pptx.py` — STALE, diverged from the in-app decks
This Python script builds the 32 downloadable PowerPoint files in `public/resources/pptx/`. It has its **own independent, older copy** of the content (`CONTENT` dict in the script, not sourced from `slideDecks.js`). It predates the discussion-slide/mini-overview/reflection-activity rework above — it still uses the old project-brief `action` field, has no `app-preview` or proper `discussion` slide, and its brain breaks/content are the earlier, less-refined versions. **Do not assume it matches the in-app experience.** Bringing it into parity is a full rewrite of comparable size to the in-app rework — this was deferred by explicit user decision (2026-07-19); ask before investing in it. To regenerate after any future edits: `python3 scripts/generate-pptx.py` (writes into `public/resources/pptx/`, needs a rebuild + deploy to go live).

---

## Weekly Mentor Report Automation

Cameron gets a weekly dot-point progress email summarising the week's Taronga Tracka work, for his own review and to copy-paste to his mentor.

- **Cloud Function**: `sendMentorReport` in `functions/index.js` — accepts `{ token, subject, report }`, sends via Resend to `ctr2560@gmail.com` only (no DET/mentor address — those were tried and abandoned, see below). `buildMentorReportHtml()` wraps the plain-text report in a branded template with the Taronga logo (right-aligned, 72px) in the header banner and a "For the Wild" lockup in the footer banner, opens with "Hi Paul,", and uses `bgcolor` attributes + `color-scheme`/`supported-color-schemes` meta tags to survive Outlook's dark-mode colour remapping when pasted. No automation-disclosure footer — the whole email is designed to be select-all-copied straight into a new email to his mentor.
- **Where it actually runs**: **locally on Cameron's Mac**, not in the cloud. `~/.taronga-mentor-report/generate-and-send.sh` does `git log --since="7 days ago"` on the repo, invokes `claude -p` (headless mode, `--allowedTools`, `--dangerously-skip-permissions`) to turn the commit log into non-technical dot points, then POSTs to the Cloud Function. Scheduled via a macOS `launchd` job at `~/Library/LaunchAgents/com.tarongatracka.mentorreport.plist`, firing **Friday 7:30am** local time. Logs to `~/.taronga-mentor-report/last-run.log`.
- **Why not a cloud routine**: the first attempt used a claude.ai scheduled routine (RemoteTrigger), but the cloud sandbox couldn't make any outbound network call at all (not even to the Firebase function directly) — every scheduled/manual test fired the agent but zero requests ever reached Resend. Moved to local `launchd` + headless `claude -p`, which has full network access since it runs on Cameron's own machine already trusted for `git push` etc. **Caveat**: only fires if the Mac is on and awake at 7:30am Friday — it does not queue/catch up if missed.
- **Manual run**: `bash ~/.taronga-mentor-report/generate-and-send.sh` — same script the scheduled job uses, so a manual run and the Friday run always produce identical results. Also runnable via the `/mentor-report` slash command (`~/.claude/commands/mentor-report.md`, installed at user level so it works regardless of launch directory).
- **DET email history**: originally sent to `cameron.rodgers3@det.nsw.edu.au` and CC'd `pmaguire@zoo.nsw.gov.au` directly. Resend reported "delivered" but nothing arrived — a strict education/government mail gateway silently accepting-then-dropping mail from an unfamiliar sending domain is the likely cause. Abandoned in favour of Gmail-only + manual copy-paste.

---

## Key Screens

### Student flow
`home` → `schoolEntry` (choose Student or Teacher) → `studentJoin` (enter code + pick alias) → `studentLoading` (transient, fetches class data) → `map` → `animal` → `observation` → `badge` → `collection` → `submissionComplete`

### ZooSnooz flow
`home` → `studentJoin` (same join screen, `sessionType='zoosnooz'`) → `studentLoading` → `zoosnooz` (internal sub-router via `zzScreen` state)

ZooSnooz internal screens (`zzScreen` values): `map` → `animal` (phases: insight → interaction → mcq → observation → video → preview) → `badge` → `collection` → `stitch`

### Teacher flow
`teacherLogin` → `teacherDashboard` → `createClass` / `classDetails` / `resourceHub` / `curriculumAlignment` / `teacherGuide` / `teacherMap` / `excursionPlan` / `deviceBooking` / `accessibility` / `conservationGallery`

### Staff (admin) flow
`adminLogin` → `adminDashboard` (tabs: Overview, Classes, Challenges, Feedback, Bookings)

### Public flow
`publicEntry` (enter alias, no class code) → `publicAnimal` / `publicMission` / `publicLeaderboard`

---

## All Screens Reference

| Screen | File | Purpose |
|---|---|---|
| `home` | `HomeScreen.jsx` | Video hero, role buttons, "For the Wild" lockup |
| `schoolEntry` | `SchoolEntryScreen.jsx` | Choice card: Student Join vs Teacher Portal |
| `studentJoin` | `StudentJoinScreen.jsx` | Enter class code + pick animal alias |
| `studentLoading` | `StudentLoadingScreen.jsx` | Transient — fetches class, auto-advances to map/zoosnooz |
| `map` | `MapScreen.jsx` | GPS animal map; animals unlock when nearby; exports `ANIMAL_MAP_POSITIONS` |
| `animal` | `AnimalScreen.jsx` | Dispatches to per-animal mission JSX or default quiz flow |
| `observation` | `ObservationScreen.jsx` | Free-text observation with stage scaffold, chips, bullets, min-word check |
| `badge` | `BadgeScreen.jsx` | Badge earned screen; shows obs score bars per subject domain |
| `collection` | `CollectionScreen.jsx` | All found animals + badges + total points + live class ladder; triggers `completeActivity` |
| `submissionComplete` | `SubmissionCompleteScreen.jsx` | Confetti screen; shows `StudentFeedbackModal` after 600ms |
| `zoosnooz` | `ZooSnoozScreen.jsx` | Entire ZooSnooz night experience (~2500 lines) |
| `zooyard` | `ZooYardScreen.jsx` | Entire ZooYard self-attest school experience — see ZooYard Deep Reference |
| `evolve` | `EvolveScreen.jsx` | Entire Evolve Stage 6 twilight experience — see Evolve Deep Reference. ⚠️ **The viewfinder is a canvas**, see the 12-16 → 12-18 section |
| `preTest` | `PreTestScreen.jsx` | Five concept questions before the zoo. ⚠️ **Tracka Trek only**, and it gets that for free — `App.jsx` short-circuits every other programme by `sessionType` *before* the screen switch. 🚫 Do not also gate it inside ZooSnooz or Evolve |
| `documentaryViewer` | `DocumentaryViewer.jsx` | NFC souvenir card; triggered by `docViewCode` in AppContext |
| `teacherLogin` | `TeacherLoginScreen.jsx` | Magic link email entry |
| `teacherDashboard` | `TeacherDashboardScreen.jsx` | Hero, class cards, plan panel, Wildly panel, school points. ⚠️ Carries the `data-tour` anchors the tutorial spotlights |
| `createClass` | `CreateClassScreen.jsx` | Create class form, three numbered steps; **photo-led programme cards, not a dropdown** (see the top section); sets stage, subject, session type, access code |
| `classDetails` | `ClassDetailsScreen.jsx` | Per-class analytics, student list, RadarSVG, ZooSnooz data and the **Build the film** button, ZooYard citizen science moderation, info sheet |
| `teacherGuide` | `TeacherGuideScreen.jsx` | Timeline checklist, 4 phases, tap-to-tick, localStorage progress |
| `assessmentIdeas` | `AssessmentIdeasScreen.jsx` | In-app evidence + 20 post-visit tasks per subject; generates unique printable AT Notification docs |
| `teacherMap` | `TeacherMapScreen.jsx` | Zoo map with student pins, zoom in/out, starts at 0.8 scale |
| `curriculumAlignment` | `CurriculumAlignmentScreen.jsx` | NSW outcomes, exhibit flip cards, by subject/stage |
| `resourceHub` | `ResourceHubScreen.jsx` | Canva-embedded pre/post-visit lessons (admin-managed via `prePostLinks`) + downloadable static resource list |
| `excursionPlan` | `ExcursionPlanScreen.jsx` | 9 flip-tile planning checklist with real links |
| `deviceBooking` | `DeviceBookingScreen.jsx` | Teacher-facing device calendar wrapper |
| `accessibility` | `AccessibilityScreen.jsx` | 6-need accessibility guide, pre-visit checklist, PDF downloads |
| `conservationGallery` | `ConservationGalleryScreen.jsx` | Polaroid masonry wall of approved submissions |
| `adminLogin` | `AdminLoginScreen.jsx` | Staff access code entry |
| `adminDashboard` | `AdminDashboardScreen.jsx` | Staff portal — six tabs, see Staff portal tab structure |
| `adminClassView` | `AdminClassViewScreen.jsx` | Staff view of a specific class's detail |
| `publicEntry` | `PublicEntryScreen.jsx` | Public mode entry — alias only, no class code; sets `appMode='public'` |
| `publicAnimal` | `PublicAnimalScreen.jsx` | Public animal info card |
| `publicMission` | `PublicMissionScreen.jsx` | Public observation mission |
| `publicLeaderboard` | `PublicLeaderboardScreen.jsx` | Leaderboard across all classes |
| `comingSoon` | `ComingSoonScreen.jsx` | Placeholder for upcoming features |

---

## All Components Reference

**Added 2026-08-27/31:** `PhotoCapture.jsx` (live camera with file-picker fallback — see ZooYard),
`ClassLadder.jsx` (live class ladder on the badge collection screen: top three plus the student's
own row, animal aliases only, localStorage-cached so it survives no reception).


| Component | File | Purpose |
|---|---|---|
| `DeviceBookingCalendar` | `DeviceBookingCalendar.jsx` | Shared device calendar; `mode='teacher'\|'staff'` |
| `LegalModal` | `LegalModal.jsx` | Privacy Policy + Terms modal with full Australian Privacy Act text |
| `MathsCalculator` | `MathsCalculator.jsx` | Accessible on-screen calculator shown during maths subject sessions |
| `StudentFeedbackModal` | `StudentFeedbackModal.jsx` | Post-session student feedback modal (shown after submit + after ZooSnooz) |
| `StudentGuide` | `StudentGuide.jsx` | Floating "Dr. Cam" character chat bubble shown on map and observation screens |
| `TeacherHelpBot` | `TeacherHelpBot.jsx` | Keyword-matched FAQ bot shown in teacher dashboard; 26 pre-written answers (**first match wins — order is behaviour**), and the **Show me around this page** button that replays the tour |
| `TeacherTutorial` | `TeacherTutorial.jsx` | First-login tour that **spotlights the real dashboard**. ⚠️ Screenshots since deleted — see the 11-13 → 11-15 section |
| `TutorialOverlay` | `TutorialOverlay.jsx` | Student-side "Dr. Cam" guided tour of the map screen (character image + callouts) |
| `CountdownRing` | `CountdownRing.jsx` | ⚠️ **The one countdown, used everywhere a student watches time run down.** It replaced four hand-rolled timers that looked like four different products. 🚫 Do not hand-roll a fifth — import this |
| `ErrorBoundary` | `ErrorBoundary.jsx` | ⚠️⚠️ **Without this, a crash looks like a koala video.** The splash lives outside `#root` and is only ever hidden by JS, so an unmounted tree left the user staring at a full-screen animal video with no message. It hides the splash and **shows the real error**. 🚫 Never replace that with "Something went wrong" |
| `SignedVideo` / `SignedImage` / `SignedLink` | `SignedMedia.jsx` | Drop-in replacements for `<video src>`, `<img src>` and a download link that swap a stored permanent URL for a short-lived signed one. ⚠️ Components, not a hook, on purpose — see the signed-URL section |
| `ZooYardOutcomesPanel` | `ZooYardOutcomesPanel.jsx` | The ZooYard view inside Curriculum Alignment — see NSW syllabus outcomes |
| `ZooYardZoo3D` | `ZooYardZoo3D.jsx` | The habitat picker as the real zoo in 3D (GLB + welded markers) — see ZooYard Deep Reference |

---

## Per-Animal Missions (`src/screens/missions/`)

Each file provides a fully custom screen for one animal, overriding the default `AnimalScreen` quiz flow. `AnimalScreen.jsx` imports all of them and dispatches based on `currentAnimal.id`.

| File | Animal |
|---|---|
| `ChimpMission.jsx` | Chimpanzee |
| `GorillaMission.jsx` | Gorilla |
| `LionMission.jsx` | Lion (daytime) |
| `TigerMission.jsx` | Tiger (daytime) |
| `GiraffeMission.jsx` | Giraffe |
| `LemurMission.jsx` | Lemur |
| `DingoMission.jsx` | Dingo |
| `SeaLionMission.jsx` | Sea Lion |
| `BushwalkMission.jsx` | Bushwalk trail |
| `BuffaloMission.jsx` | Buffalo |
| `ConcertLawnMission.jsx` | Concert Lawn |

---

## App Context — Full State Reference (`src/context/AppContext.jsx`)

Key state exposed via `useApp()`:

| State | Type | Purpose |
|---|---|---|
| `currentScreen` | string | Active screen name |
| `setCurrentScreen` | fn | Navigate to a screen |
| `appMode` | `'school'\|'public'` | Determines which student flow runs; persisted in localStorage |
| `sessionType` | `'standard'\|'zoosnooz'\|'zooyard'\|'evolve'\|'wildest-dreams'` | Set at join time; `App.jsx` short-circuits on it BEFORE the `currentScreen` switch, so a mode owns the whole screen |
| `studentName` | string | Alias chosen at join; in localStorage |
| `classCode` | string | 6-char code; in localStorage |
| `classStage` | number (2–5) | NSW stage, read from class doc at join time |
| `classSubject` | string (`'science'\|'maths'\|'english'\|'pdhpe'`) | Subject, read from class doc at join time |
| `teacherEmail` | string | Signed-in teacher's email (Firebase Auth) |
| `teacherProfile` | object | Live-synced from `teachers/{email}` Firestore doc |
| `teacher` | object | Firebase Auth user object |
| `signOutTeacher` | fn | Signs out and navigates to `home` |
| `clearStudentSession` | fn | Clears student localStorage + resets student state |
| `adminAccessCode` | string | Staff portal code; in-memory only (not persisted) |
| `demoMode` | boolean | Demo flag; bypasses teacher-auth redirects (e.g. `demo@zoo` login) — does NOT affect student GPS requirement, despite the name |
| `docViewCode` | string\|null | Triggers `DocumentaryViewer` when set; format `zzv_{animalId}_{classCode}_{studentId}` |
| `zzScreen` | string | ZooSnooz internal sub-router screen |
| `setZzScreen` | fn | Navigate within ZooSnooz |
| `zyScreen` | string | ZooYard internal sub-router screen (`'habitats'\|'citizenScience'\|'done'`) |
| `setZyScreen` | fn | Navigate within ZooYard |

---

## Student Context — Key State (`src/context/StudentContext.jsx`)

Exposed via `useStudent()`:

| State/fn | Purpose |
|---|---|
| `animalsToRender` | Array of animal objects from `animals.js` to show on map |
| `foundAnimals` | `Set<string>` of unlocked animal IDs (GPS proximity or demo mode) |
| `badges` | Object of earned badge data keyed by animal ID |
| `totalPoints` | Running points total |
| `activityCompleted` | boolean — true after `completeActivity()` |
| `completeActivity()` | Submits session to Firestore, increments school points, navigates to `submissionComplete` |
| `userLocation` | `{ latitude, longitude }` from `watchPosition` |
| `locationEnabled` | boolean — whether GPS is actively enabled |
| `checkAnimalProximity(animal)` | Returns `{ nearby: bool, distance: number }` |
| `currentAnimal` | The animal currently being observed |
| `currentQuestionIndex` | Quiz progress |
| `handleQuizAnswer()` | Scores quiz attempt, updates `badges` |
| `handleNextQuestion()` | Advances quiz |

---

## GPS / Geolocation System

- GPS is controlled by two independent flags: a global admin toggle in Firestore `settings/gps` AND a per-class teacher toggle.
- **Both must be true** for GPS to be enforced. Either one disabling it turns off proximity checks.
- `demoMode` in AppContext also bypasses GPS — used for demos/testing.
- `getDistance(lat1, lon1, lat2, lon2)` in `helpers.js` uses the Haversine formula.
- Each animal in `animals.js` has `latitude`, `longitude`, and `radius` (metres, default 30).
- `watchPosition` runs continuously while the student is on the map screen.
- `ANIMAL_MAP_POSITIONS` is exported from `MapScreen.jsx` and re-used by `TeacherMapScreen.jsx`.

---

## App Modes

`appMode` in AppContext: `'school'` (default) or `'public'`.

- **School mode**: requires class code + alias; GPS optional; teacher analytics enabled.
- **Public mode**: alias only, no class code; separate public Firestore path; shows `publicLeaderboard`.
- Mode is persisted in `localStorage` key `tarongaAppMode`.
- `PublicEntryScreen` sets `appMode='public'` on entry; home screen resets it on return.

## Content rewrites — PDHPE and Stage 3 Science (2026-08-24 → 08-30)

Both subjects were measurably heavier than maths and english at every stage. Two patterns worth
knowing before editing content:

**Three missions hard-code their own MCQ and ignore the data file.** `GiraffeMission.jsx`,
`TigerMission.jsx` (via `data/tigerMCQ.js`) and `BushwalkMission.jsx` hold their PDHPE questions
inline. **Editing `animalsPdhpe.js` for those three does nothing** — it took a while to notice.
Where both copies exist they are now kept in step so they cannot contradict.

**The correct answer was at the same index in every stage** on giraffe, buffalo and tiger — a
class cracks that by the second animal. All now scattered. Check this when adding questions.

**PDHPE:** stems and prompts cut roughly in half; every stage-1 explanation with senior
terminology rewritten (`Fast-twitch (Type II) muscles…` was being read by six-year-olds); lion
moved off energy systems onto muscular power to match its own MCQ; giraffe's MCQ is now one
question — how far the heart pumps blood chest to head — with one realistic answer against three
out by a factor of ten; missing stage 1–2 hints added for chimpanzee, gorilla and lion, which had
been falling back to the stage 3 hints.

**Stage 3 Science:** eleven writing prompts moved from *describe* to *explain* to meet ST3-4LW-S,
each keeping the observable half then asking why it matters for survival. `OBS_CONFIG_S3` in
`ObservationScreen.jsx` holds stage 3 chip/bullet overrides for concert-lawn, gorilla and bushwalk
— **the bubbles are shared across stages 3–5, and only stage 3 was rewritten**, so those three
would otherwise contradict the question. Everything else falls through to the shared config.

Instruction screens (chimpanzee graph, River Run, Sea Lion Sanctuary, Concert Lawn countdown) were
cut down and set larger for stage 3 and below, with stages 4–5 keeping the fuller wording.

**Still open:** the lion's Stage 3 Science MCQ is a maths question about millimetres, and
`animals.js` chimpanzee still carries `options: ['A','B','C','D']` (harmless — the mission builds
its own — but it will mislead the next editor).

---

## NSW syllabus outcomes — the 2027 transition

⚠️ **Audited 2026-10-26 against NSW sources. 82 distinct outcome codes across five files.**
Re-run it after touching any outcome list, and before any curriculum conversation with a school:

```bash
npx vite-node scripts/audit-outcomes.mjs          # as a school sees it today
npx vite-node scripts/audit-outcomes.mjs 2027     # as a school will see it in 2027
```
It exits 1 on a code that does not exist, so it can go in CI. `data/syllabusTransition.js` is
what it checks against — that file is the single source of truth for which syllabus a code
belongs to.

### What 2027 changes

| Learning area | Syllabus | 2027 |
|---|---|---|
| English | English K–10 (2022) | unaffected |
| Mathematics | Mathematics K–10 (2022) | unaffected |
| Science 7–10 (incl. `SCLS-*` Life Skills) | Science 7–10 (2023) | unaffected |
| **Science K–6** | Science and Technology K–6 (2017) | **→ (2024)**, 2017 withdrawn after Dec 2028 |
| **PDHPE** | PDHPE K–10 (2018) | **→ K–6 (2024) / 7–10 (2024)**, 2018 withdrawn after Dec 2028 |

⚠️ **PDHPE 7–10 (2024) is staggered** — Years 7 and 9 from 2027, Years 8 and 10 from 2028. 🚫 Do
not present a single Stage 4/5 PDHPE answer for 2027 as settled.

### ⚠️⚠️ STAGE 2 LOSES ITS LIVING WORLD CONTENT

The most important finding, and a **content** problem rather than a code one. `ST2-SCI-01` (2024)
is **the solar system and the effects of energy**. `ST2-4LW-S` has **no Stage 2 equivalent**.
Every mode claiming a Stage 2 living-world outcome is affected, not just ZooYard.
🚫 **Do not substitute `ST2-SCI-01` to keep a list looking full.** Say the stage is thin, and
offer the Design and Technology framing instead — that is what ZooYard's panel does from 2027.

### Three things that were already wrong

1. ⚠️ **`ST2-5WT-T` is not a real outcome.** No source exists for it. It sat in
   `CreateClassScreen.jsx` with a Design and Production description. Replaced with `ST2-4LW-S`.
   The audit fails on it now, so it cannot return.
2. ⚠️ **Invented syllabus names.** There is no "Science K–6 (2023)", "Mathematics K–6 (2023)" or
   "English K–6 (2023)". All three were in `CreateClassScreen.jsx`. Corrected.
3. ⚠️ **The app contradicted itself about PDHPE** — `CreateClassScreen.jsx` used the 2018 codes
   while `teacherInfoSheet.js` used the 2024 ones, for the same class.

### ⚠️ Wording provenance — not all equal

**Verbatim** from curriculum.nsw.edu.au: Science and Technology K–6 (2024) **Stages 1–2**,
PDHPE K–6 (2024) **Stages 1–2**, and **all 16** PDHPE 7–10 (2024) **Stage 4–5** outcomes.

⚠️ **A correction worth keeping.** PDHPE Stages 4–5 were reported here as unverified paraphrases
needing a NESA check. They are not — checked 2026-10-26 against the syllabus page, every wording
in `teacherInfoSheet.js` matches **exactly**. 🚫 Don't re-flag them.

✅ **PDHPE Stage 3 corrected 2026-10-26.** Two of the three wordings were wrong:
`PH3-IHW-01` ended on "participation in physical activity" (that belongs to MSP/SHP) and
`PH3-SMI-01` broke the "in a range of contexts" phrasing both earlier stages use. Both replaced.
`PH3-MSP-01` was already right.

⚠️ **CORROBORATED, NOT PRIMARY.** The NESA outcomes page truncates before Stage 3 from every
offset, and the overview page carries no outcomes at all. These came from **two independent
secondary sources that agree**, and the strongest evidence is that they restore the verb
progression — every row now steps up cleanly:

| | Stage 1 | Stage 2 | Stage 3 |
|---|---|---|---|
| IHW | Describes factors that contribute | Explains how related factors influence | Examines and explains factors that influence |
| SMI | Describes and demonstrates … in a range of contexts | Explains and applies … in a range of contexts | Evaluates and applies … in a range of contexts |

✅ **Confirmed by Cameron 2026-10-26.** 🚫 Do not re-open this as an outstanding check.

### ✅ Science Stage 3 — and how to reach a truncated syllabus page

⚠️ **The OUTCOMES page truncates before Stage 3 from every offset. The CONTENT page does not.**
`/learning-areas/science/science-and-technology-k-6-2024/content/stage-3/fab23dc156` carried
three of them verbatim. 🚫 Don't give up on a stage because the outcomes page cuts off — try the
content page for that stage.

⚠️⚠️ **FOUR OF THE SIX STAGE 3 WORDINGS WERE WRONG**, checked 2026-10-26. Every one was my own
compression, written confidently and labelled only as "a paraphrase":

| Code | Was | Now |
|---|---|---|
| `ST3-SCI-01` | "…can **support** sustainable practices" | "…can **be used to develop** sustainable practices" |
| `ST3-PQU-01` | "…fair tests to **collect** data" | "…fair tests to **gather** data" |
| `ST3-DDT-01` | "Designs solutions, evaluating and modifying them" | "Uses design processes to create, evaluate and modify designed solutions" |
| `ST3-CWT-01` | "Creates scientific and technological texts" | "Creates written texts to communicate understanding of scientific and technological concepts and processes" |

`ST3-DAT-01` was already exact. The first two are now **verbatim**; `ST3-DDT-01` and
`ST3-CWT-01` came from agreeing secondary sources because the content page rendered "Loading"
placeholders exactly where they sit — and both were ✅ **confirmed by Cameron 2026-10-26**.

⚠️ **`verbatim: false` is left as false on all four confirmed wordings.** That flag tracks
**provenance** — whether the text was transcribed from NESA — not correctness. 🚫 Do not flip it:
it is what separates "copied from the syllabus" from "confirmed by someone who teaches it", and
losing that would mislead the next person checking provenance.

⚠️ **The teacher-facing panels no longer tell a teacher to go and check.** They now read "the
codes and descriptions here have been checked against the NSW syllabus". The old line — "working
paraphrases and should be checked against the NESA syllabus" — was correct when written and would
have undersold the mode to a head teacher.

🚫 **A paraphrase that reads plausibly is not a wording.** All four were being shown to teachers
across ZooYard, the Teacher Info Sheet, ZooSnooz and Wildest Dreams.

### 🚫 Never type a 2024 wording into a mode file

Every one now comes from `science2024()` / `pdhpe2024()` / `pdhpeK6_2024()`. One place to fix, and
each **throws** on an unknown code.

⚠️ **The audit went blind when that happened.** Moving wordings into the helpers removed the
literal `code: 'XXX'` form from four files, so `audit-outcomes.mjs` silently stopped seeing 4
codes — it reported **65** where it had reported **69**. A shrinking "ok" count reads like
progress. The matcher accepts both shapes now and sees 72. 🚫 **Any new way of referencing a code
must be added to `CODE_RE`, or it becomes invisible to the thing that is supposed to catch it.**

⚠️ Stage 3 wordings come from `pdhpeK6_2024()`, so the copies in `teacherInfoSheet.js` and
`CreateClassScreen.jsx` cannot drift — which is exactly how the app ended up carrying two
different PDHPE syllabuses in the first place.

⚠️ `CreateClassScreen.jsx`'s Stage 4–5 PDHPE descriptions **were invented** (by me, 2026-10-26 —
"Examines strategies that support health, safety and wellbeing" is not syllabus text). Replaced
with verbatim wordings from `pdhpe2024()`. ⚠️ Both `science2024()` and `pdhpe2024()` **throw** on
an unknown code, so a typo fails at build rather than printing a blank description on a sheet.

### Where each set lives

✅ **All five now carry both sets and switch automatically on 1 January 2027** —
`data/zooyardOutcomes.js`, `screens/CreateClassScreen.jsx`, `utils/teacherInfoSheet.js`,
`utils/zoosnoozInfoSheet.js`, `modes/wildest-dreams/content.js`.

⚠️ **2024 wordings come from `science2024()` in `syllabusTransition.js`, never typed out.** Four
surfaces show them and a wording written four times is a wording that drifts. It **throws** on an
unknown code, so a typo fails at build rather than printing a blank description on a sheet handed
to a school.

🚫 **Keep every pre-2027 set until 2029.** A school still teaching the old syllabus must see it.

### The mapping is not one-for-one

Each mode claims what it actually evidences, not a mechanical substitution:

| | Stage 1 | Stage 2 | Stage 3 |
|---|---|---|---|
| Teacher Info Sheet | PQU + SCI | PQU + DAT | SCI + CWT |
| ZooSnooz | — | PQU + DAT | SCI + CWT |
| Wildest Dreams | PQU + SCI | PQU + DAT | CWT + PQU |
| ZooYard | DDT + SCI + PQU | **DDT only** | SCI + DDT + CWT |

⚠️ **Two places 2027 fits BETTER than 2017:** `ST3-SCI-01` (sustainable practices) beats the
`ST3-4LW-S` it replaces for the zoo visit and ZooSnooz, both of which end on conservation; and
`ST3-CWT-01` (creates scientific and technological texts) finally gives the Wildest Dreams **film**
a home — a documentary is a technological text and the 2017 set had nowhere to put it.

⚠️ **Weak fits are labelled in the evidence lines, not hidden.** `ST1-SCI-01` says to claim the
"describes changes in living things" half only, because nothing is measured. The Stage 2 and 3
`PQU` entries say to claim the questioning, not the fair testing. 🚫 Do not quietly drop those
qualifiers to make a sheet read more confidently.

---

## Class Subjects

`classSubject` determines which animal data, scoring rubric, and observation prompts are used:

| Subject | Data file | Scoring |
|---|---|---|
| `science` | `animals.js` | behaviour / detail / writing |
| `english` | `animalsEnglish.js` | Language & Technique / Structure & Purpose / Written Expression |
| `maths` | `animalsMaths.js` | Method / Accuracy / Comms; shows `MathsCalculator` |
| `pdhpe` | `animalsPdhpe.js` | Comparison / Understanding / Communication |

`openTeacherInfoSheet(classSubject, classStage)` in `teacherInfoSheet.js` opens a new browser tab with a print-ready info sheet. Called from `ClassDetailsScreen`.

---

## Scoring System (`src/utils/scoring.js`)

`buildObservationScore(text, animalId, classStage, classSubject)` — entry point, dispatches by subject:
- `'science'` (default) → `scoreObservation()` → `normaliseScores()` → `generateScoreRationale()`
- `'maths'` → `buildMathsObservationScore()`
- `'pdhpe'` → `buildPdhpeObservationScore()`
- `'english'` → `buildEnglishObservationScore()`

Returns: `{ behaviour, detail, writing, rationale, overallFeedback, improvementTips, extractedEvidence, confidence, reviewRecommended }` — all /5.

`isLowQualityResponse(text)` — detects spam, gibberish, keyboard mashing — used as a pre-check before scoring.

`calculateWritingScore(text, stage)` — standalone writing scorer used in several places.

### ⚠️ How this scorer actually goes wrong (2026-08-30)

Four faults were found in one session, **all by scoring real student answers rather than reading
the code**. Every one of them made a correct answer score badly while producing no error. If
marking "feels harsh", score the actual text before touching thresholds.

**1. The vocabulary lists are the usual culprit, not the thresholds.** Each animal branch scores
against its own word list. If the prompt asks about something the list does not contain, a
perfect answer scores near zero:

- PDHPE lion asked about muscular power; the list had `cardiovascular`, `anaerobic` and `vo2`
  but not `run`, `legs`, `strong` or `fast`. *"I use my legs when I run fast"* → **1/5**.
- PDHPE buffalo asked about staying cool; the list had no `water`, `sweat`, `drink` or `hot`.
- Science gorilla ignored its OWN `observationWords`/`conceptWords` (which contain `together`,
  `group`, `family`, `protect`) and scored behaviour with the generic verb counter instead.
  *"The gorillas sat together as a family group"* matched nothing → **2/5**.

**Rewriting a prompt means re-checking that animal's word list.** Write a plausible answer to the
new prompt and score it before shipping.

**2. `calculateBehaviourScore` treated one behaviour word the same as none** — both returned 2,
so a student who described a real behaviour was marked as if they had not. One word is now 3.

**3. Stage 3 was structurally harsher than Stage 4 on identical text**, which was never intended:
- `stage3Score` hard-capped behaviour at 4, so Stage 3 could not reach 5 at all. Now reachable
  with three detail hits AND an explanation. Detail stays capped at 4 deliberately — lifting it
  made Stage 3 outscore Stage 4.
- All nine Stage 3 branches did `behaviourBonus = s3.b`, **overwriting** the topic-vocabulary
  score computed just above, while all nine Stage 4 branches did `Math.max(...)` and kept it.
  Now all use `Math.max`. The `|| 0` guard covers the dingo branch, the one place
  `behaviourBonus` is not pre-computed.

**4. Scoped fixes over global ones.** Lion and buffalo have their own PDHPE word lists layered on
top rather than widening the shared lists. Three animals needing this is a signal the base lists
were written for senior secondary — if a fourth comes up, give PDHPE one shared everyday-language
list instead of a fourth patch.

**How to verify a scoring change:** diff old vs new across 5 stages × 4 subjects × 12 animals with
a handful of real answers plus junk. Nothing should ever score *lower*, and junk (`dddd dddd`,
`asdf`, `good`, `I saw it`) must not move.

---

## Data Utilities (`src/utils/teacherInfoSheet.js`)

All curriculum data lives here and is imported by multiple screens:

- `EXHIBITS` — array of `{ name, emoji, stage2, stage3, stage4, stage5 }` objects (Science + English)
- `SCORING` — observation scoring domains per subject
- `STAGE_EXPECTATIONS` — performance descriptors by stage
- `NSW_OUTCOMES` — `{ Science: { 2: [...], 3: [...], ... }, English: { ... } }` — NSW curriculum codes

**Important:** Always `.slice(0, 3)` when rendering outcomes — only show max 3 per subject/stage.

### Printable sheets — the house pattern

`teacherInfoSheet.js`, `zoosnoozInfoSheet.js`, `evolveCertificates.js`,
**`highlightsPackage.js`** and `modes/wildest-dreams/infoSheet.js` all work the same way: build one self-contained HTML document, open it
in a new tab from a blob URL, let the browser print it or save it as a PDF. **No PDF library, no
server round trip.** Copy this pattern for any new printable.

- **`highlightsPackage.js`** — `openHighlightsPackage(cls, students)`, the class report behind the
  **Highlights Package** button above Export CSV. Cover, stat tiles, class averages, a summary
  table, then one block per student with every observation, its per-domain marks, the quiz result
  and their conservation statement. It renames the three score domains **by subject** to match the
  Analytics tab (Behaviour/Detail/Writing, Method/Accuracy/Communication,
  Comparison/Understanding/Communication, Vocabulary/Understanding/Expression) so the PDF reads as
  the screen the teacher just left. Uses the `students` array already in memory — no extra reads.
- Print rules that matter: `break-inside: avoid` on student blocks so responses do not split
  across pages, and `print-color-adjust: exact` because browsers strip backgrounds by default.
- **Parent notification letters are the exception**: `public/zoosnooz-notification.html` and
  `public/evolve-notification.html` are plain static pages, not generated, opened with
  `window.open` from `ClassDetailsScreen` and gated on `isZZ` / `isEV`. Their styling is a
  deliberate copy of each other rather than shared, so one can never break the other.
  ⚠️ Keep both letters truthful about what the system actually does. The ZooSnooz one promised
  48-hour deletion and 12-month hosting that were never built; corrected 2026-09-24. See
  "Do these first" before adding any retention claim back.

---

## Device Booking (`src/components/DeviceBookingCalendar.jsx`)

- `DEVICE_CAPACITY = 20` exported constant — 20 Tracka devices available per day.
- `mode='teacher'` — shows booking form for future dates with capacity check.
- `mode='staff'` — shows all bookings + can cancel any; used in admin dashboard Bookings tab.
- Props: `teacherEmail`, `schoolName`.
- On new booking: Cloud Function `onDeviceBookingCreated` fires and emails Cameron.

---

## Static Assets (`public/`)

⚠️ **Check a resized photo BY EYE, never by filesize.** A number that looks right tells you
nothing about whether fine detail survived — feathers, whiskers, and dark-on-dark fur are where it
goes first. `Read` the output file and look at it.

⚠️ **Photos are routinely shipped at full camera resolution and nobody notices.**
`blue-mountains-bushwalk.jpg` was a 3543x2362 original at **7.4MB**, served to every student on
that mission, until 2026-09-28. The house norm is roughly **1000–1500px and ~200–400KB**
(`rhino.jpg` is 1500x1000 at 237KB). Resize with
`sips -Z 1500 in.jpg --out tmp.jpg && sips -s format jpeg -s formatOptions 80 tmp.jpg --out out.jpg`,
and **check the result by eye** rather than by filesize: the Blue Mountains photo is a Regent
Honeyeater, and fine feather detail is exactly what falls apart under aggressive JPEG.

Still oversized and worth the same treatment: `lemur.jpg` (975KB, 2880x1860) and
`asian-water-buffalo.jpg` (737KB, 2880x1357).


### WebP conversion (2026-10-17) — 36 files, 37.3MB → 7.0MB

**Format conversion only. Nothing was resized and no quality was given up** — the PNGs were
lossless RGB/RGBA at 8-bit, and lossless WebP stores the same pixels in a quarter of the space.
The student-facing download for a zoo visit went **46.7MB → 16.4MB**.

`sips` on this machine **cannot write WebP**. Use `npx sharp-cli@5` or a local `sharp@0.33`.

⚠️ **`taronga-zoo-white.png` must stay PNG.** `functions/index.js` embeds it in the HTML staff
emails and **WebP does not render in Outlook** — converting it silently breaks every email the
app sends. The `.webp` version was created and then deleted for this reason. Before converting any
image, grep `functions/` for it.

⚠️ **The original PNGs are still on disk next to the WebPs** — measured 2026-10-18: **36 files,
39.1MB**, every one of them with a `.webp` sibling that is what actually gets served. The three
old `screenshots/mode-*.png` are unreferenced too (nothing in `src/` or `index.html` names them;
the About page uses the `.jpg`). They were kept as lossless sources. Deleting them is safe but
has not been done, and `git` keeps them in history regardless, so a fresh clone is no smaller
either way — only **Git LFS or a history rewrite** would change that, and neither has been done.

✅ **`lemur.jpg` and `asian-water-buffalo.jpg` resized 2026-10-18** — they were JPEGs and so were
never in the WebP pass. 2880x1860 → 1500x968 (974KB → 266KB) and 2880x1357 → 1500x706 (737KB →
249KB), both now in the house norm. ⚠️ Checked by eye at quality 82: the buffalo is the hard case
(dark fur on dark wet rock is where JPEG blocks up first) and its coat detail, whiskers and ear tag
all survive with no shadow banding.

### What is where

| File | Purpose |
|---|---|
| `images/logo.png` | Taronga platypus logo (primary) |
| `images/taronga-zoo-white.png` | "For the Wild" white lockup — HomeScreen top-left. ⚠️ **PNG on purpose** — also embedded in staff emails, see above |
| `images/taronga-map.webp` | Zoo map used in MapScreen + TeacherMapScreen |
| `images/tracka-logo-full.webp` | Tracka wordmark |
| `images/TarongaHeadline-Regular.ttf` | Brand display font |
| `taronga-venue-safety-2026.pdf` | Linked from ExcursionPlanScreen tile 04 |
| `taronga-accessibility-toolkit.pdf` | Downloadable from AccessibilityScreen sidebar |
| `taronga-accessibility-map.pdf` | Downloadable from AccessibilityScreen sidebar |
| `models/taronga-zoo.glb` | The ZooYard 3D map, 12.7MB — see **The 3D zoo map** |
| `draco/` | Google's prebuilt Draco decoder. Vendor code, minified, **excluded from eslint** — it was 3459 of 3673 lint errors |

Animal photos: `/images/{animalId}.jpg` (e.g. `tiger.jpg`, `lion.jpg`) — **still JPEG**
ZooSnooz badges: `/images/badge-{animalId}.webp`
About-page mode cards: `/images/screenshots/mode-{id}.{jpg,webp}` — ⚠️ mixed extensions, the
three original modes are `.jpg` and the two added on 2026-10-17 are `.webp`. `MODES` in
`HomeScreen.jsx` carries the full path per mode, so do not assume one extension.

`gorilla-game/` and `Seal Game/` sprites are untouched PNGs — they are small and game-local.

---

## Build & Deploy

⚠️ **There are TWO live sites and they deploy by different mechanisms.** Getting this wrong has
already caused a production bug that went unnoticed for two weeks.

| Site | Host | Deploys when |
|---|---|---|
| **tarongatracka.com.au** | GitHub Pages | **automatically on every push to `main`** |
| **tarongatracka.web.app** | Firebase Hosting | only when someone runs `firebase deploy --only hosting` |

`.github/workflows/deploy.yml` builds and publishes to the `gh-pages` branch on every push to
`main`; that branch carries a `CNAME` of `tarongatracka.com.au`. So **a push to main is a release**
for the custom domain — same as Wildly.

**The trap:** `.web.app` does not follow. The two drift apart, and code can be "pushed and live" on
one domain while the other serves a build from weeks ago. That is exactly what happened with the
staff portal Users tab — Firestore rules and the Cloud Function were deployed, the frontend fix was
pushed to main (so `.com.au` had it), but `.web.app` was never redeployed and stayed broken.

To tell which host a domain is actually on: `/__/firebase/init.js` returns **200 on Firebase
Hosting** and **404 on GitHub Pages**.

```bash
npm run dev                                    # dev server (usually :5173)
npm run build                                  # production build into dist/

npm run build && firebase deploy --only hosting # .web.app ONLY — .com.au updates itself from main
firebase deploy --only functions
firebase deploy --only firestore:rules
firebase deploy --only storage                 # storage.rules — see the Storage rules section
firebase deploy                                # everything
```

The `dist/` folder is the Firebase Hosting target. Always `npm run build` before
`firebase deploy --only hosting`.

**Verifying a deploy actually landed:** compare the asset hash in the served HTML against the local
build — `curl -s https://<host>/ | grep -o '/assets/[^"]*\.js'` should match `ls dist/assets/*.js`.
Grepping a 2.4MB bundle for a feature string only works from a file, not a shell variable.

### ⚠️ GitHub Pages has no SPA routing — `dist/404.html` is what fixes it (2026-08-31)

The app uses real URLs via `pushState` (`/map`, `/collection`, `/classDetails`). GitHub Pages
serves static files, so **any fresh document load of one asks GitHub for a file by that name** and
gets "File not found". Cameron hit this on `/classDetails` and noted it happening "more and more,
rather than just reloading" — mobile browsers discard and reload backgrounded tabs on their own,
so it is not only deliberate reloads.

Fix: a **`postbuild`** script copies `dist/index.html` to `dist/404.html`. Pages serves 404.html
for unknown paths, so the app boots and routes client-side. It runs after the asset hashes exist,
and the workflow already calls `npm run build`, so no workflow change was needed.

- **The response is still HTTP 404** — that is inherent to this workaround. Invisible to users,
  visible in analytics.
- **Never replace this with a static `public/404.html`** — it would reference stale asset hashes.
- `DEEP_LINK_FALLBACKS` in `AppContext.jsx` handles screens that cannot load cold: `classDetails`
  needs `selectedClass` in memory, so it lands on `teacherDashboard` rather than the public home
  screen. Students were already fine — a saved session sends them to the map.

### ⚠️ Testing straight after a push tests the OLD build (2026-08-20)

GitHub Pages serves `index.html` with **`cache-control: max-age=600`**, and that header cannot be
changed on Pages. For **ten minutes** after a push, a browser that has visited the site keeps
loading the previous app from disk — the deploy is live, `curl` proves the new hash is being
served, and the browser still runs the old bundle. This burned most of an hour: a fix was pushed,
verified as deployed, and still appeared broken.

Symptoms of stale HTML rather than a real bug:

- The behaviour matches the *previous* version exactly, not a random failure
- `curl -s https://tarongatracka.com.au/ | grep -oE 'index-[A-Za-z0-9_-]+\.js'` **matches** your
  local `dist/assets/`, yet the page misbehaves
- The page's own scripts disagree with the server. Check in the console:
  `[...document.querySelectorAll('script[src]')].map(s => s.src)`

Fixes: **Cmd+Shift+R**, or wait ten minutes, or append a throwaway query (`&cb=123`) to force a
fresh fetch. Incognito is **not** a reliable reset — an already-open incognito window keeps its own
cache; every incognito window must be closed first.

**This never affects students.** A student tapping an NFC tag or opening the app for the first time
has nothing cached. It only affects whoever is reloading the site repeatedly after deploys.

The site sits behind **Cloudflare**, which *can* override the Pages header — a Cache Rule on `/`
setting Browser TTL to 1 minute would shrink the window. Not done; dashboard change, not code.
The hashed `assets/*.js` files are safe to cache forever, since their names change every build.

`.firebase/` is the deploy cache and is gitignored — it used to be tracked and dirtied the tree
after every deploy.

---

## ⚠️ Offline behaviour — the zoo has no reception (2026-08-31)

**Firestore persistence is NOT enabled.** `firebase.js` calls plain `getFirestore(app)`, so the app
has no offline store. This has a consequence that costs hours if you do not know it:

> **When Firestore is offline with nothing cached, `onSnapshot` neither fires nor errors.** It
> queues and retries in silence.

So a component that renders only after its first snapshot shows **nothing, with a clean console,
no error and no warning**. That is exactly how the class ladder failed at the zoo while working
perfectly on wifi — and why every check came back green: the code was live, the data was fine,
the query worked from a desk.

**If a feature "just doesn't show" on site but works at home, suspect this first.**

Any component reading Firestore for display should:
1. Seed from a `localStorage` cache in the state initialiser, so something renders immediately.
2. Set a timeout (~6s) and say so, rather than sitting invisible. `ClassLadder.jsx` is the worked
   example.

**What already survives offline:** student progress is written to `localStorage` after every
action, so nobody loses work. Uploads catch up because each badge write sends the *complete*
badges array, so the next successful write carries everything earlier with it.

**The one real gap:** a student who finishes offline, taps Complete Activity, and closes the tab
before regaining signal. Firestore holds that write in memory only, and uploads fire only on badge
earned or activity completed — both already done. Their work is safe on the phone; it just never
reaches the teacher. Enabling persistence would fix this, and would help everything else on site,
but it changes every read and write in the app — do it as its own piece of work with a full
offline walkthrough, not as a quick toggle.

---

## Conventions & Gotchas

**`studentName` and `classCode` live on `AppContext`, not `StudentContext`.** StudentContext
consumes them but does not re-expose them, so destructuring them from `useStudent()` yields
`undefined` **silently** — no error, no warning. That is what made the class ladder render nothing
on first attempt: the value was undefined, the component's own `if (!classCode) return` swallowed
it, and there was nothing to see. Check which context a value actually comes from.


**A live `<video>` preview and a playback `<video>` in the same tree position share ONE DOM node,
and `srcObject` beats `src`.** Give them distinct `key`s. See Video & media pipeline §8 — this
presents as "it records but there is no playback" and looks nothing like a React problem.

**Wildest Dreams is the only mode under `src/modes/`, not `src/screens/`.** If you are adding a
mode, follow that layout: everything self-contained, CSS prefixed and scoped to a root class, its
own copy of any media pipeline, and the smallest possible additive change to register it.

1. **Inline styles over CSS files** — almost all component styling is inline `style={{}}` objects. The exception is the LMS layout classes and design tokens in `global.css`. Don't add new `.css` files; keep styling co-located.

2. **No comments unless the WHY is non-obvious.** Don't add explanatory "what" comments.

3. **Challenge tile status** — uses a `rank()` function (approved=2, pending=1, rejected=0) to pick the best status across multiple submissions. Most-recent-wins logic was a prior bug that masked approved submissions.

4. **`studentLoading` is transient** — it auto-advances to `map` after loading. It must stay in `TRANSIENT_SCREENS` so `replaceState` is used and the back button skips it.

5. **Conservation Gallery** — `challengeSubmissions` with `inGallery: true` and `galleryAt` timestamp. Staff toggle via `toggleGallery()` in AdminDashboardScreen.

6. **Back button on teacher screens** — prefer `window.history.back()` with a fallback (e.g. `setCurrentScreen('teacherDashboard')`) over hardcoded destinations. This preserves natural back-stack navigation.

7. **ZooSnooz sub-router** — `zzScreen` state in AppContext acts as a secondary router inside the ZooSnooz session (`map`, `animal`, `badge`, `collection`, `stitch`). Don't confuse it with the top-level `currentScreen`.

8. **School name on class creation** — teachers enter school name when creating an account (stored in `teacherProfile.schoolName`). Used in device bookings and leaderboard.

9. **Firebase region** — always `australia-southeast1`. The `functions` export in `firebase.js` specifies this region. Cloud Functions deployed to any other region will silently be unreachable from the client.

10. **`drawings accepted` is wrong** — the app only accepts text/dictation for literacy. Never reintroduce "drawings accepted" claims in AccessibilityScreen or elsewhere.

11. **Any new Storage upload path must be added to `storage.rules` and deployed** (`firebase deploy --only storage`), or writes fail silently with `storage/unauthorized` — students are unauthenticated, so student paths need `if true`. See the Firebase Storage rules section for the full path table.

12. **Canvas stitching is CPU-heavy** — it runs on the main thread using `requestAnimationFrame`. On low-end devices it may be slow or fail. The fallback message ("stitching not supported on this device") handles this gracefully — do not add server-side fallbacks without a significant architecture change.

13. **ZooSnooz data is duplicated** — animal scores live on the student doc under `zoosnooz.{animalId}` AND a summary is written to `zoosnooz_docs/{classCode}_{studentId}`. Keep both in sync when modifying the submission flow.

14. **`docViewCode` triggers DocumentaryViewer** — set `docViewCode` in AppContext to render the souvenir card screen. Clearing it (set to `null`) returns to the normal app. The NFC URL format is `zzv_{animalId}_{classCode}_{studentId}`.

15. **Post-visit AT Notification docs are per-task, not per-subject.** `openAssessmentTaskNotification(..., 'post-visit', taskData)` must always be called with the full `POST_TASKS` entry as `taskData` — it has no generic post-visit fallback content the way the in-excursion path does. If a task is added to `POST_TASKS` without `steps`/`criteria`/`marking`/`resources`, the generated document will silently render with missing sections.

16. **Pre/post-visit lesson content is now entirely Canva-based, built by Cameron.** The old class-agnostic-content constraint applied to the removed in-app slide decks; it no longer applies since the app just embeds whatever Canva design is linked.

17. **`generate-pptx.py` / `public/resources/pptx/` are legacy and disconnected.** They predate the Canva-embed Pre/Post-Visit Lessons system and aren't referenced anywhere in-app anymore. Don't assume editing one affects the other.

18. **The mentor report script (`~/.taronga-mentor-report/generate-and-send.sh`) lives outside the repo**, in the user's home directory, along with the `launchd` plist in `~/Library/LaunchAgents/`. Neither is version-controlled. If Cameron sets up a new machine, both need to be recreated — the script content and plist are documented in full in the Weekly Mentor Report Automation section above.

19. ⚠️⚠️ **NEVER PUT A BACKTICK INSIDE A SCOPED STYLESHEET STRING.** The house pattern is
    `const CD_CSS = ` + a template literal, so a backtick anywhere in it — including one used as
    markdown emphasis inside a CSS comment — **terminates the literal and breaks the build.**
    This broke the build **three separate times in one session** (2026-12-16 → 12-18) on the words
    `gap`, `font: …` and `height: 100%`. 🚫 Reword the comment; do not escape the backtick.
    A script that edits one of these files should assert the count of backticks is unchanged.

20. ⚠️⚠️ **THE CSS `font:` SHORTHAND REJECTS `inherit` IN ITS FAMILY SLOT, AND DROPS THE WHOLE
    DECLARATION SILENTLY.** `font: 500 0.76rem/1.5 inherit` is invalid, so size, weight and
    line-height are all discarded with no console warning and the element inherits its parent's
    type — which is how an info popover came to render in its heading's bold. 🚫 Write the four
    properties separately. **An invalid shorthand is not a partial win; it is nothing at all.**

21. ⚠️ **A FLEX ITEM IN AN OVERFLOWING COLUMN NEEDS `flex-shrink: 0` OR IT RENDERS AT HEIGHT 0.**
    A 1px separator in the class sidebar vanished this way — present in the DOM, correct styles,
    zero height, invisible. 🚫 Do not debug this by eye. Measure it:
    `getBoundingClientRect()` says 0, computed style says 1px, and only the first is the truth.

22. 🚫 **NEVER VERIFY A DEPLOY BY WATCHING FOR A COMMENT STRING IN THE SERVED BUNDLE.** The
    minifier strips comments, so the watcher returns a **false negative forever** and you conclude
    a push failed that actually landed. Verify with the Actions run plus a code-level marker — an
    identifier, a class name, a string literal the app actually uses. ⚠️ Related: `index.html` is
    `max-age=600`, so **testing straight after a push tests the old build** (see Build & Deploy).

23. ⚠️ **A GitHub Pages sub-path returns HTTP 404 with `404.html` as the body, and the app boots
    fine.** `dist/404.html` is a copy of `index.html`, so the SPA loads and routes correctly; the
    status code is cosmetic. 🚫 Do not "fix" a 404 on `/adminDashboard` — it is the routing
    mechanism working. See the GitHub Pages section.
