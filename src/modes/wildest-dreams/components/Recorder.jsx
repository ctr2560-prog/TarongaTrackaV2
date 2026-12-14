import { useState, useRef, useEffect, useCallback } from 'react';
import { startChapterRecording } from '../../../utils/evolveFilm';
import { speak } from '../speech';

// Recorder — camera, record, then Watch / Keep / Record again.
//
// Imports `startChapterRecording` from the Evolve util. That function is generic — it takes a
// stream and hands back a blob — and contains none of Evolve's content or flow, so sharing it
// carries no risk to Evolve. The stitching, which IS mode-specific, is a separate copy.
//
// Accessibility decisions that matter here:
//   • No countdown and no time limit. A student can take as long as they need, and a support
//     person can stop the recording for them.
//   • Recording is a single large button, not a press-and-hold — holding is hard with a stylus,
//     a tremor, or someone else's hand.
//   • Nothing is discarded automatically. "Record again" replaces only when they choose it.
// Which recording goes with which message. ⚠️ Keyed on the exact string: change a message and
// it falls back to the synthesiser rather than playing the wrong line. scripts/check-voice.mjs
// will not catch that, so change both together.
// ⚠️⚠️ A SAFETY CEILING, NOT A TIME LIMIT, AND THE DIFFERENCE IS THE WHOLE POINT.
//    This mode has no timers anywhere by design and the comment below still stands: a student
//    takes as long as they need and a support person can stop it for them. What this catches
//    is the runaway case - a tablet put down, pocketed or handed back with the recording still
//    going - which ends as an enormous upload over zoo wifi that very likely fails, and the
//    failure lands on the student as "that did not record".
// ✅ Five minutes is far beyond any real piece to camera (they run 10-60 seconds) and is
//    reached only by accident. At the 1.2 Mbps set below that caps a clip at about 45MB.
// ✅ IT KEEPS THE CLIP. Hitting the ceiling stops the recording and goes to the normal
//    review screen, exactly as pressing Stop does. 🚫 It must NEVER discard a recording -
//    for these students a clip can be the only language attached to their work.
// 🚫 No visible countdown. A number ticking down is pressure, and pressure is the one thing
//    this mode is built to remove. The quiet line only appears in the last 30 seconds, and
//    only if a student is somehow still going then.
const WD_MAX_RECORD_SECONDS = 300;
// ⚠️ How long a still is held. Long enough to read in the film, short enough that a student
//    who chose a photo because video is too much is not made to sit through one.
const WD_PHOTO_SECONDS = 4;
const WD_PHOTO_FPS     = 12;
const WD_WARN_AT_SECONDS    = 30;

const ERR_CLIP = {
  'The camera is not available. You can skip this one.': 'wd-err-nocam',
  'The camera is not ready. Give it a moment, then try again.': 'wd-err-notready',
  'Nothing was recorded. Try again, or skip this one.': 'wd-err-empty',
  'That did not record. Try again, or skip this one.': 'wd-err-failed',
  'Recording is not supported on this device.': 'wd-err-nosupport',
};

