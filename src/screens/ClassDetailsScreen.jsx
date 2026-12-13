import { useState, useEffect } from 'react';
import { openHighlightsPackage } from '../utils/highlightsPackage';
import {
  collection, doc, getDoc, getDocs, onSnapshot,
  writeBatch, setDoc, updateDoc, deleteDoc, query, where, serverTimestamp,
} from 'firebase/firestore';
import { db, auth } from '../firebase';
import { findMediaPath } from '../utils/mediaProbe';
import { normaliseCode, safeStudentId, legacyStoragePath, averageQuizPercent,
         preTestPercent, averagePreTestPercent } from '../utils/helpers';
import { SignedVideo, SignedImage, SignedLink } from '../components/SignedMedia';
import { useApp } from '../context/AppContext';
import { ZOOSNOOZ_ANIMALS } from '../data/zoosnoozAnimals';
import { ZOOYARD_ANIMALS } from '../data/zooyardAnimals';
import { EVOLVE_CHAPTERS, EVOLVE_STORY_ORDER } from '../data/evolveAnimals';
import { openEvolveCertificates, openEvolveAdviceSheet } from '../utils/evolveCertificates';
import { WD_STOPS } from '../modes/wildest-dreams/content';
import { wildestDreamsSouvenirLink } from '../utils/evolveSouvenir';

// What a teacher calls each programme. ⚠️ 'standard' AND an absent sessionType both mean
// Tracka Trek — see CLAUDE.md, Programme names. 🚫 A new mode must be added here or its
// classes quietly read as a zoo visit, which is the fourth time that trap would have bitten.
const PROGRAMME_LABEL = {
  standard:         'Tracka Trek',
  zoosnooz:         'ZooSnooz',
  zooyard:          'ZooYard',
  evolve:           'Evolve',
  'wildest-dreams': 'Wildest Dreams',
};

// The chapter whose writing is the pledge — surfaced as its own column for teachers.
const EVOLVE_PLEDGE_ID = (EVOLVE_CHAPTERS.find(c => c.isPledge) || {}).id;

// ── The class screen's own stylesheet (2026-11-15) ───────────────────────────────────
// Scoped to .cd-root so no other portal screen is touched. It exists because this screen
// had accumulated a different visual decision per panel: five stat cards in five unrelated
// colours, dark-green table headers in shouting uppercase, gradient rules either side of
// section titles, emoji headings, and three different card treatments.
//
// ⚠️ NO BACKTICKS ANYWHERE IN THIS STRING — it is a JS template literal and a backtick in a
//    comment ends it. The build has failed on exactly that before (see CLAUDE.md).
// 🚫 No shadows for decoration, no gradient fills, no glows. Flat white, one hairline border,
//    one ink colour, one accent. Cameron's standing rule for the education products.
// The student table's columns, written once so the head and the rows cannot drift apart.
// ⚠️ The actions column is a FIXED width, wide enough for all three labelled buttons.
// 'auto' or an fr track sizes to its content, so the one row carrying a New device button
// widens its own column and knocks every other cell in that row out of line. Twice now.
const CD_COLS = 'minmax(130px,1fr) 64px 64px 64px 92px 104px 108px 296px';
// Same rule as above: the last track is a FIXED width, never auto and never an fr.
const CD_COLS_ZZ = 'minmax(130px,1fr) 70px 70px 118px 104px 112px 296px';

const CD_CSS = `
/* ⚠️⚠️ ONE STYLESHEET, TWO PALETTES. Night is the same rules with different tokens, set by
   .is-night on the root. Until 2026-11-15 ZooSnooz was withheld from this sheet entirely and
   re-stated every panel, table and tab as inline styles, so it drifted into a different
   product: no tabs worth seeing, no stat cards, grey default buttons where a cd-* class was
   used by mistake, and five greens that appeared nowhere else.
   🚫 Do not add a colour literal below. Add a token, and give it a night value here, or the
   drift starts again one rule at a time. */
.cd-root {
  --cd-bg: #F4F6F2;
  --cd-card: #fff;
  --cd-line: #E2E6DF;
  --cd-line-soft: #EEF1EC;
  --cd-ink: #0A2F1F;
  --cd-ink-2: #14231B;
  --cd-muted: #6B736D;
  --cd-faint: #B6BEB8;
  --cd-accent: #1A5238;
  --cd-on-accent: #fff;
  --cd-hover: #F1F5F1;
  --cd-row-hover: #FAFBF9;
  --cd-thead: #F7F9F6;
  --cd-chip: #E6ECE7;
  --cd-chip-ink: #4A7C61;
  --cd-good-bg: #F0FDF4; --cd-good-line: #BBF7D0; --cd-good-ink: #15803D;
  --cd-warn-bg: #FFFBEB; --cd-warn-line: #FDE68A; --cd-warn-ink: #B45309;
  --cd-info-bg: #EFF6FF; --cd-info-line: #BFDBFE; --cd-info-ink: #1D4ED8;
  --cd-bad-ink: #B91C1C;
  --cd-side: #0A2F1F;
  --cd-side-line: rgba(255,255,255,0.09);
  --cd-side-ink: rgba(255,255,255,0.74);
  --cd-side-strong: #fff;
  --cd-side-label: rgba(255,255,255,0.4);
  --cd-side-key: rgba(255,255,255,0.45);
  --cd-side-val: rgba(255,255,255,0.9);
  --cd-side-hover: rgba(255,255,255,0.06);
  --cd-side-btn: rgba(255,255,255,0.1);
  --cd-side-btn-line: rgba(255,255,255,0.22);
  background: var(--cd-bg);
}
.cd-root.is-night {
  --cd-bg: #020D06;
  --cd-card: rgba(255,255,255,0.045);
  --cd-line: rgba(168,196,178,0.18);
  --cd-line-soft: rgba(168,196,178,0.1);
  --cd-ink: #D4EDE0;
  --cd-ink-2: #C6E2D2;
  --cd-muted: rgba(184,212,192,0.62);
  --cd-faint: rgba(184,212,192,0.3);
  --cd-accent: #4A9E6B;
  --cd-on-accent: #04170C;
  --cd-hover: rgba(255,255,255,0.08);
  --cd-row-hover: rgba(255,255,255,0.035);
  --cd-thead: rgba(255,255,255,0.03);
  --cd-chip: rgba(74,158,107,0.2);
  --cd-chip-ink: #A8C4B2;
  --cd-good-bg: rgba(46,125,85,0.14); --cd-good-line: rgba(74,158,107,0.35); --cd-good-ink: #6FBF8E;
  --cd-warn-bg: rgba(245,158,11,0.1); --cd-warn-line: rgba(245,158,11,0.28); --cd-warn-ink: #E0A526;
  --cd-info-bg: rgba(96,165,250,0.1); --cd-info-line: rgba(96,165,250,0.25); --cd-info-ink: #7FB3F5;
  --cd-bad-ink: #F87171;
  --cd-side: linear-gradient(180deg,#071E14 0%,#040F08 100%);
  --cd-side-line: rgba(46,125,85,0.22);
  --cd-side-ink: rgba(212,237,224,0.75);
  --cd-side-strong: #D4EDE0;
  --cd-side-label: rgba(184,212,192,0.45);
  --cd-side-key: rgba(184,212,192,0.55);
  --cd-side-val: #D4EDE0;
  --cd-side-hover: rgba(255,255,255,0.07);
  --cd-side-btn: rgba(255,255,255,0.08);
  --cd-side-btn-line: rgba(168,196,178,0.28);
}
.cd-root .lms-main-inner { max-width: 1180px; }

/* The shell. Night restates only what the tokens cannot reach. */
.cd-root.is-night .lms-topbar { background: linear-gradient(135deg,#071E14 0%,#0A2F1F 60%,#071E14 100%); border-bottom: 1px solid rgba(168,196,178,0.2); }
.cd-brand { color: var(--t-deep); }
.cd-brand-sub { color: var(--t-slate); }
.cd-root.is-night .cd-brand { color: #D4EDE0; }
.cd-root.is-night .cd-brand-sub { color: rgba(184,212,192,0.65); }
.cd-root.is-night .lms-signout-btn { background: rgba(46,125,85,0.25); border-color: rgba(168,196,178,0.4); color: #A8C4B2; }
.cd-root.is-night .lms-main { background: var(--cd-bg); }

/* Getting out of a class was one grey line in a list of ten documents, so it read as
   another link rather than the way back. It is its own control at the top of the sidebar
   now. ⚠️ There was briefly a second one above the class name as well; two ways back on
   one screen is clutter, and the sidebar is where it belongs. */
.cd-side-back {
  appearance: none; font: inherit; cursor: pointer; width: 100%;
  display: flex; align-items: center; gap: 0.55rem;
  margin-bottom: 0.95rem; padding: 0.62rem 0.85rem;
  background: var(--cd-side-btn); border: 1px solid var(--cd-side-btn-line);
  border-radius: 12px; color: var(--cd-side-strong); font-size: 0.86rem; font-weight: 700;
  transition: background 0.15s, border-color 0.15s;
}
.cd-side-back:hover { background: var(--cd-side-hover); border-color: var(--cd-side-strong); }
.cd-side-back:focus-visible { outline: 3px solid #E0A526; outline-offset: 2px; }
.cd-side-back svg { width: 15px; height: 15px; flex-shrink: 0; }

/* Header: the class is the page title, the code is the thing teachers come back for. */
.cd-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 1.5rem; flex-wrap: wrap; margin-bottom: 1.25rem; }
.cd-title { margin: 0 0 0.3rem; font-size: clamp(1.5rem, 3vw, 2rem); line-height: 1.1; color: var(--cd-ink); letter-spacing: -0.01em; }
.cd-meta { margin: 0; font-size: 0.86rem; color: var(--cd-muted); display: flex; align-items: center; flex-wrap: wrap; gap: 0 0.5rem; }
.cd-dot { width: 3px; height: 3px; border-radius: 50%; background: var(--cd-faint); display: inline-block; }
.cd-code {
  display: inline-flex; align-items: baseline; gap: 0.6rem; align-self: flex-start;
  background: var(--cd-card); border: 1px solid var(--cd-line); border-radius: 12px;
  padding: 0.55rem 0.9rem; cursor: pointer; font: inherit; transition: border-color 0.15s;
}
.cd-code:hover { border-color: var(--cd-accent); }
.cd-code-label { font-size: 0.68rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: var(--cd-muted); }
.cd-code-value { font-family: 'Taronga Headline', 'Bebas Neue', sans-serif; font-size: 1.5rem; line-height: 1; letter-spacing: 0.12em; color: var(--cd-ink); }

/* Tabs. They were missed entirely as a 0.88rem underline, so they are now the second
   biggest thing on the page and they stay put when the page scrolls. */
.cd-tabs {
  position: sticky; top: 0; z-index: 5;
  display: flex; gap: 0.35rem; margin: 0 0 1.75rem;
  background: var(--cd-bg); border-bottom: 1px solid var(--cd-line);
}
.cd-tab {
  appearance: none; background: none; border: 0; cursor: pointer; font: inherit;
  display: inline-flex; align-items: center; gap: 0.5rem;
  font-size: 1rem; font-weight: 600; color: var(--cd-muted);
  padding: 0.85rem 0.9rem; margin-bottom: -1px;
  border-bottom: 3px solid transparent; transition: color 0.15s, border-color 0.15s;
}
.cd-tab:hover { color: var(--cd-ink); }
.cd-tab[aria-selected="true"] { color: var(--cd-ink); font-weight: 700; border-bottom-color: var(--cd-accent); }
.cd-tab:focus-visible { outline: 3px solid #E0A526; outline-offset: -3px; }
.cd-tab-count {
  font-size: 0.75rem; font-weight: 700; font-variant-numeric: tabular-nums;
  background: var(--cd-chip); color: var(--cd-chip-ink); border-radius: 999px; padding: 0.1rem 0.45rem;
}
.cd-tab[aria-selected="true"] .cd-tab-count { background: var(--cd-accent); color: var(--cd-on-accent); }

/* Stat row: one ink colour. The number is the information; the colour never was. */
.cd-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 0.75rem; margin-bottom: 2rem; }
.cd-stat { background: var(--cd-card); border: 1px solid var(--cd-line); border-radius: 14px; padding: 1.1rem 1.2rem; }
.cd-stat-val { font-size: 1.9rem; font-weight: 700; color: var(--cd-ink); line-height: 1; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
.cd-stat-label { margin-top: 0.35rem; font-size: 0.78rem; color: var(--cd-muted); font-weight: 500; }

/* Sections and panels: one card treatment, one heading treatment. */
.cd-section { margin-bottom: 2rem; }
.cd-h3 { margin: 0 0 0.9rem; font-size: 1.15rem; font-weight: 700; color: var(--cd-ink); letter-spacing: -0.015em; }
.cd-panel { background: var(--cd-card); border: 1px solid var(--cd-line); border-radius: 14px; padding: 1.15rem 1.25rem; margin-bottom: 0.75rem; }
.cd-panel-title { margin: 0 0 0.8rem; font-size: 0.9rem; font-weight: 700; color: var(--cd-ink-2); }
.cd-lede { margin: 0; font-size: 0.86rem; color: var(--cd-muted); line-height: 1.55; }
.cd-eyebrow { margin: 0 0 0.7rem; font-size: 0.68rem; font-weight: 700; color: var(--cd-muted); text-transform: uppercase; letter-spacing: 0.07em; }

/* Student table. One grid definition for the head and every row, so a row with an extra
   button can no longer stretch its own columns out of line with the rest. */
.cd-table { background: var(--cd-card); border: 1px solid var(--cd-line); border-radius: 14px; overflow: hidden; margin-bottom: 1.25rem; }
.cd-row { display: grid; align-items: center; gap: 0.75rem; padding: 0.8rem 1.1rem; }
.cd-row > * { min-width: 0; }
.cd-thead { background: var(--cd-thead); border-bottom: 1px solid var(--cd-line); }
.cd-th { font-size: 0.72rem; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: var(--cd-muted); }
.cd-tr + .cd-tr { border-top: 1px solid var(--cd-line-soft); }
.cd-tr:hover { background: var(--cd-row-hover); }
.cd-who { display: flex; align-items: center; gap: 0.65rem; }
.cd-avatar { width: 30px; height: 30px; border-radius: 50%; flex-shrink: 0; display: flex; align-items: center; justify-content: center; font-size: 0.75rem; font-weight: 700; background: var(--cd-chip); color: var(--cd-chip-ink); }
.cd-avatar.is-done { background: var(--cd-accent); color: var(--cd-on-accent); }
.cd-name { font-weight: 600; color: var(--cd-ink-2); font-size: 0.9rem; overflow-wrap: anywhere; }
.cd-num { font-weight: 600; color: var(--cd-ink-2); font-size: 0.9rem; font-variant-numeric: tabular-nums; }
.cd-nil { color: var(--cd-faint); font-size: 0.85rem; }
.cd-bar { flex: 1; min-width: 36px; height: 4px; border-radius: 3px; background: var(--cd-chip); overflow: hidden; display: block; }
.cd-bar > span { display: block; height: 100%; border-radius: 3px; background: var(--cd-accent); }
.cd-view {
  font: inherit; font-size: 0.78rem; font-weight: 600; cursor: pointer;
  background: var(--cd-card); color: var(--cd-accent); border: 1px solid var(--cd-line); border-radius: 8px; padding: 0.3rem 0.7rem;
  transition: background 0.15s, border-color 0.15s;
}
.cd-view:hover { background: var(--cd-hover); border-color: var(--cd-accent); }
.cd-root.is-night .cd-view { color: #A8C4B2; }
.cd-state { font-size: 0.8rem; font-weight: 600; display: inline-flex; align-items: center; gap: 0.4rem; color: var(--cd-muted); }
.cd-state::before { content: ''; width: 7px; height: 7px; border-radius: 50%; background: #C9A227; }
.cd-state.is-done { color: var(--cd-accent); }
.cd-state.is-done::before { background: var(--cd-accent); }
.cd-root.is-night .cd-state.is-done { color: #6FBF8E; }

/* Row actions are quiet until you reach for them. Restore and Delete were the loudest
   thing on the page, in amber and red, repeated on every single row. */
.cd-acts { display: flex; align-items: center; justify-content: flex-end; gap: 0.3rem; flex-wrap: wrap; }
.cd-act {
  appearance: none; font: inherit; cursor: pointer;
  display: inline-flex; align-items: center; gap: 0.35rem; white-space: nowrap;
  font-size: 0.8rem; font-weight: 600; padding: 0.3rem 0.6rem;
  background: var(--cd-card); color: var(--cd-muted); border: 1px solid var(--cd-line); border-radius: 8px;
  transition: background 0.15s, color 0.15s, border-color 0.15s;
}
.cd-act:hover { background: var(--cd-hover); color: var(--cd-ink); border-color: var(--cd-faint); }
.cd-act.is-danger:hover { background: #FEF2F2; color: #B91C1C; border-color: #FECACA; }
.cd-root.is-night .cd-act.is-danger:hover { background: rgba(185,28,28,0.18); color: #FCA5A5; border-color: rgba(252,165,165,0.4); }
.cd-act:disabled { opacity: 0.4; cursor: not-allowed; }
.cd-act:focus-visible { outline: 2px solid #E0A526; outline-offset: 1px; }
.cd-act svg { width: 13px; height: 13px; flex-shrink: 0; }

/* Sidebar, matched to the dashboard so moving between them is not a change of product. */
.cd-side.lms-sidebar { background: var(--cd-side); border-right: 0; padding: 1.5rem 0.9rem 1.25rem; }
.cd-root.is-night .cd-side.lms-sidebar { border-right: 1px solid rgba(46,125,85,0.2); }
.cd-side .lms-sidebar-logo { border-bottom: 1px solid var(--cd-side-line); padding: 0 1rem 1.1rem; margin-bottom: 1.1rem; }
.cd-side .lms-nav-icon { display: none; }
.cd-side .lms-nav-item {
  border-radius: 12px; padding: 0.62rem 0.85rem; font-size: 0.92rem; font-weight: 600; line-height: 1.3;
  color: var(--cd-side-ink); background: transparent; border: 0; width: 100%; text-align: left;
}
.cd-side .lms-nav-item:hover { background: var(--cd-side-hover); color: var(--cd-side-strong); }
.cd-side .lms-nav-group-label { padding: 0 0.85rem; font-size: 0.78rem; color: var(--cd-side-label); text-transform: none; letter-spacing: 0; font-weight: 500; }
.cd-info { padding: 0 0.85rem; display: flex; flex-direction: column; gap: 0.5rem; }
.cd-info-row { display: flex; flex-direction: column; gap: 0.1rem; }
.cd-info-key { font-size: 0.76rem; color: var(--cd-side-key); }
.cd-info-val { font-size: 0.88rem; color: var(--cd-side-val); font-weight: 600; }

@media (max-width: 900px) {
  .cd-head { flex-direction: column; }
  .cd-tabs { overflow-x: auto; }
}
@media (prefers-reduced-motion: reduce) {
  .cd-tab, .cd-act, .cd-view, .cd-code { transition: none; }
}

/* ── Before and after ─────────────────────────────────────────
   TWO BARS FOR THE CLASS. It has been a dumbbell (one row per student) and a single
   class dumbbell before that; both were rejected. Two bars from a common zero is the
   plainest honest form for two readings of one class, and it is what was asked for.
   ⚠⚠ AMBER vs GREEN, NOT TWO SHADES OF ONE GREEN. The shades read as a light bar and
      a dark bar of the same thing. The pair was chosen with scripts/validate_palette.js,
      not by eye: #B4722A vs #1A5238 is worst-case CVD dE 17.1 (protan), 29.4 (tritan),
      normal-vision 26.1, both over 3:1 on the card. Blue (#4A6FA5) lost on tritan 14.2.
   ⚠ The validator also FAILS this pair on lightness band and chroma floor, and both
      failures are #1A5238 alone - the Taronga accent is darker and greyer than a generic
      categorical band wants. 🚫 Do not brighten it; it is --cd-accent portal-wide.
   ⚠ BOTH BARS START AT ZERO AND SHARE ONE 0-100 SCALE. That is the whole reason this
      form is readable; a bar chart with a truncated or per-bar axis lies about the ratio.
   ⚠⚠ THE BARS ARE "Pre-test" AND "At the animals", AND THE LEDE SAYS WHAT EACH ONE
      ASKS FOR: the concepts in the classroom, versus applying them in the real world.
      That contrast IS the reason the gap is not a mark, so the two have to travel
      together. 🚫 Never label the gap as an improvement score, never merge the two
      numbers, and never cut the lede's "a direction, not a mark" - every surface that
      shows both figures has to keep saying it. */
/* name | bar | value, one row per reading. Two rows, so the row labels ARE the legend
   and a separate legend box would just repeat them. */
.ba-info     { position: relative; display: inline-flex; vertical-align: middle; margin-left: 0.45rem; }
.ba-info-btn { width: 18px; height: 18px; padding: 0; border-radius: 50%; cursor: pointer;
               border: 1px solid var(--cd-line); background: var(--cd-chip); color: var(--cd-chip-ink);
               font-family: inherit; font-size: 0.68rem; font-weight: 800; line-height: 1;
               display: inline-flex; align-items: center; justify-content: center; }
.ba-info-btn:hover { background: var(--cd-accent); color: var(--cd-on-accent); border-color: var(--cd-accent); }
/* ⚠⚠ The popover sits inside an <h3>, so it MUST reset the heading's weight, size, case
   and spacing or it renders as bold shouting - which it did on the first attempt.
   🚫 Never write that reset as a font shorthand whose family slot is 'inherit', e.g.
   font: 500 0.76rem/1.5 inherit. That slot does not accept 'inherit', so the whole
   declaration is INVALID and the browser drops ALL of it, silently, leaving the
   heading's own type in place. Set the four properties separately. */
.ba-info-pop { position: absolute; left: 0; top: calc(100% + 9px); z-index: 6;
               width: 290px; max-width: 70vw; background: var(--cd-ink); color: #fff;
               font-family: inherit; font-size: 0.76rem; font-weight: 500; line-height: 1.5;
               letter-spacing: 0; text-transform: none;
               border-radius: 8px; padding: 0.6rem 0.75rem; box-shadow: 0 6px 20px rgba(0,0,0,0.16);
               opacity: 0; visibility: hidden; pointer-events: none; transition: opacity 0.12s; }
.ba-info:hover .ba-info-pop,
.ba-info-btn:focus-visible + .ba-info-pop,
.ba-info-pop[data-open] { opacity: 1; visibility: visible; }
.ba-chart  { --ba-grid: minmax(110px, 180px) 1fr 54px; margin: 1.2rem 0 0; }
.ba-b      { display: grid; grid-template-columns: var(--ba-grid); align-items: center; gap: 0.9rem; padding: 0.3rem 0; }
.ba-b-name { font-size: 0.82rem; font-weight: 600; color: var(--cd-ink); }
.ba-b-track{ height: 24px; background: var(--cd-line-soft); border-radius: 4px; }
.ba-b-fill { height: 100%; border-radius: 4px; min-width: 3px; }
.ba-b-val  { font-size: 0.95rem; font-weight: 800; text-align: right; color: var(--cd-ink); font-variant-numeric: tabular-nums; }
.ba-scale    { display: grid; grid-template-columns: var(--ba-grid); gap: 0.9rem; margin-top: 0.35rem; }
.ba-scale-in { grid-column: 2; display: flex; justify-content: space-between;
               font-size: 0.58rem; color: var(--cd-faint); font-weight: 700; }
.ba-foot   { display: grid; grid-template-columns: var(--ba-grid); gap: 0.9rem; margin-top: 0.75rem; }
.ba-delta  { grid-column: 2 / -1; justify-self: start; background: var(--cd-chip); color: var(--cd-chip-ink);
             font-size: 0.74rem; font-weight: 800; border-radius: 40px; padding: 0.24rem 0.75rem; }
.ba-delta.is-down { background: #FEF2F2; color: var(--cd-bad-ink); }
@media (max-width: 620px) {
  .ba-b, .ba-scale, .ba-foot { grid-template-columns: 1fr 54px; gap: 0.2rem 0.9rem; padding-bottom: 0.3rem; }
  .ba-b-track { grid-column: 1 / -1; order: 3; }
  .ba-scale-in, .ba-delta { grid-column: 1 / -1; }
}
}
`;
import { openTeacherInfoSheet } from '../utils/teacherInfoSheet';
import { openZooSnoozInfoSheet } from '../utils/zoosnoozInfoSheet';
import { openZooYardInfoSheet } from '../utils/zooyardInfoSheet';

// ─── Helpers ────────────────────────────────────────────────────────────────

// ZooYard writes scores flat on `zooyard.{animalId}` ({ behaviour, detail, writing, quizCorrect,
// points, ... }) rather than nesting them under `observationScore` the way daytime/ZooSnooz do.
// Everything the teacher analytics needs is derived per-habitat so it stays live as students
// work — `zooyard.totalPoints` is only stamped once at citizen-science submit and would read 0
// for anyone still mid-session.
/* The ⓘ beside "Before and after".
   ⚠️ MODULE LEVEL: defined inside ClassDetailsScreen this trips the React compiler's
      "Cannot create components during render".
   ⚠⚠ THIS CARRIES THE "two separate tests" DISCLOSURE, which used to be a sentence
      under the heading. CLAUDE.md requires every surface showing both figures to say
      they are not one test. 🚫 Do not reduce this to decoration or drop the first
      sentence of the text - a panel that shows a pre-test number beside a zoo number
      with nothing distinguishing them is the thing that rule exists to prevent.
   ⚠️ A REAL <button>, NOT A HOVER-ONLY TOOLTIP. Hover alone has no touch equivalent
      and no keyboard equivalent, so on a tablet - which is what a teacher is often
      holding - the text would be unreachable. Click toggles it, hover and keyboard
      focus also open it. */
function BaInfo({ text }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="ba-info">
      <button
        type="button"
        className="ba-info-btn"
        aria-expanded={open}
        aria-label="What these two tests are"
        onClick={() => setOpen(o => !o)}
        onBlur={() => setOpen(false)}
      >i</button>
      <span className="ba-info-pop" role="note" data-open={open ? '1' : undefined}>{text}</span>
    </span>
  );
}

