// ⚠️⚠️ ONE COUNTDOWN, USED EVERYWHERE A STUDENT WATCHES TIME RUN DOWN. There were four
//    separate timers in this app and they looked like four different products: the Human
//    Knot on the Concert Lawn challenge screen, and the Bushwalk, Concert Lawn and Tiger
//    overlays on the observation screen. All four were a flat number at 3.8-5rem with a
//    "Start Timer" button under it. 🚫 Do not hand-roll a fifth — import this.
//
// ⚠️ THE CONTENT AROUND IT STAYS PER-SUBJECT AND PER-ANIMAL. This component is the dial
//    only. The instructions above it differ for PDHPE, maths, English and science on
//    purpose, and merging those would collapse four different lessons into one.
//    🚫 Never move the instruction text in here "for consistency".
//
// ⚠️ pathLength={1} so the dash maths is in fractions. 🚫 Never hardcode the circumference
//    — that is a standing rule in this repo.
//
// ⚠️ NO LABEL, NO RUNNING NARRATION. Every one of the four used to carry a heading naming
//    the timer, a button reading "Start Timer" beneath that heading, and a line of prose
//    while it ran ("Listening now… stay still.", "Walk on the grass now…"). The ring
//    emptying IS the running state. 🚫 Do not add a line of text to say what the ring is
//    already showing.

const RING_ACCENT = {
  green: 'rgba(100,220,140,0.9)',
  white: 'rgba(255,255,255,0.92)',
};

/**
 * seconds  - seconds remaining
 * total    - the full duration, for the ring fraction
 * active   - counting down
 * done     - finished
 * onStart  - called by the Start button; omit it and no button renders
 * size     - px, default 180
 * accent   - 'green' (the Concert Lawn challenge) or 'white' (the dark observation overlays)
 * startLabel - the Start button's text. Keep it to one or two words.
 * doneLabel  - what sits in the ring when it finishes
 */
export default function CountdownRing({
  seconds, total, active, done, onStart,
  size = 180, accent = 'white', startLabel = 'Start', doneLabel = "Time's up",
}) {
  const base = RING_ACCENT[accent] || RING_ACCENT.white;
  // ⚠️ Under 30s on a long timer, or under 10s on a short one, goes amber. A fixed 30s
  //    threshold on a 30-second timer would be amber from the first tick.
  const warnAt = total > 90 ? 30 : 10;
  const warn   = active && !done && seconds <= warnAt;
  const stroke = done ? base : warn ? '#FFD54F' : base;
  // ⚠️ Clamped: a stale `seconds` larger than `total` (which a hot reload can produce) would
  //    otherwise hand strokeDasharray a number above 1 and draw nonsense.
  const frac = done ? 1 : Math.max(0, Math.min(1, total > 0 ? seconds / total : 0));
  const label = done
    ? doneLabel
    : total >= 60
      ? `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
      : String(seconds);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <div style={{ position: 'relative', width: size, height: size }}>
        <svg viewBox="0 0 100 100" style={{ width: '100%', height: '100%', transform: 'rotate(-90deg)' }}>
          <circle cx="50" cy="50" r="44" fill="none" stroke="rgba(255,255,255,0.13)" strokeWidth="7" />
          <circle cx="50" cy="50" r="44" fill="none" pathLength={1}
            stroke={stroke} strokeWidth="7" strokeLinecap="round"
            strokeDasharray={`${frac} 1`}
            style={{ transition: 'stroke-dasharray 0.95s linear, stroke 0.3s' }} />
        </svg>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {/* ⚠️ The finished word does not fit at the clock's size — "Time's up" at 2.5rem is
              wider than the ring's interior and would spill over the stroke. */}
          <div style={{
            fontSize: done ? `${size * 0.0081}rem` : `${size * 0.0139}rem`,
            fontWeight: 800, fontVariantNumeric: 'tabular-nums', lineHeight: 1,
            color: done ? base : warn ? '#FFD54F' : 'white', textAlign: 'center', padding: '0 0.5rem',
          }}>
            {label}
          </div>
        </div>
      </div>
      {!active && !done && onStart && (
        <button onClick={onStart}
          style={{ marginTop: '0.9rem', padding: '0.6rem 2.2rem', borderRadius: '40px',
            border: `1px solid ${accent === 'green' ? 'rgba(100,220,140,0.45)' : 'rgba(255,255,255,0.35)'}`,
            background: accent === 'green' ? 'rgba(100,220,140,0.16)' : 'rgba(255,255,255,0.14)',
            color: accent === 'green' ? 'rgba(160,240,190,0.95)' : 'white',
            fontWeight: 700, fontSize: '0.9rem', cursor: 'pointer', letterSpacing: '0.06em' }}>
          {startLabel}
        </button>
      )}
    </div>
  );
}
