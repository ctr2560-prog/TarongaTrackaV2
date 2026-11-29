import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  collection, doc, getDoc, getDocs, updateDoc, setDoc, query, where,
  orderBy, limit, writeBatch, serverTimestamp, deleteField, onSnapshot, increment,
} from 'firebase/firestore';
import { db, storage, auth } from '../firebase';
import { EmailAuthProvider, reauthenticateWithCredential } from 'firebase/auth';
import { findMediaPath } from '../utils/mediaProbe';
import { isTarongaStaff } from '../constants/tarongaStaff';
import { SignedImage } from '../components/SignedMedia';
import { mintMediaUrl } from '../utils/useSignedMedia';
import { useApp } from '../context/AppContext';
import { ZOOSNOOZ_ANIMALS } from '../data/zoosnoozAnimals';
import { ZOOYARD_ANIMALS } from '../data/zooyardAnimals';
import { EVOLVE_CHAPTERS, EVOLVE_STORY_ORDER } from '../data/evolveAnimals';
import { WD_STOPS } from '../modes/wildest-dreams/content';
import { openEvolveCertificates } from '../utils/evolveCertificates';
import { evolveSouvenirLink, wildestDreamsSouvenirLink } from '../utils/evolveSouvenir';
import { getCurrentQuestionTexts, studentQuizPercent, legacyStoragePath,
         preTestPercent, averagePreTestPercent, averageQuizPercent, preTestConcepts } from '../utils/helpers';
import DeviceBookingCalendar, { DEVICE_CAPACITY } from '../components/DeviceBookingCalendar';

// ⚠️⚠️ THE SHELL OF THE STAFF PORTAL, AS ONE STYLESHEET (2026-11-19). Everything else in this
//    file is still inline styles — 660 of them, 53 colour literals — and the tab contents are a
//    separate job. This covers the frame: the header, the tab bar and the page.
// 🚫 Do not add a colour literal below. Add a token, or the drift starts again one rule at a
//    time, which is exactly how this file reached 53 greens.
// ⚠️ Flat and white, per Cameron's standing rule for the education apps: no gradient header, no
//    glow, no lift on hover. The old header was a three-stop green gradient.
const AD_CSS = `
.ad-root {
  --ad-bg: #F4F6F2;
  --ad-card: #fff;
  --ad-line: #E2E6DF;
  --ad-ink: #0A2F1F;
  --ad-muted: #6B736D;
  --ad-faint: #9AA39C;
  --ad-accent: #1A5238;
  --ad-hover: #F1F5F1;
  --ad-danger: #B91C1C;
  /* Cameron's call, 2026-11-19: the portal keeps its forest green header. Flat, not the old
     three-stop gradient — same colour, one less effect. */
  --ad-head: #0A2F1F;
  --ad-head-line: rgba(255,255,255,0.08);
  --ad-head-ink: #fff;
  --ad-head-sub: rgba(255,255,255,0.58);
  --ad-head-faint: rgba(255,255,255,0.4);
  position: fixed; inset: 0; display: flex; flex-direction: column;
  background: var(--ad-bg); color: var(--ad-ink);
}
.ad-top {
  flex-shrink: 0; background: var(--ad-head); border-bottom: 1px solid var(--ad-head-line);
  padding: 0.8rem 1.5rem; display: flex; align-items: center; justify-content: space-between;
  gap: 0.9rem; flex-wrap: wrap;
}
.ad-brand { display: flex; align-items: center; gap: 0.8rem; min-width: 0; }
/* ⚠️⚠️ images/logo.png IS WHITE ON TRANSPARENCY. It reads on this green header and vanishes
   completely on a light one — which it did, for the hour this header was white. 🚫 Never put a
   bare <img src="logo.png"> on a light surface: use images/tracka-logo-green.png, or give it a
   dark tile. */
.ad-mark { display: flex; align-items: center; flex-shrink: 0; }
.ad-mark img { height: 34px; width: auto; display: block; }
/* ⚠️ Both lines carry an explicit colour. The title inherits a white one from the old dark
   header otherwise, and renders invisible on the new one. */
.ad-brand h1 { font-size: 1.1rem; line-height: 1.15; letter-spacing: 0.03em; color: var(--ad-head-ink); margin: 0; }
.ad-brand p  { font-size: 0.72rem; color: var(--ad-head-sub); margin: 0.1rem 0 0; }
.ad-who { font-size: 0.74rem; color: var(--ad-head-faint); }
.ad-out {
  background: rgba(255,255,255,0.1); border: 1px solid rgba(255,255,255,0.2);
  color: rgba(255,255,255,0.9); padding: 0.4rem 0.85rem; border-radius: 8px; cursor: pointer;
  font-size: 0.78rem; font-weight: 600; font-family: inherit;
}
.ad-out:hover { background: rgba(255,255,255,0.18); color: #fff; }
.ad-tabs {
  flex-shrink: 0; background: var(--ad-card); border-bottom: 1px solid var(--ad-line);
  padding: 0 1.5rem;
}
.ad-tabs-in { max-width: 1080px; margin: 0 auto; display: flex; gap: 0.1rem; overflow-x: auto; }
.ad-tab {
  padding: 0.75rem 0.95rem; background: none; border: none; cursor: pointer;
  border-bottom: 2px solid transparent; white-space: nowrap; font-family: inherit;
  font-size: 0.85rem; font-weight: 500; color: var(--ad-muted);
}
.ad-tab:hover { color: var(--ad-ink); }
.ad-tab.is-on { color: var(--ad-ink); font-weight: 700; border-bottom-color: var(--ad-accent); }
/* The Control Room empties classes and revokes links. It reads as the same kind of thing as
   Overview until the moment it is not, so it is marked in the one place a tab bar can. */
.ad-tab.is-danger.is-on { color: var(--ad-danger); border-bottom-color: var(--ad-danger); }
.ad-page { flex: 1; min-height: 0; overflow-y: auto; padding: 1.4rem 1.5rem 3rem; }

/* ── Panels ──────────────────────────────────────────────────────────────────────────────
   ⚠️⚠️ ONE CARD AND ONE HEADING. Analytics had TWO of each — white cards with a 1rem heading
   for the top six sections and grey cards with a small uppercase heading for the bottom three
   — so the page read as two half-finished pages rather than one.
   ⚠️ ad-sub is the line that says what a section tells you, and it goes UNDER THE HEADING.
   Those lines existed already: italic, centred, in grey, at the FOOT of the panel, where they
   read as a disclaimer rather than as the thing that makes the chart legible.
   🚫 Do not re-state a panel's own title in its sub-line. */
.ad-panel {
  background: var(--ad-card); border: 1px solid var(--ad-line); border-radius: 12px;
  padding: 1.25rem;
}
.ad-panel > h3 {
  font-size: 1rem; font-weight: 700; color: var(--ad-ink); margin: 0;
  letter-spacing: -0.005em;
}
.ad-sub { font-size: 0.78rem; color: var(--ad-muted); margin: 0.25rem 0 1rem; line-height: 1.5; }
.ad-panel > h3:last-child { margin-bottom: 0; }
.ad-note { font-size: 0.72rem; color: var(--ad-faint); margin: 0.85rem 0 0; line-height: 1.5; }
.ad-cols { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; align-items: start; }
@media (max-width: 760px) { .ad-cols { grid-template-columns: 1fr; } }
.ad-colhead {
  font-size: 0.68rem; font-weight: 700; color: var(--ad-faint); text-transform: uppercase;
  letter-spacing: 0.08em; margin: 0 0 0.7rem;
}
.ad-page-in { max-width: 1080px; margin: 0 auto; }
@media (max-width: 640px) {
  .ad-top { padding: 0.7rem 1rem; }
  .ad-tabs { padding: 0 1rem; }
  .ad-page { padding: 1.1rem 1rem 2.5rem; }
}
`;

function generateCode() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let c = '';
  for (let i = 0; i < 6; i++) c += chars.charAt(Math.floor(Math.random() * chars.length));
  return c;
}

// ─── Programme names ─────────────────────────────────────────────────────────
// ⚠️ DISPLAY LABELS ONLY. The keys are what the rest of the app and every stored document
// already use, so they are NOT renamed. A class in Firestore carries sessionType 'zoosnooz',
// 'zooyard', 'evolve', 'wildest-dreams' or 'standard' — and 'standard' is the zoo visit, which is
// why this view key is still 'daily'. Classes created before the dashboard redesign have NO
// sessionType field at all, so anything reading it must treat absent and 'standard' alike.
// Renaming a key would orphan every class ever created.
//
// The zoo-visit programme was called "Daily" until 2026-10-17 and is now Tracka Trek. It is
// defined in this one place so the next rename is one line, not a hunt through the file.
const VIEW_LABEL = {
  total:    'Total',
  daily:    'Tracka Trek',
  zoosnooz: 'ZooSnooz',
  evolve:   'Evolve',
  dubbo:    'Taronga Dubbo',
  school:   'ZooYard',
  wildest:  'Wildest Dreams',
};

// ⚠️ Every sessionType that is NOT the zoo visit. The Tracka Trek view subtracts these from the
// whole set, so a programme missing from here is counted as a zoo visit.
const NOT_DAILY = new Set(['zoosnooz', 'zooyard', 'evolve', 'wildest-dreams']);

// Sidebar order, with the icons the plain labels above do not carry.
const VIEW_ORDER = [
  ['total',    VIEW_LABEL.total],
  ['daily',    VIEW_LABEL.daily],
  ['zoosnooz', '🌙 ' + VIEW_LABEL.zoosnooz],
  ['evolve',   '✦ '  + VIEW_LABEL.evolve],
  ['wildest',  '🎬 ' + VIEW_LABEL.wildest],
  ['dubbo',    VIEW_LABEL.dubbo],
  ['school',   '🌱 ' + VIEW_LABEL.school],
];

// ⚠️ A stored sessionType, not a view key. This used to be an inline ternary that read
// `sessionType === 'zoosnooz' ? 'ZooSnooz' : 'Daily'`, which labelled Evolve and ZooYard
// feedback as Daily — wrong before the rename and more confidently wrong after it, so it is a
// real lookup now. 'standard' and an absent field both mean the zoo visit.
//
// ⚠️ Every programme needs an entry here. A missing one does not show up as blank, it shows up as
// Tracka Trek, which is a wrong answer that looks like a right one — that is exactly how Evolve
// and Wildest Dreams were mislabelled for months.
function sessionTypeLabel(sessionType) {
  return {
    zoosnooz:         VIEW_LABEL.zoosnooz,
    zooyard:          VIEW_LABEL.school,
    evolve:           VIEW_LABEL.evolve,
    'wildest-dreams': VIEW_LABEL.wildest,
  }[sessionType] || VIEW_LABEL.daily;
}

// ─── Tab: Analytics ──────────────────────────────────────────────────────────
const GREEN = '#2E7D55';
const AXES_DEG = [270, 30, 150];

// ── Download any student video as MP4 ────────────────────────────────────────────────────────
// ⚠️⚠️ A PHONE RECORDS WebM AND NOTHING OUTSIDE A BROWSER WILL OPEN IT. Not QuickTime, not
//    PowerPoint, not iMovie, not Premiere. Every clip from the 17 November trial had to be
//    converted by hand before anyone could watch one, which is the whole reason this exists.
//
// 🚫 STAFF ONLY. `getMp4` has no teacher branch — transcoding is minutes of CPU per call and the
//    endpoint checks the staff allowlist itself. Do not call this from a teacher screen; give
//    teachers a class-scoped branch of their own if they ever need it.
//
// ⚠️ The function returns a SIGNED URL, not the bytes. It is fetched to a blob here for the same
//    reason the Evolve download does: a cross-origin `<a download>` navigates to the file instead
//    of saving it. The bucket's CORS policy (cors.json) is what makes that fetch legal.
// ⚠️ The first call on a given file transcodes and can take a minute on a long film; every call
//    after that is served from the cached copy. Callers must show that something is happening.
const MP4_FN = 'https://australia-southeast1-tarongatracka.cloudfunctions.net/getMp4';

async function downloadAsMp4(storagePath, filename) {
  if (!storagePath) { window.alert('There is no file in Storage for that one yet.'); return; }
  const idToken = await auth.currentUser?.getIdToken();
  const res = await fetch(MP4_FN, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
    body: JSON.stringify({ path: storagePath }),
  });
  const d = await res.json().catch(() => ({}));
  if (!res.ok || !d.ok || !d.url) throw new Error(d?.error || 'That video could not be converted.');

  try {
    const r = await fetch(d.url);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const obj = URL.createObjectURL(await r.blob());
    const a = Object.assign(document.createElement('a'), { href: obj, download: filename });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(obj), 10000);
  } catch (e) {
    // The MP4 exists either way — opening it is a worse experience than saving it, not a failure.
    console.warn('[mp4] blob download blocked, opening instead:', e);
    window.open(d.url, '_blank', 'noopener');
  }
}

// One pill, so the control reads the same in both tabs. `busy` is the caller's state key.
function Mp4Button({ busy, onRun, small }) {
  return (
    <button onClick={onRun} disabled={busy} title="Convert and download as MP4 (opens in QuickTime, PowerPoint, iMovie)"
      style={{ flexShrink:0, padding: small ? '0.3rem 0.7rem' : '0.38rem 0.75rem', borderRadius:'var(--t-r-pill)',
        border:'1px solid var(--t-stone)', background:'white', color:'var(--t-deep)',
        fontSize: small ? '0.7rem' : '0.75rem', fontWeight:700, whiteSpace:'nowrap',
        cursor: busy ? 'wait' : 'pointer', opacity: busy ? 0.6 : 1 }}>
      {busy ? 'Converting…' : '⬇ MP4'}
    </button>
  );
}

const LOCATION_LABELS = { 'taronga-sydney':'Taronga Sydney', 'zoosnooz-sydney':'ZooSnooz · Sydney', 'dubbo':'Taronga Dubbo', 'school':'ZooYard · At School' };
const SUBJECT_LABELS  = { science:'Science', maths:'Mathematics', english:'English', geography:'Geography', pdhpe:'PDHPE' };

