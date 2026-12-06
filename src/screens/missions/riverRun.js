// ── River Run — the Buffalo mission's game ───────────────────────────────────
//
// Ported from the prototype in tools/buffalo-game/index.html on 2026-12-05. Same artwork and
// the same world as the game it replaces; everything underneath is new.
//
// ⚠️⚠️ THIS FILE OWNS THE GAME AND NOTHING ELSE. It draws, it moves, it decides when the run
//    is over — and then it CALLS BACK. It knows nothing about points, quizzes, missions or
//    screens, which is what keeps `BuffaloMission.jsx` readable and lets the engine be tuned
//    without touching anything a student's marks depend on.
// 🚫 Do not reach into React from in here, and do not let the host reach into `st`.
//
// WHAT REPLACED WHAT, so nobody reintroduces the old faults:
//
// ⚠️⚠️ HITBOXES ARE MEASURED FROM THE ARTWORK AT LOAD, NEVER HARDCODED. The old game read
//    `g.by + 75` to `g.by + 119` for the buffalo and `o.topH * 0.798` for the gates — magic
//    numbers compensating for transparent padding in 2000x2000 sprites. Change an asset and
//    every one of those silently drifts, with the hitbox landing in empty space. Here each
//    sprite is scanned once for its opaque bounds and the collision box IS that.
// ⚠️⚠️ COLLISION IS CONTINUOUS, every frame, against the real rectangles. The old game tested
//    once per gate as it crossed a line, which let a student clip a bank and live, or die
//    looking clear. That was the single biggest reason it felt unfair.
// ⚠️ river.webp is deliberately NOT loaded. Tiled at half a screen it read as planks — a log,
//    not a river. The mud is generated below instead, which is also one less asset to fetch.
// ⚠️ `GATE_SEQUENCE` is gone. It was 100 hand-authored fractions of a geometry that no longer
//    exists (a fixed 110px bank and a fraction of `availH`), and the difficulty it encoded is
//    now in the curves below. Gate HEIGHT is random within a reach clamp; gate DIFFICULTY is
//    the gap, the speed and the spacing.

const IMAGES = { buffalo: 'buffalo.webp', pipe: 'pipe.webp', bank: 'bank.webp', trees: 'trees.webp' };

// ── tuning ───────────────────────────────────────────────────────────────────
// ⚠️⚠️ TUNED IN SECONDS, NOT PIXELS. Pixel speeds are meaningless once the playfield can be
//    any width: letterboxing to a phone column left the same px/frame crossing a much smaller
//    screen, so the river went past in 2.1s and at top speed a gate arrived every 0.7s.
//    Everything below is "how long should this take", and the pixel values are derived.
// 🚫 Never put an absolute px speed back in here.
export const T = {
  // ⚠️ Every curve is two-phase, and for one reason: a single linear ramp hit its floor by
  //    gate 25, so all the difficulty was spent in the first quarter and the back half had
  //    nothing left to give.
  // how long the river takes to cross the screen: start → halfway → the end
  crossSec0: 4.6, crossSecMid: 4.0, crossSecEnd: 2.9,
  // how long between gates
  gateSec0: 2.3, gateSecMid: 2.0, gateSecEnd: 1.4,
  // how far the next gate may sit from the last one, as a fraction of the playable water.
  // ⚠️ This is a FAIRNESS clamp, not a difficulty dial. Unclamped, two consecutive random
  //    gates at opposite ends with 1.4s between them is a run no student can clear, and it
  //    would read as the game cheating rather than as the game being hard.
  reach0: 0.30, reachMid: 0.36, reachEnd: 0.46,
  // The jump arc, in MEASURED BUFFALO HEIGHTS per frame — see `animalH()`.
  // ⚠️⚠️ THESE ARE NOT PIXELS, AND GETTING THE UNIT WRONG HAS COST THIS GAME TWICE. Once by a
  //    factor of 3.7 (gravity came out at 1.93 px/frame² and the flap at -31, so the buffalo
  //    rocketed off the top and plummeted), and once by a factor of 1.87, below. Derive, do
  //    not guess: gravityA = wanted_px_per_frame2 / animalH().
  // ⚠️⚠️ THE OLD UNIT WAS A LIE. It was "multiples of 2 x buffalo height", where buffalo
  //    height was `buffW * 0.42` — an ESTIMATE of how much of the sprite the animal fills.
  //    The artwork was then measured: the buffalo occupies 0.225 of its sprite's height, not
  //    0.42, so every "buffalo height" in this table was 1.87x too big and the gap that read
  //    as "4 buffaloes" was really 7.5. These values are rescaled by exactly 2 x 0.42/0.225
  //    so the PIXELS ARE UNCHANGED — the game feels exactly as it did when it was tuned by
  //    hand — while the numbers now mean what they say.
  // 🚫 Do not "tidy" these back to round figures. They are a tuned feel, not a design.
  gravityA: 0.011573, flapA: -0.186667, maxFallA: 0.244533,
  // ⚠️ The run has an END: 100 gates, as the original did. Without one there is no "last
  //    half" to make hard, and no moment of winning. 🚫 This must stay in step with
  //    `ptsForScore` in BuffaloMission.jsx, which tops out at exactly 100.
  gates: 100,
  // The gap, in MEASURED BUFFALO HEIGHTS. First half (gates 0-50): 6.30 → 5.20, so a Stage 1
  // student gets a real run. Second half (50-95): 5.20 → 3.83, closing steadily, and the last
  // few gates are genuinely hard.
  // ⚠️⚠️ THE OLD FIRST HALF WAS INERT, AND THE CLAMP IN `gapH()` IS WHY. It read 4.0 → 3.4 in
  //    the old unit, which is 7.47 → 6.35 real buffaloes — but the water is only about 8
  //    buffaloes deep on a phone, so BOTH ends of that curve exceeded `playH * 0.78` and both
  //    clamped to the same number. Measured on a 390x844 handset: gate 0 and gate 50 were an
  //    identical 383px. Every bit of the first half's ramp was being thrown away.
  // ⚠️ `gapEnd` is deliberately 3.83, which is the old 2.05 converted exactly: the hard end of
  //    the run is unchanged, because that is the end that was played and signed off.
  // 🚫 Do not raise `gapStart` past about 6.3. Beyond that it re-enters the clamp and the
  //    first half goes flat again, silently.
  gapStart: 6.30, gapMid: 5.20, gapEnd: 3.83,
  // ⚠️ How far the buffalo tilts at full fall speed, in radians. Deliberately tiny (about 3°)
  //    — this is the value the game was tuned and approved at. 🚫 Raising it is a visual
  //    change to the animal, so it is Cameron's call, not a tidy-up.
  tiltPerFall: 0.059,
  // ⚠️⚠️ THE PILLAR'S WIDTH IS A FRACTION OF THE COLUMN, NOT A WORLD SIZE, and that is a
  //    difficulty decision rather than an art one. As a fixed `96 * SCALE` it was 33% of a
  //    390px phone but 25% of the letterboxed laptop column, so the buffalo had to hold its
  //    line inside a gate for 1.53s on a phone against 1.13s on a laptop — 35% longer, on the
  //    device students actually use, while every judgement about whether the game is too hard
  //    gets made on the laptop. As a fraction, time-in-gate is `pipeFrac * crossSec` on every
  //    screen. 🚫 Do not put an absolute px width back here.
  pipeFrac: 0.25,
  buffW: 200,
};

