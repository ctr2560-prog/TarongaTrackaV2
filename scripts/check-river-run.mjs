// Headless check on the River Run engine (src/screens/missions/riverRun.js).
//
// ⚠️⚠️ WHAT THIS IS FOR. The game is a hundred gates long and the back half is where it gets
//    hard, so "is it clearable?" cannot be answered by playing it once, and cannot be answered
//    by a green build at all. This stubs the canvas, flies the buffalo with an autopilot, and
//    reports what happened. Run it after ANY change to the tuning table or the gate placement.
//
//      node scripts/check-river-run.mjs
//
// ⚠️ It stubs `window` and `document`, not just `globalThis` — the engine reads
//    `window.devicePixelRatio` and `document.hidden`, and a harness that silently skips the
//    code under test looks exactly like a harness that passes.
// 🚫 It proves nothing about how the game LOOKS or FEELS, and nothing about a real phone.
const noop = () => {};
// ⚠️⚠️ THE STUB MUST REPORT THE REAL ARTWORK'S OPAQUE BOUNDS, OR THIS HARNESS LIES. The
//    engine measures each sprite's hitbox at load, so a stub returning "every pixel is opaque"
//    gives the buffalo a box 4x too tall and it dies on its first flap — which is exactly what
//    happened, and for twenty minutes it looked like a bug in the game.
// Measured from public/images/*.webp on 2026-12-05 (sips to a 240px PNG, then an alpha scan):
//    buffalo  opaque 0.375 of width, 0.225 of height, centred at (0.50, 0.481)
//    pipe     opaque 0.193 of width, 0.617 of height, centred at (0.474, 0.498)
// 🚫 If an asset is redrawn, re-measure. The numbers below are not guesses.
// ⚠️ Expressed as the exact opaque pixel rows/columns of a 240px sample, not as fractions:
//    rounding fractions back to pixels inflated the buffalo's measured height by 1.8% and the
//    harness then reported physics values that did not match the real ones.
const SAMPLE = 240;
const BOUNDS = {
  'buffalo.webp': { x0: 75, x1: 164, y0: 89, y1: 142 },
  'pipe.webp':    { x0: 73, x1: 109, y0: 46, y1: 193 },
};
let lastDrawn = null;                       // which image the engine most recently sampled
const ctxStub = new Proxy({}, { get: (t, k) => {
  if (k === 'canvas') return {};
  if (k === 'measureText') return () => ({ width: 10 });
  if (k === 'drawImage') return (im) => { if (im && im.name) lastDrawn = im.name; };
  if (k === 'getImageData') return (ax, ay, w, h) => {
    const d = new Uint8ClampedArray(w * h * 4);
    const b = BOUNDS[lastDrawn];
    if (!b) return { data: d.fill(200) };    // the mud tile: fully opaque is correct
    const sc = w / SAMPLE;
    for (let y = Math.round(b.y0 * sc); y <= Math.round(b.y1 * sc); y++)
      for (let x = Math.round(b.x0 * sc); x <= Math.round(b.x1 * sc); x++) d[(y * w + x) * 4 + 3] = 255;
    return { data: d };
  };
  if (k === 'createLinearGradient' || k === 'createRadialGradient')
    return () => ({ addColorStop: noop });
  return noop;
}});
const mkCanvas = () => ({ width:0, height:0, style:{}, getContext: () => ctxStub });

globalThis.document = {
  hidden: false,
  createElement: () => mkCanvas(),
  addEventListener: noop, removeEventListener: noop,
};
globalThis.window = { devicePixelRatio: 2, addEventListener: noop, removeEventListener: noop };
globalThis.devicePixelRatio = 2;
globalThis.addEventListener = noop; globalThis.removeEventListener = noop;
globalThis.ResizeObserver = class { observe(){} disconnect(){} };
globalThis.Image = class {
  constructor(){ this.width = 2000; this.height = 2000; }
  // ⚠️ `name` is what lets the getImageData stub know which sprite is being scanned.
  set src(v){ this._s = v; this.name = v.split('/').pop(); setTimeout(() => this.onload?.(), 0); }
  get src(){ return this._s; }
};
let frames = [];
globalThis.requestAnimationFrame = (fn) => { frames.push(fn); return frames.length; };
globalThis.cancelAnimationFrame = () => { frames = []; };

