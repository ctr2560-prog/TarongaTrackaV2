// WdSymbol — one AAC symbol, with the old emoji as a fallback.
//
// ⚠️⚠️ WHY THIS EXISTS, AND IT IS THE POINT OF THE WHOLE MODE. The focus prompts and the
// soundboard used EMOJI. 🔎 means *search* to most people and nothing at all to a student on
// PODD, PCS/Boardmaker, Compic or Widgit, and every platform draws them differently — so the
// one part of the app built for students with little or no speech was speaking a language they
// do not read. These are Mulberry symbols: a real AAC set, drawn for this purpose.
// See public/symbols/CREDITS.md for the licence. 🚫 Never recolour or redraw one.
//
// ⚠️ A SYMBOL NEVER REPLACES THE WORD. Every caller renders the label beside it, which is how
// AAC works and how a symbol a student does not know still teaches them the word.
//
// ⚠️ The emoji stays as an onError fallback, deliberately. A school network that blocks or
// mangles the SVG leaves a student with a picture rather than an empty square, and the symbol
// is decorative to a screen reader either way — the label carries the meaning.
import { useState } from 'react';

export default function WdSymbol({ name, fallback, className = 'wd-ico' }) {
  const [failed, setFailed] = useState(false);
  if (failed || !name) return <span className={className} aria-hidden="true">{fallback}</span>;
  return (
    <span className={className} aria-hidden="true">
      <img src={`/symbols/${name}.svg`} alt="" draggable="false" onError={() => setFailed(true)} />
    </span>
  );
}