// ⚠️ Module-level, deliberately: the artwork and the mud are identical on every run, so a
//    student who taps Try Again gets the game back immediately instead of waiting on four
//    decodes and a 420² procedural tile again.
const art = {};
// ⚠️⚠️ `art` IS READ EVERY FRAME AND MUST NOT CHANGE DURING A RUN. `animalH()` measures the
//    buffalo sprite, and that measurement is the unit the entire difficulty table is written
//    in — a sprite appearing mid-run would resize every gap on screen under the student's
//    hands. Anything that arrives after the deadline below waits in `artLate` and is promoted
//    at the top of `createRiverRun`, between runs.
const artLate = {};
let artLoaded = false;
let artPromise = null;
let mudTile = null;

// Scan an image for the rectangle that actually has pixels in it.
function opaqueBounds(img) {
  const s = 240;                                  // sample low-res: we want bounds, not detail
  const k = document.createElement('canvas'); k.width = s; k.height = s;
  const kx = k.getContext('2d', { willReadFrequently: true });
  kx.drawImage(img, 0, 0, s, s);
  let d;
  try { d = kx.getImageData(0, 0, s, s).data; }
  catch { return { x: 0, y: 0, w: 1, h: 1 }; }     // ⚠️ a tainted canvas must not kill the game
  let x0 = s, y0 = s, x1 = -1, y1 = -1;
  for (let py = 0; py < s; py++) for (let px = 0; px < s; px++) {
    if (d[(py * s + px) * 4 + 3] > 12) {
      if (px < x0) x0 = px; if (px > x1) x1 = px;
      if (py < y0) y0 = py; if (py > y1) y1 = py;
    }
  }
  if (x1 < 0) return { x: 0, y: 0, w: 1, h: 1 };   // fully transparent: do not divide by zero
  return { x: x0 / s, y: y0 / s, w: (x1 - x0 + 1) / s, h: (y1 - y0 + 1) / s };  // source fractions
}

// ⚠️⚠️ THE MUD IS GENERATED, ONCE, INTO AN OFFSCREEN TILE — never drawn blob by blob per
//    frame. A few hundred soft blobs at 60fps would cost more than the rest of the game put
//    together; baked into one image it costs a single drawImage per tile.
// ⚠️ Every blob is drawn a SECOND time wrapped around each edge, which is what makes the tile
//    seamless. Without it there is a visible seam every half-screen as it scrolls.
function makeMud() {
  if (mudTile) return;
  const S = 420;
  const k = document.createElement('canvas'); k.width = S; k.height = S;
  const g = k.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#8a5f29'; g.fillRect(0, 0, S, S);

  // a deterministic generator, so the mud is the same every run and can be tuned by eye
  let seed = 20261203;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;

  const blob = (cx, cy, r, col, a) => {
    for (const [ox, oy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S], [S, S], [-S, -S], [S, -S], [-S, S]]) {
      const gx = g.createRadialGradient(cx + ox, cy + oy, 0, cx + ox, cy + oy, r);
      gx.addColorStop(0, col.replace('ALPHA', a));
      gx.addColorStop(1, col.replace('ALPHA', 0));
      g.fillStyle = gx; g.beginPath(); g.arc(cx + ox, cy + oy, r, 0, 7); g.fill();
    }
  };
  // broad tonal variation
  for (let i = 0; i < 46; i++) blob(rnd() * S, rnd() * S, 44 + rnd() * 90, 'rgba(96,64,26,ALPHA)', 0.62);
  for (let i = 0; i < 46; i++) blob(rnd() * S, rnd() * S, 38 + rnd() * 84, 'rgba(170,122,58,ALPHA)', 0.5);
  // wet sheen and dark pockets
  for (let i = 0; i < 90; i++) blob(rnd() * S, rnd() * S, 9 + rnd() * 26, 'rgba(214,170,98,ALPHA)', 0.40);
  for (let i = 0; i < 90; i++) blob(rnd() * S, rnd() * S, 7 + rnd() * 22, 'rgba(62,40,14,ALPHA)', 0.46);
  // flow streaks, long and horizontal, the thing that says "this is moving water"
  g.save(); g.globalAlpha = 0.20;
  for (let i = 0; i < 26; i++) {
    const y = rnd() * S, len = 70 + rnd() * 210, h = 2 + rnd() * 5;
    g.fillStyle = rnd() > 0.5 ? '#c79b58' : '#6d4a1d';
    for (const ox of [0, S, -S]) {
      g.beginPath(); g.ellipse(rnd() * S + ox, y, len / 2, h, 0, 0, 7); g.fill();
    }
  }
  g.restore();
  // fine grain so it does not look like a gradient
  try {
    const id = g.getImageData(0, 0, S, S), d = id.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (rnd() - 0.5) * 16;
      d[i] += n; d[i + 1] += n * 0.9; d[i + 2] += n * 0.7;
    }
    g.putImageData(id, 0, 0);
  } catch { /* grain is cosmetic; a blocked readback must not cost the game its river */ }
  mudTile = k;
}