export default function Recorder({ onKeep, onSkip, skipLabel, extraAction = null }) {
  const [phase, setPhase]   = useState('ready');   // ready | recording | review
  const [clip,  setClip]    = useState(null);      // { blob, url, fileExt, contentType }
  const [error, setError]   = useState('');
  const [front, setFront]   = useState(true);      // selfie by default — most students film themselves
  const [recSecs, setRecSecs] = useState(0);       // counts UP; only ever shown near the ceiling
  const rafRef = useRef(0);

  const videoRef  = useRef(null);
  const streamRef = useRef(null);
  const recRef    = useRef(null);
  // The grabbed still for a photo clip. A ref, not state: the paint loop reads it every frame
  // and a re-render in the middle of a recording must not swap it.
  const frozenRef = useRef(null);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
  }, []);

  const startCamera = useCallback(async (facing) => {
    stopCamera();
    try {
      // Portrait capture, matching the 720x1280 film, so what the student frames is what lands
      // in the documentary. `ideal` not `exact`, so a device that cannot do portrait still works.
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: facing ? 'user' : 'environment',
                 // ⚠️ No aspect/portrait constraint, deliberately. Asking for 9:16 makes a phone
                 //    browser digitally CROP the sensor, and the clip arrives as an extreme
                 //    close-up before any stitching. See the long note in EvolveScreen.jsx.
                 width: { ideal: 1280 } },
        audio: true,
      });
      streamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;
      setError('');
    } catch {
      setError('The camera is not available. You can skip this one.');
    }
  }, [stopCamera]);

  // ⚠️ 'ready' ONLY. This used to run for 'recording' as well, which broke recording completely:
  // begin() hands the live stream to MediaRecorder and sets phase to 'recording', the effect then
  // re-ran, and startCamera's first act is stopCamera() — stopping the very tracks being recorded.
  // MediaRecorder kept running against dead tracks and produced a blob under 500 bytes, so
  // startChapterRecording reported 'empty-recording' and every attempt showed "That did not
  // record". The camera is already live by the time we reach 'recording'; leave it alone.
  //
  // The setTimeout keeps the effect body free of a synchronous setState (startCamera sets the
  // error string in its catch), which the react-hooks lint rule flags.
  useEffect(() => {
    if (phase !== 'ready') return undefined;
    const id = setTimeout(() => startCamera(front), 0);
    return () => clearTimeout(id);
  }, [phase, front, startCamera]);

  // Release the camera on unmount, or the light stays on after the student leaves.
  // ⚠️ cancelAnimationFrame too: a photo leaves a paint loop running, and on unmount it would
  //    keep drawing into a canvas feeding a recorder nobody is listening to.
  useEffect(() => () => { cancelAnimationFrame(rafRef.current); stopCamera(); recRef.current?.stop?.(); }, [stopCamera]);

  // ⚠️ Errors were the ONE thing read-aloud never covered — the exact moment a student who
  // cannot read most needs telling what happened. Respects the read-aloud toggle like every
  // other spoken line, so an adult who turned it off is not overridden.
  // ⚠️ Errors were the ONE thing the recorded voice never covered, and they are the moment a
  //    student most needs a calm human voice rather than a robot. The clip is looked up from
  //    the message, so a message with no recording still gets read by the synthesiser.
  useEffect(() => { if (error) speak(error, { clip: ERR_CLIP[error] || null }); }, [error]);

  // ⚠️ A timestamp clock, not a tick counter. setInterval is throttled hard in a backgrounded
  //    tab, so counting ticks would undercount in exactly the runaway case this exists for -
  //    a pocketed tablet. Reading the wall clock cannot drift.
  // ⚠️ The counter is reset in begin(), NOT here. Resetting it in this effect is a setState
  //    run synchronously during the effect, which cascades a second render every time the
  //    phase changes; the React compiler flags it and it is avoidable.
  // ⚠️ recRef.current.stop() directly rather than through the `finish` closure, so the effect
  //    does not have to depend on a function that is new on every render.
  useEffect(() => {
    if (phase !== 'recording') return;
    const t0 = Date.now();
    const id = setInterval(() => {
      const elapsed = Math.floor((Date.now() - t0) / 1000);
      setRecSecs(elapsed);
      if (elapsed >= WD_MAX_RECORD_SECONDS) {
        clearInterval(id);
        // ⚠️ Stop, which lands on the review screen holding the clip. Never discard.
        recRef.current?.stop();
      }
    }, 1000);
    return () => clearInterval(id);
  }, [phase]);

  const begin = () => {
    // A stream whose tracks have ended records nothing and fails silently at the far end, so
    // check before starting rather than after. This is what the phase bug above looked like.
    const live = streamRef.current?.getTracks().some(t => t.readyState === 'live');
    if (!live) {
      setError('The camera is not ready. Give it a moment, then try again.');
      startCamera(front);
      return;
    }
    const handle = startChapterRecording(streamRef.current, {
      // ⚠️⚠️ LEANER THAN EVOLVE ON PURPOSE, AND IT IS THE REASON THERE STILL NEEDS TO BE NO
      //    TIME LIMIT. The clips are stitched into a 720x1280 film, so anything above this is
      //    bytes uploaded over zoo wifi that never reach the screen. At Evolve's 2 Mbps a
      //    five-minute clip is 75MB; at 1.2 it is 45MB. ⚠️ Not free: the film re-encodes these
      //    clips, so there is a generation of loss either way and this adds a little to it.
      //    At 720x1280 on a phone it is not visible, and an upload that completes beats a
      //    sharper one that does not.
      // 🚫 Do not "align" this with Evolve. Evolve's chapters are short and prompted; this
      //    mode deliberately lets a student take as long as they need.
      videoBitsPerSecond: 1_200_000,
      onComplete: (result) => { setClip(result); setPhase('review'); stopCamera(); },
      onError: (e) => {
        console.warn('[wildestDreams] recording failed:', e?.message || e);
        setError(e?.message === 'empty-recording'
          ? 'Nothing was recorded. Try again, or skip this one.'
          : 'That did not record. Try again, or skip this one.');
        setPhase('ready');
      },
    });
    if (!handle) { setError('Recording is not supported on this device.'); return; }
    setError('');
    recRef.current = handle;
    setRecSecs(0);
    setPhase('recording');
  };

  // ⚠️⚠️ A PHOTO IS RECORDED AS AN ORDINARY CLIP, AND THAT IS THE WHOLE DESIGN.
  //    The obvious build is to store a JPEG and teach everything downstream about a second
  //    kind of media. That means a branch in the UPLOAD, in the data model, in the teacher's
  //    clip modal, and - the expensive one - a second playback path inside film.js, which is
  //    the most failure-prone code in this repo: five separate silent failures are on record
  //    in that pipeline and it cannot be verified in a driven tab (see Video & media §7).
  // ✅ Instead the still is painted into a canvas and RECORDED for a few seconds, through the
  //    same startChapterRecording the camera uses. What comes out is a normal clip with a
  //    normal container, so the upload, the film, the teacher table and the keepsake all stay
  //    exactly as they are. Nothing downstream knows a photo happened.
  // ⚠️ A SILENT AUDIO TRACK IS NOT OPTIONAL. The stitcher calls decodeAudioData on every clip
  //    and records an issue when it fails; a video with no audio track at all would make every
  //    photo report "no sound" in a film that is working perfectly, which is exactly the kind
  //    of false alarm this project has spent days chasing.
  // ⚠⚠ THE CANVAS IS REPAINTED FROM A FROZEN COPY, NEVER FROM THE LIVE ELEMENT. It has to be
  //    repainted at all because a canvas drawn once gives captureStream a single frame and the
  //    recorder ends up with a blank or near-empty clip. The first version got that right and
  //    then repainted from the live <video>, which is simply recording the camera for four
  //    seconds - the button produced an ordinary video and the photo was not a photo.
  //    🚫 Never pass the <video> element to drawImage inside the paint loop.
  // ⚠️ NOT mirrored, even for a selfie. The preview is flipped by CSS so it reads like a
  //    mirror, but the recorded stream never is - matching the video clips rather than the
  //    preview is what keeps a photo and a clip looking like the same film.
  const takePhoto = () => {
    const v = videoRef.current;
    const live = streamRef.current?.getTracks().some(t => t.readyState === 'live');
    if (!v || !live || !v.videoWidth) {
      setError('The camera is not ready. Give it a moment, then try again.');
      return;
    }
    let canvas, ctx;
    try {
      // the single grabbed frame, kept on its own canvas so nothing can overwrite it
      const frozen = document.createElement('canvas');
      frozen.width = v.videoWidth;
      frozen.height = v.videoHeight;
      frozen.getContext('2d').drawImage(v, 0, 0, frozen.width, frozen.height);
      frozenRef.current = frozen;

      canvas = document.createElement('canvas');
      canvas.width = v.videoWidth;
      canvas.height = v.videoHeight;
      ctx = canvas.getContext('2d');
      ctx.drawImage(frozen, 0, 0);
    } catch (e) {
      console.warn('[wildestDreams] photo capture failed:', e?.message || e);
      setError('That did not record. Try again, or skip this one.');
      return;
    }

    const stillStream = canvas.captureStream(WD_PHOTO_FPS);
    // silence, so the clip has a real audio track for the stitcher to decode
    let silenceCtx = null;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) {
        silenceCtx = new Ctx();
        const dest = silenceCtx.createMediaStreamDestination();
        const osc = silenceCtx.createOscillator();
        const gain = silenceCtx.createGain();
        gain.gain.value = 0;
        osc.connect(gain); gain.connect(dest); osc.start();
        dest.stream.getAudioTracks().forEach(t => stillStream.addTrack(t));
      }
    } catch { /* no audio track; the stitcher will note it and the picture still works */ }

    const cleanup = () => {
      cancelAnimationFrame(rafRef.current);
      stillStream.getTracks().forEach(t => t.stop());
      try { silenceCtx?.close(); } catch { /* already closed */ }
      frozenRef.current = null;
    };

    const handle = startChapterRecording(stillStream, {
      videoBitsPerSecond: 1_200_000,
      onComplete: (result) => { cleanup(); setClip(result); setPhase('review'); stopCamera(); },
      onError: (e) => {
        cleanup();
        console.warn('[wildestDreams] photo clip failed:', e?.message || e);
        setError('That did not record. Try again, or skip this one.');
        setPhase('ready');
      },
    });
    if (!handle) { cleanup(); setError('Recording is not supported on this device.'); return; }

    setError('');
    recRef.current = handle;
    setRecSecs(0);
    setPhase('recording');

    const started = Date.now();
    const paint = () => {
      // the SAME frame again, so captureStream keeps producing frames while the picture holds
      try { ctx.drawImage(frozenRef.current, 0, 0); } catch { /* canvas gone */ }
      if (Date.now() - started >= WD_PHOTO_SECONDS * 1000) { handle.stop(); return; }
      rafRef.current = requestAnimationFrame(paint);
    };
    rafRef.current = requestAnimationFrame(paint);
  };

  const finish = () => recRef.current?.stop();

  const again = () => {
    if (clip?.url) URL.revokeObjectURL(clip.url);
    setClip(null);
    setPhase('ready');
  };

  // ⚠️ The `key` is load-bearing, not tidiness. The live preview and this playback element are
  // both a <video> in the same position of the same tree, so without distinct keys React reuses
  // ONE DOM node and merely swaps the attributes. That node still has `srcObject` pointing at the
  // now-stopped MediaStream, and srcObject BEATS src — so the clip recorded fine, the blob URL was
  // set, and the player showed a dead black frame. Clearing srcObject as well, because a browser
  // that reuses the node for any other reason would hit the same trap.
  if (phase === 'review' && clip) {
    return (
      <div>
        <div className="wd-cam">
          <video key="wd-playback" src={clip.url} controls playsInline
                 ref={el => { if (el) el.srcObject = null; }} />
        </div>
        <button className="wd-btn" onClick={() => onKeep(clip)} style={{ marginBottom:'0.75rem' }}>
          ✓ Keep it
        </button>
        <button className="wd-btn wd-btn-quiet" onClick={again}>
          ↻ Record again
        </button>
      </div>
    );
  }

  return (
    <div>
      <div className="wd-cam">
        <video key="wd-live" ref={videoRef} autoPlay playsInline muted
               style={{ transform: front ? 'scaleX(-1)' : 'none' }} />
        {phase === 'recording' && (
          <span className="wd-rec-dot" role="status">● Recording</span>
        )}
      </div>

      {error && (
        <p className="wd-lead" style={{ color:'#B3261E', marginBottom:'0.75rem' }} role="alert">{error}</p>
      )}

      {/* ⚠️ Appears only in the last 30 seconds of a five-minute ceiling, so in practice
          a student never sees it. 🚫 Do not turn this into a running countdown. */}
      {phase === 'recording' && recSecs >= WD_MAX_RECORD_SECONDS - WD_WARN_AT_SECONDS && (
        <p className="wd-lead" style={{ marginBottom:'0.75rem' }} role="status">
          That is a long one. It will stop and save on its own in a moment.
        </p>
      )}

      {phase === 'recording' ? (
        <button className="wd-btn" onClick={finish} style={{ background:'#B3261E' }}>
          ■ Stop
        </button>
      ) : (
        <>
          <button className="wd-btn" onClick={begin} style={{ marginBottom:'0.75rem' }}>
            ● Start recording
          </button>
          {/* ⚠️⚠️ A PHOTO IS AN EQUAL CHOICE, NOT A FALLBACK, so it sits directly under Start
              recording at the same weight — the same reasoning that moved the soundboard here.
              Some students will not tolerate a camera recording them but will happily take a
              picture, and until now the only alternative offered to them was Skip, which
              leaves them with nothing in the film at all. */}
          <button className="wd-btn" onClick={takePhoto} style={{ marginBottom:'0.75rem' }}>
            ◉ Take a photo instead
          </button>
          {/* Immediately after Record and at the same weight — this is where the soundboard
              goes, because for a student who does not speak it is the equivalent action. */}
          {extraAction}
          <button className="wd-btn wd-btn-quiet" onClick={() => setFront(f => !f)}>
            ⟲ {front ? 'Film the animal' : 'Film me'}
          </button>
        </>
      )}

      {onSkip && phase !== 'recording' && (
        <button className="wd-skip" onClick={onSkip} style={{ width:'100%', marginTop:'0.5rem' }}>
          {skipLabel || 'Skip this one'}
        </button>
      )}
    </div>
  );
}
