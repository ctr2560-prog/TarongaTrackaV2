import WdSymbol from './Symbol';

// BigChoice — one large icon-and-label target, used for the focus prompts.
//
// ⚠️ These NAVIGATE, they do not toggle: tapping one moves straight to filming. It used to carry
// `aria-pressed`, which told a screen reader it was a two-state control that was never on — the
// state could not survive the screen change that the same tap caused. A plain button is the
// honest element. `toggle` opts a caller in to real toggle semantics (the soundboard does that
// itself, with a visible tick as well as the state, so the selection is never colour-only).
//
// ⚠⚠ TAPPING DOES NOT SPEAK THE LABEL, AND MUST NOT. It used to, on the reasoning that
// exploring the choices should not require reading them - but these NAVIGATE, so there is no
// exploring: the tap commits and the next screen opens. That screen is titled "Your turn" with
// the chosen label as its lead and narrates both, so the student heard "What I like." / "Your
// turn. What I like." - the choice twice in the same voice.
// ⚠️ The soundboard is a DIFFERENT component (Soundboard.jsx) and it keeps its echo, because
// there the tap exists precisely to say the word aloud for the student. 🚫 Do not "restore
// consistency" by giving this one its voice back.
export default function BigChoice({ icon, symbol, label, selected, onClick, toggle = false }) {
  return (
    <button
      className="wd-choice"
      {...(toggle ? { 'aria-pressed': !!selected } : {})}
      onClick={() => onClick?.()}
    >
      {/* Decorative — the label already says it, so announcing both is noise. */}
      <WdSymbol name={symbol} fallback={icon} />
      <span>{label}</span>
    </button>
  );
}