// ⚠️⚠️ THE BASE IS ASKED FOR, NOT ASSUMED. A relative `images/buffalo.webp` resolves against
//    whatever path the page is on, so it worked in the app (served from the root) and 404'd
//    every one of the four assets in the dev harness at /buffalo-game/ — the game ran, drew
//    its procedural mud and a grey placeholder ellipse where the buffalo should be, and said
//    so in the console. A hardcoded leading slash would break the reverse case.
//    `BASE_URL` is whatever Vite is configured with, so both are right.
// ⚠️ The `&&` guard is for scripts/check-river-run.mjs, which imports this file in plain Node
//    where `import.meta.env` does not exist. Vite still statically replaces the inner
//    expression at build time.
const BASE = (import.meta.env && import.meta.env.BASE_URL) || '/';

// ⚠️⚠️ THE DEADLINE IS NOT A NICETY. Without it, one request that never answers leaves
//    `onReady` unfired and the student sitting on a spinner with no way forward — and a
//    request that hangs rather than fails is the normal shape of a bad school network, not
//    an exotic one. After it, the run starts on whatever arrived and draws the procedural
//    fallbacks for the rest, which is exactly what it already does for a 404.
const ART_DEADLINE_MS = 8000;

// ⚠️ ONE SHARED PROMISE. `preloadRiverRun()` (the species card) and `createRiverRun()` (the
//    Start button) both call this, and without `artPromise` the second call would fetch all
//    four assets a second time while the first was still in flight.
function loadArt() {
  if (artLoaded) return Promise.resolve([]);
  if (artPromise) return artPromise;
  const names = Object.keys(IMAGES);
  let settled = false;
  const all = Promise.all(names.map(n => new Promise(res => {
    const im = new Image();
    // ⚠️ After the deadline this writes to `artLate`, never to `art` — see the note there.
    im.onload = () => { (settled ? artLate : art)[n] = { img: im, b: opaqueBounds(im) }; res(true); };
    im.onerror = () => { art[n] = null; res(false); };
    im.src = BASE + 'images/' + IMAGES[n];
  }))).then(oks => names.filter((n, i) => !oks[i]));

  // ⚠️ The timer is cleared on the normal path. Left running it holds the event loop open for
  //    the full deadline, which hangs `scripts/check-river-run.mjs` for eight seconds after
  //    it has finished printing.
  let timer = 0;
  artPromise = Promise.race([
    all,
    new Promise(res => { timer = setTimeout(() => res(null), ART_DEADLINE_MS); }),
  ]).then(missing => {
    clearTimeout(timer);
    settled = true;
    artLoaded = true;
    artPromise = null;
    // `null` means the deadline won: anything not in hand by now counts as missing for this
    // run, whether it 404'd or is simply still travelling.
    return missing === null ? names.filter(n => !art[n]) : missing;
  });
  return artPromise;
}

// ⚠️⚠️ CALLED WHILE THE SPECIES CARD IS ON SCREEN, NOT WHEN THE BUTTON IS PRESSED. The four
//    sprites are 445KB; on zoo wifi that is several seconds of spinner sitting between a
//    student tapping Start Game and the river appearing. Reading the card is time they were
//    spending anyway, so the fetch costs them nothing.
// 🚫 Do not make this the only loader: `createRiverRun` still awaits the same promise, so a
//    caller that never preloads (the dev harness) works exactly as before.
export function preloadRiverRun() {
  return loadArt();
}