function AnalyticsTab({ classes }) {
  const [view,           setView]           = useState('total');   // total | daily | zoosnooz | evolve | dubbo | school
  const [timeFilter,     setTimeFilter]     = useState('all');     // all | today | week | month
  const [subjectFilter,  setSubjectFilter]  = useState('all');     // all | science | maths | english | geography
  const [students,       setStudents]       = useState(null);
  const [fetching,       setFetching]       = useState(false);
  const [schoolExpanded, setSchoolExpanded] = useState(false);
  const [mcqExpanded,    setMcqExpanded]    = useState({});  // key: `${subject}||${animalId}`
  const [mcqStage,       setMcqStage]       = useState({});  // key: `${subject}||${animalId}`

  // Fetch all student docs once
  useEffect(() => {
    if (!classes.length) return;
    let cancelled = false;
    (async () => {
      setFetching(true);
      const all = [];
      for (const cls of classes) {
        try {
          const snap = await getDocs(collection(db, 'classes', cls.classCode, 'students'));
          snap.docs.forEach(d => all.push({
            ...d.data(),
            _classCode: cls.classCode, _className: cls.className,
            _schoolName: cls.schoolName, _sessionType: cls.sessionType,
            _location: cls.location || null, _subject: cls.subject || null,
          }));
        } catch {}
      }
      if (!cancelled) { setStudents(all); setFetching(false); }
    })();
    return () => { cancelled = true; };
  }, [classes]);

  const viewClasses = useMemo(() => {
    let c = classes;
    // ⚠️ The Tracka Trek view is defined by EXCLUSION, so every programme that is not the zoo
    // visit has to be named here or it silently inflates Tracka Trek's numbers. Evolve was
    // invisible to every filter yet counted in Total until 2026-10-01 (no points, no marks, and
    // its subject 'life-ready' is not in the subject dropdown). Wildest Dreams was doing the same
    // thing until 2026-10-18 — it had a sessionType from the day it shipped and nothing excluded
    // it. ⚠️ Add a new programme to NOT_DAILY the moment it gets a sessionType.
    if (view === 'daily')    c = c.filter(x => !NOT_DAILY.has(x.sessionType) && x.location !== 'dubbo' && x.location !== 'school');
    else if (view === 'zoosnooz') c = c.filter(x => x.sessionType === 'zoosnooz' || x.location === 'zoosnooz-sydney');
    else if (view === 'evolve')  c = c.filter(x => x.sessionType === 'evolve');
    else if (view === 'wildest') c = c.filter(x => x.sessionType === 'wildest-dreams');
    else if (view === 'dubbo')   c = c.filter(x => x.location === 'dubbo');
    else if (view === 'school')  c = c.filter(x => x.sessionType === 'zooyard' || x.location === 'school');
    if (subjectFilter !== 'all') c = c.filter(x => x.subject === subjectFilter);
    return c;
  }, [classes, view, subjectFilter]);

  const viewStudents = useMemo(() => {
    if (!students) return [];
    let s = students;
    // ⚠️ SECOND copy of the same exclusion as viewClasses, at student level. It had the identical
    //    wildest-dreams hole. Both use NOT_DAILY now so they cannot drift apart again.
    if (view === 'daily')    s = s.filter(st => !NOT_DAILY.has(st._sessionType) && st._location !== 'dubbo' && st._location !== 'school');
    else if (view === 'zoosnooz') s = s.filter(st => st._sessionType === 'zoosnooz' || st._location === 'zoosnooz-sydney');
    else if (view === 'evolve')  s = s.filter(st => st._sessionType === 'evolve');
    else if (view === 'wildest') s = s.filter(st => st._sessionType === 'wildest-dreams');
    else if (view === 'dubbo')   s = s.filter(st => st._location === 'dubbo');
    else if (view === 'school')  s = s.filter(st => st._sessionType === 'zooyard' || st._location === 'school');
    if (subjectFilter !== 'all') s = s.filter(st => st._subject === subjectFilter);
    if (timeFilter !== 'all') {
      const cutoff = new Date();
      if (timeFilter === 'today')  cutoff.setHours(0, 0, 0, 0);
      else if (timeFilter === 'week')  cutoff.setDate(cutoff.getDate() - 7);
      else if (timeFilter === 'month') cutoff.setDate(cutoff.getDate() - 30);
      s = s.filter(st => {
        const d = st.completedAt?.toDate?.() ?? (st.completedAt ? new Date(st.completedAt) : null);
        return d && d >= cutoff;
      });
    }
    return s;
  }, [students, view, subjectFilter, timeFilter]);

  const kpi = useMemo(() => {
    const total     = viewClasses.length;
    const students  = viewClasses.reduce((s, c) => s + c.studentCount, 0);
    const completed = viewClasses.reduce((s, c) => s + c.completedCount, 0);
    const badges    = viewClasses.reduce((s, c) => s + (c.totalBadges || 0), 0);
    // Average of each STUDENT's score, matching the teacher portal's "Avg Quiz %" card.
    //
    // This used to average per-QUESTION success rates, and that runs high because a question one
    // student answered counts as much as one eight students answered. Filtered to PDHPE it read
    // 86% while the students themselves averaged 74%: seven of fourteen question slots sat at
    // 100%, and several of those were a single test student who got everything right.
    //
    // The per-question view is still the right tool for finding a bad question — it is what
    // shows giraffe at 38% — and it lives in the question breakdown, not in a headline KPI
    // sitting beside Students, Completed and Badges.
    const quizPcts = [];
    viewStudents.forEach(st => {
      // ZooSnooz and ZooYard store one quizCorrect boolean per animal rather than a
      // quizResults array, so each needs its own branch.
      if (st._sessionType === 'zoosnooz' && st.zoosnooz) {
        const attempted = ZOOSNOOZ_ANIMALS.filter(a => st.zoosnooz[a.id]?.quizCorrect !== undefined);
        if (attempted.length) {
          quizPcts.push(attempted.filter(a => st.zoosnooz[a.id].quizCorrect === true).length / attempted.length * 100);
        }
        return;
      }
      if (st.zooyard) {
        const attempted = ZOOYARD_ANIMALS.filter(a => st.zooyard[a.id]?.completed);
        if (attempted.length) {
          quizPcts.push(attempted.filter(a => st.zooyard[a.id].quizCorrect === true).length / attempted.length * 100);
        }
        return;
      }
      const results = (st.badges || []).flatMap(b =>
        (b.quizResults || []).filter(qr => !qr.missionType || qr.missionType === 'knowledge'));
      if (results.length) {
        quizPcts.push(results.filter(qr => qr.correctOnFirstAttempt === true).length / results.length * 100);
      }
    });
    const avgQuiz = quizPcts.length > 0
      ? Math.round(quizPcts.reduce((x, y) => x + y, 0) / quizPcts.length)
      : null;
    return { total, students, completed, badges, avgQuiz };
  }, [viewClasses, viewStudents]);

  const animalVisits = useMemo(() => {
    const counts = {};
    viewStudents.forEach(st => {
      const isZz = st._sessionType === 'zoosnooz' || !!(st.zzBadges?.length || st.zoosnooz);
      const isZy = st._sessionType === 'zooyard' || !!st.zooyard;
      if (isZz) {
        ZOOSNOOZ_ANIMALS.forEach(a => {
          if (st.zoosnooz?.[a.id]?.completed) counts[a.name] = (counts[a.name] || 0) + 1;
        });
      } else if (isZy) {
        ZOOYARD_ANIMALS.forEach(a => {
          if (st.zooyard?.[a.id]?.completed) counts[a.name] = (counts[a.name] || 0) + 1;
        });
      } else {
        (st.badges || []).forEach(b => { const nm = b.animal || b.animalId || 'Unknown'; counts[nm] = (counts[nm] || 0) + 1; });
      }
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 15);
  }, [viewStudents]);

  const quizBuckets = useMemo(() => {
    const b = [0, 0, 0, 0];
    viewStudents.forEach(st => {
      let p = null;
      if (st._sessionType === 'zoosnooz' && st.zoosnooz) {
        const attempted = ZOOSNOOZ_ANIMALS.filter(a => st.zoosnooz[a.id]?.quizCorrect !== undefined);
        if (attempted.length > 0) {
          const correct = attempted.filter(a => st.zoosnooz[a.id].quizCorrect === true).length;
          p = Math.round((correct / attempted.length) * 100);
        }
      } else if (st.zooyard) {
        const attempted = ZOOYARD_ANIMALS.filter(a => st.zooyard[a.id]?.completed);
        if (attempted.length > 0) {
          const correct = attempted.filter(a => st.zooyard[a.id].quizCorrect === true).length;
          p = Math.round((correct / attempted.length) * 100);
        }
      } else {
        p = st.quizPercent ?? st.quizPercentage ?? null;
      }
      if (p == null) return;
      if (p <= 25) b[0]++; else if (p <= 50) b[1]++; else if (p <= 75) b[2]++; else b[3]++;
    });
    return b;
  }, [viewStudents]);

  const obsAvgs = useMemo(() => {
    let bS = 0, dS = 0, wS = 0, n = 0;
    const add = (o) => { if (!o) return; bS += o.behaviour||0; dS += o.detail||0; wS += o.writing||0; n++; };
    viewStudents.forEach(st => {
      const isZz = st._sessionType === 'zoosnooz' || !!(st.zzBadges?.length || st.zoosnooz);
      const isZy = st._sessionType === 'zooyard' || !!st.zooyard;
      if (isZy && !isZz) {
        // ZooYard writes behaviour/detail/writing flat on zooyard.{animalId}, not under observationScore.
        ZOOYARD_ANIMALS.forEach(a => {
          const d = st.zooyard?.[a.id];
          if (d?.completed && typeof d.behaviour === 'number') add(d);
        });
      } else if (isZz) {
        if (st.zzBadges?.length) {
          // Completed session - zzBadges array written on submit
          st.zzBadges.forEach(b => add(b.observationScore));
        } else if (st.zoosnooz) {
          // Mid-session or per-badge writes - scores stored under zoosnooz[animalId]
          ZOOSNOOZ_ANIMALS.forEach(a => add(st.zoosnooz[a.id]?.observationScore));
        }
      } else {
        (st.badges || []).forEach(b => add(b.observationScore));
      }
    });
    if (!n) return null;
    return {
      behaviour: Math.min(100, Math.round(bS / n * 20)),
      detail:    Math.min(100, Math.round(dS / n * 20)),
      writing:   Math.min(100, Math.round(wS / n * 20)),
    };
  }, [viewStudents]);

  const hardestQuestions = useMemo(() => {
    const qMap = {};
    viewStudents.forEach(st => {
      (st.badges || []).forEach(b => {
        const q = b.quizQuestion || b.question || null; if (!q) return;
        const key = `${b.animalId}||${q}`;
        if (!qMap[key]) qMap[key] = { animal: b.animal || b.animalId || '', question: q, attempts: 0, firstCorrect: 0 };
        qMap[key].attempts++;
        if (b.quizFirstAttempt === true) qMap[key].firstCorrect++;
      });
    });
    return Object.values(qMap)
      .filter(q => q.attempts > 0)
      .map(q => ({ ...q, successRate: Math.round((q.firstCorrect / q.attempts) * 100) }))
      .sort((a, b) => a.successRate - b.successRate)
      .slice(0, 5);
  }, [viewStudents]);

  const schoolPerf = useMemo(() => {
    const schools = {};
    viewClasses.forEach(cls => {
      const s = cls.schoolName || 'Unknown';
      if (!schools[s]) schools[s] = { name: s, classes: 0, students: 0, quizPcts: [], obsSum: 0, obsCount: 0 };
      schools[s].classes++;
      schools[s].students += cls.studentCount;
    });
    viewStudents.forEach(st => {
      const s = st._schoolName || 'Unknown';
      if (!schools[s]) return;
      const isZz = st._sessionType === 'zoosnooz' || !!(st.zzBadges?.length || st.zoosnooz);
      const addObs = (o) => { if (!o) return; schools[s].obsSum += ((o.behaviour||0)+(o.detail||0)+(o.writing||0))/15*100; schools[s].obsCount++; };
      if (isZz) {
        if (st.zzBadges?.length) st.zzBadges.forEach(b => addObs(b.observationScore));
        else if (st.zoosnooz) ZOOSNOOZ_ANIMALS.forEach(a => addObs(st.zoosnooz[a.id]?.observationScore));
      } else {
        // One percentage per STUDENT, not per question. See the note on kpi.avgQuiz.
        const results = [];
        (st.badges || []).forEach(b => {
          addObs(b.observationScore);
          (b.quizResults || [])
            .filter(qr => !qr.missionType || qr.missionType === 'knowledge')
            .forEach(qr => results.push(qr));
        });
        if (results.length) {
          schools[s].quizPcts.push(results.filter(qr => qr.correctOnFirstAttempt === true).length / results.length * 100);
        }
      }
    });
    return Object.values(schools).map(s => {
      const p = s.quizPcts;
      return {
        ...s,
        quizAvg: p.length > 0 ? Math.round(p.reduce((x, y) => x + y, 0) / p.length) : null,
        obsAvg:  s.obsCount  > 0 ? Math.round(s.obsSum / s.obsCount) : null,
      };
    }).sort((a, b) => (b.quizAvg ?? -1) - (a.quizAvg ?? -1));
  }, [viewClasses, viewStudents]);

  const conStatements = useMemo(() => {
    return viewStudents
      .filter(st => st.conservationStatement)
      .map(st => {
        const ts = st.completedAt?.toDate?.() ?? (st.completedAt ? new Date(st.completedAt) : null);
        return { name: st.name || 'Student', classCode: st._classCode, statement: st.conservationStatement, ts };
      })
      .sort((a, b) => (b.ts ?? 0) - (a.ts ?? 0))
      .slice(0, 25);
  }, [viewStudents]);

  const byStage = useMemo(() => {
    const map = {};
    viewClasses.forEach(c => {
      const s = c.stage ?? 'Unknown';
      if (!map[s]) map[s] = { count: 0, students: 0, quizSum: 0, quizCount: 0 };
      map[s].count++; map[s].students += c.studentCount || 0;
      if (c.quizAverage != null && c.completedCount > 0) { map[s].quizSum += c.quizAverage * c.completedCount; map[s].quizCount += c.completedCount; }
    });
    return map;
  }, [viewClasses]);

  const mcqAnalysis = useMemo(() => {
    if (!students || view === 'zoosnooz') return null;
    const classStageMap = {};
    classes.forEach(c => { classStageMap[c.classCode] = c.stage ?? 'Unknown'; });
    const data = {};
    const subjectStageStudents = {};
    viewStudents.forEach(st => {
      if (st._sessionType === 'zoosnooz' || st._location === 'zoosnooz-sydney') return;
      const subject = st._subject || 'unknown';
      const stage   = classStageMap[st._classCode] ?? 'Unknown';
      const sKey    = `${st._classCode}||${st.name || 'anon'}`;
      if (!subjectStageStudents[subject]) subjectStageStudents[subject] = {};
      if (!subjectStageStudents[subject][stage]) subjectStageStudents[subject][stage] = new Set();
      subjectStageStudents[subject][stage].add(sKey);
      const seenAnimals = new Set();
      (st.badges || []).forEach(badge => {
        const animalId   = badge.animalId || (badge.animal || '').toLowerCase().replace(/\s+/g, '-') || 'unknown';
        const animalName = badge.animal || badge.animalId || 'Unknown';
        const dedupKey   = `${animalId}||${stage}`;
        if (seenAnimals.has(dedupKey)) return;
        seenAnimals.add(dedupKey);
        let qrs = [];
        if (badge.quizResults?.length) {
          qrs = badge.quizResults.filter(qr => !qr.missionType || qr.missionType === 'knowledge');
        } else if (badge.quizQuestion || badge.question) {
          qrs = [{ question: badge.quizQuestion || badge.question, correctOnFirstAttempt: badge.quizFirstAttempt === true }];
        }
        if (!qrs.length) return;
        if (!data[subject])                           data[subject] = {};
        if (!data[subject][animalId])                 data[subject][animalId] = { animalName, stages: {} };
        if (!data[subject][animalId].stages[stage])   data[subject][animalId].stages[stage] = { studentsWithBadge: new Set(), qMap: {} };
        const sd = data[subject][animalId].stages[stage];
        sd.studentsWithBadge.add(sKey);
        qrs.forEach((qr) => {
          const qtext = qr.question || 'Unknown Question';
          if (!sd.qMap[qtext]) sd.qMap[qtext] = { text: qtext, correct: 0, incorrect: 0 };
          if (qr.correctOnFirstAttempt) sd.qMap[qtext].correct++;
          else sd.qMap[qtext].incorrect++;
        });
      });
    });
    // Convert qMap → questions array with isOld flag; current questions first
    Object.entries(data).forEach(([subject, animalMap]) => {
      Object.entries(animalMap).forEach(([animalId, animalData]) => {
        const currentTexts = getCurrentQuestionTexts(animalId, subject);
        Object.values(animalData.stages).forEach(sd => {
          sd.questions = Object.values(sd.qMap).map(q => ({
            ...q,
            isOld: !currentTexts.has(q.text),
          })).sort((a, b) => (a.isOld ? 1 : 0) - (b.isOld ? 1 : 0));
        });
      });
    });
    return { data, subjectStageStudents };
  }, [viewStudents, view, students, classes]);

  const exportCSV = () => {
    const rows = [['Student Name','Class','School','Session Type','Quiz %','Badges','Completed']];
    viewStudents.forEach(st => rows.push([
      st.name || '', st._className || st._classCode || '', st._schoolName || '',
      st._sessionType || '', st.quizPercent ?? st.quizPercentage ?? '',
      (st.badges || []).length, st.completed ? 'Yes' : 'No',
    ]));
    const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g,'""')}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type:'text/csv' }));
    const a = Object.assign(document.createElement('a'), { href:url, download:`taronga-analytics-${view}-${timeFilter}.csv` });
    document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url);
  };

  // Radar chart helpers
  const CX = 200, CY = 155, R = 100;
  const radarPt = (val, deg) => { const rad = deg * Math.PI / 180; const v = val / 100; return [CX + R*v*Math.cos(rad), CY + R*v*Math.sin(rad)]; };
  const gridPts = (level) => AXES_DEG.map(deg => { const rad = deg * Math.PI / 180; return `${CX + R*level*Math.cos(rad)},${CY + R*level*Math.sin(rad)}`; }).join(' ');
  const radarPts = obsAvgs ? AXES_DEG.map((deg, i) => radarPt([obsAvgs.behaviour, obsAvgs.detail, obsAvgs.writing][i], deg)) : null;

  if (!classes.length) return <div style={{ padding:'3rem', textAlign:'center', color:'var(--t-ash)' }}>No data yet.</div>;

  const totalStudentsAll = viewClasses.reduce((s, c) => s + c.studentCount, 0);
  const maxVisit  = animalVisits[0]?.[1] || 1;
  const maxBucket = Math.max(...quizBuckets, 1);
  const viewLabel = VIEW_LABEL[view] || 'Total';

  return (
    <div style={{ display:'flex', gap:'1.5rem', alignItems:'flex-start' }}>

      {/* VIEW sidebar */}
      <div style={{ width:155, flexShrink:0, background:'var(--t-chalk)', borderRadius:'var(--t-r-md)', padding:'1rem', border:'1px solid var(--t-stone)' }}>
        <div style={{ fontSize:'0.62rem', fontWeight:700, color:'var(--t-ash)', textTransform:'uppercase', letterSpacing:'0.1em', marginBottom:'0.6rem' }}>VIEW</div>
        {VIEW_ORDER.map(([val,label]) => (
          <button key={val} onClick={() => setView(val)}
            style={{ display:'block', width:'100%', textAlign:'left', padding:'0.5rem 0.75rem', marginBottom:'0.2rem', borderRadius:'var(--t-r-sm)', border:'none', background: view===val ? GREEN : 'transparent', color: view===val ? 'white' : 'var(--t-slate)', fontWeight: view===val ? 700 : 500, cursor:'pointer', fontSize:'0.82rem', fontFamily:'inherit' }}>
            {label}
          </button>
        ))}
      </div>

      {/* Main content */}
      <div style={{ flex:1, display:'flex', flexDirection:'column', gap:'1.5rem', minWidth:0 }}>

        {/* Header row */}
        <div style={{ display:'flex', alignItems:'center', flexWrap:'wrap', gap:'0.75rem' }}>
          <h2 style={{ fontSize:'1.15rem', fontWeight:700, margin:0, color:'var(--t-deep)' }}>
            {viewLabel} Analytics
            <span style={{ background:'var(--t-foam)', border:'1px solid var(--t-mist)', borderRadius:999, fontSize:'0.65rem', fontWeight:600, padding:'0.15rem 0.6rem', marginLeft:'0.6rem', color:'var(--t-slate)', verticalAlign:'middle' }}>
              {{ total:'All Sessions', daily:'Standard Sessions', zoosnooz:'Night Sessions', evolve:'Stage 6 Twilight', dubbo:'Dubbo (Coming Soon)', school:'School (Coming Soon)' }[view] || 'All Sessions'}
            </span>
          </h2>
          <div style={{ flex:1 }} />
          <select value={subjectFilter} onChange={e => setSubjectFilter(e.target.value)}
            style={{ padding:'0.45rem 0.75rem', borderRadius:'var(--t-r-sm)', border:'1.5px solid var(--t-stone)', fontSize:'0.82rem', fontFamily:'inherit', background:'white', color:'var(--t-deep)', cursor:'pointer' }}>
            <option value="all">All Subjects</option>
            <option value="science">Science</option>
            <option value="maths">Mathematics</option>
            <option value="english">English</option>
            <option value="geography">Geography</option>
            <option value="pdhpe">PDHPE</option>
            <option value="ngara-nura">Ngara Nura</option>
          </select>
          <select value={timeFilter} onChange={e => setTimeFilter(e.target.value)}
            style={{ padding:'0.45rem 0.75rem', borderRadius:'var(--t-r-sm)', border:'1.5px solid var(--t-stone)', fontSize:'0.82rem', fontFamily:'inherit', background:'white', color:'var(--t-deep)', cursor:'pointer' }}>
            <option value="all">All Time</option>
            <option value="today">Today</option>
            <option value="week">This Week</option>
            <option value="month">This Month</option>
          </select>
          <button onClick={exportCSV}
            style={{ background:GREEN, color:'white', border:'none', padding:'0.5rem 1.1rem', borderRadius:'var(--t-r-sm)', fontWeight:700, fontSize:'0.8rem', cursor:'pointer' }}>
            Export Analytics CSV
          </button>
        </div>

        {/* KPI cards */}
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(150px,1fr))', gap:'0.65rem' }}>
          {[
            ['Classes',    kpi.total,     null],
            ['Groups/Students', kpi.students, null],
            ['Submitted',  kpi.completed, `${kpi.students?Math.round(kpi.completed/kpi.students*100):0}% completion`],
            ['Badges',     kpi.badges,    null],
            ['Avg Quiz',   kpi.avgQuiz!=null?`${kpi.avgQuiz}%`:' - ', null],
          ].map(([label, value, sub]) => (
            <div key={label} style={{ background:'var(--t-chalk)', borderRadius:'var(--t-r-md)', padding:'1rem', border:'1px solid var(--t-stone)', textAlign:'center' }}>
              <div style={{ fontSize:'1.8rem', fontWeight:800, color:'var(--t-deep)', lineHeight:1 }}>{value}</div>
              {/* 150px min keeps "GROUPS/STUDENTS" on one line at 0.62rem — spacing the slash
                  made it wrap to a dangling "GROUPS /". lineHeight/balance are there for any
                  future label that does wrap. */}
              <div style={{ fontSize:'0.62rem', fontWeight:700, color:'var(--t-ash)', textTransform:'uppercase', letterSpacing:'0.06em', marginTop:'0.25rem', lineHeight:1.3, textWrap:'balance' }}>{label}</div>
              {sub && <div style={{ fontSize:'0.65rem', color:'var(--t-slate)', marginTop:'0.1rem' }}>{sub}</div>}
            </div>
          ))}
        </div>

        {/* Loading indicator */}
        {fetching && (
          <div style={{ textAlign:'center', padding:'2rem', color:'var(--t-slate)' }}>
            <div style={{ width:32, height:32, border:'3px solid var(--t-mist)', borderTop:`3px solid ${GREEN}`, borderRadius:'50%', animation:'spin 0.8s linear infinite', margin:'0 auto 0.75rem' }} />
            Loading detailed analytics…
          </div>
        )}

        {students && (<>

          {/* ── Before and after ──────────────────────────────────────────────────────────
              ⚠️ Only Tracka Trek sits a pre-test, so this panel is ABSENT rather than empty
              for the other programmes — it keys off whether any filtered student has one,
              which means a ZooSnooz or Evolve view simply never shows it.
              ⚠️ The two figures are DIFFERENT TESTS. The pre-test is five deliberately hard
              abstract questions; the zoo figure is the MCQs at the enclosures, written to be
              answerable there. 🚫 Never rank schools or classes on the gap between them. */}
          {(() => {
            const sat = students.filter(st => preTestPercent(st) !== null);
            if (!sat.length) return null;
            const before = averagePreTestPercent(students);
            const atZoo  = averageQuizPercent(students);
            const delta  = before !== null && atZoo !== null ? atZoo - before : null;
            const classes_ = new Set(sat.map(st => st._classCode)).size;
            const weak = preTestConcepts(students).slice(0, 5);
            const bySubject = {};
            sat.forEach(st => {
              const k = st._subject || 'none';
              (bySubject[k] = bySubject[k] || []).push(st);
            });
            return (
              <div className="ad-panel">
                <h3>Before and after</h3>
                <p className="ad-sub">
                  The five concept questions sat before the visit, against the questions answered at the
                  animals. Different tests — the pre-test is deliberately harder — so the movement is a
                  direction, not a mark. {sat.length} students across {classes_} class{classes_ === 1 ? '' : 'es'}.
                </p>
                <div style={{ display:'flex', alignItems:'center', gap:'1.2rem', flexWrap:'wrap', marginBottom:'1rem' }}>
                  <div><div style={{ fontSize:'2rem', fontWeight:800, lineHeight:1 }}>{before ?? '–'}%</div>
                    <div className="ad-colhead" style={{ margin:'0.3rem 0 0' }}>Before, on the concepts</div></div>
                  <div style={{ fontSize:'1.4rem', color:'var(--ad-faint)' }}>&rarr;</div>
                  <div><div style={{ fontSize:'2rem', fontWeight:800, lineHeight:1 }}>{atZoo ?? '–'}%</div>
                    <div className="ad-colhead" style={{ margin:'0.3rem 0 0' }}>At the animals</div></div>
                  {delta !== null && (
                    <div style={{ marginLeft:'auto', fontSize:'1.05rem', fontWeight:800, color: delta >= 0 ? '#166534' : '#B91C1C' }}>
                      {delta >= 0 ? '+' : ''}{delta} points
                    </div>
                  )}
                </div>
                <div className="ad-cols">
                  <div>
                    <div className="ad-colhead">By subject</div>
                    {Object.entries(bySubject).sort().map(([subj, list]) => {
                      const b = averagePreTestPercent(list), z = averageQuizPercent(list);
                      return (
                        <div key={subj} style={{ display:'flex', justifyContent:'space-between', fontSize:'0.8rem', padding:'0.3rem 0', borderBottom:'1px solid var(--ad-line)' }}>
                          <span style={{ fontWeight:600, textTransform:'capitalize' }}>{SUBJECT_LABELS[subj] || subj}</span>
                          <span style={{ color:'var(--ad-muted)' }}>{b ?? '–'}% &rarr; {z ?? '–'}% <span style={{ color:'var(--ad-faint)' }}>({list.length})</span></span>
                        </div>
                      );
                    })}
                  </div>
                  <div>
                    <div className="ad-colhead">Weakest concepts before the visit</div>
                    {weak.map(w => (
                      <div key={w.concept} style={{ display:'flex', alignItems:'center', gap:'0.6rem', marginBottom:'0.45rem' }}>
                        <span style={{ width:150, fontSize:'0.78rem', textTransform:'capitalize' }}>{w.concept}</span>
                        <span style={{ flex:1, height:8, background:'var(--ad-hover)', borderRadius:4, overflow:'hidden' }}>
                          <span style={{ display:'block', height:'100%', width:`${w.pct}%`, background:'#1A5238' }} />
                        </span>
                        <span style={{ width:38, textAlign:'right', fontSize:'0.75rem', fontWeight:700 }}>{w.pct}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Most Visited Animals */}
          {animalVisits.length > 0 && (
            <div className="ad-panel">
              <h3>Most Visited Animals</h3>
              <p className="ad-sub">Which enclosures classes actually reach, counted from submitted work.</p>
              <div style={{ display:'flex', flexDirection:'column', gap:'0.4rem' }}>
                {animalVisits.map(([name, count]) => (
                  <div key={name} style={{ display:'flex', alignItems:'center', gap:'0.75rem' }}>
                    <div style={{ width:160, fontSize:'0.78rem', color:'var(--t-deep)', fontWeight:500, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap', flexShrink:0 }}>{name}</div>
                    <div style={{ flex:1, height:20, background:'var(--t-foam)', borderRadius:4, overflow:'hidden' }}>
                      <div style={{ height:'100%', width:`${(count/maxVisit)*100}%`, background:GREEN, borderRadius:4 }} />
                    </div>
                    <div style={{ width:28, fontSize:'0.78rem', fontWeight:700, color:'var(--t-deep)', textAlign:'right', flexShrink:0 }}>{count}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Quiz Mastery Distribution */}
          <div className="ad-panel">
            <h3>Quiz Mastery Distribution</h3>
            <p className="ad-sub">How many classes sit in each band of quiz accuracy. A pile on the left is a content problem, not a class problem.</p>
            <div style={{ display:'flex', alignItems:'flex-end', gap:'0.75rem', height:140, padding:'0 0.5rem' }}>
              {[['0–25%', quizBuckets[0]],['26–50%', quizBuckets[1]],['51–75%', quizBuckets[2]],['76–100%', quizBuckets[3]]].map(([label, count]) => (
                <div key={label} style={{ flex:1, display:'flex', flexDirection:'column', alignItems:'center', gap:'0.3rem', height:'100%', justifyContent:'flex-end' }}>
                  <div style={{ fontSize:'0.75rem', fontWeight:700, color:'var(--t-deep)' }}>{count}</div>
                  <div style={{ width:'60%', background:GREEN, borderRadius:'4px 4px 0 0', height:`${(count/maxBucket)*100}px`, minHeight: count>0?4:0, transition:'height 0.4s' }} />
                  <div style={{ fontSize:'0.72rem', color:'var(--t-slate)', textAlign:'center' }}>{label}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Observation Skill Breakdown */}
          {obsAvgs && (() => {
            const radarLabels =
              subjectFilter === 'maths'   ? ['Method (%)',     'Accuracy (%)',      'Communication (%)'] :
              subjectFilter === 'pdhpe'   ? ['Comparison (%)', 'Understanding (%)', 'Communication (%)'] :
              subjectFilter === 'science' ? ['Behaviour (%)',  'Detail (%)',         'Writing (%)']       :
                                           ['Vocabulary (%)', 'Explanation (%)',    'Mechanics (%)'];
            const radarDefs =
              subjectFilter === 'maths' ? [
                ['Method (%)',         'Did the student show their working and approach clearly?'],
                ['Accuracy (%)',       'Did the student include correct numbers, units, and notation?'],
                ['Communication (%)', 'How clearly did the student structure and express their mathematical thinking?'],
              ] : subjectFilter === 'pdhpe' ? [
                ['Comparison (%)',    'Did the student compare what they observed to their own lifestyle or health?'],
                ['Understanding (%)', 'Did the student demonstrate understanding of a health or PDHPE concept?'],
                ['Communication (%)', 'How clearly did the student write using correct sentences and punctuation?'],
              ] : subjectFilter === 'science' ? [
                ['Behaviour (%)',  'Did the student identify real animal behaviour (pacing, grooming, feeding)?'],
                ['Detail (%)',     'Did the student include specific evidence - colour, sound, movement, habitat features?'],
                ['Writing (%)',    'Measures sentence clarity, descriptive language, structure, and grammar.'],
              ] : [
                ['Vocabulary (%)',   'How well did the student use subject-specific and descriptive vocabulary across all KLA areas?'],
                ['Explanation (%)',  'How well did the student develop, elaborate, and explain their ideas with supporting detail?'],
                ['Mechanics (%)',    'How clearly did the student structure sentences, use capitals, and apply punctuation?'],
              ];
            return (
              <div className="ad-panel">
                <h3 style={{ fontSize:'1rem', fontWeight:700, color:'var(--t-deep)', margin:'0 0 0.75rem' }}>Writing Skill Breakdown</h3>
                <svg viewBox="0 0 400 280" style={{ width:'100%', maxWidth:420, display:'block', margin:'0 auto' }}>
                  {[0.2,0.4,0.6,0.8,1].map(lv => (
                    <polygon key={lv} points={gridPts(lv)} fill="none" stroke="#E5E7EB" strokeWidth={1} />
                  ))}
                  {[20,40,60,80].map(lv => (
                    <text key={lv} x={CX+2} y={CY - R*(lv/100) - 3} fontSize="9" fill="#9CA3AF" textAnchor="middle">{lv}</text>
                  ))}
                  {AXES_DEG.map(deg => { const rad=deg*Math.PI/180; return <line key={deg} x1={CX} y1={CY} x2={CX+R*Math.cos(rad)} y2={CY+R*Math.sin(rad)} stroke="#E5E7EB" strokeWidth={1} />; })}
                  {radarPts && (
                    <>
                      <polygon points={radarPts.map(p=>p.join(',')).join(' ')} fill={`${GREEN}22`} stroke={GREEN} strokeWidth={2} />
                      {radarPts.map((p,i) => <circle key={i} cx={p[0]} cy={p[1]} r={4} fill={GREEN} />)}
                    </>
                  )}
                  <text x={CX} y={CY-R-14} fontSize="12" fill="#374151" textAnchor="middle" fontWeight="600">{radarLabels[0]}</text>
                  <text x={CX+R*Math.cos(30*Math.PI/180)+14} y={CY+R*Math.sin(30*Math.PI/180)+14} fontSize="12" fill="#374151" textAnchor="start" fontWeight="600">{radarLabels[1]}</text>
                  <text x={CX+R*Math.cos(150*Math.PI/180)-14} y={CY+R*Math.sin(150*Math.PI/180)+14} fontSize="12" fill="#374151" textAnchor="end" fontWeight="600">{radarLabels[2]}</text>
                  {[obsAvgs.behaviour, obsAvgs.detail, obsAvgs.writing].map((v, i) => {
                    const rad=AXES_DEG[i]*Math.PI/180; const sc=0.6;
                    return <text key={i} x={CX+R*sc*Math.cos(rad)} y={CY+R*sc*Math.sin(rad)+4} fontSize="11" fill={GREEN} textAnchor="middle" fontWeight="700">{v}</text>;
                  })}
                </svg>
                <div style={{ background:'var(--t-foam)', border:'1px solid var(--t-mist)', borderRadius:'var(--t-r-sm)', padding:'0.9rem 1rem', marginTop:'0.5rem' }}>
                  <div style={{ fontSize:'0.65rem', fontWeight:800, color:'var(--t-deep)', textTransform:'uppercase', letterSpacing:'0.1em', marginBottom:'0.5rem' }}>HOW SCORES ARE CALCULATED</div>
                  {radarDefs.map(([term, def]) => (
                    <p key={term} style={{ margin:'0 0 0.4rem', fontSize:'0.78rem', color:'var(--t-slate)', lineHeight:1.55 }}>
                      <strong style={{ color:'var(--t-deep)' }}>{term}</strong> {def}
                    </p>
                  ))}
                </div>
                <p style={{ color:'var(--t-ash)', fontSize:'0.72rem', margin:'0.5rem 0 0', textAlign:'center', fontStyle:'italic' }}>
                  Average scores across all completed student writing. Scores range from 0–100.
                </p>
              </div>
            );
          })()}

          {/* Hardest Questions */}
          {hardestQuestions.length > 0 && (
            <div className="ad-panel">
              <h3>Hardest Questions</h3>
              <p className="ad-sub">Lowest first-attempt success. These are the questions to rewrite, or the signage to check.</p>
              {hardestQuestions.map((q, i) => (
                <div key={i} style={{ display:'flex', alignItems:'flex-start', gap:'1rem', padding:'0.85rem 0', borderBottom: i<hardestQuestions.length-1 ? '1px solid var(--t-mist)' : 'none' }}>
                  <div style={{ width:24, textAlign:'center', fontSize:'0.88rem', fontWeight:700, color:'var(--t-slate)', flexShrink:0 }}>{i+1}.</div>
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ fontSize:'0.62rem', fontWeight:700, color:'var(--t-ash)', textTransform:'uppercase', letterSpacing:'0.08em', marginBottom:'0.2rem' }}>{q.animal}</div>
                    <div style={{ fontSize:'0.88rem', color:'var(--t-deep)', fontWeight:500 }}>{q.question}</div>
                    <div style={{ fontSize:'0.72rem', color:'var(--t-slate)', marginTop:'0.2rem' }}>{q.attempts} attempt{q.attempts!==1?'s':''}</div>
                  </div>
                  <div style={{ fontSize:'0.95rem', fontWeight:800, color: q.successRate<40?'#DC2626':q.successRate<70?'#D97706':GREEN, flexShrink:0 }}>{q.successRate}%</div>
                </div>
              ))}
            </div>
          )}

          {/* School Performance table */}
          {schoolPerf.length > 0 && (
            <div className="ad-panel">
              <h3>School Performance</h3>
              <p className="ad-sub">Ranked by average quiz score. Observation scores come from completed written work.</p>
              <div style={{ overflowX:'auto' }}>
                <table style={{ width:'100%', borderCollapse:'collapse', fontSize:'0.83rem' }}>
                  <thead>
                    <tr style={{ borderBottom:'2px solid var(--t-mist)' }}>
                      {['SCHOOL NAME','CLASSES','GROUPS / STUDENTS','QUIZ %','OBSERVATION %'].map(h => (
                        <th key={h} style={{ textAlign:h==='SCHOOL NAME'?'left':'center', padding:'0.4rem 0.6rem', fontSize:'0.62rem', fontWeight:700, color:'var(--t-ash)', textTransform:'uppercase', letterSpacing:'0.07em' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {(schoolExpanded ? schoolPerf : schoolPerf.slice(0, 4)).map((s, i) => (
                      <tr key={s.name} style={{ borderBottom:'1px solid var(--t-mist)', background:i%2===0?'transparent':'var(--t-chalk)' }}>
                        <td style={{ padding:'0.65rem 0.6rem', fontWeight:600, color:'var(--t-deep)' }}>{s.name}</td>
                        <td style={{ padding:'0.65rem 0.6rem', textAlign:'center', color:'var(--t-slate)' }}>{s.classes}</td>
                        <td style={{ padding:'0.65rem 0.6rem', textAlign:'center', color:'var(--t-slate)' }}>{s.students}</td>
                        <td style={{ padding:'0.65rem 0.6rem', textAlign:'center', fontWeight:700, color:s.quizAvg==null?'var(--t-ash)':s.quizAvg<50?'#DC2626':s.quizAvg<75?'#D97706':GREEN }}>{s.quizAvg!=null?`${s.quizAvg}%`:' - '}</td>
                        <td style={{ padding:'0.65rem 0.6rem', textAlign:'center', color:'var(--t-slate)' }}>{s.obsAvg!=null?`${s.obsAvg}%`:' - '}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {schoolPerf.length > 4 && (
                <button onClick={() => setSchoolExpanded(x => !x)}
                  style={{ display:'block', width:'100%', marginTop:'0.75rem', padding:'0.5rem', background:'var(--t-foam)', border:'1px solid var(--t-mist)', borderRadius:'var(--t-r-sm)', fontSize:'0.8rem', fontWeight:600, color:'var(--t-slate)', cursor:'pointer', textAlign:'center' }}>
                  {schoolExpanded ? '▲ Show less' : `▼ Show ${schoolPerf.length - 4} more school${schoolPerf.length - 4 !== 1 ? 's' : ''}`}
                </button>
              )}
            </div>
          )}

          {/* Conservation Statements - standard sessions only */}
          {view !== 'zoosnooz' && conStatements.length > 0 && (
            <div className="ad-panel">
              <h3>Conservation Statements</h3>
              <p style={{ color:'var(--t-slate)', fontSize:'0.78rem', margin:'0 0 0.85rem' }}>{conStatements.length} statement{conStatements.length!==1?'s':''} across all classes.</p>
              <div style={{ display:'flex', flexDirection:'column', gap:'0.4rem', maxHeight:320, overflowY:'auto' }}>
                {conStatements.map((s, i) => (
                  <div key={i} style={{ borderLeft:`3px solid ${GREEN}`, paddingLeft:'0.85rem', paddingTop:'0.3rem', paddingBottom:'0.3rem' }}>
                    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
                      <span style={{ fontWeight:600, color:'var(--t-deep)', fontSize:'0.83rem' }}>{s.name}</span>
                      <span style={{ fontSize:'0.68rem', color:'var(--t-ash)', fontFamily:'monospace' }}>{s.classCode}</span>
                    </div>
                    <p style={{ margin:'0.15rem 0 0', color:'var(--t-slate)', fontSize:'0.8rem', lineHeight:1.5 }}>"{s.statement}"</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* MCQ Analysis per Subject */}
          {view !== 'zoosnooz' && mcqAnalysis && (() => {
            const { data, subjectStageStudents } = mcqAnalysis;
            const subjectOrder = subjectFilter !== 'all'
              ? [subjectFilter]
              : Object.keys(data).sort((a, b) => (SUBJECT_LABELS[a] || a).localeCompare(SUBJECT_LABELS[b] || b));
            const hasData = subjectOrder.some(sub => data[sub] && Object.keys(data[sub]).length);
            const fmtAnimal = id => id.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
            return (
              <div className="ad-panel">
                <h3>MCQ Question Analysis</h3>
                <p style={{ color:'var(--t-slate)', fontSize:'0.78rem', margin:'0 0 1rem' }}>Per subject — select an animal to see question results by stage.</p>
                {!hasData && (
                  <p style={{ color:'var(--t-ash)', fontSize:'0.82rem', fontStyle:'italic' }}>No per-question quiz data found for this view. Data appears once students complete sessions with individual question tracking.</p>
                )}
                {subjectOrder.map(subject => {
                  if (!data[subject]) return null;
                  const animalEntries = Object.entries(data[subject]).sort(([a],[b]) => fmtAnimal(a).localeCompare(fmtAnimal(b)));
                  if (!animalEntries.length) return null;
                  return (
                    <div key={subject} style={{ marginBottom: subjectOrder.length > 1 ? '1.5rem' : 0 }}>
                      {subjectOrder.length > 1 && (
                        <div style={{ fontSize:'0.68rem', fontWeight:800, color:'var(--t-ash)', textTransform:'uppercase', letterSpacing:'0.1em', marginBottom:'0.65rem', borderBottom:'1px solid var(--t-mist)', paddingBottom:'0.4rem' }}>
                          {SUBJECT_LABELS[subject] || subject}
                        </div>
                      )}
                      <div style={{ display:'flex', flexDirection:'column', gap:'0.6rem' }}>
                        {animalEntries.map(([animalId, animalData]) => {
                          const cardKey  = `${subject}||${animalId}`;
                          const expanded = !!mcqExpanded[cardKey];
                          const stages   = Object.keys(animalData.stages).sort((a,b) => String(a).localeCompare(String(b)));
                          const selStage = mcqStage[cardKey] || stages[0] || '';
                          const sd       = animalData.stages[selStage];
                          const stageTotalStudents = subjectStageStudents[subject]?.[selStage]?.size || 0;
                          return (
                            <div key={animalId} style={{ border:'1px solid var(--t-mist)', borderRadius:'var(--t-r-sm)', overflow:'hidden' }}>
                              <button
                                onClick={() => setMcqExpanded(prev => ({ ...prev, [cardKey]: !prev[cardKey] }))}
                                style={{ width:'100%', display:'flex', alignItems:'center', padding:'0.75rem 1rem', background: expanded ? 'var(--t-foam)' : 'var(--t-chalk)', border:'none', cursor:'pointer', textAlign:'left', gap:'0.75rem' }}>
                                <div style={{ display:'flex', alignItems:'center', gap:'0.6rem', flexShrink:0 }}>
                                  <span style={{ fontSize:'0.92rem', fontWeight:700, color:'var(--t-deep)' }}>{fmtAnimal(animalId)}</span>
                                  <span style={{ fontSize:'0.72rem', color:'var(--t-ash)', fontWeight:400 }}>
                                    {(() => {
                                      const total = Object.values(animalData.stages).reduce((sum, s) => sum + s.studentsWithBadge.size, 0);
                                      return `${total} badge${total !== 1 ? 's' : ''} earned`;
                                    })()}
                                  </span>
                                </div>
                                {stages.length > 1 && (() => {
                                  let totalCorrect = 0, totalIncorrect = 0;
                                  stages.forEach(st => {
                                    (animalData.stages[st].questions || []).forEach(q => {
                                      totalCorrect   += q.correct;
                                      totalIncorrect += q.incorrect;
                                    });
                                  });
                                  const totalAttempts = totalCorrect + totalIncorrect;
                                  const cPct = totalAttempts > 0 ? Math.round(totalCorrect   / totalAttempts * 100) : 0;
                                  const iPct = totalAttempts > 0 ? Math.round(totalIncorrect / totalAttempts * 100) : 0;
                                  const rPct = Math.max(0, 100 - cPct - iPct);
                                  return (
                                    <div style={{ flex:1, display:'flex', borderRadius:'3px', overflow:'hidden', height:'7px' }}>
                                      {cPct > 0 && <div style={{ width:`${cPct}%`, background:'#22C55E' }} />}
                                      {iPct > 0 && <div style={{ width:`${iPct}%`, background:'#EF4444' }} />}
                                      {rPct > 0 && <div style={{ width:`${rPct}%`, background:'#D1D5DB' }} />}
                                    </div>
                                  );
                                })()}
                                <span style={{ fontSize:'0.78rem', color:'var(--t-mid)', fontWeight:600, flexShrink:0 }}>{expanded ? '▲ Hide' : '▼ Show'}</span>
                              </button>
                              {expanded && (
                                <div style={{ padding:'1rem', borderTop:'1px solid var(--t-mist)' }}>
                                  {stages.length > 1 && (
                                    <div style={{ display:'flex', gap:'0.4rem', flexWrap:'wrap', marginBottom:'1rem' }}>
                                      <span style={{ fontSize:'0.72rem', fontWeight:600, color:'var(--t-slate)', alignSelf:'center', marginRight:'0.25rem' }}>Stage:</span>
                                      {stages.map(s => (
                                        <button key={s}
                                          onClick={() => setMcqStage(prev => ({ ...prev, [cardKey]: s }))}
                                          style={{ padding:'0.25rem 0.7rem', borderRadius:'var(--t-r-pill)', border:`1.5px solid ${selStage===s ? 'var(--t-mid)' : 'var(--t-mist)'}`, background: selStage===s ? 'var(--t-mid)' : 'white', color: selStage===s ? 'white' : 'var(--t-slate)', fontSize:'0.78rem', fontWeight:600, cursor:'pointer' }}>
                                          {s}
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                  {sd ? (
                                    <div style={{ display:'flex', flexDirection:'column', gap:'0.75rem' }}>
                                      {sd.questions.filter(q => q.correct + q.incorrect > 0).map((q, qi) => {
                                        const total        = q.correct + q.incorrect;
                                        const correctPct   = total > 0 ? Math.round((q.correct   / total) * 100) : 0;
                                        const incorrectPct = total > 0 ? Math.round((q.incorrect / total) * 100) : 0;
                                        return (
                                          <div key={qi} style={{ opacity: q.isOld ? 0.8 : 1 }}>
                                            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:'0.3rem', gap:'0.5rem' }}>
                                              <div style={{ display:'flex', alignItems:'center', gap:'0.4rem', flex:1, flexWrap:'wrap' }}>
                                                <span style={{ fontSize:'0.8rem', color: q.isOld ? '#B45309' : 'var(--t-deep)', fontWeight:500 }}>{q.text}</span>
                                                {q.isOld && <span style={{ fontSize:'0.62rem', fontWeight:700, color:'#92400E', background:'#FEF3C7', border:'1px solid #F59E0B', borderRadius:'3px', padding:'1px 5px', flexShrink:0 }}>previous</span>}
                                              </div>
                                              <span style={{ fontSize:'0.72rem', color:'var(--t-ash)', flexShrink:0 }}>{total} attempted</span>
                                            </div>
                                            <div style={{ display:'flex', borderRadius:'4px', overflow:'hidden', height:'18px', opacity: q.isOld ? 0.65 : 1 }}>
                                              {correctPct > 0 && <div style={{ width:`${correctPct}%`, background:'#22C55E', display:'flex', alignItems:'center', justifyContent:'center' }}><span style={{ fontSize:'0.65rem', color:'white', fontWeight:700 }}>{correctPct > 8 ? `${correctPct}%` : ''}</span></div>}
                                              {incorrectPct > 0 && <div style={{ width:`${incorrectPct}%`, background:'#EF4444', display:'flex', alignItems:'center', justifyContent:'center' }}><span style={{ fontSize:'0.65rem', color:'white', fontWeight:700 }}>{incorrectPct > 8 ? `${incorrectPct}%` : ''}</span></div>}
                                            </div>
                                            <div style={{ display:'flex', gap:'1rem', marginTop:'0.25rem' }}>
                                              <span style={{ fontSize:'0.68rem', color:'#16A34A' }}>✓ {q.correct} correct</span>
                                              <span style={{ fontSize:'0.68rem', color:'#DC2626' }}>✗ {q.incorrect} incorrect</span>
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  ) : (
                                    <p style={{ color:'var(--t-ash)', fontSize:'0.78rem', margin:0 }}>No data for this stage.</p>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })()}

        </>)}

        {/* Classes — how far they got, and who they are.
            ⚠️ Top Schools used to sit here: the first five rows of the School Performance table
            above, with fewer columns and a different card. 🚫 Two views of one table is not two
            insights, and the one that showed less was the one with the nicer heading. */}
        <div className="ad-panel">
          <h3>Classes</h3>
          <p className="ad-sub">Where the groups sit by stage, and how far each class got.</p>
          <div className="ad-cols">
            <div>
              <div className="ad-colhead">By stage</div>
{Object.keys(byStage).length === 0 && <p style={{ color:'var(--t-ash)', fontSize:'0.8rem', margin:0 }}>No stage data.</p>}
              {Object.entries(byStage).sort(([a],[b])=>String(a).localeCompare(String(b))).map(([stage, d]) => {
                const quizAvg = d.quizCount > 0 ? Math.round(d.quizSum/d.quizCount) : null;
                const barW    = totalStudentsAll ? Math.round((d.students/totalStudentsAll)*100) : 0;
                return (
                  <div key={stage} style={{ marginBottom:'0.65rem' }}>
                    <div style={{ display:'flex', justifyContent:'space-between', fontSize:'0.78rem', marginBottom:'0.2rem' }}>
                      <span style={{ fontWeight:600, color:'var(--t-deep)' }}>Stage {stage}</span>
                      <span style={{ color:'var(--t-slate)' }}>{d.students} groups/students · {quizAvg!=null?`${quizAvg}% quiz`:' - '}</span>
                    </div>
                    <div style={{ height:6, background:'var(--t-foam)', borderRadius:3, overflow:'hidden' }}>
                      <div style={{ height:'100%', width:`${barW}%`, background:'var(--t-mid)', borderRadius:3 }} />
                    </div>
                  </div>
                );
              })}
            </div>
            <div>
              <div className="ad-colhead">Completion by class</div>
              <div style={{ display:'flex', flexDirection:'column', gap:'0.5rem', maxHeight:240, overflowY:'auto' }}>
                {[...viewClasses].sort((a,b)=>b.completionPercent-a.completionPercent).map(c => (
                  <div key={c.classCode} style={{ display:'flex', alignItems:'center', gap:'0.75rem' }}>
                    <div style={{ width:90, fontSize:'0.7rem', color:'var(--ad-muted)', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap', flexShrink:0 }}>{c.className || c.classCode}</div>
                    <div style={{ flex:1, height:8, background:'var(--ad-hover)', borderRadius:4, overflow:'hidden' }}>
                      <div style={{ height:'100%', width:`${c.completionPercent}%`, background: c.completionPercent===100 ? 'var(--t-eucalyptus)' : 'var(--t-mid)', borderRadius:4, transition:'width 0.4s' }} />
                    </div>
                    <div style={{ width:36, fontSize:'0.72rem', fontWeight:700, color: c.completionPercent===100 ? 'var(--t-eucalyptus)' : 'var(--ad-ink)', textAlign:'right', flexShrink:0 }}>{c.completionPercent}%</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>


      </div>
    </div>
  );
}

// ─── Tab: Resources (admin) ───────────────────────────────────────────────────
function AdminResourcesTab() {
  const ADMIN_RESOURCES = [
    { icon:'📊', title:'Taronga Tracka Data Guide', desc:'How student data is stored, what each field means, and how to interpret Firestore output.', type:'DOC' },
    { icon:'🔐', title:'Access Code Protocol', desc:'When to generate daily codes vs. class codes, expiry rules, and ZooSnooz night codes.', type:'PDF' },
    { icon:'🌙', title:'ZooSnooz Operations Manual', desc:'Full operational guide for ZooSnooz night sessions - equipment, NFC setup, keeper coordination.', type:'PDF' },
    { icon:'📤', title:'Bulk Data Export Guide', desc:'How to export all class data as CSV from the admin dashboard and load into Excel/Sheets.', type:'PDF' },
    { icon:'🛠️', title:'Troubleshooting & FAQ', desc:'Common student issues, camera permission errors, geolocation problems, and Firebase offline mode.', type:'DOC' },
    { icon:'📋', title:'School Visit Booking Checklist', desc:'Pre-visit coordination checklist for education staff - tech check, class setup, teacher briefing.', type:'PDF' },
    { icon:'🔄', title:'Feedback Submission Form', desc:'Submit bug reports, feature requests, or content corrections to the Taronga digital team.', type:'FORM' },
  ];
  const typeColor = { PDF:'#DC2626', DOC:'#0284C7', FORM:'#7C3AED' };
  return (
    <div style={{ display:'flex', flexDirection:'column', gap:'0.6rem' }}>
      <p style={{ color:'var(--t-slate)', fontSize:'0.85rem', marginBottom:'0.25rem' }}>Staff and operational resources for Taronga Education &amp; Digital teams.</p>
      {ADMIN_RESOURCES.map(r => (
        <div key={r.title} style={{ background:'var(--t-chalk)', borderRadius:'var(--t-r-md)', border:'1px solid var(--t-stone)', padding:'0.9rem 1rem', display:'flex', gap:'0.85rem', alignItems:'flex-start', cursor:'pointer' }}
          onClick={() => alert(`"${r.title}" - connect this to the Taronga content library when ready.`)}
          onMouseEnter={e=>{e.currentTarget.style.borderColor='var(--t-mid)';e.currentTarget.style.boxShadow='var(--t-shadow-sm)';}}
          onMouseLeave={e=>{e.currentTarget.style.borderColor='var(--t-stone)';e.currentTarget.style.boxShadow='none';}}>
          <div style={{ fontSize:'1.5rem', flexShrink:0 }}>{r.icon}</div>
          <div style={{ flex:1 }}>
            <div style={{ display:'flex', gap:'0.5rem', alignItems:'center', marginBottom:'0.2rem' }}>
              <span style={{ fontWeight:700, color:'var(--t-deep)', fontSize:'0.88rem' }}>{r.title}</span>
              <span style={{ background:`${typeColor[r.type]||'#888'}18`, color:typeColor[r.type]||'#888', border:`1px solid ${typeColor[r.type]||'#888'}40`, borderRadius:999, padding:'0.1rem 0.5rem', fontSize:'0.62rem', fontWeight:700 }}>{r.type}</span>
            </div>
            <p style={{ margin:0, fontSize:'0.78rem', color:'var(--t-slate)', lineHeight:1.55 }}>{r.desc}</p>
          </div>
          <div style={{ color:'var(--t-stone)', flexShrink:0 }}>↓</div>
        </div>
      ))}
    </div>
  );
}

// ─── Tab: Review ──────────────────────────────────────────────────────────────
function ReviewTab({ classes }) {
  const [flagged,         setFlagged]         = useState([]);
  const [feedback,        setFeedback]        = useState([]);
  const [studentFeedback, setStudentFeedback] = useState([]);
  const [loading,         setLoading]         = useState(true);
  const [expanded,        setExpanded]        = useState({});
  const [overrideOpen,    setOverrideOpen]    = useState(null);
  const [overrideVals,    setOverrideVals]    = useState({ b: 0, d: 0, w: 0 });
  const [resetting,       setResetting]       = useState(false);

  useEffect(() => {
    if (!classes.length) { setLoading(false); return; }
    let cancelled = false;
    (async () => {
      setLoading(true);
      const flaggedItems = [];
      for (const cls of classes) {
        try {
          const snap = await getDocs(collection(db, 'classes', cls.classCode, 'students'));
          snap.docs.forEach(d => {
            const sd = d.data();
            (sd.badges || []).forEach(b => {
              // Teacher flags via observationScore.reviewFlag.flagged
              if (b.observationScore?.reviewFlag?.flagged === true) {
                flaggedItems.push({ classCode: cls.classCode, className: cls.className || cls.classCode, studentId: d.id, studentName: sd.name || d.id, badge: b });
              }
            });
          });
        } catch {}
      }
      // Teacher feedback
      let fbItems = [];
      try {
        const fbSnap = await getDocs(collection(db, 'teacherFeedback'));
        fbItems = fbSnap.docs
          .map(d => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
      } catch {}
      // Student feedback
      let sfItems = [];
      try {
        const sfSnap = await getDocs(collection(db, 'studentFeedback'));
        sfItems = sfSnap.docs
          .map(d => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
      } catch {}
      if (!cancelled) { setFlagged(flaggedItems); setFeedback(fbItems); setStudentFeedback(sfItems); setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [classes]);

  const removeFlag = async (item, idx) => {
    const ref = doc(db, 'classes', item.classCode, 'students', item.studentId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) return;
      const badges = (snap.data().badges || []).map(b =>
        b.animalId === item.badge.animalId
          ? { ...b, observationScore: { ...b.observationScore, reviewFlag: { ...(b.observationScore?.reviewFlag || {}), flagged: false } } }
          : b
      );
      await updateDoc(ref, { badges });
      setFlagged(prev => prev.filter((_, i) => i !== idx));
    } catch (e) { alert('Failed to remove flag: ' + e.message); }
  };

  const openOverride = (item, idx) => {
    const o = item.badge.observationScore || {};
    const ov = o.teacherOverride || {};
    setOverrideVals({
      b: ov.behaviourScore ?? o.behaviour ?? 0,
      d: ov.detailScore    ?? o.detail    ?? 0,
      w: ov.writingScore   ?? o.writing   ?? 0,
    });
    setOverrideOpen(overrideOpen === idx ? null : idx);
  };

  const applyOverride = async (item, idx) => {
    const ref = doc(db, 'classes', item.classCode, 'students', item.studentId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) return;
      const override = { applied: true, behaviourScore: overrideVals.b, detailScore: overrideVals.d, writingScore: overrideVals.w, savedAt: new Date().toISOString() };
      const badges = (snap.data().badges || []).map(b =>
        b.animalId === item.badge.animalId
          ? { ...b, observationScore: { ...b.observationScore, teacherOverride: override } }
          : b
      );
      await updateDoc(ref, { badges });
      setFlagged(prev => prev.map((f, i) => i !== idx ? f : {
        ...f, badge: { ...f.badge, observationScore: { ...f.badge.observationScore, teacherOverride: override } },
      }));
      setOverrideOpen(null);
    } catch (e) { alert('Failed to apply override: ' + e.message); }
  };

  const resetFeedback = async () => {
    if (!window.confirm('Delete ALL teacher and student feedback? This cannot be undone.')) return;
    setResetting(true);
    try {
      const batch = writeBatch(db);
      const [tfSnap, sfSnap] = await Promise.all([
        getDocs(collection(db, 'teacherFeedback')),
        getDocs(collection(db, 'studentFeedback')),
      ]);
      tfSnap.docs.forEach(d => batch.delete(d.ref));
      sfSnap.docs.forEach(d => batch.delete(d.ref));
      await batch.commit();
      setFeedback([]);
      setStudentFeedback([]);
    } catch (e) { alert('Reset failed: ' + e.message); }
    setResetting(false);
  };

  if (loading) return (
    <div style={{ textAlign:'center', padding:'3rem', color:'var(--t-slate)' }}>
      <div style={{ width:36, height:36, border:'3px solid var(--t-mist)', borderTop:'3px solid var(--t-mid)', borderRadius:'50%', animation:'spin 0.8s linear infinite', margin:'0 auto 0.75rem' }} />
      Loading review data…
    </div>
  );

  return (
    <div style={{ display:'flex', flexDirection:'column', gap:'2.5rem' }}>

      {/* ── Flagged Observations ── */}
      <div>
        <div style={{ display:'flex', alignItems:'center', gap:'0.75rem', marginBottom:'0.35rem' }}>
          <h2 style={{ fontSize:'1.3rem', fontWeight:800, color:'var(--t-deep)', margin:0 }}>Review / Feedback</h2>
          {flagged.length > 0 && (
            <span style={{ background:'#DC2626', color:'white', borderRadius:999, padding:'0.2rem 0.7rem', fontSize:'0.72rem', fontWeight:700 }}>
              {flagged.length} flagged
            </span>
          )}
        </div>
        <p style={{ color:'var(--t-slate)', fontSize:'0.85rem', margin:'0 0 1.25rem' }}>
          Observations flagged for review. Remove flags once actioned.
        </p>

        {flagged.length === 0 && (
          <div style={{ background:'#F0FDF4', border:'1px solid #BBF7D0', borderRadius:'var(--t-r-md)', padding:'1.5rem', textAlign:'center' }}>
            <div style={{ fontSize:'1.5rem', marginBottom:'0.4rem' }}>✅</div>
            <p style={{ color:'#166534', fontWeight:600, margin:0 }}>No flagged observations.</p>
          </div>
        )}

        <div style={{ display:'flex', flexDirection:'column', gap:'1rem' }}>
          {flagged.map((item, idx) => {
            const o    = item.badge.observationScore || {};
            const ov   = o.teacherOverride || {};
            const flag = o.reviewFlag || {};
            const hasOverride = ov.applied === true;
            // Show override scores if applied, otherwise originals
            const bv = hasOverride ? (ov.behaviourScore ?? o.behaviour) : o.behaviour;
            const dv = hasOverride ? (ov.detailScore    ?? o.detail)    : o.detail;
            const wv = hasOverride ? (ov.writingScore   ?? o.writing)   : o.writing;
            const obsText = item.badge.observation || '';
            const dateStr = flag.timestamp
              ? new Date(flag.timestamp).toLocaleDateString('en-AU', { day:'numeric', month:'short' })
              : '';
            const isExpanded    = !!expanded[idx];
            const isOverrideOpen = overrideOpen === idx;

            return (
              <div key={idx} style={{ background:'white', borderRadius:'var(--t-r-md)', border:'1px solid var(--t-mist)', borderLeft:'4px solid #DC2626', padding:'1.1rem 1.25rem', display:'flex', flexDirection:'column', gap:'0.75rem' }}>

                {/* Header */}
                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', gap:'1rem' }}>
                  <div style={{ display:'flex', flexDirection:'column', gap:'0.3rem' }}>
                    <div style={{ display:'flex', alignItems:'center', gap:'0.5rem', flexWrap:'wrap' }}>
                      <span style={{ fontWeight:700, fontSize:'1rem', color:'var(--t-deep)' }}>{item.studentName}</span>
                      <span style={{ background:'#FEE2E2', color:'#DC2626', border:'1px solid #FECACA', borderRadius:999, padding:'0.15rem 0.55rem', fontSize:'0.68rem', fontWeight:700 }}>⚠ Review Required</span>
                      {hasOverride && <span style={{ background:'#FEF3C7', color:'#92400E', border:'1px solid #FDE68A', borderRadius:999, padding:'0.15rem 0.55rem', fontSize:'0.68rem', fontWeight:700 }}>Override</span>}
                    </div>
                    <div style={{ fontSize:'0.78rem' }}>
                      <strong style={{ color:'var(--t-deep)', textTransform:'uppercase', letterSpacing:'0.04em' }}>{item.badge.animal || item.badge.animalId}</strong>
                      {dateStr && <span style={{ marginLeft:'0.5rem', color:'var(--t-ash)' }}>· {dateStr}</span>}
                    </div>
                    {ov.reasonType && <div style={{ fontSize:'0.75rem', color:'var(--t-ash)', fontStyle:'italic' }}>Reason: {ov.reasonType}</div>}
                  </div>
                  {/* B D W scores */}
                  <div style={{ display:'flex', gap:'1rem', textAlign:'center', flexShrink:0 }}>
                    {[['B', bv], ['D', dv], ['W', wv]].map(([label, val]) => (
                      <div key={label}>
                        <div style={{ fontSize:'0.62rem', color:'var(--t-ash)', fontWeight:700 }}>{label}</div>
                        <div style={{ fontSize:'0.92rem', fontWeight:800, color: (val||0) >= 4 ? GREEN : (val||0) >= 2 ? '#D97706' : '#DC2626' }}>{val ?? ' - '}/5</div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Teacher note */}
                {ov.note && (
                  <div style={{ background:'#FFFBEB', border:'1px solid #FDE68A', borderRadius:'var(--t-r-sm)', padding:'0.55rem 0.85rem', fontSize:'0.82rem', color:'#92400E' }}>
                    <strong>Teacher note:</strong> {ov.note}
                  </div>
                )}

                {/* Observation text */}
                {obsText && (
                  <div style={{ background:'var(--t-foam)', border:'1px solid var(--t-mist)', borderRadius:'var(--t-r-sm)', padding:'0.75rem 1rem', fontSize:'0.85rem', color:'var(--t-deep)', lineHeight:1.65 }}>
                    {isExpanded || obsText.length <= 200 ? obsText : obsText.slice(0, 200) + '…'}
                  </div>
                )}

                {/* Override score form */}
                {isOverrideOpen && (
                  <div style={{ background:'var(--t-chalk)', border:'1px solid var(--t-stone)', borderRadius:'var(--t-r-sm)', padding:'0.85rem 1rem', display:'flex', flexDirection:'column', gap:'0.65rem' }}>
                    <div style={{ fontSize:'0.78rem', fontWeight:700, color:'var(--t-deep)' }}>Adjust Scores (0–5)</div>
                    <div style={{ display:'flex', gap:'1rem' }}>
                      {[['Behaviour','b'],['Detail','d'],['Writing','w']].map(([label, key]) => (
                        <div key={key} style={{ flex:1 }}>
                          <label style={{ display:'block', fontSize:'0.72rem', fontWeight:600, color:'var(--t-slate)', marginBottom:'0.25rem' }}>{label}</label>
                          <input type="number" min={0} max={5} value={overrideVals[key]}
                            onChange={e => setOverrideVals(v => ({ ...v, [key]: Math.min(5, Math.max(0, Number(e.target.value))) }))}
                            style={{ width:'100%', padding:'0.4rem 0.6rem', borderRadius:'var(--t-r-sm)', border:'1.5px solid var(--t-stone)', fontSize:'0.88rem', fontFamily:'inherit', boxSizing:'border-box' }} />
                        </div>
                      ))}
                    </div>
                    <div style={{ display:'flex', gap:'0.5rem' }}>
                      <button onClick={() => applyOverride(item, idx)} style={{ background:GREEN, color:'white', border:'none', padding:'0.45rem 1rem', borderRadius:'var(--t-r-sm)', fontWeight:700, fontSize:'0.8rem', cursor:'pointer' }}>Save Override</button>
                      <button onClick={() => setOverrideOpen(null)} style={{ background:'none', border:'1px solid var(--t-stone)', color:'var(--t-slate)', padding:'0.45rem 0.9rem', borderRadius:'var(--t-r-sm)', fontSize:'0.8rem', cursor:'pointer' }}>Cancel</button>
                    </div>
                  </div>
                )}

                {/* Action buttons */}
                <div style={{ display:'flex', gap:'0.6rem', flexWrap:'wrap' }}>
                  {obsText.length > 200 && (
                    <button onClick={() => setExpanded(e => ({ ...e, [idx]: !e[idx] }))}
                      style={{ background:'white', border:'1px solid var(--t-stone)', color:'var(--t-deep)', padding:'0.45rem 0.9rem', borderRadius:'var(--t-r-sm)', fontSize:'0.8rem', fontWeight:600, cursor:'pointer' }}>
                      {isExpanded ? 'Collapse ▲' : 'View Full Observation ▼'}
                    </button>
                  )}
                  <button onClick={() => openOverride(item, idx)}
                    style={{ background:'white', border:'1px solid var(--t-stone)', color:'var(--t-deep)', padding:'0.45rem 0.9rem', borderRadius:'var(--t-r-sm)', fontSize:'0.8rem', fontWeight:600, cursor:'pointer' }}>
                    Apply Override
                  </button>
                  <button onClick={() => removeFlag(item, idx)}
                    style={{ background:'white', border:'1.5px solid #DC2626', color:'#DC2626', padding:'0.45rem 0.9rem', borderRadius:'var(--t-r-sm)', fontSize:'0.8rem', fontWeight:700, cursor:'pointer' }}>
                    ✓ Remove Flag
                  </button>
                </div>

              </div>
            );
          })}
        </div>
      </div>

      {/* ── Teacher Feedback ── */}
      <div>
        <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:'1rem', marginBottom:'0.35rem', flexWrap:'wrap' }}>
          <h2 style={{ fontSize:'1.3rem', fontWeight:800, color:'var(--t-deep)', margin:0 }}>Teacher Feedback</h2>
          <button onClick={resetFeedback} disabled={resetting || (feedback.length === 0 && studentFeedback.length === 0)}
            style={{ padding:'0.45rem 1rem', background:'#DC2626', color:'white', border:'none', borderRadius:'var(--t-r-pill)', fontSize:'0.78rem', fontWeight:700, cursor: resetting || (feedback.length === 0 && studentFeedback.length === 0) ? 'not-allowed' : 'pointer', opacity: resetting || (feedback.length === 0 && studentFeedback.length === 0) ? 0.5 : 1, textTransform:'uppercase', letterSpacing:'0.06em', whiteSpace:'nowrap' }}>
            {resetting ? 'Resetting…' : '🗑 Reset All Feedback'}
          </button>
        </div>
        <p style={{ color:'var(--t-slate)', fontSize:'0.85rem', margin:'0 0 1.25rem' }}>Feedback submitted by teachers from the teacher portal.</p>

        {feedback.length > 0 && (() => {
          const avg = (feedback.reduce((s, f) => s + (f.rating || 0), 0) / feedback.length).toFixed(1);
          const dist = [5,4,3,2,1].map(s => ({ star: s, count: feedback.filter(f => f.rating === s).length }));
          return (
            <div style={{ background:'white', borderRadius:'var(--t-r-md)', border:'1px solid var(--t-mist)', borderLeft:`4px solid ${GREEN}`, padding:'1.1rem 1.25rem', marginBottom:'1rem' }}>
              <div style={{ display:'flex', alignItems:'center', gap:'1rem', flexWrap:'wrap' }}>
                <div style={{ textAlign:'center' }}>
                  <div style={{ fontSize:'2.2rem', fontWeight:800, color:'var(--t-deep)', lineHeight:1 }}>{avg}</div>
                  <div style={{ fontSize:'1rem', letterSpacing:'0.05em', margin:'0.2rem 0 0.15rem' }}>{'⭐'.repeat(Math.round(avg))}</div>
                  <div style={{ fontSize:'0.7rem', color:'var(--t-ash)', fontWeight:600 }}>{feedback.length} response{feedback.length !== 1 ? 's' : ''}</div>
                </div>
                <div style={{ flex:1, minWidth:'160px', display:'flex', flexDirection:'column', gap:'0.3rem' }}>
                  {dist.map(({ star, count }) => (
                    <div key={star} style={{ display:'flex', alignItems:'center', gap:'0.5rem' }}>
                      <span style={{ fontSize:'0.72rem', color:'var(--t-slate)', width:'28px', textAlign:'right', fontWeight:600 }}>{star}★</span>
                      <div style={{ flex:1, background:'var(--t-foam)', borderRadius:999, height:'7px', overflow:'hidden' }}>
                        <div style={{ height:'100%', width:`${feedback.length ? (count/feedback.length)*100 : 0}%`, background:GREEN, borderRadius:999, transition:'width 0.4s' }} />
                      </div>
                      <span style={{ fontSize:'0.72rem', color:'var(--t-ash)', width:'20px', fontWeight:600 }}>{count}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          );
        })()}

        {feedback.length === 0 && (
          <div style={{ background:'var(--t-chalk)', borderRadius:'var(--t-r-md)', border:'1px solid var(--t-mist)', padding:'1.5rem', textAlign:'center', color:'var(--t-ash)', fontSize:'0.88rem' }}>
            No teacher feedback submitted yet.
          </div>
        )}

        <div style={{ display:'flex', flexDirection:'column', gap:'0.85rem' }}>
          {feedback.map(fb => {
            const rating  = Math.min(5, Math.max(0, fb.rating || 0));
            const dateStr = fb.timestamp
              ? new Date(fb.timestamp).toLocaleDateString('en-AU', { day:'numeric', month:'short', year:'numeric' })
              : '';
            return (
              <div key={fb.id} style={{ background:'white', borderRadius:'var(--t-r-md)', border:'1px solid var(--t-mist)', borderLeft:`4px solid ${GREEN}`, padding:'1.1rem 1.25rem' }}>
                <div style={{ display:'flex', alignItems:'center', gap:'0.65rem', marginBottom:'0.5rem', flexWrap:'wrap' }}>
                  <span style={{ fontSize:'1rem', letterSpacing:'0.05em', lineHeight:1 }}>
                    {'⭐'.repeat(rating)}{'☆'.repeat(5 - rating)}
                  </span>
                  <span style={{ fontWeight:700, color:'var(--t-deep)' }}>{rating}/5</span>
                  {fb.classCode && (
                    <span style={{ background:'var(--t-foam)', border:'1px solid var(--t-mist)', borderRadius:999, padding:'0.15rem 0.6rem', fontSize:'0.72rem', fontWeight:600, color:'var(--t-deep)' }}>
                      Class: {fb.classCode}
                    </span>
                  )}
                </div>
                {fb.comment && (
                  <p style={{ margin:'0 0 0.45rem', color:'var(--t-deep)', fontSize:'0.88rem', lineHeight:1.65 }}>{fb.comment}</p>
                )}
                <div style={{ fontSize:'0.72rem', color:'var(--t-ash)' }}>
                  {fb.teacherName || ''}
                  {dateStr && <span style={{ marginLeft:'0.75rem' }}>{dateStr}</span>}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Student Feedback ── */}
      <div>
        <h2 style={{ fontSize:'1.3rem', fontWeight:800, color:'var(--t-deep)', margin:'0 0 0.35rem' }}>Student Feedback</h2>
        <p style={{ color:'var(--t-slate)', fontSize:'0.85rem', margin:'0 0 1.25rem' }}>Ratings and comments submitted by students at the end of their session.</p>

        {studentFeedback.length > 0 && (() => {
          const avg = (studentFeedback.reduce((s, f) => s + (f.rating || 0), 0) / studentFeedback.length).toFixed(1);
          const dist = [5,4,3,2,1].map(s => ({ star: s, count: studentFeedback.filter(f => f.rating === s).length }));
          return (
            <div style={{ background:'white', borderRadius:'var(--t-r-md)', border:'1px solid var(--t-mist)', borderLeft:`4px solid #F59E0B`, padding:'1.1rem 1.25rem', marginBottom:'1rem' }}>
              <div style={{ display:'flex', alignItems:'center', gap:'1rem', flexWrap:'wrap' }}>
                <div style={{ textAlign:'center' }}>
                  <div style={{ fontSize:'2.2rem', fontWeight:800, color:'var(--t-deep)', lineHeight:1 }}>{avg}</div>
                  <div style={{ fontSize:'1rem', letterSpacing:'0.05em', margin:'0.2rem 0 0.15rem' }}>{'⭐'.repeat(Math.round(avg))}</div>
                  <div style={{ fontSize:'0.7rem', color:'var(--t-ash)', fontWeight:600 }}>{studentFeedback.length} response{studentFeedback.length !== 1 ? 's' : ''}</div>
                </div>
                <div style={{ flex:1, minWidth:'160px', display:'flex', flexDirection:'column', gap:'0.3rem' }}>
                  {dist.map(({ star, count }) => (
                    <div key={star} style={{ display:'flex', alignItems:'center', gap:'0.5rem' }}>
                      <span style={{ fontSize:'0.72rem', color:'var(--t-slate)', width:'28px', textAlign:'right', fontWeight:600 }}>{star}★</span>
                      <div style={{ flex:1, background:'var(--t-foam)', borderRadius:999, height:'7px', overflow:'hidden' }}>
                        <div style={{ height:'100%', width:`${studentFeedback.length ? (count/studentFeedback.length)*100 : 0}%`, background:'#F59E0B', borderRadius:999, transition:'width 0.4s' }} />
                      </div>
                      <span style={{ fontSize:'0.72rem', color:'var(--t-ash)', width:'20px', fontWeight:600 }}>{count}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          );
        })()}

        {studentFeedback.length === 0 && (
          <div style={{ background:'var(--t-chalk)', borderRadius:'var(--t-r-md)', border:'1px solid var(--t-mist)', padding:'1.5rem', textAlign:'center', color:'var(--t-ash)', fontSize:'0.88rem' }}>
            No student feedback submitted yet.
          </div>
        )}

        <div style={{ display:'flex', flexDirection:'column', gap:'0.75rem' }}>
          {studentFeedback.map(fb => {
            const rating  = Math.min(5, Math.max(0, fb.rating || 0));
            const dateStr = fb.timestamp
              ? new Date(fb.timestamp).toLocaleDateString('en-AU', { day:'numeric', month:'short', year:'numeric' })
              : '';
            return (
              <div key={fb.id} style={{ background:'white', borderRadius:'var(--t-r-md)', border:'1px solid var(--t-mist)', borderLeft:'4px solid #F59E0B', padding:'1rem 1.25rem' }}>
                <div style={{ display:'flex', alignItems:'center', gap:'0.65rem', marginBottom:'0.45rem', flexWrap:'wrap' }}>
                  <span style={{ fontSize:'0.95rem', letterSpacing:'0.04em', lineHeight:1 }}>
                    {'⭐'.repeat(rating)}{'☆'.repeat(5 - rating)}
                  </span>
                  <span style={{ fontWeight:700, color:'var(--t-deep)', fontSize:'0.88rem' }}>{rating}/5</span>
                  {fb.sessionType && (
                    <span style={{ background: fb.sessionType === 'zoosnooz' ? '#1e1040' : 'var(--t-foam)', color: fb.sessionType === 'zoosnooz' ? '#a78bfa' : 'var(--t-mid)', border:`1px solid ${fb.sessionType === 'zoosnooz' ? '#4c1d95' : 'var(--t-mist)'}`, borderRadius:999, padding:'0.15rem 0.6rem', fontSize:'0.68rem', fontWeight:700, textTransform:'uppercase', letterSpacing:'0.06em' }}>
                      {sessionTypeLabel(fb.sessionType)}
                    </span>
                  )}
                  {fb.classCode && (
                    <span style={{ background:'var(--t-foam)', border:'1px solid var(--t-mist)', borderRadius:999, padding:'0.15rem 0.6rem', fontSize:'0.68rem', fontWeight:600, color:'var(--t-slate)' }}>
                      {fb.classCode}
                    </span>
                  )}
                  {fb.studentName && (
                    <span style={{ fontSize:'0.68rem', color:'var(--t-ash)', fontStyle:'italic' }}>{fb.studentName}</span>
                  )}
                </div>
                {fb.comment && (
                  <p style={{ margin:'0 0 0.35rem', color:'var(--t-deep)', fontSize:'0.85rem', lineHeight:1.65 }}>"{fb.comment}"</p>
                )}
                {dateStr && <div style={{ fontSize:'0.7rem', color:'var(--t-ash)' }}>{dateStr}</div>}
              </div>
            );
          })}
        </div>
      </div>

    </div>
  );
}

// ─── Tab: ZooSnooz ───────────────────────────────────────────────────────────
function ZooSnoozAdminTab({ classes }) {
  const [docs,       setDocs]       = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [expandedId, setExpandedId] = useState(null);
  const [urlCache,   setUrlCache]   = useState({});  // docId → { docUrl, clipUrls }
  const [busy,       setBusy]       = useState({});  // docId → bool
  const [copied,     setCopied]     = useState(null);

  const fmtDate = (ts) => {
    if (!ts) return '';
    const d = ts instanceof Date ? ts : (ts.toDate?.() || new Date(ts));
    return d.toLocaleDateString('en-AU', { day:'numeric', month:'short', year:'numeric' }) + ', ' +
      d.toLocaleTimeString('en-AU', { hour:'2-digit', minute:'2-digit', hour12:true }).toLowerCase();
  };

  const loadList = async (includeAll = false) => {
    setLoading(true);
    const rows = [];
    try {
      const targets = includeAll ? classes : classes.filter(c => c.sessionType === 'zoosnooz');
      for (const cls of targets) {
        const snap = await getDocs(collection(db, 'classes', cls.classCode, 'students'));
        snap.docs.forEach(d => {
          const sd = d.data();
          const hasDoc    = !!sd.zzDocumentaryURL;
          const hasZzData = !!(sd.zoosnooz || sd.zzBadges?.length);
          if (!hasDoc && !hasZzData) return;

          const clips = [];
          let latestTs = null;

          // Primary: per-animal zoosnooz map
          ZOOSNOOZ_ANIMALS.forEach(a => {
            const az = sd.zoosnooz?.[a.id];
            if (az?.completed) {
              const ts = az.timestamp?.toDate?.() || (az.timestamp ? new Date(az.timestamp) : null);
              clips.push({ animalId: a.id, animalName: a.name, ts });
              if (ts && (!latestTs || ts > latestTs)) latestTs = ts;
            }
          });

          // Fallback: zzBadges array (from zzFinalSubmit)
          if (!clips.length) {
            (sd.zzBadges || []).forEach(b => {
              if (!b.animalId || clips.find(c => c.animalId === b.animalId)) return;
              const ts = b.timestamp ? new Date(b.timestamp) : null;
              clips.push({ animalId: b.animalId, animalName: b.animal || b.animalId, ts });
              if (ts && (!latestTs || ts > latestTs)) latestTs = ts;
            });
          }

          // Include if they have a documentary OR any animal clips - don't require both
          const qualifies = hasDoc || clips.length > 0;
          if (qualifies && !rows.find(r => r.docId === `${cls.classCode}_${d.id}`)) {
            const submittedAt = sd.completedAt?.toDate?.() || null;
            rows.push({
              docId: `${cls.classCode}_${d.id}`,
              studentDocId: d.id,
              name: sd.name || d.id,
              classCode: cls.classCode,
              clips: clips.sort((a, b) => (b.ts || 0) - (a.ts || 0)),
              latestTs: latestTs || submittedAt,
              totalAnimals: ZOOSNOOZ_ANIMALS.length,
              zzDocumentaryURL: sd.zzDocumentaryURL || null,
            });
          }
        });
      }
      rows.sort((a, b) => (b.latestTs || 0) - (a.latestTs || 0));
      setDocs(rows);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  useEffect(() => { loadList(); }, [classes]);

  // Fetch Storage URLs for one entry (cached after first call)
  const ensureUrls = async (entry) => {
    if (urlCache[entry.docId]) return urlCache[entry.docId];
    setBusy(prev => ({ ...prev, [entry.docId]: true }));
    // ⚠️ Two folders, newest first — clips filmed before 2026-11-17 sit under the stripped
    //    alias. See legacyStoragePath in utils/helpers.
    const base = [`zoosnooz/${entry.classCode}/${entry.studentDocId}`,
                  `zoosnooz/${entry.classCode}/${legacyStoragePath(entry.studentDocId)}`];
    let docUrl = entry.zzDocumentaryURL || null;
    const clipUrls = {};
    // ⚠️ `findMediaPath` probes with getMetadata and returns a PATH. It used to be a
    //    `getDownloadURL` try/catch, which minted a permanent public link to a child's video every
    //    time this panel was opened — see utils/mediaProbe.js. Everything downstream mints on
    //    demand, so a path is what should be held here.
    if (!docUrl) docUrl = await findMediaPath(base, 'documentary');
    await Promise.all(entry.clips.map(async clip => {
      const found = await findMediaPath(base, clip.animalId);
      if (found) clipUrls[clip.animalId] = found;
    }));
    const result = { docUrl, clipUrls };
    setUrlCache(prev => ({ ...prev, [entry.docId]: result }));
    setBusy(prev => ({ ...prev, [entry.docId]: false }));
    return result;
  };

  const handleWatch = async (entry) => {
    const { docUrl } = await ensureUrls(entry);
    // Minted rather than opened directly, so the tab carries a link that expires in an hour
    // instead of a permanent one that could be copied out of the address bar.
// ⚠️ mintMediaUrl returns null when it cannot mint. Opening the stored URL instead would open
    //    a dead tab — the permanent tokens were revoked on 2026-10-03 and those links 401 now.
    if (docUrl) {
      const u = await mintMediaUrl(docUrl, entry.classCode);
      if (u) window.open(u, '_blank');
      else window.alert('That file could not be opened. The video itself is safe; the link needs renewing.');
    }
    else alert('No documentary file found in Storage for this student yet.');
  };

  // ⚠️ MINT BEFORE COPYING. This copied the stored value straight to the clipboard, which since
  //    2026-10-03 was a revoked permanent URL that 401s, and after the path conversion would be a
  //    bare `zoosnooz/ABC123/Student/documentary.webm` — useless, and confusing because it looks
  //    almost like a link. The Evolve tab's `copyText` was fixed for this on 2026-10-04; this one
  //    was missed because it is a separate handler in a separate tab.
  // ⚠️ What lands on the clipboard now expires in 60 minutes. For ZooSnooz that is a genuine
  //    mismatch with the stated purpose of the button ("program it onto a student's NFC tag") —
  //    see the ZooSnooz souvenir-link gap in CLAUDE.md. An hour-long link is still strictly better
  //    than a dead one, so this is the right interim behaviour, not the final answer.
  const handleCopy = async (entry) => {
    const { docUrl } = await ensureUrls(entry);
    if (!docUrl) { alert('No documentary file found in Storage for this student yet.'); return; }
    const link = await mintMediaUrl(docUrl, entry.classCode);
    if (!link) { window.alert('That link could not be prepared. The video itself is safe.'); return; }
    navigator.clipboard.writeText(link).then(() => {
      setCopied(entry.docId);
      setTimeout(() => setCopied(null), 2000);
    }).catch(() => window.prompt('Copy this URL:', link));
  };

  // ⚠️ Same reason as handleCopy — this is now a storage path, so it must be minted.
  const handleCopyClip = async (url, key, classCode) => {
    const link = await mintMediaUrl(url, classCode);
    if (!link) { window.alert('That link could not be prepared. The video itself is safe.'); return; }
    navigator.clipboard.writeText(link).then(() => {
      setCopied(key);
      setTimeout(() => setCopied(null), 2000);
    }).catch(() => window.prompt('Copy this URL:', link));
  };

  // ⚠️ Keyed per row, not a single boolean: a staff member will start one conversion and click
  //    the next while it runs, and one flag would grey out the wrong button.
  const [mp4Busy, setMp4Busy] = useState({});
  const zzFile = (entry, suffix) =>
    `zoosnooz-${String(entry.classCode).replace(/[^\w-]+/g, '-')}-${String(entry.name).replace(/[^\w-]+/g, '-')}${suffix}.mp4`;
  const runMp4 = async (key, path, filename) => {
    setMp4Busy(p => ({ ...p, [key]: true }));
    try { await downloadAsMp4(path, filename); }
    catch (e) { window.alert(e.message); }
    finally { setMp4Busy(p => ({ ...p, [key]: false })); }
  };

  const handleExpand = async (entry) => {
    const next = expandedId === entry.docId ? null : entry.docId;
    setExpandedId(next);
    if (next) ensureUrls(entry);
  };

  return (
    <div>
      <div style={{ display:'flex', alignItems:'flex-start', justifyContent:'space-between', marginBottom:'1.25rem', gap:'1rem', flexWrap:'wrap' }}>
        <div>
          <h2 style={{ fontSize:'1.3rem', fontWeight:800, color:'var(--t-deep)', margin:'0 0 0.2rem' }}>🌙 ZooSnooz Documentaries</h2>
          <p style={{ fontSize:'0.82rem', color:'var(--t-slate)', margin:0 }}>Copy a URL to program it onto a student's NFC tag.</p>
        </div>
        <div style={{ display:'flex', gap:'0.45rem' }}>
          <button onClick={() => loadList(false)} style={{ padding:'0.38rem 0.85rem', borderRadius:'var(--t-r-pill)', border:'1px solid var(--t-stone)', background:'white', fontSize:'0.76rem', fontWeight:600, cursor:'pointer', color:'var(--t-deep)' }}>↻ Refresh</button>
          <button onClick={() => loadList(true)}  style={{ padding:'0.38rem 0.85rem', borderRadius:'var(--t-r-pill)', border:'1px solid var(--t-stone)', background:'white', fontSize:'0.76rem', fontWeight:600, cursor:'pointer', color:'var(--t-slate)' }}>⟳ Backfill Historical</button>
        </div>
      </div>

      {loading && (
        <div style={{ textAlign:'center', padding:'3rem', color:'var(--t-slate)', fontSize:'0.85rem' }}>
          <div style={{ width:28, height:28, border:'3px solid var(--t-stone)', borderTop:`3px solid ${GREEN}`, borderRadius:'50%', animation:'spin 0.8s linear infinite', margin:'0 auto 0.75rem' }} />
          Loading documentaries…
        </div>
      )}

      {!loading && docs.length === 0 && (
        <div style={{ textAlign:'center', padding:'3rem', color:'var(--t-ash)' }}>
          <div style={{ fontSize:'2.5rem', marginBottom:'0.75rem' }}>🌙</div>
          <p style={{ margin:0, fontSize:'0.9rem' }}>No ZooSnooz documentaries yet.</p>
          <p style={{ margin:'0.4rem 0 0', fontSize:'0.78rem', color:'var(--t-slate)' }}>Try "Backfill Historical" to scan all classes.</p>
        </div>
      )}

      {!loading && docs.length > 0 && (
        <div style={{ display:'flex', flexDirection:'column', gap:'0.6rem' }}>
          {docs.map(entry => {
            const cached = urlCache[entry.docId];
            const isBusy = busy[entry.docId];
            return (
              <div key={entry.docId} style={{ background:'white', border:'1px solid var(--t-stone)', borderRadius:'var(--t-r-md)', padding:'1rem 1.25rem', boxShadow:'var(--t-shadow-sm)' }}>
                <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:'0.75rem', flexWrap:'wrap' }}>
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ display:'flex', alignItems:'center', gap:'0.45rem', marginBottom:'0.3rem', flexWrap:'wrap' }}>
                      <span style={{ fontWeight:700, color:'#4B3F8C', fontSize:'0.95rem' }}>{entry.name}</span>
                      <span style={{ background:'#F0FFF4', border:'1px solid #BBF7D0', color:'#166534', fontSize:'0.67rem', fontWeight:700, padding:'0.12rem 0.5rem', borderRadius:999 }}>{entry.classCode}</span>
                      <span style={{ background:'#F9FAFB', border:'1px solid #E5E7EB', color:'#6B7280', fontSize:'0.67rem', fontWeight:600, padding:'0.12rem 0.5rem', borderRadius:999 }}>🎬 Film</span>
                    </div>
                    <div style={{ fontSize:'0.74rem', color:'var(--t-slate)' }}>
                      {entry.latestTs ? fmtDate(entry.latestTs) + ' · ' : ''}
                      {entry.clips.length}/{entry.totalAnimals} animals · {entry.clips.length} clip{entry.clips.length !== 1 ? 's' : ''}
                    </div>
                  </div>
                  <div style={{ display:'flex', gap:'0.4rem', flexShrink:0, flexWrap:'wrap' }}>
                    <button onClick={() => handleExpand(entry)}
                      style={{ padding:'0.38rem 0.75rem', borderRadius:'var(--t-r-pill)', border:'1px solid var(--t-stone)', background:'white', fontSize:'0.75rem', fontWeight:600, cursor:'pointer', color:'var(--t-deep)', whiteSpace:'nowrap' }}>
                      ▶ Clips ({entry.clips.length})
                    </button>
                    <button onClick={() => handleWatch(entry)} disabled={isBusy}
                      style={{ padding:'0.38rem 0.75rem', borderRadius:'var(--t-r-pill)', border:'1px solid var(--t-stone)', background:'white', fontSize:'0.75rem', fontWeight:600, cursor: isBusy ? 'not-allowed' : 'pointer', color:'var(--t-deep)', opacity: isBusy ? 0.6 : 1 }}>
                      {isBusy ? '…' : 'Watch'}
                    </button>
                    <Mp4Button busy={!!mp4Busy[`${entry.docId}_film`]}
                      onRun={async () => {
                        const { docUrl } = await ensureUrls(entry);
                        if (!docUrl) { window.alert('No documentary file found in Storage for this student yet.'); return; }
                        runMp4(`${entry.docId}_film`, docUrl, zzFile(entry, '-documentary'));
                      }} />
                    <button onClick={() => handleCopy(entry)} disabled={isBusy}
                      style={{ padding:'0.38rem 0.85rem', borderRadius:'var(--t-r-pill)', border:'none', background: copied === entry.docId ? '#22C55E' : GREEN, color:'white', fontSize:'0.75rem', fontWeight:700, cursor: isBusy ? 'not-allowed' : 'pointer', whiteSpace:'nowrap', transition:'background 0.2s', opacity: isBusy ? 0.6 : 1 }}>
                      {isBusy ? '…' : copied === entry.docId ? '✓ Copied!' : 'Copy URL'}
                    </button>
                  </div>
                </div>

                {expandedId === entry.docId && (
                  <div style={{ marginTop:'0.85rem', paddingTop:'0.85rem', borderTop:'1px solid var(--t-stone)', display:'flex', flexDirection:'column', gap:'0.45rem' }}>
                    {isBusy && <div style={{ fontSize:'0.78rem', color:'var(--t-slate)' }}>Loading Storage URLs…</div>}
                    {/* Documentary */}
                    <div style={{ display:'flex', alignItems:'center', gap:'0.75rem', background:'rgba(46,125,85,0.08)', border:'1px solid rgba(46,125,85,0.2)', borderRadius:'var(--t-r-sm)', padding:'0.55rem 0.85rem' }}>
                      <div style={{ flex:1, minWidth:0 }}>
                        <div style={{ fontWeight:700, fontSize:'0.8rem', color:GREEN, marginBottom:'0.12rem' }}>🎬 Documentary (compiled)</div>
                        <div style={{ fontFamily:'monospace', fontSize:'0.68rem', color:'var(--t-slate)', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                          {cached?.docUrl || (isBusy ? '…' : 'No file in Storage yet')}
                        </div>
                      </div>
                      {cached?.docUrl && (
                        <Mp4Button small busy={!!mp4Busy[`${entry.docId}_docmp4`]}
                          onRun={() => runMp4(`${entry.docId}_docmp4`, cached.docUrl, zzFile(entry, '-documentary'))} />
                      )}
                      {cached?.docUrl && (
                        <button onClick={() => handleCopyClip(cached.docUrl, `${entry.docId}_doc`, entry.classCode)}
                          style={{ flexShrink:0, padding:'0.3rem 0.7rem', borderRadius:'var(--t-r-pill)', border:'none', background: copied === `${entry.docId}_doc` ? '#22C55E' : GREEN, color:'white', fontSize:'0.7rem', fontWeight:700, cursor:'pointer' }}>
                          {copied === `${entry.docId}_doc` ? '✓' : 'Copy'}
                        </button>
                      )}
                    </div>
                    {/* Per-animal clips */}
                    {entry.clips.map(clip => {
                      const clipKey = `${entry.docId}_${clip.animalId}`;
                      const clipUrl = cached?.clipUrls?.[clip.animalId];
                      return (
                        <div key={clip.animalId} style={{ display:'flex', alignItems:'center', gap:'0.75rem', background:'var(--t-chalk)', borderRadius:'var(--t-r-sm)', padding:'0.55rem 0.85rem' }}>
                          <div style={{ flex:1, minWidth:0 }}>
                            <div style={{ fontWeight:600, fontSize:'0.8rem', color:'var(--t-deep)', marginBottom:'0.12rem' }}>{clip.animalName}</div>
                            <div style={{ fontFamily:'monospace', fontSize:'0.68rem', color:'var(--t-slate)', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                              {clipUrl || (isBusy ? '…' : 'No clip in Storage yet')}
                            </div>
                          </div>
                          {clipUrl && (
                            <Mp4Button small busy={!!mp4Busy[`${clipKey}_mp4`]}
                              onRun={() => runMp4(`${clipKey}_mp4`, clipUrl, zzFile(entry, `-${clip.animalId}`))} />
                          )}
                          {clipUrl && (
                            <button onClick={() => handleCopyClip(clipUrl, clipKey, entry.classCode)}
                              style={{ flexShrink:0, padding:'0.3rem 0.7rem', borderRadius:'var(--t-r-pill)', border:'none', background: copied === clipKey ? '#22C55E' : GREEN, color:'white', fontSize:'0.7rem', fontWeight:700, cursor:'pointer' }}>
                              {copied === clipKey ? '✓' : 'Copy'}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Tab: Evolve → Films ──────────────────────────────────────────────────────
// Deliberately mirrors ZooSnoozAdminTab rather than sharing with it: the two modes store their
// clips under different shapes (`zoosnooz[animalId]` vs `evolve[chapterId]`) and Evolve has no
// badges or NFC tags. Same reasoning as the two stitchers — a shared abstraction here would let
// an Evolve change break the live ZooSnooz tab.
const EV_GOLD = '#B07D17';   // darkened from the app's #E8B33C, which is illegible on white

function EvolveFilmsTab({ classes }) {
  const [docs,       setDocs]       = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [expandedId, setExpandedId] = useState(null);
  const [urlCache,   setUrlCache]   = useState({});   // docId → { filmUrl, clipUrls }
  const [busy,       setBusy]       = useState({});   // docId → bool
  const [copied,     setCopied]     = useState(null);
  const [saving,     setSaving]     = useState(null);

  const fmtDate = (ts) => {
    if (!ts) return '';
    const d = ts instanceof Date ? ts : (ts.toDate?.() || new Date(ts));
    return d.toLocaleDateString('en-AU', { day:'numeric', month:'short', year:'numeric' }) + ', ' +
      d.toLocaleTimeString('en-AU', { hour:'2-digit', minute:'2-digit', hour12:true }).toLowerCase();
  };

  const loadList = async (includeAll = false) => {
    setLoading(true);
    const rows = [];
    const tokenWanted = [];
    try {
      const targets = includeAll ? classes : classes.filter(c => c.sessionType === 'evolve');
      for (const cls of targets) {
        const snap = await getDocs(collection(db, 'classes', cls.classCode, 'students'));
        snap.docs.forEach(d => {
          const sd = d.data();
          const ev = sd.evolve;
          if (!ev) return;

          const clips = [];
          let latestTs = null;
          EVOLVE_STORY_ORDER.forEach(c => {
            const e = ev[c.id];
            if (!e?.completed) return;
            const ts = e.timestamp?.toDate?.() || (e.timestamp ? new Date(e.timestamp) : null);
            clips.push({ chapterId: c.id, chapter: c.chapter, animalName: c.animalName, clipURL: e.clipURL || null });
            if (ts && (!latestTs || ts > latestTs)) latestTs = ts;
          });

          const filmURL = ev.filmURL || null;
          if (!filmURL && !clips.length) return;
          tokenWanted.push(`${cls.classCode}_${d.id}`);

          const completedAt = ev.completedAt?.toDate?.() || null;
          rows.push({
            docId: `${cls.classCode}_${d.id}`,
            studentDocId: d.id,
            // Evolve stores no real names — students are animal aliases, which is what the
            // pledge certificates and the Advice Wall are attributed to as well.
            name: sd.name || d.id,
            classCode: cls.classCode,
            clips,
            filmURL,
            complete: !!ev.sessionCompleted,
            latestTs: completedAt || latestTs,
          });
        });
      }
      // Souvenir tokens live on the keepsake doc, not the student doc, so they are read in one
      // pass afterwards rather than inside the per-student loop.
      await Promise.all(tokenWanted.map(async id => {
        try {
          const snap = await getDoc(doc(db, 'evolve_docs', id));
          const tok = snap.exists() ? snap.data().souvenirToken : null;
          const row = rows.find(r => r.docId === id);
          if (row && tok) row.souvenirToken = tok;
        } catch { /* no keepsake doc — student never tapped "Keep this film" */ }
      }));
      rows.sort((a, b) => (b.latestTs || 0) - (a.latestTs || 0));
      setDocs(rows);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  useEffect(() => { loadList(); }, [classes]);

  // Firestore holds the download URL for anything already submitted. Storage is only probed as a
  // fallback, for a student who filmed and stitched but never hit "Keep this film".
  const ensureUrls = async (entry) => {
    if (urlCache[entry.docId]) return urlCache[entry.docId];
    setBusy(prev => ({ ...prev, [entry.docId]: true }));
    const base = `evolve/${entry.classCode}/${entry.studentDocId}`;
    let filmUrl = entry.filmURL || null;
    // ⚠️ Probes with getMetadata and yields a PATH — see utils/mediaProbe.js. The old
    //    getDownloadURL probe minted a permanent link on every panel open.
    if (!filmUrl) filmUrl = await findMediaPath(base, 'film');
    const clipUrls = {};
    await Promise.all(entry.clips.map(async clip => {
      if (clip.clipURL) { clipUrls[clip.chapterId] = clip.clipURL; return; }
      const found = await findMediaPath(base, clip.chapterId);
      if (found) clipUrls[clip.chapterId] = found;
    }));
    const result = { filmUrl, clipUrls };
    setUrlCache(prev => ({ ...prev, [entry.docId]: result }));
    setBusy(prev => ({ ...prev, [entry.docId]: false }));
    return result;
  };

  const handleWatch = async (entry) => {
    const { filmUrl } = await ensureUrls(entry);
    if (filmUrl) {
      const u = await mintMediaUrl(filmUrl, entry.classCode);
      if (u) window.open(u, '_blank', 'noopener');
      else window.alert('That film could not be opened. The video itself is safe; the link needs renewing.');
    }
    else window.alert('No film file in Storage for this student yet.');
  };

  // The row's primary copy is the SOUVENIR link, not the raw film URL — that is the one that
  // goes on a tag, and the one that keeps working if the film is ever re-stitched. The raw film
  // URL is still copyable from the expander below.
  const handleCopySouvenir = (entry) => {
    const link = souvenirLink(entry);
    if (!link) { window.alert('No souvenir link yet — this student never tapped "Keep this film", so no keepsake record exists.'); return; }
    copyText(link, entry.docId);
  };

  // ⚠️ MINT BEFORE COPYING. Stored media is now a storage PATH, not a URL, so copying the raw
  //    value would put `evolve/ABC123/Quokka/film.webm` on the clipboard — useless, and confusing
  //    because it looks almost like a link. Minting also means what gets pasted into an email is a
  //    link that expires in an hour rather than one that works forever.
  const copyText = async (url, key) => {
    const link = await mintMediaUrl(url);
    if (!link) { window.alert('That link could not be prepared. The video itself is safe.'); return; }
    navigator.clipboard.writeText(link).then(() => {
      setCopied(key);
      setTimeout(() => setCopied(null), 2000);
    }).catch(() => window.prompt('Copy this URL:', link));
  };

  // A plain <a download> is ignored cross-origin — the browser navigates to the file instead of
  // saving it. Fetching to a blob forces a real download, and works because the bucket now has a
  // CORS policy (see cors.json). Falls back to opening the file if the fetch is blocked.
  const download = async (url, filename, key) => {
    if (!url) return;
    setSaving(key);
    try {
      // Minted first: the permanent download tokens were revoked on 2026-10-03, so a stored URL
      // is a 401. mintMediaUrl returns null rather than handing back that dead link.
      const signed = await mintMediaUrl(url);
      if (!signed) throw new Error('could not mint a link');
      const res = await fetch(signed);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const obj = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = obj; a.download = filename;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(obj), 10000);
    } catch (e) {
      console.warn('[evolve] download failed, opening instead:', e);
      const u = await mintMediaUrl(url);
      if (u) window.open(u, '_blank', 'noopener');
      else window.alert('That file could not be downloaded. The video itself is safe; the link needs renewing.');
    } finally { setSaving(null); }
  };

  const safeName = (s) => String(s).replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '');
  const fileFor = (url, entry, suffix) => {
    const ext = /\.mp4/i.test(url || '') ? 'mp4' : 'webm';
    return `evolve-${safeName(entry.classCode)}-${safeName(entry.name)}${suffix}.${ext}`;
  };

  // ⚠️ The ↓ button beside this saves the ORIGINAL, which for every student recording is a WebM
  //    that will not open outside a browser. This one converts first. Keyed per row so one
  //    running conversion does not grey out the others.
  const [mp4Busy, setMp4Busy] = useState({});
  const mp4Name = (entry, suffix) => `evolve-${safeName(entry.classCode)}-${safeName(entry.name)}${suffix}.mp4`;
  const runMp4 = async (key, path, filename) => {
    setMp4Busy(p => ({ ...p, [key]: true }));
    try { await downloadAsMp4(path, filename); }
    catch (e) { window.alert(e.message); }
    finally { setMp4Busy(p => ({ ...p, [key]: false })); }
  };

  const handleExpand = (entry) => {
    const next = expandedId === entry.docId ? null : entry.docId;
    setExpandedId(next);
    if (next) ensureUrls(entry);
  };

  // Shared with the student app so a tag written on either side carries the identical URL —
  // see utils/evolveSouvenir.js for why the host is hard-coded.
  const souvenirLink = (entry) => evolveSouvenirLink(entry.classCode, entry.studentDocId, entry.souvenirToken);

  const btn = { padding:'0.38rem 0.75rem', borderRadius:'var(--t-r-pill)', border:'1px solid var(--t-stone)', background:'white', fontSize:'0.75rem', fontWeight:600, cursor:'pointer', color:'var(--t-deep)', whiteSpace:'nowrap' };

  return (
    <div>
      <div style={{ display:'flex', alignItems:'flex-start', justifyContent:'space-between', marginBottom:'1.25rem', gap:'1rem', flexWrap:'wrap' }}>
        <div>
          <h2 style={{ fontSize:'1.3rem', fontWeight:800, color:'var(--t-deep)', margin:'0 0 0.2rem' }}>✦ Evolve Films</h2>
          <p style={{ fontSize:'0.82rem', color:'var(--t-slate)', margin:0 }}>
            Watch, download or copy a link to any student&apos;s film. Students are listed by their animal alias — Evolve stores no real names.
          </p>
        </div>
        <div style={{ display:'flex', gap:'0.45rem' }}>
          <button onClick={() => loadList(false)} style={btn}>↻ Refresh</button>
          <button onClick={() => loadList(true)}  style={{ ...btn, color:'var(--t-slate)' }}>⟳ Scan all classes</button>
        </div>
      </div>

      {loading && (
        <div style={{ textAlign:'center', padding:'3rem', color:'var(--t-slate)', fontSize:'0.85rem' }}>
          <div style={{ width:28, height:28, border:'3px solid var(--t-stone)', borderTop:`3px solid ${EV_GOLD}`, borderRadius:'50%', animation:'spin 0.8s linear infinite', margin:'0 auto 0.75rem' }} />
          Loading films…
        </div>
      )}

      {!loading && docs.length === 0 && (
        <div style={{ textAlign:'center', padding:'3rem', color:'var(--t-ash)' }}>
          <div style={{ fontSize:'2.5rem', marginBottom:'0.75rem' }}>✦</div>
          <p style={{ margin:0, fontSize:'0.9rem' }}>No Evolve films yet.</p>
          <p style={{ margin:'0.4rem 0 0', fontSize:'0.78rem', color:'var(--t-slate)' }}>Try &quot;Scan all classes&quot; to look beyond classes marked as Evolve.</p>
        </div>
      )}

      {!loading && docs.length > 0 && (
        <div style={{ display:'flex', flexDirection:'column', gap:'0.6rem' }}>
          {docs.map(entry => {
            const cached = urlCache[entry.docId];
            const isBusy = busy[entry.docId];
            return (
              <div key={entry.docId} style={{ background:'white', border:'1px solid var(--t-stone)', borderRadius:'var(--t-r-md)', padding:'1rem 1.25rem', boxShadow:'var(--t-shadow-sm)' }}>
                <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:'0.75rem', flexWrap:'wrap' }}>
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ display:'flex', alignItems:'center', gap:'0.45rem', marginBottom:'0.3rem', flexWrap:'wrap' }}>
                      <span style={{ fontWeight:700, color:'#4B3F8C', fontSize:'0.95rem' }}>{entry.name}</span>
                      <span style={{ background:'#F0FFF4', border:'1px solid #BBF7D0', color:'#166534', fontSize:'0.67rem', fontWeight:700, padding:'0.12rem 0.5rem', borderRadius:999 }}>{entry.classCode}</span>
                      {entry.complete
                        ? <span style={{ background:'#FEF6E0', border:`1px solid ${EV_GOLD}44`, color:EV_GOLD, fontSize:'0.67rem', fontWeight:700, padding:'0.12rem 0.5rem', borderRadius:999 }}>✦ Film kept</span>
                        : <span style={{ background:'#F9FAFB', border:'1px solid #E5E7EB', color:'#6B7280', fontSize:'0.67rem', fontWeight:600, padding:'0.12rem 0.5rem', borderRadius:999 }}>In progress</span>}
                    </div>
                    <div style={{ fontSize:'0.74rem', color:'var(--t-slate)' }}>
                      {entry.latestTs ? fmtDate(entry.latestTs) + ' · ' : ''}
                      {entry.clips.length}/{EVOLVE_STORY_ORDER.length} chapters
                    </div>
                  </div>
                  <div style={{ display:'flex', gap:'0.4rem', flexShrink:0, flexWrap:'wrap' }}>
                    <button onClick={() => handleExpand(entry)} style={btn}>
                      ▶ Chapters ({entry.clips.length})
                    </button>
                    <button onClick={() => handleWatch(entry)} disabled={isBusy}
                      style={{ ...btn, cursor: isBusy ? 'not-allowed' : 'pointer', opacity: isBusy ? 0.6 : 1 }}>
                      {isBusy ? '…' : 'Watch'}
                    </button>
                    <button onClick={async () => { const { filmUrl } = await ensureUrls(entry); filmUrl ? download(filmUrl, fileFor(filmUrl, entry, '-film'), entry.docId) : window.alert('No film file in Storage for this student yet.'); }}
                      disabled={isBusy || saving === entry.docId}
                      style={{ ...btn, cursor: (isBusy || saving === entry.docId) ? 'not-allowed' : 'pointer', opacity: (isBusy || saving === entry.docId) ? 0.6 : 1 }}>
                      {saving === entry.docId ? 'Saving…' : '↓ Download'}
                    </button>
                    <button onClick={() => handleCopySouvenir(entry)}
                      title="The short link for an NFC tag — resolves through the keepsake record, so it survives the film being re-uploaded"
                      style={{ padding:'0.38rem 0.85rem', borderRadius:'var(--t-r-pill)', border:'none', background: copied === entry.docId ? '#22C55E' : EV_GOLD, color:'white', fontSize:'0.75rem', fontWeight:700, cursor:'pointer', whiteSpace:'nowrap', transition:'background 0.2s' }}>
                      {copied === entry.docId ? '✓ Copied!' : '🔗 Copy souvenir link'}
                    </button>
                  </div>
                </div>

                {expandedId === entry.docId && (
                  <div style={{ marginTop:'0.85rem', paddingTop:'0.85rem', borderTop:'1px solid var(--t-stone)', display:'flex', flexDirection:'column', gap:'0.45rem' }}>
                    {isBusy && <div style={{ fontSize:'0.78rem', color:'var(--t-slate)' }}>Loading Storage URLs…</div>}

                    {/* Souvenir link — the one to put on a tag */}
                    {(() => {
                      const link = souvenirLink(entry);
                      return (
                        <div style={{ display:'flex', alignItems:'center', gap:'0.75rem', background:'rgba(75,63,140,0.07)', border:'1px solid rgba(75,63,140,0.22)', borderRadius:'var(--t-r-sm)', padding:'0.55rem 0.85rem' }}>
                          <div style={{ flex:1, minWidth:0 }}>
                            <div style={{ fontWeight:700, fontSize:'0.8rem', color:'#4B3F8C', marginBottom:'0.12rem' }}>🔗 Souvenir link (for the NFC tag)</div>
                            <div style={{ fontFamily:'monospace', fontSize:'0.68rem', color:'var(--t-slate)', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                              {link || 'No keepsake doc — this student never tapped "Keep this film"'}
                            </div>
                          </div>
                          {link && (
                            <>
                              <button onClick={() => window.open(link, '_blank', 'noopener')} style={{ ...btn, flexShrink:0, padding:'0.3rem 0.7rem', fontSize:'0.7rem' }}>Open</button>
                              <button onClick={() => copyText(link, `${entry.docId}_souv`)}
                                style={{ flexShrink:0, padding:'0.3rem 0.7rem', borderRadius:'var(--t-r-pill)', border:'none', background: copied === `${entry.docId}_souv` ? '#22C55E' : '#4B3F8C', color:'white', fontSize:'0.7rem', fontWeight:700, cursor:'pointer' }}>
                                {copied === `${entry.docId}_souv` ? '✓' : 'Copy'}
                              </button>
                            </>
                          )}
                        </div>
                      );
                    })()}

                    {/* The stitched film */}
                    <div style={{ display:'flex', alignItems:'center', gap:'0.75rem', background:'rgba(176,125,23,0.08)', border:'1px solid rgba(176,125,23,0.22)', borderRadius:'var(--t-r-sm)', padding:'0.55rem 0.85rem' }}>
                      <div style={{ flex:1, minWidth:0 }}>
                        <div style={{ fontWeight:700, fontSize:'0.8rem', color:EV_GOLD, marginBottom:'0.12rem' }}>✦ The film (all five chapters)</div>
                        <div style={{ fontFamily:'monospace', fontSize:'0.68rem', color:'var(--t-slate)', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                          {cached?.filmUrl || (isBusy ? '…' : 'No file in Storage yet')}
                        </div>
                      </div>
                      {cached?.filmUrl && (
                        <>
                          <button onClick={() => download(cached.filmUrl, fileFor(cached.filmUrl, entry, '-film'), `${entry.docId}_film_dl`)}
                            style={{ ...btn, flexShrink:0, padding:'0.3rem 0.7rem', fontSize:'0.7rem' }}>
                            {saving === `${entry.docId}_film_dl` ? '…' : '↓'}
                          </button>
                          <Mp4Button small busy={!!mp4Busy[`${entry.docId}_film_mp4`]}
                            onRun={() => runMp4(`${entry.docId}_film_mp4`, cached.filmUrl, mp4Name(entry, '-film'))} />
                          <button onClick={() => copyText(cached.filmUrl, `${entry.docId}_film`)}
                            style={{ flexShrink:0, padding:'0.3rem 0.7rem', borderRadius:'var(--t-r-pill)', border:'none', background: copied === `${entry.docId}_film` ? '#22C55E' : EV_GOLD, color:'white', fontSize:'0.7rem', fontWeight:700, cursor:'pointer' }}>
                            {copied === `${entry.docId}_film` ? '✓' : 'Copy'}
                          </button>
                        </>
                      )}
                    </div>

                    {/* Per-chapter clips, in story order */}
                    {entry.clips.map(clip => {
                      const key = `${entry.docId}_${clip.chapterId}`;
                      const url = cached?.clipUrls?.[clip.chapterId];
                      return (
                        <div key={clip.chapterId} style={{ display:'flex', alignItems:'center', gap:'0.75rem', background:'var(--t-chalk)', borderRadius:'var(--t-r-sm)', padding:'0.55rem 0.85rem' }}>
                          <div style={{ flex:1, minWidth:0 }}>
                            <div style={{ fontWeight:600, fontSize:'0.8rem', color:'var(--t-deep)', marginBottom:'0.12rem' }}>
                              {clip.chapter} <span style={{ fontWeight:400, color:'var(--t-slate)' }}>· {clip.animalName}</span>
                            </div>
                            <div style={{ fontFamily:'monospace', fontSize:'0.68rem', color:'var(--t-slate)', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                              {url || (isBusy ? '…' : 'No clip in Storage yet')}
                            </div>
                          </div>
                          {url && (
                            <>
                              <button onClick={() => download(url, fileFor(url, entry, `-${clip.chapterId}`), `${key}_dl`)}
                                style={{ ...btn, flexShrink:0, padding:'0.3rem 0.7rem', fontSize:'0.7rem' }}>
                                {saving === `${key}_dl` ? '…' : '↓'}
                              </button>
                              <Mp4Button small busy={!!mp4Busy[`${key}_mp4`]}
                                onRun={() => runMp4(`${key}_mp4`, url, mp4Name(entry, `-${clip.chapterId}`))} />
                              <button onClick={() => copyText(url, key)}
                                style={{ flexShrink:0, padding:'0.3rem 0.7rem', borderRadius:'var(--t-r-pill)', border:'none', background: copied === key ? '#22C55E' : EV_GOLD, color:'white', fontSize:'0.7rem', fontWeight:700, cursor:'pointer' }}>
                                {copied === key ? '✓' : 'Copy'}
                              </button>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Sub-tab control ──────────────────────────────────────────────────────────
// A segmented pill, deliberately different from the underlined top-level tab bar so the two
// levels never read as the same control. Used by every grouping wrapper below.
function SubTabs({ items, value, onChange }) {
  return (
    <div style={{ display:'inline-flex', gap:'0.25rem', padding:'0.25rem', marginBottom:'1.25rem',
      background:'var(--t-chalk)', border:'1px solid var(--t-stone)', borderRadius:'var(--t-r-pill)' }}>
      {items.map(([val, label]) => (
        <button key={val} onClick={() => onChange(val)}
          style={{ padding:'0.42rem 1rem', borderRadius:'var(--t-r-pill)', border:'none', cursor:'pointer',
            background: value === val ? 'white' : 'transparent',
            color: value === val ? 'var(--t-deep)' : 'var(--t-slate)',
            fontWeight: value === val ? 700 : 500, fontSize:'0.8rem', fontFamily:'inherit',
            boxShadow: value === val ? 'var(--t-shadow-sm)' : 'none', transition:'background 0.15s, color 0.15s' }}>
          {label}
        </button>
      ))}
    </div>
  );
}

// ─── Tab: Evolve (wrapper) ────────────────────────────────────────────────────
// Films and Pledges are two views of one programme, so they sit together. The Advice Wall joins
// them here when it is built.
function EvolveTab({ classes }) {
  const [sub, setSub] = useState('films');
  return (
    <div>
      <SubTabs value={sub} onChange={setSub} items={[['films', '🎬 Films'], ['pledges', '🖨 Pledges']]} />
      {sub === 'films'   && <EvolveFilmsTab classes={classes} />}
      {sub === 'pledges' && <EvolvePledgesTab classes={classes} />}
    </div>
  );
}

// ─── Tab: Wildest Dreams → Films ──────────────────────────────────────────────
// ⚠️ A DELIBERATE COPY of EvolveFilmsTab, not a shared component — the same reasoning as the
//    three stitchers and the two parent letters. The two modes store their clips under
//    different shapes (`evolve[chapterId]` vs `wildestDreams[stopId]`), WD has captions where
//    Evolve has reflections, and a shared abstraction would let a change to one break the
//    other. 🚫 Do not refactor these two into one.
//
// ⚠️⚠️ UNTIL NOW THE STAFF PORTAL COULD NOT PLAY A WILDEST DREAMS FILM AT ALL. It had an
//    analytics VIEW for the mode and nothing to put in it, in a mode that is entirely video.
//
// ⚠️ NOTHING NUMERIC, and that is deliberate. WD has no points, badges, quizzes or marks by
//    design. "3 of 8 stops" is what a student CHOSE to film, never a target — every stop is
//    skippable, so a student who filmed three has not failed at anything. 🚫 Never add a
//    completion percentage or a stat card here.
const WD_GREEN = '#1A5238';

function WildestDreamsFilmsTab({ classes }) {
  const [docs,       setDocs]       = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [expandedId, setExpandedId] = useState(null);
  const [urlCache,   setUrlCache]   = useState({});   // docId → { filmUrl, clipUrls }
  const [busy,       setBusy]       = useState({});
  const [copied,     setCopied]     = useState(null);
  const [saving,     setSaving]     = useState(null);
  const [mp4Busy,    setMp4Busy]    = useState({});

  const fmtWhen = (ts) => {
    if (!ts) return '';
    const d = ts instanceof Date ? ts : (ts.toDate?.() || new Date(ts));
    return d.toLocaleDateString('en-AU', { day:'numeric', month:'short', year:'numeric' });
  };

  const loadList = async () => {
    setLoading(true);
    const rows = [];
    try {
      for (const cls of classes.filter(c => c.sessionType === 'wildest-dreams')) {
        const snap = await getDocs(collection(db, 'classes', cls.classCode, 'students'));
        snap.docs.forEach(d => {
          const sd = d.data();
          const wd = sd.wildestDreams;
          if (!wd) return;

          const clips = [];
          WD_STOPS.forEach(stop => {
            const c = wd[stop.id];
            if (!c?.clipURL) return;
            clips.push({ stopId: stop.id, name: stop.name, caption: c.caption || '', clipURL: c.clipURL });
          });
          if (!wd.filmURL && !clips.length) return;

          rows.push({
            docId: `${cls.classCode}_${d.id}`,
            studentDocId: d.id,
            // No real names anywhere in this project — students pick an animal alias.
            name: sd.name || d.id,
            classCode: cls.classCode,
            clips,
            filmURL: wd.filmURL || null,
            // ⚠️ Read off the STUDENT doc, unlike Evolve which needs a second pass over its
            //    keepsake collection: WD writes the token to both places on submit.
            souvenirToken: wd.souvenirToken || null,
            when: wd.completedAt?.toDate?.() || null,
          });
        });
      }
      rows.sort((a, b) => (b.when || 0) - (a.when || 0));
      setDocs(rows);
    } catch (e) { console.error('[wd staff] load failed:', e); }
    finally { setLoading(false); }
  };

  useEffect(() => { loadList(); }, [classes]);

  // ⚠️ getMetadata, never getDownloadURL — the probe must not mint a permanent public link to
  //    a child's video as a side effect of answering. See utils/mediaProbe.js.
  const ensureUrls = async (entry) => {
    if (urlCache[entry.docId]) return urlCache[entry.docId];
    setBusy(prev => ({ ...prev, [entry.docId]: true }));
    const base = `wildestDreams/${entry.classCode}/${entry.studentDocId}`;
    let filmUrl = entry.filmURL || null;
    if (!filmUrl) filmUrl = await findMediaPath(base, 'film');
    const clipUrls = {};
    await Promise.all(entry.clips.map(async clip => {
      if (clip.clipURL) { clipUrls[clip.stopId] = clip.clipURL; return; }
      const found = await findMediaPath(base, clip.stopId);
      if (found) clipUrls[clip.stopId] = found;
    }));
    const result = { filmUrl, clipUrls };
    setUrlCache(prev => ({ ...prev, [entry.docId]: result }));
    setBusy(prev => ({ ...prev, [entry.docId]: false }));
    return result;
  };

  // ⚠️ mintMediaUrl returns null when it cannot mint. Opening the stored value instead would
  //    open a dead tab — the permanent tokens were revoked on 2026-10-03.
  const open = async (path, what) => {
    if (!path) { window.alert(`No ${what} in Storage for this student yet.`); return; }
    const u = await mintMediaUrl(path);
    if (u) window.open(u, '_blank', 'noopener');
    else window.alert('That file could not be opened. The video itself is safe; the link needs renewing.');
  };

  const copy = async (value, key, { mint = true } = {}) => {
    const text = mint ? await mintMediaUrl(value) : value;
    if (!text) { window.alert('That link could not be prepared. The video itself is safe.'); return; }
    navigator.clipboard.writeText(text)
      .then(() => { setCopied(key); setTimeout(() => setCopied(null), 2000); })
      .catch(() => window.prompt('Copy this:', text));
  };

  // A cross-origin <a download> navigates to the file instead of saving it; fetching to a blob
  // forces a real save, and works because the bucket carries a CORS policy (cors.json).
  const download = async (path, filename, key) => {
    if (!path) return;
    setSaving(key);
    try {
      const signed = await mintMediaUrl(path);
      if (!signed) throw new Error('could not mint a link');
      const r = await fetch(signed);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const obj = URL.createObjectURL(await r.blob());
      const a = Object.assign(document.createElement('a'), { href: obj, download: filename });
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(obj), 10000);
    } catch (e) {
      console.warn('[wd staff] download failed, opening instead:', e);
      const u = await mintMediaUrl(path);
      if (u) window.open(u, '_blank', 'noopener');
      else window.alert('That file could not be downloaded. The video itself is safe.');
    } finally { setSaving(null); }
  };

  const safe = (x) => String(x).replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '');
  const fileFor = (path, entry, suffix) =>
    `wildest-dreams-${safe(entry.classCode)}-${safe(entry.name)}${suffix}.${/\.mp4/i.test(path || '') ? 'mp4' : 'webm'}`;
  const mp4Name = (entry, suffix) => `wildest-dreams-${safe(entry.classCode)}-${safe(entry.name)}${suffix}.mp4`;
  const runMp4 = async (key, path, filename) => {
    setMp4Busy(p => ({ ...p, [key]: true }));
    try { await downloadAsMp4(path, filename); }
    catch (e) { window.alert(e.message); }
    finally { setMp4Busy(p => ({ ...p, [key]: false })); }
  };

  const pill = { padding:'0.38rem 0.75rem', borderRadius:'var(--t-r-pill)', border:'1px solid var(--t-stone)', background:'white', fontSize:'0.75rem', fontWeight:600, cursor:'pointer', color:'var(--t-deep)', whiteSpace:'nowrap' };

  return (
    <div>
      <div style={{ marginBottom:'1.25rem' }}>
        <h2 style={{ fontSize:'1.3rem', fontWeight:800, color:'var(--t-deep)', margin:'0 0 0.2rem' }}>🎬 Wildest Dreams Films</h2>
        <p style={{ fontSize:'0.82rem', color:'var(--t-slate)', margin:0 }}>
          Watch, download or copy a link to any student&apos;s film, and every clip that went into it.
          Students are listed by their animal alias.
        </p>
      </div>

      {loading ? (
        <div style={{ padding:'2rem', textAlign:'center', color:'var(--t-slate)' }}>Loading films…</div>
      ) : !docs.length ? (
        <div style={{ padding:'2rem', textAlign:'center', color:'var(--t-slate)', background:'var(--t-chalk)', borderRadius:'var(--t-r-md)' }}>
          No Wildest Dreams films yet. They appear here as students finish them.
        </div>
      ) : (
        <div style={{ display:'flex', flexDirection:'column', gap:'0.6rem' }}>
          {docs.map(entry => {
            const cached = urlCache[entry.docId];
            const isBusy = !!busy[entry.docId];
            return (
              <div key={entry.docId} style={{ background:'white', border:'1px solid var(--t-stone)', borderRadius:'var(--t-r-md)', padding:'0.85rem 1rem' }}>
                <div style={{ display:'flex', alignItems:'flex-start', justifyContent:'space-between', gap:'1rem', flexWrap:'wrap' }}>
                  <div style={{ minWidth:0 }}>
                    <div style={{ display:'flex', alignItems:'center', gap:'0.45rem', marginBottom:'0.3rem', flexWrap:'wrap' }}>
                      <span style={{ fontWeight:700, color:WD_GREEN, fontSize:'0.95rem' }}>{entry.name}</span>
                      <span style={{ background:'#F0FFF4', border:'1px solid #BBF7D0', color:'#166534', fontSize:'0.67rem', fontWeight:700, padding:'0.12rem 0.5rem', borderRadius:999 }}>{entry.classCode}</span>
                      {entry.filmURL && <span style={{ background:'#F9FAFB', border:'1px solid #E5E7EB', color:'#6B7280', fontSize:'0.67rem', fontWeight:600, padding:'0.12rem 0.5rem', borderRadius:999 }}>🎬 Film</span>}
                    </div>
                    <div style={{ fontSize:'0.74rem', color:'var(--t-slate)' }}>
                      {entry.when ? fmtWhen(entry.when) + ' · ' : ''}
                      {/* ⚠️ Of EIGHT STOPS, not of a target — every stop is skippable by design. */}
                      {entry.clips.length} clip{entry.clips.length !== 1 ? 's' : ''} of {WD_STOPS.length} stops
                    </div>
                  </div>
                  <div style={{ display:'flex', gap:'0.4rem', flexShrink:0, flexWrap:'wrap' }}>
                    {/* ⚠️ Probe Storage on OPEN only. `setExpandedId(...) || ensureUrls(...)`
                        looks equivalent and is not: setState returns undefined, so the probe
                        also fired on every collapse. Same shape as Evolve's handleExpand. */}
                    <button onClick={() => { const next = expandedId === entry.docId ? null : entry.docId; setExpandedId(next); if (next) ensureUrls(entry); }} style={pill}>
                      ▶ Clips ({entry.clips.length})
                    </button>
                    <button disabled={isBusy} style={{ ...pill, opacity: isBusy ? 0.6 : 1 }}
                      onClick={async () => { const { filmUrl } = await ensureUrls(entry); open(filmUrl, 'film'); }}>
                      {isBusy ? '…' : 'Watch'}
                    </button>
                    <button disabled={isBusy} style={{ ...pill, opacity: isBusy ? 0.6 : 1 }}
                      onClick={async () => { const { filmUrl } = await ensureUrls(entry); filmUrl ? download(filmUrl, fileFor(filmUrl, entry, '-film'), entry.docId) : window.alert('No film in Storage for this student yet.'); }}>
                      {saving === entry.docId ? '…' : '↓'}
                    </button>
                    <Mp4Button busy={!!mp4Busy[`${entry.docId}_film`]}
                      onRun={async () => {
                        const { filmUrl } = await ensureUrls(entry);
                        if (!filmUrl) { window.alert('No film in Storage for this student yet.'); return; }
                        runMp4(`${entry.docId}_film`, filmUrl, mp4Name(entry, '-film'));
                      }} />
                  </div>
                </div>

                {expandedId === entry.docId && (
                  <div style={{ marginTop:'0.85rem', paddingTop:'0.85rem', borderTop:'1px solid var(--t-stone)', display:'flex', flexDirection:'column', gap:'0.45rem' }}>
                    {isBusy && <div style={{ fontSize:'0.78rem', color:'var(--t-slate)' }}>Loading Storage paths…</div>}

                    {/* ⚠️ Only rendered when a token exists. A film made before the souvenir
                        route was built on 2026-10-02 has none, and a fabricated link sends a
                        family to "Code not found". */}
                    {entry.souvenirToken && (
                      <div style={{ display:'flex', alignItems:'center', gap:'0.75rem', background:'rgba(26,82,56,0.06)', border:'1px solid rgba(26,82,56,0.18)', borderRadius:'var(--t-r-sm)', padding:'0.55rem 0.85rem' }}>
                        <div style={{ flex:1, minWidth:0 }}>
                          <div style={{ fontWeight:700, fontSize:'0.8rem', color:WD_GREEN, marginBottom:'0.12rem' }}>🔗 Keepsake link</div>
                          <div style={{ fontFamily:'monospace', fontSize:'0.68rem', color:'var(--t-slate)', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                            {wildestDreamsSouvenirLink(entry.classCode, entry.studentDocId, entry.souvenirToken)}
                          </div>
                        </div>
                        <button style={{ flexShrink:0, padding:'0.3rem 0.7rem', borderRadius:'var(--t-r-pill)', border:'none', background: copied === `${entry.docId}_souv` ? '#22C55E' : WD_GREEN, color:'white', fontSize:'0.7rem', fontWeight:700, cursor:'pointer' }}
                          onClick={() => copy(wildestDreamsSouvenirLink(entry.classCode, entry.studentDocId, entry.souvenirToken), `${entry.docId}_souv`, { mint:false })}>
                          {copied === `${entry.docId}_souv` ? '✓' : 'Copy'}
                        </button>
                      </div>
                    )}

                    {entry.clips.map(clip => {
                      const key = `${entry.docId}_${clip.stopId}`;
                      const url = cached?.clipUrls?.[clip.stopId];
                      return (
                        <div key={clip.stopId} style={{ display:'flex', alignItems:'center', gap:'0.75rem', background:'var(--t-chalk)', borderRadius:'var(--t-r-sm)', padding:'0.55rem 0.85rem' }}>
                          <div style={{ flex:1, minWidth:0 }}>
                            <div style={{ fontWeight:600, fontSize:'0.8rem', color:'var(--t-deep)', marginBottom:'0.12rem' }}>
                              {clip.name}
                              {/* ⚠️ The caption is the student's OWN chosen words. For a student
                                  with little or no speech it may be the only language attached
                                  to their work, so it is shown, never hidden behind a hover. */}
                              {clip.caption && <span style={{ fontWeight:400, color:'var(--t-slate)' }}> · {clip.caption}</span>}
                            </div>
                            <div style={{ fontFamily:'monospace', fontSize:'0.68rem', color:'var(--t-slate)', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                              {url || (isBusy ? '…' : 'No clip in Storage yet')}
                            </div>
                          </div>
                          {url && (
                            <>
                              <button style={{ ...pill, padding:'0.3rem 0.7rem', fontSize:'0.7rem' }} onClick={() => open(url, 'clip')}>Watch</button>
                              <button style={{ ...pill, padding:'0.3rem 0.7rem', fontSize:'0.7rem' }}
                                onClick={() => download(url, fileFor(url, entry, `-${clip.stopId}`), `${key}_dl`)}>
                                {saving === `${key}_dl` ? '…' : '↓'}
                              </button>
                              <Mp4Button small busy={!!mp4Busy[`${key}_mp4`]}
                                onRun={() => runMp4(`${key}_mp4`, url, mp4Name(entry, `-${clip.stopId}`))} />
                              <button style={{ flexShrink:0, padding:'0.3rem 0.7rem', borderRadius:'var(--t-r-pill)', border:'none', background: copied === key ? '#22C55E' : WD_GREEN, color:'white', fontSize:'0.7rem', fontWeight:700, cursor:'pointer' }}
                                onClick={() => copy(url, key)}>
                                {copied === key ? '✓' : 'Copy'}
                              </button>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Tab: Programmes (wrapper) ────────────────────────────────────────────────
// ZooSnooz, Evolve and ZooYard are the same job three times over: per-programme student output.
// Nobody needs two of them at once, so they were three top-level tabs competing for the same
// attention. Pure grouping — each view is untouched.
function ProgrammesTab({ classes }) {
  const [sub, setSub] = useState('zoosnooz');
  return (
    <div>
      <SubTabs value={sub} onChange={setSub}
        items={[['zoosnooz', '🌙 ZooSnooz'], ['evolve', '✦ Evolve'], ['zooyard', '🌳 ZooYard'], ['wildest', '🎬 Wildest Dreams']]} />
      {sub === 'zoosnooz' && <ZooSnoozAdminTab classes={classes} />}
      {sub === 'evolve'   && <EvolveTab classes={classes} />}
      {sub === 'zooyard'  && <ZooYardAdminTab classes={classes} />}
      {sub === 'wildest'  && <WildestDreamsFilmsTab classes={classes} />}
    </div>
  );
}

// ─── Tab: Manage (wrapper) ────────────────────────────────────────────────────
// Set-up screens rather than student work: lesson links, challenges, device bookings and teacher
// accounts. All configure-occasionally, so they were four top-level tabs sitting at the same
// level as the daily ones. Pure grouping — each view is untouched.
// ⚠️ Pre/Post Lessons was REMOVED on 2026-11-26 (Cameron), after the teacher-side entry
//    points went the same way: that content lives in Wildly now. The `prePostLinks`
//    collection and its documents are UNTOUCHED — nothing was deleted from Firestore, so
//    the links are recoverable if this is ever wanted back.
// 🚫 Do not re-add this tab without a reader for it. `ResourceHubScreen` still reads the
//    collection but has no entry point on the teacher side any more.
function ManageTab({ classes }) {
  const [sub, setSub] = useState('challenges');
  return (
    <div>
      <SubTabs value={sub} onChange={setSub}
        items={[['challenges', 'Challenges'], ['bookings', 'Bookings'], ['users', 'Users']]} />
      {sub === 'challenges' && <ChallengesTab />}
      {sub === 'bookings'   && <BookingsTab />}
      {sub === 'users'      && <UsersTab classes={classes} />}
    </div>
  );
}

// ─── Tab: Evolve → Pledges ────────────────────────────────────────────────────
// `openEvolveCertificates` builds a self-contained HTML document and opens it in a new tab to
// print or save as PDF — the same util the teacher portal uses, so a certificate printed from
// here is identical to one printed by the school. It takes a single-item array happily, which is
// what the per-student print button passes.
//
// A certificate carries all five statements, each under its own sentence starter. The koala
// pledge is still what this tab SHOWS at a glance, because "I will…" is the quotable one for a
// newsletter or a ceremony — but printing gives the student everything they wrote.
const EVOLVE_PLEDGE_ID = (EVOLVE_CHAPTERS.find(c => c.isPledge) || {}).id;

function EvolvePledgesTab({ classes }) {
  const [rows,     setRows]     = useState([]);   // one per class, with its pledges
  const [loading,  setLoading]  = useState(true);
  const [openCode, setOpenCode] = useState(null);
  const [search,   setSearch]   = useState('');

  const load = async (includeAll = false) => {
    setLoading(true);
    const out = [];
    try {
      const targets = includeAll ? classes : classes.filter(c => c.sessionType === 'evolve');
      for (const cls of targets) {
        const snap = await getDocs(collection(db, 'classes', cls.classCode, 'students'));
        const pledges = [];
        snap.docs.forEach(d => {
          const sd = d.data();
          const ev = sd.evolve || {};
          const reflections = {};
          EVOLVE_STORY_ORDER.forEach(c => { if (ev[c.id]?.reflection) reflections[c.id] = ev[c.id].reflection; });
          if (!Object.keys(reflections).length) return;
          // Attributed by animal alias, like the certificates themselves — Evolve keeps no
          // real names.
          pledges.push({ name: sd.name || d.id, reflections, pledge: reflections[EVOLVE_PLEDGE_ID] || '' });
        });
        if (!pledges.length) continue;
        pledges.sort((a, b) => a.name.localeCompare(b.name));
        out.push({
          classCode: cls.classCode,
          className: cls.className || '',
          schoolName: cls.schoolName || '',
          studentCount: snap.size,
          pledges,
        });
      }
      out.sort((a, b) => b.pledges.length - a.pledges.length);
      setRows(out);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [classes]);

  const q = search.trim().toLowerCase();
  const shown = !q ? rows : rows
    .map(r => ({ ...r, pledges: r.pledges.filter(p =>
      p.name.toLowerCase().includes(q) ||
      Object.values(p.reflections).some(t => t.toLowerCase().includes(q))) }))
    .filter(r => r.pledges.length ||
      r.classCode.toLowerCase().includes(q) ||
      r.className.toLowerCase().includes(q) ||
      r.schoolName.toLowerCase().includes(q));

  const totalPledges = rows.reduce((n, r) => n + r.pledges.length, 0);
  const btn = { padding:'0.38rem 0.85rem', borderRadius:'var(--t-r-pill)', border:'1px solid var(--t-stone)', background:'white', fontSize:'0.76rem', fontWeight:600, cursor:'pointer', color:'var(--t-deep)', whiteSpace:'nowrap' };
  const printBtn = { ...btn, border:'none', background:'linear-gradient(135deg,#C97B33,#8A4F1E)', color:'white', fontWeight:700 };

  return (
    <div>
      <div style={{ display:'flex', alignItems:'flex-start', justifyContent:'space-between', marginBottom:'1rem', gap:'1rem', flexWrap:'wrap' }}>
        <div>
          <h2 style={{ fontSize:'1.3rem', fontWeight:800, color:'var(--t-deep)', margin:'0 0 0.2rem' }}>🖨 Pledge Certificates</h2>
          <p style={{ fontSize:'0.82rem', color:'var(--t-slate)', margin:0 }}>
            The koala chapter&apos;s writing, one landscape A4 certificate per student. Opens in a new tab to print or save as PDF.
          </p>
        </div>
        <div style={{ display:'flex', gap:'0.45rem' }}>
          <button onClick={() => load(false)} style={btn}>↻ Refresh</button>
          <button onClick={() => load(true)}  style={{ ...btn, color:'var(--t-slate)' }}>⟳ Scan all classes</button>
        </div>
      </div>

      {!loading && rows.length > 0 && (
        <div style={{ display:'flex', alignItems:'center', gap:'0.75rem', marginBottom:'1rem', flexWrap:'wrap' }}>
          <input value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Search a pledge, alias, class or school…"
            style={{ flex:1, minWidth:220, padding:'0.5rem 0.85rem', borderRadius:'var(--t-r-pill)', border:'1px solid var(--t-stone)', fontSize:'0.82rem', fontFamily:'inherit', color:'var(--t-deep)' }} />
          <span style={{ fontSize:'0.76rem', color:'var(--t-slate)' }}>
            {totalPledges} pledge{totalPledges === 1 ? '' : 's'} across {rows.length} class{rows.length === 1 ? '' : 'es'}
          </span>
        </div>
      )}

      {loading && (
        <div style={{ textAlign:'center', padding:'3rem', color:'var(--t-slate)', fontSize:'0.85rem' }}>
          <div style={{ width:28, height:28, border:'3px solid var(--t-stone)', borderTop:'3px solid #C97B33', borderRadius:'50%', animation:'spin 0.8s linear infinite', margin:'0 auto 0.75rem' }} />
          Loading pledges…
        </div>
      )}

      {!loading && rows.length === 0 && (
        <div style={{ textAlign:'center', padding:'3rem', color:'var(--t-ash)' }}>
          <div style={{ fontSize:'2.5rem', marginBottom:'0.75rem' }}>🖨</div>
          <p style={{ margin:0, fontSize:'0.9rem' }}>No pledges written yet.</p>
          <p style={{ margin:'0.4rem 0 0', fontSize:'0.78rem', color:'var(--t-slate)' }}>Try &quot;Scan all classes&quot; to look beyond classes marked as Evolve.</p>
        </div>
      )}

      {!loading && shown.length > 0 && (
        <div style={{ display:'flex', flexDirection:'column', gap:'0.6rem' }}>
          {shown.map(r => (
            <div key={r.classCode} style={{ background:'white', border:'1px solid var(--t-stone)', borderRadius:'var(--t-r-md)', padding:'1rem 1.25rem', boxShadow:'var(--t-shadow-sm)' }}>
              <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:'0.75rem', flexWrap:'wrap' }}>
                <div style={{ flex:1, minWidth:0 }}>
                  <div style={{ display:'flex', alignItems:'center', gap:'0.45rem', marginBottom:'0.3rem', flexWrap:'wrap' }}>
                    <span style={{ fontWeight:700, color:'var(--t-deep)', fontSize:'0.95rem' }}>{r.className || r.classCode}</span>
                    <span style={{ background:'#F0FFF4', border:'1px solid #BBF7D0', color:'#166534', fontSize:'0.67rem', fontWeight:700, padding:'0.12rem 0.5rem', borderRadius:999 }}>{r.classCode}</span>
                  </div>
                  <div style={{ fontSize:'0.74rem', color:'var(--t-slate)' }}>
                    {r.schoolName ? r.schoolName + ' · ' : ''}
                    {r.pledges.length} of {r.studentCount} student{r.studentCount === 1 ? '' : 's'} have pledged
                  </div>
                </div>
                <div style={{ display:'flex', gap:'0.4rem', flexShrink:0, flexWrap:'wrap' }}>
                  <button onClick={() => setOpenCode(openCode === r.classCode ? null : r.classCode)} style={btn}>
                    {openCode === r.classCode ? '▾ Hide' : `▶ Read (${r.pledges.length})`}
                  </button>
                  <button onClick={() => openEvolveCertificates(r, r.pledges)} style={printBtn}
                    title="One landscape certificate per student, carrying all five chapters — print or save as PDF">
                    🖨 Print all ({r.pledges.length})
                  </button>
                </div>
              </div>

              {openCode === r.classCode && (
                <div style={{ marginTop:'0.85rem', paddingTop:'0.85rem', borderTop:'1px solid var(--t-stone)', display:'flex', flexDirection:'column', gap:'0.45rem' }}>
                  {r.pledges.map(p => (
                    <div key={p.name} style={{ display:'flex', alignItems:'flex-start', gap:'0.85rem', background:'var(--t-chalk)', borderRadius:'var(--t-r-sm)', padding:'0.65rem 0.9rem' }}>
                      <div style={{ flex:1, minWidth:0 }}>
                        <div style={{ fontWeight:700, fontSize:'0.8rem', color:'#4B3F8C', marginBottom:'0.2rem' }}>{p.name}</div>
                        {/* The lead is stored on the reflection already, so this reads as the
                            student wrote it: "I will …" */}
                        <div style={{ fontSize:'0.82rem', color:'var(--t-deep)', lineHeight:1.55 }}>
                          {p.pledge || <span style={{ color:'var(--t-ash)', fontStyle:'italic' }}>No pledge written — other chapters will still print.</span>}
                        </div>
                      </div>
                      <button onClick={() => openEvolveCertificates(r, [p])} style={{ ...printBtn, flexShrink:0, padding:'0.3rem 0.7rem', fontSize:'0.7rem' }}
                        title="Print just this certificate — all five chapters">
                        🖨
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {!loading && rows.length > 0 && shown.length === 0 && (
        <div style={{ textAlign:'center', padding:'2.5rem', color:'var(--t-ash)', fontSize:'0.85rem' }}>
          Nothing matches “{search}”.
        </div>
      )}
    </div>
  );
}

// ─── Tab: ZooYard ─────────────────────────────────────────────────────────────
function ZooYardAdminTab({ classes }) {
  const zyClasses = classes.filter(c => c.sessionType === 'zooyard');

  const [submissions, setSubmissions] = useState([]);
  const [filter,       setFilter]     = useState('pending');
  const [actioning,    setActioning]  = useState(null);
  const [lightbox,     setLightbox]   = useState(null);

  useEffect(() => {
    const q = query(collection(db, 'citizenScienceSubmissions'), orderBy('submittedAt', 'desc'));
    return onSnapshot(q, snap => setSubmissions(snap.docs.map(d => ({ id: d.id, ...d.data() }))));
  }, []);

  const approve = async (sub) => {
    setActioning(sub.id);
    try {
      await updateDoc(doc(db, 'citizenScienceSubmissions', sub.id), { status: 'approved', reviewedAt: serverTimestamp(), reviewedBy: 'staff' });
      if (sub.schoolName) {
        const sid = sub.schoolName.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
        await setDoc(doc(db, 'schools', sid), { name: sub.schoolName, totalPoints: increment(30), lastUpdated: serverTimestamp() }, { merge: true });
      }
    } catch (e) { alert('Approval failed: ' + e.message); }
    setActioning(null);
  };

  const deny = async (sub) => {
    if (!window.confirm(`Deny this citizen science submission from ${sub.studentName}?`)) return;
    setActioning(sub.id);
    try {
      await updateDoc(doc(db, 'citizenScienceSubmissions', sub.id), { status: 'denied', reviewedAt: serverTimestamp(), reviewedBy: 'staff' });
    } catch (e) { alert('Deny failed: ' + e.message); }
    setActioning(null);
  };

  const filtered = filter === 'all' ? submissions : submissions.filter(s => s.status === filter);
  const pendingCount = submissions.filter(s => s.status === 'pending').length;

  const statusStyle = (s) => {
    if (s === 'approved') return { color:'#166534', background:'#DCFCE7', border:'1px solid #86EFAC' };
    if (s === 'denied')   return { color:'#991B1B', background:'#FEE2E2', border:'1px solid #FCA5A5' };
    return { color:'#92400E', background:'#FEF3C7', border:'1px solid #FCD34D' };
  };

  const fmtDate = (ts) => {
    if (!ts) return '—';
    const d = ts.toDate ? ts.toDate() : new Date(ts);
    return d.toLocaleDateString('en-AU', { day:'numeric', month:'short', year:'numeric' });
  };

  return (
    <div>
      {/* Classes */}
      <div style={{ background:'white', borderRadius:'var(--t-r-lg)', border:'1px solid var(--t-stone)', padding:'1.25rem', marginBottom:'1.5rem' }}>
        <h3 style={{ fontSize:'0.9rem', fontWeight:700, color:'var(--t-deep)', margin:'0 0 1rem', textTransform:'uppercase', letterSpacing:'0.06em' }}>ZooYard Classes</h3>
        {zyClasses.length === 0 ? (
          <p style={{ fontSize:'0.82rem', color:'var(--t-ash)', fontStyle:'italic' }}>No ZooYard classes yet.</p>
        ) : (
          <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(240px, 1fr))', gap:'0.6rem' }}>
            {zyClasses.map(c => (
              <div key={c.classCode} style={{ padding:'0.7rem 0.9rem', borderRadius:'var(--t-r-sm)', background:'var(--t-chalk)', border:'1px solid var(--t-mist)' }}>
                <div style={{ fontWeight:700, color:'var(--t-deep)', fontSize:'0.85rem' }}>{c.className}</div>
                <div style={{ fontSize:'0.75rem', color:'var(--t-slate)' }}>{c.schoolName} · Stage {c.stage} · {c.studentCount} student{c.studentCount!==1?'s':''}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Citizen science submissions, one per habitat */}
      <div style={{ background:'white', borderRadius:'var(--t-r-lg)', border:'1px solid var(--t-stone)', padding:'1.25rem' }}>
        <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:'1rem', gap:'1rem', flexWrap:'wrap' }}>
          <h3 style={{ fontSize:'0.9rem', fontWeight:700, color:'var(--t-deep)', margin:0, textTransform:'uppercase', letterSpacing:'0.06em' }}>
            Citizen Science Submissions
            {pendingCount > 0 && <span style={{ marginLeft:'0.6rem', background:'#EF4444', color:'white', fontSize:'0.65rem', fontWeight:800, padding:'0.1rem 0.5rem', borderRadius:'var(--t-r-pill)' }}>{pendingCount} pending</span>}
          </h3>
          <div style={{ display:'flex', gap:'0.4rem' }}>
            {['pending','approved','denied','all'].map(f => (
              <button key={f} onClick={() => setFilter(f)}
                style={{ padding:'0.3rem 0.75rem', borderRadius:'var(--t-r-pill)', border:`1.5px solid ${filter===f ? 'var(--t-mid)' : 'var(--t-stone)'}`, background: filter===f ? 'var(--t-mid)' : 'white', color: filter===f ? 'white' : 'var(--t-slate)', fontSize:'0.75rem', fontWeight:600, cursor:'pointer', textTransform:'capitalize' }}>
                {f}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <p style={{ fontSize:'0.82rem', color:'var(--t-ash)', fontStyle:'italic', textAlign:'center', padding:'2rem 0' }}>No {filter === 'all' ? '' : filter} submissions.</p>
        ) : (
          <div style={{ display:'flex', flexDirection:'column', gap:'0.75rem' }}>
            {filtered.map(sub => (
              <div key={sub.id} style={{ border:'1px solid var(--t-stone)', borderRadius:'var(--t-r-md)', overflow:'hidden' }}>
                <div style={{ display:'grid', gridTemplateColumns:'auto 1fr auto', gap:'1rem', padding:'0.9rem 1rem', alignItems:'center' }}>
                  {sub.photoUrl && (
                    <SignedImage url={sub.photoUrl} alt="" onClick={() => setLightbox(sub.photoUrl)}
                      style={{ width:64, height:64, objectFit:'cover', borderRadius:8, cursor:'pointer', flexShrink:0 }} />
                  )}
                  <div style={{ minWidth:0 }}>
                    <div style={{ display:'flex', alignItems:'center', gap:'0.6rem', marginBottom:'0.3rem', flexWrap:'wrap' }}>
                      <span style={{ fontSize:'0.88rem', fontWeight:700, color:'var(--t-deep)' }}>{sub.studentName}</span>
                      {/* Students now submit one per habitat, so which task this is matters.
                          Older submissions predate the field and simply show nothing. */}
                      {sub.habitatTitle && (
                        <span style={{ fontSize:'0.65rem', fontWeight:700, padding:'0.15rem 0.5rem', borderRadius:'var(--t-r-pill)', background:'var(--t-foam)', color:'var(--t-mid)' }}>{sub.habitatTitle}</span>
                      )}
                      <span style={{ fontSize:'0.65rem', fontWeight:700, padding:'0.15rem 0.5rem', borderRadius:'var(--t-r-pill)', ...statusStyle(sub.status) }}>{sub.status}</span>
                    </div>
                    <div style={{ fontSize:'0.76rem', color:'var(--t-slate)', marginBottom:'0.2rem' }}>{sub.schoolName} · Class {sub.classCode} · {fmtDate(sub.submittedAt)}</div>
                    {sub.note && <p style={{ margin:0, fontSize:'0.78rem', color:'var(--t-slate)', fontStyle:'italic' }}>"{sub.note}"</p>}
                  </div>
                  <div style={{ display:'flex', gap:'0.4rem', flexShrink:0 }}>
                    {sub.status === 'pending' && (
                      <>
                        <button onClick={() => approve(sub)} disabled={actioning === sub.id}
                          style={{ padding:'0.35rem 0.8rem', borderRadius:'var(--t-r-pill)', border:'none', background:'#16A34A', color:'white', fontSize:'0.75rem', fontWeight:700, cursor:'pointer' }}>
                          Approve
                        </button>
                        <button onClick={() => deny(sub)} disabled={actioning === sub.id}
                          style={{ padding:'0.35rem 0.8rem', borderRadius:'var(--t-r-pill)', border:'1px solid var(--t-stone)', background:'white', color:'var(--t-slate)', fontSize:'0.75rem', fontWeight:600, cursor:'pointer' }}>
                          Deny
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {lightbox && (
        <div onClick={() => setLightbox(null)} style={{ position:'fixed', inset:0, zIndex:9999, background:'rgba(0,0,0,0.85)', display:'flex', alignItems:'center', justifyContent:'center', padding:'2rem', cursor:'zoom-out' }}>
          <img src={lightbox} alt="" style={{ maxWidth:'100%', maxHeight:'100%', borderRadius:12 }} />
        </div>
      )}
    </div>
  );
}

// ─── Tab: Overview ────────────────────────────────────────────────────────────
function OverviewTab({ classes, loading, onClassClick }) {
  const [dateFilter,    setDateFilter]    = useState('all');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [deletingClass, setDeletingClass] = useState(null);
  const [avgQuizBadges, setAvgQuizBadges] = useState(null);

  useEffect(() => {
    if (!classes.length) return;
    let cancelled = false;
    (async () => {
      // One percentage per STUDENT, then averaged. See the note on kpi.avgQuiz.
      //
      // This also drops the getCurrentQuestionTexts filter, which silently excluded any answer
      // whose question text no longer matched the data file. Rewording a question therefore
      // erased its history from this number — and for giraffe and tiger, whose questions live in
      // their mission files rather than the data files, the answers may never have counted at
      // all. A student's score is what it was on the day; editing a question later does not
      // change what they scored.
      const quizPcts = [];
      for (const cls of classes) {
        try {
          const snap = await getDocs(collection(db, 'classes', cls.classCode, 'students'));
          snap.docs.forEach(d => {
            const results = (d.data().badges || []).flatMap(b =>
              (b.quizResults || []).filter(qr => !qr.missionType || qr.missionType === 'knowledge'));
            if (results.length) {
              quizPcts.push(results.filter(qr => qr.correctOnFirstAttempt === true).length / results.length * 100);
            }
          });
        } catch { /* class unreadable, skip */ }
      }
      if (cancelled) return;
      setAvgQuizBadges(quizPcts.length > 0
        ? Math.round(quizPcts.reduce((x, y) => x + y, 0) / quizPcts.length)
        : null);
    })();
    return () => { cancelled = true; };
  }, [classes]);

  const deleteClass = async (e, cls) => {
    e.stopPropagation();
    if (!window.confirm(`Delete class "${cls.className}" (${cls.classCode}) and all ${cls.studentCount} student records? This cannot be undone.`)) return;
    setDeletingClass(cls.classCode);
    try {
      const studentsSnap = await getDocs(collection(db, 'classes', cls.classCode, 'students'));
      const batch = writeBatch(db);
      studentsSnap.docs.forEach(d => batch.delete(d.ref));
      batch.delete(doc(db, 'classes', cls.classCode));
      await batch.commit();
    } catch (e) { alert('Delete failed: ' + e.message); }
    setDeletingClass(null);
  };

  const filtered = classes.filter(cls => {
    if (subjectFilter !== 'all' && cls.subject !== subjectFilter) return false;
    if (dateFilter === 'all') return true;
    if (!cls.createdAt) return false;
    const d = cls.createdAt.toDate?.() || new Date(cls.createdAt);
    const cutoffDays = dateFilter === 'today' ? 0 : dateFilter === '7days' ? 7 : 30;
    const cutoff = new Date();
    if (dateFilter === 'today') { cutoff.setHours(0,0,0,0); }
    else { cutoff.setDate(cutoff.getDate() - cutoffDays); }
    return d >= cutoff;
  });

  const totalStudents = classes.reduce((s,c) => s+c.studentCount, 0);
  const uniqueSchools = new Set(classes.map(c=>c.schoolName).filter(Boolean)).size;
  const avgQuiz = avgQuizBadges ?? 0;
  const totalBadges = classes.reduce((s,c)=>s+(c.totalBadges||0), 0);

  if (loading) return (
    <div style={{ display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', padding:'3rem', gap:'1rem' }}>
      <div style={{ width:'48px', height:'48px', border:'4px solid rgba(26,82,56,0.15)', borderTop:'4px solid var(--t-mid)', borderRadius:'50%', animation:'spin 0.8s linear infinite' }} />
      <p style={{ color:'#888', fontSize:'0.9rem' }}>Loading dashboard data...</p>
    </div>
  );

  return (
    <>
      {/* KPI row */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(160px, 1fr))', gap:'1rem', marginBottom:'1.5rem' }}>
        {[
          { label:'Total Classes',  value: classes.length,  delay:'0.05s' },
          { label:'Total Students', value: totalStudents,   delay:'0.1s'  },
          { label:'Avg Quiz Score', value: `${avgQuiz}%`,  delay:'0.15s', color:'var(--t-eucalyptus)' },
          { label:'Total Unlocks',  value: totalBadges,     delay:'0.2s'  },
          { label:'Unique Schools', value: uniqueSchools,   delay:'0.25s' },
        ].map(k => (
          <div key={k.label} className="animate-scale-in" style={{ background:'var(--t-chalk)', borderRadius:'var(--t-r-md)', padding:'1.2rem', boxShadow:'var(--t-shadow-sm)', border:'1px solid var(--t-stone)', animationDelay: k.delay }}>
            <div style={{ fontSize:'2.2rem', fontWeight:800, color: k.color || 'var(--t-deep)', marginBottom:'0.25rem', lineHeight:1, letterSpacing:'-0.02em' }}>{k.value}</div>
            <div style={{ fontSize:'0.68rem', fontWeight:700, color:'var(--t-ash)', textTransform:'uppercase', letterSpacing:'0.07em' }}>{k.label}</div>
          </div>
        ))}
      </div>

      {/* Class grid */}
      <div className="animate-fade-in-up" style={{ marginTop:'1.5rem', animationDelay:'0.4s' }}>
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'1rem', flexWrap:'wrap', gap:'1rem' }}>
          <h2 style={{ fontSize:'1.3rem', fontWeight:700, color:'var(--t-deep)', margin:0 }}>All Classes</h2>
          <div style={{ display:'flex', gap:'0.5rem', flexWrap:'wrap' }}>
            <select value={subjectFilter} onChange={e=>setSubjectFilter(e.target.value)}
              style={{ padding:'0.5rem 0.75rem', borderRadius:'var(--t-r-sm)', border:'2px solid #E5E5E5', fontSize:'0.85rem', fontFamily:'DM Sans, sans-serif', background:'white', color:'var(--t-deep)', cursor:'pointer', fontWeight:600 }}>
              <option value="all">All Subjects</option>
              <option value="science">Science</option>
              <option value="maths">Mathematics</option>
              <option value="english">English</option>
              <option value="geography">Geography</option>
            <option value="pdhpe">PDHPE</option>
            </select>
            <select value={dateFilter} onChange={e=>setDateFilter(e.target.value)}
              style={{ padding:'0.5rem 0.75rem', borderRadius:'var(--t-r-sm)', border:'2px solid #E5E5E5', fontSize:'0.85rem', fontFamily:'DM Sans, sans-serif', background:'white', color:'var(--t-deep)', cursor:'pointer', fontWeight:600 }}>
              <option value="all">All Time</option>
              <option value="today">Today</option>
              <option value="7days">Last 7 Days</option>
              <option value="30days">Last 30 Days</option>
            </select>
          </div>
        </div>
        <div style={{ marginBottom:'0.75rem', color:'#666', fontSize:'0.85rem' }}>Showing {filtered.length} of {classes.length} classes</div>

        {filtered.length === 0 ? (
          <div style={{ background:'white', borderRadius:'var(--t-r-lg)', padding:'2rem', textAlign:'center' }}>
            <p style={{ color:'#666', fontSize:'0.95rem' }}>{classes.length === 0 ? 'No classes have been created yet.' : 'No classes match this date filter.'}</p>
          </div>
        ) : (
          <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(280px, 1fr))', gap:'1rem' }}>
            {filtered.map(cls => (
              <div key={cls.classCode}
                onClick={() => onClassClick(cls.classCode)}
                style={{ background:'var(--t-chalk)', borderRadius:'var(--t-r-md)', padding:'1.1rem 1.15rem', boxShadow:'var(--t-shadow-xs)', cursor:'pointer', transition:'all 0.22s', border:'1px solid var(--t-stone)' }}
                onMouseEnter={e=>{e.currentTarget.style.borderColor='var(--t-mid)';e.currentTarget.style.boxShadow='var(--t-shadow-md)';e.currentTarget.style.transform='translateY(-1px)';}}
                onMouseLeave={e=>{e.currentTarget.style.borderColor='var(--t-stone)';e.currentTarget.style.boxShadow='var(--t-shadow-xs)';e.currentTarget.style.transform='translateY(0)';}}>

                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'start', marginBottom:'0.75rem' }}>
                  <div>
                    <h3 style={{ fontSize:'1.1rem', fontWeight:700, color:'var(--t-deep)', marginBottom:'0.2rem' }}>{cls.className}</h3>
                    <p style={{ fontSize:'0.8rem', color:'#999', fontWeight:600, letterSpacing:'0.05em', marginBottom:'0.1rem' }}>{cls.classCode}</p>
                    {cls.schoolName && <p style={{ fontSize:'0.75rem', color:'var(--t-mid)', fontWeight:600, margin:'0 0 0.1rem' }}>{cls.schoolName}</p>}
                    {(cls.location || cls.subject) && (
                      <p style={{ fontSize:'0.72rem', color:'var(--t-sage)', fontWeight:600, margin:0 }}>
                        {LOCATION_LABELS[cls.location] || cls.location || ''}
                        {cls.location && cls.subject && <span style={{ color:'var(--t-ash)' }}> · </span>}
                        {cls.subject && <span style={{ textTransform:'capitalize', color:'var(--t-slate)' }}>{cls.subject}</span>}
                      </p>
                    )}
                  </div>
                  <div style={{ display:'flex', flexDirection:'column', alignItems:'flex-end', gap:'0.4rem', flexShrink:0 }}>
                    <div style={{ background: cls.completionPercent===100 ? 'var(--t-success-bg)' : 'var(--t-warning-bg)', color: cls.completionPercent===100 ? 'var(--t-success)' : 'var(--t-warning)', border:`1px solid ${cls.completionPercent===100?'#BBF7D0':'#FED7AA'}`, padding:'0.2rem 0.55rem', borderRadius:'var(--t-r-pill)', fontSize:'0.7rem', fontWeight:700 }}>
                      {cls.completionPercent}%
                    </div>
                    <button
                      onClick={e => deleteClass(e, cls)}
                      disabled={deletingClass === cls.classCode}
                      title="Delete class and all student data"
                      style={{ background:'none', border:'1px solid #FECACA', color:'#DC2626', width:'26px', height:'26px', borderRadius:'6px', display:'flex', alignItems:'center', justifyContent:'center', fontSize:'0.78rem', cursor: deletingClass === cls.classCode ? 'not-allowed' : 'pointer', opacity: deletingClass === cls.classCode ? 0.5 : 0.7, transition:'opacity 0.15s, background 0.15s', flexShrink:0 }}
                      onMouseEnter={e=>{e.currentTarget.style.opacity='1';e.currentTarget.style.background='#FEE2E2';}}
                      onMouseLeave={e=>{e.currentTarget.style.opacity='0.7';e.currentTarget.style.background='none';}}>
                      {deletingClass === cls.classCode ? '…' : '🗑'}
                    </button>
                  </div>
                </div>

                <div style={{ borderTop:'1px solid var(--t-stone)', paddingTop:'0.7rem', display:'flex', justifyContent:'space-between', fontSize:'0.82rem' }}>
                  <div>
                    <div style={{ color:'#999', fontSize:'0.75rem', marginBottom:'0.2rem' }}>Stage</div>
                    <div style={{ color:'var(--t-deep)', fontWeight:600 }}>{cls.stage != null ? `Stage ${cls.stage}` : ' - '}</div>
                  </div>
                  <div style={{ textAlign:'center' }}>
                    <div style={{ color:'#999', fontSize:'0.75rem', marginBottom:'0.2rem' }}>Quiz Avg</div>
                    <div style={{ color:'var(--t-mid)', fontWeight:700 }}>{cls.quizAverage != null ? `${cls.quizAverage}%` : ' - '}</div>
                  </div>
                  <div style={{ textAlign:'right' }}>
                    <div style={{ color:'#999', fontSize:'0.75rem', marginBottom:'0.2rem' }}>Students</div>
                    <div style={{ color:'var(--t-deep)', fontWeight:600 }}>{cls.completedCount}/{cls.studentCount}</div>
                  </div>
                </div>

                <div style={{ marginTop:'0.75rem', fontSize:'0.8rem', color:'#888', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{cls.teacherEmail}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

// ─── Tab: Control Room ────────────────────────────────────────────────────────
// ⚠️⚠️ THE CONTROL ROOM GATE IS A RE-AUTHENTICATION, NOT A PASSWORD.
//
// It used to be `if (input === 'Bowie')` — a literal string in the client bundle, readable by
// anyone who opened the JavaScript, identical for every staff member and impossible to revoke.
// It was documented as "a UI speed bump, not a security control", which was honest but is not a
// thing to leave in front of wipe-all-data.
//
// Now the signed-in staff member re-enters THEIR OWN password and Firebase verifies it. That is a
// real control with a real job: it proves the person at the keyboard is the account holder, not
// someone who sat down at an unlocked laptop in a staff room. It is per-person, revocable with
// the account, and there is nothing in the bundle to read.
//
// 🚫 Never put a shared secret in front of a destructive action. Every action in here is also
//    verified server-side against a staff token — that is the real protection and this is the
//    second gate, placed where the danger is rather than on the front door.
function ControlRoomTab() {
  const [unlocked,    setUnlocked]    = useState(false);
  const [input,       setInput]       = useState('');
  const [error,       setError]       = useState('');
  const [checking,    setChecking]    = useState(false);
  const [creating,    setCreating]    = useState(false);
  const [createdCode, setCreatedCode] = useState('');
  const [codeType,    setCodeType]    = useState('standard');
  const [maxUses,     setMaxUses]     = useState(50);

  // GPS state
  const [gpsOn,      setGpsOn]      = useState(true);
  const [gpsLoading, setGpsLoading] = useState(false);

  // Wipe state
  const [wipeStep,    setWipeStep]    = useState(0); // 0=idle, 1=confirming

  // ── Staff administrators ────────────────────────────────────────────────────────────
  // ⚠️ Staff access lives in the `staffAdmins` collection, writable ONLY by existing staff. The
  //    privilege-escalation bug fixed on 2026-10-03 existed because it lived on a document the
  //    SUBJECT could write. Never move it back onto one.
  const [admins, setAdmins]         = useState([]);
  const [rootAdmins, setRootAdmins] = useState([]);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteMsg,  setInviteMsg]  = useState(null);   // { ok, text, link, table, textVersion }
  const [copyNote,   setCopyNote]   = useState('');
  // ⚠️ OFF by default. Resend reports success and department/government gateways then drop the
  //    message silently — confirmed 2026-10-03 with a @det.nsw.edu.au invite that logged
  //    emailed=true and never arrived. Sending it yourself comes from an address the recipient's
  //    gateway already trusts.
  const [autoSend,   setAutoSend]   = useState(false);
  const ADMIN_FN = 'https://australia-southeast1-tarongatracka.cloudfunctions.net/manageStaffAdmins';

  const callAdminFn = async (body) => {
    const idToken = await auth.currentUser?.getIdToken();
    const res = await fetch(ADMIN_FN, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data?.error || 'Request failed.');
    return data;
  };

  // ⚠️ `reauthenticateWithCredential` is the whole point: Firebase checks the password, not us.
  //    It also satisfies Firebase's "recent login" requirement, which is what lets the
  //    authenticator-app panel below enrol a factor without a second prompt.
  const confirmIdentity = async () => {
    const user = auth.currentUser;
    if (!user?.email || !input || checking) return;
    setChecking(true); setError('');
    try {
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, input));
      setUnlocked(true); setInput('');
    } catch (err) {
      const code = err?.code || '';
      setError(code === 'auth/too-many-requests'
        ? 'Too many attempts. Wait a few minutes and try again.'
        : 'That password is not correct.');
    } finally { setChecking(false); }
  };

  // ⚠️ Re-lock after 15 minutes. The danger here is a staff laptop left open on a zoo desk, and an
  //    unlock that lasts as long as the tab does defeats the point of asking at all.
  useEffect(() => {
    if (!unlocked) return;
    const t = setTimeout(() => setUnlocked(false), 15 * 60 * 1000);
    return () => clearTimeout(t);
  }, [unlocked]);

  const loadAdmins = useCallback(async () => {
    try {
      const d = await callAdminFn({ action: 'list' });
      setAdmins(d.admins || []);
      setRootAdmins(d.rootAdmins || []);
    } catch (e) {
      // The panel shows nothing rather than breaking the rest of Control Room.
      console.warn('Could not load staff administrators:', e);
    }
  }, []);

  // Inline rather than calling loadAdmins directly, so state is only ever set from inside the
  // async continuation — and so a Control Room tab closed mid-request does not set state on an
  // unmounted component.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const d = await callAdminFn({ action: 'list' });
        if (cancelled) return;
        setAdmins(d.admins || []);
        setRootAdmins(d.rootAdmins || []);
      } catch (e) {
        console.warn('Could not load staff administrators:', e);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const inviteAdmin = async () => {
    const target = inviteEmail.trim().toLowerCase();
    if (!target.includes('@')) { setInviteMsg({ ok:false, text:'Enter a valid email address.' }); return; }
    setInviteBusy(true); setInviteMsg(null);
    try {
      const d = await callAdminFn({ action: 'invite', email: target, sendEmail: autoSend });
      setInviteMsg({
        ok: true,
        text: autoSend
          ? (d.emailed
              ? `${target} added, and an invite was emailed. ⚠️ If they are on a department or government address it may be silently dropped — copy the email below and send it yourself to be sure.`
              : `${target} added, but the email failed${d.emailError ? ` (${d.emailError})` : ''}. Copy it below and send it yourself.`)
          : `${target} added. Copy the invite below and send it from your own email.`,
        link: d.link, table: d.emailTable, textVersion: d.emailText, subject: d.subject,
      });
      setInviteEmail('');
      loadAdmins();
    } catch (e) {
      setInviteMsg({ ok:false, text: e.message });
    } finally {
      setInviteBusy(false);
    }
  };

  // ⚠️ Copies the email as RICH HTML so it pastes into Gmail or Outlook with the banners intact.
  //    Writing a text/html flavour alongside text/plain is what makes that work — a plain
  //    clipboard write would paste the raw markup as visible code.
  //    ClipboardItem is unavailable in some browsers and in non-secure contexts, hence the
  //    fallback to the plain-text version rather than silently copying nothing.
  const copyInviteEmail = async (msg) => {
    try {
      if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
        await navigator.clipboard.writeText(msg.textVersion);
        setCopyNote('Copied as plain text (this browser cannot copy formatted email).');
        return;
      }
      await navigator.clipboard.write([new ClipboardItem({
        'text/html':  new Blob([msg.table], { type: 'text/html' }),
        'text/plain': new Blob([msg.textVersion], { type: 'text/plain' }),
      })]);
      setCopyNote('Email copied. Paste it into a new message.');
    } catch (e) {
      console.warn('Rich copy failed:', e);
      try { await navigator.clipboard.writeText(msg.textVersion); setCopyNote('Copied as plain text.'); }
      catch { setCopyNote('Could not copy. Select the link below manually.'); }
    }
  };

  const removeAdmin = async (email) => {
    if (!window.confirm(`Remove ${email} as a staff administrator? They lose access to the portal immediately.`)) return;
    try {
      await callAdminFn({ action: 'remove', email });
      loadAdmins();
    } catch (e) { alert(e.message); }
  };

  // ── Storage retention ───────────────────────────────────────────────────────────────
  // ⚠️ Preview is ALWAYS run first and the delete button only appears once a preview exists.
  //    The function defaults to a dry run; this UI makes that the only reachable first step.
  const [retainDays, setRetainDays] = useState(365);
  const [cleanupReport, setCleanupReport] = useState(null);
  const [cleanupBusy, setCleanupBusy] = useState(false);
  const CLEANUP_FN = 'https://australia-southeast1-tarongatracka.cloudfunctions.net/cleanupRawClips';

  const runCleanup = async (dryRun) => {
    if (!dryRun && !window.confirm(
      `Permanently delete ${cleanupReport?.eligible ?? 0} raw clips older than ${retainDays} days?\n\n` +
      `Stitched films are NOT touched. This cannot be undone.`)) return;
    setCleanupBusy(true);
    try {
      const idToken = await auth.currentUser?.getIdToken();
      const res = await fetch(CLEANUP_FN, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ dryRun, retainDays: Number(retainDays) }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.ok) throw new Error(d?.error || 'Cleanup failed.');
      setCleanupReport(d);
    } catch (e) {
      alert(e.message);
    } finally {
      setCleanupBusy(false);
    }
  };

  // ── Revoke permanent media links ────────────────────────────────────────────────────
  // ⚠️ IRREVERSIBLE. Deleting a file's download token kills every existing link to it, forever.
  //    A replacement token is a DIFFERENT token, so links already handed out stay dead.
  //    Preview is forced first, and the destructive call additionally needs the typed word.
  const [revokeReport, setRevokeReport] = useState(null);
  const [revokeBusy, setRevokeBusy] = useState(false);
  const REVOKE_FN = 'https://australia-southeast1-tarongatracka.cloudfunctions.net/revokeDownloadTokens';

  const runRevoke = async (dryRun) => {
    if (!dryRun && !window.confirm(
      `Permanently kill ${revokeReport?.withToken ?? 0} old media links?\n\n` +
      `Films and photos keep working inside the app. Any link previously copied or shared will ` +
      `stop working forever. This cannot be undone.`)) return;
    setRevokeBusy(true);
    try {
      const idToken = await auth.currentUser?.getIdToken();
      const res = await fetch(REVOKE_FN, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        body: JSON.stringify(dryRun ? { dryRun: true } : { dryRun: false, confirm: 'REVOKE' }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.ok) throw new Error(d?.error || 'Request failed.');
      setRevokeReport(d);
    } catch (e) { alert(e.message); }
    finally { setRevokeBusy(false); }
  };

  // Staff password resets — staff do not self-serve, the administrator issues the link.
  const [resetEmail, setResetEmail] = useState('');
  const [resetLink,  setResetLink]  = useState('');
  const [resetBusy,  setResetBusy]  = useState(false);
  const [resetErr,   setResetErr]   = useState('');

  const issueStaffReset = async () => {
    const target = resetEmail.trim().toLowerCase();
    if (!target.includes('@')) { setResetErr('Enter a staff email address.'); return; }
    setResetBusy(true); setResetErr(''); setResetLink('');
    try {
      const idToken = await auth.currentUser?.getIdToken();
      const res = await fetch('https://australia-southeast1-tarongatracka.cloudfunctions.net/generateStaffPasswordReset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ email: target }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data?.error || 'Could not generate a reset link.');
      setResetLink(data.link);
    } catch (e) {
      setResetErr(e.message);
    } finally {
      setResetBusy(false);
    }
  };
  const [wipeConfirm, setWipeConfirm] = useState('');
  const [wiping,      setWiping]      = useState(false);

  // Load GPS setting on unlock
  useEffect(() => {
    if (!unlocked) return;
    (async () => {
      try {
        const snap = await getDoc(doc(db, 'settings', 'app'));
        if (snap.exists()) setGpsOn(snap.data().gpsEnabled !== false);
      } catch {}
    })();
  }, [unlocked]);

  const createCode = async () => {
    setCreating(true);
    try {
      const code = generateCode();
      const expires = new Date();
      expires.setDate(expires.getDate() + 1);
      await setDoc(doc(db, 'accessCodes', code), {
        active: true, sessionType: codeType,
        venue: 'Taronga Zoo', uses: 0, maxUses,
        createdBy: auth.currentUser?.email || 'unknown',
        createdAt: serverTimestamp(), expiresAt: expires,
      });
      setCreatedCode(code);
    } catch (e) { alert('Failed: ' + e.message); }
    finally { setCreating(false); }
  };

  const toggleGPS = async () => {
    setGpsLoading(true);
    try {
      const next = !gpsOn;
      await setDoc(doc(db, 'settings', 'app'), { gpsEnabled: next }, { merge: true });
      setGpsOn(next);
    } catch (e) { alert('Failed to update GPS setting: ' + e.message); }
    finally { setGpsLoading(false); }
  };

  // ⚠️ Runs SERVER-SIDE now. This used to delete every class and student straight from the
  // browser, which only worked because `classes`/`students` were world-writable — meaning
  // anyone could run the same deletion without the staff portal at all. Deleting now requires
  // Firebase Auth in firestore.rules, and the staff portal has none, so the operation goes
  // through adminWipeAllData which re-verifies the access code with the Admin SDK.
  // ⚠️ Do not "fix" a wipe failure by reopening delete in the rules.
  const wipeAllData = async () => {
    if (wipeConfirm.trim().toUpperCase() !== 'WIPE') return;
    setWiping(true);
    try {
      const idToken = await auth.currentUser?.getIdToken();
      const res = await fetch('https://australia-southeast1-tarongatracka.cloudfunctions.net/adminWipeAllData', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ confirm: 'WIPE' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data?.error || 'Wipe failed');
      setWipeStep(0);
      setWipeConfirm('');
      alert(`Wiped ${data.classes} classes and ${data.students} student records.`);
    } catch (e) { alert('Wipe failed: ' + e.message); }
    finally { setWiping(false); }
  };

  if (!unlocked) return (
    <div style={{ display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', padding:'3rem 1rem', textAlign:'center' }}>
      <div style={{ fontSize:'3.5rem', marginBottom:'1rem' }}>🔒</div>
      <h2 style={{ fontSize:'1.4rem', fontWeight:700, color:'var(--t-deep)', marginBottom:'0.4rem' }}>Control Room</h2>
      <p style={{ fontSize:'0.85rem', color:'var(--t-slate)', marginBottom:'1.75rem', maxWidth:'340px', lineHeight:1.6 }}>
        These controls can change or delete data for every school. Confirm it is you by entering
        your own password again.
      </p>
      <div style={{ width:'100%', maxWidth:'300px' }}>
        <p style={{ fontSize:'0.8rem', color:'var(--t-deep)', fontWeight:600, margin:'0 0 0.5rem' }}>{auth.currentUser?.email || ''}</p>
        <input type="password" autoComplete="current-password" value={input}
          onChange={e=>{setInput(e.target.value);setError('');}}
          onKeyDown={e => { if (e.key==='Enter') confirmIdentity(); }}
          placeholder="Your password" autoFocus
          style={{ width:'100%', padding:'0.75rem 1rem', borderRadius:'var(--t-r-md)', border:`2px solid ${error?'#ef4444':'var(--t-stone)'}`, fontSize:'1rem', fontFamily:'DM Sans, sans-serif', outline:'none', marginBottom:'0.5rem', boxSizing:'border-box' }}/>
        {error && <p role="alert" style={{ color:'#ef4444', fontSize:'0.8rem', marginBottom:'0.5rem' }}>{error}</p>}
        <button onClick={confirmIdentity} disabled={checking || !input}
          style={{ width:'100%', padding:'0.75rem', borderRadius:'var(--t-r-pill)', border:'none', background: (checking||!input) ? '#CCC' : 'linear-gradient(135deg,var(--t-mid),#5B21B6)', color:'white', fontSize:'0.9rem', fontWeight:700, cursor: (checking||!input) ? 'not-allowed' : 'pointer' }}>
          {checking ? 'Checking…' : 'Unlock'}
        </button>
      </div>
    </div>
  );

  return (
    <div style={{ maxWidth:'540px' }}>
      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:'1.5rem' }}>
        <div>
          <h2 style={{ fontSize:'1.3rem', fontWeight:700, color:'var(--t-deep)', margin:'0 0 0.2rem' }}>Control Room</h2>
          <p style={{ fontSize:'0.8rem', color:'var(--t-slate)', margin:0 }}>Advanced controls for Taronga staff only.</p>
        </div>
        <button onClick={()=>setUnlocked(false)} style={{ fontSize:'0.78rem', color:'var(--t-slate)', background:'var(--t-foam)', border:'1px solid var(--t-mist)', padding:'0.35rem 0.75rem', borderRadius:'var(--t-r-pill)', cursor:'pointer', fontWeight:600 }}>🔒 Lock</button>
      </div>

      {/* Generate access code */}
      <div style={{ background:'var(--t-chalk)', borderRadius:'var(--t-r-lg)', padding:'1.5rem', boxShadow:'var(--t-shadow-sm)', marginBottom:'1rem', border:'1px solid var(--t-stone)' }}>
        <h3 style={{ fontSize:'1rem', fontWeight:700, color:'var(--t-deep)', marginBottom:'1rem' }}>Generate Access Code</h3>
        <label style={{ display:'block', fontSize:'0.78rem', fontWeight:700, color:'var(--t-deep)', marginBottom:'0.3rem', textTransform:'uppercase', letterSpacing:'0.05em' }}>Session Type</label>
        <select value={codeType} onChange={e=>setCodeType(e.target.value)} style={{ width:'100%', padding:'0.65rem 0.9rem', borderRadius:'var(--t-r-sm)', border:'1.5px solid var(--t-stone)', fontSize:'0.88rem', fontFamily:'DM Sans, sans-serif', marginBottom:'0.85rem', background:'white', cursor:'pointer' }}>
          <option value="standard">Standard (Day)</option>
          <option value="zoosnooz">ZooSnooz (Night)</option>
        </select>
        <label style={{ display:'block', fontSize:'0.78rem', fontWeight:700, color:'var(--t-deep)', marginBottom:'0.3rem', textTransform:'uppercase', letterSpacing:'0.05em' }}>Max Uses</label>
        <input type="number" value={maxUses} onChange={e=>setMaxUses(Number(e.target.value))} min={1} max={999}
          style={{ width:'100%', padding:'0.65rem 0.9rem', borderRadius:'var(--t-r-sm)', border:'1.5px solid var(--t-stone)', fontSize:'0.88rem', fontFamily:'DM Sans, sans-serif', marginBottom:'0.85rem', boxSizing:'border-box', background:'white' }} />
        <button onClick={createCode} disabled={creating}
          style={{ width:'100%', padding:'0.7rem', borderRadius:'var(--t-r-sm)', border:'none', background: creating ? '#CCC' : 'linear-gradient(135deg,var(--t-mid),var(--t-eucalyptus))', color:'white', fontSize:'0.9rem', fontWeight:700, cursor: creating ? 'not-allowed' : 'pointer' }}>
          {creating ? 'Generating…' : '+ Generate Code'}
        </button>
        {createdCode && (
          <div style={{ marginTop:'0.75rem', background:'var(--t-success-bg)', border:'1px solid #BBF7D0', borderRadius:'var(--t-r-sm)', padding:'0.75rem 1rem', textAlign:'center' }}>
            <p style={{ fontSize:'0.75rem', color:'#166534', fontWeight:600, marginBottom:'0.25rem' }}>Code generated:</p>
            <p style={{ fontFamily:'monospace', fontSize:'1.5rem', fontWeight:700, color:'#14532D', letterSpacing:'0.2em', margin:0 }}>{createdCode}</p>
            <p style={{ fontSize:'0.7rem', color:'#166534', margin:'0.25rem 0 0' }}>Valid for 24 hours · {maxUses} max uses · {codeType}</p>
          </div>
        )}
      </div>

      {/* GPS Proximity Override */}
      <div style={{ background:'var(--t-chalk)', borderRadius:'var(--t-r-lg)', padding:'1.25rem 1.5rem', boxShadow:'var(--t-shadow-sm)', marginBottom:'1rem', border:'1px solid var(--t-stone)', display:'flex', alignItems:'center', justifyContent:'space-between', gap:'1rem' }}>
        <div>
          <h3>GPS Proximity Override</h3>
          <p style={{ fontSize:'0.82rem', color:'var(--t-slate)', margin:0, lineHeight:1.5 }}>
            {gpsOn
              ? 'GPS is ON - students must be near each animal to unlock it.'
              : 'GPS is OFF - all animals are unlocked regardless of location.'}
          </p>
        </div>
        <button onClick={toggleGPS} disabled={gpsLoading}
          style={{ flexShrink:0, padding:'0.55rem 1.1rem', borderRadius:'var(--t-r-pill)', border:'none', background: gpsOn ? GREEN : '#6B7280', color:'white', fontSize:'0.82rem', fontWeight:700, cursor: gpsLoading ? 'not-allowed' : 'pointer', whiteSpace:'nowrap', opacity: gpsLoading ? 0.7 : 1 }}>
          {gpsLoading ? '…' : gpsOn ? 'Turn GPS Off' : 'Turn GPS On'}
        </button>
      </div>

      {/* ── Staff administrators ────────────────────────────────────────────────────── */}
      <div style={{ background:'white', borderRadius:'var(--t-r-lg)', padding:'1.5rem', boxShadow:'var(--t-shadow-sm)', marginBottom:'1rem', border:'1px solid var(--t-stone)' }}>
        <h3>Staff administrators</h3>
        <p style={{ fontSize:'0.82rem', color:'var(--t-slate)', margin:'0 0 1rem', lineHeight:1.5 }}>
          Administrators can read every class and school, approve submissions and wipe all data.
          Add people sparingly.
        </p>

        <div style={{ display:'flex', gap:'0.5rem', flexWrap:'wrap', marginBottom:'0.9rem' }}>
          <input type="email" value={inviteEmail} placeholder="new.admin@example.com"
            onChange={e => { setInviteEmail(e.target.value); setInviteMsg(null); }}
            style={{ flex:'1 1 220px', padding:'0.6rem 0.9rem', borderRadius:'var(--t-r-sm)', border:'1px solid var(--t-stone)', fontSize:'0.9rem', fontFamily:'inherit', boxSizing:'border-box' }} />
          <button onClick={inviteAdmin} disabled={inviteBusy}
            style={{ padding:'0.6rem 1.2rem', borderRadius:'var(--t-r-pill)', border:'none', background: inviteBusy ? '#CCC' : 'var(--t-mid)', color:'white', fontSize:'0.85rem', fontWeight:700, cursor: inviteBusy ? 'not-allowed' : 'pointer', whiteSpace:'nowrap' }}>
            {inviteBusy ? 'Sending…' : 'Add administrator'}
          </button>
        </div>

        <label style={{ display:'flex', alignItems:'center', gap:'0.5rem', fontSize:'0.8rem', color:'var(--t-slate)', marginBottom:'0.9rem', cursor:'pointer' }}>
          <input type="checkbox" checked={autoSend} onChange={e => setAutoSend(e.target.checked)} />
          Also email it from Taronga Tracka (unreliable to department and government addresses)
        </label>

        {inviteMsg && (
          <div style={{ background: inviteMsg.ok ? 'var(--t-foam)' : '#FEF2F2', border:`1px solid ${inviteMsg.ok ? 'var(--t-stone)' : '#FCA5A5'}`, borderRadius:'var(--t-r-sm)', padding:'0.8rem', marginBottom:'0.9rem' }}>
            <p style={{ margin:0, fontSize:'0.82rem', color: inviteMsg.ok ? 'var(--t-deep)' : '#B91C1C', lineHeight:1.5 }}>{inviteMsg.text}</p>

            {inviteMsg.table && (
              <>
                <p style={{ fontSize:'0.76rem', color:'var(--t-slate)', margin:'0.7rem 0 0.4rem' }}>
                  <strong style={{ color:'var(--t-deep)' }}>Subject:</strong> {inviteMsg.subject}
                </p>
                <div style={{ display:'flex', gap:'0.5rem', flexWrap:'wrap' }}>
                  <button onClick={() => copyInviteEmail(inviteMsg)}
                    style={{ padding:'0.5rem 1.1rem', borderRadius:'var(--t-r-pill)', border:'none', background:'var(--t-mid)', color:'white', fontSize:'0.8rem', fontWeight:700, cursor:'pointer' }}>
                    Copy the email
                  </button>
                  <button onClick={() => { navigator.clipboard?.writeText(inviteMsg.link); setCopyNote('Link copied.'); }}
                    style={{ padding:'0.5rem 1.1rem', borderRadius:'var(--t-r-pill)', border:'1px solid var(--t-stone)', background:'white', fontSize:'0.8rem', fontWeight:600, cursor:'pointer' }}>
                    Copy just the link
                  </button>
                </div>
                {copyNote && <p style={{ margin:'0.5rem 0 0', fontSize:'0.76rem', color:'var(--t-mid)' }}>{copyNote}</p>}
                {/* A live preview of exactly what will be pasted, so there is no guessing. */}
                <details style={{ marginTop:'0.7rem' }}>
                  <summary style={{ fontSize:'0.76rem', color:'var(--t-slate)', cursor:'pointer' }}>Preview</summary>
                  <div style={{ marginTop:'0.5rem', border:'1px solid var(--t-stone)', borderRadius:'var(--t-r-sm)', overflow:'auto', background:'white' }}
                       dangerouslySetInnerHTML={{ __html: inviteMsg.table }} />
                </details>
              </>
            )}
          </div>
        )}

        {rootAdmins.map(e => (
          <div key={e} style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:'0.75rem', padding:'0.6rem 0', borderTop:'1px solid var(--t-mist)' }}>
            <span style={{ fontSize:'0.85rem', color:'var(--t-deep)', wordBreak:'break-all' }}>{e}</span>
            {/* ⚠️ No remove button. The root admin is fixed in firestore.rules and the server
                refuses to delete it, so an administrator cannot lock Taronga out of its own
                project — by accident or otherwise. */}
            <span style={{ fontSize:'0.68rem', fontWeight:800, letterSpacing:'0.1em', textTransform:'uppercase', color:'var(--t-mid)', background:'var(--t-foam)', padding:'0.2rem 0.6rem', borderRadius:'var(--t-r-pill)', whiteSpace:'nowrap' }}>Owner</span>
          </div>
        ))}

        {admins.filter(a => !rootAdmins.includes(a.email)).map(a => (
          <div key={a.email} style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:'0.75rem', padding:'0.6rem 0', borderTop:'1px solid var(--t-mist)' }}>
            <div style={{ minWidth:0 }}>
              <div style={{ fontSize:'0.85rem', color:'var(--t-deep)', wordBreak:'break-all' }}>{a.email}</div>
              {a.invitedBy && <div style={{ fontSize:'0.72rem', color:'var(--t-slate)' }}>Added by {a.invitedBy}</div>}
            </div>
            <button onClick={() => removeAdmin(a.email)}
              style={{ padding:'0.35rem 0.8rem', borderRadius:'var(--t-r-pill)', border:'1px solid #FCA5A5', background:'white', color:'#DC2626', fontSize:'0.75rem', fontWeight:600, cursor:'pointer', whiteSpace:'nowrap' }}>
              Remove
            </button>
          </div>
        ))}
      </div>

      {/* ── Staff accounts ──────────────────────────────────────────────────────────────
          ⚠️ The staff login has NO self-service "forgot password" link. Self-service suits
          teachers (many of them, and the account only reaches their own classes) and not staff
          (very few, and the account reads every school and can wipe all data). A locked-out
          staff member contacts the administrator, who issues a link here.
          ⚠️ The server checks BOTH that the caller is staff and that the TARGET is on the staff
          allowlist — without the second check this would be an account-takeover tool for any
          teacher account in the project. */}
      <div style={{ background:'white', borderRadius:'var(--t-r-lg)', padding:'1.5rem', boxShadow:'var(--t-shadow-sm)', marginBottom:'1rem', border:'1px solid var(--t-stone)' }}>
        <h3>Staff accounts</h3>
        <p style={{ fontSize:'0.82rem', color:'var(--t-slate)', margin:'0 0 1rem', lineHeight:1.5 }}>
          Issue a password reset link for a Taronga staff account. Only addresses on the staff
          allowlist can be reset here.
        </p>
        <div style={{ display:'flex', gap:'0.5rem', flexWrap:'wrap', marginBottom:'0.75rem' }}>
          <input type="email" value={resetEmail} placeholder="staff@example.com"
            onChange={e => { setResetEmail(e.target.value); setResetErr(''); }}
            style={{ flex:'1 1 220px', padding:'0.6rem 0.9rem', borderRadius:'var(--t-r-sm)', border:'1px solid var(--t-stone)', fontSize:'0.9rem', fontFamily:'inherit', boxSizing:'border-box' }} />
          <button onClick={issueStaffReset} disabled={resetBusy}
            style={{ padding:'0.6rem 1.2rem', borderRadius:'var(--t-r-pill)', border:'none', background: resetBusy ? '#CCC' : 'var(--t-mid)', color:'white', fontSize:'0.85rem', fontWeight:700, cursor: resetBusy ? 'not-allowed' : 'pointer', whiteSpace:'nowrap' }}>
            {resetBusy ? 'Generating…' : 'Create reset link'}
          </button>
        </div>
        {resetErr && <p style={{ color:'#DC2626', fontSize:'0.82rem', margin:'0 0 0.5rem' }}>{resetErr}</p>}
        {resetLink && (
          <div style={{ background:'var(--t-foam)', border:'1px solid var(--t-stone)', borderRadius:'var(--t-r-sm)', padding:'0.85rem' }}>
            {/* Shown rather than emailed on purpose: mail to DoE and zoo.nsw.gov.au addresses has
                been silently dropped by their gateways before, and a reset that fails silently is
                worse than one you pass on yourself through a channel you know works. */}
            <p style={{ fontSize:'0.78rem', color:'var(--t-deep)', margin:'0 0 0.5rem', fontWeight:600 }}>
              Send this to them yourself. It can be used once and expires.
            </p>
            <p style={{ fontSize:'0.72rem', wordBreak:'break-all', color:'var(--t-slate)', margin:'0 0 0.6rem' }}>{resetLink}</p>
            <button onClick={() => navigator.clipboard?.writeText(resetLink)}
              style={{ padding:'0.45rem 1rem', borderRadius:'var(--t-r-pill)', border:'1px solid var(--t-stone)', background:'white', fontSize:'0.8rem', fontWeight:600, cursor:'pointer' }}>
              Copy link
            </button>
          </div>
        )}
      </div>

      {/* ── Revoke old media links ─────────────────────────────────────────────────────── */}
      <div style={{ background:'#FFF5F5', borderRadius:'var(--t-r-lg)', padding:'1.5rem', boxShadow:'var(--t-shadow-sm)', marginBottom:'1rem', border:'1px solid #FCA5A5' }}>
        <h3 style={{ fontSize:'1rem', fontWeight:700, color:'#B91C1C', margin:'0 0 0.35rem' }}>Revoke old media links</h3>
        <p style={{ fontSize:'0.82rem', color:'#B91C1C', margin:'0 0 0.6rem', lineHeight:1.5 }}>
          Every film and photo has a permanent web link that never expires. This kills those links,
          so anything previously copied or shared stops working.
        </p>
        <p style={{ fontSize:'0.8rem', color:'var(--t-slate)', margin:'0 0 1rem', lineHeight:1.5 }}>
          Films and photos keep working normally inside the app, for students, teachers and staff.
          Souvenir links keep working. Public gallery photos are not touched.
          <strong style={{ color:'#B91C1C' }}> This cannot be undone.</strong>
        </p>
        {/* 🚫 Run the resume test on a real device first — see revokeDownloadTokens in
            functions/index.js. Automated testing cannot validate the video pipeline. */}
        <p style={{ fontSize:'0.78rem', color:'#B91C1C', margin:'0 0 1rem', lineHeight:1.5, fontWeight:600 }}>
          Before running this: film a clip, fully close the app, reopen and resume, finish the film
          and check it plays.
        </p>

        <button onClick={() => runRevoke(true)} disabled={revokeBusy}
          style={{ padding:'0.6rem 1.3rem', borderRadius:'var(--t-r-sm)', border:'none', background: revokeBusy ? '#CCC' : 'var(--t-mid)', color:'white', fontSize:'0.85rem', fontWeight:700, cursor: revokeBusy ? 'not-allowed' : 'pointer' }}>
          {revokeBusy ? 'Checking…' : 'Preview'}
        </button>

        {revokeReport && (
          <div style={{ marginTop:'0.9rem', background:'white', border:'1px solid var(--t-stone)', borderRadius:'var(--t-r-sm)', padding:'0.9rem' }}>
            <p style={{ margin:'0 0 0.5rem', fontSize:'0.85rem', fontWeight:700, color:'var(--t-deep)' }}>
              {revokeReport.revoked > 0
                ? `Done — ${revokeReport.revoked} old links killed.`
                : `${revokeReport.withToken} files still have a permanent link.`}
            </p>
            <p style={{ margin:'0 0 0.6rem', fontSize:'0.78rem', color:'var(--t-slate)' }}>
              Scanned {revokeReport.scanned} files across student media.
            </p>
            {Object.entries(revokeReport.byRoot || {}).map(([root, v]) => (
              <div key={root} style={{ fontSize:'0.74rem', color:'var(--t-slate)', padding:'0.2rem 0', borderTop:'1px solid var(--t-mist)' }}>
                <strong style={{ color:'var(--t-deep)' }}>{root}</strong> — {v.withToken} of {v.files} files
              </div>
            ))}
            {revokeReport.withToken > 0 && revokeReport.revoked === 0 && (
              <button onClick={() => runRevoke(false)} disabled={revokeBusy}
                style={{ marginTop:'0.9rem', padding:'0.6rem 1.3rem', borderRadius:'var(--t-r-sm)', border:'none', background:'#DC2626', color:'white', fontSize:'0.82rem', fontWeight:700, cursor:'pointer', textTransform:'uppercase', letterSpacing:'0.05em' }}>
                Kill these {revokeReport.withToken} links
              </button>
            )}
          </div>
        )}
      </div>

      {/* ── Storage retention ───────────────────────────────────────────────────────────
          Keeps the keepsake, removes the working files. See cleanupRawClips in
          functions/index.js for the four safety rules this depends on. */}
      <div style={{ background:'white', borderRadius:'var(--t-r-lg)', padding:'1.5rem', boxShadow:'var(--t-shadow-sm)', marginBottom:'1rem', border:'1px solid var(--t-stone)' }}>
        <h3>Old footage cleanup</h3>
        <p style={{ fontSize:'0.82rem', color:'var(--t-slate)', margin:'0 0 1rem', lineHeight:1.5 }}>
          Removes the raw clips that were stitched into a film. <strong>Films are never deleted</strong>,
          and nothing is removed from a student who has no finished film.
        </p>

        <div style={{ display:'flex', gap:'0.5rem', alignItems:'center', flexWrap:'wrap', marginBottom:'0.9rem' }}>
          <label style={{ fontSize:'0.82rem', color:'var(--t-deep)' }}>Keep clips for</label>
          <input type="number" min="30" value={retainDays}
            onChange={e => { setRetainDays(e.target.value); setCleanupReport(null); }}
            style={{ width:90, padding:'0.5rem 0.7rem', borderRadius:'var(--t-r-sm)', border:'1px solid var(--t-stone)', fontSize:'0.9rem', fontFamily:'inherit' }} />
          <span style={{ fontSize:'0.82rem', color:'var(--t-slate)' }}>days</span>
          <button onClick={() => runCleanup(true)} disabled={cleanupBusy}
            style={{ padding:'0.55rem 1.2rem', borderRadius:'var(--t-r-pill)', border:'none', background: cleanupBusy ? '#CCC' : 'var(--t-mid)', color:'white', fontSize:'0.85rem', fontWeight:700, cursor: cleanupBusy ? 'not-allowed' : 'pointer' }}>
            {cleanupBusy ? 'Checking…' : 'Preview'}
          </button>
        </div>

        {cleanupReport && (
          <div style={{ background:'var(--t-foam)', border:'1px solid var(--t-stone)', borderRadius:'var(--t-r-sm)', padding:'0.9rem' }}>
            <p style={{ margin:'0 0 0.5rem', fontSize:'0.85rem', color:'var(--t-deep)', fontWeight:600 }}>
              {cleanupReport.deleted > 0
                ? `Deleted ${cleanupReport.deleted} clips.`
                : `${cleanupReport.eligible} clips could be removed (${(cleanupReport.bytes/1048576).toFixed(1)} MB).`}
            </p>
            <p style={{ margin:'0 0 0.6rem', fontSize:'0.78rem', color:'var(--t-slate)', lineHeight:1.6 }}>
              Scanned {cleanupReport.scanned} files · {cleanupReport.keptFilms} finished films kept ·{' '}
              {cleanupReport.skippedNoFilm} left alone because there is no film ·{' '}
              {cleanupReport.skippedTooRecent} too recent
            </p>
            {cleanupReport.folders?.length > 0 && (
              <details>
                <summary style={{ fontSize:'0.78rem', color:'var(--t-slate)', cursor:'pointer' }}>
                  Show the {cleanupReport.folders.length} affected students
                </summary>
                <div style={{ maxHeight:200, overflow:'auto', marginTop:'0.5rem' }}>
                  {cleanupReport.folders.map(f => (
                    <div key={f.folder} style={{ fontSize:'0.72rem', color:'var(--t-slate)', padding:'0.25rem 0', borderTop:'1px solid var(--t-mist)' }}>
                      <strong style={{ color:'var(--t-deep)' }}>{f.folder}</strong> — keeping {f.film}, removing {f.clips.length}
                    </div>
                  ))}
                </div>
              </details>
            )}
            {cleanupReport.eligible > 0 && cleanupReport.deleted === 0 && (
              <button onClick={() => runCleanup(false)} disabled={cleanupBusy}
                style={{ marginTop:'0.8rem', padding:'0.55rem 1.2rem', borderRadius:'var(--t-r-sm)', border:'none', background:'#DC2626', color:'white', fontSize:'0.82rem', fontWeight:700, cursor:'pointer', textTransform:'uppercase', letterSpacing:'0.05em' }}>
                Delete these {cleanupReport.eligible} clips
              </button>
            )}
          </div>
        )}
      </div>

      {/* Wipe All Data */}
      <div style={{ background:'#FFF5F5', borderRadius:'var(--t-r-lg)', padding:'1.5rem', boxShadow:'var(--t-shadow-sm)', marginBottom:'1rem', border:'1px solid #FCA5A5' }}>
        <h3 style={{ fontSize:'1rem', fontWeight:700, color:'#B91C1C', margin:'0 0 0.35rem' }}>Wipe All Data</h3>
        <p style={{ fontSize:'0.82rem', color:'#B91C1C', margin:'0 0 1rem', lineHeight:1.5 }}>
          Permanently deletes ALL classes and student data from the database. This cannot be undone.
        </p>
        {wipeStep === 0 && (
          <button onClick={() => setWipeStep(1)}
            style={{ padding:'0.65rem 1.5rem', borderRadius:'var(--t-r-sm)', border:'none', background:'#DC2626', color:'white', fontSize:'0.88rem', fontWeight:700, cursor:'pointer', textTransform:'uppercase', letterSpacing:'0.06em' }}>
            Wipe ALL Classes &amp; Students
          </button>
        )}
        {wipeStep === 1 && (
          <div>
            <p style={{ fontSize:'0.8rem', color:'#7F1D1D', marginBottom:'0.5rem', fontWeight:600 }}>
              Type <strong>WIPE</strong> to confirm:
            </p>
            <input
              value={wipeConfirm}
              onChange={e => setWipeConfirm(e.target.value)}
              placeholder="WIPE"
              style={{ width:'100%', padding:'0.65rem 0.9rem', borderRadius:'var(--t-r-sm)', border:'1.5px solid #FCA5A5', fontSize:'0.95rem', fontFamily:'DM Sans, sans-serif', marginBottom:'0.75rem', boxSizing:'border-box', outline:'none', textTransform:'uppercase', letterSpacing:'0.1em' }}
            />
            <div style={{ display:'flex', gap:'0.6rem' }}>
              <button onClick={() => { setWipeStep(0); setWipeConfirm(''); }}
                style={{ flex:1, padding:'0.65rem', borderRadius:'var(--t-r-sm)', border:'1px solid var(--t-stone)', background:'white', color:'var(--t-slate)', fontSize:'0.85rem', fontWeight:600, cursor:'pointer' }}>
                Cancel
              </button>
              <button onClick={wipeAllData} disabled={wiping || wipeConfirm.trim().toUpperCase() !== 'WIPE'}
                style={{ flex:1, padding:'0.65rem', borderRadius:'var(--t-r-sm)', border:'none', background: wipeConfirm.trim().toUpperCase() === 'WIPE' ? '#DC2626' : '#CCC', color:'white', fontSize:'0.85rem', fontWeight:700, cursor: wiping || wipeConfirm.trim().toUpperCase() !== 'WIPE' ? 'not-allowed' : 'pointer', textTransform:'uppercase', letterSpacing:'0.06em' }}>
                {wiping ? 'Wiping…' : 'Confirm Wipe'}
              </button>
            </div>
          </div>
        )}
      </div>

      <div style={{ background:'var(--t-chalk)', borderRadius:'var(--t-r-lg)', padding:'1.25rem 1.5rem', border:'1px solid var(--t-stone)', textAlign:'center' }}>
        <p style={{ fontSize:'0.82rem', color:'var(--t-slate)', margin:0, fontStyle:'italic' }}>More controls coming soon.</p>
      </div>
    </div>
  );
}

// ─── Tab: Users ──────────────────────────────────────────────────────────────
function UsersTab({ classes }) {
  const [copied,          setCopied]          = useState(false);
  const [roster,          setRoster]          = useState([]);
  const [profLoading,     setProfLoading]     = useState(true);

  // Roster + comms opt-in now come from a single server-verified Cloud Function
  // call instead of a direct client-side `list`/per-doc `get` on the `teachers`
  // collection. That collection's Firestore rule used to be `allow read: if true`
  // so this code-based (no Firebase Auth) staff portal could see every teacher —
  // but that also meant anyone with the Firestore SDK could enumerate the entire
  // teacher database with zero login. `getAdminTeacherRoster` re-checks this same
  // admin access code server-side (Admin SDK bypasses Firestore rules), so the
  // rule can now restrict `list` to real Firebase-authenticated staff instead.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setProfLoading(true);
      try {
        // Staff identity, not a shared code (2026-10-03). The function verifies this token
        // server-side and checks the email against the same allowlist as firestore.rules.
        const idToken = await auth.currentUser?.getIdToken();
        const res = await fetch('https://australia-southeast1-tarongatracka.cloudfunctions.net/getAdminTeacherRoster', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
          body: JSON.stringify({}),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || 'Failed to load teacher roster');
        if (!cancelled) setRoster(data.teachers || []);
      } catch (err) {
        console.error('Failed to load teacher roster:', err);
        if (!cancelled) setRoster([]);
      } finally {
        if (!cancelled) setProfLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const registeredEmails = useMemo(
    () => roster.map(t => (t.email || '').toLowerCase()).filter(Boolean),
    [roster],
  );

  const teachers = useMemo(() => {
    const map = {};
    // Seed from all registered accounts first (so sign-ups with no class appear)
    registeredEmails.forEach(email => {
      if (!map[email]) map[email] = { email, schools: new Set(), classCount: 0 };
    });
    // Overlay with class data
    classes.forEach(cls => {
      if (!cls.teacherEmail) return;
      const key = cls.teacherEmail.toLowerCase();
      if (!map[key]) map[key] = { email: cls.teacherEmail, schools: new Set(), classCount: 0 };
      if (cls.schoolName) map[key].schools.add(cls.schoolName);
      map[key].classCount++;
    });
    return Object.values(map)
      .map(t => ({ ...t, schools: [...t.schools] }))
      .sort((a, b) => a.email.localeCompare(b.email));
  }, [classes, registeredEmails]);

  const profiles = useMemo(() => {
    const byLowerEmail = {};
    roster.forEach(t => { if (t.email) byLowerEmail[t.email.toLowerCase()] = t; });
    const out = {};
    teachers.forEach(t => {
      const match = byLowerEmail[t.email.toLowerCase()];
      out[t.email] = { commsOptIn: match ? (match.commsOptIn ?? null) : null };
    });
    return out;
  }, [teachers, roster]);

  const optInEmails = teachers.filter(t => profiles[t.email]?.commsOptIn === true).map(t => t.email);

  const copyEmails = () => {
    if (!optInEmails.length) return;
    navigator.clipboard?.writeText(optInEmails.join(', ')).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2200); });
  };

  return (
    <div style={{ display:'flex', flexDirection:'column', gap:'1.25rem' }}>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', flexWrap:'wrap', gap:'0.75rem' }}>
        <div>
          <h2 style={{ fontSize:'1.3rem', fontWeight:800, color:'var(--t-deep)', margin:'0 0 0.25rem' }}>Users</h2>
          <p style={{ color:'var(--t-slate)', fontSize:'0.85rem', margin:0 }}>
            {teachers.length} registered teacher{teachers.length !== 1 ? 's' : ''} across {classes.length} class{classes.length !== 1 ? 'es' : ''}.
          </p>
        </div>
        <button onClick={copyEmails} disabled={!optInEmails.length}
          style={{ padding:'0.5rem 1.1rem', borderRadius:'var(--t-r-pill)', border:'none', background: copied ? '#22C55E' : optInEmails.length ? GREEN : '#CCC', color:'white', fontWeight:700, fontSize:'0.82rem', cursor: optInEmails.length ? 'pointer' : 'not-allowed', transition:'background 0.2s', whiteSpace:'nowrap' }}>
          {copied ? `✓ Copied ${optInEmails.length} email${optInEmails.length !== 1 ? 's' : ''}!` : `Copy Opted-In Emails (${optInEmails.length})`}
        </button>
      </div>

      <div style={{ background:'var(--t-foam)', border:'1px solid var(--t-mist)', borderRadius:'var(--t-r-md)', padding:'0.75rem 1rem', fontSize:'0.8rem', color:'var(--t-slate)', lineHeight:1.6 }}>
        <strong style={{ color:'var(--t-deep)' }}>Communication consent</strong> is collected at sign-up. The "Copy Opted-In Emails" button only includes teachers who have explicitly opted in. Teachers marked <strong>No Contact</strong> or with no preference on record are excluded.
      </div>

      {teachers.length === 0 ? (
        <div style={{ background:'var(--t-chalk)', borderRadius:'var(--t-r-md)', border:'1px solid var(--t-mist)', padding:'2rem', textAlign:'center', color:'var(--t-ash)', fontSize:'0.88rem' }}>
          No registered users yet.
        </div>
      ) : (
        <div style={{ background:'white', borderRadius:'var(--t-r-md)', border:'1px solid var(--t-mist)', overflow:'hidden' }}>
          <table style={{ width:'100%', borderCollapse:'collapse', fontSize:'0.85rem' }}>
            <thead>
              <tr style={{ background:'var(--t-chalk)', borderBottom:'2px solid var(--t-mist)' }}>
                {['Email', 'School(s)', 'Classes', 'Comms'].map(h => (
                  <th key={h} style={{ padding:'0.65rem 1rem', textAlign: h==='Classes'||h==='Comms' ? 'center' : 'left', fontSize:'0.62rem', fontWeight:700, color:'var(--t-ash)', textTransform:'uppercase', letterSpacing:'0.08em' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {teachers.map((t, i) => {
                const optIn = profLoading ? null : (profiles[t.email]?.commsOptIn ?? null);
                return (
                  <tr key={t.email} style={{ borderBottom:'1px solid var(--t-mist)', background: i%2===0 ? 'transparent' : 'var(--t-chalk)' }}>
                    <td style={{ padding:'0.75rem 1rem', fontWeight:600, color:'var(--t-deep)' }}>{t.email}</td>
                    <td style={{ padding:'0.75rem 1rem', color:'var(--t-slate)', fontSize:'0.82rem' }}>
                      {t.schools.length > 0 ? t.schools.join(', ') : <span style={{ color:'var(--t-ash)' }}> - </span>}
                    </td>
                    <td style={{ padding:'0.75rem 1rem', color:'var(--t-mid)', fontWeight:700, textAlign:'center' }}>{t.classCount}</td>
                    <td style={{ padding:'0.75rem 1rem', textAlign:'center' }}>
                      {profLoading ? (
                        <span style={{ color:'var(--t-ash)', fontSize:'0.75rem' }}>…</span>
                      ) : optIn === true ? (
                        <span style={{ background:'#F0FDF4', color:'#16A34A', border:'1px solid #BBF7D0', borderRadius:999, padding:'0.15rem 0.6rem', fontSize:'0.68rem', fontWeight:700 }}>Opted In</span>
                      ) : (
                        <span style={{ background:'#FEF2F2', color:'#DC2626', border:'1px solid #FECACA', borderRadius:999, padding:'0.15rem 0.6rem', fontSize:'0.68rem', fontWeight:700 }}>No Contact</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ─── Tab: Challenges ─────────────────────────────────────────────────────────
function normalizeSchoolId(name) {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
}

function BookingsTab() {
  return (
    <div style={{ background:'white', borderRadius:'var(--t-r-lg)', border:'1px solid var(--t-stone)', boxShadow:'var(--t-shadow-sm)', padding:'1.4rem 1.5rem' }}>
      <div style={{ display:'flex', alignItems:'baseline', justifyContent:'space-between', gap:'0.75rem', flexWrap:'wrap', marginBottom:'1rem' }}>
        <h2 style={{ margin:0, fontSize:'1.05rem', fontWeight:800, color:'var(--t-deep)' }}>Device Bookings</h2>
        <span style={{ fontSize:'0.72rem', color:'var(--t-slate)', fontWeight:600 }}>{DEVICE_CAPACITY} Tracka devices available per day · live calendar</span>
      </div>
      <DeviceBookingCalendar mode="staff" />
    </div>
  );
}

function ChallengesTab() {
  const [submissions,    setSubmissions]    = useState([]);
  const [leaderboard,    setLeaderboard]    = useState([]);
  const [filter,         setFilter]         = useState('pending');
  const [actioning,      setActioning]      = useState(null);
  const [lightbox,       setLightbox]       = useState(null);
  const [editingSchool,  setEditingSchool]  = useState(null); // { id, name, totalPoints }
  const [editPts,        setEditPts]        = useState('');

  useEffect(() => {
    const q = query(collection(db, 'challengeSubmissions'), orderBy('submittedAt', 'desc'));
    return onSnapshot(q, snap => setSubmissions(snap.docs.map(d => ({ id: d.id, ...d.data() }))));
  }, []);

  useEffect(() => {
    const q = query(collection(db, 'schools'), orderBy('totalPoints', 'desc'), limit(20));
    return onSnapshot(q, snap => setLeaderboard(snap.docs.map(d => ({ id: d.id, ...d.data() }))));
  }, []);

  const approve = async (sub) => {
    setActioning(sub.id);
    try {
      await updateDoc(doc(db, 'challengeSubmissions', sub.id), { status: 'approved', approvedAt: serverTimestamp() });
      const sid = normalizeSchoolId(sub.schoolName || '');
      await setDoc(doc(db, 'schools', sid), { name: sub.schoolName, totalPoints: increment(sub.pointsValue || 0), lastUpdated: serverTimestamp() }, { merge: true });
    } catch (e) { alert('Approval failed: ' + e.message); }
    setActioning(null);
  };

  const reject = async (sub) => {
    if (!window.confirm(`Reject "${sub.challengeName}" from ${sub.schoolName}?`)) return;
    setActioning(sub.id);
    try {
      await updateDoc(doc(db, 'challengeSubmissions', sub.id), { status: 'rejected', rejectedAt: serverTimestamp() });
    } catch (e) { alert('Reject failed: ' + e.message); }
    setActioning(null);
  };

  const saveSchoolPts = async () => {
    const pts = parseInt(editPts, 10);
    if (isNaN(pts) || pts < 0) { alert('Enter a valid non-negative number.'); return; }
    try {
      await setDoc(doc(db, 'schools', editingSchool.id), { totalPoints: pts, lastUpdated: serverTimestamp() }, { merge: true });
      setEditingSchool(null);
    } catch (e) { alert('Save failed: ' + e.message); }
  };

  const toggleGallery = async (sub) => {
    setActioning(sub.id);
    try {
      await updateDoc(doc(db, 'challengeSubmissions', sub.id), sub.inGallery
        ? { inGallery: false, galleryAt: deleteField() }
        : { inGallery: true, galleryAt: serverTimestamp() });
    } catch (e) { alert('Gallery update failed: ' + e.message); }
    setActioning(null);
  };

  const revoke = async (sub) => {
    if (!window.confirm(`Revoke approval for "${sub.challengeName}" from ${sub.schoolName}? This will subtract ${sub.pointsValue} pts from their total.`)) return;
    setActioning(sub.id);
    try {
      await updateDoc(doc(db, 'challengeSubmissions', sub.id), { status: 'pending', approvedAt: deleteField(), inGallery: false, galleryAt: deleteField() });
      const sid = normalizeSchoolId(sub.schoolName || '');
      await setDoc(doc(db, 'schools', sid), { totalPoints: increment(-(sub.pointsValue || 0)), lastUpdated: serverTimestamp() }, { merge: true });
    } catch (e) { alert('Revoke failed: ' + e.message); }
    setActioning(null);
  };

  const filtered = filter === 'all' ? submissions : submissions.filter(s => s.status === filter);
  const pendingCount = submissions.filter(s => s.status === 'pending').length;

  const statusStyle = (s) => {
    if (s === 'approved') return { color:'#166534', background:'#DCFCE7', border:'1px solid #86EFAC' };
    if (s === 'rejected') return { color:'#991B1B', background:'#FEE2E2', border:'1px solid #FCA5A5' };
    return { color:'#92400E', background:'#FEF3C7', border:'1px solid #FCD34D' };
  };

  const fmtDate = (ts) => {
    if (!ts) return '—';
    const d = ts.toDate ? ts.toDate() : new Date(ts);
    return d.toLocaleDateString('en-AU', { day:'numeric', month:'short', year:'numeric' });
  };

  return (
    <div>
      {/* Leaderboard */}
      <div style={{ background:'white', borderRadius:'var(--t-r-lg)', border:'1px solid var(--t-stone)', padding:'1.25rem', marginBottom:'1.5rem' }}>
        <h3 style={{ fontSize:'0.9rem', fontWeight:700, color:'var(--t-deep)', margin:'0 0 1rem', textTransform:'uppercase', letterSpacing:'0.06em' }}>School Leaderboard</h3>
        {leaderboard.length === 0 ? (
          <p style={{ fontSize:'0.82rem', color:'var(--t-ash)', fontStyle:'italic' }}>No schools have earned points yet.</p>
        ) : (
          <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(260px, 1fr))', gap:'0.5rem' }}>
            {leaderboard.map((school, i) => {
              const maxPts = leaderboard[0]?.totalPoints || 1;
              const barW   = Math.round((school.totalPoints / maxPts) * 100);
              const medal  = i === 0 ? '#B45309' : i === 1 ? '#6B7280' : i === 2 ? '#92400E' : 'var(--t-ash)';
              return (
                <div key={school.id} style={{ padding:'0.6rem 0.75rem', borderRadius:'var(--t-r-sm)', background:'var(--t-chalk)', border:'1px solid var(--t-mist)' }}>
                  {editingSchool?.id === school.id ? (
                    <div style={{ display:'flex', alignItems:'center', gap:'0.5rem' }}>
                      <span style={{ fontSize:'0.8rem', fontWeight:600, color:'var(--t-deep)', flex:1 }}>{school.name || school.id}</span>
                      <input type="number" value={editPts} onChange={e => setEditPts(e.target.value)} min="0"
                        style={{ width:'80px', padding:'0.25rem 0.5rem', borderRadius:'var(--t-r-sm)', border:'1.5px solid var(--t-mid)', fontSize:'0.82rem', fontFamily:'DM Sans, sans-serif', textAlign:'right' }}
                        onKeyDown={e => { if (e.key === 'Enter') saveSchoolPts(); if (e.key === 'Escape') setEditingSchool(null); }}
                        autoFocus />
                      <span style={{ fontSize:'0.75rem', color:'var(--t-ash)' }}>pts</span>
                      <button onClick={saveSchoolPts} style={{ padding:'0.25rem 0.65rem', borderRadius:'var(--t-r-pill)', border:'none', background:'var(--t-mid)', color:'white', fontSize:'0.73rem', fontWeight:700, cursor:'pointer' }}>Save</button>
                      <button onClick={() => setEditingSchool(null)} style={{ padding:'0.25rem 0.65rem', borderRadius:'var(--t-r-pill)', border:'1px solid var(--t-stone)', background:'white', color:'var(--t-slate)', fontSize:'0.73rem', cursor:'pointer' }}>Cancel</button>
                    </div>
                  ) : (
                    <div style={{ display:'grid', gridTemplateColumns:'1.5rem 1fr auto auto', gap:'0.6rem', alignItems:'center' }}>
                      <span style={{ fontSize:'0.75rem', fontWeight:800, color:medal, textAlign:'center' }}>{i + 1}</span>
                      <div>
                        <div style={{ fontSize:'0.8rem', fontWeight:600, color:'var(--t-deep)', marginBottom:'0.2rem' }}>{school.name || school.id}</div>
                        <div style={{ height:'4px', background:'var(--t-mist)', borderRadius:'2px', overflow:'hidden' }}>
                          <div style={{ width:`${barW}%`, height:'100%', background:'var(--t-mid)', borderRadius:'2px' }} />
                        </div>
                      </div>
                      <span style={{ fontSize:'0.78rem', fontWeight:700, color:'var(--t-mid)', whiteSpace:'nowrap' }}>{school.totalPoints} pts</span>
                      <button onClick={() => { setEditingSchool(school); setEditPts(String(school.totalPoints)); }}
                        style={{ fontSize:'0.68rem', color:'var(--t-ash)', background:'none', border:'1px solid var(--t-mist)', borderRadius:'var(--t-r-pill)', padding:'0.2rem 0.5rem', cursor:'pointer' }}>
                        Edit
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Submissions */}
      <div style={{ background:'white', borderRadius:'var(--t-r-lg)', border:'1px solid var(--t-stone)', padding:'1.25rem' }}>
        <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:'1rem', gap:'1rem', flexWrap:'wrap' }}>
          <h3 style={{ fontSize:'0.9rem', fontWeight:700, color:'var(--t-deep)', margin:0, textTransform:'uppercase', letterSpacing:'0.06em' }}>
            Challenge Submissions
            {pendingCount > 0 && <span style={{ marginLeft:'0.6rem', background:'#EF4444', color:'white', fontSize:'0.65rem', fontWeight:800, padding:'0.1rem 0.5rem', borderRadius:'var(--t-r-pill)' }}>{pendingCount} pending</span>}
          </h3>
          <div style={{ display:'flex', gap:'0.4rem' }}>
            {['pending','approved','rejected','all'].map(f => (
              <button key={f} onClick={() => setFilter(f)}
                style={{ padding:'0.3rem 0.75rem', borderRadius:'var(--t-r-pill)', border:`1.5px solid ${filter===f ? 'var(--t-mid)' : 'var(--t-stone)'}`, background: filter===f ? 'var(--t-mid)' : 'white', color: filter===f ? 'white' : 'var(--t-slate)', fontSize:'0.75rem', fontWeight:600, cursor:'pointer', textTransform:'capitalize' }}>
                {f}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <p style={{ fontSize:'0.82rem', color:'var(--t-ash)', fontStyle:'italic', textAlign:'center', padding:'2rem 0' }}>No {filter === 'all' ? '' : filter} submissions.</p>
        ) : (
          <div style={{ display:'flex', flexDirection:'column', gap:'0.75rem' }}>
            {filtered.map(sub => (
              <div key={sub.id} style={{ border:'1px solid var(--t-stone)', borderRadius:'var(--t-r-md)', overflow:'hidden' }}>
                <div style={{ display:'grid', gridTemplateColumns:'1fr auto', gap:'1rem', padding:'0.9rem 1rem', alignItems:'start' }}>
                  <div>
                    <div style={{ display:'flex', alignItems:'center', gap:'0.6rem', marginBottom:'0.35rem', flexWrap:'wrap' }}>
                      <span style={{ fontSize:'0.88rem', fontWeight:700, color:'var(--t-deep)' }}>{sub.challengeName}</span>
                      <span style={{ fontSize:'0.65rem', fontWeight:700, padding:'0.15rem 0.5rem', borderRadius:'var(--t-r-pill)', ...statusStyle(sub.status) }}>{sub.status}</span>
                      <span style={{ fontSize:'0.68rem', fontWeight:700, color:'var(--t-mid)', background:'var(--t-foam)', padding:'0.15rem 0.45rem', borderRadius:'var(--t-r-pill)' }}>+{sub.pointsValue} pts</span>
                      {sub.inGallery && <span style={{ fontSize:'0.65rem', fontWeight:700, color:'#7C3AED', background:'#F5F3FF', border:'1px solid #DDD6FE', padding:'0.15rem 0.5rem', borderRadius:'var(--t-r-pill)' }}>In gallery</span>}
                    </div>
                    <div style={{ fontSize:'0.78rem', color:'var(--t-slate)', marginBottom:'0.2rem' }}>
                      <strong>{sub.schoolName}</strong> · {sub.teacherEmail}
                    </div>
                    <div style={{ fontSize:'0.72rem', color:'var(--t-ash)' }}>Submitted {fmtDate(sub.submittedAt)}{sub.approvedAt ? ` · Approved ${fmtDate(sub.approvedAt)}` : ''}</div>
                    {sub.note && <p style={{ fontSize:'0.78rem', color:'var(--t-slate)', margin:'0.5rem 0 0', fontStyle:'italic' }}>"{sub.note}"</p>}
                  </div>

                  <div style={{ display:'flex', flexDirection:'column', gap:'0.4rem', alignItems:'flex-end' }}>
                    {/* Evidence thumbnail */}
                    {sub.evidenceUrl && (
                      <div style={{ display:'flex', gap:'0.4rem', alignItems:'center' }}>
                        <img
                          src={sub.evidenceUrl} alt="evidence"
                          onClick={() => setLightbox(sub.evidenceUrl)}
                          style={{ width:'56px', height:'56px', objectFit:'cover', borderRadius:'var(--t-r-sm)', border:'1px solid var(--t-stone)', cursor:'pointer' }}
                          onError={e => e.target.style.display='none'}
                        />
                        <a href={sub.evidenceUrl} target="_blank" rel="noopener noreferrer" download
                          style={{ fontSize:'0.7rem', color:'var(--t-mid)', fontWeight:600, textDecoration:'none', padding:'0.3rem 0.6rem', border:'1px solid var(--t-mid)', borderRadius:'var(--t-r-pill)', whiteSpace:'nowrap' }}>
                          Download
                        </a>
                      </div>
                    )}

                    {/* Actions */}
                    {sub.status === 'pending' && (
                      <div style={{ display:'flex', gap:'0.4rem' }}>
                        <button onClick={() => approve(sub)} disabled={actioning === sub.id}
                          style={{ padding:'0.4rem 0.9rem', borderRadius:'var(--t-r-pill)', border:'none', background:'#166534', color:'white', fontSize:'0.75rem', fontWeight:700, cursor:'pointer', opacity: actioning===sub.id ? 0.6 : 1 }}>
                          {actioning === sub.id ? 'Saving…' : 'Approve'}
                        </button>
                        <button onClick={() => reject(sub)} disabled={actioning === sub.id}
                          style={{ padding:'0.4rem 0.9rem', borderRadius:'var(--t-r-pill)', border:'1px solid #EF4444', background:'white', color:'#EF4444', fontSize:'0.75rem', fontWeight:700, cursor:'pointer' }}>
                          Reject
                        </button>
                      </div>
                    )}
                    {sub.status === 'approved' && (
                      <div style={{ display:'flex', flexDirection:'column', alignItems:'flex-end', gap:'0.3rem' }}>
                        <span style={{ fontSize:'0.72rem', color:'#166534', fontWeight:600 }}>Points awarded</span>
                        <button onClick={() => toggleGallery(sub)} disabled={actioning === sub.id}
                          style={{ padding:'0.35rem 0.85rem', borderRadius:'var(--t-r-pill)', fontSize:'0.72rem', fontWeight:700, cursor:'pointer', opacity: actioning===sub.id ? 0.6 : 1,
                            border: sub.inGallery ? '1px solid #7C3AED' : 'none',
                            background: sub.inGallery ? 'white' : '#7C3AED',
                            color: sub.inGallery ? '#7C3AED' : 'white' }}>
                          {sub.inGallery ? 'Remove from gallery' : 'Post to gallery'}
                        </button>
                        <button onClick={() => revoke(sub)} disabled={actioning === sub.id}
                          style={{ fontSize:'0.68rem', fontWeight:600, color:'#6B7280', background:'none', border:'1px solid #D1D5DB', borderRadius:'var(--t-r-pill)', padding:'0.25rem 0.6rem', cursor:'pointer' }}>
                          Revoke
                        </button>
                      </div>
                    )}
                    {sub.status === 'rejected' && (
                      <button onClick={() => approve(sub)} disabled={actioning === sub.id}
                        style={{ padding:'0.35rem 0.75rem', borderRadius:'var(--t-r-pill)', border:'1px solid #166534', background:'white', color:'#166534', fontSize:'0.72rem', fontWeight:600, cursor:'pointer' }}>
                        Re-approve
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Lightbox */}
      {lightbox && (
        <div onClick={() => setLightbox(null)} style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.85)', zIndex:9999, display:'flex', alignItems:'center', justifyContent:'center', padding:'1.5rem' }}>
          <div onClick={e => e.stopPropagation()} style={{ position:'relative', maxWidth:'90vw', maxHeight:'90vh' }}>
            <img src={lightbox} alt="evidence" style={{ maxWidth:'100%', maxHeight:'85vh', borderRadius:'var(--t-r-md)', objectFit:'contain' }} />
            <div style={{ display:'flex', gap:'0.75rem', justifyContent:'center', marginTop:'0.75rem' }}>
              <a href={lightbox} target="_blank" rel="noopener noreferrer" download
                style={{ padding:'0.5rem 1.25rem', borderRadius:'var(--t-r-pill)', background:'white', color:'var(--t-deep)', fontSize:'0.82rem', fontWeight:700, textDecoration:'none' }}>
                Download
              </a>
              <button onClick={() => setLightbox(null)}
                style={{ padding:'0.5rem 1.25rem', borderRadius:'var(--t-r-pill)', background:'rgba(255,255,255,0.15)', border:'1px solid rgba(255,255,255,0.3)', color:'white', fontSize:'0.82rem', fontWeight:600, cursor:'pointer' }}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function AdminDashboardScreen() {
  const { setCurrentScreen, setSelectedAdminClass, teacher, authLoading } = useApp();

  const [tab, setTab] = useState('overview');

  // ⚠️ The portal is gated on a REAL SIGNED-IN STAFF ACCOUNT (2026-10-03), not a shared code.
  //    `teacher` is the Firebase Auth user; the allowlist mirrors isWildlyStaff() in
  //    firestore.rules, which is what actually enforces this server-side.
  //    Wait for authLoading before bouncing, or a page refresh throws a signed-in staff member
  //    back to the login screen while Firebase is still restoring the session.
  const staffEmail = teacher?.email || null;
  // null = still checking. Bouncing on `false` only, never on null, or a refresh throws a
  // signed-in administrator out while the staffAdmins lookup is still in flight.
  const [isStaff, setIsStaff] = useState(null);

  useEffect(() => {
    let cancelled = false;
    if (authLoading) return;
    // Resolved asynchronously even for the no-email case, so the effect never sets state
    // synchronously in its own body.
    Promise.resolve(staffEmail ? isTarongaStaff(staffEmail) : false)
      .then(ok => { if (!cancelled) setIsStaff(ok); });
    return () => { cancelled = true; };
  }, [authLoading, staffEmail]);

  useEffect(() => {
    if (isStaff === false) setCurrentScreen('adminLogin');
  }, [isStaff, setCurrentScreen]);

  // Classes data
  const [classes,  setClasses]  = useState([]);
  const [loading,  setLoading]  = useState(true);

  // 🚫 The daily and night access-code state, its loader and both generators were removed on
  //    2026-11-19 along with the header pills they fed. They had been dead for longer than
  //    that — eslint reported all seven as unused BEFORE the pills went — and nothing in src/
  //    outside this file reads `accessCodes`. ⚠️ The Generate Access Code panel in the Control
  //    Room is the last piece of the same abandoned feature.

  // Load all classes with student counts
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const snap = await getDocs(collection(db, 'classes'));
        const results = await Promise.all(snap.docs.map(async classDoc => {
          const d = classDoc.data();
          try {
            const studentsSnap = await getDocs(collection(db, 'classes', classDoc.id, 'students'));
            let completedCount=0, quizSum=0, quizCount=0, totalBadges=0;
            const hasZzStudents = studentsSnap.docs.some(s => s.data().zzSessionComplete === true || s.data().zoosnooz);
            studentsSnap.docs.forEach(studentDoc => {
              const sd = studentDoc.data();
              // ZooYard tracks completion/badges/quiz under `zooyard`, with no top-level
              // `completed` flag or `badges` array, so it needs its own branch here.
              const zyDone = ZOOYARD_ANIMALS.filter(a => sd.zooyard?.[a.id]?.completed);
              // Each programme stores completion under its own key. Evolve was missing, so an
              // Evolve student who finished still counted as incomplete — which is why the GAGA
              // class read 0% and dragged "All Subjects" completion down to 78%.
              const isComplete = sd.completed === true || sd.zzSessionComplete === true
                || sd.zooyard?.sessionCompleted === true || sd.evolve?.sessionCompleted === true;
              if (isComplete) completedCount++;
              // Outside the isComplete gate on purpose: a student who has answered questions but
              // not yet submitted still has a real score, and the teacher portal counts them.
              // Gating on completion also meant the number jumped around mid-excursion.
              let qPct = null;
              if (sd.zoosnooz && typeof sd.zoosnooz === 'object') {
                const attempted = ZOOSNOOZ_ANIMALS.filter(a => sd.zoosnooz[a.id]?.quizCorrect !== undefined);
                if (attempted.length > 0) {
                  const correct = attempted.filter(a => sd.zoosnooz[a.id].quizCorrect === true).length;
                  qPct = Math.round((correct / attempted.length) * 100);
                }
              }
              if (qPct === null && zyDone.length > 0) {
                qPct = Math.round((zyDone.filter(a => sd.zooyard[a.id].quizCorrect === true).length / zyDone.length) * 100);
              }
              // From the student's own answers rather than the stored quizPercent field, which is
              // only written at submit — so a student who answered but never submitted was missing
              // entirely. That is why 8STEAM read 67% here and 70% on the teacher side.
              if (qPct === null) qPct = studentQuizPercent(sd) ?? sd.quizPercent ?? sd.quizPercentage ?? null;
              if (qPct !== null) { quizSum += qPct; quizCount++; }
              totalBadges += (sd.badges?.length || 0) + zyDone.length;
            });
            return {
              classCode: classDoc.id, className: d.className || '',
              schoolName: d.schoolName || '', teacherEmail: d.teacherEmail || '',
              stage: d.stage ?? null, yearGroup: d.yearGroup || '',
              sessionType: d.sessionType || (hasZzStudents ? 'zoosnooz' : 'standard'),
              location: d.location || null, subject: d.subject || null,
              studentCount: studentsSnap.size, completedCount,
              completionPercent: studentsSnap.size > 0 ? Math.round((completedCount/studentsSnap.size)*100) : 0,
              quizAverage: quizCount > 0 ? Math.round(quizSum/quizCount) : null,
              totalBadges, createdAt: d.createdAt || null,
            };
          } catch { return null; }
        }));
        if (!cancelled) { setClasses(results.filter(Boolean)); setLoading(false); }
      } catch (e) {
        console.error('Admin fetch error:', e);
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);




  const tabs = ['overview', 'analytics', 'programmes', 'review', 'manage', 'controlRoom'];
  // 🚫 No emoji. A padlock on one tab and nothing on the other five reads as decoration, not as
  //    a warning — the tab bar marks the Control Room in colour instead, which survives being
  //    read quickly.
  const tabLabels = { overview:'Overview', analytics:'Analytics', programmes:'Programmes', review:'Review', manage:'Manage', controlRoom:'Control Room' };

  return (
    <div className="ad-root">
      <style>{AD_CSS}</style>

      {/* Header */}
      {/* 🚫 THE TWO ACCESS-CODE PILLS ARE GONE (2026-11-19). They sat in the most prominent
          strip of the portal saying "Daily Code: Paused" and "Night Session: Paused", with
          pointer events off — a label for a feature that no longer exists. Nothing in src/
          outside this file reads `accessCodes`. The generator in the Control Room is the other
          half of the same dead feature.
          ⚠️ If codes ever come back, they come back as something a staff member can act on,
          not as a greyed-out word. */}
      <div className="ad-top">
        <div className="ad-brand">
          <span className="ad-mark"><img src="/images/logo.png" alt="" onError={e=>e.target.style.display='none'} /></span>
          <div>
            <h1 className="taronga-title">Taronga Staff Portal</h1>
            <p>Classes, programmes and student work</p>
          </div>
        </div>
        <div style={{ display:'flex', alignItems:'center', gap:'0.8rem' }}>
          {staffEmail && <span className="ad-who">{staffEmail}</span>}
          {/* A real sign-out: the session is a Firebase Auth session, so clearing local state
              alone would leave the account signed in on a shared Taronga machine. */}
          <button className="ad-out"
            onClick={async ()=>{ try { await auth.signOut(); } catch (e) { console.warn('Sign out failed:', e); } setCurrentScreen('home'); }}>
            Sign out
          </button>
        </div>
      </div>

      {/* Tab bar */}
      <div className="ad-tabs">
        <div className="ad-tabs-in">
          {tabs.map(t => (
            <button key={t} onClick={()=>setTab(t)}
              className={`ad-tab${tab===t ? ' is-on' : ''}${t==='controlRoom' ? ' is-danger' : ''}`}>
              {tabLabels[t]}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="ad-page">
        <div className="ad-page-in">
          {tab === 'overview'    && <OverviewTab classes={classes} loading={loading} onClassClick={code=>{setSelectedAdminClass(code);setCurrentScreen('adminClassView');}} />}
          {tab === 'analytics'   && <AnalyticsTab classes={classes} />}
          {tab === 'programmes'  && <ProgrammesTab classes={classes} />}
          {tab === 'review'      && <ReviewTab classes={classes} />}
          {tab === 'manage'      && <ManageTab classes={classes} />}
          {tab === 'controlRoom' && <ControlRoomTab />}
        </div>
      </div>
    </div>
  );
}
