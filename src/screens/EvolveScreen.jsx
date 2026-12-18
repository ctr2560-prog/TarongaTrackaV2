import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { useStudent } from '../context/StudentContext';
import { EVOLVE_CHAPTERS, EVOLVE_STORY_ORDER, EVOLVE_CHAPTER_WORDS as WORDS, EVOLVE_THEME as T, EVOLVE_MIN_WORDS } from '../data/evolveAnimals';
import { buildEvolveFilm, startChapterRecording, describeMime, EVOLVE_VIDEO_ASPECT, EVOLVE_CAPTURE_ASPECT } from '../utils/evolveFilm';
import { doc, getDoc, updateDoc, setDoc, addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { ref as storageRef, uploadBytesResumable } from 'firebase/storage';
import { db, storage } from '../firebase';
import { normaliseCode, safeStudentId } from '../utils/helpers';
import { evolveSouvenirLink, canWriteNfcTag, writeNfcTag } from '../utils/evolveSouvenir';
import { mintStudentMedia } from '../utils/useSignedMedia';

const CLIP_SECONDS = 30;
const WATCH_SECONDS = 60;
const INTRO_KEY = 'evolveIntroSeen';

// ── Reflection drafts (offline safety) ───────────────────────────────────────────────────────
// ⚠️ The zoo has patchy reception, and a chapter cannot be completed until its clip is in
// Storage. That gate used to take the WRITING down with it: `saveChapter` ran after the upload,
// so with no signal the reflection sat in React state next to a blob in a ref and neither was
// persisted anywhere. A reload, a closed tab, or a phone evicting a backgrounded tab lost the
// student's writing as well as their film, and they re-wrote from scratch.
//
// The writing is a few hundred bytes of text, so it does not need to wait for anything. It is
// kept here as the student types and pushed to Firestore the moment it is valid, independently
// of the clip. The clip gate is unchanged — a chapter is still not `completed` without its film.
// ⚠️ A stored reflection is `${writeLead} ${body}`, but the textarea holds only the body — the
// lead is rendered beside it. Putting the stored value straight back would say it twice
// ("I will / I will plant something"). Same trap as evolveCertificates.js.
function stripLead(reflection, lead) {
  if (!reflection) return '';
  if (!lead) return reflection;
  const re = new RegExp('^\\s*' + lead.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b\\s*', 'i');
  const out = reflection.replace(re, '').trim();
  return out || reflection;
}

const DRAFT_KEY = (code, sid) => `evolveDrafts_${code}_${sid}`;

function readDrafts(code, sid) {
  if (!code || !sid) return {};
  try { return JSON.parse(localStorage.getItem(DRAFT_KEY(code, sid)) || '{}'); }
  catch { return {}; }
}

function writeDraft(code, sid, chapterId, text) {
  if (!code || !sid) return;
  try {
    const all = readDrafts(code, sid);
    if (text) all[chapterId] = text; else delete all[chapterId];
    localStorage.setItem(DRAFT_KEY(code, sid), JSON.stringify(all));
  } catch { /* private mode or quota — the Firestore write is still attempted */ }
}

// Shown once, before the first chapter. Stage 6 students should know what they have walked
// into and why, without reading a briefing.
const INTRO_STEPS = [
  { n: '1', title: 'Walk',  body: 'Five animals, five chapters of one story. They open in order, as you reach each animal.' },
  { n: '2', title: 'Write', body: 'Watch for a minute, then write something honest. Nobody marks it.' },
  { n: '3', title: 'Film',  body: 'Say one line to camera. Thirty seconds, that is all.' },
];
const wordCount = t => (t.trim().match(/\b[\w']+\b/g) || []).length;

// 8 lowercase base36 characters (~41 bits). Enough that a souvenir URL cannot be guessed, short
// enough that the whole link still fits an NTAG213 tag with room to spare.
function makeSouvenirToken() {
  const a = new Uint8Array(6);
  (window.crypto || window.msCrypto).getRandomValues(a);
  return Array.from(a).map(n => n.toString(36).padStart(2, '0')).join('').slice(0, 8);
}

function Shell({ children, onHome, scroll = true }) {
  // ⚠️⚠️ THE WHITE CUSHION UNDER THE KEYBOARD (Cameron, iPhone, 2026-11-12).
  //
  // This shell is `position:fixed; inset:0`, which is sized against the LAYOUT viewport. When
  // iOS opens the keyboard it shrinks the VISUAL viewport and scrolls the page, so the fixed
  // box no longer covers everything on screen and whatever sits behind it shows through.
  // Nothing in global.css ever set a background on html or body, so what showed through was
  // the browser default: a white slab under the writing screen, exactly where a student is
  // looking while they type.
  //
  // Painting the page itself fixes it at the source, and kills the white flash on rubber-band
  // overscroll too. `deep` is the top of the same gradient, so the join is invisible.
  // 🚫 Do not "fix" this by swapping the shell to 100dvh instead — dvh tracks the keyboard, so
  //    the whole layout would resize and jump under the student's thumbs mid-sentence.
  useEffect(() => {
    const html = document.documentElement, body = document.body;
    const prevHtml = html.style.background, prevBody = body.style.background;
    const prevScheme = body.style.colorScheme;
    html.style.background = T.deep;
    body.style.background = T.deep;
    // So iOS paints its own scroll and keyboard surfaces dark rather than white.
    body.style.colorScheme = 'dark';
    return () => {
      html.style.background = prevHtml;
      body.style.background = prevBody;
      body.style.colorScheme = prevScheme;
    };
  }, []);

  return (
    <div style={{ position:'fixed', inset:0, background:T.bgGradient, overflowY: scroll ? 'auto' : 'hidden', fontFamily:'var(--t-font)' }}>
      {onHome && (
        <button onClick={onHome}
          style={{ position:'absolute', top:'1rem', right:'1rem', zIndex:60, background:'rgba(0,0,0,0.35)', border:`1px solid ${T.border}`, color:T.text, padding:'0.4rem 0.9rem', borderRadius:999, cursor:'pointer', fontSize:'0.8rem', fontWeight:600, backdropFilter:'blur(8px)' }}>
          Home
        </button>
      )}
      {children}
      <style>{`
        /* ⚠️ Driven from the film's own geometry (see EVOLVE_VIDEO_ASPECT) so the preview can never
           disagree with what the film shows. It was hard-coded 9/16 while the film used 0.706. */
        :root { --ev-video-aspect: ${EVOLVE_VIDEO_ASPECT}; --ev-capture-aspect: ${EVOLVE_CAPTURE_ASPECT}; }
        .ev-horizon {
          position: fixed; left: 0; right: 0; bottom: 0; height: 55vh; pointer-events: none; z-index: 0;
          background: radial-gradient(135% 78% at 50% 100%, rgba(255,183,77,0.42) 0%, rgba(216,110,64,0.20) 34%, rgba(120,60,90,0.10) 58%, transparent 78%);
        }
        .ev-wrap { position: relative; z-index: 1; max-width: 660px; margin: 0 auto; padding: 3rem 1.15rem 4rem; }

        .ev-head { text-align: center; margin-bottom: 2.25rem; }
        .ev-eyebrow {
          font-size: 0.58rem; font-weight: 800; letter-spacing: 0.26em; text-transform: uppercase;
          color: rgba(232,179,60,0.75); margin-bottom: 0.9rem;
        }
        .ev-title { color: #F3EDE2; font-size: clamp(2.4rem, 9vw, 3.4rem); margin: 0 0 0.35rem; letter-spacing: 0.04em; }
        .ev-sub { color: rgba(243,237,226,0.6); font-size: 0.95rem; margin: 0; font-style: italic; }
        .ev-progress {
          display: flex; align-items: center; justify-content: center; gap: 0.7rem; margin-top: 1.1rem;
          font-size: 0.62rem; font-weight: 700; letter-spacing: 0.2em; text-transform: uppercase;
          color: rgba(243,237,226,0.5);
        }
        .ev-rule { flex: 0 0 44px; height: 1px; background: rgba(232,179,60,0.35); }

        .ev-how {
          background: none; border: none; cursor: pointer; font-family: inherit;
          margin-top: 0.85rem; padding: 0; font-size: 0.72rem; font-weight: 600;
          color: rgba(232,179,60,0.72); letter-spacing: 0.04em;
          border-bottom: 1px solid rgba(232,179,60,0.32); padding-bottom: 1px;
        }
        .ev-how:hover { color: #E8B33C; }

        .ev-intro { max-width: 520px; padding-top: 3.5rem; text-align: left; }
        .ev-intro .ev-eyebrow, .ev-intro .ev-title { text-align: center; }
        .ev-intro .ev-title { margin-bottom: 1.4rem; }
        .ev-intro-lede {
          font-size: 1.02rem; line-height: 1.7; color: rgba(243,237,226,0.8);
          margin: 0 0 2.2rem; text-wrap: pretty;
        }
        .ev-steps { list-style: none; margin: 0 0 2rem; padding: 0; display: flex; flex-direction: column; gap: 1.25rem; }
        .ev-step { display: flex; gap: 1rem; align-items: flex-start; }
        .ev-step-n {
          flex: 0 0 30px; height: 30px; border-radius: 50%; background: rgba(232,179,60,0.12);
          border: 2px solid #E8B33C; color: #E8B33C;
          display: flex; align-items: center; justify-content: center;
          font-size: 0.82rem; font-weight: 800;
        }
        .ev-step-t {
          display: block; font-size: 1.02rem; font-weight: 700; color: #F3EDE2; margin-bottom: 0.15rem;
        }
        .ev-step-b { display: block; font-size: 0.9rem; line-height: 1.55; color: rgba(243,237,226,0.62); }
        .ev-intro-foot {
          font-size: 0.9rem; line-height: 1.6; color: rgba(243,237,226,0.55);
          border-top: 1px solid rgba(232,179,60,0.2); padding-top: 1.2rem; margin: 0 0 1.8rem;
        }
        .ev-intro-cta { align-self: stretch; width: 100%; text-align: center; margin-top: 0; }

        .ev-hero {
          width: 100%; aspect-ratio: 3 / 2; max-height: 46vh; overflow: hidden;
          border-radius: 18px; margin-bottom: 1.6rem; background: rgba(9,13,28,0.5);
          box-shadow: 0 18px 50px rgba(0,0,0,0.45);
        }
        .ev-hero img { width: 100%; height: 100%; object-fit: cover; display: block; }
        .ev-insight {
          font-size: clamp(1.15rem, 4.2vw, 1.42rem); line-height: 1.55; color: #F3EDE2;
          margin: 0 0 2rem; text-wrap: pretty; letter-spacing: 0.005em; text-align: center;
        }
        .ev-insight-cta { width: 100%; text-align: center; margin-top: 0; }

        .ev-watch { text-align: center; padding-top: 0.5rem; }
        .ev-watch-prompt {
          font-size: clamp(1.05rem, 3.8vw, 1.28rem); line-height: 1.55; color: #F3EDE2;
          margin: 0 0 2.2rem; text-wrap: pretty;
        }
        .ev-dial { position: relative; width: 190px; height: 190px; margin: 0 auto 1.6rem; }
        .ev-dial svg { width: 100%; height: 100%; transform: rotate(-90deg); }
        .ev-dial circle { fill: none; stroke-width: 5; stroke-linecap: round; }
        .ev-dial-track { stroke: rgba(243,237,226,0.13); }
        .ev-dial-fill {
          stroke: #E8B33C; stroke-dasharray: 1;
          transition: stroke-dashoffset 1s linear;
          filter: drop-shadow(0 0 7px rgba(232,179,60,0.5));
        }
        .ev-dial-mid {
          position: absolute; inset: 0; display: flex; flex-direction: column;
          align-items: center; justify-content: center; gap: 0.15rem;
        }
        .ev-dial-num {
          font-size: 3.4rem; font-weight: 300; color: #F3EDE2; line-height: 1;
          font-variant-numeric: tabular-nums;
        }
        .ev-dial-lbl {
          font-size: 0.6rem; font-weight: 800; letter-spacing: 0.22em; text-transform: uppercase;
          color: rgba(243,237,226,0.45);
        }
        .ev-watch-hint {
          font-size: 0.92rem; line-height: 1.55; color: rgba(243,237,226,0.6);
          margin: 0 0 1.8rem; text-wrap: pretty;
        }
        .ev-skip {
          display: block; margin: 0.9rem auto 0; background: none; border: none; cursor: pointer;
          font-family: inherit; font-size: 0.78rem; color: rgba(243,237,226,0.42);
          border-bottom: 1px solid rgba(243,237,226,0.2); padding-bottom: 1px;
        }
        .ev-skip:hover { color: rgba(243,237,226,0.7); }

        /* ── Making your film ──
           This screen is held for ~45s with nothing else to do, so it earns some care. The dial
           is deliberately the SAME component as the 60-second watch screen, so the gesture that
           meant "wait here, this is part of it" is already familiar by the time they reach it. */
        .ev-make {
          min-height: 100dvh; display: flex; flex-direction: column;
          align-items: center; justify-content: center; text-align: center;
          max-width: 440px; margin: 0 auto; padding: 2.5rem 1.25rem;
        }
        .ev-make-title { color: #F3EDE2; font-size: clamp(1.75rem, 7vw, 2.3rem); margin: 0 0 0.5rem; }
        .ev-make-sub {
          color: rgba(243,237,226,0.58); font-size: 0.92rem; line-height: 1.6;
          margin: 0 0 2.2rem; text-wrap: pretty;
        }
        .ev-make .ev-dial { margin-bottom: 0.4rem; }
        /* A slow breath behind the dial so a stalled percentage still feels alive. */
        .ev-make-glow {
          position: absolute; inset: -22%; border-radius: 50%; pointer-events: none;
          background: radial-gradient(circle, rgba(232,179,60,0.20) 0%, rgba(232,179,60,0) 68%);
          animation: evBreathe 3.4s ease-in-out infinite;
        }
        @keyframes evBreathe {
          0%, 100% { opacity: 0.45; transform: scale(0.94); }
          50%      { opacity: 1;    transform: scale(1.06); }
        }
        .ev-make-stage {
          font-size: 0.6rem; font-weight: 800; letter-spacing: 0.22em; text-transform: uppercase;
          color: rgba(232,179,60,0.8); margin: 0 0 1.9rem; min-height: 1em;
        }

        .ev-make-list { list-style: none; margin: 0; padding: 0; width: 100%; }
        .ev-make-row {
          display: flex; align-items: center; gap: 0.8rem; text-align: left;
          padding: 0.5rem 0.8rem; border-radius: 10px;
          transition: background 0.5s ease, opacity 0.5s ease;
          opacity: 0.45;
        }
        .ev-make-tick {
          flex: 0 0 19px; width: 19px; height: 19px; border-radius: 50%;
          border: 1.5px solid rgba(243,237,226,0.25); color: transparent;
          display: flex; align-items: center; justify-content: center;
          font-size: 0.6rem; font-weight: 800;
          transition: border-color 0.4s, background 0.4s, color 0.4s;
        }
        .ev-make-name { font-size: 0.92rem; color: rgba(243,237,226,0.75); }
        .ev-make-row.is-done { opacity: 1; }
        .ev-make-row.is-done .ev-make-tick {
          border-color: rgba(232,179,60,0.55); background: rgba(232,179,60,0.16); color: #E8B33C;
        }
        .ev-make-row.is-now { opacity: 1; background: rgba(232,179,60,0.09); }
        .ev-make-row.is-now .ev-make-name { color: #F3EDE2; font-weight: 700; }
        .ev-make-row.is-now .ev-make-tick {
          border-color: #E8B33C; animation: evTickPulse 1.7s ease-in-out infinite;
        }
        @keyframes evTickPulse {
          0%, 100% { box-shadow: 0 0 0 2px rgba(232,179,60,0.16); }
          50%      { box-shadow: 0 0 0 8px rgba(232,179,60,0); }
        }
        .ev-make-foot {
          margin: 2.1rem 0 0; font-size: 0.8rem; line-height: 1.6;
          color: rgba(243,237,226,0.42); text-wrap: pretty;
        }
        @media (prefers-reduced-motion: reduce) {
          .ev-make-glow, .ev-make-row.is-now .ev-make-tick { animation: none; }
        }

        .ev-prompt { margin-bottom: 1.5rem; }
        .ev-prompt-lead {
          font-size: clamp(1.15rem, 4.2vw, 1.38rem); font-weight: 700; text-align: center;
          color: #F3EDE2; line-height: 1.45; margin: 0.4rem 0 1.4rem; text-wrap: pretty;
        }
        .ev-prompt-body {
          font-size: 1rem; line-height: 1.65; color: rgba(243,237,226,0.78);
          margin: 0 0 0.9rem; text-wrap: pretty;
        }
        .ev-prompt-body:last-child { margin-bottom: 0; }

        /* ⚠️ THE PREVIEW MUST SHOW WHAT THE FILM WILL SHOW, AND TWICE NOW IT HAS NOT.
           It was aspect-ratio 9/16 with a comment claiming it matched the stitcher; the film's
           video area is actually 0.706, not 0.563. And it was object-fit cover, which crops the
           sides off a landscape stream, so a student framed themselves inside a window far
           tighter than the film used and what they saw while filming was the most zoomed-in view
           in the whole system. The aspect now comes from EVOLVE_VIDEO_ASPECT, and contain matches
           the stitcher's fit-the-whole-frame behaviour for wide clips.
           Do not change either back without changing drawFrame in evolveFilm.js to match. */
        .ev-say {
          background: rgba(232,179,60,0.08); border: 1px solid rgba(232,179,60,0.24);
          border-radius: 12px; padding: 0.9rem 1.1rem; margin-bottom: 1rem;
        }
        .ev-say-label {
          font-size: 0.56rem; font-weight: 800; letter-spacing: 0.2em; text-transform: uppercase;
          color: rgba(232,179,60,0.8); margin-bottom: 0.4rem;
        }
        .ev-say-ask {
          font-size: clamp(1rem, 3.6vw, 1.15rem); line-height: 1.45; color: #F3EDE2; margin: 0 0 0.6rem;
        }
        .ev-say-link {
          font-size: 0.88rem; line-height: 1.5; color: rgba(243,237,226,0.62); margin: 0;
          padding-top: 0.6rem; border-top: 1px solid rgba(232,179,60,0.18);
        }

        /* ⚠️⚠️ aspect-ratio + max-height ON THE SAME ELEMENT DOES NOT HOLD THE ASPECT. The
           width stretches, the aspect sets a height, max-height clamps it, and the shape is
           gone — ZooSnooz hit this three separate times (viewfinder, clip card, film player).
           The fix there, and here: a stage with a DEFINITE height, and the aspect box pinned
           inside it with top:0/bottom:0 so the height produces the width.
           🚫 Do not give .ev-cam a width.
           ⚠️ NO BACKTICKS ANYWHERE IN THIS BLOCK. It lives inside a JS template literal, so a
           backtick in a comment ends the string and the build fails on the CSS below it. */
        /* ⚠️ 46vh, not 58. At 58 the record screen overflowed by 103px on a 390x640 phone
           and the student had to scroll to reach the shutter — the exact complaint ZooSnooz
           got. The max-height is the same bound the box uses, so the stage never asks for more
           height than the available WIDTH can satisfy at this aspect. */
        /* ⚠️ The stage centres the frame with flex. 🚫 NOT with absolute positioning plus a
           translate on the frame - see the note on .ev-cam. */
        .ev-cam-stage { position: relative; height: 44vh; min-height: 190px;
          max-height: calc((min(100vw, 620px) - 2.5rem) / var(--ev-capture-aspect));
          display: flex; align-items: center; justify-content: center;
          margin: 0 0 0.45rem; }
        .ev-cam-stage.is-play { height: 42vh; margin-bottom: 0.9rem; }
        /* ⚠⚠ THE FRAME FILLS THE STAGE. IT MUST NOT CARRY aspect-ratio. This had
           aspect-ratio + max-height + top/bottom all on one element, and the comment above it
           claimed the pair was safe because the two bounds "agree numerically". On WebKit it is
           not: the height becomes ambiguous, so a height of 100% on the <video> inside has nothing
           to resolve against, the video falls back to its INTRINSIC size, and the picture draws
           as a small rectangle floating in the middle of a correctly-sized frame - black on all
           four sides. Photographed on an iPhone in selfie mode, 2026-12-17: a 9:16 stream
           rendered about 36% of the frame's width and 58% of its height.
           🚫 Never put aspect-ratio on this element. The STAGE owns the size; this just fills it.
           ⚠️ That is also why reflowing the element did not help - the layer was never stale,
           the layout was simply wrong, and it recomputed to the same wrong answer every time. */
        /* ⚠⚠⚠ NO TRANSFORM ON THIS ELEMENT, AND NO ABSOLUTE POSITIONING. Measured on the
           device with the frame at 176x314 and the stream at 720x1280 - the SAME 9:16 ratio,
           so object-fit: contain should have filled it exactly. It did not: the picture painted
           at about 58% in each direction, black on all four sides INSIDE a correctly sized box.
           Every number in the inspector was right, so this is not layout - WebKit was
           compositing the video at the wrong scale, and a transformed ancestor around a <video>
           is the classic iOS cause. The frame was being centred with translate(-50%,-50%).
           ✅ The stage centres it with flex instead, so there is no transform anywhere above the
           video and nothing to scale its layer.
           🚫 Do not centre this with position:absolute + translate again, however tidy it looks. */
        .ev-cam {
          position: relative;
          max-width: 100%; max-height: 100%;
          display: flex; align-items: center; justify-content: center;
          border-radius: 16px; overflow: hidden; background: #000;
          box-shadow: 0 14px 40px rgba(0,0,0,0.45);
        }
        /* The parent now has a definite height from the stage, so these percentages resolve. */
        /* ⚠⚠ NOT position:absolute WITH inset:0. A replaced element given left+right+top+bottom
           AND an explicit width/height is OVER-CONSTRAINED, and WebKit resolved it against the
           insets rather than the size we set - so the pixel sizing in JS had no effect and the
           picture kept drawing at its intrinsic size, small and centred. The parent is a flex
           box now and the video is an ordinary item, so the width and height it is given are
           the width and height it uses.
           🚫 Do not put position:absolute back on this element. */
        .ev-cam video { width: 100%; height: 100%; object-fit: contain; display: block; background: #0B0A12; }
        /* ⚠⚠ CONTAIN, NOT COVER, AND THIS WAS TRIED BOTH WAYS. Cover fills the frame by
           cropping, and the stream is 9:16 against a frame that is close to square - so it threw
           away the top and bottom and the student was zoomed into their own nose. Contain gives
           the full height of the frame with black down the sides, inside a rounded black box
           where it reads as deliberate.
           ⚠️ Contain only looks wrong while .ev-cam is mis-sized. With the frame filling the
           stage the picture is FULL HEIGHT; it was the broken layout above, not contain, that
           made the small rectangle. 🚫 Do not "fix" bars at the sides by switching to cover. */

        /* The shutter row, deliberately the camera-app shape ZooSnooz uses. */
        .ev-shutter { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; padding: 0.15rem 0.25rem; margin-bottom: 0.4rem; }
        .ev-shutter-btn { display: flex; flex-direction: column; align-items: center; gap: 0.15rem; background: none; border: none; cursor: pointer; padding: 0.2rem; }
        .ev-shutter-ring { width: 44px; height: 44px; border-radius: 50%; display: flex; align-items: center; justify-content: center;
          font-size: 1.15rem; background: rgba(255,255,255,0.09); border: 1.5px solid rgba(255,255,255,0.18); color: rgba(246,232,210,0.85); }
        .ev-shutter-lbl { font-size: 0.52rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: rgba(246,232,210,0.45); }
        .ev-shutter-big { justify-self: center; width: 76px; height: 76px; border-radius: 50%; background: transparent;
          border: 4px solid rgba(246,232,210,0.9); display: flex; align-items: center; justify-content: center; cursor: pointer; padding: 0; }
        .ev-shutter-big span { display: block; background: #C1272D; transition: all 0.22s ease; }

        .ev-write {
          border: 1.5px solid rgba(232,179,60,0.35); border-radius: 14px;
          background: linear-gradient(180deg, rgba(232,179,60,0.09), rgba(9,13,28,0.4));
          padding: 1.1rem 1.15rem 0.9rem; transition: border-color 0.3s, box-shadow 0.3s;
        }
        .ev-write-on { border-color: #E8B33C; box-shadow: 0 0 26px rgba(232,179,60,0.18); }
        .ev-write-lead {
          display: block; font-size: clamp(1.5rem, 5.5vw, 1.95rem); color: #E8B33C;
          line-height: 1; margin-bottom: 0.5rem; letter-spacing: 0.02em;
        }
        .ev-write-input {
          width: 100%; box-sizing: border-box; background: none; border: none; outline: none;
          color: #F3EDE2; font-family: inherit; font-size: clamp(1.05rem, 4vw, 1.25rem);
          line-height: 1.6; resize: vertical; padding: 0;
        }
        .ev-write-input::placeholder { color: rgba(243,237,226,0.3); }
        .ev-count {
          text-align: right; font-size: 0.78rem; font-weight: 700; letter-spacing: 0.04em;
          color: rgba(243,237,226,0.45); margin: 0.55rem 0 1.4rem; transition: color 0.3s;
        }
        .ev-count-on { color: #E8B33C; }

        .ev-gps {
          display: flex; align-items: center; gap: 0.6rem; width: 100%; text-align: left;
          background: rgba(232,179,60,0.08); border: 1px solid rgba(232,179,60,0.22);
          border-radius: 12px; padding: 0.75rem 0.95rem; margin-bottom: 2rem; cursor: pointer;
          color: rgba(243,237,226,0.85); font-size: 0.8rem; font-weight: 600; font-family: inherit;
        }
        .ev-gps-dot {
          width: 7px; height: 7px; border-radius: 50%; background: #E8B33C; flex-shrink: 0;
          box-shadow: 0 0 0 4px rgba(232,179,60,0.18);
        }

        .ev-trail { list-style: none; margin: 0; padding: 0; }
        .ev-trail { --ev-gutter: 104px; }
        .ev-stop {
          position: relative; min-height: 146px; padding: 0 0 1.4rem calc(var(--ev-gutter) + 14px);
          display: flex; align-items: center;
          animation: ev-rise 0.6s cubic-bezier(0.22,1,0.36,1) both;
        }
        .ev-stop:last-child { padding-bottom: 0; }

        /* The winding trail lives in its own gutter, so nodes can be placed as a percentage
           of it and the whole thing rescales on a phone without recomputing anything. */
        /* How long the walk to the next stop takes. Every part of the arrival is keyed off
           this, so the line, the head and the node landing can never drift apart. */
        .ev-trail { --ev-walk: 0.95s; }
        .ev-gutter { position: absolute; left: 0; top: 0; bottom: 0; width: var(--ev-gutter); }
        .ev-seg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }

        /* Dash lengths are fractions of the leg because every path carries pathLength="1". */
        .ev-path { fill: none; stroke-linecap: round; }
        .ev-path-lit {
          stroke: #E8B33C; stroke-width: 2.5;
          filter: drop-shadow(0 0 5px rgba(232,179,60,0.45));
          animation: ev-breathe 3.8s ease-in-out infinite;
        }
        .ev-path-dim { stroke: rgba(243,237,226,0.26); stroke-width: 2; stroke-dasharray: 0.013 0.05; }

        /* The leg you have just walked draws itself from the last stop to the new one.
           Eased to feel like setting off and arriving, rather than the stock UI decelerate. */
        .ev-path-draw {
          stroke-dasharray: 1; stroke-dashoffset: 1;
          animation: ev-draw var(--ev-walk) cubic-bezier(0.45,0.05,0.35,1) forwards;
        }
        /* A single bright dot travelling the leg, in step with the line being drawn. */
        .ev-head {
          fill: none; stroke: #FFF2CF; stroke-width: 5; stroke-linecap: round;
          stroke-dasharray: 0.022 0.978;
          filter: drop-shadow(0 0 9px rgba(255,226,150,0.95));
          animation: ev-head var(--ev-walk) cubic-bezier(0.45,0.05,0.35,1) forwards;
        }

        /* A brighter pulse runs down the walked route. Each leg is offset in time by its
           position so the light reads as one continuous current, not five separate blips. */
        .ev-flow {
          fill: none; stroke: #FFE6A8; stroke-width: 3.5; stroke-linecap: round;
          stroke-dasharray: 0.1 0.9;
          filter: drop-shadow(0 0 7px rgba(255,214,120,0.95));
          animation: ev-flow 3.4s linear infinite;
        }
        .ev-stop:last-child .ev-gutter { bottom: auto; height: 78px; }

        .ev-node {
          position: absolute; top: 50%; transform: translate(-50%, -50%);
          width: 22px; height: 22px; border-radius: 50%;
          display: flex; align-items: center; justify-content: center;
          font-size: 0.66rem; font-weight: 800; color: #0B1024;
          background: #0B1024; border: 2px solid rgba(243,237,226,0.28); z-index: 1; transition: all 0.3s;
        }
        .ev-done   .ev-node { background: #E8B33C; border-color: #E8B33C; }
        /* ⚠️ Sequencing, not decoration. The node used to go gold on a 0.3s transition while the
           line took over a second to reach it, so the destination lit up before the road to it
           and the payoff ran backwards. Holding the fill until the head lands puts it in order:
           travel, arrive, then the tick. The tick needs no animation of its own — it is dark on
           a dark node until the background turns gold, so it appears exactly on landing.
           The ev-land keyframe was written when this was first built and never wired up. */
        .ev-just.ev-done .ev-node {
          transition-delay: var(--ev-walk);
          animation: ev-land 0.55s ease-out var(--ev-walk) both;
        }
        .ev-open   .ev-node { border-color: #E8B33C; animation: ev-pulse 2.6s ease-out infinite; }
        .ev-locked .ev-node { border-color: rgba(243,237,226,0.2); }
        .ev-node-end { width: 26px; height: 26px; top: 78px; font-size: 0.8rem; color: #E8B33C; }
        .ev-end.ev-open .ev-node-end { color: #0B1024; background: #E8B33C; }

        /* Every card is the same height with the still bled flush to the right edge, so the
           five read as one set at a glance rather than five slightly different rectangles. */
        .ev-card {
          display: flex; align-items: stretch; gap: 0; width: 100%; height: 146px; text-align: left;
          background: rgba(9,13,28,0.52); border: 1px solid rgba(232,179,60,0.15);
          border-radius: 16px; padding: 0; overflow: hidden; font-family: inherit;
          cursor: pointer; transition: border-color 0.25s, background 0.25s, transform 0.25s;
          -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px);
        }
        .ev-open .ev-card:hover { border-color: rgba(232,179,60,0.55); background: rgba(9,13,28,0.72); transform: translateY(-2px); }
        .ev-open .ev-card:focus-visible { outline: 2px solid #E8B33C; outline-offset: 3px; }
        .ev-done   .ev-card { cursor: default; border-color: rgba(232,179,60,0.34); background: rgba(232,179,60,0.07); }
        .ev-locked .ev-card { cursor: default; border-color: rgba(243,237,226,0.08); background: rgba(9,13,28,0.35); }

        .ev-card-text {
          flex: 1; min-width: 0; display: flex; flex-direction: column; justify-content: center;
          gap: 0.4rem; padding: 1rem 1.1rem 1rem 1.35rem;
        }
        .ev-chapter {
          font-size: 0.64rem; font-weight: 800; letter-spacing: 0.22em; text-transform: uppercase;
          color: rgba(232,179,60,0.9);
        }
        .ev-locked .ev-chapter { color: rgba(243,237,226,0.3); }
        .ev-name {
          font-size: clamp(1.5rem, 5.4vw, 2.05rem); color: #F3EDE2; line-height: 1.1; letter-spacing: 0.015em;
          display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
        }
        .ev-locked .ev-name { color: rgba(243,237,226,0.4); }
        .ev-meta {
          font-size: 0.9rem; color: rgba(243,237,226,0.58); line-height: 1.35;
          display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
        }
        .ev-done .ev-meta { color: rgba(232,179,60,0.8); }

        /* Portrait stills, matching the shape of the film they end up in. Locked chapters sit
           in shadow and come into colour as the student reaches each animal. */
        /* Bled to the card edge and feathered on its inner side, so it reads as part of the
           card rather than a thumbnail dropped on top of it. */
        .ev-still {
          flex: 0 0 132px; align-self: stretch; position: relative;
          background-size: cover; background-position: center;
          filter: saturate(0.18) brightness(0.42) hue-rotate(-12deg); transition: filter 0.6s;
          box-shadow: inset 46px 0 34px -28px rgba(9,13,28,0.95);
        }
        .ev-open .ev-still { filter: saturate(1) brightness(0.95); }
        .ev-done .ev-still { filter: saturate(0.9) brightness(0.85); }

        .ev-dest { display: flex; flex-direction: column; gap: 0.35rem; padding: 0.3rem 0 0; }
        .ev-cta {
          align-self: flex-start; margin-top: 0.7rem; padding: 0.8rem 1.6rem; border: none; border-radius: 999px;
          background: linear-gradient(135deg, #FFC65A, #D86E40); color: #2A1206;
          font-weight: 800; font-size: 0.82rem; text-transform: uppercase; letter-spacing: 0.1em;
          cursor: pointer; font-family: inherit; transition: transform 0.2s, box-shadow 0.2s;
          box-shadow: 0 6px 22px rgba(232,179,60,0.28);
        }
        .ev-cta:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 10px 28px rgba(232,179,60,0.4); }
        .ev-cta:disabled { background: rgba(243,237,226,0.16); color: rgba(243,237,226,0.45); cursor: not-allowed; box-shadow: none; }

        @keyframes ev-rise  { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes ev-flow  { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
        @keyframes ev-draw  { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
        @keyframes ev-head  { from { stroke-dashoffset: 0; } to { stroke-dashoffset: -1; } }
        @keyframes ev-breathe {
          0%, 100% { opacity: 0.72; }
          50%      { opacity: 1; }
        }
        @keyframes ev-land {
          0%   { transform: translate(-50%,-50%) scale(1); box-shadow: 0 0 0 0 rgba(232,179,60,0.8); }
          45%  { transform: translate(-50%,-50%) scale(1.35); box-shadow: 0 0 0 14px rgba(232,179,60,0); }
          100% { transform: translate(-50%,-50%) scale(1); box-shadow: 0 0 0 0 rgba(232,179,60,0); }
        }
        @keyframes ev-pulse {
          0%   { box-shadow: 0 0 0 0 rgba(232,179,60,0.45); }
          70%  { box-shadow: 0 0 0 11px rgba(232,179,60,0); }
          100% { box-shadow: 0 0 0 0 rgba(232,179,60,0); }
        }
        @media (prefers-reduced-motion: reduce) {
          .ev-stop { animation: none; opacity: 1; }
          .ev-open .ev-node, .ev-path-lit, .ev-flow { animation: none; }
          .ev-flow { display: none; }
          .ev-path-draw { stroke-dasharray: none; stroke-dashoffset: 0; animation: none; }
          .ev-head { display: none; }
          .ev-just.ev-done .ev-node { transition-delay: 0s; animation: none; }
          .ev-card, .ev-still, .ev-cta { transition: none; }
        }
        @media (max-width: 460px) {
          .ev-trail { --ev-gutter: 62px; }
          .ev-card  { height: 124px; }
          .ev-still { flex-basis: 98px; }
          .ev-card-text { padding: 0.85rem 0.9rem 0.85rem 1rem; gap: 0.3rem; }
          .ev-stop  { min-height: 110px; }
        }
      `}</style>
    </div>
  );
}


// One leg of the trail. Every segment enters at x=32 and leaves at x=32, bulging left or
// right in between, so consecutive legs always meet no matter how tall each card is — no
// measuring, no fixed row heights. `non-scaling-stroke` keeps the line an even 2px while the
// viewBox stretches vertically. Walked legs are solid gold; the way ahead is dashed, the way
// a route is drawn on a paper map.
// The tag step, shown once the film is kept. Web NFC is Chrome-for-Android only, so this is
// written fallback-first: the "ask a staff member" panel is not an error state, it is the normal
// path on an iPhone and on any Android browser that is not Chrome. Nothing here is required —
// the film is already saved either way, and a tag is a nice-to-have on top.
function TagWriter({ link }) {
  const [phase, setPhase] = useState('idle');   // idle | waiting | done | error | noHardware
  const [error, setError] = useState('');
  const abortRef = useRef(null);

  // The tag write is abandoned if the student leaves, so a forgotten scan cannot sit open.
  useEffect(() => () => abortRef.current?.abort(), []);

  // ⚠️ Chrome for Android exposes NDEFReader based on BROWSER support, not on whether the phone
  // has an NFC aerial. A budget handset without the hardware passes this check and only fails at
  // write time, so `noHardware` below is the second half of the same test — and it must not
  // offer "try again", which cannot work.
  const supported = canWriteNfcTag() && phase !== 'noHardware';

  async function start() {
    setPhase('waiting'); setError('');
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    // write() waits forever for a tag. Ninety seconds is long enough to find the sticker and
    // work out where the aerial is, short enough that a student is not stuck staring at it.
    const timer = setTimeout(() => ctrl.abort(), 90000);
    const res = await writeNfcTag(link, ctrl.signal);
    clearTimeout(timer);
    if (res.ok) { setPhase('done'); return; }
    if (res.reason === 'cancelled') { setPhase('idle'); return; }
    // No aerial in this handset — stop offering a button that can never work and fall through
    // to the staff panel for good.
    if (res.reason === 'unsupported') { setPhase('noHardware'); return; }
    setError(res.message); setPhase('error');
  }

  const box = {
    border: `1px solid ${T.border}`, background: T.panel, borderRadius: 14,
    padding: '1.05rem 1.15rem', marginBottom: '1.1rem', textAlign: 'center',
  };
  const title = { fontSize: '0.62rem', fontWeight: 800, letterSpacing: '0.2em', textTransform: 'uppercase', color: T.accent, marginBottom: '0.5rem' };
  const note  = { color: T.textDim, fontSize: '0.84rem', lineHeight: 1.6, margin: 0 };

  // No Web NFC: an iPhone, or Android on the wrong browser. Say what happens next, plainly.
  if (!supported) {
    return (
      <div style={box}>
        <div style={title}>Your Tracka tag</div>
        <p style={note}>
          This phone can&apos;t write tags. Ask a staff member and they&apos;ll put your film onto one for you.
        </p>
      </div>
    );
  }

  if (phase === 'done') {
    return (
      <div style={{ ...box, borderColor: 'rgba(232,179,60,0.6)' }}>
        <div style={{ fontSize: '1.6rem', marginBottom: '0.35rem' }}>✦</div>
        <div style={title}>On your tag</div>
        <p style={note}>Tap your tag with a phone any time to watch your film again. Keep it somewhere you&apos;ll find it.</p>
      </div>
    );
  }

  return (
    <div style={box}>
      <div style={title}>Your Tracka tag</div>
      {phase === 'waiting' ? (
        <>
          <p style={{ ...note, marginBottom: '0.8rem' }}>
            Hold your tag flat against the back of your phone, near the top, and keep it still.
          </p>
          <button onClick={() => abortRef.current?.abort()}
            style={{ background: 'none', border: 'none', color: T.textDim, fontSize: '0.78rem', cursor: 'pointer', fontFamily: 'inherit', borderBottom: `1px solid ${T.border}`, paddingBottom: 1 }}>
            Cancel
          </button>
        </>
      ) : (
        <>
          <p style={{ ...note, marginBottom: '0.85rem' }}>
            {phase === 'error'
              ? `${error} You can try again, or ask a staff member to do it for you.`
              : 'Put your film onto a tag you can keep, and tap it with a phone whenever you want to watch it.'}
          </p>
          <button onClick={start}
            style={{ width: '100%', padding: '0.85rem', borderRadius: 999, border: 'none', background: T.accent, color: '#241503', fontWeight: 800, fontSize: '0.88rem', cursor: 'pointer', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
            {phase === 'error' ? 'Try again' : 'Transfer film to my tag'}
          </button>
        </>
      )}
    </div>
  );
}

// The ~45 seconds the film takes to stitch. Rather than a bare percentage, this names the chapter
// currently being written into the film, so the wait reads as the story being assembled in front
// of them. `stage` is buildEvolveFilm's chapter index: -1 titles, 0..n-1 a chapter, >= n the end.
function BuildingFilm({ pct, stage, chapters }) {
  const onTitles = stage < 0;
  const onOutro = stage >= chapters.length;
  const stageLabel = onTitles ? 'Opening titles'
    : onOutro ? 'Finishing your film'
    : `Chapter ${WORDS[stage] || stage + 1} of ${WORDS[chapters.length - 1]?.toLowerCase() || chapters.length}`;

  return (
    <div className="ev-make">
      <div className="ev-eyebrow">Taronga Zoo Sydney · Twilight</div>
      <h2 className="taronga-title ev-make-title">Making your film</h2>
      <p className="ev-make-sub">
        Your chapters are being written into one short film, in the order you walked them.
      </p>

      <div className="ev-dial">
        <span className="ev-make-glow" aria-hidden="true" />
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r="54" className="ev-dial-track" />
          <circle cx="60" cy="60" r="54" className="ev-dial-fill" pathLength="1"
            style={{ strokeDashoffset: 1 - Math.min(Math.max(pct, 0), 100) / 100 }} />
        </svg>
        <div className="ev-dial-mid">
          <span className="ev-dial-num">{pct}</span>
          <span className="ev-dial-lbl">per cent</span>
        </div>
      </div>
      <p className="ev-make-stage" role="status">{stageLabel}</p>

      <ul className="ev-make-list">
        {chapters.map((c, i) => {
          const state = onOutro || i < stage ? 'is-done' : i === stage ? 'is-now' : '';
          return (
            <li key={c.id} className={`ev-make-row ${state}`}>
              <span className="ev-make-tick" aria-hidden="true">✓</span>
              <span className="ev-make-name">{c.chapter}</span>
            </li>
          );
        })}
      </ul>

      <p className="ev-make-foot">
        Keep this screen open and awake. It takes about a minute.
      </p>
    </div>
  );
}

function Segment({ lit, side, first, last, draw, index = 0, joinTop = false, joinBottom = false }) {
  const bx = side === 'l' ? 16 : 84;
  const d = last
    ? `M50 0 C50 22 ${bx} 26 ${bx} 52`
    : first
    ? `M${bx} 50 C${bx} 76 50 80 50 100`
    : `M50 0 C50 26 ${bx} 28 ${bx} 50 C${bx} 72 50 76 50 100`;
  // pathLength="1" normalises the curve so dash lengths and offsets are fractions of the leg,
  // independent of how tall the card happens to be.

  // Each stop lights the path THROUGH its own row — half a leg above, half below — so two
  // finished neighbours meet exactly on the row boundary and read as one continuous line with
  // no extra work. Chapters can now be done in any order, so a lit run can also stop dead in
  // the middle of the trail; those loose ends are faded out into the dashes rather than left
  // blunt, or an island reads as a broken path instead of "I have been here".
  const gid     = `ev-fade-${index}`;
  const fadeTop = lit && !joinTop && !first;
  const fadeBot = lit && !joinBottom && !last;
  const faded   = fadeTop || fadeBot;
  const stops = [
    ['0',    fadeTop ? 0 : 1],
    ['0.24', 1],
    ['0.76', 1],
    ['1',    fadeBot ? 0 : 1],
  ];

  return (
    <svg className="ev-seg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      {faded && (
        <defs>
          {[['', '#E8B33C'], ['-f', '#FFE6A8']].map(([sfx, col]) => (
            <linearGradient key={sfx} id={gid + sfx} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="100">
              {stops.map(([off, op]) => (
                <stop key={off} offset={off} stopColor={col} stopOpacity={op} />
              ))}
            </linearGradient>
          ))}
        </defs>
      )}

      <path className={`ev-path ${lit ? 'ev-path-lit' : 'ev-path-dim'}${draw ? ' ev-path-draw' : ''}`}
        d={d} pathLength="1" vectorEffect="non-scaling-stroke"
        style={faded ? { stroke: `url(#${gid})` } : undefined} />

      {/* The bright head that runs ahead of the line being drawn, so finishing a chapter reads
          as travelling to the next stop rather than a curtain being pulled across it. */}
      {draw && (
        <path className="ev-head" d={d} pathLength="1" vectorEffect="non-scaling-stroke" />
      )}

      {lit && !draw && (
        <path className="ev-flow" d={d} pathLength="1" vectorEffect="non-scaling-stroke"
          style={{ animationDelay: `${-index * 0.55}s`, ...(faded ? { stroke: `url(#${gid}-f)` } : {}) }} />
      )}
    </svg>
  );
}

export default function EvolveScreen() {
  const { evScreen, setEvScreen, setSessionType, setCurrentScreen, studentName, classCode, clearStudentSession } = useApp();
  const { checkAnimalProximity, locationEnabled, enableLocation } = useStudent();

  const [hydrating, setHydrating] = useState(true);
  const [chapter, setChapter] = useState(null);
  const [phase, setPhase] = useState('insight');          // insight | watch | write | record | preview
  const [done, setDone] = useState({});                    // { [id]: { reflection } }
  // ⚠️ Read by the stitch effect, which must NOT list `done` as a dependency — `done` changes
  //    whenever a chapter is saved, and a dependency on it would restart a film mid-build.
  const doneRef = useRef(done);
  useEffect(() => { doneRef.current = done; }, [done]);
  const [clipURLs, setClipURLs] = useState({});            // { [id]: objectURL | remote URL }

  const [watchLeft, setWatchLeft] = useState(WATCH_SECONDS);
  const [reflectText, setReflectText] = useState('');
  const [remoteDrafts, setRemoteDrafts] = useState({});   // unfinished chapters' saved writing
  const [saving, setSaving] = useState(false);

  const [recording, setRecording] = useState(false);
  const camStageRef = useRef(null);   // the record screen's stage, measured to size the preview
  const [countdown, setCountdown] = useState(CLIP_SECONDS);
  const [camError, setCamError] = useState('');
  const [frontCam, setFrontCam] = useState(true);
  const [uploadPct, setUploadPct] = useState({});
  const [justLit, setJustLit] = useState(null);   // leg to animate after finishing a chapter
  // ⚠⚠ DECIDED FROM localStorage AT MOUNT, NOT AFTER THE FIRESTORE READ. This used to wait
  //    for readStudent() - which has a retry, so on a poor connection it is seconds - and only
  //    then decide. The student opened Evolve, started reading the real screen, and the How-to
  //    dropped on top of them part way through. ✅ The flag is local, so the common case needs
  //    no network at all and the intro is simply the first thing Evolve shows.
  // 🚫 Do not move this back behind the resume read.
  const [showIntro, setShowIntro] = useState(() => {
    try { return !localStorage.getItem(INTRO_KEY); } catch { return true; }
  });
  const [resumeFailed, setResumeFailed] = useState(false);
  const pendingClipRef = useRef({});   // { [chapterId]: { blob, fileExt, contentType } } for retries

  const [filmPhase, setFilmPhase] = useState('idle');      // idle | building | preview | submitting | sent
  const [filmPct, setFilmPct] = useState(0);
  // The souvenir token, so the student can write their own NFC tag after keeping the film.
  // Mirrored onto the student doc at submit purely so it survives a refresh — evolve_docs is the
  // source of truth, but a student has no reason to be reading that collection.
  const [souvenirToken, setSouvenirToken] = useState(null);
  // Which chapter the stitcher is on: -1 title card, 0..n-1 a chapter, >= n the outro.
  // buildEvolveFilm has always reported this as onProgress's second argument; nothing used it.
  const [filmStage, setFilmStage] = useState(-1);
  const [filmURL, setFilmURL] = useState(null);
  // ⚠️ The reason the stitch failed, shown on the film screen. It used to say "your device could
  //    not stitch the film" for EVERY cause, which blamed the student's phone for things that
  //    were not its fault and made an iPhone report impossible to act on. See buildEvolveFilm.
  const [filmError, setFilmError] = useState(null);
  const filmBlobRef = useRef(null);

  const videoRef = useRef(null);
  const camRef = useRef(null);
  const recRef = useRef(null);
  const tickRef = useRef(null);

  // Release the leg once its arrival has played. Without this the just-drawn leg keeps the
  // `draw` flag forever, and `{lit && !draw && <flow>}` meant the chapter you had only just
  // earned was the single leg missing the travelling shimmer — until you finished another one.
  useEffect(() => {
    if (justLit === null) return undefined;
    const id = setTimeout(() => setJustLit(null), 1700);
    return () => clearTimeout(id);
  }, [justLit]);

  const allDone = EVOLVE_CHAPTERS.every(c => done[c.id]);
  const filmedCount = EVOLVE_CHAPTERS.filter(c => clipURLs[c.id]).length;
  // Must match buildEvolveFilm's own `clips` filter, in the same order, or the checklist on the
  // stitch screen will point at the wrong chapter.
  const filmChapters = EVOLVE_STORY_ORDER.filter(c => clipURLs[c.id]);
  // Built from the shared helper so a tag written here is identical to one written by staff.
  const souvenirLink = evolveSouvenirLink(normaliseCode(classCode || ''), safeStudentId(studentName || ''), souvenirToken);

  // ── Resume (learned the hard way on ZooYard: never trust in-memory progress) ──
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!studentName || !classCode) { setHydrating(false); return; }
      try {
        // getDoc never settles if the device is offline or Firestore is blocked, which would
        // leave the student on the loading screen forever, so the read is raced against a
        // timeout.
        // ⚠️ 8 SECONDS WAS TOO TIGHT and cost a real student their progress on 2026-10-03. App
        //    Check enforcement adds a mandatory reCAPTCHA round trip before the first read
        //    (~700ms on a desktop, far more on mobile data), and the read itself follows. When it
        //    blew the budget the catch below swallowed it and the student was shown an EMPTY MAP
        //    with no explanation — their chapters were saved and complete in Firestore the whole
        //    time. Raised to 20s and retried once.
        // 🚫 Never let this fail silently. See setResumeFailed below: a blank map that should
        //    have work on it must say so, or a student redoes work they have already done.
        const readStudent = () => Promise.race([
          getDoc(doc(db, 'classes', normaliseCode(classCode), 'students', safeStudentId(studentName))),
          new Promise((_, rej) => setTimeout(() => rej(new Error('evolve-resume-timeout')), 20000)),
        ]);
        let snap;
        try {
          snap = await readStudent();
        } catch (first) {
          console.warn('Evolve resume: first attempt failed, retrying once:', first);
          snap = await readStudent();
        }
        const ev = snap.exists() ? (snap.data().evolve || {}) : {};
        if (cancelled) return;
        const d = {}, urls = {}, drafts = {};
        EVOLVE_CHAPTERS.forEach(c => {
          const e = ev[c.id];
          if (!e) return;
          if (e.clipURL) urls[c.id] = e.clipURL;
          if (e.completed) { d[c.id] = { reflection: e.reflection || '' }; return; }
          // Written but not finished — the reflection is saved before the clip now, so an
          // unfinished chapter can legitimately hold one. Offer it back rather than lose it.
          if (e.reflection) drafts[c.id] = e.reflection;
        });
        setDone(d); setClipURLs(urls); setRemoteDrafts(drafts);
        // ⚠️ The one case the local flag cannot know about: a student resuming on a NEW
        //    device, where localStorage is empty but Firestore holds real progress. The intro
        //    has already opened by now, so close it rather than make them read it again, and
        //    stamp the flag so it does not reappear on the next load.
        if (Object.keys(d).length) {
          try { localStorage.setItem(INTRO_KEY, '1'); } catch { /* private mode */ }
          setShowIntro(false);
        }
        if (ev.filmURL) { setFilmURL(ev.filmURL); setFilmPhase('sent'); }

        // ⚠️ RESUME IS THE ONLY TIME THIS MODE READS STORAGE. Mid-session the stitcher works from
        //    local blob URLs; on resume the clips and the film come back as stored download URLs.
        //    Those URLs die once the permanent tokens are revoked, so they are re-minted here.
        //    Done AFTER the state is set, not instead of it: if minting fails the student still
        //    has the stored URLs, which is exactly today's behaviour.
        mintStudentMedia(normaliseCode(classCode), safeStudentId(studentName), { ...urls, ...(ev.filmURL ? { __film: ev.filmURL } : {}) })
          .then(minted => {
            if (cancelled || !minted) return;
            const { __film, ...clipMinted } = minted;
            if (Object.keys(clipMinted).length) setClipURLs(prev => ({ ...prev, ...clipMinted }));
            if (__film) setFilmURL(__film);
          });
        if (ev.souvenirToken) setSouvenirToken(ev.souvenirToken);
      } catch (e) {
        // ⚠️ The student's work is almost certainly fine — it is in Firestore. What failed is
        //    reading it. Say so, rather than presenting an empty map that reads as "it is gone".
        console.warn('Evolve resume failed:', e);
        if (!cancelled) setResumeFailed(true);
      }
      finally { if (!cancelled) setHydrating(false); }
    })();
    return () => { cancelled = true; };
  }, [classCode, studentName]);

  // ── Camera lifecycle ──
  // Forces WebKit to rebuild a live video's layer after the stream changes shape. See the
  // comment on the record-screen <video>.
  // Take the element out of layout and put it back, so WebKit rebuilds the layer it sized for
  // the stream's PREVIOUS shape. Twice: once now, once after a frame, because the second shape
  // change can land between them.
  const reflowVideoEl = useCallback((v) => {
    if (!v) return;
    v.style.display = 'none';
    void v.offsetHeight;
    v.style.display = '';
    requestAnimationFrame(() => {
      if (!v.isConnected) return;
      v.style.display = 'none'; void v.offsetHeight; v.style.display = '';
    });
  }, []);
  const reflowLiveVideo = useCallback((e) => reflowVideoEl(e.currentTarget), [reflowVideoEl]);

  // ⚠⚠⚠ THE LIVE VIDEO IS SIZED IN PIXELS FROM JS, NOT IN CSS. DO NOT "SIMPLIFY" THIS BACK.
  //    Three CSS attempts failed here, and the last one failed INTERMITTENTLY, which is the
  //    tell: the student reported the picture flipping between the right size and a small
  //    rectangle, on pressing Record and on flipping the camera. A percentage height on the
  //    <video> has to resolve against the frame, the frame's height comes from a vh stage, and
  //    WebKit sometimes resolves the video before the stage settles. When it loses that race
  //    the video falls back to its intrinsic size and draws as a small rectangle with black on
  //    ALL FOUR sides - photographed twice on a real iPhone, at ~31% of the frame's width and
  //    ~59% of its height both times.
  // ✅ Explicit pixel width/height cannot lose a race: there is nothing left to resolve. The
  //    ResizeObserver re-applies on every stage change (orientation, Safari's bars showing and
  //    hiding), and the interval also catches the stream itself reshaping, which fires no
  //    layout event at all.
  // ⚠️ object-fit: contain still does the fitting; this only guarantees the BOX is right.
  // 🚫 Only the live preview. The playback <video> keeps its CSS sizing.
  useEffect(() => {
    if (phase !== 'record') return;
    const stage = camStageRef.current, v = videoRef.current;
    if (!stage || !v) return;
    const cam = stage.querySelector('.ev-cam');
    const fit = () => {
      const r = stage.getBoundingClientRect();
      if (!r.width || !r.height) return;
      // ⚠⚠ THE FRAME TAKES THE STREAM'S SHAPE. Measured on the device: the stage is 335x314
      //    - near enough square - while the camera gives 720x1280. object-fit: contain was
      //    working perfectly and that is exactly the problem: a 9:16 picture contained in a
      //    square frame is a narrow strip using about half the width, which is the "small
      //    rectangle" reported for a week. Sizing the FRAME from the live stream means the
      //    picture fills it edge to edge: no bars, no crop, and the height never changes.
      // 🚫 Do not go back to a hardcoded capture aspect. It was 390/445 while the camera
      //    actually sends 9:16, so the frame could never match the picture.
      const ar = (v.videoWidth && v.videoHeight) ? v.videoWidth / v.videoHeight : 0;
      let w = r.width, h = r.height;
      if (ar) { w = Math.min(r.width, r.height * ar); h = w / ar; }
      const W = Math.round(w) + 'px', H = Math.round(h) + 'px';
      if (cam && cam.style.width  !== W) cam.style.width  = W;
      if (cam && cam.style.height !== H) cam.style.height = H;
      if (v.style.width  !== W) v.style.width  = W;
      if (v.style.height !== H) v.style.height = H;
    };
    fit();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null;
    ro?.observe(stage);
    const id = setInterval(fit, 250);
    return () => { ro?.disconnect(); clearInterval(id); };
  }, [phase, recording, frontCam]);

  // ⚠️ TEMPORARY DIAGNOSTIC, behind ?camdebug=1. The viewfinder sizing has been wrong on
  //    WKWebView through five attempts and cannot be reproduced on a desktop or in automation,
  //    so this prints what the device actually computes. Invisible without the flag, so no
  //    student can meet it. 🚫 Delete this once the viewfinder is confirmed fixed.
  const camDebug = useMemo(() => {
    try { return new URLSearchParams(window.location.search).has('camdebug'); } catch { return false; }
  }, []);
  const [camStats, setCamStats] = useState('');
  useEffect(() => {
    if (!camDebug || phase !== 'record') return;
    const tick = () => {
      const stage = camStageRef.current, v = videoRef.current;
      if (!stage || !v) { setCamStats('no stage/video ref'); return; }
      const cam = stage.querySelector('.ev-cam');
      const r = n => n ? Math.round(n.getBoundingClientRect().width) + 'x' + Math.round(n.getBoundingClientRect().height) : '-';
      const cs = window.getComputedStyle(v);
      setCamStats([
        'stage ' + r(stage),
        'cam ' + r(cam),
        'video ' + r(v),
        'intrinsic ' + v.videoWidth + 'x' + v.videoHeight,
        'css w/h ' + cs.width + '/' + cs.height,
        'inline ' + (v.style.width || '-') + '/' + (v.style.height || '-'),
        'pos ' + cs.position + ' fit ' + cs.objectFit,
        'camT ' + (cam ? window.getComputedStyle(cam).transform : '-'),
        'vidT ' + cs.transform,
        'dpr ' + window.devicePixelRatio,
      ].join('  ·  '));
    };
    tick();
    const id = setInterval(tick, 300);
    return () => clearInterval(id);
  }, [camDebug, phase, recording, frontCam]);

  const stopCam = useCallback(() => {
    camRef.current?.getTracks().forEach(t => t.stop());
    camRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  useEffect(() => {
    if (phase !== 'record') { stopCam(); return; }
    let dead = false;
    navigator.mediaDevices.getUserMedia({
      // ⚠️⚠️ DO NOT CONSTRAIN THE SHAPE OF THE CAMERA. THAT IS WHAT CAUSED THE "ZOOMED IN" FILMS.
      //
      // This asked for `width 1080 / height 1920 / aspectRatio 9:16` to match the portrait film.
      // A phone sensor is natively landscape, so the browser satisfied that request by DIGITALLY
      // CROPPING THE SENSOR — and the clip arrived as an extreme close-up, forehead to mouth,
      // before any stitching happened at all. Confirmed 2026-10-03 by pulling a frame out of a
      // raw stored clip: the source itself was already cropped that tight.
      //
      // Students at the first Evolve run (Ingleburn HS) reported exactly this and it was wrongly
      // assumed to be the stitcher's centre crop. The crop made it worse; the camera request made
      // it happen.
      //
      // 🚫 Never ask for an aspect ratio or a portrait resolution here. Ask for a sensible WIDTH
      //    and let the camera give its own natural field of view. The stitcher fits whatever
      //    shape arrives (see drawFrame in utils/evolveFilm.js) so nothing downstream needs it.
      video: {
        facingMode: frontCam ? 'user' : 'environment',
        width: { ideal: 1280 },
      },
      audio: true,
    }).then(stream => {
      if (dead) { stream.getTracks().forEach(t => t.stop()); return; }
      camRef.current = stream;
      if (videoRef.current) { videoRef.current.srcObject = stream; videoRef.current.play().catch(() => {}); }
    }).catch(err => {
      console.warn('Evolve camera error:', err);
      setCamError('We could not reach your camera. Check permissions, then try again.');
    });
    return () => { dead = true; };
  }, [phase, frontCam, stopCam]);

  useEffect(() => () => { stopCam(); clearInterval(tickRef.current); }, [stopCam]);

  // One minute of actually watching the animal, in place of asking them to type what they saw.
  useEffect(() => {
    if (phase !== 'watch') return;
    const h = setInterval(() => setWatchLeft(n => (n <= 1 ? 0 : n - 1)), 1000);
    return () => clearInterval(h);
  }, [phase]);

  function dismissIntro() {
    try { localStorage.setItem(INTRO_KEY, '1'); } catch { /* private mode */ }
    setShowIntro(false);
  }

  function openChapter(c) {
    if (done[c.id]) return;
    setChapter(c);
    setPhase('insight');
    // Restore anything written before, so a reload or a lost signal does not cost the writing.
    const local = readDrafts(normaliseCode(classCode || ''), safeStudentId(studentName || ''))[c.id];
    // A stored reflection already includes its lead; the textarea holds only the body.
    const remote = stripLead(remoteDrafts[c.id], c.writeLead);
    setReflectText(local || remote || ''); setCamError(''); setWatchLeft(WATCH_SECONDS);
    setCountdown(CLIP_SECONDS);
    setEvScreen('chapter');
  }

  // Persist the draft locally while the student writes. Debounced: a write per keystroke is
  // wasteful, and 600ms is far shorter than the time it takes to lose a tab.
  useEffect(() => {
    if (!chapter || phase !== 'write') return undefined;
    const code = normaliseCode(classCode || '');
    const sid  = safeStudentId(studentName || '');
    const id = setTimeout(() => writeDraft(code, sid, chapter.id, reflectText.trim()), 600);
    return () => clearTimeout(id);
  }, [reflectText, chapter, phase, classCode, studentName]);

  function backToMap() {
    clearInterval(tickRef.current);
    setRecording(false);
    stopCam();
    setChapter(null);
    setEvScreen('map');
  }

  function goHome() {
    if (!window.confirm('Leave Evolve? Anything you have not saved will be lost.')) return;
    stopCam();
    clearStudentSession();
    setCurrentScreen('home');
    setSessionType('standard');
  }

  // ── Recording ──
  function beginRecord() {
    const stream = camRef.current;
    if (!stream || recording) return;
    setCountdown(CLIP_SECONDS);
    const handle = startChapterRecording(stream, {
      onComplete: ({ blob, url, fileExt, contentType }) => {
        setClipURLs(prev => ({ ...prev, [chapter.id]: url }));
        setRecording(false);
        setPhase('preview');
        uploadClip(blob, fileExt, contentType, chapter.id);
      },
      onError: () => { setRecording(false); setCamError('That recording did not save. Please try again.'); },
    });
    if (!handle) { setCamError('Recording is not supported on this device.'); return; }
    recRef.current = handle;
    setRecording(true);
    tickRef.current = setInterval(() => {
      setCountdown(n => {
        if (n <= 1) { clearInterval(tickRef.current); handle.stop(); return 0; }
        return n - 1;
      });
    }, 1000);
  }

  function endRecord() {
    clearInterval(tickRef.current);
    recRef.current?.stop();
  }

  function uploadClip(blob, fileExt, contentType, chapterId) {
    if (!studentName || !classCode) return;
    pendingClipRef.current[chapterId] = { blob, fileExt, contentType };
    try {
      const code = normaliseCode(classCode);
      const sid = safeStudentId(studentName);
      const path = `evolve/${code}/${sid}/${chapterId}.${fileExt}`;
      const task = uploadBytesResumable(storageRef(storage, path), blob, { contentType });
      setUploadPct(p => ({ ...p, [chapterId]: 0 }));
      const stuck = setTimeout(() => {
        setUploadPct(p => (p[chapterId] === 0 ? { ...p, [chapterId]: 'error' } : p));
      }, 12000);
      task.on('state_changed',
        s => {
          const pct = s.totalBytes > 0 ? Math.round((s.bytesTransferred / s.totalBytes) * 100) : 0;
          if (pct > 0) clearTimeout(stuck);
          setUploadPct(p => ({ ...p, [chapterId]: pct }));
        },
        err => { clearTimeout(stuck); console.warn('Evolve clip upload:', err); setUploadPct(p => ({ ...p, [chapterId]: 'error' })); },
        async () => {
          clearTimeout(stuck);
          try {
            // ⚠️ THE STORAGE PATH IS STORED, NOT A DOWNLOAD URL (2026-10-04).
            //
            // `getDownloadURL()` mints a PERMANENT, login-free link. Anyone who ever sees it can
            // watch that clip forever, and revoking the old ones does not stop new ones being
            // created. A path is useless on its own: `getMediaUrl` mints a 60-minute signed URL
            // for a caller who proves entitlement.
            //
            // ⚠️ The field is still called `clipURL`. Renaming it would mean touching every
            //    reader and every existing record for a cosmetic gain; the readers handle both
            //    forms (see needsMinting in utils/useSignedMedia.js) and old records keep working.
            await updateDoc(doc(db, 'classes', code, 'students', sid), { [`evolve.${chapterId}.clipURL`]: path });
            setUploadPct(p => ({ ...p, [chapterId]: 'done' }));
          } catch (e) { console.warn('Evolve clip URL:', e); setUploadPct(p => ({ ...p, [chapterId]: 'error' })); }
        });
    } catch (e) { console.warn('Evolve upload init:', e); }
  }

  function retryUpload(chapterId) {
    const p = pendingClipRef.current[chapterId];
    if (!p) return;
    setUploadPct(prev => ({ ...prev, [chapterId]: 0 }));
    uploadClip(p.blob, p.fileExt, p.contentType, chapterId);
  }

  // ── Save chapter ──
  // ⚠️ INDIVIDUAL DOTTED FIELDS ONLY, and deliberately NOT `completed`. Writing a whole
  // `evolve.{id}` object replaces the map and destroys clipURL — that regression has happened
  // here before. `completed` stays in saveChapter, behind the clip gate, so a chapter is still
  // not finished without its film; this only makes sure the writing itself cannot be lost.
  async function saveReflectionEarly() {
    if (!chapter || !studentName || !classCode) return;
    const body = reflectText.trim();
    if (!body) return;
    const reflection = chapter.writeLead ? `${chapter.writeLead} ${body}` : body;
    const code = normaliseCode(classCode);
    const sid  = safeStudentId(studentName);
    const ref  = doc(db, 'classes', code, 'students', sid);
    try {
      await updateDoc(ref, {
        [`evolve.${chapter.id}.reflection`]: reflection,
        [`evolve.${chapter.id}.chapter`]:    chapter.chapter,
        [`evolve.${chapter.id}.order`]:      chapter.order,
        [`evolve.${chapter.id}.updatedAt`]:  serverTimestamp(),
      });
    } catch {
      // The student doc or the evolve map may not exist yet. setDoc with merge deep-merges maps,
      // so this cannot clobber a sibling clipURL either.
      try {
        await setDoc(ref, { name: studentName, classCode: code,
          evolve: { [chapter.id]: { reflection, chapter: chapter.chapter, order: chapter.order } } },
          { merge: true });
      } catch (e) { console.warn('Evolve early reflection write failed:', e); }
    }
  }

  async function saveChapter() {
    if (saving || !chapter) return;
    setSaving(true);
    try {
      // Saved as the finished sentence, so exports, the Advice Wall and any future teacher
      // view read "I will ..." rather than a fragment.
      const body = reflectText.trim();
      const entry = { reflection: chapter.writeLead ? `${chapter.writeLead} ${body}` : body };
      if (studentName && classCode) {
        const code = normaliseCode(classCode);
        const sid = safeStudentId(studentName);
        try {
          // Individual dotted fields, NOT a whole `evolve.{id}` object. Writing the object
          // replaces the map and destroys clipURL, which the upload has already written by
          // this point now that a student cannot leave the chapter until it finishes.
          await updateDoc(doc(db, 'classes', code, 'students', sid), {
            [`evolve.${chapter.id}.completed`]:   true,
            [`evolve.${chapter.id}.reflection`]:  entry.reflection,
            [`evolve.${chapter.id}.chapter`]:     chapter.chapter,
            [`evolve.${chapter.id}.order`]:       chapter.order,
            [`evolve.${chapter.id}.updatedAt`]:   serverTimestamp(),
          });
        } catch (e) { console.warn('Evolve chapter write failed:', e); }

        // The giraffe chapter is the one that outlives the excursion. It goes to the
        // moderation queue attributed by cohort year, never by student name.
        if (chapter.isAdvice && entry.reflection) {
          try {
            await addDoc(collection(db, 'evolveAdvice'), {
              classCode: code, program: 'evolve', chapterId: chapter.id,
              advice: entry.reflection,
              cohortYear: new Date().getFullYear(),
              status: 'pending', submittedAt: serverTimestamp(),
            });
          } catch (e) { console.warn('Advice submit failed:', e); }
        }
      }
      writeDraft(normaliseCode(classCode || ''), safeStudentId(studentName || ''), chapter.id, '');
      setDone(prev => ({ ...prev, [chapter.id]: entry }));
      // Draw the leg at the stop just finished — or the leg to the film, if that was the last
      // one outstanding. Which chapter completes the set is no longer fixed, so it is computed.
      const nowDone = { ...done, [chapter.id]: entry };
      setJustLit(EVOLVE_CHAPTERS.every(c => nowDone[c.id])
        ? EVOLVE_CHAPTERS.length
        : EVOLVE_STORY_ORDER.findIndex(c => c.id === chapter.id));
      backToMap();
    } finally { setSaving(false); }
  }

  // ── Film ──
  const startFilm = useCallback(() => {
    setFilmPhase('building'); setFilmPct(0); setFilmStage(-1); setFilmURL(null); setFilmError(null);
    setEvScreen('film');
  }, [setEvScreen]);

  useEffect(() => {
    if (evScreen !== 'film' || filmPhase !== 'building') return;
    let cancelled = false;
    (async () => {
      // ⚠️ THIS try/catch IS LOAD-BEARING. Without it, anything buildEvolveFilm throws became an
      //    unhandled rejection, so `setFilmPhase('preview')` below never ran and the student was
      //    left on the building screen with the dial spinning indefinitely. A stitch that dies
      //    must always land on a screen that says something.
      let result;
      try {
        result = await buildEvolveFilm({
          chapters: EVOLVE_STORY_ORDER,
          clipURLs,
          studentName,
          theme: T,
          // The pledge is printed under its own chapter in the film. `done` holds the saved
          // reflection, which already includes its sentence lead.
          reflections: Object.fromEntries(Object.entries(doneRef.current).map(([k, v]) => [k, v?.reflection || ''])),
          onProgress: (pct, idx) => { if (!cancelled) { setFilmPct(pct); setFilmStage(idx); } },
          isCancelled: () => cancelled,
        });
      } catch (e) {
        console.warn('[evolveFilm] threw while building:', e);
        result = { error: `The film stopped while being put together (${e?.name || 'error'}: ${e?.message || 'no detail'}).` };
      }
      if (cancelled) return;
      if (result?.blob) { filmBlobRef.current = result.blob; setFilmURL(result.url); }
      // ⚠️ A film can come back valid and contain NO FOOTAGE — every card, none of the clips. On
      //    2026-10-03 that is exactly what happened and the screen presented it as finished, so
      //    there was nothing to report and nothing to investigate. `played` is the only honest
      //    test of success here, not the presence of a blob.
      if (result?.blob && result.played === 0) {
        setFilmError(`Your chapters would not play, so the film has the cards but none of your footage. ${(result.issues || [])[0] || ''}`.trim());
      } else if (result?.blob && result.played < result.total) {
        setFilmError(`${result.total - result.played} of your ${result.total} chapters would not play and are missing from the film.`);
      } else {
        setFilmError(result?.error || null);
      }
      setFilmPhase('preview');
    })();
    return () => { cancelled = true; };
  }, [evScreen, filmPhase, clipURLs, studentName]);

  async function submitFilm() {
    if (filmPhase === 'submitting') return;
    setFilmPhase('submitting');
    try {
      const code = normaliseCode(classCode);
      const sid = safeStudentId(studentName);
      let url = null;
      if (filmBlobRef.current) {
        // ⚠️⚠️ THE iOS TRAP, and this was the LAST place it survived (fixed 2026-10-03, after
        //    Cameron reported Evolve still would not stitch on an iPhone).
        //    `pickMimeType()` returns what this browser SAID it supports. On iOS it says it
        //    supports nothing, so that call returned fileExt 'webm' / contentType 'video/webm'
        //    while the blob in hand was genuinely mp4. The film uploaded fine, downloaded fine,
        //    and no browser would decode it: black and silent.
        // 🚫 The blob KNOWS what it is. `buildEvolveFilm` already labels it from the recorder's
        //    real output, so read it from there and never re-derive it from a capability probe.
        const { fileExt, contentType } = describeMime(filmBlobRef.current.type);
        const path = `evolve/${code}/${sid}/film.${fileExt}`;
        const task = uploadBytesResumable(storageRef(storage, path), filmBlobRef.current, { contentType });
        await new Promise((res, rej) => task.on('state_changed', null, rej, res));
        // ⚠️ The PATH, not a download URL — see the note on the clip upload above. This value
        //    reaches the keepsake record and therefore the souvenir link a family may open years
        //    from now, so it is the single most important one not to leave permanent.
        url = path;
      }
      const reflections = {};
      EVOLVE_CHAPTERS.forEach(c => { if (done[c.id]) reflections[c.id] = done[c.id]; });
      // Souvenir token. The keepsake URL (?doc=ev_{code}_{sid}_{token}) is what goes on an NFC
      // tag: short enough for an NTAG213, and it resolves through this doc, so the tag keeps
      // working if the film is ever re-stitched or re-uploaded. Without the token the URL would
      // be trivially guessable — six-character class codes and aliases from a short list.
      // Re-submitting keeps the existing token so tags already written stay valid.
      const docRef = doc(db, 'evolve_docs', `${code}_${sid}`);
      const existing = await getDoc(docRef).catch(() => null);
      const souvenirToken = existing?.data()?.souvenirToken || makeSouvenirToken();
      await setDoc(docRef, {
        classCode: code, studentId: sid, studentName,
        cohortYear: new Date().getFullYear(),
        filmURL: url, reflections, completedAt: serverTimestamp(), souvenirToken,
      }, { merge: true });
      await updateDoc(doc(db, 'classes', code, 'students', sid), {
        'evolve.filmURL': url, 'evolve.sessionCompleted': true, 'evolve.completedAt': serverTimestamp(),
        'evolve.souvenirToken': souvenirToken,
      });
      setSouvenirToken(souvenirToken);
      setFilmURL(url || filmURL);
      setFilmPhase('sent');
    } catch (e) {
      console.warn('Evolve film submit failed:', e);
      setFilmPhase('preview');
      window.alert('We could not save your film. Please check your connection and try again.');
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  if (hydrating) {
    return (
      <Shell scroll={false}>
        <div style={{ position:'absolute', inset:0, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', gap:'1.2rem' }}>
          <img src="/images/logo.png" alt="" style={{ height:60, opacity:0.85 }} onError={e => e.target.style.display='none'} />
          <p style={{ color:T.textDim, fontSize:'0.72rem', letterSpacing:'0.16em', textTransform:'uppercase', fontWeight:700 }}>Loading Evolve</p>
        </div>
      </Shell>
    );
  }

  // ⚠️ Shown INSTEAD of the map when the resume read failed. The student's chapters are almost
  //    certainly safe in Firestore — only reading them failed — and an empty map silently implies
  //    the opposite. On 2026-10-03 a tester with two completed chapters saw a blank map and
  //    reasonably concluded the work was gone.
  // 🚫 Do not replace this with a toast or a console warning. It must block, because the next
  //    thing a student does with an apparently-empty map is film everything again.
  if (resumeFailed) {
    return (
      <Shell scroll={false}>
        <div style={{ position:'absolute', inset:0, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', gap:'1rem', padding:'2rem', textAlign:'center' }}>
          <div style={{ fontSize:'2.4rem' }} aria-hidden="true">📡</div>
          <h2 className="taronga-title" style={{ color:T.text, fontSize:'clamp(1.4rem,5vw,1.8rem)', margin:0 }}>
            We could not load your chapters
          </h2>
          <p style={{ color:T.textDim, fontSize:'0.95rem', lineHeight:1.6, maxWidth:360, margin:0 }}>
            <strong>Nothing is lost.</strong> Anything you have already filmed and written is saved.
            This is a connection problem, not your work.
          </p>
          <button onClick={() => window.location.reload()}
            style={{ marginTop:'0.4rem', padding:'0.9rem 2rem', borderRadius:999, border:'none', background:T.accent, color:"#1A1205", fontSize:'1rem', fontWeight:800, cursor:'pointer' }}>
            Try again
          </button>
          <p style={{ color:T.textDim, fontSize:'0.8rem', margin:'0.2rem 0 0', opacity:0.8 }}>
            If it keeps happening, move somewhere with better signal and reload.
          </p>
        </div>
      </Shell>
    );
  }

  // ── Opener ──
  if (showIntro) {
    return (
      <Shell scroll>
        <div className="ev-horizon" />
        <div className="ev-wrap ev-intro">
          <div className="ev-eyebrow">Taronga Zoo Sydney · Twilight</div>
          <h1 className="taronga-title ev-title">Evolve</h1>
          <p className="ev-intro-lede">
            You are about to leave school. Tonight is a chance to put some of that down: where
            you have come from, where you are going, and what you want to carry with you.
          </p>

          <ol className="ev-steps">
            {INTRO_STEPS.map(st => (
              <li key={st.n} className="ev-step">
                <span className="ev-step-n">{st.n}</span>
                <span>
                  <span className="ev-step-t">{st.title}</span>
                  <span className="ev-step-b">{st.body}</span>
                </span>
              </li>
            ))}
          </ol>

          <p className="ev-intro-foot">
            Your five clips become one short film. No marks, no points. It is yours to keep.
          </p>

          <button className="ev-cta ev-intro-cta" onClick={dismissIntro}>Start the walk</button>
        </div>
      </Shell>
    );
  }

  // ── Film screen ──
  if (evScreen === 'film') {
    // The stitch screen centres itself in the viewport, so it sits outside the padded column
    // the preview and sent states share.
    if (filmPhase === 'building') {
      return (
        <Shell onHome={goHome}>
          <BuildingFilm pct={filmPct} stage={filmStage} chapters={filmChapters} />
        </Shell>
      );
    }
    return (
      <Shell onHome={goHome}>
        <div style={{ maxWidth:520, margin:'0 auto', padding:'3.5rem 1.25rem 3rem', textAlign:'center' }}>
          {(filmPhase === 'preview' || filmPhase === 'submitting') && (
            <>
              <h2 className="taronga-title" style={{ color:T.text, fontSize:'1.8rem', marginBottom:'1rem' }}>Your film</h2>
              {filmURL && filmError && (
                <div style={{ background:'rgba(232,179,60,0.12)', border:'1px solid rgba(232,179,60,0.4)', borderRadius:12, padding:'0.8rem 0.9rem', marginBottom:'0.9rem' }}>
                  <p style={{ color:T.text, margin:0, fontSize:'0.88rem', lineHeight:1.5 }}>{filmError}</p>
                  <p style={{ color:T.textDim, margin:'0.35rem 0 0', fontSize:'0.8rem', lineHeight:1.5 }}>
                    Every chapter you filmed is still saved. Try making it again from the map.
                  </p>
                </div>
              )}
              {filmURL ? (
                <video src={filmURL} controls playsInline style={{ width:'100%', borderRadius:14, marginBottom:'1.25rem', background:'#000' }} />
              ) : (
                <div style={{ marginBottom:'1.25rem' }}>
                  <p style={{ color:T.text, margin:'0 0 0.4rem' }}>
                    {filmError || 'The film could not be put together.'}
                  </p>
                  <p style={{ color:T.textDim, margin:0, fontSize:'0.85rem', lineHeight:1.5 }}>
                    Every chapter you filmed is still saved. You can try again from the map.
                  </p>
                </div>
              )}
              <button onClick={submitFilm} disabled={filmPhase === 'submitting'}
                style={{ width:'100%', padding:'0.95rem', borderRadius:999, border:'none', background:T.accent, color:'#241503', fontWeight:800, fontSize:'0.95rem', cursor:'pointer', textTransform:'uppercase', letterSpacing:'0.06em', marginBottom:'0.7rem' }}>
                {filmPhase === 'submitting' ? 'Saving…' : 'Keep this film'}
              </button>
              <button onClick={() => setEvScreen('map')} style={{ background:'none', border:'none', color:T.textDim, cursor:'pointer', fontSize:'0.85rem' }}>
                ← Back to chapters
              </button>
            </>
          )}

          {filmPhase === 'sent' && (
            <>
              <div style={{ fontSize:'2.4rem', marginBottom:'0.5rem' }}>🌅</div>
              <h2 className="taronga-title" style={{ color:T.text, fontSize:'1.8rem', marginBottom:'0.6rem' }}>That's yours to keep</h2>
              <p style={{ color:T.textDim, fontSize:'0.92rem', lineHeight:1.7, marginBottom:'1.5rem' }}>
                Your film and everything you wrote have been saved. Your teacher can give you the link to keep.
              </p>
              {filmURL && <video src={filmURL} controls playsInline style={{ width:'100%', borderRadius:14, marginBottom:'1.25rem', background:'#000' }} />}
              {souvenirLink && <TagWriter link={souvenirLink} />}
              <button onClick={goHome}
                style={{ width:'100%', padding:'0.9rem', borderRadius:999, border:`1px solid ${T.border}`, background:'rgba(0,0,0,0.25)', color:T.text, fontWeight:700, cursor:'pointer' }}>
                Finish
              </button>
            </>
          )}
        </div>
      </Shell>
    );
  }

  // ── Chapter flow ──
  if (chapter && evScreen === 'chapter') {
    const near = chapter.latitude == null ? { nearby: true } : checkAnimalProximity(chapter);

    return (
      <Shell onHome={backToMap}>
        <div style={{ maxWidth:560, margin:'0 auto', padding:'3.25rem 1.25rem 3rem' }}>
          <div style={{ textAlign:'center', marginBottom:'1.5rem' }}>
            <div style={{ fontSize:'0.66rem', fontWeight:800, letterSpacing:'0.22em', textTransform:'uppercase', color:T.accent, marginBottom:'0.4rem' }}>
              Chapter {WORDS[chapter.order - 1] || chapter.order} · {chapter.animalName}
            </div>
            <h2 className="taronga-title" style={{ color:T.text, fontSize:'clamp(1.7rem,5vw,2.2rem)', margin:0 }}>{chapter.chapter}</h2>
          </div>

          {phase === 'insight' && (
            <>
              {/* One big picture and one short idea. The "watch for" line lives on the next
                  screen where it is actually needed, so nothing competes here. */}
              <div className="ev-hero">
                <img src={chapter.image} alt="" onError={e => e.target.style.display = 'none'} />
              </div>
              <p className="ev-insight">{chapter.insight}</p>
              <button className="ev-cta ev-insight-cta" onClick={() => { setWatchLeft(WATCH_SECONDS); setPhase('watch'); }}>
                Start
              </button>
            </>
          )}

          {phase === 'watch' && (() => {
            const done60 = watchLeft === 0;
            const frac = (WATCH_SECONDS - watchLeft) / WATCH_SECONDS;
            return (
              <div className="ev-watch">
                <p className="ev-watch-prompt">{chapter.observePrompt}</p>

                <div className="ev-dial">
                  <svg viewBox="0 0 120 120" aria-hidden="true">
                    <circle cx="60" cy="60" r="54" className="ev-dial-track" />
                    <circle cx="60" cy="60" r="54" className="ev-dial-fill" pathLength="1"
                      style={{ strokeDashoffset: 1 - frac }} />
                  </svg>
                  <div className="ev-dial-mid">
                    <span className="ev-dial-num">{done60 ? '✓' : watchLeft}</span>
                    <span className="ev-dial-lbl">{done60 ? 'time up' : 'seconds'}</span>
                  </div>
                </div>

                <p className="ev-watch-hint">
                  {done60 ? 'Now put what you saw into words.' : 'Put the phone down and watch. No need to write anything yet.'}
                </p>

                <button className="ev-cta ev-insight-cta" disabled={!done60} onClick={() => setPhase('write')}>
                  {done60 ? 'Now write' : 'Keep watching'}
                </button>
                {!done60 && (
                  <button className="ev-skip" onClick={() => setWatchLeft(0)}>Skip the timer</button>
                )}
              </div>
            );
          })()}

          {phase === 'write' && (() => {
            const wc = wordCount(reflectText);
            const minWords = chapter.minWords || EVOLVE_MIN_WORDS;
            const ready = wc >= minWords;
            return (
              <>
                {/* An array prompt renders as separate paragraphs, the first one lifted out
                    bold and centred so the idea lands before the instruction. */}
                {Array.isArray(chapter.reflectionPrompt) ? (
                  <div className="ev-prompt">
                    {chapter.reflectionPrompt.map((para, pi) => (
                      <p key={pi} className={pi === 0 ? 'ev-prompt-lead' : 'ev-prompt-body'}>{para}</p>
                    ))}
                  </div>
                ) : (
                  <p style={{ color:T.text, fontSize:'1rem', lineHeight:1.7, marginBottom:'1rem', fontWeight:600 }}>{chapter.reflectionPrompt}</p>
                )}
                {/* Every chapter writes into the same panel, opening with its own short
                    first-person lead in the Taronga face that the student completes. */}
                <div className={`ev-write${ready ? ' ev-write-on' : ''}`}>
                  {chapter.writeLead && (
                    <span className="taronga-title ev-write-lead">{chapter.writeLead}</span>
                  )}
                  <textarea value={reflectText} onChange={e => setReflectText(e.target.value)}
                    rows={chapter.isPledge ? 4 : 7}
                    placeholder={chapter.placeholder} className="ev-write-input" />
                </div>
                {/* Once they clear the floor the target disappears, so a low minimum does not
                    read as the goal and invite everyone to stop at exactly twelve words. */}
                <div className={`ev-count${ready ? ' ev-count-on' : ''}`}>
                  {ready ? `${wc} word${wc === 1 ? '' : 's'}` : `${wc} / ${minWords} words`}
                </div>
                <button onClick={() => { setCamError(''); saveReflectionEarly(); setPhase('record'); }} disabled={!ready}
                  style={{ width:'100%', padding:'0.95rem', borderRadius:999, border:'none', background: ready ? T.accent : 'rgba(255,255,255,0.15)', color: ready ? '#241503' : T.textDim, fontWeight:800, cursor: ready ? 'pointer' : 'not-allowed', textTransform:'uppercase', letterSpacing:'0.06em' }}>
                  {ready ? (chapter.isPledge ? 'Make this my pledge' : 'To camera') : 'Keep writing'}
                </button>
              </>
            );
          })()}

          {phase === 'record' && (
            <>
              <div className="ev-say">
                <div className="ev-say-label">To camera</div>
                <p className="ev-say-ask">{chapter.filmPrompt}</p>
                <p className="ev-say-link">{chapter.filmLink}</p>
              </div>
              {/* ⚠️ The stage carries the height; .ev-cam derives its width from the capture
                  aspect. 🚫 Do not collapse these two back into one element — see the comment
                  on .ev-cam above. */}
              {camDebug && (
                <pre style={{ position:'fixed', top:0, left:0, right:0, zIndex:9999, margin:0,
                              background:'rgba(0,0,0,0.85)', color:'#9EF5B5', fontSize:'10px',
                              lineHeight:1.45, padding:'4px 6px', whiteSpace:'pre-wrap' }}>{camStats}</pre>
              )}
              <div className="ev-cam-stage" ref={camStageRef}>
                <div className="ev-cam">
                  {/* ⚠️ iOS: a live camera stream often reports landscape first and flips to
                      portrait once frames arrive. WebKit keeps the layer it sized for the old
                      shape and draws the portrait picture as a small rectangle inside it
                      (Cameron's phone, 2026-11-13; preview was fine because a stored clip never
                      changes shape). On every shape change, take the video out of layout and put
                      it back so WebKit rebuilds the layer. */}
                  <video ref={videoRef} playsInline muted autoPlay
                    onLoadedMetadata={reflowLiveVideo} onResize={reflowLiveVideo}
                    style={{ transform: frontCam ? 'scaleX(-1)' : 'none' }} />
                  {recording && (
                    <div style={{ position:'absolute', top:'0.7rem', left:'50%', transform:'translateX(-50%)', background:'rgba(193,39,45,0.92)', color:'white', padding:'0.28rem 0.75rem', borderRadius:999, fontSize:'0.78rem', fontWeight:700, display:'flex', alignItems:'center', gap:'0.35rem', backdropFilter:'blur(4px)' }}>
                      <span style={{ width:'7px', height:'7px', borderRadius:'50%', background:'white', animation:'bflDot 0.8s ease-in-out infinite' }} />
                      {countdown}s
                    </div>
                  )}
                </div>
              </div>
              {camError && <p style={{ color:'#FCA5A5', fontSize:'0.85rem', marginBottom:'0.8rem' }}>{camError}</p>}
              <p style={{ color:T.textDim, fontSize:'0.78rem', lineHeight:1.5, marginBottom:'0.9rem' }}>
                It's twilight, so hold your torch up near your face so the camera can see you.
              </p>
              {/* ⚠️ The camera-app shutter row Cameron asked for: one big round shutter in the
                  centre, flip on the right, nothing competing with them. The shutter becomes a
                  red square while recording, which is the universal stop affordance — the same
                  control does both, so there is never a moment with two primary buttons. */}
              <div className="ev-shutter">
                <div />
                <button className="ev-shutter-big" onClick={recording ? endRecord : beginRecord}
                  aria-label={recording ? 'Stop recording' : `Record ${CLIP_SECONDS} seconds`}>
                  <span style={{ width: recording ? '28px' : '58px', height: recording ? '28px' : '58px', borderRadius: recording ? '7px' : '50%' }} />
                </button>
                <div style={{ justifySelf:'end' }}>
                  {!recording && (
                    <button className="ev-shutter-btn" onClick={() => setFrontCam(f => !f)} aria-label="Flip camera">
                      <span className="ev-shutter-ring">⟳</span>
                      <span className="ev-shutter-lbl">Flip</span>
                    </button>
                  )}
                </div>
              </div>
              {!recording && (
                <p style={{ textAlign:'center', color:'rgba(246,232,210,0.45)', fontSize:'0.76rem', margin:'0 0 0.4rem' }}>
                  Tap the circle to record {CLIP_SECONDS} seconds
                </p>
              )}
            </>
          )}

          {phase === 'preview' && (
            <>
              {clipURLs[chapter.id] && (
                <div className="ev-cam-stage is-play">
                  <div className="ev-cam">
                    <video src={clipURLs[chapter.id]} controls playsInline />
                  </div>
                </div>
              )}
              {(() => {
                // A clip only reaches the film once Storage has it. Until then the student
                // stays put — walking away mid-upload silently loses that chapter's footage,
                // and they would not find out until the film was made.
                const up = uploadPct[chapter.id];
                const uploading = typeof up === 'number';
                const failed    = up === 'error';
                const uploaded  = up === 'done';
                const pct = uploading ? up : 0;

                return (
                  <>
                    <div style={{ marginBottom:'1.1rem' }}>
                      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', fontSize:'0.8rem', color: failed ? '#FCA5A5' : uploaded ? T.accent : T.textDim, marginBottom:'0.35rem', fontWeight:600 }}>
                        <span>
                          {uploaded ? '✓ Clip saved'
                            : failed ? 'Your clip did not save'
                            : `Saving your clip… ${pct}%`}
                        </span>
                        {uploading && <span>{pct}%</span>}
                      </div>
                      {!failed && (
                        <div style={{ height:6, background:'rgba(0,0,0,0.3)', borderRadius:3, overflow:'hidden' }}>
                          <div style={{ height:'100%', width:`${uploaded ? 100 : pct}%`, background:T.accent, transition:'width 0.3s' }} />
                        </div>
                      )}
                      {!uploaded && !failed && (
                        <p style={{ fontSize:'0.74rem', color:T.textDim, margin:'0.4rem 0 0', lineHeight:1.5 }}>
                          Keep this screen open until it finishes, or this chapter will be missing from your film.
                        </p>
                      )}
                      {failed && (
                        <p style={{ fontSize:'0.74rem', color:T.textDim, margin:'0.4rem 0 0', lineHeight:1.5 }}>
                          {/* ⚠️ "Your recording is still here" was true but incomplete: the clip
                              lives in this page's memory only, so it survives exactly as long as
                              the tab does. A student who read the old wording could reasonably
                              lock their phone and walk to wifi, which is the one thing that loses
                              it. Say the condition out loud until clips are stored on the device. */}
                          Check your connection and try again. Your recording is safe as long as you keep this screen open.
                        </p>
                      )}
                    </div>

                    {failed ? (
                      <button onClick={() => retryUpload(chapter.id)}
                        style={{ width:'100%', padding:'0.95rem', borderRadius:999, border:'none', background:T.accent, color:'#241503', fontWeight:800, cursor:'pointer', textTransform:'uppercase', letterSpacing:'0.06em', marginBottom:'0.6rem' }}>
                        Try saving again
                      </button>
                    ) : (
                      <button onClick={saveChapter} disabled={saving || !uploaded}
                        style={{ width:'100%', padding:'0.95rem', borderRadius:999, border:'none', background: uploaded && !saving ? T.accent : 'rgba(255,255,255,0.15)', color: uploaded && !saving ? '#241503' : T.textDim, fontWeight:800, cursor: uploaded && !saving ? 'pointer' : 'not-allowed', textTransform:'uppercase', letterSpacing:'0.06em', marginBottom:'0.6rem' }}>
                        {saving ? 'Saving…' : uploaded ? 'Keep this chapter' : 'Waiting for your clip…'}
                      </button>
                    )}

                    <button onClick={() => { setCamError(''); setPhase('record'); setCountdown(CLIP_SECONDS); }} disabled={uploading}
                      style={{ width:'100%', padding:'0.8rem', borderRadius:999, border:`1px solid ${T.border}`, background:'none', color:T.textDim, fontWeight:600, cursor: uploading ? 'not-allowed' : 'pointer', opacity: uploading ? 0.45 : 1 }}>
                      Record it again
                    </button>
                  </>
                );
              })()}
            </>
          )}

          {phase !== 'insight' && chapter.latitude != null && !near.nearby && (
            <p style={{ color:T.textDim, fontSize:'0.78rem', textAlign:'center', marginTop:'1rem' }}>
              You've moved away from {chapter.animalName}.
            </p>
          )}
        </div>
      </Shell>
    );
  }

  // ── Map / chapter list ──
  const doneCount = Object.keys(done).length;

  return (
    <Shell onHome={goHome}>
      {/* The page warms from deep dusk at the top to last light at the bottom, so moving down
          the trail is literally walking toward the horizon the film closes on. */}
      <div className="ev-horizon" />
      <div className="ev-wrap">

        <header className="ev-head">
          <div className="ev-eyebrow">Taronga Zoo Sydney · Twilight</div>
          <h1 className="taronga-title ev-title">Evolve</h1>
          <p className="ev-sub">Five chapters. One story. Yours.</p>
          <button className="ev-how" onClick={() => setShowIntro(true)}>How this works</button>
          {studentName && (
            <div className="ev-progress">
              <span className="ev-rule" />
              <span>{studentName} · {doneCount === 0 ? 'not started' : `${WORDS[doneCount - 1]} of five`}</span>
              <span className="ev-rule" />
            </div>
          )}
        </header>

        {!locationEnabled && (
          <button onClick={() => enableLocation?.()} className="ev-gps">
            <span className="ev-gps-dot" />
            Turn on location so chapters unlock as you reach each animal
          </button>
        )}

        <ol className="ev-trail">
          {EVOLVE_STORY_ORDER.map((c, i) => {
            const complete = !!done[c.id];
            const near = c.latitude == null ? { nearby: true, distance: null } : checkAnimalProximity(c);
            // ⚠️ NO SEQUENCE GATE. Chapters used to also require the previous one finished.
            // That is fine for one class and does not survive a cohort: on 2026-09-22, 30 groups
            // were all forced to start at the kangaroo, which made a 90-student traffic jam at
            // stop one and only 4-5 groups finished. Proximity is the only lock now, so a cohort
            // can be split across the route and each group walks its own way round.
            //
            // The FILM is unaffected: buildEvolveFilm is handed EVOLVE_STORY_ORDER filtered to
            // whichever chapters have a clip, so it always assembles in narrative order no matter
            // what order they were filmed in. Capture order and story order were always separate.
            const locked = !complete && !near.nearby;
            const state = complete ? 'done' : locked ? 'locked' : 'open';
            // Whether the lit run continues past this row. Two finished neighbours join on the
            // row boundary; a run that stops here gets its end faded out instead.
            const joinTop = i > 0 && !!done[EVOLVE_STORY_ORDER[i - 1].id];
            const joinBottom = i < EVOLVE_STORY_ORDER.length - 1
              ? !!done[EVOLVE_STORY_ORDER[i + 1].id]
              : allDone;                       // the last chapter joins the leg to the film
            return (
              <li key={c.id} className={`ev-stop ev-${state}${justLit === i ? ' ev-just' : ''}`}
                  style={{ animationDelay: `${0.06 * i}s` }}>
                <span className="ev-gutter" aria-hidden="true">
                  {/* Lit by this stop's own completion. It used to be the previous chapter's,
                      which only made sense while the walk was forced into order — free-flowing,
                      that would dash the leg beside a chapter the student had already finished.
                      The trail now fills in wherever they have actually been. */}
                  <Segment lit={complete} side={i % 2 === 0 ? 'l' : 'r'} first={i === 0} index={i}
                           draw={justLit === i} joinTop={joinTop} joinBottom={joinBottom} />
                  <span className="ev-node" style={{ left: i % 2 === 0 ? '16%' : '84%' }}>{complete ? '✓' : ''}</span>
                </span>

                <button className="ev-card" onClick={() => !locked && !complete && openChapter(c)} disabled={complete || locked}>
                  <span className="ev-card-text">
                    <span className="ev-chapter">Chapter {WORDS[i]}</span>
                    <span className="taronga-title ev-name">{c.chapter}</span>
                    <span className="ev-meta">
                      {complete ? 'Written and filmed'
                        : locked ? `Walk to the ${c.animalName.toLowerCase()}${near.distance != null ? ` · ${near.distance} m away` : ''}`
                        : c.animalName}
                    </span>
                  </span>
                  <span className="ev-still" style={{ backgroundImage: `url(${c.image})` }} />
                </button>
              </li>
            );
          })}

          {/* The destination sits in the horizon glow at the end of the trail. */}
          <li className={`ev-stop ev-end ${allDone ? 'ev-open' : 'ev-locked'}`}>
            <span className="ev-gutter" aria-hidden="true">
              {/* joinTop: this leg is only ever lit when every chapter is, so the stop above it
                  is lit too and the join is real. Without it the final leg would fade at the top
                  against a solid tiger leg — a seam in the one moment the trail should be whole. */}
              <Segment lit={allDone} side="l" last index={EVOLVE_CHAPTERS.length}
                       draw={justLit === EVOLVE_CHAPTERS.length} joinTop={allDone} />
              <span className="ev-node ev-node-end" style={{ left: '16%' }}>✦</span>
            </span>
            <div className="ev-dest">
              <span className="ev-chapter">The end of the walk</span>
              <span className="taronga-title ev-name">Your film</span>
              {filmPhase === 'sent' ? (
                <>
                  <span className="ev-meta">Saved. Yours to keep.</span>
                  <button className="ev-cta" onClick={() => setEvScreen('film')}>Watch your film</button>
                  {/* One backgrounded tab used to ruin the keepsake permanently: the film is
                      captured in real time, and once it was sent there was no way back to this
                      button. Re-submitting reuses the existing souvenir token, so any NFC tag
                      already written keeps working. */}
                  <button className="ev-skip" onClick={startFilm} style={{ marginTop:'0.5rem' }}>
                    Make it again
                  </button>
                </>
              ) : allDone ? (
                <>
                  <span className="ev-meta">
                    {filmedCount > 0
                      ? `${filmedCount} chapter${filmedCount === 1 ? '' : 's'} ready to become one film.`
                      : 'Your writing is safe, but none of your clips reached us. Tell your teacher.'}
                  </span>
                  <button className="ev-cta" onClick={startFilm} disabled={filmedCount === 0}>Make my film</button>
                </>
              ) : (
                <span className="ev-meta">Your five chapters become one short film, once the walk is done.</span>
              )}
            </div>
          </li>
        </ol>
      </div>


    </Shell>
  );
}