const { createRiverRun, T } = await import('../src/screens/missions/riverRun.js');

// ⚠️⚠️ Math.random IS SEEDED, AND THE HARNESS IS USELESS WITHOUT IT. Gate heights are random,
//    so two unseeded runs face different courses and a score of 76 against 94 says nothing
//    about the change being tested. Seeded, every run of this file flies the same course, and
//    the frame-rate rows below are a real comparison rather than three different games.
function seedRandom(seed) {
  let x = seed >>> 0;
  Math.random = () => {
    x = (x * 1664525 + 1013904223) >>> 0;
    return x / 4294967296;
  };
}

// ── one game, flown by an autopilot ──────────────────────────────────────────
// ⚠️ The autopilot PREDICTS where it will be when it reaches the gate and flaps if that is
//    below the gap. A reactive "flap when below centre" controller dies around gate 16 and
//    says nothing about the game — it is the autopilot that is bad. 🚫 Do not read a low score
//    here as the game being unclearable without first checking the controller.
async function run({ fps = 60, autopilot = true, maxSec = 900, W = 390, H = 788, log = null }) {
  seedRandom(20261205);                 // same course for every run, see seedRandom above
  const host = { clientWidth: W, clientHeight: H };
  const canvas = mkCanvas();
  const out = { ready: false, started: false, final: 0, rows: [], drift: 0 };
  const game = createRiverRun({
    canvas, host,
    onReady: () => { out.ready = true; },
    onStart: () => { out.started = true; },
    onScore: (sc) => {
      const s = game.peek(); if (!s) return;
      // ⚠️ The harness recomputes the curve from the exported table and checks it against what
      //    the engine actually used. If these ever disagree, one of the two has drifted.
      const want = Math.min(s.buffH * phase(sc, T.gapStart, T.gapMid, T.gapEnd), s.playH * 0.78);
      out.drift = Math.max(out.drift, Math.abs(want - s.gap));
      if (log && log.includes(sc)) out.rows.push({
        gate: sc, gapPx: s.gap, gapN: s.gap / s.buffH, animal: s.buffH,
        grav: s.gravity, flap: s.flapV, maxFall: s.maxFall,
      });
    },
    onDead: (sc) => { out.dead = true; out.final = sc; },
    onWin:  (sc) => { out.won = true;  out.final = sc; },
  });
  await new Promise(r => setTimeout(r, 5));
  if (!out.ready) { game.destroy(); return out; }

  const dtms = 1000 / fps;
  let ts = 0;
  game.flap();
  for (let i = 0; i < maxSec * fps; i++) {
    const pending = frames; frames = [];
    if (!pending.length) break;
    ts += dtms;
    for (const fn of pending) fn(ts);
    if (out.dead || out.won) break;
    if (!autopilot) continue;
    const s = game.peek();
    if (!s) break;
    const next = s.pipes.find(p => p.x + s.pipeW > s.bx);
    // ⚠️ TWO THINGS THE CONTROLLER MUST MODEL, and both cost a round of debugging:
    //  1. THE LOOKAHEAD IS CAPPED. Uncapped, a gate four seconds away gives t≈270 frames and a
    //     predicted fall of 25,000px, so it flaps every frame and flies into the top bank.
    //  2. A FLAP OVERSHOOTS. One flap climbs flapV²/2g ≈ 84px, so a controller that flaps when
    //     it is 8px low ratchets upward 84px at a time and dies on the ceiling. It must refuse
    //     to flap when the climb would take it out of the top of the gap.
    // ⚠️ The cap scales with the frame rate. The engine normalises to 60fps internally, but
    //    the autopilot only gets ONE flap per real frame — at 24fps that is one chance every
    //    2.5 engine-frames, so a 60fps-sized lookahead makes it react far too late. It died at
    //    gate 0 at 24fps purely because of this, which looked like the game failing.
    const look = 14 * (60 / fps);
    const t = next ? Math.min(look, Math.max(1, (next.x - s.bx) / Math.max(0.1, s.sp))) : look;
    const rise = (s.flapV * s.flapV) / (2 * s.gravity);
    const land = s.by + s.vy * t + 0.5 * s.gravity * t * t;
    // the band the buffalo's CENTRE may occupy, at the gate or in open water
    const lo = next ? next.top + s.halfBox + 6 : s.bankH + s.halfBox + 8;
    const hi = next ? next.top + next.gap - s.halfBox - 6 : s.H - s.bankH - s.halfBox - 8;
    if (land > hi - 8 && (s.by - rise) > lo) game.flap();
  }
  game.destroy();
  return out;
}
function phase(score, a, mid, b) {
  const h = T.gates / 2;
  if (score <= h) return a + (mid - a) * (score / h);
  const p = Math.min(1, (score - h) / (T.gates * 0.45));
  return mid + (b - mid) * p;
}

