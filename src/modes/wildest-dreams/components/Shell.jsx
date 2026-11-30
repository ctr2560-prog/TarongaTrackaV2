import { useEffect, useRef, useState } from 'react';
import { speak, readAloudOn, setReadAloud } from '../speech';
import '../wildestDreams.css';

// Shell — the frame every Wildest Dreams screen sits in.
//
// Deliberately plain: one column, one idea, a big heading and an optional progress row. There is
// no persistent chrome, no points counter and no timer, because none of those help a student
// decide what to do next and all of them add something to ignore.
//
// `onBack` renders a large back control rather than a small chevron, since it is a real
// destination for a student who taps the wrong thing.
//
// Two things here are accessibility machinery rather than layout:
//
//   1. FOCUS. Changing phase swaps the whole screen but leaves the DOM node that had focus
//      unmounted, which drops a screen reader user back to the top of the document and restarts
//      a switch user's scan. The heading takes focus on every screen change so both land where
//      the new screen begins. `tabIndex={-1}` makes it focusable without adding a tab stop, and
//      because the focus is programmatic `:focus-visible` does not fire, so nobody sees a ring
//      appear on a heading they did not click.
//   2. READ ALOUD. The title and lead are spoken on arrival when the toggle is on.
// ⚠️ `clip` is the recorded narration for this screen, a key or a list of keys played in
//    order. Without it the title and lead fall to the synthesiser — which is what every
//    screen did until 2026-11-30, so a student heard a human say "Koala" and a robot say
//    "Watch the Koala. Take your time."
export default function Shell({ title, lead, children, onBack, backLabel = 'Back', progress, clip = null }) {
  const headingRef = useRef(null);
  const [aloud, setAloud] = useState(readAloudOn);

  // ⚠️ No cancel-on-cleanup here. It used to `return cancelSpeech`, which fired a cancel() on
  // every screen change — landing in the same window as the next screen's speak() and wedging the
  // synthesiser, so nothing was read at all. speak() cancels a line that is genuinely still
  // playing anyway, so the cleanup was doing nothing the next call did not already do.
  // ⚠️⚠️ DEPEND ON THE JOINED KEY, NEVER ON `clip` ITSELF. A caller passes an array literal
  //    (`['wd-watch', stop.voice, 'wd-watch-lead']`), which is a NEW identity on every render,
  //    so listing `clip` would re-run this effect every render and the narration would repeat
  //    over and over. The joined string is stable for the same clips.
  const clipKey = Array.isArray(clip) ? clip.join('|') : (clip || '');
  useEffect(() => {
    headingRef.current?.focus();
    speak([title, lead].filter(Boolean).join('. '), { auto: true, clip });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, lead, clipKey]);

  const toggleAloud = () => {
    const next = !aloud;
    setAloud(next);
    setReadAloud(next);
    if (next) speak([title, lead].filter(Boolean).join('. '), { clip });
  };

  return (
    <div className="wd-root">
      <div className="wd-page">
        <div className="wd-topline">
          {onBack ? (
            <button className="wd-skip" onClick={onBack} style={{ paddingLeft:0 }}>
              ← {backLabel}
            </button>
          ) : <span />}

          {/* Not hidden behind a settings screen: a student or aide needs it in one tap. */}
          <button className="wd-aloud" onClick={toggleAloud} aria-pressed={aloud}
                  aria-label={aloud ? 'Reading aloud is on. Turn it off.' : 'Reading aloud is off. Turn it on.'}>
            <span aria-hidden="true">{aloud ? '🔊' : '🔇'}</span>
          </button>
        </div>

        {/* Progress is shown as dots rather than "3 of 8" — a count invites a student to feel
            behind. Labelled for screen readers, where the number genuinely helps.

            ⚠️ Dots count animals FILMED, not the current animal's position in the list. They used
            to do the latter, which meant filming the last animal first lit every dot and
            announced "Stop 8 of 8" — telling a student they had finished when they had done one.
            Position is meaningless here anyway, since animals can be filmed in any order.
            The hollow ring marks the one being worked on now. */}
        {progress && (
          <div className="wd-dots" role="img" aria-label={progress.label}>
            {Array.from({ length: progress.total }).map((_, i) => (
              <span key={i} className={`wd-dot ${i < progress.done ? 'wd-dot-on' : ''}${i === progress.done && progress.active ? ' wd-dot-now' : ''}`} />
            ))}
          </div>
        )}

        {title && <h1 className="wd-h1" ref={headingRef} tabIndex={-1}>{title}</h1>}
        {lead && <p className="wd-lead">{lead}</p>}
        {children}
      </div>
    </div>
  );
}
