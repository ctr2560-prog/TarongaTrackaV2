import { useState, useEffect, useRef, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { useStudent } from '../context/StudentContext';
import { ZOOSNOOZ_ANIMALS } from '../data/zoosnoozAnimals';
import StudentFeedbackModal from '../components/StudentFeedbackModal';
import { doc, getDoc, setDoc, updateDoc, serverTimestamp, collection, query, where, getDocs } from 'firebase/firestore';
import { ref as storageRef, uploadBytesResumable } from 'firebase/storage';
import { db, storage } from '../firebase';
import { normaliseCode, safeStudentId, legacyStoragePath, getMinWords } from '../utils/helpers';
import { findMediaPath } from '../utils/mediaProbe';
import { mintStudentMedia } from '../utils/useSignedMedia';
import { clipKey, saveClip, loadClip, clearClips } from '../utils/zzClipStore';
import { labelRecording } from '../utils/containerSniff';
import { buildObservationScore } from '../utils/scoring';

const INTER_DURATION = { tiger: 30, lion: 30, rhino: 0, binturong: 0, 'sun-bear': 0 };

// ── Documentary geometry ────────────────────────────────────────────────────
// The stitched film's canvas. ⚠️ Read the Capture geometry block below before using any of this
// for a preview — since 2026-11-01 the previews are deliberately NOT on the film's shape.
//
// ⚠️ The rule this block used to state — "the preview must show what the film will show" — was
// Evolve's hard-won lesson and it is still the right default. It was overridden here by an
// explicit decision, not forgotten: a 9:16 viewfinder is a 219px sliver on a phone, and Cameron
// chose 56% more picture over an exact match. What survives of the rule, and must not be given
// up: 🚫 never use `object-fit: cover` on a preview, and never let the two surfaces a STUDENT
// sees (the viewfinder and the clip card) disagree with each other.
const ZZ_FILM_W = 720, ZZ_FILM_H = 1280;
const ZZ_FILM_TOP = 80, ZZ_FILM_BOT = 260;

// How long one clip runs. Was 10s for the first trial (2026-11-17); Cameron asked for longer
// after watching students run out of clip before the animal did anything.
//
// ⚠️⚠️ THIS NUMBER IS NOT FREE, AND THE COST LANDS ON THE STITCH, NOT THE RECORDING. The
//    documentary is captured in REAL TIME — five clips at 20s is 100s of footage plus 17s of
//    cards, and for all of it the phone must stay awake, in the app, with the screen on. A
//    phone that dims mid-stitch is exactly what produced a cards-only film in the trial.
// 🚫 Do not raise this to 30s or beyond without moving the film off the phone first (the
//    teacher-side build). At 20s the stitch is ~2 minutes; at 30s it is ~3.
const ZZ_CLIP_SECONDS = 20;
// ⚠️ THE FOOTAGE IS THE WHOLE FRAME NOW, so this is the canvas aspect, not a band.
// The branding used to sit in solid bands above and below, which left the footage a
// 720x940 slot (0.766). A phone held upright gives a 0.5625 feed, so it landed 529x940
// with 95px black bars down each side — Cameron saw exactly that on a real handset.
// The bands are gradient scrims painted OVER the footage now, so an upright phone fills
// the frame completely. ZZ_FILM_TOP / ZZ_FILM_BOT survive as the scrim depths and as the
// text layout origin, which is why the caption offsets below are unchanged.
// ⚠️ NOTHING READS THIS ANY MORE — the viewfinder and the clip card moved to
// ZZ_CAPTURE_ASPECT on 2026-11-01, and the bundler tree-shakes this out. It is kept because it
// names drawFrame's actual output shape, which is still 720x1280, and because the arithmetic in
// the comments below is expressed in it. 🚫 Do not re-point a preview at it to tidy it away.
export const ZZ_VIDEO_ASPECT = ZZ_FILM_W / ZZ_FILM_H;

// ── Capture geometry ────────────────────────────────────────────────────────
// ⚠️⚠️ THE CAPTURE SHAPE IS DELIBERATELY NOT THE FILM SHAPE, as of 2026-11-01. This is
// Cameron's call and it overrides the rule above, so read this before "fixing" it back.
//
// The film is 9:16 (0.5625). On a 390x640 phone that gives a viewfinder of 219x389 — a narrow
// sliver, because a 9:16 box in a short space can only be that wide. The finished card is a much
// roomier shape, and he asked for the viewfinder to be a scaled-up version of it: "the film modal
// should be the same aspect ratio as the card ... a bit bigger ... for the visibility". Measured:
// 341x389, which is 56% more picture.
//
// He accepted the consequence in the same breath — "at this point I don't even care if the zoom
// is a thing with the film modal" — so capture and film no longer agree on shape, on purpose.
// 🚫 Do not re-point the viewfinder or the clip card at ZZ_VIDEO_ASPECT to make them "consistent".
//    That is a 56% reduction in what a student can see while filming, and it was asked for.
// ⚠️ The viewfinder and the clip card must stay on the SAME constant as each other, so the two
//    things a student actually looks at never disagree. Only the film differs.
const ZZ_CARD_W = 390, ZZ_CARD_H = 445;
export const ZZ_CAPTURE_ASPECT = ZZ_CARD_W / ZZ_CARD_H;

// ── Rhino instrument calibration ────────────────────────────────────────────
// ⚠️ ONE SOURCE OF TRUTH, because there were two and they disagreed. The live pad called
// anything over 1.2 a CHARGE while the summary screen used 0.55, so the same drag could read
// WALK during the activity and CHARGE on the card afterwards.
// ⚠️ `speed` is canvas units per millisecond, straight from the pointer events.
// Cameron, 2026-11-03: "make it harder for a charge action (they are generally pretty slow)".
// A charge now needs a genuinely fast swipe rather than an ordinary drag.
const ZZ_RHINO_TROT = 1.2, ZZ_RHINO_CHARGE = 3.0;
// Canvas units per metre. Was 8, which turned a normal 20-second drag into 40m+ of rhino. The
// pad is 560x620, so a brisk session covers a few thousand units; 20 keeps a plausible
// enclosure-sized distance on screen.
const ZZ_RHINO_UNITS_PER_M = 20;
const zzRhinoGait = (maxSpeed) =>
  maxSpeed >= ZZ_RHINO_CHARGE ? { label: 'CHARGE', col: '#FBBF24' }
  : maxSpeed >= ZZ_RHINO_TROT ? { label: 'TROT',   col: '#A8C4B2' }
  : { label: 'WALK', col: '#4A9E6B' };

// ── Instruction type ────────────────────────────────────────────────────────
// The two places ZooSnooz tells a student what to DO — the mission brief on the insight
// screen, and the prompt above the writing box. Both use Taronga Headline, applied with
// `className="taronga-title"` alongside these.
//
// ⚠️ TWO THINGS THAT LOOK LIKE MISTAKES AND ARE NOT:
//
// 1. `lineHeight` is overridden. `.taronga-title` ships 1.1, which is right for a hero title
//    and far too tight for a full sentence. global.css marks the face "hero / branding only";
//    these are the first body-adjacent uses of it.
// 2. There is NO `fontWeight`. Taronga Headline is weight 400 only, so asking for 600/700
//    makes the browser synthesise bold and the text renders smeared. Both of these elements
//    used to carry a weight and looked worse for it.
//
// ⚠️ Bebas Neue, the declared fallback in global.css, is NOT loaded anywhere. If the TTF ever
//    fails to load the result is plain system sans, not a near-miss — so a report of "the font
//    looks wrong" means the file did not load, not that it needs tuning.
// ⚠️ THE vw TERM IS TUNED FOR PHONE WIDTHS, NOT DESKTOP. A clamp like
//    `clamp(1.15rem, 3.6vw, 1.5rem)` looks reasonable and is DEAD on every phone: 3.6vw of a
//    390px screen is 14px, below the 18.4px minimum, so the middle term never wins and every
//    handset renders the same fixed size. Measured 2026-10-22 — all three ZooSnooz scales were
//    flat from 360px to 430px. 🚫 When adding a clamp here, divide the minimum px by ~360 to get
//    a vw that actually does something: 18.4/360 ≈ 5.1vw.
const ZZ_INSTRUCTION = {
  fontSize:   'clamp(1.15rem, 5.1vw, 1.5rem)',
  lineHeight: 1.35,
  letterSpacing: '0.02em',
  margin: 0,
};

// ⚠️ The mission brief is DELIBERATELY larger than ZZ_INSTRUCTION, not a copy of it. It is the
//    first thing a student reads after tapping an animal and it carries the whole task, so it
//    is sized as a headline. They were briefly the same size (2026-10-22) and the mission did
//    not stand out. 🚫 Do not "tidy" these back into one constant — the difference is the point.
const ZZ_MISSION = {
  fontSize:   'clamp(1.45rem, 6.5vw, 2rem)',
  lineHeight: 1.25,
  letterSpacing: '0.02em',
  margin: 0,
};

// The small kicker above a mission brief. Same face, still a label.
const ZZ_KICKER = {
  fontSize: '0.95rem',
  letterSpacing: '0.18em',
  textTransform: 'uppercase',
  lineHeight: 1.2,
};

function ZzDoneScreen({ classCode, studentName, onDone }) {
  const [showFeedback, setShowFeedback] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setShowFeedback(true), 1400);
    return () => clearTimeout(t);
  }, []);
  return (
    <div style={{ position:'fixed', inset:0, background:'linear-gradient(160deg,#020D06,#071E14)', display:'flex', alignItems:'center', justifyContent:'center', padding:'1.5rem' }}>
      <div className="animate-scale-in" style={{ textAlign:'center', maxWidth:'400px', width:'100%' }}>
        <div style={{ fontSize:'4rem', marginBottom:'1rem' }}>🌙</div>
        <h2 className="taronga-title" style={{ fontSize:'2rem', color:'white', marginBottom:'0.5rem', letterSpacing:'0.06em' }}>Documentary Submitted!</h2>
        <p style={{ color:'#4A9E6B', marginBottom:'2rem', fontSize:'0.9rem', lineHeight:1.6 }}>Your night documentary has been sent to the Taronga team. Tap the NFC tag to watch it anytime.</p>
        <button onClick={onDone}
          style={{ width:'100%', padding:'0.75rem', background:'linear-gradient(135deg,#2E7D55,#4C1D95)', border:'none', borderRadius:'var(--t-r-pill)', color:'white', fontSize:'1rem', fontWeight:800, cursor:'pointer', letterSpacing:'0.06em', textTransform:'uppercase', boxShadow:'0 6px 20px rgba(46,125,85,0.5)' }}>
          Back to Home
        </button>
      </div>
      {showFeedback && (
        <StudentFeedbackModal
          classCode={classCode}
          studentName={studentName}
          sessionType="zoosnooz"
          onDone={onDone}
        />
      )}
    </div>
  );
}