// ── the engine ───────────────────────────────────────────────────────────────
// `host` is the element the canvas fills; its size is the playfield, so the same engine runs
// full-screen on a phone and inside a modal on a laptop with no change in here.
// ⚠️ `startScore` is a DEV-ONLY door, used by tools/buffalo-game and by the harness script.
//    Difficulty is driven by gates cleared, so without it the only way to look at gate 90 is
//    to clear 89 of them — which is why the back half of this game went unexamined for so
//    long. 🚫 Nothing in the app may pass it: a student who started at gate 90 would be handed
//    the full 30 game points for ten gates.
export function createRiverRun({ canvas, host, onReady, onStart, onScore, onDead, onWin, startScore = 0 }) {
  // ⚠️ A sprite that missed the deadline joins the game HERE, between runs — never mid-run,
  //    where it would re-measure `animalH()` and resize every gap on screen. See `artLate`.
  for (const n of Object.keys(artLate)) { art[n] = artLate[n]; delete artLate[n]; }

  const x = canvas.getContext('2d');
  let W = 0, H = 0, DPR = 1, OFF = 0, CW = 0;
  let st = null, raf = 0, lastT = 0, dead = false;

  // ⚠️⚠️ ONE SCALE, CLAMPED, USED BY EVERYTHING. This is a phone game. Unclamped at H/560 a
  //    fullscreen desktop window gave a 225px buffalo and banks eating 550px of a 1400px
  //    screen; clamped only downward it left a big screen with 75px banks beside an enormous
  //    river. 🚫 Anything that sizes to the world reads this, never H directly, or the parts
  //    stop agreeing with each other.
  const SCALE = () => Math.max(0.8, Math.min(1.35, H / 560));
  const bankH = () => (75 + 35) * SCALE();
  const buffX = () => Math.min(110, W * 0.22);
  const pipeW = () => W * T.pipeFrac;
  // ⚠️⚠️ MEASURED FROM THE ARTWORK, NEVER ESTIMATED. This is the height in px of the ANIMAL,
  //    not of the sprite that contains it: buffalo.webp is a 2000x2000 image in which the
  //    buffalo occupies the middle 0.225 of the height, the rest being transparent padding.
  //    It was `buffW * 0.42` — a guess, wrong by 1.87x — and it is the unit the whole tuning
  //    table is expressed in, so the table lied by the same factor.
  // 🚫 Never hardcode the fraction. 0.225 is only the fallback for a missing asset; if the
  //    buffalo is ever redrawn, `opaqueBounds` picks the new value up on its own.
  const animalH = () => {
    const a = art.buffalo;
    const frac = a ? a.b.h * (a.img.height / a.img.width) : 0.225;
    return T.buffW * SCALE() * frac;
  };
  // ⚠️ A fraction of the PLAYABLE water, not of the screen: the banks are not flyable, so a
  //    fraction of H made the gap grow on tall screens and the game got easier the bigger the
  //    window was.
  const playH = () => H - bankH() * 2;

  // ⚠️⚠️ DIFFICULTY IS DRIVEN BY GATES CLEARED, NOT DISTANCE. Distance drifts with screen
  //    width and speed; gates cleared is the thing the student actually experiences, and it is
  //    what makes "the second half" mean anything.
  const phase = (a, mid, b) => {
    const h = T.gates / 2;
    if (st.score <= h) return a + (mid - a) * (st.score / h);
    const p = Math.min(1, (st.score - h) / (T.gates * 0.45));
    return mid + (b - mid) * p;
  };
  const crossSec = () => phase(T.crossSec0, T.crossSecMid, T.crossSecEnd);
  const gateSec = () => phase(T.gateSec0, T.gateSecMid, T.gateSecEnd);
  const speed = () => W / (crossSec() * 60);      // px per frame at 60fps
  // ⚠️⚠️ THE GAP IS MEASURED IN BUFFALOES, NOT IN SCREEN. A gap that is a fraction of the
  //    water gets wider as the window gets taller while the buffalo stays the same size, so
  //    the game was easier on a desktop than on the phone a student actually holds.
  // ⚠️ The clamp is a safety net for an extreme viewport (a short landscape window), not a
  //    difficulty dial. If it is deciding the gap on an ordinary phone, `gapStart` is too big.
  const gapH = () => Math.min(animalH() * phase(T.gapStart, T.gapMid, T.gapEnd), playH() * 0.78);

  // ⚠️⚠️ THE PLAYFIELD IS A PHONE-SHAPED COLUMN, LETTERBOXED. Filling a desktop window gave a
  //    1400px-tall river with a small buffalo in it — acres of empty mud, and a far easier
  //    game than the one a student holds. The column is 9:16-ish, centred, and everything
  //    either side is scenery. 🚫 Do not go back to W = host width.
  function fit() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);  // ⚠️ capped: 3x triples fill rate for no visible gain
    CW = Math.max(1, host.clientWidth);
    H = Math.max(1, host.clientHeight);
    W = Math.min(CW, Math.round(H * 0.62));
    OFF = Math.round((CW - W) / 2);
    canvas.width = Math.round(CW * DPR); canvas.height = Math.round(H * DPR);
    // ⚠️⚠️ THE CSS SIZE MUST BE SET TOO, AND IT IS NOT OPTIONAL. A canvas is a REPLACED
    //    element, so `width:auto` resolves to its INTRINSIC size — the bitmap — not to the
    //    inset box. `left:0;right:0` is then ignored, the element lays out at W*DPR css
    //    pixels, and on a retina screen the whole game renders at double size with the
    //    right-hand side off the edge.
    // 🚫 Never set canvas.width without setting canvas.style.width in the same breath.
    canvas.style.width = CW + 'px'; canvas.style.height = H + 'px';
    x.setTransform(DPR, 0, 0, DPR, 0, 0);
    x.imageSmoothingQuality = 'high';
  }

  function reset() {
    st = {
      t: 0, by: H * 0.42, vy: 0, dist: 0, score: startScore, pipes: [], parts: [], pops: [],
      alive: true, started: false, shake: 0, flash: 0, lastTop: null,
      nextPipe: W * 0.85,     // the first gate is given room to be seen coming
    };
  }

  function flap() {
    if (!st || !st.alive) return;               // ⚠️ the host decides what happens after a run
    if (!st.started) { st.started = true; onStart?.(); }
    st.vy = T.flapA * animalH();
    for (let i = 0; i < 5; i++) st.parts.push({
      x: buffX() - 10, y: st.by + 14, vx: -1 - Math.random() * 2.2,
      vy: (Math.random() - 0.5) * 2.4, r: 3 + Math.random() * 4, a: 0.75,
    });
  }

  function spawn() {
    const g = gapH(), b = bankH(), m = 14 * SCALE();
    // the gap always opens inside the water, never behind a bank
    const lo = b + m, hi = Math.max(b + m, H - b - m - g);
    let top;
    if (st.lastTop == null) {
      top = (lo + hi) / 2;                      // the first gate is dead centre: an easy start
    } else {
      const reach = playH() * phase(T.reach0, T.reachMid, T.reachEnd);
      top = st.lastTop + (Math.random() * 2 - 1) * reach;
      top = Math.max(lo, Math.min(hi, top));
    }
    st.lastTop = top;
    st.pipes.push({ x: W + 40, top, gap: g, scored: false });
  }

  // ⚠️ The same opaque bounds the drawing uses, or the buffalo dies in open water and survives
  //    on grass.
  function buffBox() {
    const bb = art.buffalo ? art.buffalo.b : { x: 0, y: 0, w: 1, h: 1 };
    const w = T.buffW * SCALE();
    const h = w * (art.buffalo ? art.buffalo.img.height / art.buffalo.img.width : 1);
    // the drawn sprite is the full image; the ANIMAL inside it is bb
    const x0 = buffX() - w / 2 + bb.x * w, y0 = st.by - h / 2 + bb.y * h;
    const pad = 0.14;                           // forgive the horn tips and tail wisps
    return {
      x: x0 + bb.w * w * pad, x2: x0 + bb.w * w * (1 - pad),
      y: y0 + bb.h * h * pad, y2: y0 + bb.h * h * (1 - pad),
    };
  }

  function die() {
    if (dead) return;
    dead = true; st.alive = false; st.shake = 14;
    draw();                                     // ⚠️ paint the frame they died on before leaving
    onDead?.(st.score);
  }
  function win() {
    if (dead) return;
    dead = true; st.alive = false; st.flash = 1;
    draw();
    onWin?.(st.score);
  }

  // ⚠️⚠️ `dt` IS ALWAYS 1 — see `loop()`. The physics run on a FIXED 1/60s timestep, and the
  //    loop decides how many steps a real frame is worth. The parameter stays because every
  //    line below is written in terms of it, and because that is what makes the fixed step a
  //    change of one function rather than thirty.
  // ⚠️ Before this, dt was the real elapsed frames and the device set the arc: at 24fps
  //    (dt=2.5) Euler integration overshot each flap by 17%, so a slow phone gave a visibly
  //    floatier buffalo than the laptop it was tuned on. Measured in the harness: a seeded
  //    course reached gate 92 at 60fps and gate 18 at 24fps.
  // 🚫 Never scale a movement by real elapsed time here again.
  function step(dt) {
    st.t += dt;
    if (st.flash > 0) st.flash -= 0.06 * dt;
    if (st.shake > 0) st.shake *= Math.pow(0.88, dt);
    if (!st.started || !st.alive) return;

    const sp = speed() * dt;
    st.dist += sp;
    st.vy = Math.min(T.maxFallA * animalH(), st.vy + T.gravityA * animalH() * dt);
    st.by += st.vy * dt;

    st.nextPipe -= sp;
    if (st.nextPipe <= 0) { spawn(); st.nextPipe = speed() * 60 * gateSec(); }
    st.pipes.forEach(p => { p.x -= sp; });
    st.pipes = st.pipes.filter(p => p.x > -pipeW() - 20);

    // mud trail
    if (Math.floor(st.t) % 2 === 0) st.parts.push({
      x: buffX() - 18, y: st.by + 18 + Math.random() * 8,
      vx: -sp * 0.8, vy: (Math.random() - 0.5) * 0.8, r: 2 + Math.random() * 3, a: 0.4,
    });
    if (st.parts.length > 90) st.parts.splice(0, st.parts.length - 90);
    st.parts = st.parts.filter(p => (p.a -= 0.02 * dt) > 0)
      .map(p => (p.x += p.vx * dt, p.y += p.vy * dt, p.r += 0.12 * dt, p));

    const b = buffBox();
    for (const p of st.pipes) {
      if (b.x2 > p.x && b.x < p.x + pipeW()) {
        if (b.y < p.top || b.y2 > p.top + p.gap) { die(); return; }
      }
      if (!p.scored && p.x + pipeW() < b.x) {
        p.scored = true; st.score++; st.flash = 0.5;
        st.pops.push({ x: b.x + 20, y: st.by - 24, a: 1 });
        onScore?.(st.score);
        if (st.score >= T.gates) { win(); return; }
        for (let i = 0; i < 10; i++) st.parts.push({
          x: b.x, y: b.y2, vx: -1 - Math.random() * 3,
          vy: -Math.random() * 3, r: 2 + Math.random() * 4, a: 0.8,
        });
      }
    }
    // banks
    if (b.y2 > H - bankH() || b.y < bankH()) { die(); return; }
  }

  // ── draw ───────────────────────────────────────────────────────────────────
  // ⚠️⚠️ TILE WIDTH IS GIVEN, NEVER DERIVED FROM HEIGHT. It used to be `h * aspect`, which for
  //    the river at full canvas height produced a tile about 1400px wide — the texture blown
  //    up roughly three times, and the whole thing reading as "zoomed in". The original CSS
  //    set the scale explicitly (trees and banks one screen wide, the river half a screen) and
  //    so does this. 🚫 Do not go back to deriving it.
  // ⚠️ `cover` means the band is drawn from the image's own middle, the same thing
  //    `object-fit:cover` did for the old <img> layers.
  function tile(im, y, h, offset, dw, alpha, cover) {
    if (!im) return;
    const iw = im.img.width, ih = im.img.height;
    let sx = 0, sy = 0, sw = iw, sh = ih;
    if (cover) {
      const want = (dw / h);
      if (iw / ih > want) { sw = ih * want; sx = (iw - sw) / 2; }
      else { sh = iw / want; sy = (ih - sh) / 2; }
    }
    x.globalAlpha = alpha ?? 1;
    let dx = -(((offset % dw) + dw) % dw);
    while (dx < W) { x.drawImage(im.img, sx, sy, sw, sh, dx, y, dw, h); dx += dw; }
    x.globalAlpha = 1;
  }

  // ⚠️⚠️ THE WATERLINE IS WHERE THIS LOOKED CHEAP. The bank art simply stopped in a
  //    ruler-straight line against flat tan, which reads as two rectangles rather than a
  //    riverbank. A real one has three things, and all three are drawn here: a WET MARGIN of
  //    darker, saturated mud that the water keeps soaked; an IRREGULAR EDGE, because mud does
  //    not come with a straight edge; and the bank's own REFLECTION fading into the water.
  // ⚠️ It is deterministic — the wobble is derived from world distance, so it scrolls WITH the
  //    bank instead of boiling about from frame to frame.
  // `dir` is +1 for the top bank, -1 for the bottom one.
  function shoreline(y, dir) {
    const k = SCALE(), wet = 26 * k, step = 9;
    const edge = (sx) => {
      const d = (st.dist * 0.75 + sx) * 0.012;
      return y + dir * (Math.sin(d) * 3.4 * k + Math.sin(d * 2.37 + 1.1) * 2.1 * k + Math.sin(d * 0.61 + 2.3) * 4.2 * k);
    };

    // the bank's reflection, fading as it goes out into the river
    const rf = x.createLinearGradient(0, y, 0, y + dir * wet * 2.2);
    rf.addColorStop(0, 'rgba(92,58,20,.34)'); rf.addColorStop(1, 'rgba(92,58,20,0)');
    x.fillStyle = rf;
    x.beginPath(); x.moveTo(0, y + dir * wet * 2.2);
    for (let sx = 0; sx <= W; sx += step) x.lineTo(sx, edge(sx));
    x.lineTo(W, y + dir * wet * 2.2); x.closePath(); x.fill();

    // wet mud: darker and more saturated than the dry bank above it
    const wg = x.createLinearGradient(0, y - dir * 4 * k, 0, y + dir * wet);
    wg.addColorStop(0, 'rgba(74,44,14,.92)');
    wg.addColorStop(0.55, 'rgba(104,66,26,.72)');
    wg.addColorStop(1, 'rgba(126,84,38,0)');
    x.fillStyle = wg;
    x.beginPath(); x.moveTo(0, y - dir * 5 * k);
    for (let sx = 0; sx <= W; sx += step) x.lineTo(sx, edge(sx));
    x.lineTo(W, y - dir * 5 * k); x.closePath(); x.fill();

    // the bright line of water catching the light right at the edge
    x.strokeStyle = 'rgba(255,228,176,.42)'; x.lineWidth = 1.8 * k;
    x.beginPath();
    for (let sx = 0; sx <= W; sx += step) {
      const yy = edge(sx) + dir * 1.5 * k;
      if (sx === 0) x.moveTo(sx, yy); else x.lineTo(sx, yy);
    }
    x.stroke();

    // a few wet stones along the margin, scrolling with the bank
    const span = 170 * k;
    const first = Math.floor((st.dist * 0.75) / span);
    for (let i = 0; i < Math.ceil(W / span) + 2; i++) {
      const n = first + i;
      const sx = n * span - st.dist * 0.75;
      if (sx < -40 || sx > W + 40) continue;
      const r = 3.5 * k + ((n * 37) % 5);
      const off = ((n * 53) % 9) * k;
      x.fillStyle = 'rgba(64,42,18,.55)';
      x.beginPath(); x.ellipse(sx, edge(sx) + dir * (6 * k + off), r, r * 0.62, 0, 0, 7); x.fill();
      x.fillStyle = 'rgba(206,168,112,.30)';
      x.beginPath(); x.ellipse(sx - r * 0.25, edge(sx) + dir * (6 * k + off) - r * 0.22, r * 0.52, r * 0.3, 0, 0, 7); x.fill();
    }
  }

  // ⚠️⚠️ THE CANOPY IS THE SAME ASSET DRAWN THREE TIMES, NOT THREE ASSETS. trees.webp tiled as
  //    one flat strip gave a wall of green ending in a ruler-straight line, which is the single
  //    most "unfinished" thing in the frame. Here it is: a DARK BACK LAYER drifting slower and
  //    sitting higher, a FRONT LAYER in its own colours, and a SCALLOPED LOWER EDGE clipped
  //    from the same image so the foliage ends in lumps the way a tree line does.
  // 🚫 No tinting of the whole frame. The depth comes from parallax and silhouette, not from a
  //    wash laid over everything — that is what made an earlier attempt look muddy.
  function drawCanopy(h) {
    const im = art.trees; if (!im) return;
    const k = SCALE();

    // the scalloped underside, as a path, derived from distance so it scrolls with the trees
    const lumps = (depth, scale) => {
      const amp = 7 * k * scale, step = 16;
      x.beginPath(); x.moveTo(0, -4);
      for (let sx = 0; sx <= W + step; sx += step) {
        const d = (st.dist * depth + sx) * 0.009;
        const y = h + Math.sin(d) * amp + Math.sin(d * 2.3 + 1.4) * amp * 0.55 + Math.sin(d * 0.7 + 3.1) * amp * 0.8;
        x.lineTo(sx, y);
      }
      x.lineTo(W + step, -4); x.closePath();
    };

    // back layer: higher, slower, darker — reads as the trees behind the trees
    x.save();
    lumps(0.12, 1.25); x.clip();
    tile(im, -6 * k, h * 1.16, st.dist * 0.12, W * 1.25, 1, true);
    x.fillStyle = 'rgba(14,42,26,.52)'; x.fillRect(0, -8, W, h * 1.3);
    x.restore();

    // front layer in its own colours
    x.save();
    lumps(0.22, 1); x.clip();
    tile(im, 0, h, st.dist * 0.22, W, 1, true);
    // light from above, so the canopy is not evenly lit top to bottom
    const lg = x.createLinearGradient(0, 0, 0, h);
    lg.addColorStop(0, 'rgba(226,255,196,.20)'); lg.addColorStop(0.55, 'rgba(0,0,0,0)');
    lg.addColorStop(1, 'rgba(10,34,20,.45)');
    x.fillStyle = lg; x.fillRect(0, -4, W, h + 8);
    x.restore();

    // vines hanging out of the canopy, breaking the line properly
    const span = 210 * k, first = Math.floor((st.dist * 0.22) / span);
    for (let i = 0; i < Math.ceil(W / span) + 2; i++) {
      const n = first + i, sx = n * span - st.dist * 0.22;
      if (sx < -30 || sx > W + 30) continue;
      const len = (26 + ((n * 41) % 34)) * k;
      const sway = Math.sin(st.t * 0.012 + n) * 4 * k;
      x.strokeStyle = 'rgba(22,58,30,.78)'; x.lineWidth = 2.4 * k; x.lineCap = 'round';
      x.beginPath(); x.moveTo(sx, h - 6 * k);
      x.quadraticCurveTo(sx + sway * 0.5, h + len * 0.6, sx + sway, h + len); x.stroke();
      x.fillStyle = 'rgba(46,96,40,.85)';
      x.beginPath(); x.ellipse(sx + sway, h + len, 5 * k, 3.2 * k, 0, 0, 7); x.fill();
    }
  }

  function drawPipe(p) {
    const PW = pipeW();
    const im = art.pipe;
    if (!im) {
      x.fillStyle = '#C8862F'; x.fillRect(p.x, 0, PW, p.top);
      x.fillRect(p.x, p.top + p.gap, PW, H); return;
    }
    const b = im.b, sx = im.img.width * b.x, sy = im.img.height * b.y;
    const sw = im.img.width * b.w, sh = im.img.height * b.h;
    x.save(); x.translate(p.x + PW / 2, p.top); x.scale(1, -1);
    x.drawImage(im.img, sx, sy, sw, sh, -PW / 2, 0, PW, p.top);
    x.restore();
    x.drawImage(im.img, sx, sy, sw, sh, p.x, p.top + p.gap, PW, H - (p.top + p.gap));
    const sg = x.createLinearGradient(p.x, 0, p.x + PW, 0);
    sg.addColorStop(0, 'rgba(0,0,0,.28)'); sg.addColorStop(0.5, 'rgba(0,0,0,0)'); sg.addColorStop(1, 'rgba(0,0,0,.28)');
    x.fillStyle = sg; x.fillRect(p.x, 0, PW, p.top); x.fillRect(p.x, p.top + p.gap, PW, H);
  }

  function drawBuffalo() {
    const im = art.buffalo; const w = T.buffW * SCALE();
    const h = w * (im ? im.img.height / im.img.width : 1);
    const tilt = st.vy / (T.maxFallA * animalH()) * T.tiltPerFall;
    // ⚠️ A drawn ellipse, not shadowBlur. A blurred shadow is recomputed every frame and is by
    //    far the most expensive call in this loop on a mid-range Android.
    // ⚠️⚠️ PLACED OFF THE MEASURED ANIMAL, NOT OFF THE SPRITE. At `by + h * 0.30` it sat 50px
    //    BELOW the buffalo in open mud, visibly detached — because `h` is the whole 2000x2000
    //    sprite and the animal is only the middle 22.5% of it. Same root cause as the tuning
    //    table: the sprite is mostly transparent padding, so nothing may be positioned as a
    //    fraction of it.
    const bb = im ? im.b : { w: 0.375, h: 0.225 };
    x.fillStyle = 'rgba(30,16,2,.30)';
    x.beginPath();
    x.ellipse(buffX() + 4, st.by + bb.h * h * 0.52, bb.w * w * 0.46, animalH() * 0.1, 0, 0, 7);
    x.fill();

    x.save(); x.translate(buffX(), st.by); x.rotate(tilt);
    if (im) x.drawImage(im.img, -w / 2, -h / 2, w, h);
    else { x.fillStyle = '#2d2b2a'; x.beginPath(); x.ellipse(0, 0, 26, 18, 0, 0, 7); x.fill(); }
    x.restore();
  }

  // ⚠️ The score is drawn ON THE CANVAS, not in the DOM. The old game wrote to a ref'd <div>
  //    every frame, which is a layout read/write on the main thread 60 times a second for one
  //    number. 🚫 The React side gets the score through `onScore`, once per gate, for its end
  //    cards — it is not the live display.
  function hud() {
    const k = SCALE();
    x.textAlign = 'center';
    const sy = 56 * k;
    x.font = `800 ${Math.round(46 * k)}px system-ui, sans-serif`;
    x.lineJoin = 'round';
    x.strokeStyle = 'rgba(24,14,2,.55)'; x.lineWidth = 8 * k;
    x.strokeText(st.score, W / 2, sy);
    const sg = x.createLinearGradient(0, sy - 36 * k, 0, sy + 6 * k);
    sg.addColorStop(0, '#fffdf4'); sg.addColorStop(1, '#ffd98a');
    x.fillStyle = sg; x.fillText(st.score, W / 2, sy);

    // floating +1 as each gate is cleared
    st.pops = st.pops.filter(q => (q.a -= 0.022) > 0).map(q => (q.y -= 1.1, q));
    st.pops.forEach(q => {
      x.font = `800 ${Math.round(22 * k)}px system-ui, sans-serif`;
      x.strokeStyle = `rgba(24,14,2,${q.a * 0.5})`; x.lineWidth = 5 * k;
      x.strokeText('+1', q.x, q.y);
      x.fillStyle = `rgba(255,232,150,${q.a})`; x.fillText('+1', q.x, q.y);
    });
  }

  function draw() {
    if (!st) return;
    // the margins either side of the column
    x.fillStyle = '#0b1b10'; x.fillRect(0, 0, CW, H);
    x.save();
    x.translate(OFF, 0);
    x.beginPath(); x.rect(0, 0, W, H); x.clip();
    if (st.shake > 0.4) x.translate((Math.random() - 0.5) * st.shake, (Math.random() - 0.5) * st.shake);
    const k = SCALE(), th = 75 * k, bkh = 35 * k;

    // the river: generated mud, tiled
    x.fillStyle = '#8a5f29'; x.fillRect(0, 0, W, H);
    if (mudTile) {
      const TS = 420 * Math.max(1, k * 0.9);
      let dx = -(((st.dist * 0.75) % TS) + TS) % TS;
      for (; dx < W; dx += TS)
        for (let dy = 0; dy < H; dy += TS) x.drawImage(mudTile, dx, dy, TS, TS);
    }

    // far bank — ⚠️ the BANK goes down first. The canopy's scalloped underside is a clip, so
    //    wherever it dips it reveals whatever was painted beneath: with the canopy drawn first
    //    that was open mud, which put brown humps up inside the tree line.
    if (art.bank) tile(art.bank, th - bkh * 0.5, bkh * 1.5, st.dist * 0.75, W, 1, true);
    drawCanopy(th);
    if (art.bank) tile(art.bank, th, bkh, st.dist * 0.75, W, 1, true);
    // the canopy throws a shadow down onto the bank below it
    const cs = x.createLinearGradient(0, th, 0, th + bkh * 0.8);
    cs.addColorStop(0, 'rgba(12,36,20,.45)'); cs.addColorStop(1, 'rgba(12,36,20,0)');
    x.fillStyle = cs; x.fillRect(0, th, W, bkh * 0.8);
    shoreline(th + bkh, 1);

    st.pipes.forEach(p => drawPipe(p));

    st.parts.forEach(p => {
      x.fillStyle = `rgba(120,88,48,${p.a})`;
      x.beginPath(); x.arc(p.x, p.y, p.r, 0, 7); x.fill();
    });
    drawBuffalo();

    // near bank, mirrored
    x.save(); x.translate(0, H); x.scale(1, -1);
    if (art.bank) tile(art.bank, th - bkh * 0.5, bkh * 1.5, st.dist * 0.75, W, 1, true);
    drawCanopy(th);
    if (art.bank) tile(art.bank, th, bkh, st.dist * 0.75, W, 1, true);
    x.fillStyle = cs; x.fillRect(0, th, W, bkh * 0.8);
    x.restore();
    shoreline(H - (th + bkh), -1);

    if (st.flash > 0) { x.fillStyle = `rgba(255,255,255,${st.flash * 0.16})`; x.fillRect(0, 0, W, H); }
    hud();
    x.restore();
    // a soft edge so the column does not look pasted on
    if (OFF > 0) {
      x.fillStyle = 'rgba(0,0,0,.35)';
      x.fillRect(OFF - 3, 0, 3, H); x.fillRect(OFF + W, 0, 3, H);
    }
  }

  // ⚠️⚠️ FIXED TIMESTEP, VARIABLE DRAW. The physics advance in whole 1/60s steps so a 24fps
  //    Oppo and a 120fps laptop simulate the identical arc; only the number of frames drawn
  //    differs. 🚫 Do not "simplify" this back to `step(elapsedFrames)`.
  // ⚠️ Two guards, and both are load-bearing:
  //    - the elapsed time is CLAMPED before it is banked, so a tab backgrounded for ten
  //      seconds does not arrive with 600 frames of gravity owed and teleport the buffalo
  //      through a gate;
  //    - the step count is capped, and anything still owed after that is DROPPED rather than
  //      carried, so a device that cannot keep up runs slightly slow instead of spiralling
  //      further behind on every frame.
  const STEP_MS = 1000 / 60;
  let acc = 0;
  function loop(ts) {
    const elapsed = lastT ? Math.min(250, ts - lastT) : STEP_MS;
    lastT = ts;
    acc += elapsed;
    let steps = 0;
    while (acc >= STEP_MS && steps < 8) {
      step(1); acc -= STEP_MS; steps++;
      if (dead) return;               // die()/win() already painted the final frame
    }
    if (acc >= STEP_MS) acc = 0;      // fell behind: drop the backlog, never fast-forward
    draw();
    raf = requestAnimationFrame(loop);
  }

  // ⚠️ A backgrounded tab stops rAF; without this the first frame back carries the whole gap.
  const onVis = () => { if (!document.hidden) lastT = 0; };
  // the Oppo's address bar sliding away fires a resize, and orientationchange needs a beat
  const onOrient = () => setTimeout(() => { fit(); draw(); }, 120);

  let ro = null;
  if (typeof ResizeObserver !== 'undefined') {
    // ⚠️ The HOST is observed, not the window. That is what lets this run inside a modal, and
    //    it also catches a phone's address bar collapsing, which fires no resize event.
    ro = new ResizeObserver(() => { fit(); draw(); });
    ro.observe(host);
  } else {
    window.addEventListener('resize', onOrient);
  }
  document.addEventListener('visibilitychange', onVis);
  window.addEventListener('orientationchange', onOrient);

  let destroyed = false;
  fit();
  makeMud();
  loadArt().then(missing => {
    if (destroyed) return;
    // 🚫 A missing asset must never block a student. Every draw call guards for it and falls
    //    back to flat colour, so the game is playable and the console says what is missing.
    if (missing.length) console.warn('[river-run] assets missing:', missing.join(', '));
    reset();
    onReady?.();
    raf = requestAnimationFrame(loop);
  });

  return {
    flap,
    // ⚠️ READ-ONLY, AND IT EXISTS FOR `scripts/check-river-run.mjs`. That harness flies the
    //    buffalo with an autopilot to prove the difficulty curve is actually clearable — the
    //    one question a green build cannot answer, and the one I cannot answer by eye because
    //    nobody can watch a hundred gates on every tuning change.
    // 🚫 Nothing in the app may call this, and it must never return `st` itself: handing out
    //    the live state is how a UI ends up writing to the game's physics.
    peek: () => st && {
      by: st.by, vy: st.vy, score: st.score, H,
      bx: buffBox().x, pipeW: pipeW(), buffH: animalH(), playH: playH(),
      flapV: -T.flapA * animalH(), gravity: T.gravityA * animalH(),
      maxFall: T.maxFallA * animalH(), gap: gapH(),
      sp: speed(), bankH: bankH(), halfBox: (buffBox().y2 - buffBox().y) / 2,
      pipes: st.pipes.map(p => ({ x: p.x, top: p.top, gap: p.gap })),
    },
    destroy() {
      destroyed = true;
      cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener('resize', onOrient);
      window.removeEventListener('orientationchange', onOrient);
      document.removeEventListener('visibilitychange', onVis);
      st = null;
    },
  };
}
