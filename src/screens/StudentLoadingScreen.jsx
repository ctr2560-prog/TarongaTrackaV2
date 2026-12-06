import { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';

const MESSAGES = [
  'Preparing your adventure…',
  'Loading animal missions',
  'Saving questions for offline use',
  'Getting your zoo map ready',
  'Almost ready…',
];

// ⚠️⚠️ THIS RAN FOR EVERY STUDENT IN EVERY MODE AND IT WAS 11.8MB OF PNGs. A ZooSnooz,
//    ZooYard, Evolve or Wildest Dreams student downloaded the whole Gorilla Whopper Rush
//    art set on the loading screen, for a mission their programme does not contain —
//    including four arm sprites the game never draws and a customer it never uses.
// ✅ The files are sized .webp now (11.7MB -> 380KB) and the list is gated on the
//    programme below, so the cost is paid by the students who will actually reach it.
// 🚫 Do not add an asset here without checking it is drawn. Nothing on this screen reports
//    a failure, so a file that 404s here is invisible — and a file that loads and is never
//    used is invisible too, which is how the arm sprites survived.
const PRELOAD_IMAGES = [
  '/gorilla-game/Customer1_neutral.webp',
  '/gorilla-game/Customer1_happy.webp',
  '/gorilla-game/Customer1_angry.webp',
  '/gorilla-game/Customer2_neutral.webp',
  '/gorilla-game/Customer2_happy.webp',
  '/gorilla-game/Customer2_angry.webp',
  '/gorilla-game/Customer3-neutral.webp',
  '/gorilla-game/Customer3-happy.webp',
  '/gorilla-game/Customer3-angry.webp',
  '/gorilla-game/icon-leaves.webp',
  '/gorilla-game/icon-bamboo.webp',
  '/gorilla-game/icon-fruit.webp',
  '/gorilla-game/icon-termite.webp',
  '/gorilla-game/server_body_idle.webp',
  '/gorilla-game/background.webp',
];

export default function StudentLoadingScreen() {
  const { setCurrentScreen, studentName, studentPreloadError, sessionType } = useApp();
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    // Cache the gorilla mission's art before the student reaches that station — the zoo's
    // signal is patchy and the station is a long walk from here.
    // ⚠️ Tracka Trek only. An absent sessionType IS Tracka Trek (see CreateClassScreen), so
    //    the test must accept both, exactly as the redirect below does.
    if (!sessionType || sessionType === 'standard') {
      PRELOAD_IMAGES.forEach(src => {
        const img = new Image();
        img.src = src;
      });
    }

    const timers = [
      setTimeout(() => setPhase(1), 600),
      setTimeout(() => setPhase(2), 1200),
      setTimeout(() => setPhase(3), 1800),
      setTimeout(() => setPhase(4), 2400),
      // ⚠️ Tracka Trek starts with the five-question pre-test, everything else goes
      //    straight to the map. 'standard' AND an absent sessionType both mean Tracka Trek —
      //    see CreateClassScreen. The pre-test sends them on to the map itself, and bounces
      //    anyone who has already sat it.
      setTimeout(() => setCurrentScreen(
        (!sessionType || sessionType === 'standard') ? 'preTest' : 'map'), 3200),
    ];
    return () => timers.forEach(clearTimeout);
  }, [setCurrentScreen, sessionType]);

  return (
    <div style={{ position:'fixed', inset:0, background:'linear-gradient(160deg,#071A0C 0%,#0D3320 50%,#0A2010 100%)', display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', gap:'1.75rem', padding:'2rem' }}>
      <img src="images/logo.png" alt="Taronga Tracka"
        style={{ width:'clamp(150px,38vw,210px)', height:'auto', filter:'drop-shadow(0 4px 16px rgba(0,0,0,0.5))' }}
        onError={e => e.target.style.display='none'} />
      <div style={{ textAlign:'center' }}>
        <div style={{ fontSize:'clamp(1rem,3vw,1.2rem)', color:'rgba(255,255,255,0.92)', fontWeight:600, marginBottom:'0.4rem' }}>
          {MESSAGES[Math.min(phase, MESSAGES.length - 1)]}
        </div>
        <div style={{ fontSize:'0.78rem', color:'rgba(255,255,255,0.4)' }}>
          Hi {studentName}!
        </div>
      </div>
      <div style={{ display:'flex', gap:'0.5rem' }}>
        {MESSAGES.map((_, i) => (
          <div key={i} style={{ width:'8px', height:'8px', borderRadius:'50%', background: i <= phase ? '#4ade80' : 'rgba(255,255,255,0.18)', transition:'background 0.3s' }} />
        ))}
      </div>
      {studentPreloadError && (
        <div style={{ background:'rgba(250,200,0,0.12)', border:'1px solid rgba(250,200,0,0.35)', borderRadius:'8px', padding:'0.65rem 1.1rem', color:'rgba(255,220,80,0.92)', fontSize:'0.8rem', maxWidth:'300px', textAlign:'center' }}>
          {studentPreloadError}
        </div>
      )}
    </div>
  );
}