function buildZyStats(student) {
  const zy = student?.zooyard || {};
  const done = ZOOYARD_ANIMALS.map(a => ({ animal: a, d: zy[a.id] })).filter(x => x.d?.completed);
  const points = done.reduce((sum, x) => sum + (x.d.points || 0), 0);
  const scored = done.filter(x => typeof x.d.behaviour === 'number');
  const totals = scored.reduce((acc, x) => ({
    b: acc.b + (x.d.behaviour || 0),
    d: acc.d + (x.d.detail    || 0),
    w: acc.w + (x.d.writing   || 0),
  }), { b: 0, d: 0, w: 0 });
  const quizCorrect = done.filter(x => x.d.quizCorrect === true).length;
  return {
    raw: student,
    name: student.name || student.id,
    habitats: done.length,
    points,
    obsCount: scored.length,
    totals,
    avgScore: scored.length ? (totals.b + totals.d + totals.w) / (3 * scored.length) : null,
    quizCorrect,
    quizTotal: done.length,
    quizPct: done.length ? Math.round((quizCorrect / done.length) * 100) : null,
    observations: done.filter(x => x.d.observation).length,
    sessionCompleted: !!zy.sessionCompleted,
    citizenScience: zy.citizenScience || null,
  };
}

function RadarSVG({ avgB, avgD, avgW, dark, labels }) {
  const [labelB, labelD, labelW] = labels || ['Behaviour', 'Detail', 'Writing'];
  const cx = 80, cy = 80, r = 58;
  const axes = [
    { label: labelB, val: avgB/5, angle: -90 },
    { label: labelD, val: avgD/5, angle: 30  },
    { label: labelW, val: avgW/5, angle: 150 },
  ];
  const pt = (ratio, angle) => {
    const a = (angle * Math.PI) / 180;
    return [cx + ratio * r * Math.cos(a), cy + ratio * r * Math.sin(a)];
  };
  const gridLevels = [0.25, 0.5, 0.75, 1];
  const dataPoints = axes.map(ax => pt(ax.val, ax.angle));
  const dataPath = dataPoints.map((p,i) => `${i===0?'M':'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ') + 'Z';
  const gridColor = dark ? 'rgba(46,125,85,0.25)' : '#E5E5E5';
  const dotColor  = dark ? '#4A9E6B' : 'var(--t-mid)';
  const textColor = dark ? 'rgba(184,212,192,0.75)' : '#555';
  const valColor  = dark ? '#D4EDE0' : 'var(--t-deep)';
  // ⚠️ The axis labels sit at 1.28x the radius, which is OUTSIDE a 0 0 160 160 box, so
  //    "Accuracy" was clipped off the right edge. The box is padded, not the chart resized.
  return (
    <svg viewBox="-16 -6 192 178" style={{ width:'100%', maxWidth:'250px' }}>
      {gridLevels.map(lvl => {
        const pts = axes.map(ax => pt(lvl, ax.angle));
        return <polygon key={lvl} points={pts.map(p=>p.join(',')).join(' ')} fill="none" stroke={gridColor} strokeWidth="0.8" />;
      })}
      {axes.map(ax => { const [x,y] = pt(1, ax.angle); return <line key={ax.label} x1={cx} y1={cy} x2={x} y2={y} stroke={gridColor} strokeWidth="0.8" />; })}
      <path d={dataPath} fill={dark ? 'rgba(46,125,85,0.25)' : 'rgba(46,125,85,0.2)'} stroke={dotColor} strokeWidth="1.5" />
      {dataPoints.map((p,i) => <circle key={i} cx={p[0]} cy={p[1]} r="3" fill={dotColor} />)}
      {axes.map(ax => { const [lx,ly] = pt(1.28, ax.angle); return <text key={ax.label} x={lx} y={ly} textAnchor="middle" dominantBaseline="middle" fontSize="8.5" fill={textColor} fontFamily="DM Sans, sans-serif">{ax.label}</text>; })}
      {axes.map((ax,i) => <text key={`v${i}`} x={dataPoints[i][0]} y={dataPoints[i][1]-5} textAnchor="middle" fontSize="7.5" fill={valColor} fontWeight="bold" fontFamily="DM Sans, sans-serif">{[avgB,avgD,avgW][i]}</text>)}
    </svg>
  );
}

// Merge per-animal zoosnooz map (from zzCompleteMission) with zzBadges array
// (from zzFinalSubmit) so analytics work regardless of which path wrote the data.
function resolveZzData(s) {
  const map = {};
  ZOOSNOOZ_ANIMALS.forEach(a => {
    const d = (s.zoosnooz || {})[a.id];
    if (d?.completed) map[a.id] = d;
  });
  (s.zzBadges || []).forEach(b => {
    if (b.animalId && !map[b.animalId]) map[b.animalId] = { ...b, completed: true };
  });
  return map;
}

// ─── Main Component ──────────────────────────────────────────────────────────

export default function ClassDetailsScreen() {
  const { setCurrentScreen, teacherEmail, setTeacherEmail, selectedClass, teacher, authLoading, signOutTeacher, demoMode } = useApp();

  // Auth guard
  useEffect(() => {
    if (!authLoading && !teacher && !demoMode) setCurrentScreen('teacherLogin');
  }, [teacher, authLoading, demoMode]);

  // Class metadata
  const [cls,            setCls]            = useState(null);

  // Live students
  const [students,       setStudents]       = useState([]);
  const [loading,        setLoading]        = useState(true);

  // Actions
  const [submittingAll,  setSubmittingAll]  = useState(false);
  const [submitSuccess,  setSubmitSuccess]  = useState(false);

  // UI state
  const [expandedGroup,     setExpandedGroup]     = useState(null);
  const [markingCardOpen,   setMarkingCardOpen]   = useState(false);
  const [classCodeModal,    setClassCodeModal]    = useState(null);
  const [classCodeFS,       setClassCodeFS]       = useState(false);

  // Which tab of the class screen is showing. See CD_TABS below for why a mode may have none.
  const [tab, setTab] = useState('overview');

  const [studentActionBusy, setStudentActionBusy] = useState({});

  // ZooYard citizen science submissions for this class
  const [zySubmissions, setZySubmissions] = useState([]);
  const [zySubBusy,     setZySubBusy]     = useState({});
  const [zyAllObsOpen,  setZyAllObsOpen]  = useState(false);

  useEffect(() => {
    if (!selectedClass) return;
    const code = normaliseCode(selectedClass);
    const q = query(collection(db, 'citizenScienceSubmissions'), where('classCode', '==', code));
    const unsub = onSnapshot(q, snap => {
      const rows = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      rows.sort((a, b) => (b.submittedAt?.toMillis?.() || 0) - (a.submittedAt?.toMillis?.() || 0));
      setZySubmissions(rows);
    });
    return () => unsub();
  }, [selectedClass]);

  const denyZySubmission = async (sub) => {
    if (!window.confirm(`Deny this citizen science submission from ${sub.studentName}?`)) return;
    setZySubBusy(p => ({ ...p, [sub.id]: true }));
    try {
      await updateDoc(doc(db, 'citizenScienceSubmissions', sub.id), { status: 'denied', reviewedAt: serverTimestamp(), reviewedBy: teacherEmail });
    } catch (e) { alert('Deny failed: ' + e.message); }
    setZySubBusy(p => ({ ...p, [sub.id]: false }));
  };

  const deleteZySubmission = async (sub) => {
    if (!window.confirm(`Permanently delete this submission from ${sub.studentName}? This cannot be undone.`)) return;
    setZySubBusy(p => ({ ...p, [sub.id]: true }));
    try {
      await deleteDoc(doc(db, 'citizenScienceSubmissions', sub.id));
    } catch (e) { alert('Delete failed: ' + e.message); }
    setZySubBusy(p => ({ ...p, [sub.id]: false }));
  };

  const deleteStudent = async (s) => {
    if (!window.confirm(`Delete ${s.name}'s session? This cannot be undone.`)) return;
    setStudentActionBusy(p => ({ ...p, [s.id]: 'deleting' }));
    try {
      await deleteDoc(doc(db, 'classes', normaliseCode(selectedClass), 'students', s.id));
    } catch (e) { alert('Delete failed: ' + e.message); }
    setStudentActionBusy(p => ({ ...p, [s.id]: null }));
  };

  // ⚠️ THE ESCAPE HATCH for student device identity. Each student record is claimed by the
  //    device that joined on it (see utils/studentAuth.js), so once the rules require that claim
  //    to match, a student on a DIFFERENT device cannot save their work. That happens for real:
  //    a flat tablet swapped mid-excursion, a shared iPad, or a class resumed after the anonymous
  //    id has been auto-cleaned at 30 days.
  //    Clearing the claim lets the next device that signs in take it. Teachers can do this
  //    because they can see who is actually holding the tablet; nothing else can.
  const releaseStudentDevice = async (s) => {
    if (!window.confirm(
      `Let ${s.name} continue on a different device?\n\n` +
      `Use this if they have swapped tablets and can no longer save their work. ` +
      `Their badges and progress are kept.`)) return;
    setStudentActionBusy(p => ({ ...p, [s.id]: 'releasing' }));
    try {
      await setDoc(doc(db, 'classes', normaliseCode(selectedClass), 'students', s.id),
        { deviceUid: null }, { merge: true });
    } catch (e) { alert('Could not release that student: ' + e.message); }
    setStudentActionBusy(p => ({ ...p, [s.id]: null }));
  };

  const resetStudent = async (s) => {
    if (!window.confirm(`Restore ${s.name} to the animal list? Their existing badges and progress will be kept.`)) return;
    setStudentActionBusy(p => ({ ...p, [s.id]: 'resetting' }));
    try {
      await setDoc(doc(db, 'classes', normaliseCode(selectedClass), 'students', s.id), {
        completed: false,
        status: 'incomplete',
        completedAt: null,
        conservationStatement: '',
        restored: true,
        // ⚠️ Clearing the device claim is part of restoring, not an extra. A restored student
        //    rejoins — very often on a different tablet from the one that first claimed the
        //    record — and without this the rules would refuse their writes the moment they
        //    picked their animal again.
        deviceUid: null,
      }, { merge: true });
    } catch (e) { alert('Restore failed: ' + e.message); }
    setStudentActionBusy(p => ({ ...p, [s.id]: null }));
  };

  // Modals
  const [obsModal,          setObsModal]          = useState(null);
  const [evModal,           setEvModal]           = useState(null);   // { student, view: 'writing' | 'film' }
  // ⚠️ Until now NOTHING on the teacher or staff side read `wildestDreams` at all: a mode that
  //    is entirely video had no screen anywhere that could play one. A support unit teacher
  //    could not see what their class had made.
  const [wdModal,           setWdModal]           = useState(null);   // { student, view: 'film' | 'clips' }
  const [conservationModal, setConservationModal] = useState(null);
  const [expandedBreakdown, setExpandedBreakdown] = useState(null);
  const [overrideForms,     setOverrideForms]     = useState({});
  const [overrideSaving,    setOverrideSaving]    = useState(null);
  const [zzModalClipUrls,   setZzModalClipUrls]   = useState({});
  // Building a student's documentary on the server. One at a time: the build is a minute of
  // real work and a teacher firing off ten at once helps nobody.
  const [zzFilmState, setZzFilmState] = useState({});   // { [studentId]: 'building' | path | {error} }

  // Fetch per-animal clip URLs when a ZooSnooz modal opens
  useEffect(() => {
    if (!obsModal?.isZZ || !obsModal.classCode || !obsModal.name) { setZzModalClipUrls({}); return; }
    const code = normaliseCode(obsModal.classCode);
    const sid  = safeStudentId(obsModal.name);
    // ⚠️ Two folders, newest first. Clips filmed before 2026-11-17 are under the stripped
    //    alias — see legacyStoragePath. 🚫 Do not drop the second one until those are migrated.
    const base = [`zoosnooz/${code}/${sid}`, `zoosnooz/${code}/${legacyStoragePath(obsModal.name)}`];
    let cancelled = false;
    (async () => {
      const urls = {};
      // ⚠️ Yields storage PATHS, not URLs. <SignedVideo> mints them. This was a getDownloadURL
      //    probe, which minted a permanent public link to each clip every time a teacher opened
      //    the modal — see utils/mediaProbe.js.
      await Promise.all(ZOOSNOOZ_ANIMALS.map(async a => {
        const found = await findMediaPath(base, a.id);
        if (found) urls[a.id] = found;
      }));
      if (!cancelled) setZzModalClipUrls(urls);
    })();
    return () => { cancelled = true; };
  }, [obsModal]);

  // ⚠️ The film is built on the SERVER, not here. The student's own stitcher captures a canvas
  //    in real time, which is why a phone that dims halfway through makes a film of title cards
  //    and no footage. Doing the same thing in a teacher's tab would inherit that exactly —
  //    minimise the window, and the film is ruined. buildZooSnoozFilm composes it with ffmpeg
  //    and hands back a path. 🚫 Do not "simplify" this by reusing the browser stitcher.
  const buildFilm = async (studentName) => {
    const sid = safeStudentId(studentName);
    setZzFilmState(prev => ({ ...prev, [sid]: 'building' }));
    try {
      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken) throw new Error('Please sign in again.');
      const res = await fetch('https://australia-southeast1-tarongatracka.cloudfunctions.net/buildZooSnoozFilm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ classCode: normaliseCode(selectedClass), studentId: sid }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.ok) throw new Error(d.error || `The film could not be built (${res.status}).`);
      setZzFilmState(prev => ({ ...prev, [sid]: d.path }));
    } catch (e) {
      setZzFilmState(prev => ({ ...prev, [sid]: { error: e.message } }));
    }
  };

  // Load class metadata
  useEffect(() => {
    if (!selectedClass || !teacherEmail) return;
    getDoc(doc(db, 'teachers', teacherEmail, 'classes', selectedClass))
      .then(snap => {
        if (snap.exists()) {
          const d = snap.data();
          setCls({ classCode: d.classCode || selectedClass, className: d.className || '', schoolName: d.schoolName || '', stage: d.stage || 4, yearGroup: d.yearGroup || '', sessionType: d.sessionType || 'standard', sessionClosed: d.sessionClosed || false, location: d.location || null, subject: d.subject || null, gpsEnabled: d.gpsEnabled !== false });
        } else {
          setCurrentScreen('teacherDashboard');
        }
      })
      .catch(() => setCurrentScreen('teacherDashboard'));
  }, [selectedClass, teacherEmail]);

  // Real-time student listener
  useEffect(() => {
    if (!selectedClass) return;
    setLoading(true);
    const ref = collection(db, 'classes', selectedClass, 'students');
    const unsub = onSnapshot(ref, snap => {
      setStudents(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      setLoading(false);
    }, () => { setStudents([]); setLoading(false); });
    return () => unsub();
  }, [selectedClass]);

  if (!cls) return (
    <div style={{
      position:'fixed', inset:0,
      background:'#0A2F1F',
      display:'flex', flexDirection:'column',
      alignItems:'center', justifyContent:'center',
      gap:'1.5rem', zIndex:10,
    }}>
      <img src="/images/logo.png" alt="Taronga" style={{ height:64, width:'auto', opacity:0.9 }} />
      <div style={{ display:'flex', gap:'8px', alignItems:'center' }}>
        {[0,1,2].map(i => (
          <div key={i} style={{
            width:8, height:8, borderRadius:'50%',
            background:'rgba(168,196,178,0.7)',
            animation:'tpulse 1.2s ease-in-out infinite',
            animationDelay:`${i * 0.2}s`,
          }} />
        ))}
      </div>
      <p style={{ color:'rgba(168,196,178,0.5)', fontSize:'0.75rem', letterSpacing:'0.12em', textTransform:'uppercase', fontWeight:600, margin:0 }}>
        Loading class
      </p>
      <style>{`
        @keyframes tpulse {
          0%, 80%, 100% { opacity: 0.3; transform: scale(0.85); }
          40%            { opacity: 1;   transform: scale(1.15); }
        }
      `}</style>
    </div>
  );

  const isZZ = cls.sessionType === 'zoosnooz';
  const isZY = cls.sessionType === 'zooyard';
  const isEV = cls.sessionType === 'evolve';
  // ⚠️ Wildest Dreams films students from end to end and had no parent letter at all until
  //    2026-11-07, which is why it was missing from the notification buttons below.
  const isWD = cls.sessionType === 'wildest-dreams';

  // ── The three tabs (2026-11-15) ──────────────────────────────────────────────────────
  // This screen was 4,217px — 6.2 screens — of one unbroken scroll carrying eleven panels
  // and three headings, for every programme at once. The tabs split it by the question a
  // teacher is asking: how did the class go (overview), who did what (students), what did
  // they write and answer (responses).
  //
  // ⚠️ A MODE ONLY GETS A TAB IF IT HAS SOMETHING TO PUT IN IT. Evolve and Wildest Dreams
  //    are a single table each by design — no points, no marks, nothing to total — so they
  //    get no tab bar at all rather than two empty tabs. Same for a class nobody has joined.
  //    🚫 Do not "complete the set" by giving every mode three tabs; that is how Evolve got
  //    stat cards it has no numbers for in the first place.
  const CD_TABS =
    students.length === 0 ? [] :
    isEV || isWD          ? [] :
    isZZ || isZY          ? ['overview', 'students'] :
                            ['overview', 'students', 'responses'];
  // With no tab bar every section renders, exactly as it did before the split.
  const onTab = (t) => CD_TABS.length === 0 || tab === t;

  const totalStudents  = students.length;
  const avgPoints      = totalStudents > 0 ? Math.round(students.reduce((s,st)=>s+(st.totalPoints||0),0)/totalStudents) : 0;
  const totalBadges    = students.reduce((s,st)=>s+(st.badges?.length||0),0);
  const completedCount = students.filter(s=>s.completed).length;
  const completedStuds = students.filter(s=>s.completed);
  // The mean of each STUDENT's score, which is what the card sits next to (Students, Avg Points,
  // Badges, Completed) and what a teacher reads it as.
  //
  // It used to average per-QUESTION success rates instead, and that runs high: a question two
  // students answered counted as much as one seven students answered, so the barely-attempted
  // easy ones pulled it up. On 8STEAM it read 79% while the students themselves averaged 70%.
  // The per-question view is still worth having — it is what shows giraffe sitting at 29% — and
  // it lives in the Quiz Distribution panel below, where it is labelled as such.
  //
  // Counts every student who answered anything, not just those marked complete, so the number
  // does not jump around while a class is still working.
  const avgQuizPct     = (() => {
    const pcts = students.map(s => {
      const results = (s.badges || []).flatMap(b =>
        (b.quizResults || []).filter(qr => !qr.missionType || qr.missionType === 'knowledge'));
      if (!results.length) return null;
      return results.filter(qr => qr.correctOnFirstAttempt === true).length / results.length * 100;
    }).filter(p => p !== null);
    return pcts.length > 0 ? Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length) : 0;
  })();

  // ── CSV Export ──────────────────────────────────────────────────────────────
  const downloadCSV = () => {
    const header = ['Name','Points','Badges Earned','Quiz Score','Completed','Last Active','Observations'];
    const rows = students.map(s => {
      const lastBadge = s.badges?.length > 0 ? s.badges[s.badges.length - 1] : null;
      let totalQ = 0, correctQ = 0;
      (s.badges||[]).forEach(b => { (b.quizResults||[]).forEach(r => { totalQ++; if(r.correctOnFirstAttempt) correctQ++; }); });
      const quizStr = totalQ > 0 ? `${Math.round((correctQ/totalQ)*100)}%` : ' - ';
      const obsStr  = (s.badges||[]).filter(b=>b.observation).map(b=>`${b.animal}: ${b.observation}`).join(' | ');
      return [s.name, s.totalPoints||0, s.badges?.length||0, quizStr, s.completed?'Yes':'No',
        s.completedAt ? new Date(s.completedAt.toDate?.() || s.completedAt).toLocaleDateString('en-AU',{day:'numeric',month:'short',year:'numeric'}) : (lastBadge?.timestamp ? new Date(lastBadge.timestamp).toLocaleDateString('en-AU',{day:'numeric',month:'short',year:'numeric'}) : ' - '),
        obsStr || ' - '];
    });
    const csv = [header,...rows].map(row=>row.map(c=>`"${String(c).replace(/"/g,'""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));
    a.download = `${cls.className}-${cls.classCode}-results.csv`;
    a.click();
  };

  // ── Reset ───────────────────────────────────────────────────────────────────
  const resetClass = async () => {
    if (!window.confirm(`Reset all student data for ${cls.className}? This cannot be undone.`)) return;
    try {
      const snap = await getDocs(collection(db, 'classes', selectedClass, 'students'));
      const batch = writeBatch(db);
      snap.docs.forEach(d => batch.delete(d.ref));
      await batch.commit();
    } catch { alert('Failed to reset class data. Please check your connection.'); }
  };

  // ── Archive ─────────────────────────────────────────────────────────────────
  const archiveClass = async () => {
    if (!window.confirm(`Archive ${cls.className}? It will be hidden from your active classes.`)) return;
    try {
      await updateDoc(doc(db, 'teachers', teacherEmail, 'classes', selectedClass), { archived: true });
      setCurrentScreen('teacherDashboard');
    } catch { alert('Failed to archive class. Please try again.'); }
  };

  // ── Mark All Complete ────────────────────────────────────────────────────────
  const handleMarkAllComplete = async () => {
    const incomplete = students.filter(s => s.status !== 'complete');
    if (!incomplete.length) return;
    if (!window.confirm(`Mark ${incomplete.length} incomplete student${incomplete.length!==1?'s':''} as complete?`)) return;
    setSubmittingAll(true);
    try {
      const snap = await getDocs(collection(db, 'classes', selectedClass, 'students'));
      const batch = writeBatch(db);
      snap.docs.forEach(d => {
        if ((d.data().status||'incomplete') !== 'complete')
          batch.update(d.ref, { status:'complete', completed:true, completedAt: serverTimestamp() });
      });
      await batch.commit();
    } catch { alert('Failed. Please try again.'); }
    finally { setSubmittingAll(false); }
  };

  // ── Submit Class ─────────────────────────────────────────────────────────────
  const handleSubmitAll = async () => {
    if (!window.confirm('Submit this class? This will finalise results and cannot be undone.')) return;
    setSubmittingAll(true);
    try {
      const snap = await getDocs(collection(db, 'classes', selectedClass, 'students'));
      const batch = writeBatch(db);
      let studentCount=0, behaviourSum=0, detailSum=0, literacySum=0, badgeCount=0;
      const quizDocs = [];
      snap.forEach(d => {
        const data = d.data(); studentCount++;
        quizDocs.push(data);
        (data.badges||[]).forEach(b => {
          const obs = b.observationScore;
          if (obs && typeof obs === 'object') {
            behaviourSum += ((obs.behaviour||0)/5)*100;
            detailSum    += ((obs.detail   ||0)/5)*100;
            literacySum  += ((obs.writing  ||0)/5)*100;
          }
          badgeCount++;
        });
      });
      // Was quizSum/studentCount, which divided by EVERY student including those who never
      // answered — so a class with stragglers recorded a permanently deflated average in its
      // closing snapshot. Now the same per-student figure the live cards show.
      const quizAverage      = averageQuizPercent(quizDocs) ?? 0;
      const behaviourAverage = badgeCount   > 0 ? Math.round(behaviourSum/badgeCount)  : 0;
      const detailAverage    = badgeCount   > 0 ? Math.round(detailSum/badgeCount)     : 0;
      const literacyAverage  = badgeCount   > 0 ? Math.round(literacySum/badgeCount)   : 0;
      let weakestFocusArea = 'Behaviour', lowestValue = behaviourAverage;
      if (detailAverage   < lowestValue) { lowestValue = detailAverage;   weakestFocusArea = 'Use of Evidence'; }
      if (literacyAverage < lowestValue) { lowestValue = literacyAverage; weakestFocusArea = 'Literacy'; }
      if (quizAverage < 60) weakestFocusArea = 'Knowledge & understanding';
      const difficultyBand = quizAverage >= 80 ? 'extension' : quizAverage >= 60 ? 'consolidation' : 'intervention';

      snap.docs.forEach(d => {
        if ((d.data().status||'incomplete') !== 'complete')
          batch.update(d.ref, { status:'complete', completed:true, completedAt: serverTimestamp() });
      });
      batch.set(doc(db,'classes',selectedClass), {
        sessionClosed: true, quizAverage, stage: cls.stage,
        teacherEmail, className: cls.className, yearGroup: cls.yearGroup,
        focusAverages: { behaviour: behaviourAverage, scientificLanguage: detailAverage, dataEvidence: literacyAverage },
        weakestFocusArea, difficultyBand, submittedAt: serverTimestamp()
      }, { merge: true });
      await batch.commit();
      setSubmitSuccess(true);
      setTimeout(() => setSubmitSuccess(false), 2500);
    } catch (err) {
      console.error('Submit failed:', err);
      alert('Failed to submit. Please check your connection and try again.');
    } finally { setSubmittingAll(false); }
  };

  // ── Teacher Override ─────────────────────────────────────────────────────────
  const saveOverride = async (studentName, badgeAnimalId, form) => {
    try {
      const snap = await getDocs(query(collection(db,'classes',selectedClass,'students'), where('name','==',studentName)));
      if (snap.empty) return { ok: false };
      const docRef = snap.docs[0].ref;
      const badges = (snap.docs[0].data().badges||[]).map(b => {
        if (b.animalId !== badgeAnimalId) return b;
        return { ...b, observationScore: { ...(b.observationScore||{}), teacherOverride: { applied:true, behaviourScore: form.b!==''?Number(form.b):null, detailScore: form.d!==''?Number(form.d):null, writingScore: form.w!==''?Number(form.w):null, note:form.note||'', reasonType:form.reason||'', savedAt:new Date().toISOString() }, reviewFlag: { flagged:true, note:form.note||'', reason:form.reason||'', timestamp:new Date().toISOString() } } };
      });
      await updateDoc(docRef, { badges });
      return { ok: true };
    } catch (e) { return { ok: false }; }
  };

  // ── Insight helpers ──────────────────────────────────────────────────────────
  const computeObsAverages = (stList) => {
    let totB=0, totD=0, totW=0, cnt=0;
    stList.forEach(s => {
      (s.badges||[]).forEach(b => {
        const obs = b.observationScore;
        if (!obs || typeof obs !== 'object') return;
        totB+=obs.behaviour||0; totD+=obs.detail||0; totW+=obs.writing||0; cnt++;
      });
    });
    return { avgB: cnt ? +(totB/cnt).toFixed(1):0, avgD: cnt ? +(totD/cnt).toFixed(1):0, avgW: cnt ? +(totW/cnt).toFixed(1):0, cnt };
  };

  const { avgB, avgD, avgW, cnt: obsCnt } = computeObsAverages(students);
  const stage = cls.stage || 4;
  const isMaths = cls.subject === 'maths';
  const isPdhpe = cls.subject === 'pdhpe';

  // ─────────────────────────────────────────────────────────────────────────────
  // Sidebar state helpers
  const allComplete     = students.length > 0 && students.every(s => s.status === 'complete');
  const hasIncomplete   = students.some(s => s.status !== 'complete');
  const alreadySubmitted= cls.sessionClosed;

  // Style helpers
  // One card treatment for every panel on the screen. 🚫 No shadow: it was the only thing
  // separating these from the cards, and three different elevations on one page is noise.

  // ─────────────────────────────────────────────────────────────────────────────
  return (
    <div className={isZZ ? 'lms-page cd-root is-night' : 'lms-page cd-root'}>
      <style>{CD_CSS}</style>

      {/* Top bar */}
      <div className="lms-topbar">
        <div className="lms-topbar-brand">
          <div style={{ width:'44px', height:'44px', borderRadius:'50%', background: isZZ ? 'rgba(46,125,85,0.3)' : 'var(--t-deep)', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
            <img src="/images/logo.png" alt="" style={{ height:'32px', width:'auto', filter: isZZ ? 'brightness(0) invert(1)' : 'none' }} onError={e=>e.target.style.display='none'} />
          </div>
          <div style={{ display:'flex', flexDirection:'column', justifyContent:'center' }}>
            <h1 className="taronga-title cd-brand" style={{ fontSize:'1.35rem', letterSpacing:'0.06em', lineHeight:1, fontWeight:400 }}>{isZZ ? '🌙 ZOOSNOOZ' : 'TARONGA TRACKA'}</h1>
            <p className="cd-brand-sub" style={{ fontSize:'0.7rem', fontWeight:500, marginTop:'0.1rem' }}>Teacher Portal · {cls.className}</p>
          </div>
        </div>
        <button className="lms-signout-btn" onClick={signOutTeacher}>Sign Out</button>
      </div>

      <div className="lms-two-col">
        {/* Sidebar */}
        <div className="lms-sidebar cd-side">
          <div className="lms-sidebar-logo">
            <button className="cd-side-back" onClick={() => setCurrentScreen('teacherDashboard')}>
              <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M13 8H3m0 0 4-4M3 8l4 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>
              All classes
            </button>
            <p style={{ fontSize:'0.63rem', fontWeight:700, letterSpacing:'0.1em', textTransform:'uppercase', color:'rgba(255,255,255,0.4)', marginBottom:'0.2rem' }}>Class Details</p>
            <p style={{ fontSize:'0.9rem', fontWeight:700, color:'white', lineHeight:1.25 }}>{cls.className}</p>
            {cls.schoolName && <p style={{ fontSize:'0.72rem', color:'rgba(255,255,255,0.5)', marginTop:'0.1rem' }}>{cls.schoolName}</p>}
          </div>

          <p className="lms-nav-group-label">Navigation</p>
          <nav className="lms-nav">
            <button className="lms-nav-item" onClick={() => window.open('/whos-who-in-the-zoo.pdf', '_blank')}>
              <span className="lms-nav-icon"><svg width="13" height="13" viewBox="0 0 16 16" fill="none"><circle cx="8" cy="5.5" r="2.2" stroke="currentColor" strokeWidth="1.5"/><path d="M3 14c0-2.76 2.24-5 5-5s5 2.24 5 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></svg></span> Who's Who in the Zoo
            </button>
            <button className="lms-nav-item" onClick={() => window.open('https://www.wildlybytaronga.com.au', '_blank')}>
              <span className="lms-nav-icon"><svg width="13" height="13" viewBox="0 0 16 16" fill="none"><path d="M6 3H3a1 1 0 00-1 1v9a1 1 0 001 1h9a1 1 0 001-1v-3M10 2h4m0 0v4m0-4L7 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg></span> Wildly by Taronga
            </button>
            {/* ⚠️ `&& !isZY` matters. A ZooYard class still carries a subject — usually 'science'
                — so without this it was offered the DAY-ZOO sheet, which is built around exhibits,
                a zoo map and a route. ZooYard happens in a schoolyard and has none of those. It
                gets its own sheet directly below. */}
            {['science', 'maths', 'pdhpe', 'english'].includes(cls.subject) && !isZY && (
              <button className="lms-nav-item" onClick={() => openTeacherInfoSheet(cls.subject, cls.stage)}>
                <span className="lms-nav-icon"><svg width="13" height="13" viewBox="0 0 16 16" fill="none"><rect x="3" y="1" width="10" height="14" rx="1.5" stroke="currentColor" strokeWidth="1.5"/><path d="M6 5h4M6 8h4M6 11h2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></svg></span> Teacher Info Sheet
              </button>
            )}
            {isZY && (
              <button className="lms-nav-item" onClick={() => openZooYardInfoSheet(cls)}>
                <span className="lms-nav-icon"><svg width="13" height="13" viewBox="0 0 16 16" fill="none"><rect x="3" y="1" width="10" height="14" rx="1.5" stroke="currentColor" strokeWidth="1.5"/><path d="M6 5h4M6 8h4M6 11h2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></svg></span> ZooYard Info Sheet
              </button>
            )}
            {isZZ && (
              <button className="lms-nav-item" onClick={() => openZooSnoozInfoSheet(cls.stage)}>
                <span className="lms-nav-icon"><svg width="13" height="13" viewBox="0 0 16 16" fill="none"><rect x="3" y="1" width="10" height="14" rx="1.5" stroke="currentColor" strokeWidth="1.5"/><path d="M6 5h4M6 8h4M6 11h2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></svg></span> ZooSnooz Info Sheet
              </button>
            )}
            {isZZ && (
              <button className="lms-nav-item" onClick={() => window.open('/zoosnooz-notification.html', '_blank')}>
                <span className="lms-nav-icon"><svg width="13" height="13" viewBox="0 0 16 16" fill="none"><path d="M11.5 2.5l2 2-7.5 7.5H4v-2l7.5-7.5z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"/></svg></span> Notification Template
              </button>
            )}
            {isEV && (
              <button className="lms-nav-item" onClick={() => window.open('/evolve-notification.html', '_blank')}>
                <span className="lms-nav-icon"><svg width="13" height="13" viewBox="0 0 16 16" fill="none"><path d="M11.5 2.5l2 2-7.5 7.5H4v-2l7.5-7.5z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"/></svg></span> Notification Template
              </button>
            )}
            {isWD && (
              <button className="lms-nav-item" onClick={() => window.open('/wildest-dreams-notification.html', '_blank')}>
                <span className="lms-nav-icon"><svg width="13" height="13" viewBox="0 0 16 16" fill="none"><path d="M11.5 2.5l2 2-7.5 7.5H4v-2l7.5-7.5z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"/></svg></span> Notification Template
              </button>
            )}
          </nav>

          {/* ⚠️ The code, stage and programme are in the page header now, as a join-code
              button and a meta line. Repeating them here was four labels competing with the
              navigation for a teacher's attention and saying nothing new. */}
          <p className="lms-nav-group-label" style={{ marginTop:'1rem' }}>Class Info</p>
          <div className="cd-info">
            {cls.location && (
              <div className="cd-info-row">
                <span className="cd-info-key">Location</span>
                <span className="cd-info-val">
                  {{ 'taronga-sydney':'Taronga Sydney', 'zoosnooz-sydney':'ZooSnooz · Sydney', 'evolve-sydney':'Evolve · Sydney', 'wildest-dreams-sydney':'Wildest Dreams · Sydney', 'dubbo':'Taronga Dubbo', 'school':'Your school' }[cls.location] || cls.location}
                </span>
              </div>
            )}
            {cls.subject && (
              <div className="cd-info-row">
                <span className="cd-info-key">Subject</span>
                <span className="cd-info-val" style={{ textTransform:'capitalize' }}>{cls.subject}</span>
              </div>
            )}
            {!loading && (
              <div style={{ display:'flex', alignItems:'center', gap:'0.45rem', marginTop:'0.25rem' }}>
                <div style={{ width:'7px', height:'7px', borderRadius:'50%', background:'#34d399' }} />
                <span style={{ color:'rgba(255,255,255,0.6)', fontSize:'0.78rem' }}>Updating live</span>
              </div>
            )}
          </div>

          {!isZY && <p className="lms-nav-group-label" style={{ marginTop:'1.25rem' }}>Settings</p>}
          {!isZY && <div style={{ padding:'0 0.75rem 0.5rem' }}>
            <div style={{
              borderRadius:'var(--t-r-md)',
              border: cls.gpsEnabled ? '1.5px solid rgba(34,197,94,0.3)' : '1.5px solid #F59E0B',
              background: cls.gpsEnabled ? 'rgba(34,197,94,0.07)' : 'rgba(245,158,11,0.1)',
              padding:'0.75rem',
            }}>
              {/* Header row */}
              <div style={{ display:'flex', alignItems:'center', gap:'0.4rem', marginBottom:'0.5rem' }}>
                <span style={{ fontSize:'0.75rem', fontWeight:800, color: cls.gpsEnabled ? '#16A34A' : '#B45309', textTransform:'uppercase', letterSpacing:'0.05em' }}>
                  {cls.gpsEnabled ? 'GPS On' : 'GPS Off'}
                </span>
              </div>

              {/* Description */}
              <p style={{ margin:'0 0 0.35rem', fontSize:'0.78rem', fontWeight:700, color:'rgba(255,255,255,0.85)', lineHeight:1.45 }}>
                {cls.gpsEnabled
                  ? 'Students must be near an exhibit to discover it.'
                  : 'Students can discover animals without being nearby.'}
              </p>
              <p style={{ margin:'0 0 0.65rem', fontSize:'0.72rem', color:'rgba(255,255,255,0.5)', lineHeight:1.5 }}>
                {cls.gpsEnabled
                  ? 'For GPS-enabled devices, e.g. Taronga hire phones.'
                  : 'Use this for NSW Department devices — GPS is blocked.'}
              </p>

              {/* Toggle button */}
              <button
                onClick={async () => {
                  const next = !cls.gpsEnabled;
                  setCls(c => ({ ...c, gpsEnabled: next }));
                  try {
                    await Promise.all([
                      updateDoc(doc(db, 'classes', selectedClass), { gpsEnabled: next }),
                      updateDoc(doc(db, 'teachers', teacherEmail, 'classes', selectedClass), { gpsEnabled: next }),
                    ]);
                  } catch {
                    setCls(c => ({ ...c, gpsEnabled: !next }));
                  }
                }}
                style={{
                  width:'100%', padding:'0.6rem',
                  borderRadius:'10px', border:'1px solid rgba(255,255,255,0.25)',
                  cursor:'pointer', fontWeight:700, fontSize:'0.82rem',
                  background:'transparent', color:'#fff', transition:'background 0.15s',
                }}
                onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.1)'; }}
                onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}
              >
                {cls.gpsEnabled ? 'Turn GPS off' : 'Turn GPS on'}
              </button>
            </div>
          </div>}

          <p className="lms-nav-group-label" style={{ marginTop:'1rem' }}>Actions</p>
          <nav className="lms-nav">
            {/* Above Export CSV: the same data, formatted to read rather than to import. */}
            <button className="lms-nav-item" onClick={() => openHighlightsPackage(cls, students)} disabled={loading || students.length === 0}
              style={{ opacity: (loading || students.length === 0) ? 0.5 : 1 }}
              title="A printable report of every student's scores, written responses and conservation statements">
              <span className="lms-nav-icon">&#128196;</span> Highlights Package
            </button>
            <button className="lms-nav-item" onClick={downloadCSV} disabled={loading} style={{ opacity: loading ? 0.5 : 1 }}><span className="lms-nav-icon">&#8615;</span> Export CSV</button>
            {!loading && (
              alreadySubmitted
                ? <button className="lms-nav-item" disabled style={{ color:'#34d399', opacity:1, cursor:'default' }}><span className="lms-nav-icon">&#10003;</span> Submitted</button>
                : hasIncomplete
                  ? <button className="lms-nav-item" onClick={handleMarkAllComplete} disabled={submittingAll}><span className="lms-nav-icon">&#10003;</span> {submittingAll ? 'Marking…' : 'Mark All Complete'}</button>
                  : <button className="lms-nav-item" onClick={handleSubmitAll} disabled={submittingAll} style={{ color:'#34d399' }}><span className="lms-nav-icon">&#8679;</span> {submittingAll ? 'Submitting…' : 'Submit Class'}</button>
            )}
            <button className="lms-nav-item" onClick={archiveClass} style={{ color:'rgba(255,255,255,0.5)' }}><span className="lms-nav-icon">&#9900;</span> Archive Class</button>
            <button className="lms-nav-item" onClick={resetClass} style={{ color:'#FCA5A5' }}><span className="lms-nav-icon">&#9888;</span> Reset Data</button>
          </nav>
          {submitSuccess && <div style={{ margin:'0.75rem 1.25rem 0', fontSize:'0.75rem', color:'#34d399', fontWeight:700 }}>✓ Submitted successfully.</div>}
        </div>

        {/* Main */}
        <div className="lms-main">
          {loading ? (
            <div style={{ display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', gap:'1rem', minHeight:'300px' }}>
              <div style={{ width:'40px', height:'40px', border:'3px solid rgba(26,82,56,0.15)', borderTop:'3px solid var(--t-mid)', borderRadius:'50%', animation:'spin 0.7s linear infinite' }} />
              <p style={{ color:'#888', fontSize:'0.85rem' }}>Fetching student data...</p>
            </div>
          ) : (
            <div className="lms-main-inner">

              {/* Page heading. The class code is a control, not a footnote in the meta line:
                  it is the single thing a teacher comes back to this screen to read out. */}
              <header className="cd-head">
                <div>
                  <h2 className="heading-display cd-title">{cls.className}</h2>
                  <p className="cd-meta">
                    {cls.schoolName}
                    {cls.stage ? <><span className="cd-dot" aria-hidden="true" />Stage {cls.stage}</> : null}
                    {PROGRAMME_LABEL[cls.sessionType || 'standard'] ? <><span className="cd-dot" aria-hidden="true" />{PROGRAMME_LABEL[cls.sessionType || 'standard']}</> : null}
                    {!loading ? <><span className="cd-dot" aria-hidden="true" />{students.length} {students.length === 1 ? 'student' : 'students'}</> : null}
                  </p>
                </div>
                <button className="cd-code" onClick={() => setClassCodeModal(cls.classCode)} title="Show this code full screen for your students">
                  <span className="cd-code-label">Join code</span>
                  <span className="cd-code-value">{cls.classCode}</span>
                </button>
              </header>

              {/* Tabs. Absent by design for Evolve, Wildest Dreams and an empty class — see CD_TABS. */}
              {CD_TABS.length > 1 && (
                <div role="tablist" aria-label="Class sections" className="cd-tabs">
                  {CD_TABS.map(t => {
                    const label = { overview:'Overview', students:'Students', responses:'Responses' }[t];
                    const active = tab === t;
                    return (
                      <button
                        key={t}
                        role="tab"
                        aria-selected={active}
                        onClick={() => setTab(t)}
                        className="cd-tab"
                      >
                        {label}
                        {t === 'students' && students.length > 0 && (
                          <span className="cd-tab-count">{students.length}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* The class report, where a teacher will look for it. ⚠️ It opens a printable
                  page in a new tab (print or save as PDF) rather than downloading a file — the
                  button must not promise a file that never lands in Downloads. */}
              {onTab('overview') && !isEV && !isWD && students.length > 0 && (
                <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:'1rem', flexWrap:'wrap', marginBottom:'1.25rem' }}>
                  <p className="cd-lede">
                    Every student's scores, writing and conservation statement in one document.
                  </p>
                  <button
                    onClick={() => openHighlightsPackage(cls, students)}
                    disabled={loading}
                    title="Opens a printable report in a new tab. Use your browser's print dialog to save it as a PDF."
                    style={{
                      display:'inline-flex', alignItems:'center', gap:'0.5rem',
                      font:'inherit', fontSize:'0.88rem', fontWeight:700, cursor: loading ? 'not-allowed' : 'pointer',
                      padding:'0.65rem 1.1rem', borderRadius:'999px', border:'none',
                      background:'var(--cd-accent)', color:'var(--cd-on-accent)', opacity: loading ? 0.5 : 1,
                    }}
                  >
                    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                      <path d="M8 1.5v8.5M8 10l3-3M8 10L5 7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
                      <path d="M2.5 11.5v1.6a1 1 0 001 1h9a1 1 0 001-1v-1.6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/>
                    </svg>
                    Download class report
                  </button>
                </div>
              )}

              {/* ── Before and after ──────────────────────────────────────────────────────
                  ⚠️ TRACKA TREK ONLY. No other programme sits a pre-test, so this panel is
                  absent rather than empty for the other four — the exclusion trap again.
                  ⚠️ The two numbers are DIFFERENT TESTS and the sub-line says so. The pre-test
                  is five deliberately hard abstract questions; the zoo figure is the MCQs at
                  the enclosures, pitched to be answerable there. 🚫 Never label the gap as an
                  improvement score. */}
              {onTab('overview') && !isZZ && !isZY && !isEV && !isWD && (() => {
                const sat = students.filter(s => preTestPercent(s) !== null);
                if (!sat.length) return null;
                const before = averagePreTestPercent(students);
                const atZoo  = averageQuizPercent(students);
                return (
                  <div className="cd-panel" style={{ marginBottom:'1.25rem' }}>
                    <h3 className="cd-h3">
                      Before and after
                      <BaInfo text="Two separate tests: a pre-test, and the testing at the animals. Together they show how applied learning using wildlife can support conceptual understanding." />
                    </h3>

                    {before !== null && atZoo !== null && (
                      <div className="ba-chart">
                        <div className="ba-b">
                          <span className="ba-b-name">Pre-test</span>
                          <div className="ba-b-track">
                            <div className="ba-b-fill" style={{ width: `${before}%`, background: '#B4722A' }} />
                          </div>
                          <span className="ba-b-val">{before}%</span>
                        </div>
                        <div className="ba-b">
                          <span className="ba-b-name">Testing at the animals</span>
                          <div className="ba-b-track">
                            <div className="ba-b-fill" style={{ width: `${atZoo}%`, background: '#1A5238' }} />
                          </div>
                          <span className="ba-b-val">{atZoo}%</span>
                        </div>
                        <div className="ba-scale">
                          <div className="ba-scale-in"><span>0%</span><span>50%</span><span>100%</span></div>
                        </div>
                        <div className="ba-foot">
                          <span className={'ba-delta' + (atZoo < before ? ' is-down' : '')}>
                            {atZoo >= before ? '+' : ''}{atZoo - before} points
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Stat cards — Evolve has no points, badges or scores, so it has none. */}
              {/* ⚠️ Evolve AND Wildest Dreams get no stat cards. Neither has points, badges,
                  quizzes or marks — that is the design, not missing data — so the row rendered
                  five zeros and a flat "0% average quiz" against a class that was doing fine.
                  🚫 Do not add them back for a mode that has nothing to total. */}
              {!onTab('overview') ? null : (isEV || isWD) ? null : isZZ ? (() => {
                const zzCompleted  = students.filter(s=>s.zzSessionComplete).length;
                const totalAnimals = students.reduce((sum,s) => sum + ZOOSNOOZ_ANIMALS.filter(a=>(s.zoosnooz||{})[a.id]?.completed).length, 0);
                const avgPts       = students.length > 0 ? Math.round(students.reduce((s,st)=>s+(st.zzTotalPoints||0),0)/students.length) : 0;
                const films        = students.filter(s=>s.zzDocumentaryURL).length;
                return (
                  <div className="cd-stats">
                    {[{l:'Students',v:totalStudents},{l:'Finished',v:zzCompleted},{l:'Average points',v:avgPts},{l:'Animals filmed',v:totalAnimals},{l:'Documentaries',v:films}].map(s=>(
                      <div key={s.l} className="cd-stat">
                        <div className="cd-stat-val">{s.v}</div>
                        <div className="cd-stat-label">{s.l}</div>
                      </div>
                    ))}
                  </div>
                );
              })() : isZY ? (() => {
                const stats       = students.map(buildZyStats);
                const zyCompleted = stats.filter(s => s.sessionCompleted).length;
                const zyBadges    = stats.reduce((sum, s) => sum + s.habitats, 0);
                const zyAvgPts    = stats.length > 0 ? Math.round(stats.reduce((sum, s) => sum + s.points, 0) / stats.length) : 0;
                const qAttempted  = stats.reduce((sum, s) => sum + s.quizTotal, 0);
                const qCorrect    = stats.reduce((sum, s) => sum + s.quizCorrect, 0);
                const zyAvgQuiz   = qAttempted > 0 ? Math.round((qCorrect / qAttempted) * 100) : 0;
                return (
                  <div className="cd-stats">
                    {[{l:'Students',v:totalStudents},{l:'Average points',v:zyAvgPts},{l:'Habitat badges',v:zyBadges},{l:'Finished',v:zyCompleted},{l:'Average quiz',v:`${zyAvgQuiz}%`}].map(s=>(
                      <div key={s.l} className="cd-stat">
                        <div className="cd-stat-val">{s.v}</div>
                        <div className="cd-stat-label">{s.l}</div>
                      </div>
                    ))}
                  </div>
                );
              })() : (
                <div className="cd-stats">
                  {[{l:'Students',v:totalStudents},{l:'Average points',v:avgPoints},{l:'Badges earned',v:totalBadges},{l:'Finished',v:completedCount},{l:'Average quiz',v:`${avgQuizPct}%`}].map(s=>(
                    <div key={s.l} className="cd-stat">
                      <div className="cd-stat-val">{s.v}</div>
                      <div className="cd-stat-label">{s.l}</div>
                    </div>
                  ))}
                </div>
              )}

              {/* ── ZooSnooz Class Insights ── */}
              {onTab('overview') && isZZ && students.length > 0 && (() => {
                let zzTotB=0,zzTotD=0,zzTotW=0,zzObsCnt=0,zzLowB=0,zzLowD=0,zzLowW=0;
                students.forEach(s => {
                  const zzMap = resolveZzData(s);
                  ZOOSNOOZ_ANIMALS.forEach(a => {
                    const ad = zzMap[a.id];
                    if (!ad?.observationScore) return;
                    const obs = ad.observationScore;
                    zzTotB+=obs.behaviour||0; zzTotD+=obs.detail||0; zzTotW+=obs.writing||0; zzObsCnt++;
                    if((obs.behaviour||0)<3) zzLowB++; if((obs.detail||0)<3) zzLowD++; if((obs.writing||0)<3) zzLowW++;
                  });
                });
                const zzAvgB=zzObsCnt?+(zzTotB/zzObsCnt).toFixed(1):0;
                const zzAvgD=zzObsCnt?+(zzTotD/zzObsCnt).toFixed(1):0;
                const zzAvgW=zzObsCnt?+(zzTotW/zzObsCnt).toFixed(1):0;
                const zzLowBPct=zzObsCnt?Math.round(zzLowB/zzObsCnt*100):0;
                const zzLowDPct=zzObsCnt?Math.round(zzLowD/zzObsCnt*100):0;
                const zzLowWPct=zzObsCnt?Math.round(zzLowW/zzObsCnt*100):0;

                const encounterCounts=ZOOSNOOZ_ANIMALS.map(a=>({ name:a.name, count:students.filter(s=>resolveZzData(s)[a.id]).length }));
                const maxEncounter=Math.max(...encounterCounts.map(e=>e.count),1);

                const quizBuckets={'0–25':0,'26–50':0,'51–75':0,'76–100':0};
                students.forEach(s => {
                  const zzMap = resolveZzData(s);
                  const compl = ZOOSNOOZ_ANIMALS.filter(a => zzMap[a.id]);
                  if (!compl.length) return;
                  const correct = compl.filter(a => {
                    const d = zzMap[a.id];
                    return d.quizCorrect === true || d.quizResults?.[0]?.correctOnFirstAttempt === true;
                  }).length;
                  const pct = Math.round((correct/compl.length)*100);
                  if(pct<=25) quizBuckets['0–25']++;
                  else if(pct<=50) quizBuckets['26–50']++;
                  else if(pct<=75) quizBuckets['51–75']++;
                  else quizBuckets['76–100']++;
                });
                const maxQBucket=Math.max(...Object.values(quizBuckets),1);

                const zzDomainList=[
                  {key:'behaviour',label:'Behaviour',icon:'B',avg:zzAvgB},
                  {key:'detail',label:'Detail',icon:'D',avg:zzAvgD},
                  {key:'writing',label:'Writing',icon:'W',avg:zzAvgW},
                ];
                const zzSorted=[...zzDomainList].sort((a,b)=>b.avg-a.avg);
                const zzStrongest=zzSorted[0], zzWeakest=zzSorted[zzSorted.length-1];

                const zzStudentStats=students.map(s=>{
                  const zzMap = resolveZzData(s);
                  let tb=0,td=0,tw=0,n=0;
                  ZOOSNOOZ_ANIMALS.forEach(a=>{
                    const ad = zzMap[a.id];
                    if (!ad?.observationScore) return;
                    const obs=ad.observationScore;
                    tb+=obs.behaviour||0; td+=obs.detail||0; tw+=obs.writing||0; n++;
                  });
                  if(!n) return null;
                  return {name:s.name, avg:(tb+td+tw)/(3*n)};
                }).filter(Boolean);
                const zzSupport=zzStudentStats.filter(s=>s.avg<2.5);
                const zzDeveloping=zzStudentStats.filter(s=>s.avg>=2.5&&s.avg<=3.5);
                const zzProficient=zzStudentStats.filter(s=>s.avg>3.5);

                return (
                  <div style={{marginBottom:'1rem'}}>
                    <h3 className="cd-h3">Class Insights</h3>

                    <div className="cd-panel">
                      <p className="cd-eyebrow">Animals Encountered</p>
                      {encounterCounts.map(({name,count})=>(
                        <div key={name} style={{marginBottom:'0.5rem'}}>
                          <div style={{display:'flex',justifyContent:'space-between',fontSize:'0.78rem',color:'var(--cd-muted)',marginBottom:'0.2rem'}}><span>{name}</span><span style={{fontWeight:700,color:'var(--cd-accent)'}}>{count}</span></div>
                          <div style={{height:'7px',borderRadius:'4px',background:'var(--cd-chip)',overflow:'hidden'}}><div style={{height:'100%',width:`${(count/maxEncounter)*100}%`,background:'var(--cd-accent)',borderRadius:'4px',transition:'width 0.4s'}}/></div>
                        </div>
                      ))}
                    </div>

                    <div className="cd-panel">
                      <p className="cd-eyebrow">Quiz Distribution</p>
                      <div style={{display:'flex',alignItems:'flex-end',gap:'0.6rem',height:'110px',paddingBottom:'0.2rem'}}>
                        {Object.entries(quizBuckets).map(([label,val])=>(
                          <div key={label} style={{flex:1,display:'flex',flexDirection:'column',alignItems:'center',gap:'0.25rem'}}>
                            <span style={{fontSize:'0.72rem',fontWeight:700,color:'var(--cd-accent)'}}>{val}</span>
                            <div style={{width:'100%',height:`${Math.max((val/maxQBucket)*80,val>0?6:0)}px`,background:'var(--cd-accent)',borderRadius:'4px 4px 0 0',transition:'height 0.4s'}}/>
                            <span style={{fontSize:'0.65rem',color:'var(--cd-muted)',textAlign:'center',lineHeight:1.2}}>{label}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {zzObsCnt>0&&(
                      <div className="cd-panel" style={{display:'flex',flexDirection:'column',alignItems:'center'}}>
                        <p className="cd-eyebrow" style={{alignSelf:'flex-start'}}>Observation Scores</p>
                        <RadarSVG avgB={zzAvgB} avgD={zzAvgD} avgW={zzAvgW} dark={true}/>
                      </div>
                    )}

                    {zzObsCnt>0&&(
                      <>
                        <h3 className="cd-h3" style={{marginTop:'1.75rem'}}>Teaching takeaways</h3>
                        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:'0.6rem',marginBottom:'0.75rem'}}>
                          <div style={{background:'var(--cd-good-bg)',border:'1px solid var(--cd-good-line)',borderRadius:'var(--t-r-md)',padding:'0.9rem 1rem'}}>
                            <p style={{fontSize:'0.65rem',fontWeight:700,color:'var(--cd-accent)',textTransform:'uppercase',letterSpacing:'0.05em',marginBottom:'0.3rem'}}>Strength</p>
                            <p style={{fontSize:'0.8rem',fontWeight:700,color:'var(--cd-ink)',margin:'0 0 0.2rem'}}>{zzStrongest.icon} {zzStrongest.label} ({zzStrongest.avg}/5)</p>
                            <p style={{fontSize:'0.72rem',color:'var(--cd-muted)',margin:0,lineHeight:1.4}}>Students perform well at {zzStrongest.key==='behaviour'?'identifying what animals do':zzStrongest.key==='detail'?'using supporting ideas and evidence':'constructing clear sentences'}.</p>
                          </div>
                          <div style={{background:'var(--cd-warn-bg)',border:'1px solid var(--cd-warn-line)',borderRadius:'var(--t-r-md)',padding:'0.9rem 1rem'}}>
                            <p style={{fontSize:'0.65rem',fontWeight:700,color:'var(--cd-warn-ink)',textTransform:'uppercase',letterSpacing:'0.05em',marginBottom:'0.3rem'}}>Focus Area</p>
                            <p style={{fontSize:'0.8rem',fontWeight:700,color:'var(--cd-ink)',margin:'0 0 0.2rem'}}>{zzWeakest.icon} {zzWeakest.label} ({zzWeakest.avg}/5)</p>
                            <p style={{fontSize:'0.72rem',color:'var(--cd-muted)',margin:0,lineHeight:1.4}}>Students need to improve {zzWeakest.key==='behaviour'?'identifying what animals do':zzWeakest.key==='detail'?'using supporting ideas and evidence':'constructing clear sentences'}.</p>
                          </div>
                        </div>
                        <div style={{background:'var(--cd-info-bg)',border:'1px solid var(--cd-info-line)',borderRadius:'var(--t-r-md)',padding:'0.95rem 1.15rem',marginBottom:'0.75rem'}}>
                          <p style={{fontSize:'0.65rem',fontWeight:700,color:'var(--cd-info-ink)',textTransform:'uppercase',letterSpacing:'0.05em',marginBottom:'0.3rem'}}>Suggested Next Step</p>
                          <p style={{fontSize:'0.78rem',color:'var(--cd-muted)',fontWeight:600,margin:0,lineHeight:1.5}}>
                            {zzWeakest.key==='behaviour'?'Help students identify and describe specific animal behaviours at each night exhibit.':zzWeakest.key==='detail'?'Encourage students to include specific details and link observations to the nocturnal environment.':'Support students to write complete sentences with clear scientific language.'}
                          </p>
                        </div>

                        <div className="cd-panel">
                          <p className="cd-eyebrow">Domain Averages</p>
                          {zzDomainList.map(d=>(
                            <div key={d.key} style={{marginBottom:'0.6rem'}}>
                              <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',fontSize:'0.82rem',marginBottom:'0.22rem'}}>
                                <span style={{color:'var(--cd-ink)',fontWeight:500}}>{d.icon} {d.label}</span>
                                <span style={{fontWeight:700,color:'var(--cd-accent)'}}>{d.avg}/5</span>
                              </div>
                              <div style={{height:'6px',background:'var(--cd-chip)',borderRadius:'3px',overflow:'hidden'}}>
                                <div style={{height:'100%',width:`${(d.avg/5)*100}%`,background:'var(--cd-accent)',borderRadius:'3px',transition:'width 0.5s ease'}}/>
                              </div>
                            </div>
                          ))}
                        </div>

                        <div className="cd-panel">
                          <p className="cd-eyebrow">Common Issues</p>
                          {[[zzLowBPct,'of responses showed low behaviour identification'],[zzLowDPct,'of responses showed low supporting detail'],[zzLowWPct,'of responses contained no explanation language']].map(([pct,label])=>(
                            <div key={label} style={{display:'flex',alignItems:'baseline',gap:'0.65rem',marginBottom:'0.45rem'}}>
                              <span style={{fontSize:'0.88rem',fontWeight:700,color:'var(--cd-bad-ink)',minWidth:'2.8rem'}}>{pct}%</span>
                              <span style={{fontSize:'0.78rem',color:'var(--cd-muted)',lineHeight:1.4}}>{label}</span>
                            </div>
                          ))}
                        </div>
                      </>
                    )}

                    {zzStudentStats.length>0&&(
                      <div style={{marginBottom:'0.5rem'}}>
                        <h3 className="cd-h3">Student Groups</h3>
                        <div className="cd-panel">
                          <p className="cd-eyebrow">Overall Performance</p>
                          {[
                            {key:'support',label:'Support',students:zzSupport,bg:'rgba(239,68,68,0.08)',border:'rgba(239,68,68,0.3)',labelColor:'#FCA5A5',tip:'Work with these students on identifying behaviour and adding simple night-observation detail.'},
                            {key:'developing',label:'Developing',students:zzDeveloping,bg:'rgba(245,158,11,0.08)',border:'rgba(245,158,11,0.3)',labelColor:'#FCD34D',tip:'Encourage adding more specific nocturnal detail and clearer explanations.'},
                            {key:'proficient',label:'Proficient',students:zzProficient,bg:'rgba(46,125,85,0.12)',border:'rgba(46,125,85,0.35)',labelColor:'#4A9E6B',tip:'Extend by asking students to explain significance and use scientific reasoning about night adaptation.'},
                          ].map(g=>(
                            <div key={g.key} style={{marginBottom:'0.5rem'}}>
                              <button onClick={()=>setExpandedGroup(expandedGroup===g.key?null:g.key)} style={{width:'100%',display:'flex',alignItems:'center',justifyContent:'space-between',background:g.bg,border:`1px solid ${g.border}`,borderRadius:'var(--t-r-xs)',padding:'0.55rem 0.75rem',cursor:g.students.length>0?'pointer':'default',textAlign:'left'}}>
                                <div style={{display:'flex',alignItems:'center',gap:'0.5rem'}}>
                                  <span style={{fontSize:'0.78rem',fontWeight:700,color:g.labelColor}}>{g.label}</span>
                                  <span style={{fontSize:'0.72rem',background:'rgba(255,255,255,0.07)',color:g.labelColor,borderRadius:'var(--t-r-sm)',padding:'0.05rem 0.4rem',fontWeight:700}}>{g.students.length}</span>
                                </div>
                                {g.students.length>0&&<span style={{fontSize:'0.75rem',color:g.labelColor,opacity:0.7}}>{expandedGroup===g.key?'▴':'▾'}</span>}
                              </button>
                              {expandedGroup===g.key&&g.students.length>0&&(
                                <div style={{background:g.bg,borderLeft:`3px solid ${g.border}`,borderRadius:'0 0 8px 8px',padding:'0.6rem 0.75rem',marginTop:'-2px'}}>
                                  <p style={{fontSize:'0.72rem',color:g.labelColor,fontStyle:'italic',margin:'0 0 0.4rem',lineHeight:1.4}}>{g.tip}</p>
                                  <div style={{display:'flex',flexWrap:'wrap',gap:'0.3rem'}}>
                                    {g.students.map((s,i)=><span key={i} style={{fontSize:'0.72rem',background:'rgba(255,255,255,0.05)',border:'1px solid rgba(255,255,255,0.12)',borderRadius:'var(--t-r-pill)',padding:'0.15rem 0.55rem',color:'var(--cd-ink)',fontWeight:600}}>{s.name}</span>)}
                                  </div>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* ── ZooYard Class Insights ── */}
              {onTab('overview') && isZY && students.length > 0 && (() => {
                const stats  = students.map(buildZyStats);
                const scored = stats.filter(s => s.obsCount > 0);
                const obsCnt = stats.reduce((n, s) => n + s.obsCount, 0);
                const sumB   = stats.reduce((n, s) => n + s.totals.b, 0);
                const sumD   = stats.reduce((n, s) => n + s.totals.d, 0);
                const sumW   = stats.reduce((n, s) => n + s.totals.w, 0);
                const zyAvgB = obsCnt ? +(sumB / obsCnt).toFixed(1) : 0;
                const zyAvgD = obsCnt ? +(sumD / obsCnt).toFixed(1) : 0;
                const zyAvgW = obsCnt ? +(sumW / obsCnt).toFixed(1) : 0;

                const habitatCounts = ZOOYARD_ANIMALS.map(a => ({
                  label: a.habitatLabel,
                  name:  a.name,
                  count: students.filter(s => s.zooyard?.[a.id]?.completed).length,
                  quiz:  students.filter(s => s.zooyard?.[a.id]?.quizCorrect === true).length,
                }));
                const maxHabitat = Math.max(...habitatCounts.map(h => h.count), 1);

                const quizBuckets = { '0–25':0, '26–50':0, '51–75':0, '76–100':0 };
                stats.forEach(s => {
                  if (s.quizPct == null) return;
                  if (s.quizPct <= 25) quizBuckets['0–25']++;
                  else if (s.quizPct <= 50) quizBuckets['26–50']++;
                  else if (s.quizPct <= 75) quizBuckets['51–75']++;
                  else quizBuckets['76–100']++;
                });
                const maxQBucket = Math.max(...Object.values(quizBuckets), 1);

                const domainList = [
                  { key:'behaviour', label:'Behaviour', icon:'B', avg:zyAvgB, color:'#059669' },
                  { key:'detail',    label:'Detail',    icon:'D', avg:zyAvgD, color:'#0284C7' },
                  { key:'writing',   label:'Writing',   icon:'W', avg:zyAvgW, color:'#2E7D55' },
                ];
                const sorted    = [...domainList].sort((a,b) => b.avg - a.avg);
                const strongest = sorted[0], weakest = sorted[sorted.length - 1];

                let lowB=0, lowD=0, lowW=0;
                students.forEach(s => ZOOYARD_ANIMALS.forEach(a => {
                  const d = s.zooyard?.[a.id];
                  if (!d?.completed || typeof d.behaviour !== 'number') return;
                  if ((d.behaviour||0) < 3) lowB++;
                  if ((d.detail   ||0) < 3) lowD++;
                  if ((d.writing  ||0) < 3) lowW++;
                }));
                const pct = n => obsCnt > 0 ? Math.round(n / obsCnt * 100) : 0;

                const support    = scored.filter(s => s.avgScore < 2.5);
                const developing = scored.filter(s => s.avgScore >= 2.5 && s.avgScore <= 3.5);
                const proficient = scored.filter(s => s.avgScore > 3.5);

                const action = weakest.key === 'behaviour'
                  ? 'Help students name the specific feature or behaviour they can see in their schoolyard habitat.'
                  : weakest.key === 'detail'
                  ? 'Encourage students to add specific evidence from their own habitat - what they saw, heard or measured.'
                  : 'Support students to write complete sentences that explain why the habitat feature helps the animal.';

                return (
                  <div style={{ marginBottom:'1rem' }}>
                    <h3 style={{ fontSize:'0.95rem', marginBottom:'0.75rem', color:'var(--t-deep)', letterSpacing:'-0.01em', fontWeight:700 }}>Class Insights</h3>

                    <div className="cd-panel">
                      <p style={{ fontSize:'0.68rem', fontWeight:700, color:'var(--t-slate)', textTransform:'uppercase', letterSpacing:'0.07em', marginBottom:'0.7rem' }}>Habitats Completed</p>
                      {habitatCounts.map(h => (
                        <div key={h.name} style={{ marginBottom:'0.6rem' }}>
                          <div style={{ display:'flex', justifyContent:'space-between', fontSize:'0.78rem', color:'#555', marginBottom:'0.2rem' }}>
                            <span>{h.label} <span style={{ color:'#999' }}>· {h.name}</span></span>
                            <span style={{ fontWeight:700, color:'var(--t-mid)' }}>{h.count}/{totalStudents}</span>
                          </div>
                          <div style={{ height:'7px', borderRadius:'4px', background:'#EEE', overflow:'hidden' }}>
                            <div style={{ height:'100%', width:`${(h.count/maxHabitat)*100}%`, background:'linear-gradient(90deg,var(--t-mid),var(--t-eucalyptus))', borderRadius:'4px', transition:'width 0.4s' }} />
                          </div>
                          <p style={{ margin:'0.2rem 0 0', fontSize:'0.68rem', color:'#999' }}>{h.count > 0 ? `${Math.round(h.quiz/h.count*100)}% got the quiz right first try` : 'Not started'}</p>
                        </div>
                      ))}
                    </div>

                    <div className="cd-panel">
                      <p style={{ fontSize:'0.68rem', fontWeight:700, color:'var(--t-slate)', textTransform:'uppercase', letterSpacing:'0.07em', marginBottom:'0.7rem' }}>Quiz Distribution</p>
                      <div style={{ display:'flex', alignItems:'flex-end', gap:'0.6rem', height:'110px', paddingBottom:'0.2rem' }}>
                        {Object.entries(quizBuckets).map(([label,val]) => (
                          <div key={label} style={{ flex:1, display:'flex', flexDirection:'column', alignItems:'center', gap:'0.25rem' }}>
                            <span style={{ fontSize:'0.72rem', fontWeight:700, color:'var(--t-mid)' }}>{val}</span>
                            <div style={{ width:'100%', height:`${Math.max((val/maxQBucket)*80, val>0?6:0)}px`, background:'linear-gradient(180deg,var(--t-eucalyptus),var(--t-mid))', borderRadius:'4px 4px 0 0', transition:'height 0.4s' }} />
                            <span style={{ fontSize:'0.65rem', color:'#999', textAlign:'center', lineHeight:1.2 }}>{label}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {obsCnt > 0 && (
                      <>
                        <div className="cd-panel" style={{ display:'flex', flexDirection:'column', alignItems:'center' }}>
                          <p style={{ fontSize:'0.72rem', fontWeight:700, color:'#888', textTransform:'uppercase', letterSpacing:'0.06em', marginBottom:'0.5rem', alignSelf:'flex-start' }}>Writing Scores</p>
                          <RadarSVG avgB={zyAvgB} avgD={zyAvgD} avgW={zyAvgW} dark={false} />
                        </div>

                        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0.6rem', marginBottom:'0.7rem' }}>
                          <div style={{ background:'rgba(46,125,85,0.08)', border:'1px solid rgba(46,125,85,0.25)', borderRadius:'var(--t-r-md)', padding:'0.9rem 1rem' }}>
                            <p style={{ fontSize:'0.65rem', fontWeight:700, color:'var(--t-mid)', textTransform:'uppercase', letterSpacing:'0.05em', marginBottom:'0.3rem' }}>Strength</p>
                            <p style={{ fontSize:'0.8rem', fontWeight:700, color:'var(--t-deep)', margin:'0 0 0.2rem' }}>{strongest.label} ({strongest.avg}/5)</p>
                          </div>
                          <div style={{ background:'rgba(245,158,11,0.08)', border:'1px solid rgba(245,158,11,0.28)', borderRadius:'var(--t-r-md)', padding:'0.9rem 1rem' }}>
                            <p style={{ fontSize:'0.65rem', fontWeight:700, color:'#B45309', textTransform:'uppercase', letterSpacing:'0.05em', marginBottom:'0.3rem' }}>Focus Area</p>
                            <p style={{ fontSize:'0.8rem', fontWeight:700, color:'var(--t-deep)', margin:'0 0 0.2rem' }}>{weakest.label} ({weakest.avg}/5)</p>
                          </div>
                        </div>

                        <div style={{ background:'rgba(59,130,246,0.06)', border:'1px solid rgba(59,130,246,0.2)', borderRadius:'var(--t-r-md)', padding:'0.95rem 1.15rem', marginBottom:'0.7rem' }}>
                          <p style={{ fontSize:'0.65rem', fontWeight:700, color:'#2563EB', textTransform:'uppercase', letterSpacing:'0.05em', marginBottom:'0.3rem' }}>Suggested Next Step</p>
                          <p style={{ fontSize:'0.78rem', color:'#555', fontWeight:600, margin:0, lineHeight:1.5 }}>{action}</p>
                        </div>

                        <div className="cd-panel">
                          <p style={{ fontSize:'0.68rem', fontWeight:700, color:'var(--t-slate)', textTransform:'uppercase', letterSpacing:'0.07em', marginBottom:'0.75rem' }}>Domain Averages</p>
                          {domainList.map(d => (
                            <div key={d.key} style={{ marginBottom:'0.6rem' }}>
                              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', fontSize:'0.82rem', marginBottom:'0.22rem' }}>
                                <span style={{ color:'#14231B', fontWeight:500 }}>{d.label}</span>
                                <span style={{ fontWeight:700, color:'#14231B', fontVariantNumeric:'tabular-nums' }}>{d.avg}/5</span>
                              </div>
                              <div style={{ height:'6px', background:'#EEE', borderRadius:'3px', overflow:'hidden' }}>
                                <div style={{ height:'100%', width:`${(d.avg/5)*100}%`, background:'#2E7D55', borderRadius:'3px', transition:'width 0.5s ease' }} />
                              </div>
                            </div>
                          ))}
                        </div>

                        <div className="cd-panel">
                          <p style={{ fontSize:'0.68rem', fontWeight:700, color:'var(--t-slate)', textTransform:'uppercase', letterSpacing:'0.07em', marginBottom:'0.65rem' }}>Common Issues</p>
                          {[[pct(lowB),'of responses showed low behaviour identification'],[pct(lowD),'of responses showed low supporting detail'],[pct(lowW),'of responses contained no explanation language']].map(([p,label]) => (
                            <div key={label} style={{ display:'flex', alignItems:'baseline', gap:'0.65rem', marginBottom:'0.45rem' }}>
                              <span style={{ fontSize:'0.88rem', fontWeight:700, color:'#DC2626', minWidth:'2.8rem' }}>{p}%</span>
                              <span style={{ fontSize:'0.78rem', color:'#555', lineHeight:1.4 }}>{label}</span>
                            </div>
                          ))}
                        </div>

                        <div className="cd-panel">
                          <p style={{ fontSize:'0.68rem', fontWeight:700, color:'var(--t-slate)', textTransform:'uppercase', letterSpacing:'0.07em', marginBottom:'0.65rem' }}>Student Groups</p>
                          {[
                            { key:'zy-support',    label:'Support',    list:support,    bg:'rgba(239,68,68,0.06)',  border:'rgba(239,68,68,0.28)',  color:'#DC2626', tip:'Work with these students on naming a behaviour and adding one specific detail.' },
                            { key:'zy-developing', label:'Developing', list:developing, bg:'rgba(245,158,11,0.07)', border:'rgba(245,158,11,0.3)',  color:'#B45309', tip:'Encourage more specific habitat detail and a clearer explanation.' },
                            { key:'zy-proficient', label:'Proficient', list:proficient, bg:'rgba(46,125,85,0.08)',  border:'rgba(46,125,85,0.3)',   color:'var(--t-mid)', tip:'Extend by asking students to explain why their habitat feature matters for conservation.' },
                          ].map(g => (
                            <div key={g.key} style={{ marginBottom:'0.5rem' }}>
                              <button onClick={() => setExpandedGroup(expandedGroup===g.key ? null : g.key)}
                                style={{ width:'100%', display:'flex', alignItems:'center', justifyContent:'space-between', background:g.bg, border:`1px solid ${g.border}`, borderRadius:'var(--t-r-xs)', padding:'0.55rem 0.75rem', cursor:g.list.length>0?'pointer':'default', textAlign:'left' }}>
                                <div style={{ display:'flex', alignItems:'center', gap:'0.5rem' }}>
                                  <span style={{ fontSize:'0.78rem', fontWeight:700, color:g.color }}>{g.label}</span>
                                  <span style={{ fontSize:'0.72rem', background:'rgba(0,0,0,0.05)', color:g.color, borderRadius:'var(--t-r-sm)', padding:'0.05rem 0.4rem', fontWeight:700 }}>{g.list.length}</span>
                                </div>
                                {g.list.length>0 && <span style={{ fontSize:'0.75rem', color:g.color, opacity:0.7 }}>{expandedGroup===g.key?'▴':'▾'}</span>}
                              </button>
                              {expandedGroup===g.key && g.list.length>0 && (
                                <div style={{ background:g.bg, borderLeft:`3px solid ${g.border}`, borderRadius:'0 0 8px 8px', padding:'0.6rem 0.75rem', marginTop:'-2px' }}>
                                  <p style={{ fontSize:'0.72rem', color:g.color, fontStyle:'italic', margin:'0 0 0.4rem', lineHeight:1.4 }}>{g.tip}</p>
                                  <div style={{ display:'flex', flexWrap:'wrap', gap:'0.3rem' }}>
                                    {g.list.map((s,i) => <span key={i} style={{ fontSize:'0.72rem', background:'white', border:'1px solid var(--t-stone)', borderRadius:'var(--t-r-pill)', padding:'0.15rem 0.55rem', color:'var(--t-deep)', fontWeight:600 }}>{s.name}</span>)}
                                  </div>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </>
                    )}

                    <div style={{ background:'var(--t-chalk)', borderRadius:'var(--t-r-lg)', boxShadow:'var(--t-shadow-sm)', overflow:'hidden', border:'1px solid var(--t-stone)', marginBottom:'1rem' }}>
                      <div style={{ display:'grid', gridTemplateColumns:'1.5fr 0.7fr 0.8fr 0.7fr 0.9fr 1fr', background:'#F7F9F6', borderBottom:'1px solid #E2E6DF', padding:'0.7rem 1.1rem' }}>
                        {['Student','Points','Habitats','Quiz %','Observations','Status'].map(h => (
                          <div key={h} style={{ color:'#6B736D', fontSize:'0.72rem', fontWeight:700, textTransform:'uppercase', letterSpacing:'0.06em' }}>{h}</div>
                        ))}
                      </div>
                      {stats.map((s, i) => (
                        <div key={s.name} style={{ display:'grid', gridTemplateColumns:'1.5fr 0.7fr 0.8fr 0.7fr 0.9fr 1fr', padding:'0.7rem 1rem', borderTop:'1px solid var(--t-stone)', alignItems:'center', background: i%2===0 ? 'var(--t-chalk)' : 'var(--t-parchment)' }}>
                          <div style={{ display:'flex', alignItems:'center', gap:'0.55rem' }}>
                            <div style={{ width:'28px', height:'28px', borderRadius:'50%', background: s.sessionCompleted ? 'linear-gradient(135deg,var(--t-mid),var(--t-eucalyptus))' : 'linear-gradient(135deg,#aaa,#ccc)', display:'flex', alignItems:'center', justifyContent:'center', color:'white', fontSize:'0.72rem', fontWeight:700, flexShrink:0 }}>{String(s.name).charAt(0).toUpperCase()}</div>
                            <span style={{ fontWeight:600, color:'var(--t-deep)', fontSize:'0.88rem' }}>{s.name}</span>
                          </div>
                          <div style={{ fontSize:'0.85rem', fontWeight:700, color:'var(--t-mid)' }}>{s.points}</div>
                          <div style={{ fontSize:'0.85rem', color:'#555' }}>{s.habitats}/{ZOOYARD_ANIMALS.length}</div>
                          <div style={{ fontSize:'0.85rem', color:'#555' }}>{s.quizPct == null ? ' - ' : `${s.quizPct}%`}</div>
                          <div>
                            {s.habitats > 0 ? (
                              <button onClick={() => setObsModal({ ...s.raw, isZY:true })}
                                style={{ background:'var(--t-deep)', color:'white', border:'none', padding:'0.25rem 0.6rem', borderRadius:'6px', fontSize:'0.72rem', fontWeight:600, cursor:'pointer' }}>
                                View ({s.observations})
                              </button>
                            ) : <span style={{ color:'#bbb', fontSize:'0.75rem' }}> - </span>}
                          </div>
                          <div>
                            <span style={{ fontSize:'0.68rem', fontWeight:700, padding:'0.15rem 0.55rem', borderRadius:'var(--t-r-pill)',
                              color:   s.sessionCompleted ? '#166534' : s.habitats > 0 ? '#92400E' : '#6B6B62',
                              background: s.sessionCompleted ? '#DCFCE7' : s.habitats > 0 ? '#FEF3C7' : '#F1F0EC' }}>
                              {s.sessionCompleted ? 'Complete' : s.habitats > 0 ? 'In progress' : 'Not started'}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>

                    {obsCnt > 0 && (
                      <div style={{ marginBottom:'1rem', borderRadius:'var(--t-r-md)', border:'1px solid var(--t-stone)', background:'var(--t-chalk)', overflow:'hidden' }}>
                        <button onClick={() => setZyAllObsOpen(o => !o)}
                          style={{ width:'100%', display:'flex', alignItems:'center', justifyContent:'space-between', padding:'0.7rem 1.2rem', background:'linear-gradient(135deg,var(--t-foam) 0%,#E4EFE8 100%)', border:'none', cursor:'pointer', textAlign:'left' }}>
                          <span style={{ fontWeight:700, fontSize:'0.9rem', color:'var(--t-deep)' }}>All Written Responses ({obsCnt})</span>
                          <span style={{ fontSize:'0.75rem', color:'var(--t-mid)' }}>{zyAllObsOpen ? '▴' : '▾'}</span>
                        </button>
                        {zyAllObsOpen && (
                          <div style={{ padding:'0.9rem 1.2rem 1.2rem' }}>
                            {ZOOYARD_ANIMALS.map(animal => {
                              const rows = students
                                .map(s => ({ name: s.name || s.id, d: s.zooyard?.[animal.id] }))
                                .filter(r => r.d?.completed && r.d.observation?.trim());
                              if (!rows.length) return null;
                              return (
                                <div key={animal.id} style={{ marginBottom:'1.1rem' }}>
                                  <p style={{ fontSize:'0.68rem', fontWeight:700, color:'var(--t-mid)', textTransform:'uppercase', letterSpacing:'0.07em', margin:'0 0 0.5rem' }}>
                                    {animal.habitatLabel} · {animal.name} ({rows.length})
                                  </p>
                                  {rows.map(r => (
                                    <div key={r.name} style={{ background:'white', border:'1px solid var(--t-mist)', borderRadius:'var(--t-r-sm)', padding:'0.65rem 0.85rem', marginBottom:'0.45rem' }}>
                                      <div style={{ display:'flex', alignItems:'center', gap:'0.5rem', flexWrap:'wrap', marginBottom:'0.3rem' }}>
                                        <span style={{ fontSize:'0.8rem', fontWeight:700, color:'var(--t-deep)' }}>{r.name}</span>
                                        {[['B','behaviour','#059669'],['D','detail','#0284C7'],['W','writing','#2E7D55']].map(([lbl,key,col]) => (
                                          <span key={key} style={{ fontSize:'0.65rem', background:'var(--t-parchment)', borderRadius:'5px', padding:'0.1rem 0.4rem', color:col, fontWeight:700 }}>{lbl}: {r.d[key] ?? 0}/5</span>
                                        ))}
                                        <span style={{ fontSize:'0.7rem' }}>{r.d.quizCorrect ? '✅' : '❌'}</span>
                                      </div>
                                      <p style={{ fontSize:'0.83rem', color:'#444', lineHeight:1.6, margin:0, fontStyle:'italic', whiteSpace:'pre-wrap' }}>"{r.d.observation}"</p>
                                    </div>
                                  ))}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* ── Evolve: just the table ──────────────────────────────────────────
                  Evolve has no points, badges or scores, so there is nothing to chart.
                  What a teacher needs is the writing and the films, so that is all this is. */}
              {isEV && (() => {
                // Certificates carry all five statements, so a student qualifies on ANY writing
                // rather than on the koala pledge alone.
                const pledged = students
                  .map(s => {
                    const ev = s.evolve || {};
                    const reflections = {};
                    EVOLVE_CHAPTERS.forEach(c => { if (ev[c.id]?.reflection) reflections[c.id] = ev[c.id].reflection; });
                    return { name: s.name || s.id, reflections, count: Object.keys(reflections).length };
                  })
                  .filter(p => p.count);
                // The giraffe chapter is written FOR a Year 7, so it prints as its own set of
                // cards a school can put up where they will actually be read.
                const adviceId = (EVOLVE_CHAPTERS.find(c => c.isAdvice) || {}).id;
                const advice = students
                  .map(s => ({ name: s.name || s.id, advice: (s.evolve || {})[adviceId]?.reflection }))
                  .filter(a => a.advice);
                const cohort = new Date().getFullYear();
                return (
                  <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:'1rem', flexWrap:'wrap', marginBottom:'0.9rem' }}>
                    <p style={{ margin:0, fontSize:'0.82rem', color:'var(--t-slate)' }}>
                      {pledged.length} of {students.length} student{students.length === 1 ? '' : 's'} have written something.
                    </p>
                    <div style={{ display:'flex', gap:'0.5rem', flexWrap:'wrap' }}>
                      <button onClick={() => openEvolveCertificates(cls, pledged)} disabled={pledged.length === 0}
                        title={pledged.length ? 'One landscape certificate per student, carrying all five chapters — print or save as PDF' : 'Nothing written yet'}
                        style={{ display:'inline-flex', alignItems:'center', gap:'0.45rem', padding:'0.5rem 1rem', borderRadius:'var(--t-r-pill)', border:'none',
                          background: pledged.length ? '#8A4F1E' : 'var(--t-stone)',
                          color: pledged.length ? 'white' : 'var(--t-ash)', fontWeight:700, fontSize:'0.82rem',
                          cursor: pledged.length ? 'pointer' : 'not-allowed' }}>
                        Print certificates
                      </button>
                      <button onClick={() => openEvolveAdviceSheet(cls, advice, cohort)} disabled={advice.length === 0}
                        title={advice.length ? 'One card per student — print or save as PDF, and put them where a Year 7 will read them' : 'No advice written yet'}
                        style={{ display:'inline-flex', alignItems:'center', gap:'0.45rem', padding:'0.5rem 1rem', borderRadius:'var(--t-r-pill)',
                          background: advice.length ? 'transparent' : 'var(--t-stone)',
                          color: advice.length ? '#8A4F1E' : 'var(--t-ash)', fontWeight:700, fontSize:'0.82rem',
                          border: advice.length ? '1px solid #D7BFA6' : 'none',
                          cursor: advice.length ? 'pointer' : 'not-allowed' }}>
                        Print advice from the Class of {cohort}
                      </button>
                    </div>
                  </div>
                );
              })()}

              {isEV && (
                <div style={{ background:'var(--t-chalk)', borderRadius:'var(--t-r-lg)', boxShadow:'var(--t-shadow-sm)', overflow:'hidden', border:'1px solid var(--t-stone)', marginBottom:'1rem' }}>
                  <div style={{ display:'grid', gridTemplateColumns:'1.6fr 1fr 1fr 1.2fr', background:'#F7F9F6', borderBottom:'1px solid #E2E6DF', padding:'0.7rem 1.1rem' }}>
                    {['Student','Pledge','Film','Actions'].map(h => (
                      <div key={h} style={{ color:'#6B736D', fontSize:'0.72rem', fontWeight:700, textTransform:'uppercase', letterSpacing:'0.06em' }}>{h}</div>
                    ))}
                  </div>
                  {students.length === 0 ? (
                    <div style={{ padding:'2rem 1rem', textAlign:'center' }}>
                      <p style={{ color:'#999', fontSize:'0.85rem', fontStyle:'italic' }}>No students have joined yet.</p>
                    </div>
                  ) : students.map((s, i) => {
                    const ev      = s.evolve || {};
                    const pledge  = ev[EVOLVE_PLEDGE_ID]?.reflection || '';
                    const written = EVOLVE_CHAPTERS.filter(c => ev[c.id]?.reflection).length;
                    const busy    = studentActionBusy[s.id];
                    return (
                      <div key={s.id} style={{ display:'grid', gridTemplateColumns:'1.6fr 1fr 1fr 1.2fr', padding:'0.7rem 1rem', borderTop:'1px solid var(--t-stone)', alignItems:'center', background: i%2===0 ? 'var(--t-chalk)' : 'var(--t-parchment)' }}>
                        <div style={{ display:'flex', alignItems:'center', gap:'0.55rem', minWidth:0 }}>
                          <div style={{ width:'28px', height:'28px', borderRadius:'50%', background: ev.sessionCompleted ? 'linear-gradient(135deg,#C97B33,#E8B33C)' : 'linear-gradient(135deg,#aaa,#ccc)', display:'flex', alignItems:'center', justifyContent:'center', color:'white', fontSize:'0.72rem', fontWeight:700, flexShrink:0 }}>
                            {String(s.name || s.id).charAt(0).toUpperCase()}
                          </div>
                          <div style={{ minWidth:0 }}>
                            <div style={{ fontWeight:600, color:'var(--t-deep)', fontSize:'0.88rem' }}>{s.name || s.id}</div>
                            <div style={{ fontSize:'0.7rem', color:'var(--t-ash)' }}>{written} of {EVOLVE_CHAPTERS.length} written</div>
                          </div>
                        </div>

                        <div>
                          {pledge ? (
                            <button onClick={() => setEvModal({ student: s, view: 'writing' })}
                              style={{ background:'var(--t-deep)', color:'white', border:'none', padding:'0.25rem 0.6rem', borderRadius:'6px', fontSize:'0.72rem', fontWeight:600, cursor:'pointer' }}>
                              View
                            </button>
                          ) : <span style={{ color:'#bbb', fontSize:'0.75rem' }}> - </span>}
                        </div>

                        <div>
                          {ev.filmURL ? (
                            <button onClick={() => setEvModal({ student: s, view: 'film' })}
                              style={{ background:'#C97B33', color:'white', border:'none', padding:'0.25rem 0.6rem', borderRadius:'6px', fontSize:'0.72rem', fontWeight:600, cursor:'pointer' }}>
                              Watch
                            </button>
                          ) : <span style={{ color:'#bbb', fontSize:'0.75rem' }}> - </span>}
                        </div>

                        <div className="cd-acts">
                          <button className="cd-act" onClick={() => resetStudent(s)} disabled={!!busy} title="Send this student back to the chapter list. They keep their writing and films." aria-label={`Restore ${s.name}`}>
                            {busy==='resetting' ? '…' : <><svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2.5 8a5.5 5.5 0 109.3-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/><path d="M12.5 1v3.2H9.3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/></svg> Restore</>}
                          </button>
                          <button className="cd-act is-danger" onClick={() => deleteStudent(s)} disabled={!!busy} title="Delete this student" aria-label={`Delete ${s.name}`}>
                            {busy==='deleting' ? '…' : <><svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2.5 4h11M6 4V2.5h4V4M4 4l.7 9.5h6.6L12 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg> Delete</>}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* ── Wildest Dreams: the films ────────────────────────────────────────────
                  ⚠️ A DELIBERATE COPY of the Evolve table above, not a shared component. The
                  same decision as the three stitchers and the two parent letters: Evolve runs
                  with real classes, and a shared table would let a change for one break the
                  other. 🚫 Do not refactor these two into one.

                  ⚠️ NO STAT CARDS, and nothing numeric. Wildest Dreams has no points, scores,
                  marks, badges or leaderboard by design, so there is nothing to total. The
                  columns are what a support unit teacher actually needs: who filmed what, and
                  can I play it. */}
              {isWD && (
                <div style={{ background:'var(--t-chalk)', borderRadius:'var(--t-r-lg)', boxShadow:'var(--t-shadow-sm)', overflow:'hidden', border:'1px solid var(--t-stone)', marginBottom:'1rem' }}>
                  <div style={{ display:'grid', gridTemplateColumns:'1.6fr 1fr 1fr 1.2fr', background:'#F7F9F6', borderBottom:'1px solid #E2E6DF', padding:'0.7rem 1.1rem' }}>
                    {['Student','Clips','Film','Actions'].map(h => (
                      <div key={h} style={{ color:'#6B736D', fontSize:'0.72rem', fontWeight:700, textTransform:'uppercase', letterSpacing:'0.06em' }}>{h}</div>
                    ))}
                  </div>
                  {students.length === 0 ? (
                    <div style={{ padding:'2rem 1rem', textAlign:'center' }}>
                      <p style={{ color:'#999', fontSize:'0.85rem', fontStyle:'italic' }}>No students have joined yet.</p>
                    </div>
                  ) : students.map((s, i) => {
                    const wd    = s.wildestDreams || {};
                    const filmed = WD_STOPS.filter(st => wd[st.id]?.clipURL).length;
                    const busy  = studentActionBusy[s.id];
                    return (
                      <div key={s.id} style={{ display:'grid', gridTemplateColumns:'1.6fr 1fr 1fr 1.2fr', padding:'0.7rem 1rem', borderTop:'1px solid var(--t-stone)', alignItems:'center', background: i%2===0 ? 'var(--t-chalk)' : 'var(--t-parchment)' }}>
                        <div style={{ display:'flex', alignItems:'center', gap:'0.55rem', minWidth:0 }}>
                          <div style={{ width:'28px', height:'28px', borderRadius:'50%', background: wd.filmURL ? 'linear-gradient(135deg,#2E7D55,#4A9E6B)' : 'linear-gradient(135deg,#aaa,#ccc)', display:'flex', alignItems:'center', justifyContent:'center', color:'white', fontSize:'0.72rem', fontWeight:700, flexShrink:0 }}>
                            {String(s.name || s.id).charAt(0).toUpperCase()}
                          </div>
                          <div style={{ minWidth:0 }}>
                            <div style={{ fontWeight:600, color:'var(--t-deep)', fontSize:'0.88rem' }}>{s.name || s.id}</div>
                            {/* ⚠️ "of 8" is the number of stops AVAILABLE, not a target. Every
                                stop is skippable by design, so a student who filmed three has
                                not failed at anything. */}
                            <div style={{ fontSize:'0.7rem', color:'var(--t-ash)' }}>{filmed} of {WD_STOPS.length} filmed</div>
                          </div>
                        </div>

                        <div>
                          {filmed ? (
                            <button onClick={() => setWdModal({ student: s, view: 'clips' })}
                              style={{ background:'var(--t-deep)', color:'white', border:'none', padding:'0.25rem 0.6rem', borderRadius:'6px', fontSize:'0.72rem', fontWeight:600, cursor:'pointer' }}>
                              View
                            </button>
                          ) : <span style={{ color:'#bbb', fontSize:'0.75rem' }}> - </span>}
                        </div>

                        <div>
                          {wd.filmURL ? (
                            <button onClick={() => setWdModal({ student: s, view: 'film' })}
                              style={{ background:'#2E7D55', color:'white', border:'none', padding:'0.25rem 0.6rem', borderRadius:'6px', fontSize:'0.72rem', fontWeight:600, cursor:'pointer' }}>
                              Watch
                            </button>
                          ) : <span style={{ color:'#bbb', fontSize:'0.75rem' }}> - </span>}
                        </div>

                        <div className="cd-acts">
                          <button className="cd-act" onClick={() => resetStudent(s)} disabled={!!busy} title="Send this student back to the animal list. They keep their clips." aria-label={`Restore ${s.name}`}>
                            {busy==='resetting' ? '…' : <><svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2.5 8a5.5 5.5 0 109.3-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/><path d="M12.5 1v3.2H9.3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/></svg> Restore</>}
                          </button>
                          <button className="cd-act is-danger" onClick={() => deleteStudent(s)} disabled={!!busy} title="Delete this student" aria-label={`Delete ${s.name}`}>
                            {busy==='deleting' ? '…' : <><svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2.5 4h11M6 4V2.5h4V4M4 4l.7 9.5h6.6L12 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg> Delete</>}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* ── ZooYard citizen science submissions, one per habitat ── */}
              {/* ── Where students went ──────────────────────────────────────────
                  ZooYard has no GPS check by design (DoE devices block geolocation), so the
                  self-attest photo is the ONLY evidence a student actually went outside. It was
                  already visible per student, one click deep in the observations modal — useless
                  for scanning a class of thirty. This is the same photos laid out as a grid so a
                  teacher can verify the whole class at a glance, and spot the four identical
                  shots taken from one desk. */}
              {onTab('students') && isZY && students.length > 0 && (() => {
                const shots = [];
                students.forEach(s => ZOOYARD_ANIMALS.forEach(a => {
                  const url = s.zooyard?.[a.id]?.habitatPhotoUrl;
                  if (url) shots.push({ key: `${s.id}-${a.id}`, url, name: s.name || s.id, habitat: a.habitatLabel });
                }));
                const withPhoto = new Set(shots.map(x => x.name)).size;
                const started = students.filter(s => ZOOYARD_ANIMALS.some(a => s.zooyard?.[a.id]?.completed));
                const missing = started.filter(s => !ZOOYARD_ANIMALS.some(a => s.zooyard?.[a.id]?.habitatPhotoUrl));
                return (
                  <div style={{ background:'var(--t-chalk)', borderRadius:'var(--t-r-md)', padding:'1.15rem', marginBottom:'1.75rem', border:'1px solid var(--t-stone)' }}>
                    <div style={{ display:'flex', alignItems:'baseline', justifyContent:'space-between', gap:'1rem', flexWrap:'wrap', marginBottom:'0.9rem' }}>
                      <h3 style={{ fontSize:'0.9rem', fontWeight:700, color:'var(--t-deep)', margin:0 }}>📍 Where students went</h3>
                      <span style={{ fontSize:'0.74rem', color:'var(--t-slate)' }}>
                        {shots.length} photo{shots.length === 1 ? '' : 's'} from {withPhoto} student{withPhoto === 1 ? '' : 's'}
                      </span>
                    </div>
                    {shots.length === 0 ? (
                      <p style={{ fontSize:'0.82rem', color:'var(--t-ash)', fontStyle:'italic', margin:0 }}>
                        No spot photos yet. They appear here as students start each habitat.
                      </p>
                    ) : (
                      <>
                        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(116px, 1fr))', gap:'0.6rem' }}>
                          {shots.map(shot => (
                            <a key={shot.key} href={shot.url} target="_blank" rel="noopener noreferrer"
                               title={`${shot.name} — ${shot.habitat}`}
                               style={{ display:'block', textDecoration:'none', background:'white', border:'1px solid var(--t-mist)', borderRadius:'var(--t-r-sm)', overflow:'hidden' }}>
                              <img src={shot.url} alt={`${shot.name}, ${shot.habitat}`}
                                   style={{ width:'100%', aspectRatio:'1 / 1', objectFit:'cover', display:'block' }} />
                              <div style={{ padding:'0.35rem 0.5rem' }}>
                                <div style={{ fontSize:'0.72rem', fontWeight:700, color:'var(--t-deep)', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{shot.name}</div>
                                <div style={{ fontSize:'0.63rem', color:'var(--t-slate)' }}>{shot.habitat}</div>
                              </div>
                            </a>
                          ))}
                        </div>
                        {missing.length > 0 && (
                          // The photo is deliberately never blocking — a denied camera or a
                          // locked-down device must not stall a student — so a teacher needs
                          // telling who got through without one rather than assuming everyone did.
                          <p style={{ fontSize:'0.75rem', color:'var(--t-slate)', margin:'0.8rem 0 0', lineHeight:1.5 }}>
                            No photo from {missing.map(s => s.name || s.id).join(', ')} — the photo is optional, so a
                            student can finish without one.
                          </p>
                        )}
                      </>
                    )}
                  </div>
                );
              })()}

              {onTab('students') && isZY && (
                <div style={{ background:'var(--t-chalk)', borderRadius:'var(--t-r-md)', padding:'1.15rem', marginBottom:'1.75rem', border:'1px solid var(--t-stone)' }}>
                  <h3 style={{ fontSize:'0.9rem', fontWeight:700, color:'var(--t-deep)', margin:'0 0 0.9rem' }}>🌱 Citizen Science Submissions</h3>
                  {zySubmissions.length === 0 ? (
                    <p style={{ fontSize:'0.82rem', color:'var(--t-ash)', fontStyle:'italic', margin:0 }}>No submissions from this class yet.</p>
                  ) : (
                    <div style={{ display:'flex', flexDirection:'column', gap:'0.6rem' }}>
                      {zySubmissions.map(sub => (
                        <div key={sub.id} style={{ display:'grid', gridTemplateColumns:'auto 1fr auto', gap:'0.9rem', alignItems:'center', background:'white', border:'1px solid var(--t-mist)', borderRadius:'var(--t-r-sm)', padding:'0.7rem 0.9rem' }}>
                          {sub.photoUrl && <SignedImage url={sub.photoUrl} classCode={normaliseCode(selectedClass)} alt="" style={{ width:52, height:52, objectFit:'cover', borderRadius:8 }} />}
                          <div style={{ minWidth:0 }}>
                            <div style={{ display:'flex', alignItems:'center', gap:'0.5rem', flexWrap:'wrap' }}>
                              <span style={{ fontWeight:700, fontSize:'0.84rem', color:'var(--t-deep)' }}>{sub.studentName}</span>
                              {sub.habitatTitle && (
                                <span style={{ fontSize:'0.63rem', fontWeight:700, padding:'0.12rem 0.45rem', borderRadius:'var(--t-r-pill)', background:'var(--t-foam)', color:'var(--t-mid)' }}>{sub.habitatTitle}</span>
                              )}
                              <span style={{ fontSize:'0.63rem', fontWeight:700, padding:'0.12rem 0.45rem', borderRadius:'var(--t-r-pill)',
                                color: sub.status === 'approved' ? '#166534' : sub.status === 'denied' ? '#991B1B' : '#92400E',
                                background: sub.status === 'approved' ? '#DCFCE7' : sub.status === 'denied' ? '#FEE2E2' : '#FEF3C7' }}>
                                {sub.status}
                              </span>
                            </div>
                            {sub.note && <p style={{ margin:'0.2rem 0 0', fontSize:'0.76rem', color:'var(--t-slate)', fontStyle:'italic' }}>"{sub.note}"</p>}
                          </div>
                          <div style={{ display:'flex', gap:'0.4rem' }}>
                            <button onClick={() => denyZySubmission(sub)} disabled={zySubBusy[sub.id] || sub.status === 'denied'}
                              style={{ padding:'0.3rem 0.7rem', borderRadius:'var(--t-r-pill)', border:'1px solid var(--t-stone)', background:'white', color:'var(--t-slate)', fontSize:'0.7rem', fontWeight:600, cursor:'pointer' }}>
                              Deny
                            </button>
                            <button onClick={() => deleteZySubmission(sub)} disabled={zySubBusy[sub.id]}
                              style={{ padding:'0.3rem 0.7rem', borderRadius:'var(--t-r-pill)', border:'1px solid #FCA5A5', background:'white', color:'#DC2626', fontSize:'0.7rem', fontWeight:600, cursor:'pointer' }}>
                              Delete
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  <p style={{ margin:'0.9rem 0 0', fontSize:'0.72rem', color:'var(--t-ash)', lineHeight:1.5 }}>
                    You can deny or delete submissions from your own class. Final approval (which awards points) is handled by the Taronga staff team.
                  </p>
                </div>
              )}

              {/* ── Class Insights (day mode) ── */}
              {!isZZ && !isZY && !isEV && students.length > 0 && (() => {
                const animalCounts = {};
                students.forEach(s => (s.badges||[]).forEach(b => { if(b.animal) animalCounts[b.animal]=(animalCounts[b.animal]||0)+1; }));
                const topAnimals = Object.entries(animalCounts).sort((a,b)=>b[1]-a[1]).slice(0,6);
                const maxAnimal  = topAnimals[0]?.[1] || 1;
                const quizBuckets = {'0–25':0,'26–50':0,'51–75':0,'76–100':0};
                students.forEach(s => {
                  const allQR = (s.badges||[]).flatMap(b => b.quizResults||[]);
                  if (!allQR.length) return;
                  const q = Math.round(allQR.filter(r => r.correctOnFirstAttempt === true).length / allQR.length * 100);
                  if(q<=25) quizBuckets['0–25']++; else if(q<=50) quizBuckets['26–50']++; else if(q<=75) quizBuckets['51–75']++; else quizBuckets['76–100']++;
                });
                const maxBucket = Math.max(...Object.values(quizBuckets),1);
                const domainList = isMaths ? [
                  { key:'behaviour', label:'Method',        icon:'M', avg:avgB, color:'#059669' },
                  { key:'detail',    label:'Accuracy',      icon:'A', avg:avgD, color:'#0284C7' },
                  { key:'writing',   label:'Communication', icon:'C', avg:avgW, color:'#2E7D55' },
                ] : isPdhpe ? [
                  { key:'behaviour', label:'Comparison',    icon:'C', avg:avgB, color:'#DC2626' },
                  { key:'detail',    label:'Understanding', icon:'U', avg:avgD, color:'#7C3AED' },
                  { key:'writing',   label:'Communication', icon:'W', avg:avgW, color:'#059669' },
                ] : [
                  { key:'behaviour', label:'Behaviour', icon:'B', avg:avgB, color:'#059669' },
                  { key:'detail',    label:'Detail',    icon:'D', avg:avgD, color:'#0284C7' },
                  { key:'writing',   label:'Writing',   icon:'W', avg:avgW, color:'#2E7D55' },
                ];
                const sorted   = [...domainList].sort((a,b)=>b.avg-a.avg);
                const strongest = sorted[0], weakest = sorted[sorted.length-1];

                // Common Issues thresholds (score < 3 = low)
                let lowB=0, lowD=0, lowW=0, obsTotal=0;
                students.forEach(s => (s.badges||[]).forEach(b => {
                  const obs = b.observationScore;
                  if (!obs || typeof obs !== 'object') return;
                  obsTotal++;
                  if ((obs.behaviour||0) < 3) lowB++;
                  if ((obs.detail||0)    < 3) lowD++;
                  if ((obs.writing||0)   < 3) lowW++;
                }));
                const lowBPct = obsTotal > 0 ? Math.round(lowB/obsTotal*100) : 0;
                const lowDPct = obsTotal > 0 ? Math.round(lowD/obsTotal*100) : 0;
                const lowWPct = obsTotal > 0 ? Math.round(lowW/obsTotal*100) : 0;
                const stagePrefix = isMaths
                  ? (stage<=2 ? 'Students are building number sense and early maths reasoning.' : stage===3 ? 'Students are developing written maths communication skills.' : stage===5 ? 'Students should construct and explain mathematical arguments clearly.' : 'Students should show their working and explain their mathematical thinking.')
                  : isPdhpe
                  ? (stage<=2 ? 'Students are building awareness of their own body and physical activity.' : stage===3 ? 'Students are developing PDHPE vocabulary to describe physiological and wellbeing concepts.' : stage===5 ? 'Students should evaluate physiological responses and wellbeing frameworks using evidence.' : 'Students should apply PDHPE concepts to explain what they observe.')
                  : (stage<=2 ? 'Students are building observation skills.' : stage===3 ? 'Students are developing observation and explanation skills.' : stage===5 ? 'Students should explain their observations using clear reasoning.' : 'Students should describe observations and begin to explain them.');
                const actions = isMaths ? {
                  behaviour: stage<=2 ? 'Encourage students to write at least one number or calculation they found.' : stage===5 ? 'Help students present working in a clear, logical sequence using correct notation.' : 'Encourage students to show each step of their working clearly.',
                  detail:    stage<=2 ? 'Ask students to include a number with a unit (e.g. 3 steps, 2 kg).' : stage===5 ? 'Prompt students to verify their answer and include appropriate units or notation.' : 'Encourage students to check numbers match the question and include units in all answers.',
                  writing:   stage<=2 ? 'Support students to label their working (e.g. "My answer is…").' : stage===5 ? 'Model structured maths communication: method → calculation → conclusion.' : 'Encourage students to use mathematical vocabulary and write in complete sentences.',
                } : isPdhpe ? {
                  behaviour: stage<=2 ? 'Ask students to describe one physical or social behaviour they noticed in the animal.' : stage===5 ? 'Prompt students to connect observations to specific physiological systems (cardiovascular, musculoskeletal, endocrine).' : 'Help students name and describe specific physical or health-related behaviours they observed.',
                  detail:    stage<=2 ? 'Ask students to name one body part or feeling connected to their observation.' : stage===5 ? 'Encourage students to apply PDHPE frameworks (biopsychosocial model, energy systems, SDT) with evidence.' : 'Prompt students to link observations to a named PDHPE concept (heart rate, cortisol, muscle fibre type).',
                  writing:   stage<=2 ? 'Help students write a full sentence starting with "I noticed…".' : stage===5 ? 'Model extended PDHPE response: observation → physiological explanation → health implication.' : 'Encourage full sentences with PDHPE vocabulary and an explanatory connector (because, therefore, which means).',
                } : {
                  behaviour: stage<=2 ? 'Encourage students to say what the animal is doing.' : stage===5 ? 'Help students link observations to scientific concepts.' : 'Help students identify and name specific behaviours at each exhibit.',
                  detail:    stage<=2 ? 'Ask students to add one more thing they noticed.' : stage===5 ? 'Prompt students to include specific evidence and explain significance.' : 'Encourage students to include specific features, sounds, or environmental details.',
                  writing:   stage<=2 ? 'Support students to write a full sentence.' : stage===5 ? 'Model extended response structure: observation → explanation → ecosystem link.' : 'Encourage full sentences with capital letters, punctuation, and at least one clear idea.',
                };
                return (
                  <div style={{ marginBottom:'1rem' }}>
                    {onTab('overview') && <>
                    <h3 style={{ fontSize:'0.95rem', marginBottom:'0.75rem', color:'var(--t-deep)', letterSpacing:'-0.01em', fontWeight:700 }}>Class Insights</h3>
                    {/* Most Visited */}
                    <div className="cd-panel">
                      <p style={{ fontSize:'0.68rem', fontWeight:700, color:'var(--t-slate)', textTransform:'uppercase', letterSpacing:'0.07em', marginBottom:'0.7rem' }}>Most Visited Animals</p>
                      {topAnimals.length === 0 ? <p style={{ fontSize:'0.78rem', color:'#bbb' }}>No data yet</p> :
                        topAnimals.map(([name,count]) => (
                          <div key={name} style={{ marginBottom:'0.5rem' }}>
                            <div style={{ display:'flex', justifyContent:'space-between', fontSize:'0.78rem', color:'#555', marginBottom:'0.2rem' }}><span>{name}</span><span style={{ fontWeight:700, color:'var(--t-mid)' }}>{count}</span></div>
                            <div style={{ height:'7px', borderRadius:'4px', background:'#EEE', overflow:'hidden' }}><div style={{ height:'100%', width:`${(count/maxAnimal)*100}%`, background:'linear-gradient(90deg,var(--t-mid),var(--t-eucalyptus))', borderRadius:'4px', transition:'width 0.4s' }} /></div>
                          </div>
                        ))
                      }
                    </div>
                    {/* Quiz Distribution */}
                    <div className="cd-panel">
                      <p style={{ fontSize:'0.68rem', fontWeight:700, color:'var(--t-slate)', textTransform:'uppercase', letterSpacing:'0.07em', marginBottom:'0.7rem' }}>Quiz Distribution</p>
                      <div style={{ display:'flex', alignItems:'flex-end', gap:'0.6rem', height:'110px', paddingBottom:'0.2rem' }}>
                        {Object.entries(quizBuckets).map(([label,val]) => (
                          <div key={label} style={{ flex:1, display:'flex', flexDirection:'column', alignItems:'center', gap:'0.25rem' }}>
                            <span style={{ fontSize:'0.72rem', fontWeight:700, color:'var(--t-mid)' }}>{val}</span>
                            <div style={{ width:'100%', height:`${Math.max((val/maxBucket)*80,val>0?6:0)}px`, background:'linear-gradient(180deg,var(--t-eucalyptus),var(--t-mid))', borderRadius:'4px 4px 0 0', transition:'height 0.4s' }} />
                            <span style={{ fontSize:'0.65rem', color:'#999', textAlign:'center', lineHeight:1.2 }}>{label}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                    {/* Observation/Maths Radar */}
                    {obsCnt > 0 && (
                      <div className="cd-panel" style={{ display:'flex', flexDirection:'column', alignItems:'center' }}>
                        <p style={{ fontSize:'0.72rem', fontWeight:700, color:'#888', textTransform:'uppercase', letterSpacing:'0.06em', marginBottom:'0.5rem', alignSelf:'flex-start' }}>{isMaths ? 'Maths Scores' : isPdhpe ? 'PDHPE Scores' : 'Writing Scores'}</p>
                        <RadarSVG avgB={avgB} avgD={avgD} avgW={avgW} dark={false} labels={isMaths ? ['Method','Accuracy','Comms'] : isPdhpe ? ['Compare','Understand','Comms'] : undefined} />
                      </div>
                    )}
                    {/* ── How it is marked ── */}
                    {/* ⚠️ Sits under the scores it explains. On the Responses tab it was answering a
                        question the teacher had already stopped asking two screens earlier. */}
                    <div style={{ borderRadius:'14px', border:'1px solid #E2E6DF', background:'#fff', overflow:'hidden', marginBottom:'0.75rem' }}>
                      <button onClick={() => setMarkingCardOpen(o=>!o)} aria-expanded={markingCardOpen}
                        style={{ width:'100%', display:'flex', alignItems:'center', justifyContent:'space-between', gap:'1rem', padding:'1rem 1.25rem', background:'#fff', border:'none', cursor:'pointer', textAlign:'left', font:'inherit' }}>
                        <span>
                          <span style={{ display:'block', fontWeight:700, fontSize:'0.95rem', color:'#0A2F1F' }}>How these scores are worked out</span>
                          <span style={{ display:'block', fontSize:'0.82rem', color:'#6B736D', marginTop:'0.15rem' }}>What each of the three marks is looking for</span>
                        </span>
                        <span style={{ fontSize:'0.85rem', fontWeight:600, color:'#1A5238', whiteSpace:'nowrap' }}>{markingCardOpen ? 'Hide' : 'Show'}</span>
                      </button>
                      {markingCardOpen && (
                        <div style={{ borderTop:'1px solid #EEF1EC' }}>
                          {(isMaths ? [
                            {title:'Method',desc:'Whether students show their mathematical working.',items:['Numbers, operators and equations used','Step-by-step working visible in the response'],note:'A clear, logical working chain scores highest.'},
                            {title:'Accuracy',desc:'Whether the numbers, units and answer are correct.',items:['Numbers and measurements present','Correct answer with appropriate units'],note:'A correct key answer raises the score.'},
                            {title:'Communication',desc:'How clearly the mathematics is expressed.',items:['Structured response with labels or steps','Mathematical vocabulary used appropriately'],note:'Precise, well-structured language scores highest.'},
                          ] : isPdhpe ? [
                            {title:'Physical observation',desc:'Whether a relevant physical or health-related behaviour was identified.',items:['Named a physical action or social behaviour','Connected the observation to the body or to health'],note:'A specific observation with correct terminology scores highest.'},
                            {title:'Health concepts',desc:'How PDHPE knowledge is applied to what was observed.',items:['Named a body system, hormone or health concept','Explained a physiological or mental health connection'],note:'Accurate, in-depth use of PDHPE frameworks scores highest.'},
                            {title:'Communication',desc:'Clarity, and use of PDHPE language.',items:['Full sentences with PDHPE vocabulary','Explanatory language: because, therefore, which means'],note:'Structured, precise language throughout scores highest.'},
                          ] : [
                            {title:'Behaviour',desc:'What the student noticed at the exhibit.',items:['Identifying what the animal is doing','Recognising behaviours: feeding, resting, interacting'],note:'Clear, accurate observations score highest.'},
                            {title:'Detail',desc:'How much understanding the response shows.',items:['A clear observation or a relevant concept','A simple explanation, or a link to the behaviour'],note:'Students do not need every element to earn marks.'},
                            {title:'Writing',desc:'How clearly the idea is communicated.',items:['Full sentences, appropriate terminology','Clear expression of ideas'],note:'Well-structured, scientific language scores highest.'},
                          ]).map((d, i) => (
                            <div key={d.title} style={{ padding:'1.1rem 1.25rem', borderTop: i === 0 ? 'none' : '1px solid #EEF1EC' }}>
                              <p style={{ fontWeight:700, fontSize:'0.9rem', color:'#14231B', margin:'0 0 0.2rem' }}>{d.title}</p>
                              <p style={{ fontSize:'0.84rem', color:'#5B645E', margin:'0 0 0.5rem', lineHeight:1.55 }}>{d.desc}</p>
                              <ul style={{ margin:'0 0 0.5rem', paddingLeft:'1.1rem', fontSize:'0.82rem', color:'#5B645E', lineHeight:1.7 }}>{d.items.map(it=><li key={it}>{it}</li>)}</ul>
                              <p style={{ fontSize:'0.8rem', color:'#8A928C', margin:0 }}>{d.note}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    </>}
                    {/* ── Student table (day mode) ── */}
                    {/* ⚠️ ONE grid definition, shared by the head and every row (CD_COLS). It used to be
                        written out twice as fr tracks, and an fr track floors at its content: the one
                        student with a "New device" button widened that row's last column and pushed
                        every other cell in THAT ROW out of line with the table. It read as a glitch. */}
                    {onTab('students') && (
                      <div className="cd-table">
                        <div className="cd-row cd-thead" style={{ gridTemplateColumns: CD_COLS }}>
                          {['Student','Points','Badges','Quiz','Observations','Conservation','Status',''].map((h,i) => (
                            <div key={h || `a${i}`} className="cd-th" style={i === 7 ? { textAlign:'right' } : undefined}>{h}</div>
                          ))}
                        </div>
                        {students.length === 0 ? (
                          <div style={{ padding:'2.5rem 1rem', textAlign:'center' }}><p style={{ color:'#8A928C', fontSize:'0.88rem' }}>No students have joined this class yet.</p></div>
                        ) : students.map((s) => {
                          const badgeCount   = Array.isArray(s.badges) ? new Set(s.badges.map(b=>b.animalId).filter(Boolean)).size : 0;
                          const hasObs       = (s.badges||[]).some(b=>b.observation);
                          const { qc: sQCorrect, qt: sQTotal } = (s.badges||[]).reduce((acc, b) => {
                            (b.quizResults||[]).filter(qr => !qr.missionType || qr.missionType === 'knowledge').forEach(qr => { acc.qt++; if (qr.correctOnFirstAttempt === true) acc.qc++; });
                            return acc;
                          }, { qc: 0, qt: 0 });
                          const studentQuizPct = sQTotal > 0 ? `${Math.round(sQCorrect / sQTotal * 100)}%` : null;
                          const busy = studentActionBusy[s.id];
                          const done = s.status === 'complete';
                          return (
                            <div key={s.name} className="cd-row cd-tr" style={{ gridTemplateColumns: CD_COLS }}>
                              <div className="cd-who">
                                <div className={done ? 'cd-avatar is-done' : 'cd-avatar'}>{s.name.charAt(0).toUpperCase()}</div>
                                <span className="cd-name">{s.name}</span>
                              </div>
                              <div className="cd-num">{s.totalPoints||0}</div>
                              <div className="cd-num">{badgeCount}</div>
                              <div className="cd-num">{studentQuizPct || <span className="cd-nil">–</span>}</div>
                              <div>{hasObs ? <button className="cd-view" onClick={()=>setObsModal(s)}>Read</button> : <span className="cd-nil">–</span>}</div>
                              <div>{s.conservationStatement ? <button className="cd-view" onClick={()=>setConservationModal({name:s.name,text:s.conservationStatement})}>Read</button> : <span className="cd-nil">–</span>}</div>
                              <div><span className={done ? 'cd-state is-done' : 'cd-state'}>{done ? 'Finished' : 'In progress'}</span></div>
                              {/* Quiet until reached for. These are the two actions a teacher least
                                  wants to hit by accident, and they were the loudest thing on the page. */}
                              <div className="cd-acts">
                                <button className="cd-act" onClick={() => resetStudent(s)} disabled={!!busy} title="Send this student back to the animal list. They keep their badges and writing." aria-label={`Restore ${s.name}`}>
                                  {busy==='resetting' ? '…' : <><svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2.5 8a5.5 5.5 0 109.3-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/><path d="M12.5 1v3.2H9.3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/></svg> Restore</>}
                                </button>
                                {s.deviceUid && (
                                  <button className="cd-act" onClick={() => releaseStudentDevice(s)} disabled={!!busy} title="Let this student continue on a different device" aria-label={`Move ${s.name} to a new device`}>
                                    {busy==='releasing' ? '…' : <><svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="4.5" y="1.5" width="7" height="13" rx="1.5" stroke="currentColor" strokeWidth="1.5"/><path d="M7 12.5h2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></svg> New device</>}
                                  </button>
                                )}
                                <button className="cd-act is-danger" onClick={() => deleteStudent(s)} disabled={!!busy} title="Delete this student" aria-label={`Delete ${s.name}`}>
                                  {busy==='deleting' ? '…' : <><svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2.5 4h11M6 4V2.5h4V4M4 4l.7 9.5h6.6L12 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg> Delete</>}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Teaching Takeaways */}
                    {onTab('responses') && obsCnt > 0 && (
                      <>
                        <h3 className="cd-h3" style={{ marginTop:'1.75rem' }}>Teaching takeaways</h3>
                        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0.6rem', marginBottom:'0.75rem' }}>
                          <div style={{ background:'var(--t-success-bg)', border:'1px solid #BBF7D0', borderRadius:'var(--t-r-md)', padding:'0.9rem 1rem' }}>
                            <p style={{ fontSize:'0.65rem', fontWeight:700, color:'#15803D', textTransform:'uppercase', letterSpacing:'0.05em', marginBottom:'0.3rem' }}>Strength</p>
                            <p style={{ fontSize:'0.8rem', fontWeight:700, color:'#14532D', margin:'0 0 0.2rem' }}>{strongest.label} ({strongest.avg}/5)</p>
                            <p style={{ fontSize:'0.72rem', color:'#166534', margin:0, lineHeight:1.4 }}>Students perform well at {isMaths ? (strongest.key === 'behaviour' ? 'showing clear working steps' : strongest.key === 'detail' ? 'including correct numbers and units' : 'structuring responses with maths vocabulary') : isPdhpe ? (strongest.key === 'behaviour' ? 'identifying physical and health-related behaviours' : strongest.key === 'detail' ? 'applying PDHPE concepts and terminology' : 'communicating ideas clearly using PDHPE language') : (strongest.key === 'behaviour' ? 'identifying what animals do' : strongest.key === 'detail' ? 'using supporting ideas and evidence' : 'constructing clear sentences')}.</p>
                          </div>
                          <div style={{ background:'var(--t-warning-bg)', border:'1px solid #FED7AA', borderRadius:'var(--t-r-md)', padding:'0.9rem 1rem' }}>
                            <p style={{ fontSize:'0.65rem', fontWeight:700, color:'#C2410C', textTransform:'uppercase', letterSpacing:'0.05em', marginBottom:'0.3rem' }}>Focus Area</p>
                            <p style={{ fontSize:'0.8rem', fontWeight:700, color:'#7C2D12', margin:'0 0 0.2rem' }}>{weakest.label} ({weakest.avg}/5)</p>
                            <p style={{ fontSize:'0.72rem', color:'#9A3412', margin:0, lineHeight:1.4 }}>Students need to improve {isMaths ? (weakest.key === 'behaviour' ? 'showing clear working steps' : weakest.key === 'detail' ? 'including correct numbers and units' : 'structuring responses with maths vocabulary') : isPdhpe ? (weakest.key === 'behaviour' ? 'identifying physical and health-related behaviours' : weakest.key === 'detail' ? 'applying PDHPE concepts and terminology' : 'communicating ideas using PDHPE language') : (weakest.key === 'behaviour' ? 'identifying what animals do' : weakest.key === 'detail' ? 'using supporting ideas and evidence' : 'constructing clear sentences')}.</p>
                          </div>
                        </div>
                        <div style={{ background:'#fff', border:'1px solid #E2E6DF', borderRadius:'14px', padding:'1.15rem 1.25rem', marginBottom:'0.75rem' }}>
                          <p style={{ fontSize:'0.68rem', fontWeight:700, color:'#6B736D', textTransform:'uppercase', letterSpacing:'0.07em', marginBottom:'0.4rem' }}>Suggested next step</p>
                          <p style={{ fontSize:'0.82rem', color:'#5B645E', margin:'0 0 0.35rem', lineHeight:1.55 }}>{stagePrefix}</p>
                          <p style={{ fontSize:'0.88rem', color:'#14231B', fontWeight:600, margin:0, lineHeight:1.55 }}>{actions[weakest.key]}</p>
                        </div>

                        {/* Domain Averages */}
                        <div style={{ background:'var(--t-chalk)', borderRadius:'var(--t-r-md)', padding:'1rem 1.15rem', boxShadow:'var(--t-shadow-xs)', marginBottom:'0.7rem', border:'1px solid var(--t-stone)' }}>
                          <p style={{ fontSize:'0.68rem', fontWeight:700, color:'var(--t-slate)', textTransform:'uppercase', letterSpacing:'0.07em', marginBottom:'0.75rem' }}>Domain Averages</p>
                          {domainList.map(d => (
                            <div key={d.key} style={{ marginBottom:'0.6rem' }}>
                              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', fontSize:'0.82rem', marginBottom:'0.22rem' }}>
                                <span style={{ color:'#14231B', fontWeight:500 }}>{d.label}</span>
                                <span style={{ fontWeight:700, color:'#14231B', fontVariantNumeric:'tabular-nums' }}>{d.avg}/5</span>
                              </div>
                              <div style={{ height:'6px', background:'#EAEAEA', borderRadius:'3px', overflow:'hidden' }}>
                                <div style={{ height:'100%', width:`${(d.avg/5)*100}%`, background:'#2E7D55', borderRadius:'3px', transition:'width 0.5s ease' }} />
                              </div>
                            </div>
                          ))}
                        </div>

                        {/* Common Issues */}
                        <div style={{ background:'var(--t-chalk)', borderRadius:'var(--t-r-md)', padding:'1rem 1.15rem', boxShadow:'var(--t-shadow-xs)', marginBottom:'0.7rem', border:'1px solid var(--t-stone)' }}>
                          <p style={{ fontSize:'0.68rem', fontWeight:700, color:'var(--t-slate)', textTransform:'uppercase', letterSpacing:'0.07em', marginBottom:'0.65rem' }}>Common Issues</p>
                          {(isMaths ? [
                            [lowBPct, 'of responses showed insufficient working or method'],
                            [lowDPct, 'of responses showed low accuracy (numbers, units or answer)'],
                            [lowWPct, 'of responses lacked clear mathematical communication'],
                          ] : isPdhpe ? [
                            [lowBPct, 'of responses lacked specific physical or health-related observation'],
                            [lowDPct, 'of responses did not apply PDHPE concepts or terminology'],
                            [lowWPct, 'of responses lacked structured PDHPE communication'],
                          ] : [
                            [lowBPct, 'of responses showed low behaviour identification'],
                            [lowDPct, 'of responses showed low supporting detail'],
                            [lowWPct, 'of responses contained no explanation language'],
                          ]).map(([pct, label]) => (
                            <div key={label} style={{ display:'flex', alignItems:'baseline', gap:'0.65rem', marginBottom:'0.45rem' }}>
                              <span style={{ fontSize:'0.88rem', fontWeight:700, color:'#DC2626', minWidth:'2.8rem' }}>{pct}%</span>
                              <span style={{ fontSize:'0.78rem', color:'#555', lineHeight:1.4 }}>{label}</span>
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                );
              })()}

              {/* ── ZooSnooz student table ── */}
              {/* The same table as every other programme, in the night palette. It was a
                  separate construction entirely: an HTML table with zebra striping, a gradient
                  banner and five greens, inside a screen built on one grid and one ink colour.
                  ⚠️ It also had no Restore and no Delete, which every other mode has had for
                  months, so a ZooSnooz student who finished early could not be let back in. */}
              {onTab('students') && isZZ && (
                <div className="cd-table">
                  <div className="cd-row cd-thead" style={{ gridTemplateColumns: CD_COLS_ZZ }}>
                    {['Student','Points','Quiz','Animals','Observations','Submitted',''].map((h,i) => (
                      <div key={h || `a${i}`} className="cd-th" style={i === 6 ? { textAlign:'right' } : undefined}>{h}</div>
                    ))}
                  </div>
                  {students.length === 0 ? (
                    <div style={{ padding:'2.5rem 1rem', textAlign:'center' }}><p className="cd-lede">No students have joined this class yet.</p></div>
                  ) : students.map((s) => {
                    const zzMap = resolveZzData(s);
                    const completedIds = ZOOSNOOZ_ANIMALS.filter(a => zzMap[a.id]).map(a => a.id);
                    const completedCount = completedIds.length;
                    const allDone = completedCount === ZOOSNOOZ_ANIMALS.length;
                    const zzPts   = s.zzTotalPoints ?? 0;
                    const correct = completedIds.filter(id => {
                      const d = zzMap[id];
                      return d.quizCorrect === true || d.quizResults?.[0]?.correctOnFirstAttempt === true;
                    }).length;
                    const quizPct = completedCount > 0
                      ? Math.round((correct / completedCount) * 100)
                      : (s.quizPercentage != null ? s.quizPercentage : null);
                    const busy = studentActionBusy[s.id];
                    return (
                      <div key={s.id || s.name} className="cd-row cd-tr" style={{ gridTemplateColumns: CD_COLS_ZZ }}>
                        <div className="cd-who">
                          <div className={allDone ? 'cd-avatar is-done' : 'cd-avatar'}>{s.name.charAt(0).toUpperCase()}</div>
                          <span className="cd-name">{s.name}</span>
                        </div>
                        <div className="cd-num">{completedCount > 0 ? zzPts : <span className="cd-nil">–</span>}</div>
                        <div className="cd-num">{quizPct !== null ? `${quizPct}%` : <span className="cd-nil">–</span>}</div>
                        <div style={{ display:'flex', alignItems:'center', gap:'0.5rem' }}>
                          <span className="cd-bar"><span style={{ width:`${(completedCount/ZOOSNOOZ_ANIMALS.length)*100}%` }} /></span>
                          <span className="cd-num" style={{ fontSize:'0.82rem' }}>{completedCount}/{ZOOSNOOZ_ANIMALS.length}</span>
                        </div>
                        <div>{completedCount > 0 ? <button className="cd-view" onClick={() => setObsModal({ ...s, isZZ:true })}>Read</button> : <span className="cd-nil">–</span>}</div>
                        <div>{s.completedAt
                          ? <span className="cd-state is-done">{new Date(s.completedAt.toDate?.() || s.completedAt).toLocaleDateString('en-AU',{day:'numeric',month:'short'})}</span>
                          : <span className="cd-state">In progress</span>}</div>
                        <div className="cd-acts">
                          <button className="cd-act" onClick={() => resetStudent(s)} disabled={!!busy} title="Send this student back to the animal list. They keep their clips and writing." aria-label={`Restore ${s.name}`}>
                            {busy==='resetting' ? '…' : <><svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2.5 8a5.5 5.5 0 109.3-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/><path d="M12.5 1v3.2H9.3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/></svg> Restore</>}
                          </button>
                          {s.deviceUid && (
                            <button className="cd-act" onClick={() => releaseStudentDevice(s)} disabled={!!busy} title="Let this student continue on a different device" aria-label={`Move ${s.name} to a new device`}>
                              {busy==='releasing' ? '…' : <><svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="4.5" y="1.5" width="7" height="13" rx="1.5" stroke="currentColor" strokeWidth="1.5"/><path d="M7 12.5h2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></svg> New device</>}
                            </button>
                          )}
                          <button className="cd-act is-danger" onClick={() => deleteStudent(s)} disabled={!!busy} title="Delete this student" aria-label={`Delete ${s.name}`}>
                            {busy==='deleting' ? '…' : <><svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2.5 4h11M6 4V2.5h4V4M4 4l.7 9.5h6.6L12 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg> Delete</>}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {onTab('students') && !isZZ && students.length > 0 && obsCnt > 0 && (() => {
                const studentStats = students.map(s => {
                  let tb=0,td=0,tw=0,n=0;
                  (s.badges||[]).forEach(b => { const obs=b.observationScore; if(!obs||typeof obs!=='object') return; tb+=obs.behaviour||0; td+=obs.detail||0; tw+=obs.writing||0; n++; });
                  if (!n) return null;
                  const avg=(tb+td+tw)/(3*n);
                  return { name:s.name, avg, avgB:tb/n, avgD:td/n, avgW:tw/n };
                }).filter(Boolean);
                if (!studentStats.length) return null;
                const support    = studentStats.filter(s=>s.avg<2.5);
                const developing = studentStats.filter(s=>s.avg>=2.5&&s.avg<=3.5);
                const proficient = studentStats.filter(s=>s.avg>3.5);
                const groups = [
                  { key:'support',    label:'Support',    students:support,    bg:'#FEF2F2', border:'#FECACA', labelColor:'#991B1B', tip: isMaths ? 'Work with these students on writing numbers and showing at least one step of working.' : isPdhpe ? 'Ask these students to name one body part or health concept connected to what they observed.' : 'Work with these students on identifying behaviour and adding simple detail.' },
                  { key:'developing', label:'Developing', students:developing, bg:'#FFFBEB', border:'#FDE68A', labelColor:'#92400E', tip: isMaths ? 'Encourage more complete working, correct units, and mathematical vocabulary.' : isPdhpe ? 'Prompt students to name a specific PDHPE concept (heart rate, cortisol, muscle type) and explain how it connects to their observation.' : 'Encourage adding more specific detail and clearer explanations.' },
                  { key:'proficient', label:'Proficient', students:proficient, bg:'#F0FDF4', border:'#BBF7D0', labelColor:'#14532D', tip: isMaths ? 'Extend by asking students to verify answers, explain their method, and apply maths to new contexts.' : isPdhpe ? 'Challenge these students to apply a PDHPE framework (biopsychosocial model, energy systems, SDT) and evaluate evidence.' : 'Extend by asking students to explain significance and use scientific reasoning.' },
                ];
                return (
                  <div style={{ marginBottom:'1rem' }}>
                    <h3 style={{ fontSize:'1rem', fontWeight:700, color:'var(--t-deep)', marginBottom:'0.75rem' }}>Student Groups</h3>
                    <div style={{ background:'var(--t-chalk)', borderRadius:'var(--t-r-md)', padding:'1rem 1.15rem', boxShadow:'var(--t-shadow-xs)', marginBottom:'0.7rem', border:'1px solid var(--t-stone)' }}>
                      <p style={{ fontSize:'0.72rem', fontWeight:700, color:'#888', textTransform:'uppercase', letterSpacing:'0.06em', marginBottom:'0.65rem' }}>Overall Performance</p>
                      {groups.map(g => (
                        <div key={g.key} style={{ marginBottom:'0.5rem' }}>
                          <button onClick={() => setExpandedGroup(expandedGroup===g.key?null:g.key)} style={{ width:'100%', display:'flex', alignItems:'center', justifyContent:'space-between', background:g.bg, border:`1px solid ${g.border}`, borderRadius:'var(--t-r-xs)', padding:'0.55rem 0.75rem', cursor:g.students.length>0?'pointer':'default', textAlign:'left' }}>
                            <div style={{ display:'flex', alignItems:'center', gap:'0.5rem' }}>
                              <span style={{ fontSize:'0.78rem', fontWeight:700, color:g.labelColor }}>{g.label}</span>
                              <span style={{ fontSize:'0.72rem', background:'rgba(0,0,0,0.07)', color:g.labelColor, borderRadius:'var(--t-r-sm)', padding:'0.05rem 0.4rem', fontWeight:700 }}>{g.students.length}</span>
                            </div>
                            {g.students.length>0 && <span style={{ fontSize:'0.75rem', color:g.labelColor, opacity:0.7 }}>{expandedGroup===g.key?'▴':'▾'}</span>}
                          </button>
                          {expandedGroup===g.key && g.students.length>0 && (
                            <div style={{ background:g.bg, borderLeft:`3px solid ${g.border}`, borderRadius:'0 0 8px 8px', padding:'0.6rem 0.75rem', marginTop:'-2px' }}>
                              <p style={{ fontSize:'0.72rem', color:g.labelColor, fontStyle:'italic', margin:'0 0 0.4rem', lineHeight:1.4 }}>{g.tip}</p>
                              <div style={{ display:'flex', flexWrap:'wrap', gap:'0.3rem' }}>
                                {g.students.map((s,i) => <span key={i} style={{ fontSize:'0.72rem', background:'white', border:'1px solid #E5E7EB', borderRadius:'var(--t-r-pill)', padding:'0.15rem 0.55rem', color:'#374151', fontWeight:600 }}>{s.name}</span>)}
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {/* ── Student Documentaries ── */}
              {onTab('students') && isZZ && students.some(s=>s.zzDocumentaryURL) && (
                <div style={{marginBottom:'1.5rem'}}>
                  <h3 className="cd-h3">Student documentaries</h3>
                  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(160px,1fr))',gap:'0.75rem'}}>
                    {students.filter(s=>s.zzDocumentaryURL).map((s,i)=>(
                      <div key={i} className="cd-panel" style={{padding:0,marginBottom:0,overflow:'hidden'}}>
                        <SignedVideo url={s.zzDocumentaryURL} classCode={normaliseCode(selectedClass)} style={{width:'100%',aspectRatio:'9/16',objectFit:'cover',display:'block'}} preload="none" playsInline controls />
                        <div style={{padding:'0.55rem 0.65rem'}}>
                          <p className="cd-name" style={{margin:'0 0 0.15rem'}}>{s.name}</p>
                          <p className="cd-lede" style={{fontSize:'0.72rem'}}>{Object.keys(resolveZzData(s)).length} animals</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* ── MCQ Question Analysis (day mode) ── */}
              {onTab('responses') && !isZZ && (() => {
                const mcqByAnimal = {};
                students.forEach(student => {
                  const seenAnimals = new Set();
                  (student.badges || []).forEach(badge => {
                    const aid = badge.animalId;
                    if (!aid || seenAnimals.has(aid)) return;
                    seenAnimals.add(aid);
                    const qrs = (badge.quizResults || []).filter(qr => !qr.missionType || qr.missionType === 'knowledge');
                    if (!qrs.length) return;
                    if (!mcqByAnimal[aid]) mcqByAnimal[aid] = { questions: [], studentCount: 0 };
                    mcqByAnimal[aid].studentCount++;
                    qrs.forEach((qr, qi) => {
                      if (!mcqByAnimal[aid].questions[qi]) {
                        mcqByAnimal[aid].questions[qi] = { text: qr.question || `Question ${qi + 1}`, correct: 0, incorrect: 0 };
                      }
                      if (qr.question) mcqByAnimal[aid].questions[qi].text = qr.question;
                      if (qr.correctOnFirstAttempt) mcqByAnimal[aid].questions[qi].correct++;
                      else mcqByAnimal[aid].questions[qi].incorrect++;
                    });
                  });
                });
                const totalStu = students.length;
                const entries = Object.entries(mcqByAnimal).sort(([a],[b]) => a.localeCompare(b));
                if (!entries.length || !totalStu) return null;
                const fmtAnimal = id => id.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
                return (
                  <div style={{ marginBottom:'1rem' }}>
                    <div style={{ display:'flex', alignItems:'center', gap:'0.75rem', marginBottom:'0.75rem', paddingTop:'0.25rem' }}>
                      <div style={{ flex:1, height:'2px', background:'linear-gradient(90deg,var(--t-eucalyptus),transparent)', borderRadius:'2px' }} />
                      <p style={{ fontSize:'0.65rem', fontWeight:800, color:'var(--t-mid)', textTransform:'uppercase', letterSpacing:'0.1em', margin:0, whiteSpace:'nowrap' }}>MCQ Question Analysis</p>
                      <div style={{ flex:1, height:'2px', background:'linear-gradient(270deg,var(--t-eucalyptus),transparent)', borderRadius:'2px' }} />
                    </div>
                    <div style={{ display:'flex', gap:'1rem', marginBottom:'0.75rem', justifyContent:'flex-end' }}>
                      {[['#34A85A','Correct'],['#E8454A','Incorrect'],['#CCC','Not attempted']].map(([col,label]) => (
                        <div key={label} style={{ display:'flex', alignItems:'center', gap:'0.3rem' }}>
                          <div style={{ width:'10px', height:'10px', borderRadius:'50%', background:col }} />
                          <span style={{ fontSize:'0.72rem', color:'#666' }}>{label}</span>
                        </div>
                      ))}
                    </div>
                    <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', padding:'0.4rem 1rem', marginBottom:'0.25rem' }}>
                      <span style={{ fontSize:'0.72rem', fontWeight:700, color:'#888', textTransform:'uppercase', letterSpacing:'0.06em' }}>Question</span>
                      <span style={{ fontSize:'0.72rem', fontWeight:700, color:'#888', textTransform:'uppercase', letterSpacing:'0.06em' }}>Results</span>
                    </div>
                    <div style={{ display:'flex', flexDirection:'column', gap:'0.5rem' }}>
                      {entries.map(([animalId, data]) => {
                        const notAttempted = totalStu - data.studentCount;
                        return (
                          <div key={animalId} style={{ background:'var(--t-chalk)', borderRadius:'var(--t-r-md)', border:'1px solid var(--t-stone)', overflow:'hidden' }}>
                            <div style={{ padding:'0.55rem 1rem', background:'linear-gradient(135deg,var(--t-foam) 0%,#E4EFE8 100%)', borderBottom:'1px solid var(--t-stone)', display:'flex', alignItems:'baseline', gap:'0.5rem' }}>
                              <span style={{ fontSize:'0.85rem', fontWeight:700, color:'var(--t-deep)' }}>{fmtAnimal(animalId)}</span>
                              <span style={{ fontSize:'0.72rem', color:'var(--t-slate)' }}>{data.studentCount} of {totalStu} students attempted</span>
                            </div>
                            <div style={{ padding:'0.5rem 0' }}>
                              {data.questions.filter(q => q.correct + q.incorrect > 0).map((q, qi) => {
                                const attempted    = q.correct + q.incorrect;
                                const correctPct   = attempted > 0 ? Math.round(q.correct   / attempted * 100) : 0;
                                const incorrectPct = attempted > 0 ? Math.round(q.incorrect / attempted * 100) : 0;
                                return (
                                  <div key={qi} style={{ display:'grid', gridTemplateColumns:'1fr 1fr', padding:'0.55rem 1rem', borderTop: qi > 0 ? '1px solid var(--t-stone)' : 'none', alignItems:'center', gap:'0.75rem' }}>
                                    <p style={{ fontSize:'0.78rem', fontWeight:600, color:'var(--t-deep)', margin:0, lineHeight:1.4 }}>{q.text}</p>
                                    <div>
                                      <div style={{ display:'flex', alignItems:'center', gap:'0.5rem', marginBottom:'0.3rem' }}>
                                        <span style={{ fontSize:'0.72rem', fontWeight:700, color:'#34A85A', minWidth:'2.2rem' }}>{correctPct}%</span>
                                        <div style={{ flex:1, height:'8px', borderRadius:'4px', overflow:'hidden', background:'#EEE', display:'flex' }}>
                                          <div style={{ width:`${correctPct}%`, background:'#34A85A', transition:'width 0.4s' }} />
                                          <div style={{ width:`${incorrectPct}%`, background:'#E8454A', transition:'width 0.4s' }} />
                                        </div>
                                      </div>
                                      <div style={{ display:'flex', gap:'0.65rem', fontSize:'0.68rem' }}>
                                        <span style={{ color:'#34A85A', fontWeight:600 }}>{q.correct} correct</span>
                                        <span style={{ color:'#E8454A', fontWeight:600 }}>{q.incorrect} incorrect</span>
                                        <span style={{ color:'#999', fontWeight:600 }}>{attempted} attempted</span>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

            </div>
          )}
        </div>
      </div>

      {/* ── Class code modal ── */}
      {classCodeModal && !classCodeFS && (
        <div onClick={()=>setClassCodeModal(null)} style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.5)', zIndex:200, display:'flex', alignItems:'center', justifyContent:'center', padding:'1.5rem' }}>
          <div onClick={e=>e.stopPropagation()} style={{ background:'white', borderRadius:'24px', padding:'2.5rem', textAlign:'center', boxShadow:'0 24px 60px rgba(0,0,0,0.3)', minWidth:'320px' }}>
            <h3 style={{ fontSize:'1rem', fontWeight:600, color:'#888', marginBottom:'1rem', textTransform:'uppercase', letterSpacing:'0.1em' }}>Class Code</h3>
            <div style={{ fontFamily:'monospace', fontSize:'4rem', fontWeight:700, color:'var(--t-deep)', letterSpacing:'0.3em', marginBottom:'1.5rem', lineHeight:1.2 }}>{classCodeModal}</div>
            <button onClick={()=>setClassCodeFS(true)} style={{ width:'100%', background:'linear-gradient(135deg,var(--t-mid),var(--t-eucalyptus))', color:'white', border:'none', padding:'0.85rem', borderRadius:'var(--t-r-md)', fontSize:'0.95rem', fontWeight:700, cursor:'pointer', marginBottom:'0.7rem', textTransform:'uppercase', letterSpacing:'0.05em' }}>Full Screen Mode</button>
            <button onClick={()=>setClassCodeModal(null)} style={{ width:'100%', background:'#F5F3EE', color:'#666', border:'none', padding:'0.75rem', borderRadius:'var(--t-r-md)', fontSize:'0.85rem', fontWeight:600, cursor:'pointer' }}>Close</button>
          </div>
        </div>
      )}
      {classCodeFS && (
        <div style={{ position:'fixed', inset:0, background:'#0A2F1F', zIndex:300, display:'flex', flexDirection:'column', alignItems:'center' }}>
          {/* ⚠️⚠️ THIS SCREEN EXISTS TWICE — the other copy is in TeacherDashboardScreen.jsx,
              reached by tapping a code on a class card. A change here does NOT reach it. */}
          {/* ⚠️ The address comes FIRST because it is what a student does first. This screen is
              projected and read from the back of a room: a code with no address tells thirty
              students a word and nowhere to type it. Padded clear of the Exit button on both
              sides so neither can ever overlap the other. */}
          <div style={{ width:'100%', padding:'2.2rem max(9rem, 12vw) 0', textAlign:'center', flexShrink:0 }}>
            <div style={{ fontSize:'clamp(0.75rem,1.9vw,1.15rem)', fontWeight:800, letterSpacing:'0.18em', textTransform:'uppercase', color:'rgba(255,255,255,0.45)', marginBottom:'0.5rem' }}>Go to</div>
            <div style={{ fontFamily:'Taronga Headline, Bebas Neue, sans-serif', fontSize:'clamp(2rem,8.5vw,6rem)', letterSpacing:'0.04em', overflowWrap:'anywhere', color:'rgba(255,255,255,0.92)', lineHeight:1.05 }}>tarongatracka.com.au</div>
          </div>
          <div style={{ flex:1, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', width:'100%', padding:'1rem' }}>
            <div style={{ fontSize:'clamp(0.75rem,1.9vw,1.15rem)', fontWeight:800, letterSpacing:'0.18em', textTransform:'uppercase', color:'rgba(255,255,255,0.45)', marginBottom:'0.9rem' }}>Join code</div>
            <div style={{ fontFamily:'monospace', fontSize:'clamp(4.5rem,17vw,13rem)', fontWeight:700, color:'white', letterSpacing:'0.3em', textAlign:'center', lineHeight:1 }}>{classCodeModal}</div>
          </div>
          <button onClick={()=>{setClassCodeFS(false);setClassCodeModal(null);}} style={{ position:'absolute', top:'2rem', right:'2rem', background:'rgba(255,255,255,0.15)', color:'white', border:'2px solid rgba(255,255,255,0.3)', padding:'0.75rem 1.5rem', borderRadius:'var(--t-r-md)', fontSize:'0.9rem', fontWeight:700, cursor:'pointer', textTransform:'uppercase', letterSpacing:'0.05em' }}>Exit</button>
        </div>
      )}

      {/* ── Observations modal ── */}
      {evModal && (() => {
        const ev = evModal.student.evolve || {};
        const name = evModal.student.name || evModal.student.id;
        const close = () => setEvModal(null);
        return (
          <div onClick={close} style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.55)', zIndex:100, display:'flex', alignItems:'center', justifyContent:'center', padding:'1.5rem' }}>
            <div onClick={e => e.stopPropagation()} style={{ background:'#0B1024', borderRadius:'18px', width:'100%', maxWidth: evModal.view === 'film' ? '420px' : '540px', maxHeight:'84vh', overflowY:'auto', boxShadow:'0 24px 60px rgba(0,0,0,0.5)', border:'1px solid rgba(232,179,60,0.25)' }}>
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'1.1rem 1.3rem 0.9rem', borderBottom:'1px solid rgba(232,179,60,0.2)', position:'sticky', top:0, background:'#0B1024', zIndex:1 }}>
                <div>
                  <h3 style={{ fontSize:'1rem', fontWeight:700, color:'#F3EDE2', margin:0 }}>
                    {evModal.view === 'film' ? 'Their film' : 'Their writing'}
                  </h3>
                  <p style={{ fontSize:'0.78rem', color:'rgba(243,237,226,0.55)', margin:'0.15rem 0 0' }}>{name}</p>
                </div>
                <button onClick={close} style={{ background:'rgba(255,255,255,0.07)', border:'none', color:'rgba(243,237,226,0.7)', width:'30px', height:'30px', borderRadius:'50%', cursor:'pointer', fontSize:'1rem', fontWeight:700 }}>×</button>
              </div>

              {evModal.view === 'film' ? (
                <div style={{ padding:'1.1rem 1.3rem 1.4rem' }}>
                  <SignedVideo url={ev.filmURL} classCode={normaliseCode(selectedClass)} controls playsInline style={{ width:'100%', borderRadius:12, background:'#000', display:'block' }} />
                  <SignedLink url={ev.filmURL} classCode={normaliseCode(selectedClass)} target="_blank" rel="noopener noreferrer"
                    style={{ display:'inline-block', marginTop:'0.9rem', fontSize:'0.78rem', color:'#E8B33C', textDecoration:'none', borderBottom:'1px solid rgba(232,179,60,0.4)' }}>
                    Open in a new tab ↗
                  </SignedLink>
                </div>
              ) : (
                <div style={{ padding:'1.1rem 1.3rem 1.4rem', display:'flex', flexDirection:'column', gap:'0.9rem' }}>
                  {EVOLVE_STORY_ORDER.map(c => {
                    const text = ev[c.id]?.reflection;
                    if (!text) return null;
                    const pledge = c.isPledge;
                    return (
                      <div key={c.id} style={{ background: pledge ? 'rgba(232,179,60,0.1)' : 'rgba(255,255,255,0.04)', border:`1px solid ${pledge ? 'rgba(232,179,60,0.45)' : 'rgba(255,255,255,0.1)'}`, borderRadius:12, padding:'0.85rem 1rem' }}>
                        <div style={{ fontSize:'0.58rem', fontWeight:800, letterSpacing:'0.18em', textTransform:'uppercase', color: pledge ? '#E8B33C' : 'rgba(243,237,226,0.45)', marginBottom:'0.3rem' }}>
                          Chapter {c.order} · {c.chapter}{pledge ? ' · Pledge' : ''}
                        </div>
                        <p style={{ margin:0, fontSize:'0.9rem', lineHeight:1.65, color:'#F3EDE2', whiteSpace:'pre-wrap' }}>{text}</p>
                      </div>
                    );
                  })}
                  {/* One button for the whole student: the certificate carries every chapter, so
                      it no longer belongs under the pledge alone. */}
                  {EVOLVE_STORY_ORDER.some(c => ev[c.id]?.reflection) && (() => {
                    const reflections = {};
                    EVOLVE_STORY_ORDER.forEach(c => { if (ev[c.id]?.reflection) reflections[c.id] = ev[c.id].reflection; });
                    return (
                      <button onClick={() => openEvolveCertificates(cls, [{ name, reflections }])}
                        title="Opens this student's certificate, carrying every chapter they wrote — print it or save as PDF"
                        style={{ marginTop:'0.2rem', display:'inline-flex', alignItems:'center', gap:'0.4rem', padding:'0.5rem 1rem', borderRadius:999, border:'1px solid rgba(232,179,60,0.5)', background:'rgba(232,179,60,0.14)', color:'#E8B33C', fontWeight:700, fontSize:'0.75rem', cursor:'pointer', fontFamily:'inherit', alignSelf:'flex-start' }}>
                        🖨 Download this certificate
                      </button>
                    );
                  })()}
                  {!EVOLVE_STORY_ORDER.some(c => ev[c.id]?.reflection) && (
                    <p style={{ color:'rgba(243,237,226,0.5)', fontSize:'0.85rem', fontStyle:'italic', textAlign:'center', margin:'0.5rem 0' }}>
                      This student has not written anything yet.
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* ── The Wildest Dreams film modal ────────────────────────────────────────────────
          A deliberate copy of the Evolve modal above, in this mode's own green rather than
          Evolve's gold, so a teacher can tell at a glance which programme they are looking at.
          ⚠️ `clipURL` and `filmURL` are storage PATHS, not download URLs — <SignedVideo> and
          <SignedLink> mint them for 60 minutes. 🚫 Never render one of these values directly;
          it would resolve against our own domain and show a broken player. */}
      {wdModal && (() => {
        const wd = wdModal.student.wildestDreams || {};
        const name = wdModal.student.name || wdModal.student.id;
        const close = () => setWdModal(null);
        const code = normaliseCode(selectedClass);
        const filmedStops = WD_STOPS.filter(st => wd[st.id]?.clipURL);
        return (
          <div onClick={close} style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.55)', zIndex:100, display:'flex', alignItems:'center', justifyContent:'center', padding:'1.5rem' }}>
            <div onClick={e => e.stopPropagation()} style={{ background:'#071E14', borderRadius:'18px', width:'100%', maxWidth: wdModal.view === 'film' ? '420px' : '540px', maxHeight:'84vh', overflowY:'auto', boxShadow:'0 24px 60px rgba(0,0,0,0.5)', border:'1px solid rgba(46,125,85,0.35)' }}>
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'1.1rem 1.3rem 0.9rem', borderBottom:'1px solid rgba(46,125,85,0.25)', position:'sticky', top:0, background:'#071E14', zIndex:1 }}>
                <div>
                  <h3 style={{ fontSize:'1rem', fontWeight:700, color:'#D4EDE0', margin:0 }}>
                    {wdModal.view === 'film' ? 'Their film' : 'Their clips'}
                  </h3>
                  <p style={{ fontSize:'0.78rem', color:'rgba(184,212,192,0.65)', margin:'0.15rem 0 0' }}>{name}</p>
                </div>
                <button onClick={close} style={{ background:'rgba(255,255,255,0.07)', border:'none', color:'rgba(212,237,224,0.7)', width:'30px', height:'30px', borderRadius:'50%', cursor:'pointer', fontSize:'1rem', fontWeight:700 }}>×</button>
              </div>

              {wdModal.view === 'film' ? (
                <div style={{ padding:'1.1rem 1.3rem 1.4rem' }}>
                  <SignedVideo url={wd.filmURL} classCode={code} controls playsInline
                    style={{ width:'100%', borderRadius:12, background:'#000', display:'block' }} />
                  <SignedLink url={wd.filmURL} classCode={code} target="_blank" rel="noopener noreferrer"
                    style={{ display:'inline-block', marginTop:'0.9rem', fontSize:'0.78rem', color:'#4A9E6B', textDecoration:'none', borderBottom:'1px solid rgba(74,158,107,0.45)' }}>
                    Open in a new tab ↗
                  </SignedLink>
                  {/* ── The keepsake link ──────────────────────────────────────────────────
                      ⚠️ This is the thing teachers get asked for. The student is shown it once,
                      on a borrowed tablet that gets wiped, so by the next week it is gone and
                      the teacher is the only person who can find it again. It resolves through
                      Firestore, so it keeps working after a film is re-made.
                      ⚠️ Only rendered when a token exists — a film made before the souvenir
                      route was built (2026-10-02) has none, and inventing a link would send a
                      family to a page reading "Code not found". */}
                  {wd.souvenirToken && (
                    <div style={{ marginTop:'1rem', background:'rgba(46,125,85,0.12)', border:'1px solid rgba(46,125,85,0.35)', borderRadius:12, padding:'0.8rem 0.9rem' }}>
                      <div style={{ fontSize:'0.58rem', fontWeight:800, letterSpacing:'0.18em', textTransform:'uppercase', color:'#4A9E6B', marginBottom:'0.35rem' }}>
                        Keepsake link
                      </div>
                      <p style={{ margin:'0 0 0.6rem', fontSize:'0.72rem', color:'rgba(212,237,224,0.85)', wordBreak:'break-all', fontFamily:'monospace' }}>
                        {wildestDreamsSouvenirLink(code, wdModal.student.id, wd.souvenirToken)}
                      </p>
                      <button onClick={() => {
                          const link = wildestDreamsSouvenirLink(code, wdModal.student.id, wd.souvenirToken);
                          navigator.clipboard?.writeText(link);
                        }}
                        style={{ background:'rgba(46,125,85,0.3)', border:'1px solid rgba(74,158,107,0.5)', color:'#D4EDE0', padding:'0.3rem 0.7rem', borderRadius:999, fontSize:'0.72rem', fontWeight:700, cursor:'pointer', fontFamily:'inherit' }}>
                        📋 Copy link
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div style={{ padding:'1.1rem 1.3rem 1.4rem', display:'flex', flexDirection:'column', gap:'0.9rem' }}>
                  {filmedStops.length === 0 ? (
                    <p style={{ color:'rgba(212,237,224,0.5)', fontSize:'0.85rem', fontStyle:'italic', textAlign:'center', margin:'0.5rem 0' }}>
                      This student has not filmed anything yet.
                    </p>
                  ) : filmedStops.map(st => {
                    const entry = wd[st.id] || {};
                    return (
                      <div key={st.id} style={{ background:'rgba(255,255,255,0.04)', border:'1px solid rgba(46,125,85,0.25)', borderRadius:12, padding:'0.85rem 1rem' }}>
                        <div style={{ fontSize:'0.58rem', fontWeight:800, letterSpacing:'0.18em', textTransform:'uppercase', color:'rgba(184,212,192,0.6)', marginBottom:'0.45rem' }}>
                          {st.name}
                        </div>
                        {/* ⚠️ The caption is the student's OWN words — the focus they chose plus
                            any soundboard words they tapped. For a student with little or no
                            speech it may be the only language attached to their work, so it is
                            shown even when there is nothing else to show. */}
                        {entry.caption && (
                          <p style={{ margin:'0 0 0.6rem', fontSize:'0.9rem', lineHeight:1.6, color:'#F0F7F3' }}>“{entry.caption}”</p>
                        )}
                        <SignedVideo url={entry.clipURL} classCode={code} controls playsInline
                          style={{ width:'100%', maxWidth:'220px', borderRadius:10, background:'#000', display:'block' }} />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {obsModal && (
        <div onClick={()=>{setObsModal(null);setExpandedBreakdown(null);}} style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.45)', zIndex:100, display:'flex', alignItems:'center', justifyContent:'center', padding:'1.5rem' }}>
          <div onClick={e=>e.stopPropagation()} style={{ background: obsModal.isZZ ? '#071E14' : 'white', borderRadius:'18px', width:'100%', maxWidth:'480px', maxHeight:'80vh', overflowY:'auto', boxShadow:'0 24px 60px rgba(0,0,0,0.25)' }}>
            {obsModal.isZZ ? (
              <>
                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'1.2rem 1.4rem 0.9rem', borderBottom:'1px solid rgba(168,196,178,0.25)', position:'sticky', top:0, background:'#071E14', zIndex:1 }}>
                  <div>
                    <h3 style={{ fontSize:'1.05rem', fontWeight:700, color:'#D4EDE0', margin:0 }}>🌙 ZooSnooz Detail</h3>
                    <p style={{ fontSize:'0.78rem', color:'rgba(184,212,192,0.75)', margin:'0.15rem 0 0' }}>{obsModal.name}</p>
                  </div>
                  <button onClick={()=>setObsModal(null)} style={{ background:'rgba(255,255,255,0.08)', border:'none', color:'#A8C4B2', width:'30px', height:'30px', borderRadius:'50%', cursor:'pointer', fontSize:'1rem', fontWeight:700 }}>×</button>
                </div>
                <div style={{ padding:'1rem 1.4rem 1.4rem', display:'flex', flexDirection:'column', gap:'0.85rem' }}>
                  {ZOOSNOOZ_ANIMALS.map(animal => {
                    const ad = resolveZzData(obsModal)[animal.id];
                    const done = !!ad;
                    return (
                      <div key={animal.id} style={{ background: done?'rgba(46,125,85,0.18)':'rgba(255,255,255,0.05)', border:`1px solid ${done?'rgba(168,196,178,0.45)':'rgba(255,255,255,0.1)'}`, borderRadius:'12px', padding:'0.85rem 1rem' }}>
                        <div style={{ display:'flex', alignItems:'center', gap:'0.5rem', marginBottom: done?'0.6rem':0 }}>
                          {done ? <span style={{ width:'20px', height:'20px', borderRadius:'50%', background:'#2E7D55', color:'white', fontSize:'0.7rem', fontWeight:700, display:'inline-flex', alignItems:'center', justifyContent:'center' }}>✓</span> : <span style={{ width:'20px', height:'20px', borderRadius:'50%', background:'rgba(255,255,255,0.1)', color:'rgba(255,255,255,0.35)', fontSize:'0.7rem', display:'inline-flex', alignItems:'center', justifyContent:'center' }}>–</span>}
                          <span style={{ fontSize:'0.88rem', fontWeight:700, color: done?'#D4EDE0':'rgba(255,255,255,0.4)' }}>{animal.name}</span>
                        </div>
                        {done && ad?.observationScore && (
                          <div style={{ paddingLeft:'1.6rem', display:'flex', gap:'0.5rem', flexWrap:'wrap', marginBottom:'0.5rem' }}>
                            {[['B','behaviour','#4A9E6B'],['D','detail','#60A5FA'],['W','writing','#34D399']].map(([lbl,key,col]) => (
                              <span key={key} style={{ fontSize:'0.7rem', background:'rgba(255,255,255,0.08)', borderRadius:'6px', padding:'0.2rem 0.55rem', color:col, fontWeight:700 }}>{lbl}: {ad.observationScore[key]??0}/5</span>
                            ))}
                          </div>
                        )}
                        {done && (ad?.observationNotes||ad?.observationText) && (
                          <div style={{ paddingLeft:'1.6rem', marginTop:'0.25rem', marginBottom:'0.5rem' }}>
                            <div style={{ fontSize:'0.6rem', fontWeight:700, color:'rgba(184,212,192,0.65)', textTransform:'uppercase', letterSpacing:'0.08em', marginBottom:'0.2rem' }}>Observations</div>
                            <p style={{ fontSize:'0.82rem', color:'#C0DCC8', lineHeight:1.5, margin:0, fontStyle:'italic' }}>"{ad.observationNotes||ad.observationText}"</p>
                          </div>
                        )}
                        {done && (() => {
                          const quizOk = ad.quizCorrect === true || ad.quizResults?.[0]?.correctOnFirstAttempt === true;
                          const quizAnswered = ad.quizCorrect !== undefined || ad.quizResults?.length > 0;
                          if (!quizAnswered) return null;
                          const stageData = animal.byStage?.[cls.stage] || {};
                          const opts = stageData.options || animal.options || [];
                          const correctIdx = stageData.correct ?? animal.correct ?? -1;
                          const correctText = opts[correctIdx] || '';
                          return (
                            <div style={{ paddingLeft:'1.6rem', marginBottom:'0.5rem' }}>
                              <div style={{ fontSize:'0.6rem', fontWeight:700, color:'rgba(184,212,192,0.65)', textTransform:'uppercase', letterSpacing:'0.08em', marginBottom:'0.3rem' }}>MCQ Answer</div>
                              <p style={{ fontSize:'0.82rem', fontWeight:600, color: quizOk ? '#34D399' : '#FCA5A5', margin:0, lineHeight:1.5 }}>
                                {correctText} {quizOk ? '✓' : '✗'}
                              </p>
                            </div>
                          );
                        })()}
                        {done && zzModalClipUrls[animal.id] && (
                          <div style={{ paddingLeft:'1.6rem', marginTop:'0.25rem' }}>
                            <div style={{ fontSize:'0.6rem', fontWeight:700, color:'rgba(184,212,192,0.65)', textTransform:'uppercase', letterSpacing:'0.08em', marginBottom:'0.35rem' }}>Video</div>
                            <SignedVideo url={zzModalClipUrls[animal.id]} classCode={normaliseCode(selectedClass)} controls playsInline preload="none"
                              style={{ width:'100%', borderRadius:'8px', background:'#000', display:'block', aspectRatio:'16/9', objectFit:'contain' }} />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* ── The documentary ───────────────────────────────────────────────── */}
                {(() => {
                  const sid   = safeStudentId(obsModal.name);
                  const st    = zzFilmState[sid];
                  const built = typeof st === 'string' && st !== 'building' ? st : null;
                  const film  = built || obsModal.zzDocumentaryURL || null;
                  const busy  = st === 'building';
                  return (
                    <div style={{ borderTop:'1px solid rgba(255,255,255,0.1)', padding:'1.1rem 1.4rem 1.4rem', display:'flex', flexDirection:'column', gap:'0.7rem' }}>
                      <div style={{ fontSize:'0.6rem', fontWeight:700, color:'rgba(184,212,192,0.65)', textTransform:'uppercase', letterSpacing:'0.08em' }}>Documentary</div>
                      {film && (
                        <SignedVideo url={film} classCode={normaliseCode(selectedClass)} controls playsInline preload="none"
                          style={{ width:'100%', borderRadius:'10px', background:'#000', display:'block', aspectRatio:'9/16', objectFit:'contain', maxHeight:'60vh' }} />
                      )}
                      {busy && (
                        <p style={{ fontSize:'0.8rem', color:'#C0DCC8', margin:0, lineHeight:1.5 }}>
                          Building the film — about a minute. You can close this and carry on; it keeps going.
                        </p>
                      )}
                      {st?.error && (
                        <p style={{ fontSize:'0.8rem', color:'#FCA5A5', margin:0, lineHeight:1.5 }}>{st.error}</p>
                      )}
                      <button onClick={() => buildFilm(obsModal.name)} disabled={busy}
                        style={{ background: busy ? 'rgba(255,255,255,0.08)' : '#2E7D55', color:'white', border:'none',
                          padding:'0.7rem 1rem', borderRadius:'10px', fontSize:'0.85rem', fontWeight:700,
                          cursor: busy ? 'not-allowed' : 'pointer', fontFamily:'inherit' }}>
                        {busy ? 'Building…' : film ? 'Build it again' : 'Build the film'}
                      </button>
                      <p style={{ fontSize:'0.68rem', color:'rgba(184,212,192,0.55)', margin:0, lineHeight:1.5 }}>
                        Built from the clips saved for this student, with the title cards and captions — the same film
                        they make on the night. Comes out as an MP4, which plays on anything.
                      </p>
                    </div>
                  );
                })()}
              </>
            ) : obsModal.isZY ? (
              <>
                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'1.2rem 1.4rem 0.8rem', borderBottom:'1px solid #F0EDE8', position:'sticky', top:0, background:'white', zIndex:1 }}>
                  <div>
                    <h3 style={{ fontSize:'1.1rem', fontWeight:700, color:'var(--t-deep)', margin:0 }}>🌱 ZooYard Observations</h3>
                    <p style={{ fontSize:'0.78rem', color:'#888', margin:'0.15rem 0 0' }}>{obsModal.name}</p>
                  </div>
                  <button onClick={()=>setObsModal(null)} style={{ background:'none', border:'none', fontSize:'1.4rem', color:'#aaa', cursor:'pointer', lineHeight:1, padding:'0.2rem 0.4rem' }}>×</button>
                </div>
                <div style={{ padding:'1rem 1.4rem 1.4rem', display:'flex', flexDirection:'column', gap:'0.8rem' }}>
                  {ZOOYARD_ANIMALS.map(animal => {
                    const d = obsModal.zooyard?.[animal.id];
                    const done = !!d?.completed;
                    const opts = animal.activity?.options || [];
                    const correctText = opts[animal.activity?.correct] || '';
                    return (
                      <div key={animal.id} style={{ background: done ? '#F7FAF8' : '#FAFAF8', border:`1px solid ${done ? 'var(--t-mist)' : 'var(--t-stone)'}`, borderRadius:'12px', padding:'0.9rem 1rem' }}>
                        <div style={{ display:'flex', alignItems:'center', gap:'0.5rem', marginBottom: done ? '0.6rem' : 0 }}>
                          <span style={{ width:'20px', height:'20px', borderRadius:'50%', background: done ? '#2E7D55' : '#E5E3DC', color: done ? 'white' : '#aaa', fontSize:'0.7rem', fontWeight:700, display:'inline-flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>{done ? '✓' : '–'}</span>
                          <div style={{ minWidth:0 }}>
                            <div style={{ fontSize:'0.88rem', fontWeight:700, color: done ? 'var(--t-deep)' : '#aaa' }}>{animal.name}</div>
                            <div style={{ fontSize:'0.68rem', color:'#999' }}>{animal.habitatLabel}</div>
                          </div>
                          {done && <span style={{ marginLeft:'auto', fontSize:'0.75rem', fontWeight:700, color:'var(--sunset-orange)' }}>{d.points || 0} pts</span>}
                        </div>

                        {done && (
                          <div style={{ paddingLeft:'1.6rem' }}>
                            <div style={{ display:'flex', gap:'0.4rem', flexWrap:'wrap', marginBottom:'0.6rem' }}>
                              {[['B','behaviour','#059669'],['D','detail','#0284C7'],['W','writing','#2E7D55']].map(([lbl,key,col]) => (
                                <span key={key} style={{ fontSize:'0.7rem', background:'white', border:'1px solid var(--t-stone)', borderRadius:'6px', padding:'0.2rem 0.55rem', color:col, fontWeight:700 }}>{lbl}: {d[key] ?? 0}/5</span>
                              ))}
                            </div>

                            {d.habitatPhotoUrl && (
                              <div style={{ marginBottom:'0.7rem' }}>
                                <div style={{ fontSize:'0.6rem', fontWeight:700, color:'var(--t-slate)', textTransform:'uppercase', letterSpacing:'0.08em', marginBottom:'0.25rem' }}>Their spot</div>
                                <SignedLink url={d.habitatPhotoUrl} classCode={normaliseCode(selectedClass)} target="_blank" rel="noopener noreferrer">
                                  <SignedImage url={d.habitatPhotoUrl} classCode={normaliseCode(selectedClass)} alt="" style={{ width:'100%', maxHeight:170, objectFit:'cover', borderRadius:10, display:'block' }} />
                                </SignedLink>
                              </div>
                            )}
                            <div style={{ fontSize:'0.6rem', fontWeight:700, color:'var(--t-slate)', textTransform:'uppercase', letterSpacing:'0.08em', marginBottom:'0.25rem' }}>Written response</div>
                            {d.observation?.trim() ? (
                              <p style={{ fontSize:'0.84rem', color:'#444', lineHeight:1.6, margin:'0 0 0.7rem', fontStyle:'italic', whiteSpace:'pre-wrap' }}>"{d.observation}"</p>
                            ) : (
                              <p style={{ fontSize:'0.8rem', color:'#bbb', margin:'0 0 0.7rem', fontStyle:'italic' }}>No written response recorded.</p>
                            )}

                            <div style={{ display:'flex', alignItems:'flex-start', gap:'0.45rem', background: d.quizCorrect ? '#F0FAF4' : '#FEF6F6', border:`1px solid ${d.quizCorrect ? '#CDEBD9' : '#F6D5D5'}`, borderRadius:'8px', padding:'0.5rem 0.65rem' }}>
                              <span style={{ fontSize:'0.8rem', lineHeight:1.3, flexShrink:0 }}>{d.quizCorrect ? '✅' : '❌'}</span>
                              <div style={{ minWidth:0 }}>
                                <div style={{ fontSize:'0.72rem', fontWeight:700, color: d.quizCorrect ? '#166534' : '#B91C1C' }}>
                                  Quiz {d.quizCorrect ? 'correct first try' : 'incorrect first try'}
                                </div>
                                {correctText && <div style={{ fontSize:'0.72rem', color:'#666', marginTop:'0.1rem', lineHeight:1.45 }}>Answer: {correctText}</div>}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {!ZOOYARD_ANIMALS.some(a => obsModal.zooyard?.[a.id]?.completed) && (
                    <p style={{ fontSize:'0.85rem', color:'#999', fontStyle:'italic', textAlign:'center', margin:'0.5rem 0' }}>
                      This student hasn't completed any habitats yet.
                    </p>
                  )}
                </div>
              </>
            ) : (
              <>
                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'1.2rem 1.4rem 0.8rem', borderBottom:'1px solid #F0EDE8', position:'sticky', top:0, background:'white', zIndex:1 }}>
                  <div>
                    <h3 style={{ fontSize:'1.1rem', fontWeight:700, color:'var(--t-deep)', margin:0 }}>Observations</h3>
                    <p style={{ fontSize:'0.78rem', color:'#888', margin:'0.15rem 0 0' }}>{obsModal.name}</p>
                  </div>
                  <button onClick={()=>{setObsModal(null);setExpandedBreakdown(null);}} style={{ background:'none', border:'none', fontSize:'1.4rem', color:'#aaa', cursor:'pointer', lineHeight:1, padding:'0.2rem 0.4rem' }}>×</button>
                </div>
                <div style={{ padding:'1rem 1.4rem 1.4rem' }}>
                  {(obsModal.badges||[]).filter(b=>b.observationScore||(b.observation&&b.observation.trim())).map((b,idx,arr) => {
                    const obs = b.observationScore;
                    const bKey = `${b.animalId||idx}-${idx}`;
                    const isExpanded = expandedBreakdown === bKey;
                    const override = obs?.teacherOverride || {};
                    const activeScores = override.applied
                      ? { bv: override.behaviourScore??obs?.behaviour??0, dv: override.detailScore??obs?.detail??0, wv: override.writingScore??obs?.writing??0 }
                      : { bv: obs?.behaviour??0, dv: obs?.detail??0, wv: obs?.writing??0 };
                    const form = overrideForms[bKey] || {};
                    return (
                      <div key={idx} style={{ borderLeft:'3px solid var(--t-mid)', background:'#F7FAF8', borderRadius:'0 10px 10px 0', padding:'0.75rem 1rem', marginBottom: idx<arr.length-1 ? '0.75rem' : 0 }}>
                        <div style={{ display:'flex', alignItems:'center', gap:'0.4rem', marginBottom:'0.35rem' }}>
                          <span style={{ fontSize:'0.72rem', fontWeight:700, color:'var(--t-mid)', textTransform:'uppercase', letterSpacing:'0.05em' }}>{b.animal} – Observation</span>
                          {b.timestamp && <span style={{ fontSize:'0.65rem', color:'#aaa' }}>· {new Date(b.timestamp).toLocaleDateString('en-AU',{day:'numeric',month:'short'})}</span>}
                        </div>
                        {b.observation?.trim() && <p style={{ fontSize:'0.85rem', color:'#444', lineHeight:1.55, margin:'0 0 0.4rem' }}>{b.observation}</p>}
                        {(b.quizResults||[]).length > 0 && (
                          <div style={{ marginBottom:'0.6rem', background:'white', borderRadius:'8px', padding:'0.6rem 0.75rem', border:'1px solid #E8EDF0' }}>
                            <div style={{ fontSize:'0.62rem', fontWeight:800, color:'#888', textTransform:'uppercase', letterSpacing:'0.1em', marginBottom:'0.4rem' }}>MCQ Results</div>
                            {(b.quizResults||[]).map((qr, qi) => (
                              <div key={qi} style={{ marginBottom: qi < b.quizResults.length-1 ? '0.5rem' : 0, paddingBottom: qi < b.quizResults.length-1 ? '0.5rem' : 0, borderBottom: qi < b.quizResults.length-1 ? '1px solid #F0F0F0' : 'none' }}>
                                <p style={{ fontSize:'0.75rem', color:'#555', margin:'0 0 0.2rem', fontWeight:600 }}>{qr.question}</p>
                                <div style={{ display:'flex', alignItems:'center', gap:'0.4rem' }}>
                                  <span style={{ fontSize:'0.65rem', fontWeight:800, color: qr.correctOnFirstAttempt ? '#059669' : '#DC2626' }}>{qr.correctOnFirstAttempt ? '✓ Correct' : '✗ Incorrect'}</span>
                                  {qr.selectedAnswer && <span style={{ fontSize:'0.72rem', color:'#666', fontStyle:'italic' }}>— "{qr.selectedAnswer}"</span>}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                        {obs && (
                          <div>
                            <div style={{ display:'flex', gap:'0.75rem', flexWrap:'wrap', alignItems:'center', marginBottom:'0.3rem' }}>
                              {(isMaths
                                ? [{l:'Method',v:activeScores.bv,c:'#059669'},{l:'Accuracy',v:activeScores.dv,c:'#0284C7'},{l:'Comms',v:activeScores.wv,c:'#2E7D55'}]
                                : isPdhpe
                                ? [{l:'Comparison',v:activeScores.bv,c:'#DC2626'},{l:'Understanding',v:activeScores.dv,c:'#7C3AED'},{l:'Comms',v:activeScores.wv,c:'#059669'}]
                                : [{l:'Behaviour',v:activeScores.bv,c:'#059669'},{l:'Detail',v:activeScores.dv,c:'#0284C7'},{l:'Writing',v:activeScores.wv,c:'#2E7D55'}]
                              ).map(d => (
                                <span key={d.l} style={{ fontSize:'0.7rem', color:'#666' }}>{d.l}: <strong style={{ color:d.c }}>{d.v}/5</strong></span>
                              ))}
                              {obs.reviewRecommended && <span style={{ fontSize:'0.65rem', background:'#FEF3C7', color:'#92400E', padding:'0.1rem 0.4rem', borderRadius:'4px', fontWeight:700 }}>⚠ Review</span>}
                              <button onClick={()=>setExpandedBreakdown(isExpanded?null:bKey)} style={{ fontSize:'0.65rem', color:'var(--t-mid)', background:'none', border:'1px solid var(--t-mid)', borderRadius:'4px', padding:'0.1rem 0.4rem', cursor:'pointer', fontWeight:600, marginLeft:'auto' }}>{isExpanded?'Hide ▴':'Marking ▾'}</button>
                            </div>
                            {isExpanded && (
                              <div style={{ marginTop:'0.5rem', background:'white', borderRadius:'var(--t-r-xs)', padding:'0.7rem 0.85rem', border:'1px solid #E8EDF0' }}>
                                {(isMaths
                                  ? [{l:'Method',v:activeScores.bv,c:'#059669',rat:obs.rationale?.behaviour,tip:obs.improvementTips?.behaviour},{l:'Accuracy',v:activeScores.dv,c:'#0284C7',rat:obs.rationale?.detail,tip:obs.improvementTips?.detail},{l:'Communication',v:activeScores.wv,c:'#2E7D55',rat:obs.rationale?.writing,tip:obs.improvementTips?.writing}]
                                  : isPdhpe
                                  ? [{l:'Comparison',v:activeScores.bv,c:'#DC2626',rat:obs.rationale?.behaviour,tip:obs.improvementTips?.behaviour},{l:'Understanding',v:activeScores.dv,c:'#7C3AED',rat:obs.rationale?.detail,tip:obs.improvementTips?.detail},{l:'Communication',v:activeScores.wv,c:'#059669',rat:obs.rationale?.writing,tip:obs.improvementTips?.writing}]
                                  : [{l:'Behaviour',v:activeScores.bv,c:'#059669',rat:obs.rationale?.behaviour,tip:obs.improvementTips?.behaviour},{l:'Detail',v:activeScores.dv,c:'#0284C7',rat:obs.rationale?.detail,tip:obs.improvementTips?.detail},{l:'Writing',v:activeScores.wv,c:'#2E7D55',rat:obs.rationale?.writing,tip:obs.improvementTips?.writing}]
                                ).map(d => (
                                  <div key={d.l} style={{ marginBottom:'0.5rem', paddingBottom:'0.5rem', borderBottom:'1px solid #F0F0F0' }}>
                                    <div style={{ display:'flex', alignItems:'center', gap:'0.4rem', marginBottom:'0.15rem' }}>
                                      <span style={{ fontSize:'0.72rem', fontWeight:700, color:d.c }}>{d.l}: {d.v}/5</span>
                                      <div style={{ flex:1, height:'4px', background:'#F0F0F0', borderRadius:'2px', overflow:'hidden' }}><div style={{ width:`${(d.v/5)*100}%`, height:'100%', background:d.c, borderRadius:'2px' }}/></div>
                                    </div>
                                    {d.rat && <p style={{ fontSize:'0.72rem', color:'#555', margin:'0 0 0.15rem', lineHeight:1.4 }}>{d.rat}</p>}
                                    {d.tip && <p style={{ fontSize:'0.7rem', color:'#888', margin:0, fontStyle:'italic', lineHeight:1.4 }}>Next step: {d.tip}</p>}
                                  </div>
                                ))}
                                {/* Override form */}
                                <div style={{ borderTop:'1px solid #EEF0F2', paddingTop:'0.5rem' }}>
                                  {!form.open ? (
                                    <button onClick={()=>setOverrideForms(p=>({...p,[bKey]:{open:true,b:override.behaviourScore??obs.behaviour??'',d:override.detailScore??obs.detail??'',w:override.writingScore??obs.writing??'',note:override.note||'',reason:override.reasonType||''}}))} style={{ fontSize:'0.65rem', padding:'0.2rem 0.55rem', borderRadius:'4px', border:'1px solid #D1D5DB', background:'#F9FAFB', cursor:'pointer', fontWeight:600, color:'#374151' }}>
                                      {override.applied ? 'Edit Override' : 'Override Scores'}
                                    </button>
                                  ) : (
                                    <div style={{ background:'#F9FAFB', borderRadius:'var(--t-r-xs)', padding:'0.65rem 0.75rem', border:'1px solid #E5E7EB' }}>
                                      <p style={{ fontSize:'0.7rem', fontWeight:700, color:'#374151', margin:'0 0 0.4rem' }}>Override Scores</p>
                                      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:'0.4rem', marginBottom:'0.4rem' }}>
                                        {(isMaths ? [['b','Met'],['d','Acc'],['w','Com']] : isPdhpe ? [['b','Cmp'],['d','Und'],['w','Com']] : [['b','Beh'],['d','Det'],['w','Wri']]).map(([key,lbl]) => (
                                          <div key={key}>
                                            <label style={{ fontSize:'0.62rem', color:'#6B7280', display:'block', marginBottom:'0.1rem' }}>{lbl}</label>
                                            <select value={form[key]??''} onChange={e=>setOverrideForms(p=>({...p,[bKey]:{...p[bKey],[key]:e.target.value}}))} style={{ width:'100%', padding:'0.22rem 0.3rem', borderRadius:'4px', border:'1px solid #D1D5DB', fontSize:'0.75rem', background:'white' }}>
                                              <option value="">–</option>
                                              {[1,2,3,4,5].map(n=><option key={n} value={n}>{n}/5</option>)}
                                            </select>
                                          </div>
                                        ))}
                                      </div>
                                      <select value={form.reason||''} onChange={e=>setOverrideForms(p=>({...p,[bKey]:{...p[bKey],reason:e.target.value}}))} style={{ width:'100%', marginBottom:'0.35rem', padding:'0.22rem 0.3rem', borderRadius:'4px', border:'1px solid #D1D5DB', fontSize:'0.73rem', background:'white' }}>
                                        <option value="">Select reason…</option>
                                        <option value="adjusted for fairness">Adjusted for fairness</option>
                                        <option value="misinterpreted response">Misinterpreted response</option>
                                        <option value="other">Other</option>
                                      </select>
                                      <input type="text" value={form.note||''} onChange={e=>setOverrideForms(p=>({...p,[bKey]:{...p[bKey],note:e.target.value}}))} placeholder="Feedback for Taronga Staff" style={{ width:'100%', marginBottom:'0.35rem', padding:'0.25rem 0.35rem', borderRadius:'4px', border:'1px solid #D1D5DB', fontSize:'0.73rem', boxSizing:'border-box' }}/>
                                      <div style={{ display:'flex', gap:'0.35rem' }}>
                                        <button onClick={async()=>{
                                          setOverrideSaving(bKey);
                                          const result = await saveOverride(obsModal.name, b.animalId, form);
                                          setOverrideSaving(null);
                                          if(result.ok) setOverrideForms(p=>({...p,[bKey]:{...p[bKey],open:false}}));
                                        }} disabled={overrideSaving===bKey} style={{ flex:1, padding:'0.28rem', borderRadius:'4px', border:'none', background:'var(--t-mid)', color:'white', fontSize:'0.72rem', fontWeight:700, cursor:'pointer' }}>
                                          {overrideSaving===bKey?'Saving…':'Submit to Review'}
                                        </button>
                                        <button onClick={()=>setOverrideForms(p=>({...p,[bKey]:{...p[bKey],open:false}}))} style={{ padding:'0.28rem 0.5rem', borderRadius:'4px', border:'1px solid #D1D5DB', background:'white', fontSize:'0.72rem', color:'#6B7280', cursor:'pointer' }}>Cancel</button>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {(obsModal.badges||[]).filter(b=>b.observationScore||(b.observation?.trim())).length===0 && (
                    <p style={{ fontSize:'0.85rem', color:'#aaa', textAlign:'center', padding:'1rem 0' }}>No observations recorded yet.</p>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ── Conservation modal ── */}
      {conservationModal && (
        <div onClick={()=>setConservationModal(null)} style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.45)', zIndex:100, display:'flex', alignItems:'center', justifyContent:'center', padding:'1.5rem' }}>
          <div onClick={e=>e.stopPropagation()} style={{ background:'white', borderRadius:'18px', width:'100%', maxWidth:'480px', boxShadow:'0 24px 60px rgba(0,0,0,0.25)' }}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'1.2rem 1.4rem 0.8rem', borderBottom:'1px solid #F0EDE8' }}>
              <div>
                <h3 style={{ fontSize:'1.1rem', fontWeight:700, color:'var(--t-deep)', margin:0 }}>Conservation Statement</h3>
                <p style={{ fontSize:'0.78rem', color:'#888', margin:'0.15rem 0 0' }}>{conservationModal.name}</p>
              </div>
              <button onClick={()=>setConservationModal(null)} style={{ background:'none', border:'none', fontSize:'1.4rem', color:'#aaa', cursor:'pointer', lineHeight:1, padding:'0.2rem 0.4rem' }}>×</button>
            </div>
            <div style={{ padding:'1.25rem 1.4rem 1.5rem' }}>
              <p style={{ fontSize:'0.92rem', color:'#333', lineHeight:1.65, margin:0 }}>{conservationModal.text}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