// ── frame-rate independence, measured directly ───────────────────────────────
// ⚠️⚠️ THIS, NOT THE AUTOPILOT, IS THE FRAME-RATE TEST. Comparing autopilot scores across
//    frame rates conflates two things: whether the SIMULATION differs, and whether the pilot
//    can fly at that rate (it only gets one flap per real frame, so at 24fps it flies badly
//    however good the physics are). This flaps once and measures the arc, which is exact.
async function arc(fps) {
  seedRandom(20261205);
  const host = { clientWidth: 390, clientHeight: 788 };
  const game = createRiverRun({ canvas: mkCanvas(), host, onReady: () => {}, onDead: () => {}, onWin: () => {} });
  await new Promise(r => setTimeout(r, 5));
  const y0 = game.peek().by;
  game.flap();
  let ts = 0, peak = y0, last = y0;
  for (let i = 0; i < fps * 4; i++) {
    const pending = frames; frames = [];
    if (!pending.length) break;
    ts += 1000 / fps;
    for (const fn of pending) fn(ts);
    const s = game.peek(); if (!s) break;
    peak = Math.min(peak, s.by);
    if (s.by > last && s.by - y0 > 120) break;    // measured the climb and 120px of the fall
    last = s.by;
  }
  game.destroy();
  return { rise: y0 - peak };
}

const LOG = [1, 10, 25, 50, 75, 90, 99];
const r60  = await run({ fps: 60, log: LOG });
const nofl = await run({ fps: 60, autopilot: false, maxSec: 10 });
const desk = await run({ fps: 60, W: 1440, H: 850 });
const shrt = await run({ fps: 60, W: 360, H: 588 });

const fmt = (r) => `${r.ready ? '' : 'NOT READY '}${r.won ? 'WON' : r.dead ? 'died at gate ' + r.final : 'ran out at ' + r.final}`;
console.log('── does it run, and is a hundred gates clearable ────────────');
console.log('  390x788 phone  :', fmt(r60));
console.log('  1440x850 laptop:', fmt(desk));
console.log('  360x588 short  :', fmt(shrt));
console.log('  no input       :', fmt(nofl), '  (must die)');
console.log('  curve drift engine vs table:', r60.drift.toFixed(4), 'px  (must be ~0)');

console.log('\n── frame-rate independence: one flap, how high ──────────────');
const rises = [];
for (const fps of [24, 30, 50, 60, 120]) {
  const a = await arc(fps);
  rises.push(a.rise);
  console.log(`  ${String(fps).padStart(3)}fps : climbs ${a.rise.toFixed(2)} px`);
}
const spread = Math.max(...rises) - Math.min(...rises);
console.log(`  spread: ${spread.toFixed(2)} px  (must be under ~1px, or the device sets the arc)`);

if (r60.rows.length) {
  console.log('\n── the real difficulty table, 390x788 ──────────────────────');
  console.log('  gate   gap px   gap in buffaloes');
  for (const r of r60.rows)
    console.log(`  ${String(r.gate).padStart(4)}   ${r.gapPx.toFixed(0).padStart(6)}   ${r.gapN.toFixed(2).padStart(6)}`);
  const f = r60.rows[0];
  console.log('\n── physics in px, which must not have changed ──────────────');
  console.log(`  measured buffalo height : ${f.animal.toFixed(2)} px   (was estimated at 113.40)`);
  console.log(`  gravity                 : ${f.grav.toFixed(5)} px/frame²  (before: 0.70308)`);
  console.log(`  flap                    : ${(-f.flap).toFixed(3)} px/frame    (before: -11.340)`);
  console.log(`  max fall                : ${f.maxFall.toFixed(4)} px/frame   (before: 14.8554)`);
}