export default function ZooSnoozScreen() {
  const { zzScreen, setZzScreen, setSessionType, setCurrentScreen, studentName, classCode, classStage, clearStudentSession } = useApp();
  const { userLocation, locationEnabled, enableLocation, gpsRequired, checkAnimalProximity, setCompletionCardDismissed } = useStudent();

  // ── Session state ─────────────────────────────────────────────────────────
  const [zzAnimal,     setZzAnimal]     = useState(null);
  const [zzPhase,      setZzPhase]      = useState('insight');
  const [zzCompleted,  setZzCompleted]  = useState({});
  const [zzSessionDone, setZzSessionDone] = useState(false);
  const [zzBadgeAnimal, setZzBadgeAnimal] = useState(null); // { animal, points, quizCorrect, totalDone, runningTotal }

  // ── Interaction ───────────────────────────────────────────────────────────
  const [interTimer,   setInterTimer]   = useState(30);
  const [interDone,    setInterDone]    = useState(false);
  // Tiger energy
  const [energyHeld,   setEnergyHeld]   = useState(false);
  const [tigerTimeline, setTigerTimeline] = useState([]);
  const [tigerStarted,  setTigerStarted]  = useState(false);
  const heldRef           = useRef(false);
  const tigerStartedRef   = useRef(false);
  // Lion sound
  const [soundLevel,   setSoundLevel]   = useState(0);
  const audioCtxRef   = useRef(null);
  const analyserRef   = useRef(null);
  const micStreamRef  = useRef(null);
  const soundRafRef   = useRef(null);
  const soundSampRef  = useRef([]);
  // Binturong light
  const lightVidRef   = useRef(null);
  const lightCanvRef  = useRef(null);
  const lightStreamRef = useRef(null);
  const [lightPct,     setLightPct]     = useState(null);
  // Rhino haptic
  const [hapticPos,    setHapticPos]    = useState({ x: 50, y: 50 });
  const [hapticDist,   setHapticDist]   = useState(0);
  const hapticDragRef = useRef(false);
  // Sketch
  const sketchRef  = useRef(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasDrawn,  setHasDrawn]  = useState(false);
  const sketchLastRef = useRef(null);

  // ── Lion extended ─────────────────────────────────────────────────────────
  const [lionMonitoring, setLionMonitoring] = useState(false);
  const [lionPeak,       setLionPeak]       = useState(0);
  const [lionHistory,    setLionHistory]    = useState([]);
  const [lionError,      setLionError]      = useState(false);
  const lionPeakRef         = useRef(0);
  const lionSampIntervalRef = useRef(null);
  // ── Binturong extended ────────────────────────────────────────────────────
  const [bintuScanning,   setBintuScanning]   = useState(false);
  const [bintuDone,       setBintuDone]       = useState(false);
  const [bintuBrightness, setBintuBrightness] = useState(0);
  const [bintuCamIdx,     setBintuCamIdx]     = useState(100);
  const [bintuReadings,   setBintuReadings]   = useState([]);
  const [bintuPeak,       setBintuPeak]       = useState(0);
  const [bintuMin,        setBintuMin]        = useState(255);
  const [bintuError,      setBintuError]      = useState(false);
  const bintuIntervalRef = useRef(null);
  // ── Rhino canvas ──────────────────────────────────────────────────────────
  const rhinoStateRef = useRef(null);
  const [rhinoTick,   setRhinoTick]  = useState(0);
  // ── Sun Bear label / color ────────────────────────────────────────────────
  const [sbLabel, setSbLabel] = useState(null);
  const [sbColor, setSbColor] = useState('#4A9E6B');
  const [sbSize,  setSbSize]  = useState(3);
  const sbLabelRef = useRef(null);
  const sbColorRef = useRef('#4A9E6B');
  const sbSizeRef  = useRef(3);

  // ── MCQ ───────────────────────────────────────────────────────────────────
  const [mcqAnswer,      setMcqAnswer]      = useState(null);
  const [mcqFirstOk,     setMcqFirstOk]     = useState(null);
  const [mcqRevealed,    setMcqRevealed]    = useState(false);
  const [mcqShowResult,  setMcqShowResult]  = useState(false);

  // ── Observation ───────────────────────────────────────────────────────────
  const [obsText,    setObsText]    = useState('');
  const [obsLock,    setObsLock]    = useState(20);
  const [obsOpen,    setObsOpen]    = useState(false);
  const [hintsOpen,  setHintsOpen]  = useState(false);

  // ── Video ─────────────────────────────────────────────────────────────────
  const [vidReady,      setVidReady]      = useState(false);
  const [zzRecording,   setZzRecording]   = useState(false);
  const [zzCountdown,   setZzCountdown]   = useState(ZZ_CLIP_SECONDS);
  const [zzUploadProgress, setZzUploadProgress] = useState({});
  const [zzVideoURLs,   setZzVideoURLs]   = useState({});    // { [animalId]: blobURL }
  const [nightVision,   setNightVision]   = useState(false);
  const [zzFrontCam,    setZzFrontCam]    = useState(false);
  // ── Framing control ───────────────────────────────────────────────────────
  // ⚠️ TWO DIFFERENT MECHANISMS BEHIND ONE ROW OF BUTTONS, and they are not interchangeable.
  //
  //  1x and up is DIGITAL: a CSS scale on the preview, the identical factor re-applied by
  //  drawFrame, so the clip is untouched and the framing decision travels with it as a number.
  //  It crops, which Cameron accepted on 2026-11-01 ("I don't even care if the zoom is a thing").
  //
  //  0.5x is a DIFFERENT CAMERA. It cannot be digital: at 1x the viewfinder is `contain`, so the
  //  student is already seeing the whole sensor frame and there is no more picture to uncover —
  //  a digital 0.5x would only shrink the image into the middle and pad it with black. Real 0.5x
  //  means the ULTRA-WIDE LENS, which is a separate videoinput device.
  // 🚫 Never offer 0.5x as a digital factor. It would look like a wide shot and deliver a small
  //    one, and the recording would be worse, not wider.
  // ⚠️ The 0.5x button only renders when an ultra-wide was actually found on this device, because
  //    most devices do not have one. Same rule as the Wildest Dreams animal sounds: a control
  //    that does nothing teaches a student that controls do nothing.
  const [zzZoom,        setZzZoom]        = useState(1);
  const [zzWideId,      setZzWideId]      = useState(null);   // ultra-wide deviceId, or null
  const [zzOnWide,      setZzOnWide]      = useState(false);
  const zzVideoRef    = useRef(null);  // camera <video> element
  const zzCamRef      = useRef(null);  // camera stream
  const zzMediaRef    = useRef(null);  // MediaRecorder
  const zzChunksRef   = useRef([]);
  const zzCountdownRef = useRef(null);
  const zzFacingModeRef = useRef('environment');
  // The in-flight upload, per animal, so re-filming can cancel the one it is replacing.
  // ⚠️ Both uploads write the SAME path, so without the cancel a slow first upload can land
  //    after the retake and the student keeps the take they rejected.
  const zzUploadTaskRef = useRef({});

  // ── Documentary stitching ─────────────────────────────────────────────────
  const [zzStitchPhase,    setZzStitchPhase]    = useState(null); // 'stitching'|'preview'|'submitting'|'done'
  const [zzStitchProgress, setZzStitchProgress] = useState(0);
  const [zzStitchAnimalIdx,setZzStitchAnimalIdx]= useState(-1);
  const [zzStitchedURL,    setZzStitchedURL]    = useState(null);
  // ⚠️ Why a reason string and not just a boolean. Every way this stitch can fail used to end at
  //    the SAME screen saying "not supported on this device", which is a guess dressed up as a
  //    diagnosis — it says the device is at fault even when the real cause was an empty recording
  //    or a MediaRecorder that would not start. On a phone there is no console to check, so the
  //    screen has to carry the reason or iPhone faults cannot be investigated at all.
  const [zzStitchError,    setZzStitchError]    = useState(null);
  const zzStitchedBlobRef = useRef(null);
  const zzAudioCtxRef     = useRef(null);
  const zzStitchDataRef   = useRef({ videoURLs: {}, completed: {} });

  // ── Night-mode ────────────────────────────────────────────────────────────
  useEffect(() => {
    document.body.classList.add('night-mode');
    return () => document.body.classList.remove('night-mode');
  }, []);

  // ── Pick the night back up ────────────────────────────────────────────────
  // ⚠️⚠️ THE WHOLE NIGHT USED TO LIVE IN PAGE MEMORY. `zzCompleted` started at {} on every
  //    mount and was never read back, so a student who left the app came back to a map with
  //    every animal undone — while all of it sat safely in Firestore. In the first trial
  //    (2026-11-17) students filmed several animals, switched to the phone's own camera app,
  //    and lost the lot. On a school-managed handset that is not an edge case: the OS kills a
  //    backgrounded browser tab to reclaim memory, and the app reloads from nothing.
  // 🚫 Never treat page memory as the record of what a student has done.
  //
  // ⚠️ The clips come from the DEVICE's own cache, not the network. A student standing in the
  //    dark with no signal still gets their night back, and the stitcher's Storage fallback
  //    covers the case where the cache was evicted too.
  useEffect(() => {
    if (!studentName || !classCode) return;
    const code = normaliseCode(classCode);
    const sid  = safeStudentId(studentName);
    let cancelled = false;
    (async () => {
      try {
        const snap = await getDoc(doc(db, 'classes', code, 'students', sid));
        if (cancelled || !snap.exists()) return;
        const zz = snap.data().zoosnooz || {};
        const done = {};
        for (const [id, v] of Object.entries(zz)) if (v?.completed) done[id] = v;
        if (!Object.keys(done).length) return;
        // ⚠️ `...prev` LAST, every time. The read is async, so an animal finished while it was
        //    in flight must win over the older copy that came back from the server.
        if (!cancelled) setZzCompleted(prev => ({ ...done, ...prev }));

        const urls = {};
        await Promise.all(Object.keys(done).map(async id => {
          const blob = await loadClip(clipKey(code, sid, id))
                    || await loadClip(clipKey(code, legacyStoragePath(sid), id));
          if (blob) urls[id] = URL.createObjectURL(blob);
        }));
        if (!cancelled && Object.keys(urls).length) setZzVideoURLs(prev => ({ ...urls, ...prev }));
      } catch (e) {
        // 🚫 Never fatal. A student who cannot be resumed must still be able to carry on, so
        //    this fails to "nothing restored" rather than to a broken screen.
        console.warn('[zoosnooz] could not restore this student\'s progress:', e);
      }
    })();
    return () => { cancelled = true; };
  }, [studentName, classCode]);

  // ── Auto-enable GPS on map view (like daily MapScreen) ────────────────────
  useEffect(() => {
    if (zzScreen === 'map' && !locationEnabled) enableLocation();
  }, [zzScreen]);

  // ── Observation lock countdown ────────────────────────────────────────────
  useEffect(() => {
    if (zzPhase !== 'observation' || obsOpen) return;
    if (obsLock <= 0) { setObsOpen(true); return; }
    const t = setTimeout(() => setObsLock(n => n - 1), 1000);
    return () => clearTimeout(t);
  }, [zzPhase, obsLock, obsOpen]);

  // ── Interaction timer ─────────────────────────────────────────────────────
  useEffect(() => {
    if (zzPhase !== 'interaction' || interDone) return;
    if (zzAnimal?.id === 'lion' && !lionMonitoring) return;
    const dur = INTER_DURATION[zzAnimal?.id] || 0;
    if (dur === 0) return;
    if (interTimer <= 0) { setInterDone(true); return; }
    const t = setTimeout(() => setInterTimer(n => n - 1), 1000);
    return () => clearTimeout(t);
  }, [zzPhase, interTimer, interDone, zzAnimal, lionMonitoring]);

  // ── Tiger: timeline sampling at 500ms intervals ───────────────────────────
  useEffect(() => {
    if (zzPhase !== 'interaction' || zzAnimal?.id !== 'tiger' || interDone) return;
    setTigerTimeline([]);
    tigerStartedRef.current = false;
    setTigerStarted(false);
    const interval = setInterval(() => {
      const active = heldRef.current;
      if (active && !tigerStartedRef.current) {
        tigerStartedRef.current = true;
        setTigerStarted(true);
      }
      setTigerTimeline(t => [...t, active]);
    }, 500);
    return () => clearInterval(interval);
  }, [zzPhase, zzAnimal, interDone]);

  // ── Lion: mic analyser ────────────────────────────────────────────────────
  useEffect(() => {
    if (zzPhase !== 'interaction' || zzAnimal?.id !== 'lion' || interDone) return;
    let stopped = false;
    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (stopped) { stream.getTracks().forEach(t => t.stop()); return; }
        micStreamRef.current = stream;
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        audioCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const gain = ctx.createGain();
        gain.gain.value = 2.5;
        const an = ctx.createAnalyser();
        an.fftSize = 256;
        src.connect(gain);
        gain.connect(an);
        analyserRef.current = an;
        const data = new Uint8Array(an.frequencyBinCount);
        const tick = () => {
          if (stopped) return;
          an.getByteTimeDomainData(data);
          let s = 0; for (let i = 0; i < data.length; i++) s += Math.abs(data[i] - 128);
          const lv = Math.min(100, Math.round((s / data.length) * 8));
          setSoundLevel(lv);
          soundSampRef.current.push(lv);
          soundRafRef.current = requestAnimationFrame(tick);
        };
        tick();
      } catch (e) { console.warn('Mic:', e); }
    })();
    return () => {
      stopped = true;
      clearInterval(lionSampIntervalRef.current);
      if (soundRafRef.current) cancelAnimationFrame(soundRafRef.current);
      micStreamRef.current?.getTracks().forEach(t => t.stop());
      audioCtxRef.current?.close().catch(() => {});
    };
  }, [zzPhase, zzAnimal, interDone]);

  // ── Binturong: camera light sensor ───────────────────────────────────────
  useEffect(() => {
    if (zzPhase !== 'interaction' || zzAnimal?.id !== 'binturong' || bintuDone) return;
    let stopped = false;
    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (stopped) { stream.getTracks().forEach(t => t.stop()); return; }
        lightStreamRef.current = stream;
        if (lightVidRef.current) {
          lightVidRef.current.srcObject = stream;
          lightVidRef.current.play().catch(() => {});
        }
      } catch (e) { console.warn('Camera:', e); }
    })();
    return () => {
      stopped = true;
      lightStreamRef.current?.getTracks().forEach(t => t.stop());
    };
  }, [zzPhase, zzAnimal, bintuDone]);

  // ── Video phase: camera stream ─────────────────────────────────────────────
  useEffect(() => {
    if (zzPhase !== 'video') return;
    let stopped = false;
    (async () => {
      try {
        // ⚠️⚠️ DO NOT CONSTRAIN THE SHAPE OF THE CAMERA. Ask for a width, never a height.
        // `height: { ideal: 720 }` alongside the width pins the request to 16:9, and a sensor
        // that is natively 4:3 satisfies it by DIGITALLY CROPPING ITS OWN VERTICAL FIELD OF
        // VIEW — the clip arrives already tighter than the student framed it, before any
        // stitching happens. This is the same fault that produced Evolve's "zoomed in" films
        // (there it was 9:16, which is worse, but the mechanism is identical).
        // 🚫 Never add a height, an aspectRatio, or a portrait resolution here. The stitcher
        //    fits whatever shape arrives — see `drawFrame` in this file.
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: zzFacingModeRef.current, width: { ideal: 1280 } }, audio: true });
        if (stopped) { stream.getTracks().forEach(t => t.stop()); return; }
        zzCamRef.current = stream;
        if (zzVideoRef.current) {
          zzVideoRef.current.srcObject = stream;
          zzVideoRef.current.play().catch(() => {});
        }
        setVidReady(true);
      } catch (e) { setVidReady(true); }
    })();
    return () => {
      stopped = true;
      clearInterval(zzCountdownRef.current);
      if (zzMediaRef.current && zzMediaRef.current.state !== 'inactive') {
        try { zzMediaRef.current.stop(); } catch(e) {}
      }
      zzCamRef.current?.getTracks().forEach(t => t.stop());
      zzCamRef.current = null;
    };
  }, [zzPhase]);

  // ── Video phase: flip camera ──────────────────────────────────────────────
  const flipZzCamera = () => {
    if (zzRecording) return;
    const newFront = !zzFrontCam;
    zzFacingModeRef.current = newFront ? 'user' : 'environment';
    setZzFrontCam(newFront);
    // ⚠️ The ultra-wide is a REAR lens. Flipping to the front camera has to drop it, or the
    //    0.5x pill stays lit while the front camera is running and the next tap on "1x" would
    //    look like it changed nothing.
    setZzOnWide(false);
    setZzZoom(1);
    zzCamRef.current?.getTracks().forEach(t => t.stop());
    zzCamRef.current = null;
    if (zzVideoRef.current) zzVideoRef.current.srcObject = null;
    navigator.mediaDevices.getUserMedia({
      // ⚠️ Width only — no height. Same reason as the capture above; flipping the camera must
      // not quietly reintroduce the 16:9 crop the main path just dropped.
      video: { facingMode: newFront ? 'user' : 'environment', width: { ideal: 1280 } },
      audio: true,
    }).then(stream => {
      zzCamRef.current = stream;
      if (zzVideoRef.current) { zzVideoRef.current.srcObject = stream; zzVideoRef.current.play().catch(() => {}); }
    }).catch(() => {});
  };

  // ⚠⚠ THE VIEWFINDER SHRINKS TO A SMALL RECTANGLE WHEN RECORDING STARTS, ON iOS. A live
  //    camera stream often reports one shape and settles on another once it is actually being
  //    consumed - the front camera especially. WebKit keeps the layer it sized for the OLD
  //    shape and draws the new picture as a small rectangle inside it. The recorded clip is
  //    always correct, because the recorder reads the STREAM and never this element, so it
  //    looks like a cosmetic glitch and is the student's whole view of what they are filming.
  // ⚠️ Watch the intrinsic size rather than listening for loadedmetadata/resize: neither
  //    fires reliably for the change that pressing Record causes. A ResizeObserver is no use
  //    either - the element's BOX never changes, only the picture drawn inside it.
  // ✅ Momentary display:none is safe on a LIVE PREVIEW. 🚫 It is the stitcher's offscreen
  //    <video> that must never be hidden or detached, because that kills decode on iOS.
  // ⚠️ Evolve carries the same fix. These two previews are separate code and a fix in one
  //    does NOT reach the other, exactly like the three stitchers.
  useEffect(() => {
    if (zzPhase !== 'video') return;
    const v = zzVideoRef.current;
    if (!v) return;
    const reflow = () => {
      v.style.display = 'none';
      void v.offsetHeight;
      v.style.display = '';
      requestAnimationFrame(() => {
        if (!v.isConnected) return;
        v.style.display = 'none'; void v.offsetHeight; v.style.display = '';
      });
    };
    reflow();
    let last = v.videoWidth + 'x' + v.videoHeight;
    const id = setInterval(() => {
      const now = v.videoWidth + 'x' + v.videoHeight;
      if (now !== last) { last = now; reflow(); }
    }, 250);
    return () => clearInterval(id);
  }, [zzPhase, zzRecording, vidReady]);

  // ── Video phase: find an ultra-wide lens, if this device has one ─────────
  // ⚠️ Runs only AFTER the stream is live (`vidReady`). enumerateDevices returns empty labels
  //    until camera permission has been granted, so probing earlier finds nothing and the 0.5x
  //    button would never appear on a device that has the lens.
  useEffect(() => {
    if (zzPhase !== 'video' || !vidReady) return;
    let dead = false;
    navigator.mediaDevices?.enumerateDevices?.().then(ds => {
      if (dead) return;
      // ⚠️⚠️ MATCH "ultra", NEVER just "wide". Apple calls the MAIN rear camera "Back Wide
      //    Camera" and the ultra-wide "Back Ultra Wide Camera", so a /wide/ test picks the
      //    main lens and the 0.5x button silently does nothing at all.
      const wide = ds.find(d => d.kind === 'videoinput' && /ultra/i.test(d.label || ''));
      setZzWideId(wide ? wide.deviceId : null);
    }).catch(() => {});
    return () => { dead = true; };
  }, [zzPhase, vidReady]);

  // ── Video phase: switch between the main and ultra-wide rear lens ────────
  const zzUseLens = (wide) => {
    if (zzRecording) return;
    if (wide && !zzWideId) return;
    setZzOnWide(wide);
    setZzZoom(1);
    zzCamRef.current?.getTracks().forEach(t => t.stop());
    zzCamRef.current = null;
    if (zzVideoRef.current) zzVideoRef.current.srcObject = null;
    // ⚠️ Width only, no height — the same rule as the two capture paths above. A lens switch
    //    must not quietly reintroduce the 16:9 sensor crop.
    const video = wide
      ? { deviceId: { exact: zzWideId }, width: { ideal: 1280 } }
      : { facingMode: zzFacingModeRef.current, width: { ideal: 1280 } };
    navigator.mediaDevices.getUserMedia({ video, audio: true }).then(stream => {
      zzCamRef.current = stream;
      if (zzVideoRef.current) { zzVideoRef.current.srcObject = stream; zzVideoRef.current.play().catch(() => {}); }
    }).catch(() => {
      // Falling back to the main lens matters more than reporting it: a student left with a dead
      // viewfinder cannot film at all, and the ultra-wide is a nicety.
      setZzOnWide(false);
      navigator.mediaDevices.getUserMedia({ video: { facingMode: zzFacingModeRef.current, width: { ideal: 1280 } }, audio: true })
        .then(stream => {
          zzCamRef.current = stream;
          if (zzVideoRef.current) { zzVideoRef.current.srcObject = stream; zzVideoRef.current.play().catch(() => {}); }
        }).catch(() => {});
    });
  };

  // ── Start mission ─────────────────────────────────────────────────────────
  // ── The writing survives too ──────────────────────────────────────────────
  // ⚠️ The observation is the one part of a half-finished mission a student cannot redo
  //    quickly: a ten-word minimum, typed on a phone, in the dark, in front of an animal.
  //    Watching the keeper insight again costs thirty seconds; retyping two sentences in the
  //    cold is the bit that makes a class give up. It drafts to the device as they type, so
  //    leaving the app mid-sentence costs nothing.
  // ⚠️ localStorage, not Firestore: a draft is not a result, it is per-device, and it must
  //    work with no signal. zzCompleteMission is what makes it real.
  const draftKey = useCallback(
    (animalId) => `zzDraft_${normaliseCode(classCode || '')}_${safeStudentId(studentName || '')}_${animalId}`,
    [classCode, studentName],
  );
  const readDraft = useCallback((animalId) => {
    try { return localStorage.getItem(draftKey(animalId)) || ''; } catch { return ''; }
  }, [draftKey]);

  useEffect(() => {
    if (!zzAnimal) return;
    try { localStorage.setItem(draftKey(zzAnimal.id), obsText); } catch { /* full, or private mode */ }
  }, [obsText, zzAnimal, draftKey]);

  const startMission = useCallback((animal) => {
    setZzAnimal(animal);
    setZzPhase('insight');
    setInterTimer(INTER_DURATION[animal.id] || 30);
    setInterDone(false);
    setEnergyHeld(false);
    setTigerTimeline([]);
    setTigerStarted(false);
    heldRef.current = false;
    tigerStartedRef.current = false;
    setSoundLevel(0);
    soundSampRef.current = [];
    setHapticPos({ x: 50, y: 50 });
    setHapticDist(0);
    setLightPct(null);
    setHasDrawn(false);
    setMcqAnswer(null);
    setMcqFirstOk(null);
    setMcqRevealed(false);
    setMcqShowResult(false);
    setZzZoom(1);
    setZzOnWide(false);
    // Their own words back, if they were part way through this animal when the app went.
    setObsText(readDraft(animal.id));
    setObsLock(20);
    setObsOpen(false);
    setHintsOpen(false);
    setVidReady(false);
    setZzRecording(false);
    setZzCountdown(ZZ_CLIP_SECONDS);
    setNightVision(false);
    setIsDrawing(false);
    setLionMonitoring(false);
    setLionPeak(0);
    setLionHistory([]);
    setLionError(false);
    lionPeakRef.current = 0;
    clearInterval(lionSampIntervalRef.current);
    setBintuScanning(false);
    setBintuDone(false);
    setBintuBrightness(0);
    setBintuCamIdx(100);
    setBintuReadings([]);
    setBintuPeak(0);
    setBintuMin(255);
    setBintuError(false);
    clearInterval(bintuIntervalRef.current);
    rhinoStateRef.current = null;
    setRhinoTick(0);
    setSbLabel(null);
    setSbColor('#4A9E6B');
    setSbSize(3);
    sbLabelRef.current = null;
    sbColorRef.current = '#4A9E6B';
    sbSizeRef.current = 3;
    setZzScreen('mission');
  }, [setZzScreen, readDraft]);

  // ── Complete mission (claim badge + save video metadata) ──────────────────
  const zzCompleteMission = useCallback(async () => {
    if (!zzAnimal) return;
    const obsScore = buildObservationScore(obsText, zzAnimal.id, classStage);
    const stageQ = zzAnimal.byStage?.[classStage] || zzAnimal.byStage?.[5] || {};
    // ⚠️ The film's caption is NOT typed on the filming screen any more. The title is the
    //    animal, and the quoted line is the student's own observation from the writing phase.
    //    Cameron, 2026-10-29: "just have the title of the animal set and use the writing from
    //    the writing piece of the students".
    //    🚫 Do not reintroduce editable caption fields there — they asked students to write a
    //       second, shorter thing right after writing the real one, and most left it blank.
    //    ⚠️ Stored under the SAME keys (videoTitle / conservationMsg) so the stitcher and every
    //       existing record keep working unchanged.
    const videoTitle     = zzAnimal.name;
    const conservationMsg = obsText.trim();
    const videoURL       = zzVideoURLs[zzAnimal.id] || null;
    const badgeData = {
      animalId: zzAnimal.id,
      animal: zzAnimal.name,
      quizResults: [{ question: stageQ.question || zzAnimal.question, correctOnFirstAttempt: mcqFirstOk === true, missionType: 'zoosnooz' }],
      quizCorrect: mcqFirstOk === true,
      observation: obsText,
      observationNotes: obsText,
      observationScore: { behaviour: obsScore.behaviour, detail: obsScore.detail, writing: obsScore.writing, rationale: obsScore.rationale, overallFeedback: obsScore.overallFeedback },
      videoTitle,
      conservationMsg,
      nightVisionUsed: nightVision,
      // ⚠️ The framing decision has to travel WITH the clip, because the clip itself is
      //    untouched — a digital zoom is never recorded into the file. drawFrame re-applies
      //    this number at stitch time. An old record has no field, so it reads as 1.
      videoZoom: zzZoom,
      completed: true,
      timestamp: new Date().toISOString(),
    };
    setZzCompleted(prev => {
      const next = { ...prev, [zzAnimal.id]: badgeData };
      // Compute badge popup data
      const obsSum = (obsScore.behaviour||0) + (obsScore.detail||0) + (obsScore.writing||0);
      const animalPoints = Math.round((obsSum / 15) * 100) + (mcqFirstOk ? 20 : 0);
      const newTotalDone = ZOOSNOOZ_ANIMALS.filter(a => a.id === zzAnimal.id || prev[a.id]).length;
      const prevTotal = Object.entries(prev).reduce((s, [id, b]) => {
        if (id === zzAnimal.id) return s;
        const o = b.observationScore || {};
        return s + Math.round(((o.behaviour||0)+(o.detail||0)+(o.writing||0))/15*100) + (b.quizResults?.[0]?.correctOnFirstAttempt ? 20 : 0);
      }, 0);
      setZzBadgeAnimal({ animal: zzAnimal, points: animalPoints, quizCorrect: mcqFirstOk === true, totalDone: newTotalDone, runningTotal: prevTotal + animalPoints, observationScore: { behaviour: obsScore.behaviour, detail: obsScore.detail, writing: obsScore.writing, rationale: obsScore.rationale, overallFeedback: obsScore.overallFeedback } });
      return next;
    });
    setNightVision(false);
    if (studentName && classCode) {
      const code = normaliseCode(classCode);
      const sid  = safeStudentId(studentName);
      try {
        // updateDoc (not setDoc+merge) so the dotted key nests under zoosnooz.{animalId}
        // rather than becoming a literal field name containing dots.
        //
        // ⚠️⚠️ ONE FIELD PER KEY, NEVER THE WHOLE MAP. Assigning an OBJECT to the dotted path
        //    `zoosnooz.{animalId}` REPLACES everything under it — including the `videoURL` the
        //    upload handler wrote seconds earlier, from a different code path. That is what it
        //    used to do: in the first ZooSnooz trial (2026-11-17, class ZOR3FZ) 22 of 23
        //    uploaded clips ended up with no `videoURL` on the record, because finishing the
        //    animal always lands after the upload. The one survivor was a clip whose upload
        //    happened to finish last. Writing leaf paths merges instead.
        // 🚫 Do not "tidy" this back into a single object assignment.
        const fields = { ...badgeData, completed: true, updatedAt: serverTimestamp() };
        const flat = {};
        for (const [k, v] of Object.entries(fields)) flat[`zoosnooz.${zzAnimal.id}.${k}`] = v;
        // ⚠️ Only ever raised, never lowered. `videoURL` here is this session's in-memory URL,
        //    so after a reload it is empty — and writing `false` then would deny a clip that is
        //    sitting in Storage.
        if (videoURL) flat[`zoosnooz.${zzAnimal.id}.videoCompleted`] = true;
        await updateDoc(doc(db, 'classes', code, 'students', sid), flat);
        // The draft has become a result; it has no job left.
        try { localStorage.removeItem(draftKey(zzAnimal.id)); } catch { /* nothing to clear */ }
      } catch (e) { console.warn('Badge write:', e); }
    }
    setZzScreen('map');
  }, [zzAnimal, classStage, obsText, mcqFirstOk, zzVideoURLs, studentName, classCode, setZzScreen, draftKey]);

  // ── Start recording ────────────────────────────────────────────────────────
  const zzStartRecording = useCallback(() => {
    const videoEl = zzVideoRef.current;
    if (!videoEl || !videoEl.srcObject) return;
    zzChunksRef.current = [];

    const MIME_CANDIDATES = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
      'video/mp4;codecs=h264,aac',
      'video/mp4;codecs=h264',
      'video/mp4',
    ];
    // ⚠️⚠️ THE iOS TRAP — see describeMime in utils/evolveFilm.js. When `isTypeSupported` returns
    // false for EVERY candidate, which is exactly what iOS does, `mimeType` is empty. The old code
    // then defaulted the label to **webm**, while MediaRecorder (given no mimeType) recorded
    // **mp4**. The file uploaded and downloaded fine and the browser refused to decode it, so
    // every iPhone documentary came out BLACK AND SILENT — which looks exactly like the CORS
    // failure documented in this file, and is not.
    // 🚫 Never label a recording from a default. The labels below are now derived from what the
    //    recorder actually produced, read at onstop.
    const mimeType = MIME_CANDIDATES.find(t => { try { return MediaRecorder.isTypeSupported(t); } catch(e) { return false; } }) || '';

    const recordStream = videoEl.srcObject;
    const mrOptions = { videoBitsPerSecond: 2000000 };
    if (mimeType) mrOptions.mimeType = mimeType;

    let mr;
    try {
      mr = new MediaRecorder(recordStream, mrOptions);
    } catch(e) {
      console.warn('MediaRecorder init failed:', e);
      return;
    }
    mr.ondataavailable = e => { if (e.data.size > 0) zzChunksRef.current.push(e.data); };
    mr.onstop = async () => {
      // ⚠️⚠️ ASK THE BYTES, NOT THE BROWSER. This used to read
      //      `const blobType = actual || 'video/webm'` — and on iOS all three sources of
      //      `actual` can be empty, so it labelled the file webm while MediaRecorder was
      //      recording MP4. mp4 bytes served as video/webm upload fine, download fine, and no
      //      browser will decode them. Cameron hit it on Chrome for iOS 2026-11-07: the
      //      documentary had no footage AND the teacher could not play the clips either, which
      //      is the tell that the RECORDING is broken rather than the stitcher.
      // 🚫 Never label a recording from a default, and never from isTypeSupported — that
      //    answers what the browser COULD record, not what it DID.
      const claimed     = zzChunksRef.current[0]?.type || mr.mimeType || '';
      const probe       = new Blob(zzChunksRef.current);
      const label       = await labelRecording(probe, claimed);
      const fileExt     = label.ext;
      const contentType = label.contentType;
      if (label.source !== 'bytes') console.warn('[zoosnooz] clip labelled from', label.source, '-', contentType);
      const blob = new Blob(zzChunksRef.current, { type: contentType });
      if (blob.size < 500) {
        alert('Recording failed - no video was captured. Please try again.');
        setZzRecording(false);
        return;
      }
      const localUrl = URL.createObjectURL(blob);
      const animalId = zzAnimal?.id;
      if (animalId) setZzVideoURLs(prev => ({ ...prev, [animalId]: localUrl }));
      // ⚠️ A durable copy on the device, written before the upload and independent of it. The
      //    object URL above points at page memory, and the OS reclaims that when the screen
      //    locks — which is how a student reached the stitch with five clips counted and none
      //    playable. Fire and forget: this must never delay the student or block the upload.
      if (animalId && studentName && classCode) {
        const key = clipKey(normaliseCode(classCode), safeStudentId(studentName), animalId);
        saveClip(key, blob).then(ok => {
          if (!ok) console.warn('[zoosnooz] could not keep a local copy of', animalId, '- a screen lock may cost this clip');
        });
      }
      setZzRecording(false);
      setZzPhase('preview');

      // Upload to Firebase Storage in background
      if (!studentName || !classCode || !animalId) return;
      try {
        // ⚠️⚠️ `safeStudentId`, THE SAME VALUE AS THE FIRESTORE DOC ID. This used to strip
        //    everything outside [a-zA-Z0-9_-], so "Snow Leopard" filed under `Snow_Leopard/`
        //    while every reader — the teacher's clip modal, the staff tab, `getMediaUrl` —
        //    looked under `Snow Leopard/`. 🚫 Do not re-sanitise it here; the documentary
        //    upload below and all three other modes have always used this value.
        const safeStudent = safeStudentId(studentName);
        const safeCode    = normaliseCode(classCode);
        const path        = `zoosnooz/${safeCode}/${safeStudent}/${animalId}.${fileExt}`;
        const sRef        = storageRef(storage, path);
        const uploadTask  = uploadBytesResumable(sRef, blob, { contentType });
        zzUploadTaskRef.current[animalId] = uploadTask;
        setZzUploadProgress(prev => ({ ...prev, [animalId]: 0 }));

        const stuckTimer = setTimeout(() => {
          setZzUploadProgress(prev => {
            if (prev[animalId] === 0) {
              console.warn('ZZ upload stuck - check Firebase Storage rules for zoosnooz/ path');
              return { ...prev, [animalId]: 'error' };
            }
            return prev;
          });
        }, 12000);

        uploadTask.on('state_changed',
          snap => {
            const pct = snap.totalBytes > 0 ? Math.round((snap.bytesTransferred / snap.totalBytes) * 100) : 0;
            if (pct > 0) clearTimeout(stuckTimer);
            setZzUploadProgress(prev => ({ ...prev, [animalId]: pct }));
          },
          err => {
            clearTimeout(stuckTimer);
            delete zzUploadTaskRef.current[animalId];
            // ⚠️ A cancel is not a failure. Re-filming cancels the upload it is replacing, and
            //    showing "upload failed" for a clip the student deliberately threw away would
            //    be a lie — and an alarming one.
            if (err.code === 'storage/canceled') return;
            console.warn('ZZ video upload error:', err.code, err.message);
            setZzUploadProgress(prev => ({ ...prev, [animalId]: 'error' }));
          },
          async () => {
            clearTimeout(stuckTimer);
            delete zzUploadTaskRef.current[animalId];
            try {
              // ⚠️ THE STORAGE PATH IS STORED, NOT A DOWNLOAD URL (2026-10-04). `getDownloadURL()`
              //    mints a permanent, login-free link; a path is useless on its own and
              //    `getMediaUrl` signs it for 60 minutes when someone proves entitlement.
              //    The field keeps its `videoURL` name — every reader handles both forms (see
              //    needsMinting in utils/useSignedMedia.js) and old records keep working.
              const code = normaliseCode(classCode);
              const sid  = safeStudentId(studentName);
              await updateDoc(doc(db, 'classes', code, 'students', sid),
                { [`zoosnooz.${animalId}.videoURL`]: path, [`zoosnooz.${animalId}.videoCompleted`]: true }
              );
              setZzUploadProgress(prev => ({ ...prev, [animalId]: 'done' }));
            } catch(e) {
              console.warn('ZZ getDownloadURL error:', e);
              setZzUploadProgress(prev => ({ ...prev, [animalId]: 'error' }));
            }
          }
        );
      } catch(e) {
        console.warn('ZZ upload init error:', e);
        setZzUploadProgress(prev => ({ ...prev, [zzAnimal?.id]: 'error' }));
      }
    };

    mr.start(500);
    zzMediaRef.current = mr;
    setZzRecording(true);
    setZzCountdown(ZZ_CLIP_SECONDS);
    zzCountdownRef.current = setInterval(() => {
      setZzCountdown(c => {
        if (c <= 1) {
          clearInterval(zzCountdownRef.current);
          if (zzMediaRef.current && zzMediaRef.current.state !== 'inactive') zzMediaRef.current.stop();
          return 0;
        }
        return c - 1;
      });
    }, 1000);
  }, [zzAnimal, studentName, classCode]);

  // ── Stop recording ─────────────────────────────────────────────────────────
  const zzStopRecording = useCallback(() => {
    clearInterval(zzCountdownRef.current);
    if (zzMediaRef.current && zzMediaRef.current.state !== 'inactive') zzMediaRef.current.stop();
    setZzRecording(false);
  }, []);

  // ── Film it again ──────────────────────────────────────────────────────────
  // Cameron's call after the first trial: "if we don't like it we can just redo". Before this
  // the preview screen was a one-way door — a clip of the floor, or of nothing, was the clip
  // that went in the film.
  const zzRefilm = useCallback(() => {
    const animalId = zzAnimal?.id;
    if (!animalId) return;
    // ⚠️ Cancel the upload this retake replaces. Both takes write the SAME Storage path, so a
    //    slow first upload finishing later would quietly reinstate the take they rejected.
    try { zzUploadTaskRef.current[animalId]?.cancel(); } catch { /* already finished — fine */ }
    delete zzUploadTaskRef.current[animalId];
    setZzVideoURLs(prev => {
      const next = { ...prev };
      // ⚠️ Revoke it. A rejected take left unrevoked holds its whole blob in memory for the
      //    rest of the night, and memory is the scarce thing on a student phone — it is what
      //    the OS reclaims first, which is how clips go missing mid-session.
      if (next[animalId]) { try { URL.revokeObjectURL(next[animalId]); } catch { /* not a blob URL */ } }
      delete next[animalId];
      return next;
    });
    setZzUploadProgress(prev => { const next = { ...prev }; delete next[animalId]; return next; });
    setZzCountdown(ZZ_CLIP_SECONDS);
    setZzPhase('video');
  }, [zzAnimal]);

  // ── Start lion mic recording ───────────────────────────────────────────────
  const zzStartMic = useCallback(() => {
    if (lionMonitoring || interDone) return;
    setLionMonitoring(true);
    soundSampRef.current = [];
    setLionHistory([]);
    setLionPeak(0);
    lionPeakRef.current = 0;
    clearInterval(lionSampIntervalRef.current);
    lionSampIntervalRef.current = setInterval(() => {
      const lv = soundSampRef.current.length > 0
        ? soundSampRef.current[soundSampRef.current.length - 1] : 0;
      if (lv > lionPeakRef.current) { lionPeakRef.current = lv; setLionPeak(lv); }
      setLionHistory(h => [...h, lv].slice(0, 60));
    }, 500);
  }, [lionMonitoring, interDone]);

  // ── Start binturong night scanner ──────────────────────────────────────────
  const zzBintuStart = useCallback(() => {
    if (bintuScanning || bintuDone) return;
    const vid = lightVidRef.current;
    if (!vid?.srcObject) { setBintuError(true); return; }
    setBintuScanning(true);
    setBintuReadings([]);
    const readings = [];
    let peak = 0, min = 255;
    const startAt = Date.now();
    const DURATION_MS = 20000;
    const sc = document.createElement('canvas');
    sc.width = 64; sc.height = 48;
    const sctx = sc.getContext('2d');
    clearInterval(bintuIntervalRef.current);
    bintuIntervalRef.current = setInterval(() => {
      try {
        sctx.drawImage(vid, 0, 0, 64, 48);
        const px = sctx.getImageData(0, 0, 64, 48).data;
        let sum = 0;
        for (let i = 0; i < px.length; i += 4) sum += 0.299*px[i] + 0.587*px[i+1] + 0.114*px[i+2];
        const b = Math.round(sum / (64*48));
        readings.push(b);
        if (b > peak) peak = b;
        if (b < min) min = b;
        const ci = Math.max(0, 100 - Math.round((b/255)*100));
        const elapsed = Date.now() - startAt;
        const secsLeft = Math.max(0, 20 - Math.floor(elapsed/1000));
        setBintuBrightness(b); setBintuCamIdx(ci);
        setBintuPeak(peak); setBintuMin(min);
        setBintuReadings([...readings]);
        setInterTimer(secsLeft);
        if (elapsed >= DURATION_MS) {
          clearInterval(bintuIntervalRef.current);
          lightStreamRef.current?.getTracks().forEach(t => t.stop());
          setBintuScanning(false);
          setBintuDone(true);
          setInterDone(true);
        }
      } catch(ex) {}
    }, 400);
  }, [bintuScanning, bintuDone]);

  // ── Complete session ───────────────────────────────────────────────────────
  const completeSession = useCallback(() => {
    if (Object.keys(zzCompleted).length === 0) { alert('Complete at least one animal mission first.'); return; }
    const hasVideos = ZOOSNOOZ_ANIMALS.some(a => zzVideoURLs[a.id]);
    const msg = hasVideos
      ? 'Create your ZooSnooz documentary?\n\nYour clips will be stitched together. You can preview before submitting.'
      : 'Submit your ZooSnooz session?\n\nYour scores will be locked in.';
    if (!window.confirm(msg)) return;
    // Create AudioContext synchronously inside the gesture so iOS unlocks audio
    try {
      const actx = new (window.AudioContext || window.webkitAudioContext)();
      // ⚠️ resume() is a promise. Bare, a rejection escapes the surrounding try/catch entirely
      //    as an unhandled rejection — the same mistake that left a paused video silently
      //    killing the documentary. The try/catch here only guards the constructor.
      actx.resume().catch(() => { /* iOS can refuse until a gesture; the stitch resumes it */ });
      zzAudioCtxRef.current = actx;
    } catch(e) { zzAudioCtxRef.current = null; }
    // ⚠️ classCode and studentKey are SNAPSHOTTED here, not read from the closure in the stitch
    //    effect. Reading them there makes them effect dependencies, and the only honest way to
    //    satisfy that is to add them to `[zzScreen, zzStitchPhase]` — which would let a stitch
    //    RESTART if either ever changed. This ref is already the pattern for exactly that.
    // ⚠️ studentKey is the local cache key, and it must match what `saveClip` wrote when
    //    recording stopped. Both are `safeStudentId` now — the Storage folder, the Firestore
    //    doc id and this key are one value (2026-11-17). The recovery below also tries the old
    //    stripped key, for a clip filmed before that.
    zzStitchDataRef.current = {
      videoURLs: { ...zzVideoURLs },
      completed: { ...zzCompleted },
      classCode: normaliseCode(classCode || ''),
      studentKey: safeStudentId(studentName || ''),
    };
    setZzStitchPhase('stitching');
    setZzStitchProgress(0);
    setZzStitchAnimalIdx(-1);
    setZzStitchedURL(null);
    zzStitchedBlobRef.current = null;
    setZzScreen('stitch');
  // ⚠️ classCode / studentName are real dependencies now that the snapshot above carries the
  //    student's identity. Safe to list: this is a button handler, not an effect, so
  //    recreating it cannot restart anything.
  }, [zzCompleted, zzVideoURLs, setZzScreen, classCode, studentName]);

  // ── Canvas stitching effect ────────────────────────────────────────────────
  useEffect(() => {
    if (zzScreen !== 'stitch' || zzStitchPhase !== 'stitching') return;
    let cancelled = false;
    // Declared out here so the effect cleanup can reach them — leaving a visibilitychange
    // listener or a wake lock behind would outlive the stitch.
    let detachVisibility = null, releaseWakeLock = null;
    const { videoURLs, completed, classCode: stitchCode, studentKey } = zzStitchDataRef.current;
    // ⚠️ `let`, not `const`: recovery below can ADD clips that page memory had lost, and a
    //    reload leaves `videoURLs` empty entirely. Recomputed after the recovery pass.
    let videosToStitch = ZOOSNOOZ_ANIMALS.filter(a => videoURLs[a.id]);

    (async () => {
      // Hold the screen awake for the whole stitch. Best effort — unsupported on some browsers,
      // which is why the visibility handling below still matters. ZooSnooz had none of this;
      // a phone dimming and locking on its own was enough to ruin the documentary.
      let wakeLock = null;
      try { wakeLock = await navigator.wakeLock?.request('screen'); } catch { /* unsupported or denied */ }
      releaseWakeLock = () => { try { wakeLock?.release(); } catch { /* already gone */ } wakeLock = null; };

      if (!cancelled) setZzStitchError(null);

      const W = ZZ_FILM_W, H = ZZ_FILM_H;
      const cvs = document.createElement('canvas');
      cvs.width = W; cvs.height = H;
      const ctx = cvs.getContext('2d');
      ctx.fillStyle = '#020D06'; ctx.fillRect(0, 0, W, H);
      const canvasStream = cvs.captureStream(30);

      const logoImg = await new Promise(res => {
        const img = new Image();
        img.onload = () => res(img);
        img.onerror = () => res(null);
        img.src = 'images/logo.png';
      });

      // Load custom fonts into canvas context
      try {
        const hf = new FontFace('Taronga Headline', 'url(images/TarongaHeadline-Regular.ttf)');
        await hf.load();
        document.fonts.add(hf);
      } catch(e) {}
      await document.fonts.load('400 28px "DM Sans"').catch(() => {});

      function drawLogoCircle(cx, cy, size) {
        if (!logoImg) return;
        const r = size / 2;
        ctx.save();
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
        ctx.drawImage(logoImg, cx - r, cy - r, size, size);
        ctx.restore();
        ctx.save();
        ctx.beginPath(); ctx.arc(cx, cy, r + 8, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(46,125,85,0.85)'; ctx.lineWidth = 6;
        ctx.stroke();
        ctx.restore();
      }
      function drawBg() {
        const bg = ctx.createLinearGradient(0,0,W,H);
        bg.addColorStop(0,'#020D06'); bg.addColorStop(0.5,'#040F08'); bg.addColorStop(1,'#071E14');
        ctx.fillStyle = bg; ctx.fillRect(0,0,W,H);
      }

      // ⚠️ Every per-clip failure below is non-fatal on purpose — one bad clip must never cost a
      //    student the rest of their documentary. The price is that the film can come out as CARDS
      //    ONLY while reporting success. That happened in Evolve on 2026-10-03 and took two days
      //    to find, because the picture and the sound fail for the SAME reasons (a 403, an expired
      //    URL, a CORS miss, a container the browser will not decode) and BOTH were swallowed.
      //    So every swallowed failure records a line here. See evolveFilm.js for the full story.
      const issues = [];
      // ⚠️ Declared HERE, beside `issues`, because `mr.onstop` reads it — and that handler is
      //    written ~70 lines above where this gets filled. It only RUNS after the stitch, so a
      //    later `const` would happen to work, but relying on that is how a temporal-dead-zone
      //    ReferenceError gets shipped past both the build and the linter. This file has done
      //    that once already.
      const deadClips = [];
      // ⚠️ Declared up here with the others because `mr.onstop` reads it, and that handler
      //    is written ~140 lines above where the probe sets it. It only RUNS after the
      //    stitch, so a later `let` would happen to work — this file has already shipped
      //    one temporal-dead-zone ReferenceError that passed the build and the linter.
      let canvasBlind = false;
      const hostOf = u => { try { return new URL(u).host; } catch(e) { return String(u).slice(0, 24); } };
      let played = 0;

      // Audio
      let audioCtx = zzAudioCtxRef.current;
      let audioDest = null;
      const audioDecodedBuffers = {};
      try {
        if (!audioCtx || audioCtx.state === 'closed') audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        await audioCtx.resume().catch(() => {});
      } catch(e) { audioCtx = null; }
      if (audioCtx && audioCtx.state === 'running') {
        try {
          audioDest = audioCtx.createMediaStreamDestination();
          const silBuf = audioCtx.createBuffer(1, 1, audioCtx.sampleRate);
          const silNode = audioCtx.createBufferSource();
          silNode.buffer = silBuf; silNode.loop = true;
          silNode.connect(audioDest); silNode.start();
          await Promise.all(videosToStitch.map(async a => {
            try {
              const resp = await fetch(videoURLs[a.id]);
              const ab = await resp.arrayBuffer();
              audioDecodedBuffers[a.id] = await audioCtx.decodeAudioData(ab);
            } catch(e) {
              issues.push(`${a.id}: audio — ${e?.message || e?.name || 'decode failed'}`);
              console.warn(`[zoosnooz] "${a.id}" audio unavailable:`, e, 'from', hostOf(videoURLs[a.id]));
            }
          }));
        } catch(e) { audioDest = null; }
      }

      const recordStream = audioDest
        ? new MediaStream([...canvasStream.getVideoTracks(), ...audioDest.stream.getAudioTracks()])
        : canvasStream;

      const MIME_CANDIDATES = ['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm','video/mp4'];
      const mimeType = MIME_CANDIDATES.find(t => { try { return MediaRecorder.isTypeSupported(t); } catch(e) { return false; } }) || '';
      const blobType = mimeType || 'video/webm';

      const chunks = [];
      let mr;
      try {
        const opts = { videoBitsPerSecond: 1_000_000 };
        if (mimeType) opts.mimeType = mimeType;
        mr = new MediaRecorder(recordStream, opts);
      } catch(e) {
        if (!cancelled) {
          setZzStitchError(`This browser would not start the recorder (${e?.name || 'error'}).`);
          setZzStitchPhase('preview');
        }
        return;
      }
      mr.ondataavailable = e => { if (e.data.size > 0) chunks.push(e.data); };
      // ⚠️ async because the label is now read from the blob's bytes. Nothing awaits this
      //    handler — MediaRecorder does not — so the only effect is that the preview
      //    appears a few milliseconds later, after a 12-byte read.
      mr.onstop = async () => {
        if (cancelled) return;
        // ⚠️⚠️ THE iOS TRAP, AND IT WAS STILL LIVE HERE until 2026-10-03. The recorders were fixed
        //    and this stitcher output was not, so an iPhone's finished DOCUMENTARY was still mp4
        //    bytes labelled `video/webm` — it uploaded fine, downloaded fine, and no browser
        //    would decode it. `blobType` came from `mimeType || 'video/webm'`, and on iOS
        //    `isTypeSupported` says false to EVERY candidate, so `mimeType` is empty and the
        //    label fell through to webm while MediaRecorder recorded mp4.
        // 🚫 Label the film from what the recorder ACTUALLY produced. The upload a few hundred
        //    lines below derives its extension and contentType from `blob.type`, so getting this
        //    right is what makes the stored file playable.
        // ⚠️ Same trap as the clip recorder, and it bit here too in October: the finished
        //    DOCUMENTARY was mp4 bytes labelled webm, and the upload below derives its
        //    extension and contentType from blob.type. Ask the bytes.
        const claimedOut = chunks[0]?.type || mr.mimeType || '';
        const outLabel   = await labelRecording(new Blob(chunks), claimedOut);
        const actual     = outLabel.contentType;
        if (outLabel.source !== 'bytes') console.warn('[zoosnooz] film labelled from', outLabel.source, '-', actual);
        const blob = new Blob(chunks, { type: actual });
        zzStitchedBlobRef.current = blob;
        if (issues.length) console.warn('[zoosnooz] finished with issues:', issues);
        if (blob.size <= 1000) {
          setZzStitchError(`The recorder produced almost nothing (${blob.size} bytes from ${chunks.length} chunks).`);
        } else {
          setZzStitchedURL(URL.createObjectURL(blob));
          // ⚠️ A documentary with every card and no footage is NOT a success, and showing it as
          //    one is how this goes unexplained: the student sees a film, nothing says otherwise,
          //    and the evidence is gone. `played` counts clips that actually drew picture.
          // ⚠️⚠️ AN EMPTY CLIP LIST IS NOT A PLAYBACK FAILURE, and conflating them told Cameron
          //    on 2026-11-02 that his clips "would not play" when every one of them was safely
          //    saved. `played === 0` is true in BOTH cases, so this used to accuse the footage
          //    whenever there was none to accuse.
          //    ⚠️ zzVideoURLs is ONLY ever written by recording in the current session (the
          //    upload handler, one place). It is never rehydrated, so a page reload between
          //    filming and stitching empties it while the clips sit safely in Storage — and the
          //    stitch then runs on the intro and outro cards alone and reports a disaster.
          // 🚫 Never word this as a failure of the student's footage without checking there WAS
          //    some. A message that says their work would not play, when it is all saved, is the
          //    most alarming thing this screen can say and it is not true.
          if (videosToStitch.length === 0) {
            setZzStitchError('This documentary was built without your clips, because none are loaded in this session. Your recordings are all still saved. Reloading the page clears them from the app\'s memory, so make the documentary without reloading, or ask your teacher.');
          } else if (played === 0 && deadClips.length === videosToStitch.length) {
            // Every clip's memory was reclaimed. Say what actually happened and what survives.
            setZzStitchError('Your recordings are all safely saved, but this device dropped them from memory - locking the screen or switching apps during a session can do it. The documentary could not include them. Tell your teacher, who still has every clip.');
          } else if (played === 0 && canvasBlind) {
            setZzStitchError('This browser will not let the app read your video, so the documentary came out without it. Every clip you filmed is safely saved. Open the app in Safari and make the documentary again - nothing has been lost.');
          } else if (played === 0) {
            // ⚠️ EVERY reason, not just the first. With one slot, a five-clip failure showed one
            //    line and the rest were invisible, and a failure that recorded NO reason showed
            //    a bare accusation with nothing to act on. The no-reason case is itself a
            //    diagnosis: the clips started and drew nothing, which points at the screen
            //    sleeping during the build rather than at the clips.
            const why = issues.length
              ? issues.join(' · ')
              : 'No error was reported for any clip, which usually means the screen slept or the app was in the background while the documentary was being built.';
            setZzStitchError(`Your clips would not play, so the documentary has the cards but none of your footage. ${why}`);
          } else if (played < videosToStitch.length) {
            setZzStitchError(`${videosToStitch.length - played} of your ${videosToStitch.length} clips would not play and are missing from the documentary.`);
          }
        }
        setZzStitchProgress(100);
        setZzStitchPhase('preview');
      };
      // ── Title card art ──────────────────────────────────────────────────
      // ⚠️⚠️ THIS MUST STAY ABOVE `mr.start()`. The documentary is captured in REAL TIME, so
      //    anything awaited after the recorder starts is recorded — as a frozen frame. Loading
      //    ~1.5MB of photos on zoo wifi would paint a still black gap into the opening of every
      //    student's film, and nothing would report it. Before the recorder starts, the same
      //    wait is just a moment longer on the progress screen.
      // ⚠️ One parallel batch, never inside the per-animal loop, for the same reason.
      // ⚠️ Every load resolves to null rather than rejecting, and every use is guarded, so a
      //    missing or renamed file costs a photo and NOT the documentary. These are the same
      //    same-origin assets the map screen already shows, so they are usually cached and this
      //    resolves instantly; the film is the wrong place to discover a 404.
      // ⚠️ Capped at 2.5s each. A request that hangs rather than fails — a captive portal on
      //    school wifi is the classic — would otherwise hold the whole stitch open with no
      //    message on screen. A null here costs one photo.
      const loadImg = src => new Promise(r => {
        const i = new Image();
        let settled = false;
        const done = v => { if (!settled) { settled = true; r(v); } };
        const bail = setTimeout(() => done(null), 2500);
        i.onload = () => { clearTimeout(bail); done(i); };
        i.onerror = () => { clearTimeout(bail); done(null); };
        i.src = src;
      });
      const artIssues = [];
      const cardArt = {};
      // ⚠️ A CAP, NOT A SHRINK, and the difference was measured rather than assumed. The first
      //    attempt downscaled every photo to half the film's size on a theory that holding ten
      //    decoded bitmaps was starving the video decoder. Measured: the animal photos are
      //    1200x630, so the whole preload holds about 14MB — nowhere near enough to starve
      //    anything, and the theory was wrong.
      // 🚫 It also made the cards worse, which is the part worth remembering. The photo is
      //    COVER-cropped into a 0.5625 frame, so a 1200x630 source is already being drawn at
      //    2432x1280 — upscaled roughly 2x before anything else happens. Downscaling it first
      //    took that to 6.8x and the card went soft. Never shrink a source that is already
      //    being enlarged.
      // ⚠️ What is left is a ceiling that does nothing to today's assets and protects against
      //    someone dropping a 4000px photo into images/ later. Returns the Image untouched
      //    when no resize is needed, so the common path allocates nothing at all.
      const capSize = (img, maxW, maxH) => {
        if (!img || !img.naturalWidth || !img.naturalHeight) return null;
        const r = Math.min(1, maxW / img.naturalWidth, maxH / img.naturalHeight);
        if (r >= 1) return img;
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.naturalWidth * r));
        c.height = Math.max(1, Math.round(img.naturalHeight * r));
        try { c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); } catch { return null; }
        return c;
      };
      await Promise.all(videosToStitch.map(async a => {
        const [photoImg, badgeImg] = await Promise.all([
          loadImg(a.image),
          loadImg(`images/badge-${a.id}.webp`),
        ]);
        const photo = capSize(photoImg, 1600, 1600);
        const badge = capSize(badgeImg, 512, 512);
        cardArt[a.id] = { photo, badge };
        // ⚠️ artIssues, NOT issues. `issues[0]` is shown to the STUDENT as the explanation for a
        //    film with no footage, so a cosmetic missing photo must never land in it — it would
        //    be quoted back as the reason their documentary failed. Console only.
        if (!photo) artIssues.push(`${a.id}: title card photo did not load`);
      }));
      if (artIssues.length) console.warn('[zoosnooz] title card art:', artIssues);

      // ── Recover any clip page memory has lost ───────────────────────────
      // ⚠️⚠️ A CLIP IS A `blob:` URL POINTING AT PAGE MEMORY, and the OS can take that memory
      //    back. Cameron, 2026-11-02: his phone locked after filming, he carried on, the preview
      //    said 5/5 clips, and the finished documentary had none of them. The URLs were all
      //    still in the map — what had gone was what they pointed AT. A reload does the same by
      //    another route, since `zzVideoURLs` is never rehydrated.
      // ⚠️ Every clip is also written to IndexedDB as it is recorded (utils/zzClipStore.js), so
      //    a lost one is restored here from the device. Read that file before changing this —
      //    it records why the Storage copy is NOT the recovery route.
      // ⚠️ Checked BEFORE the recorder starts: a dead clip is known in milliseconds rather than
      //    after 45 seconds spent recording a film that cannot contain it.
      // ⚠️ Candidates are every animal with a COMPLETED mission, not just those holding a URL —
      //    after a reload the map is empty and the clips are still on the device.
      // 🚫 Do not skip a clip quietly. If recovery fails too, the student is told, because the
      //    recording is still safe in Storage and their teacher has it.
      const playURLs = { ...videoURLs };
      const candidates = ZOOSNOOZ_ANIMALS.filter(a => videoURLs[a.id] || completed[a.id]?.videoCompleted);
      const recovered = [];
      await Promise.all(candidates.map(async a => {
        const u = playURLs[a.id];
        let alive = false;
        if (u && u.startsWith('blob:')) {
          try { alive = (await fetch(u)).ok; } catch { alive = false; }
        } else if (u) {
          alive = true;                                   // a stored URL — the player checks it
        }
        if (alive) return;
        if (!studentKey || !stitchCode) { deadClips.push(a.id); return; }
        // ⚠️ The old stripped key is tried second, for a clip filmed before the two names were
        //    unified (2026-11-17). Without it a student who records, updates and then stitches
        //    loses the recovery copy of every clip whose alias has a space in it.
        const blob = await loadClip(clipKey(stitchCode, studentKey, a.id))
                  || await loadClip(clipKey(stitchCode, legacyStoragePath(studentKey), a.id));
        if (blob) {
          playURLs[a.id] = URL.createObjectURL(blob);
          recovered.push(a.id);
          return;
        }
        // ⚠️⚠️ THIRD AND LAST RESORT: THE COPY IN STORAGE, WHICH IS THE ONE THAT ALWAYS EXISTS.
        //    A clip lives in three places — page memory (dies on a reload or a screen lock),
        //    IndexedDB (a cache, and it can be unavailable) and Storage (the real copy). Until
        //    2026-11-17 the stitcher could only reach the first two, so a student whose phone
        //    locked got a documentary of CARDS ONLY while every clip sat safely uploaded. That
        //    happened in the first trial (Giraffe, class ZOR3FZ).
        // ⚠️ This was blocked before today, and zzClipStore says so: `getMediaUrl`'s student
        //    branch 403'd any alias with a space, because the Storage folder and the Firestore
        //    doc id were spelled differently. Unifying those two names is what unlocks it.
        try {
          // ⚠️⚠️ ON A CLOCK, AND THE CLOCK IS NOT OPTIONAL. Both calls below are network calls
          //    with no deadline of their own — the Storage SDK retries a failed getMetadata for
          //    about two minutes — and this runs BEFORE the first frame is recorded. Without a
          //    cap, a phone with no signal in a zoo at night would sit on the stitching screen
          //    for minutes and then produce the same cards-only film anyway. 8s is enough for a
          //    working connection and short enough that a dead one costs almost nothing.
          const deadline = ms => new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms));
          const onTime = p => Promise.race([p, deadline(8000)]);
          const stored = completed[a.id]?.videoURL
            || await onTime(findMediaPath([`zoosnooz/${stitchCode}/${studentKey}`,
                                           `zoosnooz/${stitchCode}/${legacyStoragePath(studentKey)}`], a.id));
          const signed = stored && await onTime(mintStudentMedia(stitchCode, studentKey, { [a.id]: stored }));
          if (signed?.[a.id]) { playURLs[a.id] = signed[a.id]; recovered.push(a.id); return; }
        } catch (e) {
          // 🚫 Never fatal. One clip that cannot be fetched must not cost the whole documentary.
          console.warn(`[zoosnooz] "${a.id}" could not be recovered from Storage:`, e);
        }
        deadClips.push(a.id);
      }));
      if (recovered.length) console.warn('[zoosnooz] restored from the device:', recovered.join(', '));
      if (deadClips.length) {
        console.warn('[zoosnooz] gone from memory AND not on the device:', deadClips.join(', '));
        issues.push(`${deadClips.join(', ')}: the clip was dropped from this device before the documentary was built`);
      }
      // ⚠️ Recomputed from playURLs so a recovered clip is actually included, and so the counts
      //    in the failure messages describe what was really attempted.
      videosToStitch = ZOOSNOOZ_ANIMALS.filter(a => playURLs[a.id]);

      // ── Can this browser draw video into a canvas at all? ───────────────
      // ⚠️⚠️ TWO SECONDS HERE SAVES A STUDENT'S WHOLE NIGHT. Chrome on iOS plays a clip
      //    perfectly and hands the canvas nothing, so the fault only shows up at the END —
      //    after five animals are filmed, after a 45 second stitch, as a film of cards. This
      //    draws ONE frame from the first clip first and checks a pixel actually arrived.
      // ⚠️ The probe element follows the same rules as the real one: attached, rendered, not
      //    hidden. A detached probe would fail on Safari too and send everyone away wrongly.
      // 🚫 Never fail the stitch on this check alone. It answers "did a pixel arrive", and a
      //    black opening frame is a legitimate answer on a night programme — so a negative
      //    result only sets a flag used to explain a failure that then actually happens.
      if (videosToStitch.length) {
        const probeSrc = playURLs[videosToStitch[0].id];
        canvasBlind = await new Promise(resolve => {
          let settled = false;
          const el = document.createElement('video');
          const finishProbe = v => {
            if (settled) return; settled = true;
            try { el.pause(); el.removeAttribute('src'); el.load(); el.remove(); } catch { /* gone */ }
            resolve(v);
          };
          const bail = setTimeout(() => finishProbe(false), 4000);   // inconclusive, not blind
          el.muted = true; el.playsInline = true; el.preload = 'auto';
          el.setAttribute('playsinline', ''); el.setAttribute('webkit-playsinline', '');
          el.style.cssText = 'position:fixed;left:0;bottom:0;width:2px;height:2px;opacity:0.01;pointer-events:none;z-index:-1;';
          el.onerror = () => { clearTimeout(bail); finishProbe(false); };
          el.oncanplay = () => {
            el.play().then(() => setTimeout(() => {
              clearTimeout(bail);
              try {
                const pc = document.createElement('canvas');
                pc.width = 32; pc.height = 32;
                const px = pc.getContext('2d', { willReadFrequently: true });
                px.drawImage(el, 0, 0, 32, 32);
                const d = px.getImageData(0, 0, 32, 32).data;
                let lit = 0;
                for (let i = 0; i < d.length; i += 4) if (d[i] || d[i+1] || d[i+2]) { lit++; if (lit > 8) break; }
                finishProbe(lit <= 8);          // nothing came through
              } catch { finishProbe(true); }    // drawImage or getImageData refused outright
            }, 350)).catch(() => { clearTimeout(bail); finishProbe(false); });
          };
          try { document.body.appendChild(el); } catch { /* probe inconclusive */ }
          el.src = probeSrc;
          el.load();
        });
        if (canvasBlind) console.warn('[zoosnooz] this browser returned no pixels when drawing a clip into a canvas');
      }

      mr.start(500);
      await new Promise(res => setTimeout(res, 80)); // let MediaRecorder settle before first frame

      // ── Surviving a backgrounded tab ──────────────────────────────────────────────────────
      // The documentary is captured in REAL TIME, so whatever the tab is doing for that minute
      // is baked in permanently. ZooSnooz is a night program — phones in pockets, screens
      // locking, students switching apps — so this is not an edge case here.
      //
      // Two independent failures used to follow, both silent:
      //   1. The draw loops were requestAnimationFrame only, and rAF does not slow down in a
      //      hidden tab, it STOPS DEAD. The documentary came out with perfect audio and NO
      //      PICTURE at all — just the animal cards with black between them. Audio survives
      //      because it plays from buffers decoded up front, on a completely separate path.
      //   2. Chrome also pauses a hidden tab's media and clamps its timers to 1/second.
      //
      // So: hold the screen awake, and when the tab does go hidden, stop the clock entirely —
      // pause the recorder, the clip and the audio graph together, and resume them together.
      // The documentary WAITS rather than degrading. Longer in wall-clock, loses nothing.
      //
      // ⚠️ Ported from utils/evolveFilm.js, deliberately as a COPY. The two pipelines are
      // independent on purpose so a change to one can never regress the other. Do not merge them.
      const FRAME_MS = 33;
      const active = { video: null };
      let hiddenSince = 0, hiddenTotal = 0;

      // A monotonic "visible milliseconds" clock. Everything the stitch times runs on this, or
      // the fix breaks what it is fixing: cards would be cut short, the per-clip guard would kill
      // an animal while the student was away, and the low-framerate warning would blame them for
      // seconds when the recorder was deliberately paused.
      const activeMs = () =>
        performance.now() - hiddenTotal - (hiddenSince ? performance.now() - hiddenSince : 0);

      function pauseForHidden() {
        if (hiddenSince) return;
        hiddenSince = performance.now();
        try { if (mr.state === 'recording') mr.pause(); } catch { /* unsupported — degrades to the old behaviour */ }
        try { active.video?.pause(); } catch { /* nothing playing */ }
        Promise.resolve(audioCtx?.suspend()).catch(() => { /* no audio graph */ });
      }
      // ⚠️⚠️ `play()` RETURNS A PROMISE AND try/catch DOES NOT CATCH IT. This line used to read
      //    `try { active.video?.play(); } catch {}`, which catches nothing a rejected promise
      //    throws — it escapes as an unhandled rejection and the video stays PAUSED. `drawFrame`
      //    begins `if (videoEl.paused) return;`, so from that moment the clip contributes no
      //    frames at all while still counting as "started".
      //    That is a cards-only documentary with NO error recorded anywhere, which is exactly
      //    what Cameron hit on 2026-11-02: "No error was reported for any clip". iOS rejects
      //    play() with NotAllowedError routinely after a page has been backgrounded, so a phone
      //    locking mid-stitch triggered it every time.
      // 🚫 Never call play() without a .catch(). Same for any other promise-returning media
      //    call: suspend(), resume(), and MediaRecorder's own methods on some builds.
      let resumeFailed = false;
      const tryPlay = (el) => {
        const p = el?.play();
        if (p && typeof p.catch === 'function') {
          p.then(() => { resumeFailed = false; }).catch(err => {
            resumeFailed = true;
            console.warn('[zoosnooz] playback would not resume:', err?.name || err);
          });
        }
      };
      function resumeFromHidden() {
        if (!hiddenSince) return;
        hiddenTotal += performance.now() - hiddenSince;
        hiddenSince = 0;
        Promise.resolve(audioCtx?.resume()).catch(() => { /* no audio graph */ });
        try { tryPlay(active.video); } catch { /* nothing to resume */ }
        try { if (mr.state === 'paused') mr.resume(); } catch { /* unsupported */ }
      }
      const onVisibility = () => (document.hidden ? pauseForHidden() : resumeFromHidden());
      document.addEventListener('visibilitychange', onVisibility);
      detachVisibility = () => document.removeEventListener('visibilitychange', onVisibility);
      if (document.hidden) pauseForHidden();          // started hidden

      // Resolves after `ms` of VISIBLE time. Hidden time does not count, because the recorder is
      // paused then and nothing is being captured.
      const waitActive = ms => new Promise(resolve => {
        const target = activeMs() + ms;
        const h = setInterval(() => {
          if (activeMs() >= target) { clearInterval(h); resolve(); }
        }, 50);
      });

      // A still canvas emits no frames, so a static card is redrawn for its whole duration.
      // Timer driven rather than rAF, so it keeps drawing even if the tab is hidden.
      const drawCardFor = (drawFn, ms) => new Promise(resolve => {
        if (cancelled) { resolve(); return; }
        let settled = false;
        drawFn();
        const h = setInterval(() => { if (!cancelled && !settled) drawFn(); }, FRAME_MS);
        waitActive(ms).then(() => { if (settled) return; settled = true; clearInterval(h); resolve(); });
      });
      const TOTAL = videosToStitch.length + 2;

      // Intro card (3s)
      setZzStitchProgress(0);
      if (!cancelled) {
        const logoY = H * 0.32;
        const dateStr = new Date().toLocaleDateString('en-AU',{day:'2-digit',month:'long',year:'numeric'}).toUpperCase();
        await drawCardFor(() => {
          drawBg();
          [[0.12,0.08],[0.88,0.06],[0.35,0.14],[0.65,0.11],[0.78,0.19],[0.22,0.22]].forEach(([sx,sy]) => {
            ctx.fillStyle = 'rgba(255,255,255,0.55)';
            ctx.beginPath(); ctx.arc(sx*W, sy*H, 1.5, 0, Math.PI*2); ctx.fill();
          });
          const glow = ctx.createRadialGradient(W/2, logoY, 0, W/2, logoY, 340);
          glow.addColorStop(0,'rgba(46,125,85,0.32)'); glow.addColorStop(1,'rgba(46,125,85,0)');
          ctx.fillStyle = glow; ctx.fillRect(0,0,W,H);
          drawLogoCircle(W/2, logoY, 280);
          ctx.textAlign = 'center';
          ctx.fillStyle = 'white'; ctx.font = 'bold 80px "Taronga Headline", sans-serif';
          ctx.fillText('ZOOSNOOZ', W/2, H * 0.62);
          ctx.fillStyle = '#4A9E6B'; ctx.font = 'bold 48px "Taronga Headline", sans-serif';
          ctx.fillText('DOCUMENTARY', W/2, H * 0.62 + 70);
          ctx.save(); ctx.strokeStyle = 'rgba(46,125,85,0.45)'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(W/2-180, H*0.62+104); ctx.lineTo(W/2+180, H*0.62+104); ctx.stroke(); ctx.restore();
          ctx.fillStyle = 'rgba(168,196,178,0.7)'; ctx.font = '400 26px "DM Sans", sans-serif';
          ctx.fillText('Taronga Zoo Sydney', W/2, H * 0.62 + 144);
          ctx.fillStyle = 'rgba(168,196,178,0.45)'; ctx.font = '400 20px "DM Sans", sans-serif';
          ctx.fillText(dateStr, W/2, H * 0.88);
          ctx.textAlign = 'left';
        }, 3000);
      }

      // Per-animal
      for (let i = 0; i < videosToStitch.length; i++) {
        if (cancelled) break;
        const animal = videosToStitch[i];
        setZzStitchAnimalIdx(i);
        setZzStitchProgress(Math.round(((i + 1) / TOTAL) * 100));

        // ── Entry card (3s) ───────────────────────────────────────────────
        // ⚠️⚠️ THIS CARD WAS BLAMED FOR A BUG IT DID NOT CAUSE, and reverted on 2026-11-02
        //    before being restored the next day. Do not repeat that investigation.
        //    Symptom: every clip reached `started` and then drew ZERO frames, so the film came
        //    out as cards with no footage. It began in the same commit as this card, so the
        //    regression window was one commit wide and pointed straight here.
        //    ACTUAL CAUSE: the browser. Cameron had switched to CHROME ON iOS. Safari on the
        //    same phone, same build, same clips, stitches correctly. Chrome on iOS runs in
        //    WKWebView, where a playing video is composited in a separate layer and drawImage
        //    into a canvas can return no pixels - the clip plays perfectly on screen while the
        //    canvas gets nothing, which is exactly `started` true and `drawn` zero.
        // 🚫 A one-commit regression window is not a cause. Ask which BROWSER changed before
        //    rewriting the code that happened to ship that day - CLAUDE.md already warns that
        //    Chrome and Safari on iOS are not interchangeable, and that assuming otherwise has
        //    cost time here before.
        // It was a flat gradient with a translucent green band and centred text. Cameron, after
        // the first documentary that came out whole: "with the animal cards in the stitching - is
        // there any way we can make these look better please? I want them to look awesome without
        // destroying the stitcher". So: the animal's own photo full bleed and darkened, a slow
        // push in across the 3 seconds, its badge as a medallion, the name in the Taronga face.
        //
        // ⚠️ NOTHING STRUCTURAL CHANGED. Same `drawCardFor(fn, 3000)`, same canvas, same
        //    duration, same place in the sequence. The stitcher's timing, recorder and audio
        //    graph are untouched — this is only what gets painted.
        // ⚠️ The name size is measured ONCE, out here, not inside the draw. Running the shrink
        //    loop 90 times across the card would re-measure text on every frame for no reason.
        const art = cardArt[animal.id] || {};
        let nameSize = 78;
        ctx.font = `bold ${nameSize}px "Taronga Headline", sans-serif`;
        while (ctx.measureText(animal.name).width > W - 110 && nameSize > 34) { nameSize -= 3; ctx.font = `bold ${nameSize}px "Taronga Headline", sans-serif`; }
        const finalNameSize = nameSize;
        const cardStart = activeMs();
        await drawCardFor(() => {
          // ⚠️ Progress runs on activeMs(), the visible-time clock, like everything else the
          //    stitch times. On the wall clock a backgrounded tab would finish the push in
          //    while nothing was being recorded, and the student would never see it.
          const t = Math.min(1, Math.max(0, (activeMs() - cardStart) / 3000));
          drawBg();
          if (art.photo) {
            const z = 1 + 0.06 * t;
            // ⚠️ capSize returns the Image untouched when it is already small enough, and a
            //    canvas when it had to resize. An Image exposes naturalWidth, a canvas only
            //    width — read both or the aspect comes out NaN and nothing draws.
            const pw = art.photo.naturalWidth || art.photo.width;
            const ph = art.photo.naturalHeight || art.photo.height;
            const pa = pw / ph, fa = W / H;
            let dw, dh;
            if (pa > fa) { dh = H * z; dw = dh * pa; } else { dw = W * z; dh = dw / pa; }
            ctx.save(); ctx.filter = 'brightness(0.46) saturate(0.85)';
            ctx.drawImage(art.photo, (W - dw) / 2, (H - dh) / 2, dw, dh);
            ctx.restore();
            const vig = ctx.createRadialGradient(W/2, H*0.42, 80, W/2, H*0.42, H*0.72);
            vig.addColorStop(0, 'rgba(2,13,6,0)'); vig.addColorStop(1, 'rgba(2,13,6,0.85)');
            ctx.fillStyle = vig; ctx.fillRect(0, 0, W, H);
          }
          const ramp = ctx.createLinearGradient(0, H*0.40, 0, H);
          ramp.addColorStop(0, 'rgba(2,13,6,0)'); ramp.addColorStop(0.55, 'rgba(2,13,6,0.82)'); ramp.addColorStop(1, 'rgba(2,13,6,0.97)');
          ctx.fillStyle = ramp; ctx.fillRect(0, H*0.40, W, H*0.60);
          const topRamp = ctx.createLinearGradient(0, 0, 0, 220);
          topRamp.addColorStop(0, 'rgba(0,0,0,0.70)'); topRamp.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = topRamp; ctx.fillRect(0, 0, W, 220);

          ctx.textAlign = 'left';
          // ⚠️ ctx.letterSpacing is ignored on engines that do not support it, which degrades to
          //    unspaced caps rather than failing. It is part of the canvas state, so save/restore
          //    is what keeps it off every other label on this card.
          ctx.save();
          ctx.fillStyle = 'rgba(168,196,178,0.75)'; ctx.font = '700 22px "DM Sans", sans-serif';
          ctx.letterSpacing = '6px';
          ctx.fillText(`ANIMAL ${i+1} OF ${videosToStitch.length}`, 54, 74);
          ctx.restore();
          ctx.fillStyle = 'rgba(168,196,178,0.4)'; ctx.font = '400 20px "DM Sans", sans-serif';
          ctx.fillText('🌙 ZooSnooz', 54, 108);

          const by = H * 0.54;
          if (art.badge) {
            const bs = 168;
            ctx.save();
            const halo = ctx.createRadialGradient(W/2, by, 0, W/2, by, bs*0.78);
            halo.addColorStop(0, 'rgba(46,125,85,0.42)'); halo.addColorStop(1, 'rgba(46,125,85,0)');
            ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(W/2, by, bs*0.78, 0, Math.PI*2); ctx.fill();
            ctx.drawImage(art.badge, W/2 - bs/2, by - bs/2, bs, bs);
            ctx.restore();
          }

          ctx.textAlign = 'center';
          const nameY = by + 150 + finalNameSize * 0.34;
          ctx.save();
          ctx.shadowColor = 'rgba(0,0,0,0.75)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 3;
          ctx.fillStyle = 'white'; ctx.font = `bold ${finalNameSize}px "Taronga Headline", sans-serif`;
          ctx.fillText(animal.name, W/2, nameY);
          ctx.restore();

          const ruleY = nameY + 34;
          ctx.save(); ctx.strokeStyle = 'rgba(168,196,178,0.45)'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(W/2 - 44, ruleY); ctx.lineTo(W/2 + 44, ruleY); ctx.stroke(); ctx.restore();
          ctx.fillStyle = 'rgba(168,196,178,0.92)'; ctx.font = 'italic 30px "DM Sans", sans-serif';
          ctx.fillText(animal.scientificName || '', W/2, ruleY + 46);

          // Where you are in the film. Reads as a series rather than five separate cards.
          const pr = 7, gap = 26, py = H - 82, spread = (videosToStitch.length - 1) * gap;
          for (let k = 0; k < videosToStitch.length; k++) {
            const x = W/2 - spread/2 + k*gap;
            ctx.beginPath();
            if (k === i) {
              ctx.fillStyle = '#4ADE80'; ctx.arc(x, py, pr, 0, Math.PI*2); ctx.fill();
              ctx.beginPath(); ctx.strokeStyle = 'rgba(74,222,128,0.45)'; ctx.lineWidth = 2;
              ctx.arc(x, py, pr + 7, 0, Math.PI*2); ctx.stroke();
            } else {
              ctx.fillStyle = k < i ? 'rgba(168,196,178,0.55)' : 'rgba(255,255,255,0.16)';
              ctx.arc(x, py, pr - 1, 0, Math.PI*2); ctx.fill();
            }
          }
          ctx.textAlign = 'left';
        }, 3000);

        // Video playback to canvas
        if (cancelled) break;
        const videoSrc = playURLs[animal.id];   // the recovered copy where memory lost it
        if (videoSrc) {
          const badge = completed[animal.id];
          const nvUsed = badge?.nightVisionUsed || false;
          // ⚠️ Clamped at 1 and sanity-checked. A digital zoom can only ever ENLARGE here; a
          //    value below 1 would shrink the footage and pad the frame with black, which is
          //    never what anybody asked for, and a NaN from a corrupt record would blank the
          //    whole clip silently — the exact failure class this pipeline keeps producing.
          const zoomRaw = Number(badge?.videoZoom);
          const zoom = Number.isFinite(zoomRaw) ? Math.min(Math.max(zoomRaw, 1), 4) : 1;
          const videoTitle = badge?.videoTitle || animal.name;
          const conservMsg = badge?.conservationMsg || '';
          const topH = ZZ_FILM_TOP, botH = ZZ_FILM_BOT, botY = H - botH;
          const rCX = W - 80, textMaxW = rCX - 40 - 26;
          const dStr = new Date().toLocaleDateString('en-AU',{day:'2-digit',month:'short',year:'numeric'}).toUpperCase();

          await new Promise(resolve => {
            const videoEl = document.createElement('video');
            // crossOrigin MUST be set before src. Without it, drawing a remote clip into the
            // canvas taints it and captureStream stops producing picture — the documentary comes
            // out as cards only. Requires the CORS policy in cors.json to be live on the bucket.
            videoEl.crossOrigin = 'anonymous';
            videoEl.src = videoSrc; videoEl.playsInline = true; videoEl.muted = true; videoEl.preload = 'auto';
            // ⚠️⚠️ THE ELEMENT MUST BE IN THE DOCUMENT, AND MUST BE RENDERED. It was created
            //    detached and never attached, which Safari tolerates — it decodes anyway — and
            //    which WKWebView does not. Chrome on iOS IS WKWebView, and there a detached
            //    video gets no drawable surface: playback reports perfectly healthy while
            //    drawImage receives nothing. That is the whole "every clip reached `started`
            //    and then drew ZERO frames" fault, and it cost two days.
            // 🚫 Never use display:none, visibility:hidden, or zero width/height to hide it.
            //    Each of those stops the decode on iOS just as surely as being detached. It has
            //    to be laid out and painted, so: a real 1px box, barely visible, behind
            //    everything and ignoring input.
            // ⚠️ `webkit-playsinline` as well as the property, for older iOS.
            videoEl.setAttribute('playsinline', '');
            videoEl.setAttribute('webkit-playsinline', '');
            videoEl.style.cssText = 'position:fixed;left:0;bottom:0;width:2px;height:2px;opacity:0.01;pointer-events:none;z-index:-1;';
            try { document.body.appendChild(videoEl); } catch { /* stitch can still try detached */ }
            let rafId = null, nextId = null, watchdog = null, abSrc = null;
            let lastFrameTime = 0, started = false, done = false, drawn = 0, startedAt = 0;
            // ⚠️ The FIRST drawImage failure for this clip, kept so the student and the
            //    console get a reason instead of silence. One per clip, not per frame —
            //    this runs 30 times a second.
            let drawError = null;
            // Counted in VISIBLE time, so a student who looks away for two minutes no longer has
            // the clip cut short underneath them.
            let guardUntil = activeMs() + 20000;
            const guard = setInterval(() => { if (activeMs() >= guardUntil) finish(); }, 250);
            function finish() {
              if (done) return;
              done = true;
              clearInterval(guard);
              if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
              if (nextId) { clearTimeout(nextId); nextId = null; }
              if (watchdog) { clearInterval(watchdog); watchdog = null; }
              if (abSrc) { try { abSrc.stop(); abSrc.disconnect(); } catch(e) {} abSrc = null; }
              // Fewer than ~5fps means this clip's footage will look frozen in the finished
              // documentary. Before this warning existed the whole failure was invisible — a
              // student just got a film with sound and no picture and nobody knew why.
              const secs = (activeMs() - startedAt) / 1000;
              if (!started) {
                if (!issues.some(i => i.startsWith(`${animal.id}:`) && i.includes('video'))) {
                  issues.push(`${animal.id}: video never became playable`);
                  console.warn(`[zoosnooz] "${animal.id}" never became playable; src host ${hostOf(videoSrc)}`);
                }
              } else if (drawn > 0) {
                played++;
              } else {
                // ⚠️ Started and drew nothing. Before this the pipeline recorded NOTHING for the
                //    single most confusing outcome it can produce, so the student met a bare
                //    accusation with no reason attached. Name it per animal.
                const reason = canvasBlind
                  ? ' — this browser will not let the app read your video. Open the app in Safari and make the documentary again.'
                  : drawError
                    ? ` — ${drawError}`
                    : resumeFailed ? ' (playback would not restart after the screen went off)' : '';
                issues.push(`${animal.id}: the clip played but no picture was captured${reason}`);
                console.warn(`[zoosnooz] "${animal.id}" started but drew 0 frames; resumeFailed=${resumeFailed}; drawError=${drawError || 'none'}`);
              }
              if (started && secs > 0.5 && drawn / secs < 5) {
                console.warn(`[zoosnooz] "${animal.id}" drew only ${drawn} frames in ${secs.toFixed(1)}s (~${(drawn / secs).toFixed(1)}fps) - its footage will look frozen.`);
              }
              if (active.video === videoEl) active.video = null;
              // Release the media element so the browser's decoder pool frees up for the next clip
              try { videoEl.pause(); videoEl.removeAttribute('src'); videoEl.load(); } catch(e) {}
              // ⚠️ Take it back out, or five of these accumulate in the body over one stitch and
              //    stay there for the rest of the session.
              try { videoEl.remove(); } catch { /* never attached */ }
              resolve();
            }
            function startAudio() {
              if (audioDest && audioDecodedBuffers[animal.id]) {
                try { abSrc = audioCtx.createBufferSource(); abSrc.buffer = audioDecodedBuffers[animal.id]; abSrc.connect(audioDest); abSrc.start(); } catch(e) { abSrc = null; }
              }
            }
            // rAF is display-synced and gives smooth, evenly-spaced frames; a bare setInterval
            // drifts and bunches up when the draw work overruns, which reads as choppy footage.
            // But rAF STOPS DEAD in a hidden tab, so a watchdog restarts the loop on a timer if
            // no frame has been drawn recently. Smooth when visible, alive when not.
            function schedule() {
              if (done) return;
              if (document.hidden) nextId = setTimeout(tick, FRAME_MS);
              else rafId = requestAnimationFrame(tick);
            }
            function tick() {
              rafId = null; nextId = null;
              if (done) return;
              drawFrame();
              schedule();
            }
            function drawFrame() {
              if (cancelled || done || videoEl.ended) { finish(); return; }
              if (videoEl.paused) return;
              const now = performance.now();
              if (now - lastFrameTime < 33) return; // ~30fps cap
              lastFrameTime = now;
              drawBg();
              // ⚠️ The title card sets ctx.filter, shadows, textAlign and letterSpacing. Those
              //    are canvas STATE: if a save/restore is ever unbalanced, or an engine does not
              //    restore `filter` (WebKit has been inconsistent about it), the leftovers land
              //    on the footage. Resetting here costs nothing and removes a whole class of
              //    cross-contamination between the cards and the clips.
              ctx.filter = 'none';
              ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
              ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
              try {
                // ⚠️⚠️ `|| W` IS A TRAP AND IT IS WHY THIS COULD FAIL SILENTLY FOREVER. If the
                //    element reports 0x0 — no decodable video track, or metadata not in yet —
                //    the fallback makes the SOURCE rectangle 720x1280 on a 0x0 image, and
                //    drawImage throws IndexSizeError on every single frame into an empty catch.
                //    A clip with no dimensions cannot be drawn at all; say so and stop.
                if (!videoEl.videoWidth || !videoEl.videoHeight) {
                  if (!drawError) {
                    drawError = `the video has no picture track (reports ${videoEl.videoWidth}x${videoEl.videoHeight}, readyState ${videoEl.readyState})`;
                    console.warn(`[zoosnooz] "${animal.id}" ${drawError}`);
                  }
                  return;
                }
                const vW = videoEl.videoWidth, vH2 = videoEl.videoHeight;
                const srcA = vW / vH2;
                // ⚠️ CONTAIN, NEVER CROP, AND FILL WITH BLACK.
                //
                // This centre-cropped to fill the video band, which throws ~60% of the width away
                // on a landscape clip — the "the camera is zoomed in" complaint that cost two days
                // on Evolve. The whole frame the student filmed now survives, letterboxed on
                // black. Black is quieter than a blurred enlargement of the frame itself, which
                // Evolve tried and Cameron rejected: "I don't like how the bars for the background
                // now are the actual video".
                //
                // 🚫 Do not reintroduce a crop here without also changing the capture constraints
                //    and the preview's object-fit. ⚠️ Those three NO LONGER all agree: the
                //    previews are on ZZ_CAPTURE_ASPECT by decision (see Capture geometry at the
                //    top). What must still hold is that this stays `contain` so nothing is lost
                //    beyond the student's own zoom factor.
                // ⚠️ `* zoom` is the student's framing choice, re-applied. It is the same
                //    operation as the CSS `transform: scale()` on the viewfinder: enlarge the
                //    contained rect about its centre and let the frame clip it. The canvas
                //    clips for free, so nothing else is needed.
                // ⚠️ The frame here is 0.5625 and the viewfinder is ZZ_CAPTURE_ASPECT, so the
                //    two show different amounts of the source at the same factor. That is the
                //    shape trade Cameron took on 2026-11-01, not a bug to chase.
                const fitW = Math.min(W, H * srcA) * zoom;
                const fitH = fitW / srcA;
                const dx = (W - fitW) / 2, dy = (H - fitH) / 2;
                ctx.fillStyle = '#000';
                ctx.fillRect(0, 0, W, H);
                if (nvUsed) {
                  ctx.filter = 'grayscale(1) brightness(1.6) contrast(1.9) sepia(1) hue-rotate(80deg) saturate(3)';
                  ctx.drawImage(videoEl, 0, 0, vW, vH2, dx, dy, fitW, fitH); ctx.filter = 'none';
                  // ⚠️ The night-vision wash is scoped to the FOOTAGE, not the whole band. It used
                  // to cover the full band because the crop guaranteed footage filled it; with
                  // letterboxing that would tint the black bars green.
                  ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = 0.08;
                  ctx.fillStyle = '#00E63C'; ctx.fillRect(dx, dy, fitW, fitH); ctx.restore();
                } else {
                  ctx.drawImage(videoEl, 0, 0, vW, vH2, dx, dy, fitW, fitH);
                }
                // ⚠️ Counted only on a draw that actually landed. This used to increment above the
                // try, so a clip whose every drawImage threw still reported a healthy frame rate
                // and the "will look frozen" warning below could never fire — the one instrument
                // for the silent-failure class this pipeline keeps producing, reporting success.
                drawn++;
              } catch(e) {
                // 🚫 THIS WAS AN EMPTY CATCH, against this file's own standing rule, and it hid
                //    the cause of three separate investigations. Record the first failure per
                //    clip with the element's state at the time — that is what names the fault.
                if (!drawError) {
                  drawError = `${e?.name || 'error'}: ${e?.message || e} (video ${videoEl.videoWidth}x${videoEl.videoHeight}, readyState ${videoEl.readyState})`;
                  console.warn(`[zoosnooz] "${animal.id}" could not be drawn — ${drawError}`);
                }
              }
              // ⚠️ Scrims, not bands. These are painted OVER the footage so the picture runs
              // the full height of the frame. 🚫 Do not put solid fillRect bands back — that is
              // what boxed the footage into 73% of the frame with bars down the sides.
              {
                const topScrim = ctx.createLinearGradient(0, 0, 0, topH + 70);
                topScrim.addColorStop(0, 'rgba(0,0,0,0.72)'); topScrim.addColorStop(1, 'rgba(0,0,0,0)');
                ctx.fillStyle = topScrim; ctx.fillRect(0, 0, W, topH + 70);
              }
              ctx.fillStyle = 'rgba(255,255,255,0.88)'; ctx.font = '600 22px "DM Sans", sans-serif'; ctx.textAlign = 'left';
              ctx.fillText('Taronga Zoo Sydney', 24, topH/2 + 8);
              ctx.fillStyle = 'rgba(255,255,255,0.48)'; ctx.font = '400 20px "DM Sans", sans-serif'; ctx.textAlign = 'right';
              ctx.fillText(dStr, W-24, topH/2 + 8);
              // ⚠️ The caption scrim starts 90px ABOVE botY so the text never begins on a hard
              // edge. Every text offset below is still measured from botY and is unchanged from
              // when this was a solid band — that layout was already proven, including the
              // six-line cap on the quote.
              {
                const capScrim = ctx.createLinearGradient(0, botY - 90, 0, H);
                capScrim.addColorStop(0, 'rgba(2,8,5,0)');
                capScrim.addColorStop(0.42, 'rgba(2,8,5,0.80)');
                capScrim.addColorStop(1, 'rgba(2,8,5,0.95)');
                ctx.fillStyle = capScrim; ctx.fillRect(0, botY - 90, W, H - botY + 90);
              }
              if (logoImg) {
                const lH = 55, lW = logoImg.naturalWidth ? Math.round(logoImg.naturalWidth*(lH/logoImg.naturalHeight)) : lH;
                ctx.save(); ctx.filter = 'brightness(0) invert(1)'; ctx.globalAlpha = 0.8;
                ctx.drawImage(logoImg, rCX-lW/2, botY+18, lW, lH); ctx.restore();
              }
              ctx.fillStyle = 'rgba(168,196,178,0.6)'; ctx.font = '400 15px "DM Sans", sans-serif'; ctx.textAlign = 'center';
              ctx.fillText('#ZooSnooz', rCX, botY + 90); ctx.fillText('#TarongaTracka', rCX, botY + 110);
              ctx.textAlign = 'left';
              ctx.fillStyle = 'white'; ctx.font = 'bold 44px "Taronga Headline", sans-serif';
              ctx.fillText('I WENT TO ZOOSNOOZ!', 24, botY + 55);
              ctx.fillStyle = '#A8C4B2'; ctx.font = '600 22px "DM Sans", sans-serif';
              let t = videoTitle;
              while (ctx.measureText(t).width > textMaxW && t.length > 1) t = t.slice(0,-1);
              if (t !== videoTitle) t += '…';
              ctx.fillText(t, 24, botY + 88);
              // ⚠⚠ THE QUOTE IS NOW THE STUDENT'S OBSERVATION, AND IT MUST BE CAPPED.
              // This loop had no line limit. That was survivable while the caption was a
              // separate field with maxLength 200 (~4 lines), but the observation it now prints
              // has a ten-word MINIMUM and no maximum, so a wordy student would have drawn
              // straight past the caption band and over their own footage.
              // Only 6 lines fit below botY: (botH 260 - 118 start) / 22 line height, and the
              // frame ends at H, so an uncapped quote would run off the bottom of the film.
              // 🚫 Never wrap text into this band without a line cap.
              if (conservMsg) {
                ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.font = 'italic 17px "DM Sans", sans-serif';
                const MAX_LINES = 6;
                const words = ('"' + conservMsg + '"').split(' ');
                const lines = [];
                let line = '';
                for (const w of words) {
                  const test = line ? line + ' ' + w : w;
                  if (ctx.measureText(test).width > textMaxW && line) { lines.push(line); line = w; }
                  else { line = test; }
                }
                if (line) lines.push(line);
                const shown = lines.slice(0, MAX_LINES);
                if (lines.length > MAX_LINES) {
                  // Trim the last visible line until the ellipsis and closing quote fit on it.
                  let last = shown[MAX_LINES - 1].replace(/"$/, '');
                  while (last.length > 1 && ctx.measureText(last + '…"').width > textMaxW) last = last.slice(0, -1);
                  shown[MAX_LINES - 1] = last.trimEnd() + '…"';
                }
                shown.forEach((ln, i) => ctx.fillText(ln, 24, botY + 118 + i * 22));
              }
            }
            videoEl.onended = finish;
            // ⚠️ This used to be `videoEl.onerror = finish` — a clip that could not load went
            //    straight to finish() with NO record of it. Worse, `started` stays false, so the
            //    low-fps warning below skipped itself too, and the one diagnostic this pipeline
            //    had never fired. A failed load is the likeliest cause of a cards-only
            //    documentary and it was the one thing that produced no evidence at all.
            videoEl.onerror = () => {
              const err = videoEl.error;
              const why = err ? `code ${err.code}${err.message ? ` (${err.message})` : ''}` : 'unknown';
              issues.push(`${animal.id}: video would not load — ${why}`);
              console.warn(`[zoosnooz] "${animal.id}" video failed to load: ${why}; src host ${hostOf(videoSrc)}`);
              finish();
            };
            videoEl.oncanplay = () => {
              if (started || done) return;
              started = true;
              videoEl.oncanplay = null;
              videoEl.play().then(() => {
                active.video = videoEl;                  // so a hidden tab can pause this clip
                if (document.hidden) pauseForHidden();   // went away while it was loading
                // Re-arm the guard around actual playback length; start audio in sync with video
                const dur = (isFinite(videoEl.duration) && videoEl.duration > 0) ? videoEl.duration : 12;
                guardUntil = activeMs() + (dur + 5) * 1000;
                startedAt = activeMs();
                lastFrameTime = 0;
                startAudio();
                tick();
                watchdog = setInterval(() => {
                  if (done) return;
                  // ⚠️ SELF-HEAL. One rejected play() used to end the clip's contribution for
                  //    good. If we are visible and the clip is still paused, ask again — iOS
                  //    usually allows it once the page is properly foregrounded, and the retry
                  //    costs nothing when playback is already running.
                  if (!document.hidden && !hiddenSince && videoEl.paused && !videoEl.ended) {
                    try { tryPlay(videoEl); } catch { /* asked again next tick */ }
                  }
                  if (performance.now() - lastFrameTime > 400) {
                    if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
                    if (nextId) { clearTimeout(nextId); nextId = null; }
                    tick();
                  }
                }, 500);
              }).catch(finish);
            };
            videoEl.load();
          });
        }
        setZzStitchProgress(Math.round(((i + 2) / TOTAL) * 100));
      }

      // Outro card (2s)
      if (!cancelled) {
        setZzStitchAnimalIdx(videosToStitch.length);
        const outroLogoY = H * 0.24;
        await drawCardFor(() => {
          drawBg();
          const outroGlow = ctx.createRadialGradient(W/2, outroLogoY, 0, W/2, outroLogoY, 320);
          outroGlow.addColorStop(0,'rgba(46,125,85,0.28)'); outroGlow.addColorStop(1,'rgba(46,125,85,0)');
          ctx.fillStyle = outroGlow; ctx.fillRect(0,0,W,H);
          drawLogoCircle(W/2, outroLogoY, 260);
          ctx.textAlign = 'center';
          ctx.fillStyle = '#A8C4B2'; ctx.font = '400 36px "DM Sans", sans-serif';
          ctx.fillText('Thank you for exploring', W/2, outroLogoY + 185);
          ctx.save(); ctx.strokeStyle = 'rgba(168,196,178,0.3)'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(W/2-200, outroLogoY+232); ctx.lineTo(W/2+200, outroLogoY+232); ctx.stroke(); ctx.restore();
          ctx.fillStyle = 'white'; ctx.font = 'bold 66px "Taronga Headline", sans-serif';
          ctx.fillText('Taronga Zoo', W/2, H * 0.65); ctx.fillText('Sydney', W/2, H * 0.65 + 90);
          ctx.fillStyle = 'rgba(168,196,178,0.50)'; ctx.font = '400 26px "DM Sans", sans-serif';
          ctx.fillText('#ZooSnooz  #TarongaTracka', W/2, H * 0.88);
          ctx.textAlign = 'left';
        }, 2000);
      }

      detachVisibility?.();
      releaseWakeLock?.();
      // A paused recorder ignores stop() on some builds, so make sure it is running first.
      try { if (mr.state === 'paused') mr.resume(); } catch { /* unsupported */ }
      if (mr.state !== 'inactive') { try { mr.requestData(); mr.stop(); } catch(e) {} }
    })();

    return () => { cancelled = true; detachVisibility?.(); releaseWakeLock?.(); };
  }, [zzScreen, zzStitchPhase]);

  // ── Final submit ──────────────────────────────────────────────────────────
  const zzFinalSubmit = useCallback(async () => {
    if (zzSessionDone) return;
    setZzStitchPhase('submitting');
    const { completed: completedSnap, videoURLs: videoURLsSnap } = zzStitchDataRef.current;
    try {
      const code = normaliseCode(classCode);
      const sid  = safeStudentId(studentName);
      let docURL = null;

      if (zzStitchedBlobRef.current) {
        try {
          const blob = zzStitchedBlobRef.current;
          const blobType = blob.type || 'video/webm';
          const ext = blobType.includes('mp4') ? 'mp4' : 'webm';
          const sRef = storageRef(storage, `zoosnooz/${code}/${sid}/documentary.${ext}`);
          const task = uploadBytesResumable(sRef, blob, { contentType: blobType });
          await new Promise((res, rej) => task.on('state_changed', null, rej, res));
          // ⚠️ The PATH, not a download URL — see the clip upload above.
          docURL = `zoosnooz/${code}/${sid}/documentary.${ext}`;
        } catch(e) { console.warn('ZZ documentary upload error:', e); }
      }

      const allBadges = Object.values(completedSnap);
      const totalPts  = allBadges.reduce((s, b) => {
        const o = b.observationScore || {};
        return s + Math.round(((o.behaviour||0)+(o.detail||0)+(o.writing||0))/15*100) + (b.quizResults||[]).filter(q=>q.correctOnFirstAttempt).length * 20;
      }, 0);
      const quizCorrect = allBadges.filter(b => b.quizResults?.[0]?.correctOnFirstAttempt === true).length;
      const quizPercentage = allBadges.length ? Math.round((quizCorrect / allBadges.length) * 100) : 0;
      const animalSummary = ZOOSNOOZ_ANIMALS.map(a => {
        const b = completedSnap[a.id]; const obs = b?.observationScore || {};
        const obsSum = (obs.behaviour||0)+(obs.detail||0)+(obs.writing||0);
        return { id: a.id, name: a.name, points: b ? Math.round((obsSum/15)*100)+(b.quizResults?.[0]?.correctOnFirstAttempt?20:0) : 0, completed:!!b, videoCompleted:!!(videoURLsSnap[a.id]) };
      });

      const studentPayload = {
        name: studentName, classCode: code, sessionType: 'zoosnooz',
        zzSessionComplete: true, completed: true,
        zzTotalPoints: totalPts, zzBadges: allBadges, zzAnimalSummary: animalSummary,
        quizPercentage, status: 'complete', completedAt: serverTimestamp(),
      };
      if (docURL) studentPayload.zzDocumentaryURL = docURL;
      await setDoc(doc(db, 'classes', code, 'students', sid), studentPayload, { merge: true });

      const portalEntry = {
        studentName: studentName.trim(), classCode: code, createdAt: serverTimestamp(),
        zzTotalPoints: totalPts,
        animals: ZOOSNOOZ_ANIMALS.map(a => {
          const b = completedSnap[a.id];
          return { id:a.id, name:a.name, image:a.image, completed:!!b, videoURL: videoURLsSnap[a.id]||null, obsNotes: b?.observation||'' };
        }),
      };
      if (docURL) portalEntry.documentaryURL = docURL;
      await setDoc(doc(db, 'zoosnooz_docs', `${code}_${sid}`), portalEntry, { merge: true });

      if (docURL) {
        try {
          const q = query(collection(db, 'zoosnooz_docs'), where('classCode','==',code), where('studentName','==',studentName.trim()));
          const snap = await getDocs(q);
          snap.forEach(d => { setDoc(d.ref, { documentaryURL: docURL }, { merge: true }).catch(()=>{}); });
        } catch(e) { console.warn('ZZ NFC stamp error:', e); }
      }

      // ⚠️ Only once the documentary is SUBMITTED. Clearing any earlier would throw away the
      //    one copy that survives a screen lock, which is the whole reason it is kept.
      // ⚠️ Prefix-scoped to this student in this class: these tablets are shared, and a blanket
      //    clear would delete the next child's clips mid-session.
      // 🚫 Never treat a failure here as a submit failure — it is housekeeping. The documentary
      //    is already saved by this point.
      clearClips(`${code}/${safeStudentId(studentName || '')}/`)
        .catch(() => { /* a full or unavailable store is not the student's problem */ });

      setZzSessionDone(true);
      setZzStitchPhase('done');
    } catch(e) {
      console.warn('ZZ final submit error:', e);
      setZzStitchPhase('preview');
      alert('Submission failed: ' + e.message + '\n\nCheck your connection and try again.');
    }
  }, [zzSessionDone, classCode, studentName]);

  // ── Sketch handlers ────────────────────────────────────────────────────────
  const sketchPointerDown = (e) => {
    setIsDrawing(true);
    const rect = sketchRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    sketchLastRef.current = { x, y };
    e.preventDefault();
  };
  const sketchPointerMove = (e) => {
    if (!isDrawing || !sketchRef.current) return;
    const rect = sketchRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    const ctx = sketchRef.current.getContext('2d');
    ctx.beginPath();
    ctx.moveTo(sketchLastRef.current.x, sketchLastRef.current.y);
    ctx.lineTo(x, y);
    ctx.strokeStyle = '#4ADE80'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    ctx.stroke();
    sketchLastRef.current = { x, y };
    setHasDrawn(true);
    e.preventDefault();
  };
  const sketchPointerUp = () => setIsDrawing(false);

  // ── Haptic handlers ────────────────────────────────────────────────────────
  const hapticPointerMove = useCallback((e) => {
    if (!hapticDragRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(8, Math.min(92, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(8, Math.min(92, ((e.clientY - rect.top) / rect.height) * 100));
    setHapticPos(prev => {
      const dx = x - prev.x, dy = y - prev.y;
      setHapticDist(d => d + Math.sqrt(dx*dx + dy*dy));
      return { x, y };
    });
    setHasDrawn(true);
    e.preventDefault();
  }, []);

  // ─────────────────────────────────────────────────────────────────────────
  // STITCH / DOCUMENTARY VIEW
  // ─────────────────────────────────────────────────────────────────────────
  if (zzScreen === 'stitch') {
    const { videoURLs: vURLs, completed: comp } = zzStitchDataRef.current;
    const vidsToStitch = ZOOSNOOZ_ANIMALS.filter(a => vURLs[a.id]);
    const zzPts = Object.values(comp).reduce((s, b) => {
      const o = b.observationScore||{}; return s + Math.round(((o.behaviour||0)+(o.detail||0)+(o.writing||0))/15*100) + (b.quizResults?.[0]?.correctOnFirstAttempt?20:0);
    }, 0);

    if (zzStitchPhase === 'done') {
      return (
        <ZzDoneScreen
          classCode={classCode}
          studentName={studentName}
          onDone={() => { clearStudentSession(); setCompletionCardDismissed(true); setCurrentScreen('home'); setSessionType('standard'); }}
        />
      );
    }

    if (zzStitchPhase === 'stitching') {
      return (
        <div style={{ position:'fixed', inset:0, background:'linear-gradient(160deg,#020D06,#040F08,#071E14)', display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', padding:'2rem', color:'white' }}>
          <div style={{ maxWidth:'400px', width:'100%', textAlign:'center' }}>
            <div style={{ fontSize:'2.5rem', marginBottom:'1.25rem' }}>🎬</div>
            <h2 className="taronga-title" style={{ fontSize:'1.6rem', letterSpacing:'0.06em', marginBottom:'0.4rem' }}>Creating Documentary</h2>
            <p style={{ color:'#4A9E6B', fontSize:'0.82rem', marginBottom:'2rem' }}>
              {zzStitchAnimalIdx >= 0 && zzStitchAnimalIdx < vidsToStitch.length
                ? `Processing: ${vidsToStitch[zzStitchAnimalIdx].name}…`
                : 'Preparing…'}
            </p>
            <div style={{ background:'rgba(46,125,85,0.15)', borderRadius:'999px', height:'8px', overflow:'hidden', marginBottom:'1.5rem', border:'1px solid rgba(46,125,85,0.2)' }}>
              <div style={{ height:'100%', width:`${zzStitchProgress}%`, background:'linear-gradient(90deg,#2E7D55,#4A9E6B)', borderRadius:'999px', transition:'width 0.4s ease' }} />
            </div>
            <div style={{ display:'flex', justifyContent:'center', gap:'0.65rem', flexWrap:'wrap' }}>
              {vidsToStitch.map((animal, i) => {
                const done   = i < zzStitchAnimalIdx;
                const active = i === zzStitchAnimalIdx;
                return (
                  <div key={animal.id} style={{ opacity: done||active ? 1 : 0.35, transition:'opacity 0.3s' }}>
                    <div style={{ width:'52px', height:'52px', borderRadius:'12px', overflow:'hidden', border:`2px solid ${done?'#2E7D55':active?'#4A9E6B':'rgba(255,255,255,0.1)'}`, boxShadow:active?'0 0 12px rgba(168,196,178,0.7)':'none', transition:'all 0.3s', position:'relative' }}>
                      <img src={animal.image} alt="" style={{ width:'100%', height:'100%', objectFit:'cover' }} />
                      {done && <div style={{ position:'absolute', inset:0, background:'rgba(46,125,85,0.55)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:'1.1rem' }}>✓</div>}
                    </div>
                  </div>
                );
              })}
            </div>
            <p style={{ marginTop:'2rem', fontSize:'0.72rem', color:'rgba(168,196,178,0.45)' }}>Keep this screen open while your documentary is being created</p>
          </div>
        </div>
      );
    }

    // preview (and submitting)
    return (
      <div style={{ position:'fixed', inset:0, background:'linear-gradient(160deg,#020D06,#040F08,#071E14)', display:'flex', flexDirection:'column', overflowY:'auto' }}>
        <div style={{ maxWidth:'500px', margin:'0 auto', width:'100%', padding:'1.5rem 1.25rem 3rem', display:'flex', flexDirection:'column', gap:'1rem' }}>
          <div style={{ textAlign:'center' }}>
            <div style={{ fontSize:'0.6rem', fontWeight:800, color:'rgba(168,196,178,0.6)', textTransform:'uppercase', letterSpacing:'0.16em', marginBottom:'0.3rem' }}>Your ZooSnooz Documentary</div>
            <h2 className="taronga-title" style={{ fontSize:'1.7rem', color:'white', letterSpacing:'0.05em', margin:0 }}>Preview</h2>
          </div>
          {zzStitchedURL && zzStitchError && (
            <div style={{ background:'rgba(232,179,60,0.12)', border:'1px solid rgba(232,179,60,0.4)', borderRadius:12, padding:'0.8rem 0.9rem' }}>
              <p style={{ color:'#F6E8D2', margin:0, fontSize:'0.88rem', lineHeight:1.5 }}>{zzStitchError}</p>
              <p style={{ color:'rgba(168,196,178,0.7)', margin:'0.35rem 0 0', fontSize:'0.8rem', lineHeight:1.5 }}>
                Every clip you filmed is still saved.
              </p>
            </div>
          )}
          {zzStitchedURL ? (
            /* ⚠️⚠️ THE THIRD TIME `aspect-ratio` + `max-height` HAS BITTEN IN THIS FILE, so this
               uses the construction already proven on the viewfinder and the clip card.
               What was here: `aspectRatio:'9/16', maxHeight:'55vh'` on a flex item. The clamp
               gives it a definite size, so it stops stretching and falls to the START edge — it
               rendered the right shape, left-aligned, against full-width stats beneath it.
               🚫 `alignSelf:'center'` is NOT the fix. It centres the box and then the box
                  shrink-wraps its content, measured at 26px wide in a harness.
               ✅ The fix: a parent with a DEFINITE height, and the aspect box pinned inside it
                  with top:0/bottom:0 so the height produces the width. 🚫 Do not give the inner
                  box a width. */
            <div style={{ height:'55vh', minHeight:'260px', position:'relative' }}>
              <div style={{ position:'absolute', top:0, bottom:0, left:'50%', transform:'translateX(-50%)', width:'auto', maxWidth:'100%', aspectRatio:'9/16', borderRadius:'18px', overflow:'hidden', background:'#000', boxShadow:'0 16px 48px rgba(0,0,0,0.7), 0 0 0 1px rgba(46,125,85,0.3)' }}>
                <video src={zzStitchedURL} controls playsInline autoPlay
                  style={{ position:'absolute', inset:0, width:'100%', height:'100%', objectFit:'contain', display:'block' }} />
              </div>
            </div>
          ) : (
            <div style={{ borderRadius:'18px', background:'rgba(46,125,85,0.08)', border:'1px solid rgba(46,125,85,0.25)', padding:'2rem', textAlign:'center' }}>
              <div style={{ fontSize:'2rem', marginBottom:'0.75rem' }}>🎬</div>
              <p style={{ color:'#4A9E6B', fontSize:'0.88rem', margin:0, lineHeight:1.5 }}>
                {vidsToStitch.length === 0
                  ? 'No videos were recorded this session.'
                  : (zzStitchError || 'Video stitching is not supported on this device.')}
              </p>
              {vidsToStitch.length > 0 && (
                <p style={{ color:'rgba(168,196,178,0.6)', fontSize:'0.78rem', margin:'0.6rem 0 0', lineHeight:1.5 }}>
                  Every clip you filmed is still saved.
                </p>
              )}
            </div>
          )}
          <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:'0.6rem' }}>
            {[
              { label:'Animals', value:`${Object.keys(comp).length}/${ZOOSNOOZ_ANIMALS.length}` },
              { label:'Videos',  value:`${vidsToStitch.length}/${ZOOSNOOZ_ANIMALS.length}` },
              { label:'Points',  value: zzPts },
            ].map(s => (
              <div key={s.label} style={{ background:'rgba(46,125,85,0.1)', border:'1px solid rgba(46,125,85,0.2)', borderRadius:'12px', padding:'0.75rem 0.5rem', textAlign:'center' }}>
                <div style={{ fontSize:'1.2rem', fontWeight:800, color:'#A8C4B2' }}>{s.value}</div>
                <div style={{ fontSize:'0.6rem', color:'rgba(168,196,178,0.55)', textTransform:'uppercase', letterSpacing:'0.1em', marginTop:'0.15rem' }}>{s.label}</div>
              </div>
            ))}
          </div>
          <button onClick={zzFinalSubmit} disabled={zzStitchPhase === 'submitting'}
            style={{ width:'100%', padding:'1rem', background: zzStitchPhase==='submitting' ? 'rgba(46,125,85,0.4)' : 'linear-gradient(135deg,#2E7D55,#4C1D95)', border:'none', borderRadius:'var(--t-r-pill)', color:'white', fontSize:'1rem', fontWeight:800, cursor: zzStitchPhase==='submitting' ? 'wait' : 'pointer', textTransform:'uppercase', letterSpacing:'0.09em', boxShadow:'0 6px 20px rgba(46,125,85,0.5)', opacity: zzStitchPhase==='submitting' ? 0.7 : 1, transition:'all 0.2s' }}>
            {zzStitchPhase === 'submitting' ? 'Submitting…' : '✓ Submit Documentary'}
          </button>
          <button onClick={() => setZzScreen('map')}
            style={{ width:'100%', padding:'0.7rem', background:'transparent', border:'1px solid rgba(46,125,85,0.3)', borderRadius:'var(--t-r-pill)', color:'rgba(184,212,192,0.6)', fontSize:'0.85rem', cursor:'pointer' }}>
            ← Back to map (submit later)
          </button>
        </div>
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────
  // COLLECTION VIEW
  // ─────────────────────────────────────────────────────────────────────────
  if (zzScreen === 'collection') {
    const zzTotalPointsColl = Object.values(zzCompleted).reduce((sum, b) => {
      const o = b.observationScore || {};
      return sum + Math.round(((o.behaviour||0)+(o.detail||0)+(o.writing||0))/15*100) + (b.quizResults?.[0]?.correctOnFirstAttempt ? 20 : 0);
    }, 0);
    const totalDoneColl = Object.keys(zzCompleted).length;

    return (
      <div style={{ minHeight:'100vh', background:'#020D06', color:'white', paddingBottom:'2rem' }}>
        {/* Header */}
        <div style={{ background:'linear-gradient(to bottom,rgba(0,20,8,0.98),rgba(2,13,6,0.95))', borderBottom:'1px solid rgba(74,158,107,0.2)', padding:'0.75rem 1rem', display:'flex', alignItems:'center', justifyContent:'space-between', position:'sticky', top:0, zIndex:50, backdropFilter:'blur(12px)' }}>
          <button onClick={() => setZzScreen('map')}
            style={{ background:'rgba(255,255,255,0.08)', border:'1px solid rgba(168,196,178,0.25)', color:'white', padding:'0.45rem 1rem', borderRadius:'var(--t-r-pill)', cursor:'pointer', fontSize:'0.85rem', fontWeight:600 }}>
            ← Back
          </button>
          <h1 className="taronga-title" style={{ fontSize:'1.4rem', color:'white', letterSpacing:'0.06em', margin:0, textShadow:'0 0 20px rgba(74,158,107,0.5)' }}>
            Night Badges
          </h1>
          <div style={{ width:'70px' }} />
        </div>

        {/* Animal grid */}
        <div style={{ padding:'1.25rem 1rem', maxWidth:'600px', margin:'0 auto' }}>
          {ZOOSNOOZ_ANIMALS.map(animal => {
            const badge = zzCompleted[animal.id];
            const earned = !!badge;
            const obs = badge?.observationScore || {};
            const b = obs.behaviour || 0;
            const d = obs.detail    || 0;
            const w = obs.writing   || 0;
            const obsSum = b + d + w;
            const pts = earned ? Math.round((obsSum / 15) * 100) + (badge.quizResults?.[0]?.correctOnFirstAttempt ? 20 : 0) : 0;
            const quizOk = badge?.quizResults?.[0]?.correctOnFirstAttempt === true;

            return (
              <div key={animal.id} style={{ background: earned ? 'linear-gradient(135deg,rgba(20,40,28,0.95),rgba(10,25,18,0.98))' : 'rgba(10,20,14,0.6)', border: earned ? '1px solid rgba(74,158,107,0.4)' : '1px solid rgba(74,158,107,0.12)', borderRadius:'16px', marginBottom:'0.85rem', overflow:'hidden', display:'flex', gap:'1rem', padding:'1rem', alignItems:'flex-start' }}>
                {/* Badge image */}
                <div style={{ flexShrink:0, width:'72px', height:'72px', borderRadius:'50%', backgroundImage: earned ? `url(/images/badge-${animal.id}.webp)` : 'none', backgroundSize:'contain', backgroundRepeat:'no-repeat', backgroundPosition:'center', backgroundColor: earned ? 'transparent' : 'rgba(255,255,255,0.04)', border: earned ? '2px solid rgba(74,158,107,0.5)' : '2px solid rgba(255,255,255,0.08)', boxShadow: earned ? '0 0 18px rgba(74,158,107,0.35)' : 'none', display:'flex', alignItems:'center', justifyContent:'center', fontSize:'1.5rem', filter: earned ? 'drop-shadow(0 0 8px rgba(74,158,107,0.5))' : 'grayscale(1) opacity(0.3)' }}>
                  {!earned && <span style={{ fontSize:'1.4rem', opacity:0.4 }}>🔒</span>}
                </div>

                {/* Info */}
                <div style={{ flex:1, minWidth:0 }}>
                  <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:'0.35rem' }}>
                    <div>
                      <h3 style={{ margin:0, fontSize:'1rem', fontWeight:700, color: earned ? 'white' : 'rgba(255,255,255,0.35)' }}>{animal.name}</h3>
                      <p style={{ margin:0, fontSize:'0.72rem', color:'rgba(74,158,107,0.7)', fontStyle:'italic' }}>{animal.scientificName}</p>
                    </div>
                    {earned && (
                      <div style={{ background:'linear-gradient(135deg,rgba(74,158,107,0.3),rgba(46,125,85,0.4))', border:'1px solid rgba(74,158,107,0.4)', borderRadius:'20px', padding:'0.2rem 0.65rem', fontSize:'0.85rem', fontWeight:800, color:'#4A9E6B', whiteSpace:'nowrap' }}>
                        {pts} pts
                      </div>
                    )}
                  </div>

                  {earned ? (
                    <>
                      {/* Obs score bars */}
                      <div style={{ display:'flex', gap:'0.4rem', marginBottom:'0.5rem' }}>
                        {[['Behaviour', b, '#4A9E6B'], ['Detail', d, '#38BDF8'], ['Writing', w, '#F472B6']].map(([label, val, color]) => (
                          <div key={label} style={{ flex:1 }}>
                            <div style={{ fontSize:'0.58rem', fontWeight:700, color:'rgba(255,255,255,0.45)', textTransform:'uppercase', letterSpacing:'0.06em', marginBottom:'2px' }}>{label}</div>
                            <div style={{ height:'5px', background:'rgba(255,255,255,0.08)', borderRadius:'3px', overflow:'hidden' }}>
                              <div style={{ height:'100%', width:`${(val/5)*100}%`, background:color, borderRadius:'3px', transition:'width 0.5s ease' }} />
                            </div>
                            <div style={{ fontSize:'0.65rem', color, fontWeight:700, marginTop:'2px' }}>{val}/5</div>
                          </div>
                        ))}
                      </div>
                      {/* Quiz chip */}
                      <div style={{ display:'flex', gap:'0.5rem', alignItems:'center', flexWrap:'wrap' }}>
                        <div style={{ background: quizOk ? 'rgba(74,158,107,0.2)' : 'rgba(239,68,68,0.15)', border: `1px solid ${quizOk ? 'rgba(74,158,107,0.4)' : 'rgba(239,68,68,0.3)'}`, borderRadius:'20px', padding:'0.15rem 0.6rem', fontSize:'0.68rem', fontWeight:700, color: quizOk ? '#4A9E6B' : '#FCA5A5' }}>
                          {quizOk ? '✓ Quiz +20' : '✗ Quiz +0'}
                        </div>
                        <div style={{ fontSize:'0.68rem', color:'rgba(255,255,255,0.3)' }}>Obs {Math.round((obsSum/15)*100)} pts</div>
                      </div>
                    </>
                  ) : (
                    <p style={{ margin:'0.25rem 0 0', fontSize:'0.8rem', color:'rgba(255,255,255,0.25)', fontStyle:'italic' }}>Not yet explored</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Totals strip */}
        <div style={{ maxWidth:'600px', margin:'0 auto', padding:'0 1rem' }}>
          <div style={{ background:'linear-gradient(135deg,rgba(46,125,85,0.2),rgba(79,36,170,0.15))', border:'1px solid rgba(74,158,107,0.3)', borderRadius:'16px', padding:'1.25rem 1.5rem', display:'flex', justifyContent:'space-around', alignItems:'center' }}>
            <div style={{ textAlign:'center' }}>
              <div style={{ fontSize:'1.8rem', fontWeight:800, color:'#FFD700' }}>{zzTotalPointsColl}</div>
              <div style={{ fontSize:'0.65rem', fontWeight:700, color:'rgba(255,255,255,0.45)', textTransform:'uppercase', letterSpacing:'0.06em' }}>Total Points</div>
            </div>
            <div style={{ width:'1px', height:'40px', background:'rgba(74,158,107,0.3)' }} />
            <div style={{ textAlign:'center' }}>
              <div style={{ fontSize:'1.8rem', fontWeight:800, color:'white' }}>
                {totalDoneColl}<span style={{ fontSize:'1.1rem', opacity:0.4 }}>/{ZOOSNOOZ_ANIMALS.length}</span>
              </div>
              <div style={{ fontSize:'0.65rem', fontWeight:700, color:'rgba(255,255,255,0.45)', textTransform:'uppercase', letterSpacing:'0.06em' }}>Badges</div>
            </div>
            <div style={{ width:'1px', height:'40px', background:'rgba(74,158,107,0.3)' }} />
            <div style={{ textAlign:'center' }}>
              <div style={{ fontSize:'1.8rem', fontWeight:800, color:'#4A9E6B' }}>
                {Object.values(zzCompleted).filter(b => b.quizResults?.[0]?.correctOnFirstAttempt).length}
                <span style={{ fontSize:'1.1rem', opacity:0.4 }}>/{totalDoneColl}</span>
              </div>
              <div style={{ fontSize:'0.65rem', fontWeight:700, color:'rgba(255,255,255,0.45)', textTransform:'uppercase', letterSpacing:'0.06em' }}>Quiz First Try</div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────
  // MAP VIEW
  // ─────────────────────────────────────────────────────────────────────────
  if (zzScreen === 'map' || !zzAnimal) {
    const completedIds  = new Set(Object.keys(zzCompleted));
    const totalDone     = completedIds.size;
    const allDone       = totalDone === ZOOSNOOZ_ANIMALS.length;
    const zzTotalPoints = Object.values(zzCompleted).reduce((sum, b) => {
      const o = b.observationScore || {};
      return sum + Math.round(((o.behaviour||0)+(o.detail||0)+(o.writing||0))/15*100) + (b.quizResults?.[0]?.correctOnFirstAttempt ? 20 : 0);
    }, 0);

    if (zzSessionDone) {
      return (
        <div style={{ position:'fixed', inset:0, background:'var(--zz-bg)', display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', padding:'2rem', gap:'1.5rem' }}>
          <div style={{ fontSize:'3rem' }}>🌿</div>
          <h2 style={{ color:'var(--zz-text)', fontSize:'1.8rem', fontWeight:700, margin:0 }}>Session Complete!</h2>
          <p style={{ color:'var(--zz-muted)', textAlign:'center' }}>{totalDone} animal{totalDone !== 1 ? 's' : ''} investigated. Your results have been saved.</p>
          <button onClick={() => setSessionType('standard')} className="zz-btn" style={{ maxWidth:280, width:'100%' }}>Back to Day Mode</button>
        </div>
      );
    }

    return (
      <div style={{ minHeight:'100vh', background:'#020D06' }}>
        {/* Star field */}
        <div style={{ position:'fixed', inset:0, pointerEvents:'none', overflow:'hidden', zIndex:0 }}>
          {[...Array(90)].map((_,i) => (
            <div key={i} className="zz-star" style={{ position:'absolute', left:`${(i*7.31+13)%100}%`, top:`${(i*11.73+5)%100}%`, width: i%9===0?'3.5px': i%4===0?'2.5px':'1.5px', height: i%9===0?'3.5px': i%4===0?'2.5px':'1.5px', borderRadius:'50%', background: i%13===0 ? '#4A9E6B' : i%7===0 ? '#93C5FD' : 'white', opacity: 0.4+(i%5)*0.1, animationDelay:`${(i*0.23)%3}s`, animationDuration:`${1.8+(i%4)*0.6}s` }} />
          ))}
        </div>

        {/* Header — phone-first. Two rows, not five. Everything is still here, Submit
            included. The full reasoning and the measurements are in global.css above
            `.zz-map-header`. 🚫 Do not put this back on `student-banner-mobile`. */}
        <div className="student-header zz-map-header" style={{ position:'sticky', top:0, zIndex:100 }}>
          <div className="zz-map-head">

            <div className="zz-map-head-top">
              <img className="zz-map-head-logo" src="images/logo.png" alt=""
                onError={e=>e.target.style.display='none'} />
              <div className="zz-map-head-text">
                <div className="taronga-title zz-map-head-title">ZOOSNOOZ</div>
                <div className="zz-map-head-sub">Nocturnal Wildlife Explorer</div>
                {studentName && <div className="zz-map-head-name">👤 {studentName}</div>}
              </div>
              <button className="zz-map-head-chip" onClick={() => setZzScreen('collection')}
                aria-label={`${zzTotalPoints} points, ${totalDone} of ${ZOOSNOOZ_ANIMALS.length} badges`}>
                <div className="zz-map-head-pts">{zzTotalPoints}</div>
                <div className="zz-map-head-badges">{totalDone}/{ZOOSNOOZ_ANIMALS.length}</div>
              </button>
            </div>

            <div className="zz-map-head-actions">
              <button className="zz-map-head-home" onClick={() => { setSessionType('standard'); }}>
                🏠 Home
              </button>
              <button className="zz-map-head-submit" onClick={completeSession} disabled={zzSessionDone}>
                {zzSessionDone ? '✓ Submitted' : '✓ Submit Session'}
              </button>
            </div>

          </div>
        </div>

        {/* Discovery grid */}
        <div style={{ position:'relative', zIndex:1 }}>
          <div className="discovery-grid">
            {ZOOSNOOZ_ANIMALS
              .map(animal => {
                const done    = completedIds.has(animal.id);
                const { nearby, distance: dist } = checkAnimalProximity(animal);
                return { ...animal, done, dist, nearby };
              })
              .sort((a, b) => {
                if (a.done && !b.done) return 1;
                if (!a.done && b.done) return -1;
                if (a.dist === null) return 1;
                if (b.dist === null) return -1;
                return a.dist - b.dist;
              })
              .map((animal, index) => (
                <div
                  key={animal.id}
                  className={`animate-fade-in-up discovery-card${animal.done ? ' dc-found' : ''}${animal.nearby && !animal.done ? ' dc-nearby' : ''}`}
                  onClick={() => { if (!animal.done && animal.nearby) startMission(animal); }}
                  style={{ animationDelay:`${index*0.08}s`, cursor: animal.done ? 'default' : animal.nearby ? 'pointer' : 'default' }}
                >
                  <div className="discovery-card-img" style={{ backgroundImage:`url(${animal.image})` }} />
                  <div className="discovery-card-overlay" />
                  <div className="discovery-card-body">
                    <h3 className="dc-name">{animal.name}</h3>
                    <p className="dc-scientific">{animal.scientificName}</p>
                    {animal.done ? (
                      <div className="dc-pill dc-pill-found">✓ Discovered</div>
                    ) : animal.nearby ? (
                      <div className="dc-pill dc-pill-nearby">▶ Begin Mission</div>
                    ) : animal.dist !== null ? (
                      <div className="dc-pill dc-pill-dist">⟳ {animal.dist}m away</div>
                    ) : (
                      <div className="dc-pill dc-pill-far">Get closer</div>
                    )}
                  </div>
                  {animal.nearby && !animal.done && <div className="dc-nearby-ring" />}
                </div>
              ))
            }
          </div>

          {totalDone > 0 && (
            <div style={{ padding:'0 1rem 3rem', maxWidth:'600px', margin:'0 auto' }}>
              <button className="zz-btn" onClick={completeSession}>
                {allDone ? 'View Your Night Journey' : `Finish Session (${totalDone}/${ZOOSNOOZ_ANIMALS.length} done)`}
              </button>
            </div>
          )}
        </div>

        {/* Badge popup overlay */}
        {zzBadgeAnimal && (() => {
          const { animal: ba, points: baPoints, quizCorrect: baQuiz, totalDone: baDone, runningTotal: baRunningTotal } = zzBadgeAnimal;
          const CONFETTI_COLOURS = ['#4A9E6B','#2E7D55','#A8C4B2','#00E63C','#FFD700','#F472B6','#38BDF8'];
          // ⚠⚠ THIS OVERLAY MUST NEVER TRAP A STUDENT. It was `align-items:center` with
          //    `overflow:hidden`, so a card taller than the screen was clipped at BOTH ends with
          //    no way to scroll. Measured at 390x640: the card was 858px tall and BOTH exits were
          //    off the bottom. Finishing an animal on a normal phone was a DEAD END - the only
          //    way out was reloading. ⚠️ There is only ONE exit now ("Continue Exploring"), so
          //    this screen must stay scrollable or that dead end comes straight back.
          //    `align-items:flex-start` + `margin:auto` on the card still centres it when it
          //    fits, but lets it scroll when it does not.
          // 🚫 Never put overflow:hidden back on this element.
          //
          // ⚠⚠ AND IT MUST BE `fixed`, NOT `absolute`. There is no positioned ancestor in this
          //    tree (the map wrapper is a plain `minHeight:100vh` div), so `absolute; inset:0`
          //    sized itself to the INITIAL CONTAINING BLOCK and anchored at the top of the
          //    DOCUMENT - viewport-sized, but scrolling with the page. The card fits on most
          //    phones, so the overlay has nothing to scroll, the drag went to the page instead,
          //    and the overlay slid up to reveal the map's animal cards underneath it. Cameron:
          //    "I can scroll down slightly and see the animals from the map screen". The star
          //    field 100 lines above was already `fixed` for the same reason.
          // 🚫 Do not change this back to absolute, and do not add a transform or filter to any
          //    ancestor - either would make this fixed element scroll again.
          return (
            <div style={{ position:'fixed', inset:0, zIndex:500, background:'linear-gradient(160deg,#020D06 0%,#040F08 55%,#071E14 100%)', display:'flex', alignItems:'flex-start', justifyContent:'center', padding:'1rem', overflowY:'auto', overscrollBehavior:'contain' }}>
              {/* Confetti */}
              <div style={{ position:'absolute', inset:0, pointerEvents:'none' }}>
                {[...Array(55)].map((_,i) => (
                  <div key={i} style={{ position:'absolute', left:`${(i*7.3+3)%100}%`, top:'-16px', width: i%4===0 ? `${5+i%4}px` : `${3+i%3}px`, height: i%4===0 ? `${5+i%4}px` : `${3+i%3}px`, borderRadius: i%3===0 ? '50%' : '2px', background: CONFETTI_COLOURS[i % CONFETTI_COLOURS.length], opacity: 0.75+(i%3)*0.08, animation:`fall ${2.2+i%3*0.7}s linear forwards`, animationDelay:`${(i*0.07)%1.4}s` }} />
                ))}
              </div>

              <div className="animate-scale-in" style={{ position:'relative', zIndex:10, background:'linear-gradient(160deg,rgba(20,10,50,0.98),rgba(10,5,30,0.99))', border:'1px solid rgba(46,125,85,0.45)', borderRadius:'24px', padding:'0.9rem 1rem 1rem', maxWidth:'420px', width:'100%', margin:'auto', textAlign:'center', boxShadow:'0 24px 64px rgba(0,0,0,0.7), 0 0 0 1px rgba(168,196,178,0.12)' }}>
                {/* Badge with glow */}
                <div style={{ position:'relative', width:'94px', height:'94px', margin:'0 auto 0.45rem' }}>
                  <div style={{ position:'absolute', inset:'-12px', borderRadius:'50%', background:'radial-gradient(circle, rgba(46,125,85,0.35) 0%, transparent 70%)' }} />
                  <div style={{ width:'100%', height:'100%', borderRadius:'50%', backgroundImage:`url(images/badge-${ba.id}.webp)`, backgroundSize:'contain', backgroundRepeat:'no-repeat', backgroundPosition:'center', filter:'drop-shadow(0 0 20px rgba(46,125,85,0.6))' }} />
                </div>

                <div style={{ fontSize:'0.6rem', fontWeight:800, color:'rgba(168,196,178,0.7)', textTransform:'uppercase', letterSpacing:'0.18em', marginBottom:'0.3rem' }}>Mission Complete</div>
                <h2 className="taronga-title" style={{ fontSize:'clamp(1.25rem,3.3vh,1.65rem)', color:'white', marginBottom:'0.15rem', letterSpacing:'0.05em' }}>{ba.name}</h2>
                <p style={{ color:'#4A9E6B', fontSize:'0.8rem', fontWeight:600, margin:'0 0 0.7rem' }}>{ba.scientificName}</p>

                {/* Points earned */}
                <div style={{ background:'linear-gradient(135deg,rgba(46,125,85,0.25),rgba(79,36,170,0.3))', border:'1px solid rgba(46,125,85,0.4)', borderRadius:'16px', padding:'0.55rem', marginBottom:'0.5rem' }}>
                  <div style={{ fontSize:'clamp(1.7rem,4vh,2.2rem)', fontWeight:900, color:'#A8C4B2', letterSpacing:'-0.02em', lineHeight:1 }}>+{baPoints}</div>
                  <div style={{ fontSize:'0.65rem', fontWeight:800, color:'rgba(168,196,178,0.6)', textTransform:'uppercase', letterSpacing:'0.12em', marginTop:'0.2rem' }}>Points Earned</div>
                  {baQuiz && <div style={{ fontSize:'0.72rem', color:'#4A9E6B', marginTop:'0.4rem' }}>+20 quiz bonus included</div>}
                </div>

                {/* Feedback */}
                {zzBadgeAnimal.observationScore && (() => {
                  const baObs = zzBadgeAnimal.observationScore;
                  const zzDomains = [{ key:'behaviour' }, { key:'detail' }, { key:'writing' }];
                  const zzMsgs = {
                    behaviour: { well:"You described exactly what the animal was doing, great watching!", next:"Watch closely and write down exactly what the animal is doing." },
                    detail:    { well:"You used great details and science words to back up your ideas!",   next:"Try explaining WHY the animal does that. What's the reason?" },
                    writing:   { well:"Your sentences were clear and easy to read!",                       next:"Start with a capital letter and finish with a full stop." },
                  };
                  const zzSorted    = [...zzDomains].sort((a, b) => (baObs[b.key] ?? 0) - (baObs[a.key] ?? 0));
                  const zzBestKey   = zzSorted[0]?.key;
                  const zzWorstKey  = zzSorted[zzSorted.length - 1]?.key;
                  const zzWellMsg   = zzBestKey
                    ? ((baObs[zzBestKey] ?? 0) >= 3 ? zzMsgs[zzBestKey]?.well : "You gave it a go! Try again with the next animal.")
                    : null;
                  const zzNextMsg   = zzWorstKey ? zzMsgs[zzWorstKey]?.next : null;
                  if (!zzWellMsg || !zzNextMsg) return null;
                  return (
                    <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0.4rem', marginBottom:'0.85rem' }}>
                      <div style={{ background:'rgba(74,222,128,0.07)', border:'1px solid rgba(74,222,128,0.2)', borderRadius:'12px', padding:'0.6rem 0.65rem', textAlign:'left' }}>
                        <div style={{ fontSize:'0.58rem', fontWeight:800, color:'#4ADE80', textTransform:'uppercase', letterSpacing:'0.08em', marginBottom:'0.35rem' }}>What you did well</div>
                        <p style={{ margin:0, fontSize:'0.7rem', color:'rgba(74,222,128,0.85)', lineHeight:1.4 }}>{zzWellMsg}</p>
                      </div>
                      <div style={{ background:'rgba(251,191,36,0.07)', border:'1px solid rgba(251,191,36,0.25)', borderRadius:'12px', padding:'0.6rem 0.65rem', textAlign:'left' }}>
                        <div style={{ fontSize:'0.58rem', fontWeight:800, color:'#FCD34D', textTransform:'uppercase', letterSpacing:'0.08em', marginBottom:'0.35rem' }}>Next time, try to...</div>
                        <p style={{ margin:0, fontSize:'0.7rem', color:'rgba(253,224,71,0.8)', lineHeight:1.4 }}>{zzNextMsg}</p>
                      </div>
                    </div>
                  );
                })()}

                {/* Writing score breakdown — replaced the Animals Done / Total Points pair on
                    2026-10-22. Those two numbers are both still on the collection screen's totals
                    strip; this is the only place a student is shown HOW their writing was marked,
                    which is what actually turns into their points.
                    ⚠️ The three domains are each out of 5 and sum to the 15 that becomes the
                       observation points (`(sum / 15) * 100`), so this breakdown and the "+N
                       Points Earned" figure above it are the same number shown two ways. If the
                       scorer's scale ever changes, SCORE_MAX changes with it.
                    ⚠️ Falls back to the old progress pair when there is no observationScore. That
                       should not happen (the written task is required) but a badge written by an
                       older build has no score, and a blank panel would read as a fault. */}
                {zzBadgeAnimal.observationScore ? (() => {
                  const SCORE_MAX = 5;
                  const obs = zzBadgeAnimal.observationScore;
                  const rows = [
                    { key:'behaviour', label:'What you saw' },
                    { key:'detail',    label:'Detail & reasons' },
                    { key:'writing',   label:'Writing' },
                  ];
                  return (
                    <div style={{ background:'rgba(255,255,255,0.04)', border:'1px solid rgba(255,255,255,0.08)', borderRadius:'14px', padding:'0.6rem 0.8rem', marginBottom:'0.6rem' }}>
                      <div style={{ fontSize:'0.58rem', fontWeight:800, color:'rgba(168,196,178,0.6)', textTransform:'uppercase', letterSpacing:'0.12em', marginBottom:'0.6rem', textAlign:'left' }}>How your writing scored</div>
                      {rows.map(({ key, label }) => {
                        const v = Math.max(0, Math.min(SCORE_MAX, obs[key] ?? 0));
                        // ⚠️ Amber, never red, below the threshold. ZooSnooz is deliberately the
                        //    gentlest mode and this lands at 9pm on a sleepover. 3+ is the same
                        //    "did well" threshold the feedback cards above use.
                        const col = v >= 3 ? '#4A9E6B' : '#FCD34D';
                        return (
                          <div key={key} style={{ display:'flex', alignItems:'center', gap:'0.6rem', marginBottom:'0.28rem' }}>
                            <div style={{ flex:'0 0 7.5rem', fontSize:'0.72rem', color:'rgba(255,255,255,0.65)', textAlign:'left', lineHeight:1.2 }}>{label}</div>
                            <div style={{ flex:1, height:'7px', borderRadius:'999px', background:'rgba(255,255,255,0.08)', overflow:'hidden' }}>
                              <div style={{ width:`${(v / SCORE_MAX) * 100}%`, height:'100%', borderRadius:'999px', background:col, transition:'width 0.5s ease' }} />
                            </div>
                            <div style={{ flex:'0 0 1.9rem', fontSize:'0.72rem', fontWeight:800, color:col, textAlign:'right', fontVariantNumeric:'tabular-nums' }}>{v}/{SCORE_MAX}</div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })() : (
                  <div style={{ background:'rgba(255,255,255,0.04)', border:'1px solid rgba(255,255,255,0.08)', borderRadius:'14px', padding:'0.5rem', marginBottom:'0.5rem', display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0.5rem' }}>
                    <div>
                      <div style={{ fontSize:'1.3rem', fontWeight:800, color:'white' }}>{baDone}/{ZOOSNOOZ_ANIMALS.length}</div>
                      <div style={{ fontSize:'0.62rem', color:'rgba(168,196,178,0.6)', textTransform:'uppercase', letterSpacing:'0.1em' }}>Animals Done</div>
                    </div>
                    <div>
                      <div style={{ fontSize:'1.3rem', fontWeight:800, color:'#A8C4B2' }}>{baRunningTotal}</div>
                      <div style={{ fontSize:'0.62rem', color:'rgba(168,196,178,0.6)', textTransform:'uppercase', letterSpacing:'0.1em' }}>Total Points</div>
                    </div>
                  </div>
                )}

                <button
                  onClick={() => setZzBadgeAnimal(null)}
                  style={{ width:'100%', padding:'0.9rem', background:'linear-gradient(135deg,#2E7D55,#4C1D95)', border:'none', borderRadius:'var(--t-r-pill)', color:'white', fontSize:'1rem', fontWeight:800, cursor:'pointer', textTransform:'uppercase', letterSpacing:'0.09em', boxShadow:'0 6px 20px rgba(46,125,85,0.5)', marginBottom:'0.45rem' }}>
                  {baDone === ZOOSNOOZ_ANIMALS.length ? '🌙 View Your Night Journey' : 'Continue Exploring →'}
                </button>
                {/* 🚫 THERE IS NO "GO HOME" HERE, DELIBERATELY (removed 2026-11-08). It called
                    `setSessionType('standard')`, which does not navigate home so much as drop
                    the student out of ZooSnooz altogether, mid-session, from a screen they reach
                    after EVERY animal. Cameron asked for it gone. A student who wants to stop
                    goes back to the map and uses Finish Session, which saves their work; this
                    button bypassed that. 🚫 Do not add a second exit to this screen. */}
              </div>
            </div>
          );
        })()}
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────
  // MISSION VIEW
  // ─────────────────────────────────────────────────────────────────────────
  const stageData = zzAnimal.byStage?.[classStage] || zzAnimal.byStage?.[5] || {};

  // ── Stage 2 plain language for the instrument readouts ──────────────────
  // ⚠️ The activity screens are written as scientific instruments, which is deliberate and
  //    worth keeping for Stages 3-5 — it is what makes ZooSnooz feel like real field science.
  //    But "understory", "detectable", "momentum" and "vocalisation" are secondary-school
  //    words, and none of this text had a per-stage version: a Year 3 read exactly what a
  //    Year 11 read.
  // ⚠️ ONLY the strings that say what to DO or what a RESULT MEANS are swapped. The instrument
  //    TITLES are left alone on purpose — a student can ignore a title and still do the
  //    activity, and the titles are where the atmosphere lives.
  // 🚫 Do not extend this into a general translation layer. If a whole screen needs different
  //    wording per stage, it belongs in byStage in zoosnoozAnimals.js like everything else.
  const ZZ_PLAIN_S2 = {
    // binturong — the readouts that tell a student how well hidden the animal is
    'Binturong well-camouflaged - dark fur matches this environment': 'Well hidden - its dark fur matches this dark place',
    'Partial camouflage - binturong detectable at close range': 'Half hidden - you could still spot it up close',
    'Binturong exposed - dark fur stands out against bright light': 'Easy to see - its dark fur stands out in the bright light',
    'CAMOUFLAGE EFFECTIVENESS': 'HOW WELL HIDDEN',
    'HABITAT ZONE': 'HOW DARK IT IS',
    'Partially visible': 'Half hidden',
    'DEEP CANOPY': 'VERY DARK', 'FOREST EDGE': 'DARK', 'UNDERSTORY': 'A BIT DARK',
    'CLEARING': 'BRIGHT', 'OPEN TERRAIN': 'VERY BRIGHT',
    // rhino
    'Press and drag to simulate movement': 'Press and drag to move',
    'FOOTFALLS': 'STEPS',
    // lion
    'Microphone unavailable - tap continue and observe quietly.': 'The microphone is not working - tap continue and just watch quietly.',
    // sun bear
    'Sketch claws, tongue, body shape, or food sources': 'Draw the claws, tongue or body shape',
  };
  const plain = (t) => (classStage <= 2 && ZZ_PLAIN_S2[t]) || t;
  const minWords  = getMinWords(classStage);
  const wordCount = obsText.trim().match(/\b\w+\b/g)?.length || 0;

  return (
    <div style={{ position:'fixed', inset:0, background:'var(--zz-bg)', display:'flex', flexDirection:'column', overflow:'hidden' }}>

      {/* Mission header */}
      <div style={{ borderBottom:'1px solid var(--zz-border)', flexShrink:0, background:'rgba(0,0,0,0.3)' }}>
      <div style={{ maxWidth:680, margin:'0 auto', padding:'0.65rem 1rem', display:'flex', alignItems:'center', gap:'0.75rem' }}>
        <button onClick={() => {
          if (zzPhase !== 'insight' && !window.confirm('Leave this mission? Your progress will be lost.')) return;
          setZzScreen('map');
        }} className="zz-btn-ghost" style={{ padding:'0.4rem 0.85rem', fontSize:'0.8rem' }}>← Map</button>
        <div style={{ flex:1, textAlign:'center' }}>
          <div style={{ color:'var(--zz-text)', fontWeight:700, fontSize:'0.95rem' }}>{zzAnimal.name}</div>
          <div style={{ color:'var(--zz-muted)', fontSize:'0.68rem', textTransform:'uppercase', letterSpacing:'0.1em' }}>
            {zzPhase === 'insight' ? 'Keeper Insight' : zzPhase === 'interaction' ? 'Sense & Observe' : zzPhase === 'mcq' ? 'Make Your Call' : zzPhase === 'observation' ? 'Record & Ask' : zzPhase === 'video' ? 'Night Vision' : 'Summary'}
          </div>
        </div>
        <div style={{ width:72, textAlign:'right', color:'var(--zz-muted)', fontSize:'0.75rem' }}>
          {['insight','interaction','mcq','observation','video','preview'].indexOf(zzPhase)+1}/6
        </div>
      </div>
      </div>

      {/* Phase content */}
      <div style={{ flex:1, overflowY:'auto', padding:'1.25rem' }}>
      <div style={{ maxWidth:'680px', margin:'0 auto', minHeight:'100%', display:'flex', flexDirection:'column', gap:'1rem' }}>

        {/* ── INSIGHT ─────────────────────────────────────────────────────── */}
        {zzPhase === 'insight' && (
          <div style={{ display:'flex', flexDirection:'column', gap:'0.75rem', flex:1 }}>
            {/* Photo and keeper insight in ONE block, the text sitting over the image.
                ⚠️ They used to be a 200px photo and a separate card beneath it — about 410px
                of a 700px phone before the mission brief and the button, so a student had to
                scroll the moment they tapped an animal. Cameron asked for the text to go in
                front of the photo to cut it down; this is that.
                ⚠️ minHeight, NOT height. The copy runs from 56 to 301 characters across the 25
                stage variants (the rhino's is the longest), so the block has to grow for the
                long ones rather than clip them. 🚫 Never give this a fixed height.
                ⚠️ The scrim is near-opaque at the bottom because this is reading text, not a
                caption — the old 0.3 gradient top is nowhere near enough contrast for a
                paragraph. The photo is atmosphere here; legibility wins.
                ⚠️ Still the BODY face, deliberately, unlike the mission brief below it. This
                carries the actual science and a display face makes it harder to read.
                ⚠️ `whiteSpace: pre-line` is load-bearing — the copy is authored with \n breaks
                per idea (see zoosnoozAnimals.js) and collapses into a block without it. */}
            <div style={{ position:'relative', minHeight:'230px', borderRadius:16, overflow:'hidden', border:'1px solid var(--zz-border)', display:'flex', flexDirection:'column', justifyContent:'flex-end' }}>
              <img src={zzAnimal.image} alt="" style={{ position:'absolute', inset:0, width:'100%', height:'100%', objectFit:'cover', objectPosition:'center top', filter:'brightness(0.5)', display:'block' }} />
              <div style={{ position:'absolute', inset:0, background:'linear-gradient(0deg,rgba(4,8,15,0.97) 0%,rgba(4,8,15,0.93) 42%,rgba(4,8,15,0.55) 72%,rgba(4,8,15,0.2) 100%)' }} />
              <div style={{ position:'relative', padding:'1rem 1.1rem 1.05rem' }}>
                <div style={{ fontSize:'0.58rem', color:'rgba(168,196,178,0.85)', textTransform:'uppercase', letterSpacing:'0.14em', fontWeight:800, marginBottom:'0.2rem' }}>Keeper Insight</div>
                <div style={{ fontSize:'1.05rem', fontWeight:700, color:'white', lineHeight:1.25 }}>{zzAnimal.name}</div>
                <div style={{ fontSize:'0.72rem', color:'rgba(168,196,178,0.7)', fontStyle:'italic', marginBottom:'0.55rem' }}>{zzAnimal.scientificName}</div>
                <p style={{ color:'var(--zz-text)', fontSize:'0.95rem', lineHeight:1.5, margin:0, whiteSpace:'pre-line' }}>
                  {stageData.keeperInsight || zzAnimal.keeperInsight}
                </p>
              </div>
            </div>
            <div style={{ background:'rgba(46,125,85,0.12)', border:'1.5px solid rgba(74,158,107,0.4)', borderRadius:'16px', padding:'1.5rem 1.25rem', textAlign:'center' }}>
              <div className="taronga-title" style={{ ...ZZ_KICKER, color:'rgba(168,196,178,0.85)', marginBottom:'0.6rem' }}>Your Mission</div>
              <p className="taronga-title" style={{ ...ZZ_MISSION, color:'white' }}>{zzAnimal.interaction.instruction}</p>
            </div>
            <button onClick={() => setZzPhase('interaction')} className="zz-btn">Begin Mission →</button>
          </div>
        )}

        {/* ── INTERACTION ──────────────────────────────────────────────────── */}
        {zzPhase === 'interaction' && (
          <div style={{ display:'flex', flexDirection:'column', gap:'0.75rem', flex:1 }}>

            {/* Tiger: Behaviour Analysis Tool */}
            {zzAnimal.id === 'tiger' && (() => {
              const activeSamples = tigerTimeline.filter(Boolean).length;
              const stillSamples  = tigerTimeline.filter(v => !v).length;
              const total         = activeSamples + stillSamples;
              const activePct     = total > 0 ? Math.round((activeSamples / total) * 100) : 0;
              const stillPct      = 100 - activePct;
              const activeSecs    = Math.round(activeSamples * 0.5);
              const stillSecs     = Math.round(stillSamples * 0.5);
              const done          = interDone;
              return (
                <div>
                  {/* Instrument panel */}
                  <div style={{ background:'rgba(0,0,0,0.6)', border:`1.5px solid ${done ? 'rgba(74,222,128,0.5)' : tigerStarted ? 'rgba(46,125,85,0.6)' : 'rgba(255,255,255,0.12)'}`, borderRadius:'16px', padding:'1.25rem', marginBottom:'1rem', fontFamily:'monospace', boxShadow: tigerStarted && !done ? '0 0 24px rgba(46,125,85,0.15)' : done ? '0 0 24px rgba(74,222,128,0.12)' : 'none' }}>
                    {/* Header row */}
                    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'1rem' }}>
                      <div style={{ display:'flex', alignItems:'center', gap:'0.6rem' }}>
                        <div style={{ width:'10px', height:'10px', borderRadius:'50%', flexShrink:0, background: done ? '#4ADE80' : tigerStarted ? '#4A9E6B' : 'rgba(255,255,255,0.2)', boxShadow: tigerStarted && !done ? '0 0 10px rgba(74,158,107,0.9)' : done ? '0 0 10px rgba(74,222,128,0.9)' : 'none', animation: tigerStarted && !done ? 'bflDot 1s ease-in-out infinite' : 'none' }} />
                        <div>
                          <div style={{ fontSize:'0.6rem', fontWeight:800, color:'rgba(168,196,178,0.8)', textTransform:'uppercase', letterSpacing:'0.16em', fontFamily:'DM Sans, sans-serif' }}>
                            {done ? 'Analysis Complete' : tigerStarted ? 'Recording…' : 'Behaviour Analysis Tool'}
                          </div>
                          <div style={{ fontSize:'0.55rem', color:'rgba(255,255,255,0.25)', fontFamily:'DM Sans, sans-serif', marginTop:'0.1rem' }}>Sumatran Tiger · Movement Tracker</div>
                        </div>
                      </div>
                      <div style={{ textAlign:'right' }}>
                        <div style={{ fontSize:'2.6rem', fontWeight:700, color: done ? '#4ADE80' : interTimer <= 10 ? '#FBBF24' : 'white', lineHeight:1, letterSpacing:'-0.04em', fontVariantNumeric:'tabular-nums' }}>
                          {done ? '✓' : String(interTimer).padStart(2,'0')}
                        </div>
                        {!done && <div style={{ fontSize:'0.5rem', color:'rgba(255,255,255,0.3)', textTransform:'uppercase', letterSpacing:'0.12em', fontFamily:'DM Sans, sans-serif' }}>seconds left</div>}
                      </div>
                    </div>
                    {/* Timeline grid - 60 cells */}
                    <div style={{ display:'grid', gridTemplateColumns:'repeat(30,1fr)', gap:'3px', marginBottom:'0.8rem' }}>
                      {[...Array(60)].map((_,i) => {
                        const recorded = i < tigerTimeline.length;
                        const active   = tigerTimeline[i] === true;
                        return (
                          <div key={i} style={{ height:'22px', borderRadius:'3px', transition:'background 0.15s',
                            background: recorded ? (active ? 'linear-gradient(180deg,#5DBF7F,#2E7D55)' : 'rgba(255,255,255,0.06)') : 'rgba(255,255,255,0.025)',
                            boxShadow: recorded && active ? '0 0 6px rgba(74,158,107,0.6)' : 'none'
                          }} />
                        );
                      })}
                    </div>
                    {/* Legend + axis */}
                    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'1rem' }}>
                      <div style={{ display:'flex', gap:'0.85rem', fontSize:'0.6rem', color:'rgba(255,255,255,0.4)', fontFamily:'DM Sans, sans-serif' }}>
                        <span style={{ display:'flex', alignItems:'center', gap:'0.3rem' }}><span style={{ display:'inline-block', width:'10px', height:'10px', borderRadius:'2px', background:'linear-gradient(180deg,#5DBF7F,#2E7D55)' }} />Active</span>
                        <span style={{ display:'flex', alignItems:'center', gap:'0.3rem' }}><span style={{ display:'inline-block', width:'10px', height:'10px', borderRadius:'2px', background:'rgba(255,255,255,0.06)' }} />Still</span>
                      </div>
                      <span style={{ fontSize:'0.55rem', color:'rgba(255,255,255,0.2)', fontFamily:'DM Sans, sans-serif' }}>0s ← -  -  -  -  -  - → 30s</span>
                    </div>
                    {/* Stat cards */}
                    <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0.65rem' }}>
                      <div style={{ background:'rgba(74,158,107,0.12)', border:'1px solid rgba(74,158,107,0.3)', borderRadius:'10px', padding:'0.7rem 0.85rem', textAlign:'center' }}>
                        <div style={{ fontSize:'1.9rem', fontWeight:700, color:'#4A9E6B', lineHeight:1, fontVariantNumeric:'tabular-nums' }}>{activePct}<span style={{ fontSize:'1rem' }}>%</span></div>
                        <div style={{ fontSize:'0.58rem', color:'rgba(168,196,178,0.65)', marginTop:'0.2rem', fontFamily:'DM Sans, sans-serif', textTransform:'uppercase', letterSpacing:'0.1em' }}>Active · {activeSecs}s</div>
                      </div>
                      <div style={{ background:'rgba(255,255,255,0.04)', border:'1px solid rgba(255,255,255,0.09)', borderRadius:'10px', padding:'0.7rem 0.85rem', textAlign:'center' }}>
                        <div style={{ fontSize:'1.9rem', fontWeight:700, color:'rgba(255,255,255,0.65)', lineHeight:1, fontVariantNumeric:'tabular-nums' }}>{stillPct}<span style={{ fontSize:'1rem' }}>%</span></div>
                        <div style={{ fontSize:'0.58rem', color:'rgba(255,255,255,0.3)', marginTop:'0.2rem', fontFamily:'DM Sans, sans-serif', textTransform:'uppercase', letterSpacing:'0.1em' }}>Still · {stillSecs}s</div>
                      </div>
                    </div>
                  </div>
                  {/* Hold button */}
                  {!done && (
                    <div style={{ display:'flex', flexDirection:'column', alignItems:'center', gap:'0.5rem', marginBottom:'0.75rem' }}>
                      <div style={{ fontSize:'0.62rem', color:'rgba(255,255,255,0.35)', fontFamily:'DM Sans, sans-serif', textTransform:'uppercase', letterSpacing:'0.12em' }}>
                        {!tigerStarted ? 'Hold the button while the tiger moves' : energyHeld ? 'Tracking movement…' : 'Release = still'}
                      </div>
                      <button
                        onPointerDown={() => { setEnergyHeld(true); heldRef.current = true; }}
                        onPointerUp={() => { setEnergyHeld(false); heldRef.current = false; }}
                        onPointerLeave={() => { setEnergyHeld(false); heldRef.current = false; }}
                        style={{
                          width:'140px', height:'140px', borderRadius:'50%',
                          border:'none', outline:'none', cursor:'pointer',
                          userSelect:'none', WebkitUserSelect:'none', position:'relative',
                          background: energyHeld
                            ? 'radial-gradient(circle at 40% 35%, #6FCF97, #2E7D55 60%, #1A5238)'
                            : 'radial-gradient(circle at 40% 35%, #3A6B4A, #1A3D28 60%, #0D2118)',
                          boxShadow: energyHeld
                            ? '0 2px 0 #0D2118, 0 0 0 6px rgba(74,158,107,0.25), 0 0 40px rgba(74,158,107,0.5), inset 0 1px 2px rgba(255,255,255,0.2)'
                            : '0 8px 0 #061009, 0 0 0 4px rgba(46,125,85,0.2), 0 16px 40px rgba(0,0,0,0.6), inset 0 1px 2px rgba(255,255,255,0.08)',
                          transform: energyHeld ? 'translateY(6px)' : 'translateY(0)',
                          transition:'all 0.1s ease',
                        }}>
                        <div style={{ display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', height:'100%', gap:'0.3rem', pointerEvents:'none' }}>
                          <div style={{ fontSize: energyHeld ? '1.6rem' : '1.4rem', lineHeight:1, transition:'font-size 0.1s' }}>{energyHeld ? '⬤' : '○'}</div>
                          <div style={{ fontSize:'0.6rem', fontWeight:800, color: energyHeld ? '#D4EDE0' : 'rgba(168,196,178,0.6)', textTransform:'uppercase', letterSpacing:'0.12em', fontFamily:'DM Sans, sans-serif', lineHeight:1.3 }}>
                            {energyHeld ? 'Active' : !tigerStarted ? 'Hold' : 'Still'}
                          </div>
                        </div>
                      </button>
                    </div>
                  )}
                  {/* Done banner */}
                  {done && (
                    <div style={{ background:'rgba(74,222,128,0.08)', border:'1px solid rgba(74,222,128,0.3)', borderRadius:'12px', padding:'0.9rem 1rem', marginBottom:'0.75rem', textAlign:'center' }}>
                      <p style={{ fontSize:'0.88rem', color:'#4ADE80', fontWeight:700, margin:'0 0 0.25rem' }}>✓ 30-second analysis complete</p>
                      <p style={{ fontSize:'0.75rem', color:'rgba(255,255,255,0.45)', margin:0 }}>Tiger was active {activePct}% of the time. Now interpret the data.</p>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Lion: Vocalisation Monitor */}
            {zzAnimal.id === 'lion' && (() => {
              const BARS = 20, maxVol = 100;
              const vol   = soundLevel;
              const peak  = lionPeak;
              const avg   = lionHistory.length > 0 ? Math.round(lionHistory.reduce((a,b)=>a+b,0)/lionHistory.length) : 0;
              const timer = interTimer;
              const done  = interDone;
              const filled = Math.round((vol/maxVol)*BARS);
              const volPct  = Math.min(100, vol);
              const peakPct = Math.min(100, peak);
              const avgPct  = Math.min(100, avg);
              const actLabel = volPct < 15 ? 'Silent' : volPct < 35 ? 'Low' : volPct < 60 ? 'Moderate' : 'High';
              const actColor = volPct < 15 ? 'rgba(255,255,255,0.3)' : volPct < 35 ? '#A8C4B2' : volPct < 60 ? '#4A9E6B' : '#4ADE80';
              return (
                <div>
                  <div style={{ background:'rgba(0,0,0,0.6)', border:`1.5px solid ${done?'rgba(74,222,128,0.5)':lionMonitoring?'rgba(46,125,85,0.6)':'rgba(255,255,255,0.12)'}`, borderRadius:'16px', padding:'1.25rem', marginBottom:'1rem', boxShadow: lionMonitoring&&!done?'0 0 24px rgba(46,125,85,0.12)':done?'0 0 24px rgba(74,222,128,0.1)':'none' }}>
                    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:'1rem' }}>
                      <div style={{ display:'flex', alignItems:'center', gap:'0.6rem' }}>
                        <div style={{ width:'10px', height:'10px', borderRadius:'50%', flexShrink:0, background:done?'#4ADE80':lionMonitoring?'#4A9E6B':'rgba(255,255,255,0.2)', boxShadow:lionMonitoring&&!done?'0 0 10px rgba(74,158,107,0.9)':done?'0 0 10px rgba(74,222,128,0.9)':'none', animation:lionMonitoring&&!done?'bflDot 1s ease-in-out infinite':'none' }} />
                        <div>
                          <div style={{ fontSize:'0.6rem', fontWeight:800, color:'rgba(168,196,178,0.8)', textTransform:'uppercase', letterSpacing:'0.16em', fontFamily:'DM Sans, sans-serif' }}>{done?'Recording Complete':lionMonitoring?'Listening…':'Lion Vocalisation Monitor'}</div>
                          <div style={{ fontSize:'0.55rem', color:'rgba(255,255,255,0.25)', fontFamily:'DM Sans, sans-serif', marginTop:'0.1rem' }}>African Lion · Audio Analysis</div>
                        </div>
                      </div>
                      <div style={{ textAlign:'right' }}>
                        <div style={{ fontSize:'2.6rem', fontWeight:700, color:done?'#4ADE80':timer<=10?'#FBBF24':'white', lineHeight:1, letterSpacing:'-0.04em', fontVariantNumeric:'tabular-nums', fontFamily:'monospace' }}>{done?'✓':String(timer).padStart(2,'0')}</div>
                        {!done && <div style={{ fontSize:'0.5rem', color:'rgba(255,255,255,0.3)', textTransform:'uppercase', letterSpacing:'0.12em', fontFamily:'DM Sans, sans-serif' }}>seconds left</div>}
                      </div>
                    </div>
                    <div style={{ display:'flex', gap:'4px', alignItems:'flex-end', height:'64px', marginBottom:'0.75rem' }}>
                      {[...Array(BARS)].map((_,i) => {
                        const active = i < filled;
                        const maxH = 20 + Math.round(Math.sin((i/BARS)*Math.PI)*36);
                        const h = active ? Math.max(8,maxH) : 6;
                        const color = active ? (i/BARS>0.8?'#F87171':i/BARS>0.55?'#FBBF24':'#4A9E6B') : 'rgba(255,255,255,0.06)';
                        return <div key={i} style={{ flex:1, borderRadius:'3px 3px 0 0', transition:'height 0.12s ease,background 0.12s ease', height:`${h}px`, background:color, boxShadow:active&&i/BARS>0.55?`0 0 6px ${color}88`:'none' }} />;
                      })}
                    </div>
                    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'0.85rem' }}>
                      <span style={{ fontSize:'0.72rem', fontWeight:700, color:actColor, fontFamily:'DM Sans, sans-serif', transition:'color 0.3s' }}>{lionMonitoring||done?actLabel:' - '}</span>
                      <span style={{ fontSize:'0.6rem', color:'rgba(255,255,255,0.25)', fontFamily:'DM Sans, sans-serif' }}>0 ·········· 30s</span>
                    </div>
                    <div style={{ display:'flex', gap:'2px', alignItems:'flex-end', height:'36px', marginBottom:'0.85rem', background:'rgba(0,0,0,0.3)', borderRadius:'6px', padding:'4px 6px', overflow:'hidden' }}>
                      {[...Array(60)].map((_,i) => {
                        const v = lionHistory[i];
                        const h = v!=null ? Math.max(3,Math.round((v/maxVol)*28)) : 2;
                        return <div key={i} style={{ flex:1, borderRadius:'1px', transition:'height 0.2s', height:`${h}px`, alignSelf:'flex-end', background:v!=null?(v/maxVol>0.6?'#FBBF24':'#4A9E6B'):'rgba(255,255,255,0.04)' }} />;
                      })}
                    </div>
                    <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:'0.5rem' }}>
                      {[['Live',`${volPct}%`,actColor],['Peak',`${peakPct}%`,'#FBBF24'],['Avg',`${avgPct}%`,'#A8C4B2']].map(([lbl,val,col]) => (
                        <div key={lbl} style={{ background:'rgba(255,255,255,0.04)', border:'1px solid rgba(255,255,255,0.07)', borderRadius:'8px', padding:'0.5rem 0.4rem', textAlign:'center' }}>
                          <div style={{ fontSize:'1.3rem', fontWeight:700, color:col, lineHeight:1, fontFamily:'monospace', fontVariantNumeric:'tabular-nums' }}>{val}</div>
                          <div style={{ fontSize:'0.55rem', color:'rgba(255,255,255,0.3)', marginTop:'0.15rem', fontFamily:'DM Sans, sans-serif', textTransform:'uppercase', letterSpacing:'0.1em' }}>{lbl}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                  {lionError && <div style={{ fontSize:'0.78rem', color:'#F87171', marginBottom:'0.75rem', textAlign:'center' }}>{plain('Microphone unavailable - tap continue and observe quietly.')}</div>}
                  {!lionMonitoring && !done && !lionError && (
                    <button className="zz-btn" style={{ marginBottom:'0.5rem', fontSize:'1rem', padding:'0.9rem' }} onClick={zzStartMic}>▶ Start 30-Second Recording</button>
                  )}
                  {done && (
                    <div style={{ background:'rgba(74,222,128,0.08)', border:'1px solid rgba(74,222,128,0.3)', borderRadius:'12px', padding:'0.9rem 1rem', marginBottom:'0.75rem', textAlign:'center' }}>
                      <p style={{ fontSize:'0.88rem', color:'#4ADE80', fontWeight:700, margin:'0 0 0.25rem' }}>✓ 30-second recording complete</p>
                      <p style={{ fontSize:'0.75rem', color:'rgba(255,255,255,0.45)', margin:0 }}>Peak audio: {peakPct}% · Average: {avgPct}%. Now interpret what you heard.</p>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Rhino: Structural Movement Tracker */}
            {zzAnimal.id === 'rhino' && (() => {
              const rs = rhinoStateRef.current;
              void rhinoTick;
              const rStarted   = rs?.started   || false;
              const rDone      = rs?.done      || false;
              const rTimer     = rs?.timerSecs ?? 20;
              const rDist      = rs?.totalDist || 0;
              const rMaxSpeed  = rs?.maxSpeed  || 0;
              const rFootfalls = rs?.footfalls || 0;
              const gait       = zzRhinoGait(rMaxSpeed);
              const speedLabel = rStarted ? gait.label : ' - ';
              const speedColor = gait.col;

              function drawFootprint(ctx, x, y, angle, sn) {
                ctx.save(); ctx.globalAlpha = 0.42+sn*0.25; ctx.fillStyle = '#1A5238';
                ctx.translate(x,y); ctx.rotate(angle);
                ctx.beginPath(); ctx.ellipse(0,0,10,14,0,0,Math.PI*2); ctx.fill();
                [[-7,-16],[0,-19],[7,-16]].forEach(([tx,ty]) => { ctx.beginPath(); ctx.ellipse(tx,ty,4,6,0,0,Math.PI*2); ctx.fill(); });
                ctx.restore();
              }

              function zzRhinoInitCanvas(canvas) {
                if (!canvas || canvas._zzRhinoInited) return;
                canvas._zzRhinoInited = true;
                const ctx = canvas.getContext('2d');
                function drawBg(withPrompt) {
                  ctx.fillStyle='#050D07'; ctx.fillRect(0,0,canvas.width,canvas.height);
                  ctx.strokeStyle='rgba(46,125,85,0.06)'; ctx.lineWidth=1;
                  for (let i=1;i<10;i++){const py=(i/10)*canvas.height;ctx.beginPath();ctx.moveTo(0,py);ctx.lineTo(canvas.width,py);ctx.stroke();}
                  for (let i=1;i<14;i++){const px=(i/14)*canvas.width;ctx.beginPath();ctx.moveTo(px,0);ctx.lineTo(px,canvas.height);ctx.stroke();}
                  if (withPrompt) {
                    ctx.fillStyle='rgba(168,196,178,0.32)'; ctx.font='bold 13px DM Sans,sans-serif'; ctx.textAlign='center';
                    ctx.fillText(plain('Press and drag to simulate movement'),canvas.width/2,canvas.height/2-10);
                    ctx.font='11px DM Sans,sans-serif'; ctx.fillStyle='rgba(168,196,178,0.18)';
                    ctx.fillText('Slow · Heavy · Powerful',canvas.width/2,canvas.height/2+12); ctx.textAlign='left';
                  }
                }
                drawBg(true);
                rhinoStateRef.current = { canvas, ctx, drawBg, started:false, done:false, lastX:null, lastY:null, lastAngle:0, totalDist:0, maxSpeed:0, footfalls:0, footfallAccum:0, lastMoveAt:0, lastVibrateAt:0, pathPoints:[], timerSecs:20, timerInterval:null };

                function getPos(e) { const r=canvas.getBoundingClientRect(),src=e.touches?e.touches[0]:e; return {x:(src.clientX-r.left)*(canvas.width/r.width),y:(src.clientY-r.top)*(canvas.height/r.height)}; }
                function startRhinoTimer() {
                  let elapsed=0;
                  const iv = setInterval(()=>{
                    elapsed+=250;
                    const r=rhinoStateRef.current; if(!r){clearInterval(iv);return;}
                    r.ctx.fillStyle='rgba(5,13,7,0.01)'; r.ctx.fillRect(0,0,canvas.width,canvas.height);
                    const secsLeft=Math.max(0,20-Math.floor(elapsed/1000));
                    r.timerSecs=secsLeft;
                    if(elapsed>=20000){clearInterval(iv);r.done=true;r.timerSecs=0;setInterDone(true);}
                    setRhinoTick(t=>t+1);
                  },250);
                  rhinoStateRef.current.timerInterval=iv;
                }
                function onMove(e) {
                  e.preventDefault();
                  const r=rhinoStateRef.current; if(!r||r.done)return;
                  const {x,y}=getPos(e); const now=Date.now();
                  if(!r.started){r.started=true;r.drawBg(false);startRhinoTimer();}
                  if(r.lastX!==null){
                    const dx=x-r.lastX,dy=y-r.lastY,dist=Math.sqrt(dx*dx+dy*dy);
                    if(dist<1)return;
                    const dt=Math.max(16,now-r.lastMoveAt),speed=dist/dt;
                    r.totalDist+=dist; if(speed>r.maxSpeed)r.maxSpeed=speed;
                    r.lastAngle=Math.atan2(dy,dx);
                    const sn=Math.min(1,speed/1.5);
                    const colR=Math.round(46+sn*(251-46)),colG=Math.round(158+sn*(191-158)),colB=Math.round(107+sn*(36-107));
                    const col=`rgb(${colR},${colG},${colB})`;
                    r.ctx.save(); r.ctx.strokeStyle=col; r.ctx.lineWidth=11+sn*9; r.ctx.lineCap='round';
                    r.ctx.shadowColor=col; r.ctx.shadowBlur=8+sn*28; r.ctx.globalAlpha=0.6+sn*0.4;
                    r.ctx.beginPath(); r.ctx.moveTo(r.lastX,r.lastY); r.ctx.lineTo(x,y); r.ctx.stroke(); r.ctx.restore();
                    r.ctx.save(); r.ctx.strokeStyle=`rgba(255,255,255,${0.05+sn*0.2})`; r.ctx.lineWidth=1.5; r.ctx.lineCap='round';
                    r.ctx.beginPath(); r.ctx.moveTo(r.lastX,r.lastY); r.ctx.lineTo(x,y); r.ctx.stroke(); r.ctx.restore();
                    r.footfallAccum+=dist;
                    if(r.footfallAccum>=90){
                      r.footfallAccum-=90; r.footfalls++;
                      drawFootprint(r.ctx,x,y,r.lastAngle+Math.PI/2,sn);
                      r.ctx.save(); r.ctx.strokeStyle=`rgba(${colR},${colG},${colB},0.28)`; r.ctx.lineWidth=1;
                      r.ctx.beginPath(); r.ctx.arc(x,y,28,0,Math.PI*2); r.ctx.stroke(); r.ctx.restore();
                      if(now-r.lastVibrateAt>380){r.lastVibrateAt=now;try{navigator.vibrate(sn>0.8?[12,6,12,6,12]:sn>0.45?[35]:[70]);}catch(ex){}}
                    }
                    if(r.pathPoints.length<180)r.pathPoints.push([Math.round(x),Math.round(y)]);
                  }
                  r.lastX=x; r.lastY=y; r.lastMoveAt=now;
                }
                function onStart(e){e.preventDefault();const r=rhinoStateRef.current;if(!r||r.done)return;r.lastX=null;r.lastY=null;onMove(e);}
                function onEnd(){const r=rhinoStateRef.current;if(r){r.lastX=null;r.lastY=null;}}
                canvas.addEventListener('touchstart',onStart,{passive:false});
                canvas.addEventListener('touchmove',onMove,{passive:false});
                canvas.addEventListener('touchend',onEnd);
                canvas.addEventListener('mousedown',onStart);
                canvas.addEventListener('mousemove',e=>{if(e.buttons===0)return;onMove(e);});
                canvas.addEventListener('mouseup',onEnd);
              }

              return (
                <div style={{ background:'rgba(0,0,0,0.5)', border:'1px solid rgba(46,125,85,0.35)', borderRadius:'16px', padding:'1rem', marginBottom:'1rem' }}>
                  <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:'0.7rem' }}>
                    <div>
                      <p style={{ fontSize:'0.58rem', fontWeight:700, color:'rgba(168,196,178,0.7)', textTransform:'uppercase', letterSpacing:'0.14em', margin:'0 0 0.1rem', fontFamily:'DM Sans, sans-serif' }}>Structural Movement Tracker</p>
                      <p style={{ fontSize:'0.7rem', color:'rgba(255,255,255,0.4)', margin:0, fontFamily:'DM Sans, sans-serif' }}>Greater One-Horned Rhino · Mass &amp; Momentum Analysis</p>
                    </div>
                    {rStarted && !rDone && (
                      <div style={{ textAlign:'right', flexShrink:0 }}>
                        <div style={{ fontSize:'1.8rem', fontWeight:800, color:rTimer<=5?'#F87171':'#4A9E6B', lineHeight:1, fontFamily:'monospace' }}>{rTimer}</div>
                        <div style={{ fontSize:'0.55rem', color:'rgba(255,255,255,0.28)', fontFamily:'DM Sans, sans-serif', letterSpacing:'0.08em' }}>SECONDS</div>
                      </div>
                    )}
                    {rDone && <div style={{ fontSize:'0.65rem', color:'#4ADE80', fontFamily:'DM Sans, sans-serif', fontWeight:700, flexShrink:0 }}>✓ Recorded</div>}
                  </div>
                  {rStarted && (
                    <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:'0.35rem', marginBottom:'0.65rem' }}>
                      {[{label:plain('FOOTFALLS'),val:rFootfalls,col:'#4A9E6B'},{label:'DISTANCE',val:`${Math.round(rDist/ZZ_RHINO_UNITS_PER_M)}m`,col:'#A8C4B2'},{label:'GAIT',val:speedLabel,col:speedColor}].map(s=>(
                        <div key={s.label} style={{ background:'rgba(0,0,0,0.45)', borderRadius:'8px', padding:'0.38rem 0.4rem', textAlign:'center' }}>
                          <div style={{ fontSize:'0.52rem', color:'rgba(168,196,178,0.45)', fontFamily:'DM Sans, sans-serif', letterSpacing:'0.1em', marginBottom:'0.1rem' }}>{s.label}</div>
                          <div style={{ fontSize:'0.9rem', fontWeight:800, color:s.col, fontFamily:'monospace', lineHeight:1.1 }}>{s.val}</div>
                        </div>
                      ))}
                    </div>
                  )}
                  {/* ⚠️ HEIGHT COMES FROM THE VIEWPORT, NOT THE CANVAS RATIO. With `width:100%`
                      and no CSS height, a 560x300 canvas renders 169px tall on a 390px phone and
                      the bottom half of the screen sat empty. The bitmap is now 560x620 and the
                      CSS height is viewport-relative, so the pad is the screen's main event and
                      grows on a bigger phone. The grid in drawBg and the pointer maths are both
                      proportional, so neither cares about the new shape.
                      🚫 Do not reintroduce a fixed aspect here — it is a drag surface, and a
                         bigger one is a better one. */}
                  <canvas ref={el => zzRhinoInitCanvas(el)} width={560} height={620}
                    style={{ borderRadius:'10px', width:'100%', height:'clamp(210px, 50vh, 440px)', display:'block', touchAction:'none', cursor:rDone?'default':'crosshair' }} />
                  {!rStarted && <p style={{ fontSize:'0.63rem', color:'rgba(168,196,178,0.35)', textAlign:'center', margin:'0.45rem 0 0', fontFamily:'DM Sans, sans-serif', fontStyle:'italic' }}>Drag your finger across the pad - slow and heavy, like a 2,700 kg rhino</p>}
                  {rDone && <p style={{ fontSize:'0.63rem', color:'rgba(74,158,107,0.65)', textAlign:'center', margin:'0.45rem 0 0', fontFamily:'DM Sans, sans-serif' }}>{rFootfalls} footfall{rFootfalls!==1?'s':''} recorded · Use your data to answer the next question</p>}
                </div>
              );
            })()}

            {/* Binturong: Canopy Night Vision Scanner */}
            {zzAnimal.id === 'binturong' && (() => {
              const habClass = plain(bintuBrightness<40?'DEEP CANOPY':bintuBrightness<85?'FOREST EDGE':bintuBrightness<130?'UNDERSTORY':bintuBrightness<190?'CLEARING':'OPEN TERRAIN');
              const habColor = bintuBrightness<40?'#4ADE80':bintuBrightness<85?'#4A9E6B':bintuBrightness<130?'#FBBF24':bintuBrightness<190?'#FB923C':'#F87171';
              const camColor = bintuCamIdx>70?'#4ADE80':bintuCamIdx>40?'#FBBF24':'#F87171';
              const camLabel = plain(bintuCamIdx>70?'Well hidden':bintuCamIdx>40?'Partially visible':'Exposed');
              return (
                <div style={{ background:'rgba(0,0,0,0.55)', border:'1px solid rgba(46,125,85,0.35)', borderRadius:'16px', overflow:'hidden', marginBottom:'1rem' }}>
                  <div style={{ background:'rgba(5,18,10,0.95)', padding:'0.6rem 0.85rem', display:'flex', justifyContent:'space-between', alignItems:'center', borderBottom:'1px solid rgba(46,125,85,0.18)' }}>
                    <div>
                      <p style={{ fontSize:'0.56rem', fontWeight:700, color:'rgba(168,196,178,0.65)', textTransform:'uppercase', letterSpacing:'0.14em', margin:'0 0 0.04rem', fontFamily:'DM Sans, sans-serif' }}>Canopy Night Vision Scanner</p>
                      <p style={{ fontSize:'0.67rem', color:'rgba(255,255,255,0.32)', margin:0, fontFamily:'DM Sans, sans-serif' }}>Binturong · Habitat Light &amp; Camouflage Analysis</p>
                    </div>
                    {bintuScanning && <div style={{ textAlign:'right', flexShrink:0 }}><div style={{ fontSize:'1.7rem', fontWeight:800, color:interTimer<=5?'#F87171':'#4A9E6B', lineHeight:1, fontFamily:'monospace' }}>{interTimer}</div><div style={{ fontSize:'0.5rem', color:'rgba(255,255,255,0.25)', fontFamily:'DM Sans, sans-serif', letterSpacing:'0.1em' }}>SCANNING</div></div>}
                    {bintuDone && <div style={{ fontSize:'0.65rem', color:'#4ADE80', fontWeight:700, fontFamily:'DM Sans, sans-serif' }}>✓ Scan Complete</div>}
                    {!bintuScanning && !bintuDone && !bintuError && <div style={{ fontSize:'0.6rem', color:'rgba(74,158,107,0.5)', fontFamily:'DM Sans, sans-serif', animation:'zzNvPulse 2s ease-in-out infinite' }}>READY</div>}
                  </div>
                  {/* ⚠️ Viewport-relative, not `aspect-ratio:16/9`. The fixed ratio pinned the
                      scanner to 196px on a 390px phone and left the bottom ~45% of the screen
                      empty. This is a camera viewfinder the student points at an enclosure in
                      the dark — bigger is strictly better. */}
                  <div style={{ position:'relative', background:'#020806', height:'clamp(220px, 50vh, 430px)', overflow:'hidden' }}>
                    <video ref={lightVidRef} autoPlay playsInline muted style={{ position:'absolute', inset:0, width:'100%', height:'100%', objectFit:'cover', filter:(bintuScanning||bintuDone)?'grayscale(100%) sepia(100%) hue-rotate(85deg) saturate(2.8) brightness(0.72)':'none', opacity:(bintuScanning||bintuDone)?1:0, transition:'opacity 0.6s' }} />
                    {!bintuScanning && !bintuDone && (
                      <div style={{ position:'absolute', inset:0, display:'flex', flexDirection:'column', justifyContent:'center', alignItems:'center', background:'radial-gradient(ellipse at 50% 40%,#0A2F1F 0%,#040C06 65%,#020806 100%)' }}>
                        <svg viewBox="0 0 260 140" style={{ width:'100%', maxWidth:'320px', opacity:0.9 }}>
                          <line x1="0" y1="50" x2="120" y2="65" stroke="rgba(46,125,85,0.15)" strokeWidth="6" strokeLinecap="round"/>
                          <line x1="260" y1="40" x2="130" y2="70" stroke="rgba(46,125,85,0.15)" strokeWidth="5" strokeLinecap="round"/>
                          <line x1="60" y1="0" x2="80" y2="55" stroke="rgba(46,125,85,0.1)" strokeWidth="8" strokeLinecap="round"/>
                          <line x1="190" y1="0" x2="170" y2="60" stroke="rgba(46,125,85,0.1)" strokeWidth="7" strokeLinecap="round"/>
                          <ellipse cx="40" cy="30" rx="30" ry="18" fill="rgba(26,82,56,0.25)"/>
                          <ellipse cx="220" cy="25" rx="28" ry="16" fill="rgba(26,82,56,0.2)"/>
                          <ellipse cx="130" cy="15" rx="35" ry="20" fill="rgba(26,82,56,0.18)"/>
                          <line x1="100" y1="60" x2="175" y2="60" stroke="rgba(46,125,85,0.3)" strokeWidth="5" strokeLinecap="round"/>
                          <path d="M168 60 Q185 55 185 70 Q185 82 172 82 Q162 82 162 72" fill="none" stroke="#0C2818" strokeWidth="7" strokeLinecap="round"/>
                          <ellipse cx="135" cy="78" rx="32" ry="13" fill="#0C2818"/>
                          <circle cx="105" cy="74" r="13" fill="#0C2818"/>
                          <ellipse cx="99" cy="63" rx="4" ry="5.5" fill="#0C2818"/>
                          <ellipse cx="111" cy="62" rx="4" ry="5.5" fill="#0C2818"/>
                          <circle cx="101" cy="74" r="2.8" fill="#4A9E6B" opacity="0.9"/>
                          <circle cx="110" cy="74" r="2.8" fill="#4A9E6B" opacity="0.9"/>
                          <circle cx="101" cy="74" r="1.2" fill="#A8C4B2"/>
                          <circle cx="110" cy="74" r="1.2" fill="#A8C4B2"/>
                          {[108,118,128,138,148].map(x=><line key={x} x1={x} y1="61" x2={x-2} y2="56" stroke="#0C2818" strokeWidth="2.5" strokeLinecap="round"/>)}
                          <circle cx="130" cy="78" r="38" fill="none" stroke="rgba(74,158,107,0.22)" strokeWidth="1" strokeDasharray="4 3"/>
                          <line x1="130" y1="35" x2="130" y2="48" stroke="rgba(74,158,107,0.3)" strokeWidth="1"/>
                          <line x1="130" y1="108" x2="130" y2="121" stroke="rgba(74,158,107,0.3)" strokeWidth="1"/>
                          <line x1="87" y1="78" x2="100" y2="78" stroke="rgba(74,158,107,0.3)" strokeWidth="1"/>
                          <line x1="160" y1="78" x2="173" y2="78" stroke="rgba(74,158,107,0.3)" strokeWidth="1"/>
                          <text x="130" y="132" textAnchor="middle" fill="rgba(168,196,178,0.35)" fontSize="9" fontFamily="DM Sans, sans-serif">scanning environment</text>
                        </svg>
                        {bintuError && <p style={{ fontSize:'0.72rem', color:'#F87171', margin:'-0.5rem 0 0', fontFamily:'DM Sans, sans-serif', textAlign:'center' }}>Camera access denied - check permissions</p>}
                      </div>
                    )}
                    {(bintuScanning||bintuDone) && <div style={{ position:'absolute', inset:0, pointerEvents:'none', backgroundImage:'linear-gradient(rgba(74,158,107,0.07) 1px,transparent 1px),linear-gradient(90deg,rgba(74,158,107,0.07) 1px,transparent 1px)', backgroundSize:'28px 28px' }} />}
                    {bintuScanning && <div style={{ position:'absolute', left:0, right:0, height:'2px', background:'linear-gradient(90deg,transparent 0%,rgba(74,158,107,0.9) 30%,rgba(168,196,178,0.95) 50%,rgba(74,158,107,0.9) 70%,transparent 100%)', animation:'zzScanLine 2.4s linear infinite', boxShadow:'0 0 8px rgba(74,158,107,0.6)' }} />}
                    {(bintuScanning||bintuDone) && (
                      <div style={{ position:'absolute', inset:0, pointerEvents:'none' }}>
                        {[['8px','8px',null,null],['8px',null,'8px',null],[null,'8px',null,'8px'],[null,null,'8px','8px']].map(([t,l,b,r],i)=>(
                          <div key={i} style={{ position:'absolute', top:t,left:l,bottom:b,right:r, width:'18px', height:'18px', borderTop:t==='8px'?'1.5px solid rgba(74,158,107,0.7)':undefined, borderBottom:b==='8px'?'1.5px solid rgba(74,158,107,0.7)':undefined, borderLeft:l==='8px'?'1.5px solid rgba(74,158,107,0.7)':undefined, borderRight:r==='8px'?'1.5px solid rgba(74,158,107,0.7)':undefined }} />
                        ))}
                        <div style={{ position:'absolute', inset:0, display:'flex', justifyContent:'center', alignItems:'center' }}>
                          <div style={{ position:'relative', width:'44px', height:'44px' }}>
                            <div style={{ position:'absolute', inset:0, border:'1px solid rgba(74,158,107,0.35)', borderRadius:'50%' }} />
                            <div style={{ position:'absolute', top:'50%', left:'50%', transform:'translate(-50%,-50%)', width:'1px', height:'24px', background:'rgba(74,158,107,0.35)' }} />
                            <div style={{ position:'absolute', top:'50%', left:'50%', transform:'translate(-50%,-50%)', width:'24px', height:'1px', background:'rgba(74,158,107,0.35)' }} />
                          </div>
                        </div>
                      </div>
                    )}
                    {bintuScanning && (
                      <div style={{ position:'absolute', bottom:'8px', left:'8px', right:'8px', display:'flex', gap:'5px', pointerEvents:'none' }}>
                        <div style={{ flex:1, background:'rgba(0,0,0,0.75)', backdropFilter:'blur(6px)', borderRadius:'7px', padding:'0.28rem 0.5rem', border:'1px solid rgba(74,158,107,0.2)' }}>
                          <div style={{ fontSize:'0.45rem', color:'rgba(168,196,178,0.45)', letterSpacing:'0.12em', fontFamily:'DM Sans, sans-serif' }}>{plain('HABITAT ZONE')}</div>
                          <div style={{ fontSize:'0.68rem', fontWeight:800, color:habColor, fontFamily:'monospace', lineHeight:1.25 }}>{habClass}</div>
                        </div>
                        <div style={{ background:'rgba(0,0,0,0.75)', backdropFilter:'blur(6px)', borderRadius:'7px', padding:'0.28rem 0.55rem', border:'1px solid rgba(74,158,107,0.2)' }}>
                          <div style={{ fontSize:'0.45rem', color:'rgba(168,196,178,0.45)', letterSpacing:'0.12em', fontFamily:'DM Sans, sans-serif' }}>CAMOUFLAGE</div>
                          <div style={{ fontSize:'0.68rem', fontWeight:800, color:camColor, fontFamily:'monospace', lineHeight:1.25 }}>{bintuCamIdx}%</div>
                        </div>
                        <div style={{ background:'rgba(0,0,0,0.75)', backdropFilter:'blur(6px)', borderRadius:'7px', padding:'0.28rem 0.55rem', border:'1px solid rgba(74,158,107,0.2)', display:'flex', alignItems:'center', gap:'0.3rem' }}>
                          <svg viewBox="0 0 30 18" width="30" height="18">
                            <ellipse cx="15" cy="11" rx="11" ry="5" fill={`rgba(12,40,24,${0.15+(bintuCamIdx/100)*0.85})`}/>
                            <circle cx="8" cy="10" r="5" fill={`rgba(12,40,24,${0.15+(bintuCamIdx/100)*0.85})`}/>
                            <circle cx="7" cy="9.5" r="1.4" fill={`rgba(74,158,107,${0.4+(bintuCamIdx/100)*0.6})`}/>
                            <circle cx="11" cy="9.5" r="1.4" fill={`rgba(74,158,107,${0.4+(bintuCamIdx/100)*0.6})`}/>
                          </svg>
                          <div style={{ fontSize:'0.45rem', color:camColor, fontFamily:'DM Sans, sans-serif', lineHeight:1.2 }}>{camLabel}</div>
                        </div>
                      </div>
                    )}
                  </div>
                  <div style={{ padding:'0.75rem 0.9rem' }}>
                    {!bintuScanning && !bintuDone && <button className="zz-btn" style={{ width:'100%' }} onClick={zzBintuStart}>Activate Night Scanner →</button>}
                    {bintuScanning && (
                      <div>
                        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'0.35rem' }}>
                          <span style={{ fontSize:'0.58rem', color:'rgba(168,196,178,0.5)', fontFamily:'DM Sans, sans-serif', letterSpacing:'0.1em' }}>{plain('CAMOUFLAGE EFFECTIVENESS')}</span>
                          <span style={{ fontSize:'0.62rem', color:camColor, fontFamily:'monospace', fontWeight:700 }}>{bintuCamIdx}%</span>
                        </div>
                        <div style={{ height:'7px', borderRadius:'999px', background:'rgba(255,255,255,0.07)', overflow:'hidden', marginBottom:'0.45rem' }}>
                          <div style={{ height:'100%', width:`${bintuCamIdx}%`, background:bintuCamIdx>70?'linear-gradient(90deg,#2E7D55,#4ADE80)':bintuCamIdx>40?'linear-gradient(90deg,#B45309,#FBBF24)':'linear-gradient(90deg,#991B1B,#F87171)', borderRadius:'999px', transition:'width 0.4s ease' }} />
                        </div>
                        <p style={{ fontSize:'0.6rem', color:'rgba(255,255,255,0.28)', margin:0, fontFamily:'DM Sans, sans-serif', fontStyle:'italic' }}>{plain(bintuCamIdx>70?'Binturong well-camouflaged - dark fur matches this environment':bintuCamIdx>40?'Partial camouflage - binturong detectable at close range':'Binturong exposed - dark fur stands out against bright light')}</p>
                      </div>
                    )}
                    {bintuDone && <p style={{ fontSize:'0.63rem', color:'rgba(74,158,107,0.65)', fontFamily:'DM Sans, sans-serif', textAlign:'center', margin:0 }}>Habitat scan complete · {bintuReadings.length} light readings captured · Analyse your results below</p>}
                  </div>
                </div>
              );
            })()}

            {/* Sun Bear: Foraging Adaptation Field Sketch */}
            {zzAnimal.id === 'sun-bear' && (() => {
              const COLORS = [{id:'green',hex:'#4A9E6B',label:'Body / Claws'},{id:'amber',hex:'#FBBF24',label:'Tongue / Food'},{id:'white',hex:'rgba(255,255,255,0.85)',label:'Notes'}];
              const LABELS = ['CLAWS','TONGUE','CHEST PATCH','FOOD SOURCE','BODY','ARMS','LEGS','HEAD'];

              function zzInitSunCanvas(canvas) {
                if (!canvas || canvas._zzSunInited) return;
                canvas._zzSunInited = true;
                const ctx = canvas.getContext('2d');
                function drawGrid() {
                  ctx.strokeStyle='rgba(74,158,107,0.08)'; ctx.lineWidth=0.5;
                  for(let x=40;x<canvas.width;x+=40){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,canvas.height);ctx.stroke();}
                  for(let y=40;y<canvas.height;y+=40){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(canvas.width,y);ctx.stroke();}
                  ctx.font='10px DM Sans, sans-serif'; ctx.fillStyle='rgba(74,158,107,0.18)';
                  ctx.fillText('SUN BEAR · FORAGING ANALYSIS',10,canvas.height-10);
                }
                drawGrid();
                let drawing=false;
                function getPos(e){const r=canvas.getBoundingClientRect(),src=e.touches?e.touches[0]:e;return{x:(src.clientX-r.left)*(canvas.width/r.width),y:(src.clientY-r.top)*(canvas.height/r.height)};}
                function start(e){
                  e.preventDefault();
                  if(!sbLabelRef.current){canvas.style.outline='2px solid rgba(251,191,36,0.7)';setTimeout(()=>{canvas.style.outline='';},600);return;}
                  drawing=true;
                  const p=getPos(e);
                  ctx.strokeStyle=sbColorRef.current; ctx.lineWidth=sbSizeRef.current; ctx.lineCap='round'; ctx.lineJoin='round';
                  ctx.beginPath(); ctx.moveTo(p.x,p.y);
                  ctx.save(); ctx.font='bold 9px DM Sans, sans-serif'; ctx.fillStyle=sbColorRef.current;
                  ctx.fillText('▶ '+sbLabelRef.current,p.x+6,p.y-6); ctx.restore();
                  setHasDrawn(true);
                }
                function move(e){e.preventDefault();if(!drawing)return;const p=getPos(e);ctx.strokeStyle=sbColorRef.current;ctx.lineWidth=sbSizeRef.current;ctx.lineTo(p.x,p.y);ctx.stroke();}
                function end(){drawing=false;}
                canvas.addEventListener('mousedown',start); canvas.addEventListener('mousemove',move); canvas.addEventListener('mouseup',end);
                canvas.addEventListener('touchstart',start,{passive:false}); canvas.addEventListener('touchmove',move,{passive:false}); canvas.addEventListener('touchend',end);
              }

              function zzSunClear() {
                if(!sketchRef.current)return;
                const ctx=sketchRef.current.getContext('2d');
                ctx.clearRect(0,0,sketchRef.current.width,sketchRef.current.height);
                ctx.strokeStyle='rgba(74,158,107,0.08)'; ctx.lineWidth=0.5;
                for(let x=40;x<sketchRef.current.width;x+=40){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,sketchRef.current.height);ctx.stroke();}
                for(let y=40;y<sketchRef.current.height;y+=40){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(sketchRef.current.width,y);ctx.stroke();}
                ctx.font='10px DM Sans, sans-serif'; ctx.fillStyle='rgba(74,158,107,0.18)';
                ctx.fillText('SUN BEAR · FORAGING ANALYSIS',10,sketchRef.current.height-10);
                sketchRef.current._zzSunInited=true;
                setHasDrawn(false);
              }

              return (
                <div style={{ background:'rgba(0,0,0,0.45)', border:'1px solid rgba(46,125,85,0.35)', borderRadius:'16px', padding:'1rem', marginBottom:'1rem' }}>
                  <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'0.75rem' }}>
                    <div>
                      <p style={{ fontSize:'0.58rem', fontWeight:700, color:'rgba(168,196,178,0.7)', textTransform:'uppercase', letterSpacing:'0.14em', margin:'0 0 0.1rem', fontFamily:'DM Sans, sans-serif' }}>Foraging Adaptation Field Sketch</p>
                      <p style={{ fontSize:'0.7rem', color:'rgba(255,255,255,0.45)', margin:0, fontFamily:'DM Sans, sans-serif' }}>{plain('Sketch claws, tongue, body shape, or food sources')}</p>
                    </div>
                    {hasDrawn && <button onClick={zzSunClear} style={{ fontSize:'0.65rem', color:'rgba(168,196,178,0.55)', background:'rgba(255,255,255,0.06)', border:'1px solid rgba(255,255,255,0.1)', borderRadius:'6px', padding:'0.25rem 0.55rem', cursor:'pointer', fontFamily:'DM Sans, sans-serif' }}>Clear</button>}
                  </div>
                  <p style={{ fontSize:'0.68rem', color:sbLabel?'rgba(74,158,107,0.7)':'rgba(251,191,36,0.85)', fontFamily:'DM Sans, sans-serif', margin:'0 0 0.5rem', fontWeight:600 }}>
                    {sbLabel?'✓ Label selected - draw on the canvas':'↓ Select a label below, then draw on the canvas'}
                  </p>
                  <div style={{ display:'flex', gap:'0.35rem', flexWrap:'wrap', marginBottom:'0.65rem' }}>
                    {LABELS.map(lbl=>(
                      <button key={lbl} onClick={()=>{const next=sbLabel===lbl?null:lbl;sbLabelRef.current=next;setSbLabel(next);}}
                        style={{ fontSize:'0.6rem', fontWeight:700, letterSpacing:'0.08em', padding:'0.22rem 0.5rem', borderRadius:'999px', cursor:'pointer', fontFamily:'DM Sans, sans-serif', border:sbLabel===lbl?'1px solid #4A9E6B':'1px solid rgba(255,255,255,0.12)', background:sbLabel===lbl?'rgba(74,158,107,0.2)':'rgba(255,255,255,0.04)', color:sbLabel===lbl?'#4A9E6B':'rgba(255,255,255,0.45)' }}>
                        {lbl}
                      </button>
                    ))}
                  </div>
                  <canvas ref={el=>{sketchRef.current=el;if(el){el._sbColor=sbColor;el._sbSize=sbSize;el._sbLabel=sbLabel;}zzInitSunCanvas(el);}}
                    width={560} height={340}
                    style={{ borderRadius:'10px', background:'rgba(4,10,7,0.85)', touchAction:'none', width:'100%', cursor:sbLabel?'crosshair':'not-allowed', display:'block', transition:'outline 0.2s' }} />
                  <div style={{ display:'flex', alignItems:'center', gap:'0.75rem', marginTop:'0.65rem', flexWrap:'wrap' }}>
                    <span style={{ fontSize:'0.6rem', color:'rgba(255,255,255,0.35)', fontFamily:'DM Sans, sans-serif' }}>COLOUR</span>
                    {COLORS.map(c=>(
                      <button key={c.id} title={c.label} onClick={()=>{sbColorRef.current=c.hex;setSbColor(c.hex);}}
                        style={{ width:'22px', height:'22px', borderRadius:'50%', border:sbColor===c.hex?'2px solid white':'2px solid transparent', background:c.hex, cursor:'pointer', flexShrink:0 }} />
                    ))}
                    <span style={{ fontSize:'0.6rem', color:'rgba(255,255,255,0.35)', fontFamily:'DM Sans, sans-serif', marginLeft:'0.25rem' }}>SIZE</span>
                    {[2,4,7].map(s=>(
                      <button key={s} onClick={()=>{sbSizeRef.current=s;setSbSize(s);}}
                        style={{ width:`${s*3+10}px`, height:`${s*3+10}px`, borderRadius:'50%', border:sbSize===s?'2px solid white':'1.5px solid rgba(255,255,255,0.2)', background:'rgba(255,255,255,0.15)', cursor:'pointer', flexShrink:0 }} />
                    ))}
                    <span style={{ marginLeft:'auto', fontSize:'0.65rem', color:hasDrawn?'#4A9E6B':'rgba(255,255,255,0.25)', fontFamily:'DM Sans, sans-serif' }}>{hasDrawn?'Sketch recorded ✓':'Draw on the canvas above'}</span>
                  </div>
                </div>
              );
            })()}

            {/* Next button - locked until timed analysis done for tiger/lion/rhino/binturong */}
            {/* ⚠️⚠️ STICKY, AND THAT IS THE WHOLE POINT. This button does not exist until the
                activity finishes, so it APPEARS below the fold — the instruments are tall (the
                rhino drag pad alone is up to 50vh) and the content grows at the exact moment the
                button is created. Cameron on the rhino: "once complete I have to scroll down (i
                didn't know and i know kids will get lost with it)". A student who cannot see a
                button that was not there a second ago has no reason to look for it.
                `marginTop:auto` puts it at the foot of the column when the content is short;
                `position:sticky, bottom:0` keeps it on screen when the content is tall. The
                scrim is needed because the instrument scrolls underneath it.
                ⚠️ This is the shared button for ALL FIVE animals, so it fixes tiger, lion and
                binturong too — they have the same tall-instrument-then-button shape.
                🚫 Do not "fix" this by auto-advancing to the MCQ instead. The done state carries
                   the student's own numbers ("N footfalls recorded - use your data to answer the
                   next question") and skipping past it throws away the link between the activity
                   and the question it exists to set up. */}
            {/* ⚠️ The condition wraps the STICKY DIV, not just the button. Inside it, the wrapper
                would still render its padding and scrim as a stray strip at the foot of every
                unfinished activity. */}
            {(['tiger','lion','rhino','binturong'].includes(zzAnimal.id) ? interDone : true) && (
              <div style={{ marginTop:'auto', position:'sticky', bottom:0, zIndex:20, paddingTop:'1rem', paddingBottom:'0.25rem', background:'linear-gradient(to bottom, rgba(11,15,20,0) 0%, rgba(11,15,20,0.88) 45%, var(--zz-bg) 100%)' }}>
              <button
                onClick={() => setZzPhase('mcq')}
                disabled={zzAnimal.id === 'sun-bear' ? !hasDrawn : false}
                className="zz-btn"
                style={{ opacity: zzAnimal.id === 'sun-bear' && !hasDrawn ? 0.4 : 1 }}
              >
                {zzAnimal.id === 'tiger'     ? 'Interpret the Data →'
                  : zzAnimal.id === 'lion'      ? 'Analyse the Recording →'
                  : zzAnimal.id === 'rhino'     ? 'Analyse Structure →'
                  : zzAnimal.id === 'binturong' ? 'Analyse Environment →'
                  : zzAnimal.id === 'sun-bear'  ? (hasDrawn ? 'Analyse Adaptations →' : 'Draw something to continue')
                  : 'Continue →'}
              </button>
              </div>
            )}
          </div>
        )}

        {/* ── MCQ ─────────────────────────────────────────────────────────── */}
        {zzPhase === 'mcq' && (() => {
          const q       = stageData.question || zzAnimal.question;
          const opts    = stageData.options   || zzAnimal.options;
          const correct = stageData.correct   ?? zzAnimal.correct;
          const activeSamples = tigerTimeline.filter(Boolean).length;
          const stillSamples  = tigerTimeline.filter(v => !v).length;
          const tlTotal       = activeSamples + stillSamples;
          const activePct     = tlTotal > 0 ? Math.round((activeSamples / tlTotal) * 100) : 0;
          const stillPct      = 100 - activePct;
          return (
            <div style={{ display:'flex', flexDirection:'column', gap:'0.75rem', flex:1 }}>

              {/* Tiger - recording data summary */}
              {zzAnimal.id === 'tiger' && (
                <div style={{ background:'rgba(0,0,0,0.45)', border:'1px solid rgba(46,125,85,0.35)', borderRadius:'14px', padding:'0.75rem', fontFamily:'monospace' }}>
                  <p style={{ fontSize:'0.6rem', fontWeight:700, color:'rgba(168,196,178,0.7)', textTransform:'uppercase', letterSpacing:'0.14em', margin:'0 0 0.6rem', fontFamily:'DM Sans, sans-serif' }}>Your 30-second recording</p>
                  <div style={{ display:'grid', gridTemplateColumns:'repeat(30,1fr)', gap:'2px', marginBottom:'0.6rem' }}>
                    {[...Array(60)].map((_,i) => (
                      <div key={i} style={{ height:'16px', borderRadius:'2px',
                        background: i < tigerTimeline.length ? (tigerTimeline[i] ? '#4A9E6B' : 'rgba(255,255,255,0.07)') : 'rgba(255,255,255,0.03)',
                        boxShadow: i < tigerTimeline.length && tigerTimeline[i] ? '0 0 3px rgba(74,158,107,0.4)' : 'none'
                      }} />
                    ))}
                  </div>
                  <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0.5rem', marginBottom:'0.4rem' }}>
                    <div>
                      <div style={{ fontSize:'0.6rem', color:'#4A9E6B', fontFamily:'DM Sans, sans-serif', marginBottom:'0.2rem' }}>Active {activePct}%</div>
                      <div style={{ height:'8px', borderRadius:'999px', background:'rgba(255,255,255,0.06)', overflow:'hidden' }}>
                        <div style={{ height:'100%', width:`${activePct}%`, background:'linear-gradient(90deg,#2E7D55,#4A9E6B)', borderRadius:'999px' }} />
                      </div>
                    </div>
                    <div>
                      <div style={{ fontSize:'0.6rem', color:'rgba(255,255,255,0.4)', fontFamily:'DM Sans, sans-serif', marginBottom:'0.2rem' }}>Still {stillPct}%</div>
                      <div style={{ height:'8px', borderRadius:'999px', background:'rgba(255,255,255,0.06)', overflow:'hidden' }}>
                        <div style={{ height:'100%', width:`${stillPct}%`, background:'rgba(255,255,255,0.18)', borderRadius:'999px' }} />
                      </div>
                    </div>
                  </div>
                  <p style={{ fontSize:'0.65rem', color:'rgba(255,255,255,0.35)', margin:0, fontFamily:'DM Sans, sans-serif', fontStyle:'italic' }}>Use this data to answer the question below.</p>
                </div>
              )}

              {/* Lion - audio recording summary */}
              {zzAnimal.id === 'lion' && (() => {
                const maxVol = 100;
                const peakPct = Math.min(100, lionPeak);
                const avgPct  = lionHistory.length > 0 ? Math.min(100, Math.round(lionHistory.reduce((a,b)=>a+b,0)/lionHistory.length)) : 0;
                return (
                  <div style={{ background:'rgba(0,0,0,0.45)', border:'1px solid rgba(46,125,85,0.35)', borderRadius:'14px', padding:'0.75rem', marginBottom:'0' }}>
                    <p style={{ fontSize:'0.6rem', fontWeight:700, color:'rgba(168,196,178,0.7)', textTransform:'uppercase', letterSpacing:'0.14em', margin:'0 0 0.6rem', fontFamily:'DM Sans, sans-serif' }}>Your 30-second recording</p>
                    <div style={{ display:'flex', gap:'2px', alignItems:'flex-end', height:'48px', background:'rgba(0,0,0,0.35)', borderRadius:'6px', padding:'4px 6px', marginBottom:'0.75rem' }}>
                      {[...Array(60)].map((_,i) => {
                        const v = lionHistory[i];
                        const h = v!=null ? Math.max(3,Math.round((v/maxVol)*40)) : 2;
                        return <div key={i} style={{ flex:1, borderRadius:'1px', alignSelf:'flex-end', height:`${h}px`, background:v!=null?(v/maxVol>0.6?'#FBBF24':'#4A9E6B'):'rgba(255,255,255,0.04)' }} />;
                      })}
                    </div>
                    <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0.5rem', marginBottom:'0.4rem' }}>
                      <div><div style={{ fontSize:'0.6rem', color:'#FBBF24', fontFamily:'DM Sans, sans-serif', marginBottom:'0.2rem' }}>Peak {peakPct}%</div><div style={{ height:'8px', borderRadius:'999px', background:'rgba(255,255,255,0.06)', overflow:'hidden' }}><div style={{ height:'100%', width:`${peakPct}%`, background:'linear-gradient(90deg,#4A9E6B,#FBBF24)', borderRadius:'999px' }} /></div></div>
                      <div><div style={{ fontSize:'0.6rem', color:'#A8C4B2', fontFamily:'DM Sans, sans-serif', marginBottom:'0.2rem' }}>Average {avgPct}%</div><div style={{ height:'8px', borderRadius:'999px', background:'rgba(255,255,255,0.06)', overflow:'hidden' }}><div style={{ height:'100%', width:`${avgPct}%`, background:'rgba(168,196,178,0.5)', borderRadius:'999px' }} /></div></div>
                    </div>
                    <p style={{ fontSize:'0.65rem', color:'rgba(255,255,255,0.35)', margin:0, fontFamily:'DM Sans, sans-serif', fontStyle:'italic' }}>Use this sound data to answer the question below.</p>
                  </div>
                );
              })()}

              {/* Binturong - habitat scan results */}
              {zzAnimal.id === 'binturong' && bintuDone && (() => {
                const avgB     = bintuReadings.length > 0 ? Math.round(bintuReadings.reduce((a,b)=>a+b,0)/bintuReadings.length) : bintuBrightness;
                const avgCamIdx = Math.max(0, 100 - Math.round((avgB/255)*100));
                const camColor  = avgCamIdx>70?'#4ADE80':avgCamIdx>40?'#FBBF24':'#F87171';
                const habLabel  = avgB<40?'DEEP CANOPY':avgB<85?'FOREST EDGE':avgB<130?'UNDERSTORY':avgB<190?'CLEARING':'OPEN TERRAIN';
                const habColor  = avgB<40?'#4ADE80':avgB<85?'#4A9E6B':avgB<130?'#FBBF24':avgB<190?'#FB923C':'#F87171';
                const maxH = 36;
                return (
                  <div style={{ background:'rgba(0,0,0,0.45)', border:'1px solid rgba(46,125,85,0.35)', borderRadius:'14px', padding:'0.75rem', marginBottom:'0' }}>
                    <p style={{ fontSize:'0.6rem', fontWeight:700, color:'rgba(168,196,178,0.7)', textTransform:'uppercase', letterSpacing:'0.14em', margin:'0 0 0.65rem', fontFamily:'DM Sans, sans-serif' }}>Your Habitat Scan Results</p>
                    {bintuReadings.length > 1 && (
                      <div style={{ background:'rgba(5,13,7,0.9)', borderRadius:'8px', padding:'6px 8px', marginBottom:'0.65rem' }}>
                        <div style={{ fontSize:'0.48rem', color:'rgba(168,196,178,0.4)', letterSpacing:'0.1em', fontFamily:'DM Sans, sans-serif', marginBottom:'4px' }}>LIGHT LEVEL OVER 20 SECONDS</div>
                        <div style={{ display:'flex', gap:'2px', alignItems:'flex-end', height:`${maxH}px` }}>
                          {bintuReadings.map((v,i)=>{const h=Math.max(2,Math.round((v/255)*maxH));const bPct=v/255;const col=bPct<0.16?'#4ADE80':bPct<0.33?'#4A9E6B':bPct<0.51?'#FBBF24':bPct<0.75?'#FB923C':'#F87171';return <div key={i} style={{ flex:1, borderRadius:'1px 1px 0 0', height:`${h}px`, background:col, alignSelf:'flex-end', opacity:0.8 }} />;} )}
                        </div>
                        <div style={{ display:'flex', justifyContent:'space-between', marginTop:'3px' }}>
                          <span style={{ fontSize:'0.42rem', color:'rgba(168,196,178,0.3)', fontFamily:'DM Sans, sans-serif' }}>0s</span>
                          <span style={{ fontSize:'0.42rem', color:'rgba(168,196,178,0.3)', fontFamily:'DM Sans, sans-serif' }}>20s</span>
                        </div>
                      </div>
                    )}
                    <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:'0.4rem', marginBottom:'0.5rem' }}>
                      {[{label:plain('HABITAT ZONE'),val:habLabel,col:habColor,small:true},{label:'AVG CAMOUFLAGE',val:`${avgCamIdx}%`,col:camColor},{label:'LIGHT RANGE',val:`${Math.round((bintuMin/255)*100)}–${Math.round((bintuPeak/255)*100)}%`,col:'#A8C4B2'}].map(s=>(
                        <div key={s.label} style={{ background:'rgba(0,0,0,0.4)', borderRadius:'7px', padding:'0.35rem 0.4rem', textAlign:'center' }}>
                          <div style={{ fontSize:'0.48rem', color:'rgba(168,196,178,0.45)', fontFamily:'DM Sans, sans-serif', letterSpacing:'0.08em' }}>{s.label}</div>
                          <div style={{ fontSize:s.small?'0.62rem':'0.88rem', fontWeight:800, color:s.col, fontFamily:'monospace', lineHeight:1.2 }}>{s.val}</div>
                        </div>
                      ))}
                    </div>
                    <div style={{ position:'relative', height:'14px', borderRadius:'999px', overflow:'hidden', marginBottom:'0.35rem', background:'linear-gradient(90deg,#4ADE80 0%,#FBBF24 50%,#F87171 100%)' }}>
                      <div style={{ position:'absolute', top:0, bottom:0, left:`${Math.round((avgB/255)*100)}%`, width:'3px', background:'white', borderRadius:'2px', boxShadow:'0 0 6px rgba(255,255,255,0.8)', transform:'translateX(-50%)' }} />
                    </div>
                    <div style={{ display:'flex', justifyContent:'space-between', marginBottom:'0.45rem' }}>
                      <span style={{ fontSize:'0.48rem', color:'rgba(168,196,178,0.35)', fontFamily:'DM Sans, sans-serif' }}>Deep Canopy (ideal)</span>
                      <span style={{ fontSize:'0.48rem', color:'rgba(168,196,178,0.35)', fontFamily:'DM Sans, sans-serif' }}>Open Terrain (exposed)</span>
                    </div>
                    <p style={{ fontSize:'0.65rem', color:'rgba(255,255,255,0.28)', margin:0, fontFamily:'DM Sans, sans-serif', fontStyle:'italic' }}>Use your scan data to answer the question below.</p>
                  </div>
                );
              })()}

              {/* Rhino - movement path + stats */}
              {zzAnimal.id === 'rhino' && (() => {
                const rs = rhinoStateRef.current;
                const pts = rs?.pathPoints || [];
                const rFootfalls = rs?.footfalls || 0;
                const rMaxSpeed  = rs?.maxSpeed  || 0;
                const rDist      = rs?.totalDist || 0;
                const gait       = zzRhinoGait(rMaxSpeed);
                const speedLabel = gait.label;
                const speedColor = gait.col;
                let svgPath=''; let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
                pts.forEach(([px,py])=>{if(px<minX)minX=px;if(px>maxX)maxX=px;if(py<minY)minY=py;if(py>maxY)maxY=py;});
                const SW=240,SH=72;
                if(pts.length>1){const rangeX=Math.max(1,maxX-minX),rangeY=Math.max(1,maxY-minY);const scale=Math.min((SW-16)/rangeX,(SH-12)/rangeY);const ox=(SW-rangeX*scale)/2-minX*scale,oy=(SH-rangeY*scale)/2-minY*scale;svgPath=pts.map(([px,py],i)=>`${i===0?'M':'L'}${(px*scale+ox).toFixed(1)},${(py*scale+oy).toFixed(1)}`).join(' ');}
                return (
                  <div style={{ background:'rgba(0,0,0,0.45)', border:'1px solid rgba(46,125,85,0.35)', borderRadius:'14px', padding:'0.75rem', marginBottom:'0' }}>
                    <p style={{ fontSize:'0.6rem', fontWeight:700, color:'rgba(168,196,178,0.7)', textTransform:'uppercase', letterSpacing:'0.14em', margin:'0 0 0.65rem', fontFamily:'DM Sans, sans-serif' }}>Your Movement Recording</p>
                    {svgPath && (
                      <div style={{ background:'rgba(5,13,7,0.9)', borderRadius:'8px', marginBottom:'0.65rem', overflow:'hidden' }}>
                        <svg width="100%" viewBox={`0 0 ${SW} ${SH}`} style={{ display:'block' }}>
                          <path d={svgPath} fill="none" stroke="#4A9E6B" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" opacity="0.85"/>
                          <path d={svgPath} fill="none" stroke="rgba(74,158,107,0.25)" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round"/>
                        </svg>
                      </div>
                    )}
                    <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:'0.4rem', marginBottom:'0.5rem' }}>
                      {[{label:plain('FOOTFALLS'),val:rFootfalls,col:'#4A9E6B'},{label:'DISTANCE',val:`${Math.round(rDist/ZZ_RHINO_UNITS_PER_M)}m`,col:'#A8C4B2'},{label:'PEAK GAIT',val:speedLabel,col:speedColor}].map(s=>(
                        <div key={s.label} style={{ background:'rgba(0,0,0,0.4)', borderRadius:'7px', padding:'0.35rem 0.4rem', textAlign:'center' }}>
                          <div style={{ fontSize:'0.52rem', color:'rgba(168,196,178,0.45)', fontFamily:'DM Sans, sans-serif', letterSpacing:'0.1em' }}>{s.label}</div>
                          <div style={{ fontSize:'0.9rem', fontWeight:800, color:s.col, fontFamily:'monospace' }}>{s.val}</div>
                        </div>
                      ))}
                    </div>
                    <p style={{ fontSize:'0.65rem', color:'rgba(255,255,255,0.3)', margin:0, fontFamily:'DM Sans, sans-serif', fontStyle:'italic' }}>Use your movement data to answer the question below.</p>
                  </div>
                );
              })()}

              {/* Sun Bear - field sketch preview */}
              {zzAnimal.id === 'sun-bear' && hasDrawn && (() => {
                let dataUrl = null;
                try { dataUrl = sketchRef.current?.toDataURL('image/png'); } catch(e) {}
                return (
                  <div style={{ background:'rgba(0,0,0,0.45)', border:'1px solid rgba(46,125,85,0.35)', borderRadius:'14px', padding:'0.75rem', marginBottom:'0' }}>
                    <p style={{ fontSize:'0.6rem', fontWeight:700, color:'rgba(168,196,178,0.7)', textTransform:'uppercase', letterSpacing:'0.14em', margin:'0 0 0.6rem', fontFamily:'DM Sans, sans-serif' }}>Your Foraging Adaptation Sketch</p>
                    {dataUrl && <img src={dataUrl} alt="Your sketch" style={{ width:'100%', borderRadius:'8px', background:'rgba(4,10,7,0.85)', display:'block', marginBottom:'0.5rem' }} />}
                    <p style={{ fontSize:'0.65rem', color:'rgba(255,255,255,0.35)', margin:0, fontFamily:'DM Sans, sans-serif', fontStyle:'italic' }}>Use what you sketched to answer the question below.</p>
                  </div>
                );
              })()}

              {/* ⚠️ The 140px animal photo that sat here is gone, at Cameron's request. This
                  phase overflowed a 390x700 phone by 201px — the worst of the six — which put
                  the answer options below the fold. The photo was decorative: the student has
                  just spent 30 seconds watching the live animal, and the recording recap
                  directly above is what the question actually asks them to read.
                  🚫 Do not add an image back here without re-measuring. */}
              {/* Question + options */}
              <div className="zz-card">
                <div style={{ color:'var(--zz-gold)', fontSize:'0.7rem', fontWeight:700, textTransform:'uppercase', letterSpacing:'0.1em', marginBottom:'0.5rem' }}>Make Your Call</div>
                {/* ⚠️ No "your first answer counts" caption here — tried on 2026-10-22 and
                    removed the same day at Cameron's call: it adds pressure at 9pm on a sleepover,
                    and ZooSnooz is deliberately the gentlest of the modes. The instant lock stays
                    unannounced. 🚫 Don't reintroduce it as a "helpful hint". */}
                <p style={{ color:'var(--zz-text)', fontSize:'0.95rem', lineHeight:1.45, margin:'0 0 0.7rem', fontWeight:600 }}>{q}</p>
                <div style={{ display:'flex', flexDirection:'column', gap:'0.45rem' }}>
                  {opts.map((opt, i) => {
                    let bg = 'rgba(255,255,255,0.06)', border = 'rgba(255,255,255,0.14)';
                    if (mcqRevealed) {
                      if (i === correct) { bg = 'rgba(74,222,128,0.15)'; border = '#4ADE80'; }
                      else if (i === mcqAnswer && i !== correct) { bg = 'rgba(239,68,68,0.15)'; border = '#EF4444'; }
                    } else if (i === mcqAnswer) { bg = 'rgba(255,255,255,0.12)'; border = 'rgba(255,255,255,0.4)'; }
                    return (
                      <button key={i} onClick={() => {
                        if (mcqRevealed || mcqShowResult) return;
                        // ⚠️⚠️ RECORD THE FIRST ATTEMPT ONCE, EVER — and never overwrite it.
                        //
                        // This used to read `if (mcqAnswer === null) setMcqFirstOk(...)`, which
                        // looks equivalent and is not. The "give it another go" button resets
                        // `mcqAnswer` to null, so the guard RE-OPENED and the next tap overwrote
                        // the mark. A student who answered wrong, retried and got it right was
                        // recorded as correct on the first attempt and given the full 20 points.
                        // The field is called `correctOnFirstAttempt` and it feeds the staff
                        // portal's "Quiz First Try" figure, so that number was wrong too.
                        //
                        // 🚫 Never guard this on a piece of UI state that something else resets.
                        //    Guard on the recorded value itself, the way StudentContext does
                        //    (`if (prev[questionIndex] !== undefined) return prev`).
                        // ⚠️ `mcqFirstOk` is reset to null per ANIMAL (see the phase reset above).
                        //    That is the only reset it should ever get.
                        setMcqFirstOk(prev => (prev === null ? i === correct : prev));
                        setMcqAnswer(i);
                        // Tapping IS the answer — there is no separate confirm step. The old
                        // "Check Answer" button implied the choice was still changeable, but the
                        // mark had already been taken on the first tap, so it was offering a
                        // take-back that did not exist.
                        setMcqShowResult(true);
                      }}
                      style={{ background:bg, border:`1.5px solid ${border}`, borderRadius:10, padding:'0.6rem 0.8rem', color:'var(--zz-text)', fontSize:'0.86rem', textAlign:'left', cursor: mcqRevealed ? 'default' : 'pointer', transition:'all 0.15s', lineHeight:1.4, width:'100%' }}>
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>

              {mcqRevealed && (
                <button onClick={() => setZzPhase('observation')} className="zz-btn">Continue →</button>
              )}

              {/* Full-screen result overlay */}
              {mcqShowResult && mcqAnswer !== null && (() => {
                const isRight = mcqAnswer === correct;
                return (
                  <div style={{ position:'fixed', inset:0, zIndex:500, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', padding:'2rem', textAlign:'center', background: isRight ? 'linear-gradient(135deg,#053318 0%,#0A2E1A 100%)' : 'linear-gradient(135deg,#3B0A0A 0%,#1F0505 100%)' }}>
                    <div style={{ fontSize:'4.5rem', marginBottom:'0.6rem' }}>{isRight ? '✓' : '✗'}</div>
                    <h2 style={{ fontSize:'2.4rem', fontWeight:800, color: isRight ? '#4ADE80' : '#F87171', marginBottom:'0.5rem', lineHeight:1.1 }}>
                      {isRight ? 'Correct!' : 'Not Quite'}
                    </h2>
                    {isRight ? (
                      <p style={{ color:'rgba(168,196,178,0.92)', fontSize:'clamp(1.1rem, 5vw, 1.4rem)', lineHeight:1.5, maxWidth:'360px', marginBottom:'2rem' }}>
                        {/* ⚠️ Stage first, then the shared text. `fact` and
                            `filmingGuidance` were the only student-facing strings read
                            straight off the animal with no per-stage override, so a Stage 2
                            rewrite would have reached Stage 5 as well. Every other string
                            here already resolves through byStage. */}
                        {stageData.fact || zzAnimal.fact}
                      </p>
                    ) : (
                      <p style={{ color:'rgba(255,255,255,0.55)', fontSize:'0.92rem', lineHeight:1.7, maxWidth:'320px', marginBottom:'2rem' }}>
                        Review your observations and give it another go.
                      </p>
                    )}
                    {isRight ? (
                      <button
                        onClick={() => { setMcqShowResult(false); setMcqRevealed(true); setZzPhase('observation'); }}
                        className="zz-btn">
                        Continue →
                      </button>
                    ) : (
                      <button
                        onClick={() => { setMcqShowResult(false); setMcqAnswer(null); }}
                        style={{ background:'rgba(248,113,113,0.12)', border:'1.5px solid rgba(248,113,113,0.4)', color:'#F87171', borderRadius:'var(--t-r-pill)', padding:'0.85rem 2.5rem', fontSize:'1rem', fontWeight:700, cursor:'pointer', letterSpacing:'0.04em' }}>
                        Try Again
                      </button>
                    )}
                  </div>
                );
              })()}
            </div>
          );
        })()}

        {/* ── OBSERVATION ──────────────────────────────────────────────────── */}
        {zzPhase === 'observation' && (
          <div style={{ display:'flex', flexDirection:'column', gap:'0.75rem', flex:1 }}>
            {!obsOpen ? (
              /* Countdown - full-width centred, matches live site */
              /* ⚠️ A DIAL, not a number over a hairline. Cameron, 2026-11-03: "make the timer
                 bigger and cooler". It is also the same shape as Evolve's 60-second watch dial,
                 which students meet five times in that mode — one idea, learned once.
                 ⚠️ The ring is an SVG circle with a dash offset, rotated -90deg so it empties
                 from 12 o'clock. `pathLength={1}` normalises the dash maths to fractions, so the
                 radius can change without touching any of the numbers. 🚫 Do not hardcode the
                 circumference; that is what pathLength exists to avoid.
                 ⚠️ `transition` is 1s linear to match the 1s tick, so it sweeps smoothly rather
                 than stepping. */
              <div style={{ textAlign:'center', padding:'1.75rem 1rem 1.5rem', display:'flex', flexDirection:'column', alignItems:'center' }}>
                <div style={{ position:'relative', width:'min(62vw, 230px)', aspectRatio:'1', marginBottom:'1.5rem' }}>
                  <svg viewBox="0 0 100 100" style={{ position:'absolute', inset:0, width:'100%', height:'100%', transform:'rotate(-90deg)', overflow:'visible' }}>
                    <circle cx="50" cy="50" r="44" fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="6" />
                    <circle cx="50" cy="50" r="44" fill="none" stroke="url(#zzDial)" strokeWidth="6"
                      strokeLinecap="round" pathLength={1}
                      strokeDasharray="1 1" strokeDashoffset={1 - (obsLock / 20)}
                      style={{ transition:'stroke-dashoffset 1s linear', filter:'drop-shadow(0 0 7px rgba(74,158,107,0.75))' }} />
                    <defs>
                      <linearGradient id="zzDial" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#2E7D55" />
                        <stop offset="60%" stopColor="#4A9E6B" />
                        <stop offset="100%" stopColor="#A8C4B2" />
                      </linearGradient>
                    </defs>
                  </svg>
                  <div style={{ position:'absolute', inset:0, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', gap:'0.1rem' }}>
                    <div style={{ fontSize:'clamp(3.2rem, 17vw, 4.6rem)', fontWeight:800, color:'white', lineHeight:0.95, fontVariantNumeric:'tabular-nums', textShadow:'0 0 26px rgba(74,158,107,0.55)' }}>{obsLock}</div>
                    <div style={{ fontSize:'0.55rem', fontWeight:800, letterSpacing:'0.22em', textTransform:'uppercase', color:'rgba(168,196,178,0.6)' }}>seconds</div>
                  </div>
                </div>
                <div style={{ fontSize:'0.85rem', color:'var(--zz-muted)', lineHeight:1.7, marginBottom:'1.5rem', maxWidth:'34ch' }}>
                  Observe carefully before recording your thoughts.<br/>Watch the {zzAnimal.name} - don't write yet.
                </div>
                <button
                  onClick={() => setObsOpen(true)}
                  className="zz-btn-ghost"
                  style={{ fontSize:'0.78rem', padding:'0.5rem 1.25rem' }}>
                  Skip timer
                </button>
              </div>
            ) : (() => {
                const keeperQ  = stageData.keeperQ || zzAnimal.keeperPrompts?.[0] || 'What does this animal need to survive at night?';
                const obsPrompt = stageData.observationPrompt || zzAnimal.observationPrompt;
                // ⚠️⚠️ THIS SCAFFOLD AND THE PROMPT ARE ONE INSTRUCTION IN TWO FILES. The prompts
                //    in data/zoosnoozAnimals.js ask for an OBSERVATION at every stage (2026-11-19,
                //    students' own feedback). This used to ask for reasoning — "Why does this
                //    happen?", "This is significant because…" — so a student reading both was
                //    being told to do two different things at once.
                // 🚫 Do not put explanation back here on its own. The reasoning is the MCQ's job;
                //    the writing is what they can see. The scorer agrees: it rewards behaviour
                //    verbs and concrete features, not causal language.
                const tip = classStage <= 2
                  ? { header:'Start with:', points:[], starters:['I saw…','I can see…'] }
                  : classStage === 3
                  ? { header:'A good response includes:', points:['What the animal is doing','One part of its body you can see','Where it is'], starters:['I noticed…','It is…'] }
                  : classStage === 5
                  ? { header:'✓ Stage 5 - Observe closely:', points:['What the animal is doing right now','The features and movements you can see','The conditions around it - light, sound, surface'], starters:['I observed that…','At the moment I watched…','Around it I could see…'] }
                  : { header:'✓ A strong response includes:', points:['What it is doing right now','A body part or feature you can see','Where it is, or what is around it'], starters:['I observed that…','I could see…'] };
                // ⚠️ ONE SHORT PLACEHOLDER, every stage. There were three, and the Stage 3-4 one
                //    ran to four lines inside the box — it restated the prompt that is already
                //    on screen directly above, so the same instruction was being read twice and
                //    the box looked full before a student had typed anything.
                //    The scaffolding it carried (sentence starters, what to include) is not lost:
                //    it lives in "Need a hint?", which is stage-aware already.
                //    🚫 Do not put the task back in here. A placeholder is a label, not a brief.
                return (
                  <>
                    {/* The task, in one card instead of two stacked boxes.
                        ⚠️ These are two halves of the same instruction — what to write about, and
                        what to ask the keeper — and as separate bordered panels they read as two
                        unrelated demands and cost a whole block of height on a phone.
                        ⚠️ The prompt stays in the display face: see ZZ_INSTRUCTION at the top of
                        this file before changing the type. */}
                    <div className="zz-card">
                      <p className="taronga-title" style={{ ...ZZ_INSTRUCTION, color:'var(--zz-text)' }}>{obsPrompt}</p>
                      <div style={{ marginTop:'0.8rem', paddingTop:'0.75rem', borderTop:'1px solid rgba(74,158,107,0.28)' }}>
                        <p style={{ fontSize:'0.56rem', fontWeight:800, color:'rgba(168,196,178,0.8)', textTransform:'uppercase', letterSpacing:'0.16em', margin:'0 0 0.3rem' }}>Ask a Taronga keeper</p>
                        <p style={{ fontSize:'0.9rem', fontStyle:'italic', color:'white', lineHeight:1.45, margin:0 }}>"{keeperQ}"</p>
                      </div>
                    </div>

                    {/* Hint toggle */}
                    <div>
                      <button
                        onClick={() => setHintsOpen(o => !o)}
                        style={{ width:'100%', display:'flex', justifyContent:'space-between', alignItems:'center', background:'rgba(46,125,85,0.1)', border:'1px solid rgba(74,158,107,0.3)', borderRadius: hintsOpen ? '10px 10px 0 0' : '10px', padding:'0.65rem 1rem', cursor:'pointer', color:'#4A9E6B', fontWeight:700, fontSize:'0.82rem', textAlign:'left' }}>
                        <span>Need a hint?</span>
                        <span style={{ fontSize:'0.7rem', opacity:0.7 }}>{hintsOpen ? '▲' : '▼'}</span>
                      </button>
                      {/* ⚠️ The panel below is capped and scrolls inside itself. Opening it used
                          to push the page 190px over, taking the textarea and the word count off
                          screen at the exact moment a student wants the hint AND somewhere to
                          type. 🚫 Do not remove the cap to "show the whole hint" — that is the bug. */}
                      {hintsOpen && (
                        <div style={{ background:'rgba(46,125,85,0.07)', border:'1px solid rgba(74,158,107,0.3)', borderTop:'none', borderRadius:'0 0 10px 10px', padding:'0.7rem 0.9rem', maxHeight:'28vh', overflowY:'auto', overscrollBehavior:'contain' }}>
                          {tip.points && tip.points.length > 0 && (
                            <>
                              <p style={{ fontSize:'0.65rem', fontWeight:700, color:'#4A9E6B', textTransform:'uppercase', letterSpacing:'0.08em', margin:'0 0 0.35rem' }}>Your response should include:</p>
                              <ul style={{ margin:'0 0 0.65rem', paddingLeft:'1.1rem', fontSize:'0.8rem', color:'rgba(255,255,255,0.6)', lineHeight:1.8 }}>
                                {tip.points.map((pt, i) => <li key={i}>{pt}</li>)}
                              </ul>
                            </>
                          )}
                          <p style={{ fontSize:'0.65rem', fontWeight:700, color:'#4A9E6B', textTransform:'uppercase', letterSpacing:'0.08em', margin:'0 0 0.25rem' }}>Sentence starters:</p>
                          {tip.starters.map((s, i) => (
                            <p key={i} style={{ fontSize:'0.78rem', fontStyle:'italic', color:'rgba(255,255,255,0.55)', margin:'0.1rem 0' }}>"{s}"</p>
                          ))}
                          <p style={{ fontSize:'0.7rem', color:'rgba(255,255,255,0.4)', margin:'0.5rem 0 0' }}>Using scientific language scores higher.</p>
                        </div>
                      )}
                    </div>

                    {/* Textarea */}
                    <textarea
                      value={obsText}
                      onChange={e => setObsText(e.target.value)}
                      placeholder="Write what you saw…"
                      rows={5}
                      style={{ width:'100%', boxSizing:'border-box', background:'rgba(255,255,255,0.05)', border:`1.5px solid ${wordCount >= minWords ? 'rgba(46,125,85,0.55)' : 'rgba(255,255,255,0.1)'}`, borderRadius:12, padding:'0.85rem 1rem', color:'var(--zz-text)', fontSize:'0.92rem', lineHeight:1.65, resize:'vertical', fontFamily:'DM Sans, sans-serif', outline:'none', transition:'border-color 0.2s' }}
                    />
                    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginTop:'-0.5rem' }}>
                      <span style={{ color: wordCount >= minWords ? '#4A9E6B' : 'rgba(255,255,255,0.35)', fontSize:'0.75rem', fontWeight:600 }}>{wordCount}/{minWords} words {wordCount >= minWords ? '✓' : ''}</span>
                    </div>

                    <button
                      onClick={() => setZzPhase('video')}
                      disabled={wordCount < minWords}
                      className="zz-btn"
                      style={{ opacity: wordCount < minWords ? 0.4 : 1 }}>
                      Next: Capture Video →
                    </button>
                  </>
                );
              })()}
          </div>
        )}

        {/* ── VIDEO ────────────────────────────────────────────────────────── */}
        {/* ── VIDEO ────────────────────────────────────────────────────────── */}
        {zzPhase === 'video' && (
          <div style={{ flex:1, minHeight:0, display:'flex', flexDirection:'column', gap:'0.5rem' }}>

            {/* ── A camera app, not a form ──────────────────────────────────────
                Cameron: "I just want the film modal to look similar as if you opened a
                camera in iPhone (and have the same sort of buttons)."

                So: the viewfinder takes all the height going (`flex:1`), and the controls
                sit under it as a shutter row — big round shutter centred, flip on the
                right, night vision on the left. Everything else is one line or gone.

                ⚠️ `flex:1` only works because the shared phase column above now carries
                `minHeight:100%`. Without it that column is content-height and the
                viewfinder collapses to nothing. 🚫 Do not remove that minHeight.

                ⚠️ The video is `object-fit: contain` on black, NOT `cover`. A camera app can
                crop its preview because the photo is whatever the sensor gives; here the
                preview has to predict a stitched film, and `cover` would hide the edges
                that end up in it. Black bars in the viewfinder are honest — they are the
                bars the film will have. 🚫 Never switch this to cover. */}

            <div style={{ flexShrink:0, display:'flex', alignItems:'baseline', gap:'0.5rem', padding:'0 0.15rem' }}>
              <span style={{ fontSize:'0.55rem', fontWeight:800, letterSpacing:'0.18em', textTransform:'uppercase', color:'rgba(168,196,178,0.8)', flexShrink:0 }}>To camera</span>
              <span style={{ fontSize:'0.78rem', lineHeight:1.35, color:'rgba(243,237,226,0.75)' }}>
                {/* ⚠️ Stage first — see the note on `fact` above.
                    ⚠️ Only the FIRST LINE is shown here, so line 1 has to carry the
                       instruction on its own. */}
                {((stageData.filmingGuidance || zzAnimal.filmingGuidance)||'').split('\n')[0]}
              </span>
            </div>

            {/* Viewfinder */}
            {/* ⚠️ THE VIEWFINDER CARRIES THE FILM'S SHAPE. When this became a camera app I
                dropped the aspect and let it be whatever `flex:1` produced (~0.92 against a
                film of 0.5625), so what a student framed was not what came out — Cameron
                reported it as the film "zooming in" after processing. The stage below is
                `flex:1` so it claims the height; the frame inside it takes that height and
                derives its WIDTH from the film aspect, so the two can never disagree again.
                🚫 Do not give the inner frame a width. */}
            <div style={{ flex:1, minHeight:'170px', position:'relative' }}>
            {/* ⚠️ ABSOLUTE with top:0/bottom:0, not a flex child. Two earlier attempts collapsed
                to zero width: a percentage height does not resolve inside a `flex:1` parent, and
                as a flex ITEM the main size comes from content, so `aspect-ratio` had nothing to
                derive a width from. Pinning top and bottom gives a definite height, and the
                aspect then produces the width. 🚫 Do not give this a width. */}
            {/* ⚠️ maxHeight AND maxWidth, deliberately redundant. `top:0/bottom:0` gives the
                height, `aspect-ratio` derives the width, and `max-width` then clamps it — at
                which point the aspect only survives if the engine recomputes the height from the
                clamped width. Chrome does (measured 0.8764 at viewport heights 560, 640 and
                844). 🚫 Do not rely on that alone: WebKit is the engine that matters here and
                has not been tested. maxHeight is the SAME bound expressed on the other axis, so
                the two constraints agree numerically and the shape holds whichever one the
                engine applies first. If it ever does drift, it degrades to a taller narrower box
                rather than a collapsed one. 680px is the column's max-width, 2.5rem its padding. */}
            <div style={{ position:'absolute', top:0, bottom:0, left:'50%', transform:'translateX(-50%)', width:'auto', maxWidth:'100%', maxHeight:`calc((min(100vw, 680px) - 2.5rem) / ${ZZ_CAPTURE_ASPECT})`, aspectRatio:String(ZZ_CAPTURE_ASPECT), borderRadius:'18px', overflow:'hidden', background:'#000', boxShadow:'0 10px 34px rgba(0,0,0,0.5)' }}>
              {/* ⚠️ position:absolute + inset:0, NOT width/height:100%. The viewfinder gets its
                  height from `flex:1`, which is not a definite height, so a percentage height
                  on the video does not resolve — it fell back to its intrinsic size and sat
                  pinned to the TOP of the box with dead black beneath it. Absolute inset makes
                  the element fill the box, and `contain` then centres the picture inside it. */}
              {/* ⚠️ `transform: scale` on a CONTAINED video inside an overflow:hidden box is the
                  same OPERATION drawFrame performs: enlarge the fitted rect about its centre and
                  let the frame clip it. 🚫 If you change one, change the other.
                  ⚠️ It is NOT the same RESULT, and do not describe it as one. This box is
                  ZZ_CAPTURE_ASPECT and the film frame is 0.5625, so at the same factor the two
                  keep different amounts of the source — the film keeps more height and less
                  width. The factor travels faithfully; the crop cannot, while the shapes differ.
                  Measured for a 0.8764 source: 1x leaves 229px bars in the film, and it takes
                  1.56x to fill it, which is why the pills are round numbers rather than a
                  "fills the frame" step — that factor depends on the device's sensor shape. */}
              <video ref={zzVideoRef} muted playsInline
                style={{ position:'absolute', inset:0, width:'100%', height:'100%', objectFit:'contain', display:'block', background:'#000', transition:'filter 0.35s ease, transform 0.18s ease',
                  transform:`scale(${zzZoom})`, transformOrigin:'center',
                  filter: nightVision ? 'grayscale(1) brightness(1.6) contrast(1.9) sepia(1) hue-rotate(80deg) saturate(3)' : 'none' }} />
              {nightVision && (
                <div style={{ position:'absolute', inset:0, background:'rgba(0,230,60,0.07)', pointerEvents:'none', mixBlendMode:'screen' }} />
              )}
              {!vidReady && (
                <div style={{ position:'absolute', inset:0, display:'flex', alignItems:'center', justifyContent:'center', color:'rgba(255,255,255,0.4)', fontSize:'0.85rem' }}>Starting camera…</div>
              )}
              {zzRecording && (
                <div style={{ position:'absolute', top:'0.7rem', left:'50%', transform:'translateX(-50%)', background:'rgba(220,38,38,0.92)', color:'white', borderRadius:'999px', padding:'0.28rem 0.75rem', fontSize:'0.78rem', fontWeight:700, display:'flex', alignItems:'center', gap:'0.35rem', backdropFilter:'blur(4px)' }}>
                  <span style={{ width:'7px', height:'7px', borderRadius:'50%', background:'white', animation:'bflDot 0.8s ease-in-out infinite' }} />
                  {zzCountdown}s
                </div>
              )}
            </div>

            </div>

            {/* Framing row. 0.5x appears only if an ultra-wide lens was actually found. */}
            <div style={{ flexShrink:0, display:'flex', justifyContent:'center', gap:'0.3rem', padding:'0 0.25rem' }}>
              {zzWideId && !zzFrontCam && (
                <button onClick={() => zzUseLens(true)} disabled={zzRecording} aria-pressed={zzOnWide}
                  style={{ minWidth:'44px', padding:'0.3rem 0.5rem', borderRadius:'999px', fontSize:'0.72rem', fontWeight:700, cursor: zzRecording ? 'not-allowed' : 'pointer',
                    background: zzOnWide ? 'rgba(0,230,60,0.22)' : 'rgba(255,255,255,0.09)',
                    border: zzOnWide ? '1.5px solid rgba(0,230,60,0.65)' : '1.5px solid rgba(255,255,255,0.18)',
                    color: zzOnWide ? '#00E63C' : 'rgba(255,255,255,0.75)', opacity: zzRecording ? 0.4 : 1 }}>0.5&times;</button>
              )}
              {[1, 1.5, 2, 3].map(z => {
                const on = !zzOnWide && zzZoom === z;
                return (
                  <button key={z} onClick={() => { if (zzOnWide) zzUseLens(false); setZzZoom(z); }} disabled={zzRecording} aria-pressed={on}
                    style={{ minWidth:'44px', padding:'0.3rem 0.5rem', borderRadius:'999px', fontSize:'0.72rem', fontWeight:700, cursor: zzRecording ? 'not-allowed' : 'pointer',
                      background: on ? 'rgba(0,230,60,0.22)' : 'rgba(255,255,255,0.09)',
                      border: on ? '1.5px solid rgba(0,230,60,0.65)' : '1.5px solid rgba(255,255,255,0.18)',
                      color: on ? '#00E63C' : 'rgba(255,255,255,0.75)', opacity: zzRecording ? 0.4 : 1 }}>{z}&times;</button>
                );
              })}
            </div>

            {/* Shutter row — night vision left, shutter centre, flip right. */}
            <div style={{ flexShrink:0, display:'grid', gridTemplateColumns:'1fr auto 1fr', alignItems:'center', padding:'0.15rem 0.25rem' }}>
              <div style={{ justifySelf:'start' }}>
                <button onClick={() => setNightVision(v => !v)} aria-pressed={nightVision}
                  style={{ display:'flex', flexDirection:'column', alignItems:'center', gap:'0.15rem', background:'none', border:'none', cursor:'pointer', padding:'0.2rem' }}>
                  <span style={{ width:'44px', height:'44px', borderRadius:'50%', display:'flex', alignItems:'center', justifyContent:'center', fontSize:'1.15rem', background: nightVision ? 'rgba(0,230,60,0.22)' : 'rgba(255,255,255,0.09)', border: nightVision ? '1.5px solid rgba(0,230,60,0.65)' : '1.5px solid rgba(255,255,255,0.18)', transition:'all 0.25s' }}>🌙</span>
                  <span style={{ fontSize:'0.52rem', fontWeight:700, letterSpacing:'0.08em', textTransform:'uppercase', color: nightVision ? '#00E63C' : 'rgba(255,255,255,0.45)' }}>Night</span>
                </button>
              </div>

              {/* The shutter. White ring, filled circle inside; a red square while recording. */}
              <button onClick={zzRecording ? zzStopRecording : zzStartRecording}
                aria-label={zzRecording ? 'Stop recording' : 'Start recording'}
                style={{ justifySelf:'center', width:'76px', height:'76px', borderRadius:'50%', background:'transparent', border:'4px solid rgba(255,255,255,0.9)', display:'flex', alignItems:'center', justifyContent:'center', cursor:'pointer', padding:0 }}>
                <span style={{ display:'block', background:'#E5484D', transition:'all 0.22s ease',
                  width: zzRecording ? '28px' : '58px', height: zzRecording ? '28px' : '58px',
                  borderRadius: zzRecording ? '7px' : '50%' }} />
              </button>

              <div style={{ justifySelf:'end' }}>
                {!zzRecording && (
                  <button onClick={flipZzCamera} aria-label="Flip camera"
                    style={{ display:'flex', flexDirection:'column', alignItems:'center', gap:'0.15rem', background:'none', border:'none', cursor:'pointer', padding:'0.2rem' }}>
                    <span style={{ width:'44px', height:'44px', borderRadius:'50%', display:'flex', alignItems:'center', justifyContent:'center', fontSize:'1.15rem', background:'rgba(255,255,255,0.09)', border:'1.5px solid rgba(255,255,255,0.18)', color:'rgba(255,255,255,0.8)' }}>⟳</span>
                    <span style={{ fontSize:'0.52rem', fontWeight:700, letterSpacing:'0.08em', textTransform:'uppercase', color:'rgba(255,255,255,0.45)' }}>Flip</span>
                  </button>
                )}
              </div>
            </div>

            {!zzRecording && (
              <button onClick={zzCompleteMission}
                style={{ flexShrink:0, background:'none', border:'none', color:'rgba(168,196,178,0.5)', fontSize:'0.76rem', fontWeight:600, cursor:'pointer', padding:'0.1rem 0 0.2rem' }}>
                Skip video &amp; complete →
              </button>
            )}
          </div>
        )}

        {zzPhase === 'preview' && (() => {
          const animalId = zzAnimal.id;
          const up       = zzUploadProgress[animalId];
          const uploading = up !== undefined && up !== 'done' && up !== 'error';
          return (
            /* ⚠️ `flex:1` + `minHeight:0` all the way down to the video stage, so the footage gets
               exactly the room left over after the bars, the upload note and the button — and the
               card can never push "Complete Mission" off the screen. A fixed `vh` height was
               tried first and overflowed by 59-149px once a student wrote more than a line.
               🚫 Do not give the stage a fixed height; that is what forced the scroll. */
            <div style={{ display:'flex', flexDirection:'column', gap:'1rem', flex:1, minHeight:0 }}>

              {/* ⚠️⚠️ THE FILM'S LOOK, NOT A CARD WITH BARS. Until 2026-11-01 this was a solid
                  top bar, a video box, and a solid bottom panel — the design the film used to
                  have. drawFrame now paints the branding as GRADIENT SCRIMS over full-bleed
                  footage, Cameron saw the result ("the stitching for the video was amazing and I
                  love the header and footer part with it") and asked for this card to match:
                  "the preview video at the end of the video ... currently has the old one".
                  🚫 Do not put solid bars back here. The whole point is that this card and the
                     film are now the same object in two sizes.
                  ⚠️ It keeps ZZ_CAPTURE_ASPECT, not the film's 0.5625 — the shape decision from
                     earlier today stands, so this adopts the film's STYLING at the capture shape.
                  ⚠️ The scrims are sized by their CONTENT, not by the film's fixed 150px / 350px
                     depths. Scaled proportionally, a six-line quote would run straight off the
                     bottom of a 399px card: the film has 350px of caption band to play with and
                     this card has about 108px. A gradient that grows with the text is the only
                     version that stays readable at both sizes. */}
              <div style={{ position:'relative', flex:1, minHeight:'150px', background:'linear-gradient(160deg,#020D06 0%,#071E14 100%)' }}>
              <div style={{ position:'absolute', top:0, bottom:0, left:'50%', transform:'translateX(-50%)', width:'auto', maxWidth:'100%', maxHeight:`calc((min(100vw, 680px) - 2.5rem) / ${ZZ_CAPTURE_ASPECT})`, aspectRatio:String(ZZ_CAPTURE_ASPECT), overflow:'hidden', borderRadius:'22px', background:'#000', boxShadow:'0 16px 48px rgba(0,0,0,0.75), 0 0 0 1px rgba(46,125,85,0.3)' }}>

                {/* The footage, full bleed. CONTAIN, never cover — same rule as the viewfinder. */}
                {zzVideoURLs[animalId]
                  ? <video src={zzVideoURLs[animalId]} controls playsInline style={{ position:'absolute', inset:0, width:'100%', height:'100%', objectFit:'contain', display:'block', background:'#000', transform:`scale(${zzZoom})`, transformOrigin:'center' }} />
                  : <div style={{ position:'absolute', inset:0, display:'flex', alignItems:'center', justifyContent:'center', color:'var(--zz-muted)', fontSize:'0.85rem' }}>No video recorded</div>
                }

                {[...Array(10)].map((_,i) => (
                  <div key={i} style={{ position:'absolute', left:`${(i*9.3+5)%100}%`, top:`${(i*14.1+8)%100}%`, width:i%3===0?'2px':'1.5px', height:i%3===0?'2px':'1.5px', borderRadius:'50%', background:i%4===0?'#4A9E6B':'rgba(255,255,255,0.6)', opacity:0.3+(i%3)*0.1, pointerEvents:'none' }} />
                ))}

                {/* Top scrim — the same 0.72 → 0 ramp drawFrame paints. */}
                {/* ⚠️ pointerEvents:none on both scrims, or they swallow the taps meant for the
                    video's own controls, which sit underneath them. */}
                <div style={{ position:'absolute', top:0, left:0, right:0, padding:'0.5rem 0.85rem 1.6rem', display:'flex', alignItems:'baseline', justifyContent:'space-between', pointerEvents:'none', background:'linear-gradient(to bottom, rgba(0,0,0,0.72) 0%, rgba(0,0,0,0) 100%)' }}>
                  <span style={{ fontSize:'0.65rem', fontWeight:700, color:'rgba(255,255,255,0.88)', letterSpacing:'0.03em', textShadow:'0 1px 3px rgba(0,0,0,0.6)' }}>Taronga Zoo Sydney</span>
                  <span style={{ fontSize:'0.56rem', color:'rgba(255,255,255,0.48)', letterSpacing:'0.05em', textShadow:'0 1px 3px rgba(0,0,0,0.6)' }}>
                    {new Date().toLocaleDateString('en-AU',{day:'2-digit',month:'short',year:'numeric'}).toUpperCase()}
                  </span>
                </div>

                {/* Caption scrim — drawFrame's 0 → 0.80 at 42% → 0.95 ramp, bottom-anchored. */}
                <div style={{ position:'absolute', left:0, right:0, bottom:0, padding:'2.2rem 0.85rem 0.7rem', display:'flex', alignItems:'flex-end', gap:'0.6rem', pointerEvents:'none', background:'linear-gradient(to top, rgba(2,8,5,0.95) 0%, rgba(2,8,5,0.80) 58%, rgba(2,8,5,0) 100%)' }}>
                  <div style={{ flex:1, minWidth:0 }}>
                    <div className="taronga-title" style={{ fontSize:'clamp(0.95rem,3.4vw,1.3rem)', color:'white', letterSpacing:'0.1em', marginBottom:'0.15rem', lineHeight:1.1, textShadow:'0 2px 6px rgba(0,0,0,0.7)' }}>
                      I WENT TO ZOOSNOOZ!
                    </div>
                    <div style={{ fontSize:'0.8rem', fontWeight:700, color:'#A8C4B2', marginBottom:'0.15rem', textShadow:'0 1px 4px rgba(0,0,0,0.7)' }}>
                      {zzAnimal.name}
                    </div>
                    {/* ⚠️ Capped at 6 lines, the SAME cap drawFrame applies to this quote. The
                        observation has a ten-word minimum and no maximum, so uncapped a wordy
                        student would bury their own footage under text. */}
                    {obsText.trim() && (
                      <div style={{ fontSize:'0.68rem', color:'rgba(255,255,255,0.72)', fontStyle:'italic', lineHeight:1.45, wordBreak:'break-word', textShadow:'0 1px 4px rgba(0,0,0,0.8)', display:'-webkit-box', WebkitLineClamp:6, WebkitBoxOrient:'vertical', overflow:'hidden' }}>
                        &ldquo;{obsText.trim()}&rdquo;
                      </div>
                    )}
                  </div>
                  <div style={{ display:'flex', flexDirection:'column', alignItems:'center', gap:'0.2rem', flexShrink:0 }}>
                    <img src="images/logo.png" alt="Taronga Tracka" style={{ height:'34px', filter:'brightness(0) invert(1) drop-shadow(0 1px 3px rgba(0,0,0,0.8))', opacity:0.85 }} onError={e=>e.target.style.display='none'} />
                    <span style={{ fontSize:'0.46rem', color:'rgba(168,196,178,0.65)', textTransform:'uppercase', letterSpacing:'0.08em', textAlign:'center', lineHeight:1.5, whiteSpace:'pre-line', textShadow:'0 1px 3px rgba(0,0,0,0.8)' }}>{`#ZooSnooz\n#TarongaTracka`}</span>
                  </div>
                </div>
              </div>
              </div>

              {/* Upload status */}
              {up === 'done' && (
                <div style={{ display:'flex', alignItems:'center', gap:'0.5rem', padding:'0.6rem 0.85rem', borderRadius:'10px', background:'rgba(74,222,128,0.1)', border:'1px solid rgba(74,222,128,0.25)' }}>
                  <span style={{ color:'#4ADE80', fontSize:'0.82rem', fontWeight:600 }}>✓ Saved for your teacher</span>
                </div>
              )}
              {up === 'error' && (
                <div style={{ padding:'0.6rem 0.85rem', borderRadius:'10px', background:'rgba(248,113,113,0.1)', border:'1px solid rgba(248,113,113,0.25)' }}>
                  <span style={{ color:'#F87171', fontSize:'0.82rem' }}>Upload failed - video saved locally</span>
                </div>
              )}
              {up !== undefined && up !== 'done' && up !== 'error' && (
                <div style={{ padding:'0.6rem 0.85rem', borderRadius:'10px', background:'rgba(255,255,255,0.05)', border:'1px solid rgba(255,255,255,0.1)' }}>
                  <div style={{ display:'flex', justifyContent:'space-between', marginBottom:'0.4rem' }}>
                    <span style={{ fontSize:'0.75rem', color:'var(--zz-muted)' }}>Saving video…</span>
                    <span style={{ fontSize:'0.75rem', color:'#4A9E6B', fontWeight:600 }}>{up}%</span>
                  </div>
                  <div style={{ height:'4px', borderRadius:'999px', background:'rgba(255,255,255,0.08)' }}>
                    <div style={{ height:'100%', width:`${up}%`, background:'linear-gradient(90deg,#2E7D55,#4A9E6B)', borderRadius:'999px', transition:'width 0.3s' }} />
                  </div>
                </div>
              )}

              {/* ⚠️ Film it again stays enabled WHILE the clip is uploading, unlike Complete
                  Mission. A student who can see they filmed the wrong thing should not have to
                  wait for a clip they are about to replace to finish saving — zzRefilm cancels
                  that upload. */}
              {/* ⚠️ STACKED, NOT SIDE BY SIDE. Measured at 390px: in a row the primary gets
                  202px and "COMPLETE MISSION" — uppercase, letter-spaced, 2rem of padding each
                  side — wraps onto two lines. Full width it stays on one. */}
              <div style={{ display:'flex', flexDirection:'column', gap:'0.55rem' }}>
                <button
                  className="zz-btn"
                  onClick={zzCompleteMission}
                  disabled={uploading}
                  style={{ opacity: uploading ? 0.45 : 1, cursor: uploading ? 'not-allowed' : 'pointer', transition:'opacity 0.3s' }}
                >
                  {uploading ? `Saving for teacher… ${up}%` : '✓ Complete Mission'}
                </button>
                <button className="zz-btn-ghost" onClick={zzRefilm}
                  style={{ width:'100%', display:'flex', alignItems:'center', justifyContent:'center', gap:'0.45rem', fontFamily:'inherit' }}>
                  <span style={{ fontSize:'1rem', lineHeight:1 }}>↺</span> Film again
                </button>
              </div>
            </div>
          );
        })()}

      </div>
      </div>
    </div>
  );
}
