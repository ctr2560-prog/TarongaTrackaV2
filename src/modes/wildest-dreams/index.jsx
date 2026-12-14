import { useState, useEffect, useRef, useCallback } from 'react';
import { useApp } from '../../context/AppContext';
import { doc, getDoc, updateDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { ref as storageRef, uploadBytes } from 'firebase/storage';
import { makeSouvenirToken, wildestDreamsSouvenirLink } from '../../utils/evolveSouvenir';
import { mintStudentMedia } from '../../utils/useSignedMedia';
import { db, storage } from '../../firebase';
import { normaliseCode, safeStudentId } from '../../utils/helpers';
import { buildWildestDreamsFilm } from './film';
import { WD_STOPS, WD_FOCUS, WD_COPY, WD_FILM_TITLE, WD_VOICE_SCRIPT } from './content';
import { armSpeech, playAnimalSound, stopAnimalSound, prefetchVoice } from './speech';
import Shell from './components/Shell';
import BigChoice from './components/BigChoice';
import Soundboard from './components/Soundboard';
import Recorder from './components/Recorder';
import WdSymbol from './components/Symbol';

// WildestDreamsScreen — the mode's own sub-router.
//
// Mirrors how ZooSnoozScreen, ZooYardScreen and EvolveScreen work: App.jsx short-circuits on
// sessionType, so this component owns the whole screen and `currentScreen` never applies.
//
// Screen state is LOCAL rather than in AppContext. The other modes keep theirs in context, but
// they need it read from outside; nothing outside Wildest Dreams needs to know which step a
// student is on, and keeping it local means AppContext did not have to change.
//
// Deliberately absent: points, badges, scores, marks, timers, leaderboards and any required
// writing or speech. The film is the whole output.
// Which recording goes with which save note. ⚠️ Keyed on the exact string: reword one and it
// falls back to the film line rather than playing the wrong one.
const SAVE_NOTE_CLIP = {
  'Saved. Yours to keep.': 'wd-saved',
  'Your film is ready. It will save when you are back online.': 'wd-offline',
};

export default function WildestDreamsScreen() {
  const { studentName, classCode, setCurrentScreen, setSessionType, clearStudentSession } = useApp();

  const [phase, setPhase]       = useState('welcome');   // welcome | stops | watch | choose | film | building | done | leaving
  const [stop, setStop]         = useState(null);        // the stop being worked on
  const [focus, setFocus]       = useState(null);        // chosen focus prompt
  const [sounds, setSounds]     = useState([]);          // optional soundboard picks (0..WD_MAX_SOUNDS)
  const [showBoard, setBoard]   = useState(false);
  const [clips, setClips]       = useState({});          // { [stopId]: objectURL }
  const [captions, setCaptions] = useState({});          // { [stopId]: caption text }
  const [filmPct, setFilmPct]   = useState(0);
  const [filmURL, setFilmURL]   = useState(null);
  const [saveNote, setSaveNote] = useState('');
  const [souvenir, setSouvenir] = useState(null);   // keepsake link, set once the film is saved
  // ⚠️ Why a reason and not just a flag: every failure path used to land on one line blaming
  //    the device ("could not be made on this device"), which was often untrue and left a
  //    student nothing to act on. This carries the actual cause, including the half-success
  //    where the film built but some stops contributed no picture.
  const [filmError, setFilmError] = useState('');
  const filmBlobRef = useRef(null);

  const code = normaliseCode(classCode || '');
  const sid  = safeStudentId(studentName || '');

  // Unlocks speech synthesis on the student's first tap. Without it the engine refuses the very
  // first utterance (a screen narrating itself on mount, before any gesture) and then stays
  // refusing — see the long note in speech.js.
  useEffect(armSpeech, []);
  // Pull the whole voice pack into the HTTP cache once, so no clip's first play is a network
  // round trip landing in the middle of a sentence. See prefetchVoice.
  useEffect(() => { prefetchVoice(WD_VOICE_SCRIPT.map(l => l[0])); }, []);

  // Resume: a support unit may close the app between animals, and losing a morning's filming
  // would be unrecoverable. Clips live in Storage, so only the URLs need restoring.
  useEffect(() => {
    let cancelled = false;
    if (!code || !sid) return undefined;
    (async () => {
      try {
        const snap = await Promise.race([
          getDoc(doc(db, 'classes', code, 'students', sid)),
          // ⚠️ Was 8s, which cost a tester their Evolve progress on 2026-10-03: App Check adds a
          //    mandatory reCAPTCHA round trip before the first read, and on mobile data the
          //    budget was blown. Raised for the same reason here.
          new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 20000)),
        ]);
        if (cancelled || !snap.exists()) return;
        const wd = snap.data().wildestDreams || {};
        const urls = {}, caps = {};
        WD_STOPS.forEach(s => {
          if (wd[s.id]?.clipURL) urls[s.id] = wd[s.id].clipURL;
          if (wd[s.id]?.caption) caps[s.id] = wd[s.id].caption;
        });
        setClips(urls); setCaptions(caps);
        if (wd.filmURL) setFilmURL(wd.filmURL);

        // ⚠️ Resume is the only time this mode reads Storage — mid-session the stitcher works
        //    from local blob URLs. Stored URLs die once the permanent tokens are revoked, so
        //    re-mint them. Set AFTER the stored values, so a failure leaves today's behaviour.
        mintStudentMedia(code, sid, { ...urls, ...(wd.filmURL ? { __film: wd.filmURL } : {}) })
          .then(minted => {
            if (cancelled || !minted) return;
            const { __film, ...clipMinted } = minted;
            if (Object.keys(clipMinted).length) setClips(prev => ({ ...prev, ...clipMinted }));
            if (__film) setFilmURL(__film);
          });
      } catch { /* offline or blocked — start fresh rather than block the student */ }
    })();
    return () => { cancelled = true; };
  }, [code, sid]);

  const filmedCount = WD_STOPS.filter(s => clips[s.id]).length;

  // ── Saving a clip ────────────────────────────────────────────────────────
  const keepClip = useCallback(async (clip) => {
    // The focus and the soundboard words are different things a student said, so the film
    // carries both. It used to be one OR the other, which silently discarded whichever the
    // student picked first.
    const caption = [focus?.caption, ...sounds.map(s => s.caption)].filter(Boolean).join(' · ');
    // Show it immediately from the local object URL. The upload can take a while on zoo wifi,
    // and a student should never wait on a spinner to move to the next animal.
    setClips(prev => ({ ...prev, [stop.id]: clip.url }));
    setCaptions(prev => ({ ...prev, [stop.id]: caption }));
    setPhase('stops');
    setFocus(null); setSounds([]); setBoard(false);

    if (!code || !sid) return;
    try {
      // ⚠️⚠️ THE LABEL COMES FROM THE CLIP IN HAND, NOT FROM A PROBE. This read
      //    `pickMimeType()`, which answers "what could this browser record?" — the right
      //    question when constructing a MediaRecorder and the wrong one when holding a
      //    finished blob. On iOS it answers nothing, so the clip was stored as `.webm` with
      //    `contentType: video/webm` while the bytes were mp4: it uploads fine, downloads
      //    fine, and no browser will decode it. `startChapterRecording` already read the
      //    container magic and put the truth on `clip.fileExt` / `clip.contentType`.
      // 🚫 Never call a capability probe anywhere near an upload.
      const fileExt = clip.fileExt || 'webm';
      const contentType = clip.contentType || clip.blob?.type || 'video/webm';
      const path = `wildestDreams/${code}/${sid}/${stop.id}.${fileExt}`;
      await uploadBytes(storageRef(storage, path), clip.blob, { contentType });
      // ⚠️ THE PATH IS STORED, AND `getDownloadURL` IS NOT CALLED AT ALL (2026-10-04).
      //
      // Calling it does not merely return a permanent link — it CREATES one on the object, by
      // writing the download token. So avoiding the call is the point, not just avoiding the
      // stored value. `getMediaUrl` signs the path for 60 minutes when entitlement is proven.
      //
      // ⚠️ `clips` keeps the LOCAL blob URL set a few lines above. It is what the stitcher reads
      //    in-session, and it is already better than a remote URL: no network, no CORS, no wait.
      //    🚫 Do not put the path in `clips` — the stitcher would try to fetch it and the film
      //    would come out as cards only, which is a failure this project has already had.
      const url = path;
      // ⚠️ updateDoc, not setDoc+merge: a dotted key in setDoc becomes a LITERAL field name
      // containing dots rather than a nested path. Same trap documented for ZooSnooz/ZooYard.
      await updateDoc(doc(db, 'classes', code, 'students', sid), {
        [`wildestDreams.${stop.id}.clipURL`]: url,
        [`wildestDreams.${stop.id}.caption`]: caption,
        [`wildestDreams.${stop.id}.filmedAt`]: new Date().toISOString(),
      }).catch(async () => {
        // First clip for this student — the nested map does not exist yet.
        await setDoc(doc(db, 'classes', code, 'students', sid),
          { name: studentName, classCode: code, wildestDreams: { [stop.id]: { clipURL: url, caption } } },
          { merge: true });
      });
    } catch (e) {
      console.warn('[wildestDreams] clip upload failed:', e);
      // Kept locally regardless — the student still sees it and it still reaches their film.
    }
  }, [stop, focus, sounds, code, sid, studentName]);

  // ── Building the film ────────────────────────────────────────────────────
  useEffect(() => {
    if (phase !== 'building') return undefined;
    let cancelled = false;
    (async () => {
      const stops = WD_STOPS.filter(s => clips[s.id]);
      const result = await buildWildestDreamsFilm({
        stops, clipURLs: clips, studentName, captions,
        onProgress: pct => { if (!cancelled) setFilmPct(pct); },
        isCancelled: () => cancelled,
      });
      if (cancelled) return;
      // ⚠️⚠️ A BLOB IS NOT SUCCESS. `buildWildestDreamsFilm` never resolves to a bare null now:
      //    it returns a reason, or a film plus how many stops actually contributed PICTURE.
      //    A film with every card and none of the footage still plays and still looks finished,
      //    which is exactly how this failure went unexplained for two days in ZooSnooz.
      if (result?.error) {
        setFilmError(result.error);
      } else if (result?.blob) {
        if (result.played === 0) {
          // ⚠️ Pick a reason about the PICTURE. `issues` can also carry sound failures, and
          //    issues[0] is whichever happened first — usually the audio decode, which is not
          //    why the film came out as cards.
          const why = result.issues?.find(i => /picture|playable/.test(i)) || result.issues?.[0];
          setFilmError(why
            ? `None of your clips went into the film. ${why}`
            : 'None of your clips went into the film.');
        } else if (result.played < result.total) {
          const missing = result.total - result.played;
          setFilmError(`${missing} of your ${result.total} animals did not make it into the film. Every clip is still saved.`);
        }
        filmBlobRef.current = result.blob;
        setFilmURL(result.url);
        try {
          // ⚠️ Labelled from the finished blob, whose type the stitcher set from the container
          //    bytes. 🚫 Not from pickMimeType() — see the clip upload above.
          const contentType = result.blob.type || 'video/webm';
          const fileExt = contentType.includes('mp4') ? 'mp4' : 'webm';
          const path = `wildestDreams/${code}/${sid}/film.${fileExt}`;
          await uploadBytes(storageRef(storage, path), result.blob, { contentType });
          // ⚠️ The path, not a download URL — see the clip upload above. `filmURL` on screen is
          //    still the local blob URL set a moment ago, so playback here is unaffected.
          const url = path;

          // ── The keepsake record ──────────────────────────────────────────────────────────
          // ⚠️ Until 2026-10-02 this mode had NO souvenir route. The film existed only as a
          // blob in the page and a file in Storage that nothing could reach: a student who did
          // not download it on the day was left with nothing, and no staff screen could find
          // it either. This writes the same shape of keepsake doc Evolve uses, so the link
          // resolves through Firestore and survives the film being re-made or re-uploaded.
          // ⚠️ Reuse an existing token if there is one — re-making a film must not invalidate
          // a link already given to a student or written onto a tag.
          const keepRef = doc(db, 'wildestDreams_docs', `${code}_${sid}`);
          let token;
          try {
            const existing = await getDoc(keepRef);
            token = existing.exists() ? (existing.data().souvenirToken || makeSouvenirToken())
                                      : makeSouvenirToken();
          } catch { token = makeSouvenirToken(); }

          await setDoc(keepRef, {
            classCode: code, studentId: sid, studentName,
            filmURL: url, captions, completedAt: serverTimestamp(), souvenirToken: token,
          }, { merge: true });

          await setDoc(doc(db, 'classes', code, 'students', sid),
            { name: studentName, classCode: code,
              wildestDreams: { filmURL: url, souvenirToken: token, completedAt: serverTimestamp() } },
            { merge: true });

          if (!cancelled) {
            setSouvenir(wildestDreamsSouvenirLink(code, sid, token));
            setSaveNote('Saved. Yours to keep.');
          }
        } catch {
          if (!cancelled) setSaveNote('Your film is ready. It will save when you are back online.');
        }
      }
      if (!cancelled) setPhase('done');
    })();
    return () => { cancelled = true; };
  }, [phase, clips, captions, studentName, code, sid]);

  // An in-page screen, not window.confirm. A native dialog is unstyled, sizes its buttons to the
  // OS rather than to this mode's targets, and behaves unpredictably with a screen reader — and
  // per the app's own rules a modal dialog blocks everything until it is dismissed.
  const goHome = () => setPhase('leaving');
  const leaveNow = () => {
    clearStudentSession();
    setSessionType('standard');
    setCurrentScreen('home');
  };

  if (phase === 'leaving') {
    return (
      <Shell title="Leave Wildest Dreams?" lead="Your films are saved." clip="wd-leave">
        <button className="wd-btn wd-btn-quiet" onClick={() => setPhase('stops')}
                style={{ marginBottom:'0.75rem' }}>
          ← No, keep filming
        </button>
        <button className="wd-btn" onClick={leaveNow} style={{ background:'#B3261E' }}>
          Yes, leave
        </button>
      </Shell>
    );
  }

  // ── Welcome ──────────────────────────────────────────────────────────────
  if (phase === 'welcome') {
    return (
      <Shell title={WD_COPY.welcomeTitle} lead={WD_COPY.welcomeLead} clip="wd-welcome">
        <div style={{ display:'flex', flexDirection:'column', gap:'1rem', margin:'0.5rem 0 1.75rem' }}>
          {WD_COPY.welcomeSteps.map((s, i) => (
            <div key={i} style={{ display:'flex', alignItems:'center', gap:'1rem' }}>
              <WdSymbol name={s.symbol} fallback={s.icon} className="wd-step-ico" />
              <span style={{ fontSize:'1.2rem', fontWeight:700 }}>{s.text}</span>
            </div>
          ))}
        </div>
        <button className="wd-btn" onClick={() => setPhase('stops')}>{WD_COPY.start}</button>
        <button className="wd-skip" onClick={goHome} style={{ width:'100%' }}>Leave</button>
      </Shell>
    );
  }

  // ── Stop picker ──────────────────────────────────────────────────────────
  if (phase === 'stops') {
    // ⚠️⚠️ ALWAYS THE RECORDED CLIP. This was `filmedCount ? null : 'wd-pick'`, on the
    //    reasoning that a count cannot be recorded — so the moment a student filmed their
    //    first animal, the screen they return to after EVERY animal went robot. The count
    //    is on screen; not reading it aloud costs nothing and keeps the human voice.
    return (
      <Shell title={WD_COPY.pickStop} lead={filmedCount ? `You have filmed ${filmedCount}.` : null}
             clip="wd-pick">
        {WD_STOPS.map(s => {
          const done = !!clips[s.id];
          return (
            <button key={s.id} className={`wd-stop ${done ? 'wd-stop-done' : ''}`}
              // ⚠⚠ NO TAP ECHO HERE. This used to speak(s.name) as well, so a student heard
              //    "Kangaroo." and then, half a second later, "Watch the Kangaroo. Take your
              //    time." - the same name twice in the same voice. It was masked while the
              //    screen narration was still falling back to the synthesiser, because the two
              //    repetitions sounded like different things. The screen that opens names the
              //    animal in a full sentence, which is the better confirmation of the tap.
              //    ⚠️ Removing this does NOT mute the narration: armSpeech() sets gestureSeen
              //    on the first pointerdown anywhere in the mode, not on this speak() call.
              onClick={() => { setStop(s); setPhase('watch'); }}>
              <img src={s.image} alt="" />
              <span>
                <span className="wd-stop-name" style={{ display:'block' }}>{s.name}</span>
                <span className="wd-stop-sub">{done ? 'Filmed — tap to film again' : 'Tap to start'}</span>
              </span>
              {done && <span className="wd-tick" aria-hidden="true">✓</span>}
            </button>
          );
        })}

        {filmedCount > 0 && (
          <button className="wd-btn" style={{ marginTop:'1rem' }} onClick={() => { setFilmPct(0); setFilmError(''); setPhase('building'); }}>
            🎬 {WD_COPY.makeFilm}
          </button>
        )}
        <button className="wd-skip" onClick={goHome} style={{ width:'100%' }}>Leave</button>
      </Shell>
    );
  }

  // Counts what has been FILMED. The current animal is a ring, not a filled dot, so "doing" is
  // never read as "done" — see the note in Shell.
  const progress = {
    done:   filmedCount,
    total:  WD_STOPS.length,
    active: true,
    label:  `You have filmed ${filmedCount} of ${WD_STOPS.length} animals`,
  };

  // ── Watch ────────────────────────────────────────────────────────────────
  if (phase === 'watch' && stop) {
    return (
      <Shell title={`${WD_COPY.watchTitle} ${stop.name}`} lead={WD_COPY.watchLead}
             clip={['wd-watch', stop.voice, 'wd-watch-lead']}
             onBack={() => setPhase('stops')} backLabel="Animals" progress={progress}>
        <img src={stop.image} alt={stop.name}
             style={{ width:'100%', borderRadius:20, marginBottom:'1rem', display:'block' }} />

        {/* Real recorded audio, and only shown where a file actually exists. A button that plays
            nothing teaches a student the button is broken. */}
        {stop.sound && (
          <button className="wd-btn wd-btn-quiet" style={{ marginBottom:'0.75rem' }}
            onClick={() => playAnimalSound(stop.sound)}>
            🔊 Hear the {stop.name}
          </button>
        )}

        {/* No timer. A student decides when they have watched enough. */}
        <button className="wd-btn" onClick={() => { stopAnimalSound(); setPhase('choose'); }}>
          {WD_COPY.watchDone}
        </button>
      </Shell>
    );
  }

  // ── Choose ───────────────────────────────────────────────────────────────
  if (phase === 'choose' && stop) {
    return (
      <Shell title={WD_COPY.chooseTitle} clip="wd-choose" onBack={() => setPhase('watch')} backLabel={stop.name}
             progress={progress}>
        <div className="wd-grid">
          {WD_FOCUS.map(f => (
            // No `selected`: tapping navigates straight to filming, so a selected state would
            // never be seen. See the note in BigChoice.
            <BigChoice key={f.id} icon={f.icon} symbol={f.symbol} label={f.label} voice={f.voice}
              onClick={() => { setFocus(f); setPhase('film'); }} />
          ))}
        </div>
        {/* Choosing is skippable: a student may just want to film. */}
        <button className="wd-skip" style={{ width:'100%', marginTop:'0.75rem' }}
          onClick={() => { setFocus(null); setPhase('film'); }}>
          Just film
        </button>
      </Shell>
    );
  }

  // ── Film ─────────────────────────────────────────────────────────────────
  if (phase === 'film' && stop) {
    return (
      <Shell title={WD_COPY.filmTitle} lead={focus ? focus.label : stop.name}
             clip={['wd-film', focus ? focus.voice : stop.voice]}
             onBack={() => setPhase('choose')} backLabel="Back" progress={progress}>
        <Recorder
          onKeep={keepClip}
          onSkip={() => { setFocus(null); setSounds([]); setBoard(false); setPhase('stops'); }}
          skipLabel={WD_COPY.skip}
          // Sits directly beneath Start recording, at full strength. For a student who does not
          // speak this is the equivalent of the record button, not an extra.
          extraAction={
            <button className="wd-btn" style={{ marginBottom:'0.75rem', background:'#0B57D0' }}
              aria-expanded={showBoard} onClick={() => setBoard(b => !b)}>
              🔊 {WD_COPY.soundboard}
            </button>
          }
        />

        {showBoard && (
          <Soundboard selected={sounds} onToggle={setSounds} onClose={() => setBoard(false)} />
        )}
        {sounds.length > 0 && (
          <p className="wd-lead" style={{ marginTop:'0.75rem' }} role="status">
            On your film: <strong>{sounds.map(s => s.caption).join(' · ')}</strong>
          </p>
        )}
      </Shell>
    );
  }

  // ── Building ─────────────────────────────────────────────────────────────
  if (phase === 'building') {
    return (
      <Shell title="Making your film" lead="This takes about a minute. Keep this screen open." clip="wd-making">
        <div style={{ textAlign:'center', margin:'2rem 0' }}>
          <div style={{ fontSize:'4rem', fontWeight:800, color:'var(--wd-accent)' }} role="status"
               aria-live="polite">{filmPct}%</div>
        </div>
        <div style={{ height:16, background:'var(--wd-line)', borderRadius:8, overflow:'hidden' }}>
          <div style={{ height:'100%', width:`${filmPct}%`, background:'var(--wd-accent)', transition:'width 0.4s' }} />
        </div>
      </Shell>
    );
  }

  // ── Done ─────────────────────────────────────────────────────────────────
  return (
    // The lead is what gets read aloud, so it must not say "Here is your film" when the stitch
    // failed and there is no film on screen.
    // ⚠️ The two save notes a student can actually hear are recorded; the two that only
    //    appear after tapping Copy link are not, and fall back to 'wd-done' rather than to
    //    the synthesiser — the film is the news, not the clipboard.
    <Shell title={WD_FILM_TITLE}
           lead={filmURL ? (saveNote || 'Here is your film.')
                         : 'Your film could not be made this time. Every clip is saved.'}
           clip={filmURL ? (SAVE_NOTE_CLIP[saveNote] || 'wd-done') : 'wd-nofilm'}>
      {filmURL
        ? <video src={filmURL} controls playsInline
                 style={{ width:'100%', borderRadius:20, background:'#000', marginBottom:'1rem' }} />
        : <p className="wd-lead">Your film could not be made this time, but every clip is saved.</p>}
      {/* ── The reason ───────────────────────────────────────────────────────────────────
          ⚠️ Shown whether or not a film rendered, because the worst case is the half-success:
          a film that plays, with cards and no footage, and nothing on screen saying so.
          🚫 Never word this as though the student's work is gone — the clips are safe, and
          saying otherwise is the most alarming thing this screen could do. */}
      {filmError && (
        <div style={{ background:'#FFF4E5', border:'2px solid #E8B33C', borderRadius:16,
                      padding:'0.9rem 1rem', marginBottom:'1rem' }}>
          <p className="wd-lead" style={{ margin:0, color:'#5A3E00' }}>{filmError}</p>
          <p style={{ margin:'0.5rem 0 0', fontSize:'0.9rem', color:'#5A3E00' }}>
            Every clip you filmed is still saved. You can try making the film again.
          </p>
        </div>
      )}
      {filmURL && (
        <a className="wd-btn" href={filmURL} download={`${WD_FILM_TITLE}.webm`}
           style={{ textDecoration:'none', marginBottom:'0.75rem' }}>
          ⬇ Save my film
        </a>
      )}
      {/* ── The keepsake link ────────────────────────────────────────────────────────────
          ⚠️ "Save my film" above downloads to THIS device, which is usually a borrowed school
          tablet that gets wiped. That is why the download alone was never enough: students
          walked away with nothing. This link resolves through Firestore, so it keeps working
          after the film is re-made, and it is the thing a teacher or parent can keep.
          Written in plain text as well as a button, because a student may be photographing the
          screen or reading it to someone who writes it down. */}
      {souvenir && (
        <div style={{ background:'var(--wd-card, #fff)', border:'2px solid var(--wd-line)', borderRadius:16, padding:'1rem', marginBottom:'0.75rem' }}>
          <p className="wd-lead" style={{ marginTop:0, marginBottom:'0.6rem' }}>
            <strong>Keep this link.</strong> It opens your film again later, on any device.
          </p>
          <p style={{ wordBreak:'break-all', fontSize:'0.85rem', margin:'0 0 0.75rem', color:'var(--wd-ink, #222)' }}>{souvenir}</p>
          <button className="wd-btn" style={{ marginBottom:0 }}
            onClick={() => {
              navigator.clipboard?.writeText(souvenir)
                .then(() => setSaveNote('Link copied.'))
                .catch(() => setSaveNote('Write the link down to keep it.'));
            }}>
            📋 Copy my link
          </button>
        </div>
      )}

      {/* ⚠️ The copy above tells the student they can try again, so there has to be a way to.
          Only offered when something went wrong — a student with a good film has no reason to
          re-stitch it, and the whole mode is built on one idea per screen. */}
      {(filmError || !filmURL) && (
        <button className="wd-btn" onClick={() => { setFilmPct(0); setFilmError(''); setPhase('building'); }}>
          🎬 Make my film again
        </button>
      )}

      <button className="wd-btn wd-btn-quiet" onClick={() => setPhase('stops')}>
        Film another animal
      </button>
      <button className="wd-skip" onClick={goHome} style={{ width:'100%' }}>Finish</button>
    </Shell>
  );
}
