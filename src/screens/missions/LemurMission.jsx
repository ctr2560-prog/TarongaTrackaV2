import { useState, useRef, useEffect, useCallback } from 'react';
import { useApp } from '../../context/AppContext';
import { useStudent } from '../../context/StudentContext';
import { getStageQuestions } from '../../utils/helpers';
import MathsCalculator from '../../components/MathsCalculator';
import StudentGuide from '../../components/StudentGuide';

const BEHAVIOURS = [
  { key:'feeding', label:'Feeding', index:0, color:'#6EE7A0' },
  { key:'resting', label:'Resting', index:1, color:'#B87FFF' },
  { key:'moving',  label:'Moving',  index:2, color:'#F87FD6' },
  { key:'social',  label:'Social',  index:3, color:'#67D8F7' },
];

const LEMUR_BEATS = [
  { id:'sunbathing', label:'Sun Pose', color:'#FFD93D', glow:'rgba(255,217,61,0.6)',  dark:'#8B7000' },
  { id:'foraging',   label:'Foraging', color:'#6EE7A0', glow:'rgba(110,231,160,0.6)', dark:'#1A6B3C' },
  { id:'leaping',    label:'Leaping',  color:'#F87FD6', glow:'rgba(248,127,214,0.6)', dark:'#801060' },
  { id:'calling',    label:'Calling',  color:'#67D8F7', glow:'rgba(103,216,247,0.6)', dark:'#0A5F7A' },
  { id:'resting',    label:'Resting',  color:'#B87FFF', glow:'rgba(184,127,255,0.6)', dark:'#5A1AAF' },
];

const LEMUR_REAL_PCT = { sunbathing:24, foraging:32, leaping:20, calling:12, resting:12 };

const DUR = '0.52s ease-in-out 1';
function poseAnims(lane) {
  if (lane === 0) return { body:`lemurBaskBody ${DUR}`,   armL:`lemurBaskArmL ${DUR}`,   armR:`lemurBaskArmR ${DUR}`,   legL:`lemurBaskLegL ${DUR}`,   legR:`lemurBaskLegR ${DUR}` };
  if (lane === 1) return { body:`lemurForageBody ${DUR}`, armL:`lemurForageArmL ${DUR}`, armR:`lemurForageArmR ${DUR}`, legL:`lemurForageLegL ${DUR}`, legR:`lemurForageLegR ${DUR}` };
  if (lane === 2) return { body:`lemurLeapBody ${DUR}`,   armL:`lemurLeapArmL ${DUR}`,   armR:`lemurLeapArmR ${DUR}`,   legL:`lemurLeapLegL ${DUR}`,   legR:`lemurLeapLegR ${DUR}` };
  if (lane === 3) return { body:`lemurCallBody ${DUR}`,   armL:`lemurCallArmL ${DUR}`,   armR:`lemurCallArmR ${DUR}`,   legL:`lemurCallLegL ${DUR}`,   legR:`lemurCallLegR ${DUR}` };
  if (lane === 4) return { body:`lemurRestBody ${DUR}`,   armL:`lemurRestArmL ${DUR}`,   armR:`lemurRestArmR ${DUR}`,   legL:`lemurRestLegL ${DUR}`,   legR:`lemurRestLegR ${DUR}` };
  return { body:'lemurSway 0.65s ease-in-out infinite alternate', armL:'lemurArmL 0.65s ease-in-out infinite alternate', armR:'lemurArmR 0.65s ease-in-out infinite alternate', legL:null, legR:null };
}

// ⚠️ `glow` is for the DANCE FLOOR. The purple halo and the pulsing lemurGlow animation are
//    built for the neon playfield; on the white observation card they read as a smudge
//    behind the animal. 🚫 Do not delete the glow to fix that — turn it off at the call
//    site, or the dance screen loses the thing that makes the dancer feel lit.
function LemurDancer({ anim = 'sway', size = 130, tapLane = null, tapKey = 0, glow = true }) {
  const posing = tapLane !== null;
  const a = posing ? poseAnims(tapLane) : {
    body: anim==='spin'?'lemurSpin 0.7s cubic-bezier(0.4,0,0.2,1) 1':anim==='jump'?'lemurJump 0.55s ease-out 1':anim==='shrug'?'lemurShrug 0.5s ease-in-out 1':'lemurSway 0.65s ease-in-out infinite alternate',
    armL:'lemurArmL 0.65s ease-in-out infinite alternate',
    armR:'lemurArmR 0.65s ease-in-out infinite alternate',
    legL:null, legR:null,
  };
  return (
    <div style={{ width:size, height:size*1.33, position:'relative',
      ...(glow ? { animation:'lemurGlow 2.2s ease-in-out infinite', filter:'drop-shadow(0 4px 20px rgba(155,48,255,0.5))' }
               : { filter:'drop-shadow(0 3px 8px rgba(20,40,25,0.18))' }) }}>
      <svg key={tapKey} viewBox="-20 0 160 160" width={size} height={size*1.33} style={{ animation:a.body, transformOrigin:'60px 100px', display:'block' }}>
        <g style={{ animation:'lemurTailWag 0.75s ease-in-out infinite alternate', transformOrigin:'78px 130px' }}>
          {/* ⚠️ THE RINGS ARE THE ANIMAL. A ring-tailed lemur's tail carries about thirteen
              crisp black-and-white bands and is longer and thicker than its body — it is the
              one feature nobody mistakes. This was a 13px white line under a ROUND-capped
              black dash, which rounded every band into a soft blob and read as stitching.
              `strokeLinecap="butt"` is what makes a band a band.
              🚫 Do not put round caps back on the dashed stroke. */}
          <path d="M78 130 C105 118 112 92 106 68 C100 46 86 38 78 46 C70 54 74 70 76 84 C78 96 72 112 68 122" fill="none" stroke="#F4F1E8" strokeWidth="15" strokeLinecap="round"/>
          <path d="M78 130 C105 118 112 92 106 68 C100 46 86 38 78 46 C70 54 74 70 76 84 C78 96 72 112 68 122" fill="none" stroke="#1A1B20" strokeWidth="15" strokeLinecap="butt" strokeDasharray="8 8"/>
        </g>
        <g key={`al-${tapKey}`} style={{ animation:a.armL, transformOrigin:'34px 96px' }}>
          <path d="M34 96 C20 78 10 62 6 50" fill="none" stroke="#95938C" strokeWidth="9" strokeLinecap="round"/>
          <circle cx="6" cy="50" r="6" fill="#95938C"/>
          <line x1="6" y1="50" x2="0"  y2="44" stroke="#95938C" strokeWidth="3.5" strokeLinecap="round"/>
          <line x1="6" y1="50" x2="4"  y2="42" stroke="#95938C" strokeWidth="3.5" strokeLinecap="round"/>
          <line x1="6" y1="50" x2="10" y2="43" stroke="#95938C" strokeWidth="3.5" strokeLinecap="round"/>
        </g>
        <ellipse cx="60" cy="110" rx="24" ry="30" fill="#9C9A93"/>
        <ellipse cx="60" cy="108" rx="14" ry="22" fill="#8A8880"/>
        <ellipse cx="60" cy="113" rx="13" ry="18" fill="#F0EDE3"/>
        <g key={`ar-${tapKey}`} style={{ animation:a.armR, transformOrigin:'86px 96px' }}>
          <path d="M86 96 C100 78 110 62 114 50" fill="none" stroke="#95938C" strokeWidth="9" strokeLinecap="round"/>
          <circle cx="114" cy="50" r="6" fill="#95938C"/>
          <line x1="114" y1="50" x2="120" y2="44" stroke="#95938C" strokeWidth="3.5" strokeLinecap="round"/>
          <line x1="114" y1="50" x2="116" y2="42" stroke="#95938C" strokeWidth="3.5" strokeLinecap="round"/>
          <line x1="114" y1="50" x2="110" y2="43" stroke="#95938C" strokeWidth="3.5" strokeLinecap="round"/>
        </g>
        <g key={`ll-${tapKey}`} style={{ animation:a.legL||undefined, transformOrigin:'50px 138px' }}>
          <path d="M50 138 C46 148 40 154 36 158" fill="none" stroke="#95938C" strokeWidth="9" strokeLinecap="round"/>
          <ellipse cx="34" cy="158" rx="10" ry="5" fill="#7C7A73" transform="rotate(-10,34,158)"/>
        </g>
        <g key={`lr-${tapKey}`} style={{ animation:a.legR||undefined, transformOrigin:'70px 138px' }}>
          <path d="M70 138 C74 148 80 154 84 158" fill="none" stroke="#95938C" strokeWidth="9" strokeLinecap="round"/>
          <ellipse cx="86" cy="158" rx="10" ry="5" fill="#7C7A73" transform="rotate(10,86,158)"/>
        </g>
        <ellipse cx="60" cy="54" rx="26" ry="28" fill="#9C9A93"/>
        {/* ⚠️ Big round ears set HIGH and WIDE, with a pale fluffy inner. They were small
            ellipses tucked against the side of the head at eye level, which is a mouse. */}
        <ellipse cx="34" cy="26" rx="13" ry="12.5" fill="#85837C" transform="rotate(-18,34,26)"/>
        <ellipse cx="34" cy="27" rx="8.5" ry="8" fill="#EFE9DA" transform="rotate(-18,34,27)"/>
        <ellipse cx="86" cy="26" rx="13" ry="12.5" fill="#85837C" transform="rotate(18,86,26)"/>
        <ellipse cx="86" cy="27" rx="8.5" ry="8" fill="#EFE9DA" transform="rotate(18,86,27)"/>
        <ellipse cx="60" cy="52" rx="20" ry="22" fill="#F8F5ED"/>
        {/* ⚠️⚠️ THESE ARE EYE PATCHES, NOT SUNGLASSES. The face was two black triangles
            joined by a black bridge bar across the nose, which is a pair of shades — and
            with the muddy beige palette the whole animal read as a mouse wearing them.
            A ring-tailed lemur has a WHITE face with a soft ROUNDED black patch around each
            eye, a black nose, and gold eyes inside the black.
            🚫 Never join the two patches with a bar. The bridge is what made it eyewear. */}
        <ellipse cx="43" cy="50" rx="12" ry="13" fill="#1A1B20" transform="rotate(-10,43,50)"/>
        <ellipse cx="77" cy="50" rx="12" ry="13" fill="#1A1B20" transform="rotate(10,77,50)"/>
        {tapLane===4
          ? (<><path d="M36 50 Q43 55 50 50" fill="none" stroke="#C9C4B6" strokeWidth="2.6" strokeLinecap="round"/><path d="M70 50 Q77 55 84 50" fill="none" stroke="#C9C4B6" strokeWidth="2.6" strokeLinecap="round"/></>)
          : (<><circle cx="43" cy="50" r="7" fill="#C98A22"/><circle cx="77" cy="50" r="7" fill="#C98A22"/><circle cx="43" cy="50" r="5.4" fill="#F5C454"/><circle cx="77" cy="50" r="5.4" fill="#F5C454"/><circle cx="43" cy="50" r="3" fill="#0A0A0C"/><circle cx="77" cy="50" r="3" fill="#0A0A0C"/><circle cx="45" cy="47.6" r="1.7" fill="rgba(255,255,255,0.9)"/><circle cx="79" cy="47.6" r="1.7" fill="rgba(255,255,255,0.9)"/></>)
        }
        {/* ⚠️ The muzzle PROTRUDES. A lemur has a fox-like snout; a flat disc on the front
            of a round head is a mouse again. The darker ellipse behind it is the shadow
            that gives it depth. */}
        <ellipse cx="60" cy="67" rx="11.5" ry="9.5" fill="#D9D4C6"/>
        <ellipse cx="60" cy="65.5" rx="10.5" ry="8.5" fill="#F7F4EC"/>
        {/* black nose, the third of the three markings that name the animal */}
        <ellipse cx="60" cy="61.5" rx="5" ry="3.8" fill="#1A1B20"/>
        <circle cx="57.8" cy="62" r="1" fill="#000" opacity="0.55"/>
        <circle cx="62.2" cy="62" r="1" fill="#000" opacity="0.55"/>
        {tapLane===3 ? <ellipse cx="60" cy="73" rx="7" ry="5" fill="#8B2020"/> : tapLane===1 ? <ellipse cx="60" cy="72" rx="4" ry="3.5" fill="#8B2020" style={{ animation:'lemurForageChew 0.35s ease-in-out infinite' }}/> : tapLane===4 ? <path d="M55 72 Q60 70 65 72" fill="none" stroke="#777" strokeWidth="2" strokeLinecap="round"/> : <path d="M53 70 Q60 76 67 70" fill="none" stroke="#777" strokeWidth="2" strokeLinecap="round"/>}
        {tapLane===0 && (<g opacity="0.85">{[0,45,90,135,180,225,270,315].map((deg,i)=>(<line key={i} x1={60+Math.cos(deg*Math.PI/180)*32} y1={30+Math.sin(deg*Math.PI/180)*32} x2={60+Math.cos(deg*Math.PI/180)*42} y2={30+Math.sin(deg*Math.PI/180)*42} stroke="#FFD93D" strokeWidth="3" strokeLinecap="round"/>))}<circle cx="60" cy="30" r="10" fill="#FFD93D" opacity="0.7"/></g>)}
        {tapLane===1 && (<g><ellipse cx="43" cy="69" rx="8" ry="5" fill="#4EC87A" transform="rotate(-20,43,69)"/><ellipse cx="38" cy="65" rx="5" ry="3.5" fill="#3DB860" transform="rotate(-40,38,65)"/></g>)}
        {tapLane===4 && (<g><text x="75" y="32" fontSize="10" fontWeight="bold" fill="#B87FFF" style={{ animation:'lemurZzzFloat 1.2s ease-out 1', opacity:0 }}>z</text><text x="83" y="20" fontSize="13" fontWeight="bold" fill="#C8A0FF" style={{ animation:'lemurZzzFloat 1.2s ease-out 0.2s 1', opacity:0 }}>z</text><text x="92" y="10" fontSize="16" fontWeight="bold" fill="#D4B8FF" style={{ animation:'lemurZzzFloat 1.2s ease-out 0.4s 1', opacity:0 }}>Z</text></g>)}
        {tapLane===3 && (<g opacity="0.7"><path d="M74 58 Q82 54 82 62 Q82 70 74 66" fill="none" stroke="#67D8F7" strokeWidth="2.5" strokeLinecap="round"/><path d="M77 52 Q90 46 90 62 Q90 78 77 72" fill="none" stroke="#67D8F7" strokeWidth="2" strokeLinecap="round" opacity="0.6"/></g>)}
      </svg>
    </div>
  );
}

function buildNoteQueue() {
  const raw = [
    [0,1200],[1,1900],[0,2700],[2,3100],[1,3800],[0,4400],[3,4900],[1,5500],[0,6000],[2,6400],[1,7000],[3,7500],[0,8000],
    [4,8700],[4,9400],[3,10200],[1,10800],[2,11200],[3,11900],[0,12400],[2,13000],[3,13600],[1,14200],[2,14700],[3,15200],[0,15600],[2,16200],[1,16700],
    [3,17200],[2,17700],[3,18200],[1,18700],[0,19200],[2,19800],[4,20600],[4,21400],
    [0,22000],[1,22300],[2,22600],[3,22900],[0,23400],[1,23700],[2,24200],[3,24500],[0,24900],[1,25300],[2,25600],[3,26000],
    [1,27000],[0,27700],[1,28500],[3,29100],[1,29900],[0,30500],[2,31200],[1,31900],[0,32500],[3,33100],
    [4,33800],[4,34500],[2,35200],[0,35700],[3,36100],[1,36500],[2,36900],[0,37300],[3,37700],[1,38100],[4,38500],[2,38900],[0,39300],[1,39700],
    [2,40100],[3,40500],[0,40900],[1,41300],[2,41700],[3,42100],[0,42500],[1,42900],[4,43300],[2,43700],[1,44200],
  ];
  let nid = 0;
  return raw.map(([lane, time]) => ({ id: nid++, lane, spawnTime: time - 1600 })).sort((a, b) => a.spawnTime - b.spawnTime);
}

export default function LemurMission() {
  const { setCurrentScreen, classStage, classSubject } = useApp();
  const {
    currentAnimal, showResult, setShowResult, isCorrect,
    setIsProcessingAnswer, handleQuizAnswer, handleNextQuestion,
  } = useStudent();

  // ── Observe phase ──────────────────────────────────────────────────────────
  const [schlPhase,    setSchlPhase]    = useState('observe'); // 'observe' | 'game' | 'question'
  const [counts,       setCounts]       = useState({ feeding:0, resting:0, moving:0, social:0 });
  const [cooldown,     setCooldown]     = useState({});
  const [timerOn,      setTimerOn]      = useState(false);
  const [timerDone,    setTimerDone]    = useState(false);
  const [timeLeft,     setTimeLeft]     = useState(30);

  // ── Game phase ─────────────────────────────────────────────────────────────
  const [gamePhase,    setGamePhase]    = useState('intro'); // 'intro'|'playing'|'results'
  const [score,        setScore]        = useState(0);
  const [combo,        setCombo]        = useState(0);
  const [maxCombo,     setMaxCombo]     = useState(0);
  const [gameTimer,    setGameTimer]    = useState(45);
  const [notes,        setNotes]        = useState([]);
  const [feedback,     setFeedback]     = useState([]);
  const [hits,         setHits]         = useState({});
  const [misses,       setMisses]       = useState(0);
  const [tapFlash,     setTapFlash]     = useState(null);
  const [tapCount,     setTapCount]     = useState(0);
  const gameRef    = useRef(null);
  const intervalRef = useRef(null);

  const isEnglish = classSubject === 'english';

  const q = getStageQuestions(currentAnimal, classStage, classSubject)[0];
  const maxCount = Math.max(...BEHAVIOURS.map(b => counts[b.key]));
  const computedCorrect = BEHAVIOURS.findIndex(b => counts[b.key] === maxCount);

  // ── Observe timer ─────────────────────────────────────────────────────────
  useEffect(() => {
    if (!timerOn || timerDone) return;
    if (timeLeft <= 0) { setTimerDone(true); return; }
    const t = setTimeout(() => setTimeLeft(s => s - 1), 1000);
    return () => clearTimeout(t);
  }, [timeLeft, timerOn, timerDone]);

  // ── Cleanup on unmount ────────────────────────────────────────────────────
  useEffect(() => {
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, []);

  // ── Skip observe phase for English ────────────────────────────────────────
  useEffect(() => {
    if (isEnglish) { setGamePhase('intro'); setSchlPhase('game'); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const tapBehaviour = (key) => {
    if (!timerOn || timerDone) return;
    if (cooldown[key]) return;
    setCounts(c => ({ ...c, [key]: c[key] + 1 }));
    setCooldown(cd => ({ ...cd, [key]: true }));
    setTimeout(() => setCooldown(cd => ({ ...cd, [key]: false })), 300);
  };

  const startGame = useCallback(() => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    const queue = buildNoteQueue();
    gameRef.current = { noteQueue: queue, activeNotes: [], score: 0, combo: 0, maxCombo: 0, hits: {}, misses: 0, startTime: Date.now(), feedbackId: 0 };
    setScore(0); setCombo(0); setMaxCombo(0); setGameTimer(45); setNotes([]); setFeedback([]); setHits({}); setMisses(0);
    setGamePhase('playing');
    intervalRef.current = setInterval(() => {
      const g = gameRef.current;
      if (!g) return;
      const elapsed = Date.now() - g.startTime;
      while (g.noteQueue.length > 0 && g.noteQueue[0].spawnTime <= elapsed) {
        const n = g.noteQueue.shift();
        g.activeNotes.push({ ...n, spawnedAt: Date.now(), progress: 0 });
      }
      const now = Date.now();
      g.activeNotes = g.activeNotes.map(n => {
        const p = Math.min(1.15, (now - n.spawnedAt) / 1600);
        if (p >= 1.0 && n.state !== 'hit' && n.state !== 'missed') { g.misses++; g.combo = 0; return { ...n, progress: p, state: 'missed' }; }
        return { ...n, progress: p };
      }).filter(n => n.progress < 1.15);
      const tl = Math.max(0, 45 - Math.floor(elapsed / 1000));
      setNotes([...g.activeNotes]); setScore(g.score); setCombo(g.combo); setGameTimer(tl);
      if (elapsed >= 45000 && g.noteQueue.length === 0) {
        clearInterval(intervalRef.current); intervalRef.current = null;
        setHits({ ...g.hits }); setMisses(g.misses); setMaxCombo(g.maxCombo); setGamePhase('results');
      }
    }, 32);
  }, []);

  const tapLane = useCallback((laneIdx) => {
    const g = gameRef.current;
    if (!g) return;
    setTapFlash(laneIdx); setTapCount(c => c + 1);
    setTimeout(() => setTapFlash(prev => prev === laneIdx ? null : prev), 500);
    const candidates = g.activeNotes.filter(n => n.lane === laneIdx && n.state !== 'hit' && n.state !== 'missed' && n.progress >= 0.65 && n.progress <= 1.0);
    if (!candidates.length) return;
    candidates.sort((a, b) => Math.abs(a.progress - 0.85) - Math.abs(b.progress - 0.85));
    const note = candidates[0];
    const accuracy = Math.abs(note.progress - 0.85);
    let pts, label, labelColor;
    if (accuracy < 0.05)      { pts = 100; label = '✨ PERFECT'; labelColor = '#FFD93D'; }
    else if (accuracy < 0.10) { pts = 75;  label = '🎯 GREAT';   labelColor = '#6EE7A0'; }
    else                       { pts = 50;  label = '👍 GOOD';    labelColor = '#F87FD6'; }
    g.combo++; if (g.combo > g.maxCombo) g.maxCombo = g.combo;
    const mult = Math.min(8, 1 + Math.floor(g.combo / 8));
    g.score += pts * mult;
    g.hits[LEMUR_BEATS[laneIdx].id] = (g.hits[LEMUR_BEATS[laneIdx].id] || 0) + 1;
    note.state = 'hit'; note.hitAt = note.progress;
    const fid = g.feedbackId++;
    setFeedback(prev => [...prev.slice(-6), { id: fid, label, labelColor, lane: laneIdx, pts: pts * mult }]);
    setTimeout(() => setFeedback(prev => prev.filter(f => f.id !== fid)), 900);
  }, []);

  const handleWriteStory = useCallback(() => {
    const BEAT_STORY = {
      sunbathing: 'basked in the warm sun',
      foraging:   'searched for food',
      leaping:    'leapt between branches',
      calling:    'called out across the trees',
      resting:    'curled up to rest',
    };
    const moments = LEMUR_BEATS
      .filter(b => (hits[b.id] || 0) > 0)
      .sort((a, b) => (hits[b.id] || 0) - (hits[a.id] || 0))
      .slice(0, 3)
      .map(b => ({ label: b.label, color: b.color, story: BEAT_STORY[b.id] }));
    localStorage.setItem('lemurDanceMoments', JSON.stringify(moments));
    handleQuizAnswer(0, 0, 0);
    handleNextQuestion(1);
  }, [hits, handleQuizAnswer, handleNextQuestion]);

  // ── PHASE: OBSERVE ────────────────────────────────────────────────────────
  if (schlPhase === 'observe') {
    return (
      <div style={{ position:'fixed', inset:0, background:'var(--mist-light)', display:'flex', flexDirection:'column' }}>
        <div style={{ background:'linear-gradient(135deg,var(--jungle-deep) 0%,var(--jungle-mid) 100%)', padding:'0.6rem 1rem', flex:'0 0 auto', zIndex:100 }}>
          <div style={{ maxWidth:'900px', margin:'0 auto', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
            <button onClick={() => setCurrentScreen('map')} style={{ background:'rgba(255,255,255,0.15)', border:'none', color:'white', padding:'0.5rem 1rem', borderRadius:'var(--t-r-pill)', cursor:'pointer', fontSize:'0.85rem', fontWeight:600 }}>← Back</button>
            <img src="images/logo.png" alt="Taronga Tracka" style={{ height:'45px', width:'auto' }} onError={e => e.target.style.display='none'} />
            <div style={{ width:'70px' }} />
          </div>
        </div>
        <div style={{ flex:'1 1 0', minHeight:0, overflowY:'auto', width:'100%', paddingTop:'1rem', paddingBottom:'1rem', paddingLeft:'max(1rem, calc((100% - 560px) / 2))', paddingRight:'max(1rem, calc((100% - 560px) / 2))' }}>
          {/* ⚠️⚠️ THE FOUR BEHAVIOURS ALREADY CARRY THE DANCE GAME'S LANE COLOURS and this
              screen rendered every one of them flat grey. Feeding is the Foraging lane's
              green, Resting the Resting lane's purple, Moving the Leaping lane's pink,
              Social the Calling lane's blue — so using them here teaches the colour language
              a few minutes before the game relies on it, for free.
              🚫 Do not restyle these with a neutral palette again. The colours are in
                 BEHAVIOURS for a reason. */}
          <div style={{ background:'white', borderRadius:'var(--t-r-md)', padding:'1.1rem 1.2rem 1.2rem', boxShadow:'var(--t-shadow-md)', marginBottom:'1rem', textAlign:'center' }}>
            <div style={{ display:'flex', justifyContent:'center', marginBottom:'0.1rem' }}>
              <LemurDancer anim="sway" size={78} glow={false} />
            </div>
            <h2 style={{ fontSize:'1.3rem', fontWeight:700, color:'var(--jungle-deep)', margin:'0 0 0.25rem' }}>Lemur Activity Tracker</h2>
            <p style={{ fontSize:'0.85rem', color:'#5c6b60', margin:0, lineHeight:1.5 }}>
              {!timerOn ? 'Watch the lemurs for 30 seconds and tap what you see. This is how a real keeper records an ethogram.'
                : timerDone ? 'Observation complete - review your tally, then play the game!'
                : 'Tap a behaviour every time you see it.'}
            </p>
          </div>

          {!timerDone && (
            <div style={{ background:'white', borderRadius:'var(--t-r-md)', padding:'1.3rem 1.2rem', boxShadow:'var(--t-shadow-md)', marginBottom:'1rem' }}>
              {/* ⚠️ A RING, NOT A BARE NUMBER. Thirty seconds of "29... 28..." gives a student
                  no sense of how much of the observation is left. 🚫 `pathLength={1}` keeps
                  the dash maths in fractions — do not hardcode the circumference. */}
              <div style={{ display:'flex', justifyContent:'center', marginBottom:'1.1rem' }}>
                <div style={{ position:'relative', width:138, height:138 }}>
                  <svg viewBox="0 0 120 120" style={{ width:138, height:138, transform:'rotate(-90deg)', display:'block' }}>
                    <circle cx="60" cy="60" r="52" fill="none" stroke="#ECEAF0" strokeWidth="9" />
                    <circle cx="60" cy="60" r="52" fill="none" strokeWidth="9" strokeLinecap="round"
                      stroke={timeLeft <= 10 && timerOn ? '#ef4444' : 'var(--jungle-deep)'}
                      pathLength={1} strokeDasharray="1"
                      strokeDashoffset={timerOn ? 1 - (timeLeft / 30) : 0}
                      style={{ transition:'stroke-dashoffset 0.95s linear, stroke 0.3s' }} />
                  </svg>
                  <div style={{ position:'absolute', inset:0, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center' }}>
                    <div style={{ fontSize:'2.9rem', fontWeight:800, lineHeight:1, fontVariantNumeric:'tabular-nums',
                      color: timeLeft <= 10 && timerOn ? '#ef4444' : 'var(--jungle-deep)' }}>{timerOn ? timeLeft : 30}</div>
                    <div style={{ fontSize:'0.62rem', fontWeight:700, letterSpacing:'0.12em', textTransform:'uppercase', color:'#9aa49d', marginTop:2 }}>seconds</div>
                  </div>
                </div>
              </div>

              {!timerOn ? (
                <>
                  {/* ⚠️ The four behaviours are shown BEFORE the clock starts. A student who
                      meets them for the first time at second 29 has already missed half the
                      observation looking for the right button. */}
                  <p style={{ fontSize:'0.68rem', fontWeight:800, letterSpacing:'0.12em', textTransform:'uppercase', color:'#9aa49d', margin:'0 0 0.6rem', textAlign:'center' }}>Watch for these four</p>
                  <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0.55rem', marginBottom:'1.2rem' }}>
                    {BEHAVIOURS.map(b => (
                      <div key={b.key} style={{ display:'flex', alignItems:'center', gap:'0.55rem', padding:'0.6rem 0.7rem', borderRadius:'12px', background:`${b.color}1A`, border:`1px solid ${b.color}55` }}>
                        <span style={{ width:11, height:11, borderRadius:'50%', background:b.color, flexShrink:0 }} />
                        <span style={{ fontSize:'0.85rem', fontWeight:700, color:'var(--jungle-deep)' }}>{b.label}</span>
                      </div>
                    ))}
                  </div>
                  <button onClick={() => setTimerOn(true)}
                    style={{ width:'100%', padding:'1.05rem', borderRadius:'var(--t-r-pill)', border:'none', background:'linear-gradient(135deg,#2A8A40,#1E6A30)', color:'white', fontWeight:800, fontSize:'1.05rem', cursor:'pointer', textTransform:'uppercase', letterSpacing:'0.1em', boxShadow:'0 6px 18px rgba(30,100,50,0.35)' }}>
                    Start Observation
                  </button>
                </>
              ) : (
                /* ⚠️ Each tally is a big coloured target with its own count. They were four
                    identical grey boxes with a grey number, and on a tap the only feedback
                    was a 5% shrink. */
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0.7rem' }}>
                  {BEHAVIOURS.map(b => {
                    const hot = cooldown[b.key];
                    return (
                      <button key={b.key} onClick={() => tapBehaviour(b.key)}
                        style={{ padding:'0.9rem 0.5rem 0.95rem', borderRadius:'16px', cursor:'pointer', textAlign:'center',
                          border:`2px solid ${hot ? b.color : `${b.color}66`}`,
                          background: hot ? `${b.color}33` : `${b.color}14`,
                          boxShadow: hot ? `0 0 0 4px ${b.color}26` : '0 2px 6px rgba(20,40,25,0.06)',
                          transform: hot ? 'scale(0.96)' : 'scale(1)',
                          transition:'all 0.12s', WebkitTapHighlightColor:'transparent', touchAction:'manipulation' }}>
                        <div style={{ display:'flex', alignItems:'center', justifyContent:'center', gap:'0.4rem' }}>
                          <span style={{ width:9, height:9, borderRadius:'50%', background:b.color, flexShrink:0 }} />
                          <span style={{ fontSize:'0.86rem', fontWeight:700, color:'var(--jungle-deep)' }}>{b.label}</span>
                        </div>
                        <div style={{ fontSize:'1.9rem', fontWeight:800, color:'var(--jungle-deep)', lineHeight:1.15, fontVariantNumeric:'tabular-nums' }}>{counts[b.key]}</div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
          {timerDone && (
            <>
              <div style={{ background:'white', borderRadius:'var(--t-r-md)', padding:'1.2rem', boxShadow:'var(--t-shadow-md)', marginBottom:'1rem' }}>
                <p style={{ fontSize:'0.8rem', fontWeight:700, color:'var(--jungle-deep)', textTransform:'uppercase', letterSpacing:'0.06em', marginBottom:'0.75rem' }}>Your Observation Tally</p>
                {/* ⚠️ The tally is the student's DATA, so it is drawn as data: one row per
                    behaviour with a bar in its own colour, and the top row marked. It was
                    four grey boxes with a grey number, which showed the counts but not the
                    shape of them — and the next screen asks whether that shape matched the
                    game. 🚫 Keep the colours the same as the tap cards and the dance lanes. */}
                <div style={{ display:'flex', flexDirection:'column', gap:'0.5rem' }}>
                  {BEHAVIOURS.map(b => {
                    const top = counts[b.key] === maxCount && maxCount > 0;
                    return (
                      <div key={b.key} style={{ display:'flex', alignItems:'center', gap:'0.7rem' }}>
                        <span style={{ width:86, flexShrink:0, fontSize:'0.84rem', fontWeight:top?800:600, color:'var(--jungle-deep)', display:'flex', alignItems:'center', gap:'0.4rem' }}>
                          <span style={{ width:9, height:9, borderRadius:'50%', background:b.color, flexShrink:0 }} />
                          {b.label}
                        </span>
                        <div style={{ flex:1, height:16, borderRadius:8, background:'#F1F0F4', overflow:'hidden' }}>
                          <div style={{ width:`${maxCount > 0 ? (counts[b.key] / maxCount) * 100 : 0}%`, height:'100%', borderRadius:8, background:b.color, transition:'width 0.4s ease', minWidth:counts[b.key] > 0 ? 8 : 0 }} />
                        </div>
                        <span style={{ width:26, textAlign:'right', fontSize:'1rem', fontWeight:800, color:'var(--jungle-deep)', fontVariantNumeric:'tabular-nums' }}>{counts[b.key]}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div style={{ background:'rgba(155,48,255,0.06)', border:'1px solid rgba(155,48,255,0.2)', borderRadius:'var(--t-r-md)', padding:'0.85rem 1rem', marginBottom:'1rem' }}>
                <p style={{ fontSize:'0.8rem', color:'#5A1AAF', lineHeight:1.5, margin:0 }}>
                  <strong>Great work!</strong> You just completed a real ethogram. Now play the Lemur Dance Party game - after, you'll compare what you recorded to what you experienced in the game.
                </p>
              </div>
              <button onClick={() => { setGamePhase('intro'); setSchlPhase('game'); }}
                style={{ width:'100%', padding:'1.05rem', borderRadius:'40px', border:'none', background:'linear-gradient(135deg,#9B30FF,#F87FD6)', color:'white', fontSize:'1.05rem', fontWeight:700, cursor:'pointer', textTransform:'uppercase', letterSpacing:'0.12em', boxShadow:'0 6px 24px rgba(155,48,255,0.4)' }}>
                Play the Dance Party! 💃
              </button>
            </>
          )}
        </div>
        <StudentGuide screen="mission-lemur" />
      </div>
    );
  }

  // ── PHASE: GAME INTRO ─────────────────────────────────────────────────────
  if (schlPhase === 'game' && gamePhase === 'intro') {
    return (
      <div style={{ position:'fixed', inset:0, background:'linear-gradient(160deg,#020D06 0%,#0A2F1F 50%,#020D06 100%)', display:'flex', flexDirection:'column', overflowY:'auto' }}>
        <div style={{ flex:'1 1 auto', display:'flex', flexDirection:'column', alignItems:'center', padding:'1.5rem', maxWidth:'440px', margin:'0 auto', width:'100%' }}>
          <button onClick={() => setSchlPhase('observe')} style={{ alignSelf:'flex-start', background:'none', border:'none', color:'rgba(255,255,255,0.5)', cursor:'pointer', fontSize:'0.85rem', padding:0, marginBottom:'0.5rem' }}>← Back to Observation</button>
          <div style={{ display:'flex', flexDirection:'column', alignItems:'center', marginBottom:'1rem' }}>
            <LemurDancer anim="sway" size={120} />
            <h1 style={{ fontSize:'clamp(2rem,8vw,2.8rem)', color:'white', letterSpacing:'0.08em', margin:'0.4rem 0 0.1rem', textAlign:'center', lineHeight:1, fontFamily:'var(--t-font-display)' }}>Dance Party</h1>
            <p style={{ fontSize:'0.72rem', fontWeight:700, color:'rgba(248,127,214,0.9)', textTransform:'uppercase', letterSpacing:'0.18em', margin:0 }}>Ring-Tailed Lemur · Taronga Zoo</p>
          </div>
          <div style={{ width:'100%', background:'rgba(255,255,255,0.05)', border:'1px solid rgba(155,48,255,0.35)', borderRadius:'20px', padding:'1rem 1.1rem', marginBottom:'1rem' }}>
            <p style={{ fontSize:'0.7rem', fontWeight:800, color:'rgba(155,48,255,0.9)', textTransform:'uppercase', letterSpacing:'0.12em', margin:'0 0 0.55rem' }}>Your tally so far</p>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0.5rem' }}>
              {BEHAVIOURS.map(b => (
                <div key={b.key} style={{ display:'flex', justifyContent:'space-between', background:'rgba(255,255,255,0.06)', borderRadius:'8px', padding:'0.4rem 0.6rem' }}>
                  <span style={{ fontSize:'0.8rem', color:'rgba(255,255,255,0.75)' }}>{b.label}</span>
                  <span style={{ fontSize:'0.8rem', fontWeight:700, color:'#B87FFF' }}>{counts[b.key]}</span>
                </div>
              ))}
            </div>
          </div>
          <div style={{ width:'100%', background:'rgba(255,255,255,0.05)', border:'1px solid rgba(103,216,247,0.2)', borderRadius:'16px', padding:'0.9rem 1rem', marginBottom:'1rem' }}>
            <p style={{ fontSize:'0.68rem', fontWeight:800, color:'rgba(103,216,247,0.85)', textTransform:'uppercase', letterSpacing:'0.12em', margin:'0 0 0.65rem' }}>How to play</p>
            {[['🎵','Behaviour beats fall down 5 lanes'],['👆','Tap the lane button when a beat hits the glow zone'],['🔥','Build combos to multiply your score'],['📊','Then compare your field data to the game!']].map(([em,txt]) => (
              <div key={em} style={{ display:'flex', alignItems:'flex-start', gap:'0.55rem', marginBottom:'0.4rem' }}>
                <span style={{ fontSize:'1rem', lineHeight:1.3, flexShrink:0 }}>{em}</span>
                <span style={{ fontSize:'0.82rem', color:'rgba(255,255,255,0.75)', lineHeight:1.45 }}>{txt}</span>
              </div>
            ))}
          </div>
          <button onClick={startGame}
            style={{ width:'100%', padding:'1.1rem', borderRadius:'40px', border:'none', background:'linear-gradient(135deg,#9B30FF,#F87FD6)', color:'white', fontSize:'1.1rem', fontWeight:800, cursor:'pointer', textTransform:'uppercase', letterSpacing:'0.15em', boxShadow:'0 8px 32px rgba(155,48,255,0.5)', marginBottom:'1.5rem' }}>
            💃 Start Dancing!
          </button>
        </div>
        <StudentGuide screen="mission-lemur" />
      </div>
    );
  }

  // ⚠️⚠️ ONE NUMBER FOR WHERE A BEAT IS JUDGED, and the receptor ring, the hit line and
  //    the note's resting position all read it. They used to be three unrelated values: the
  //    note stopped with its TOP edge at 91% (so its middle sat 25px lower), the glow band
  //    was "the bottom 88px", and the thing the eye actually aimed at — the round lane
  //    button — was in a different row altogether, about 90px further down. The beat never
  //    arrived anywhere, which is what made this read as unfinished rather than as a rhythm
  //    game. 🚫 Do not hardcode a second landing position anywhere in this screen.
  const HIT_Y = 88;

  // ── PHASE: GAME PLAYING ───────────────────────────────────────────────────
  if (schlPhase === 'game' && gamePhase === 'playing') {
    const lemurAnim = combo >= 16 ? 'spin' : combo >= 8 ? 'jump' : misses > 3 ? 'shrug' : 'sway';
    return (
      <div style={{ position:'fixed', inset:0, background:'linear-gradient(180deg,#06000F 0%,#0E0028 35%,#06000F 100%)', display:'flex', flexDirection:'column', userSelect:'none', WebkitUserSelect:'none' }}>
        {/* ⚠️ The HUD was 9px caps hard against the top edge of the screen. */}
        <div style={{ flexShrink:0, padding:'0.7rem 1.1rem 0.6rem', display:'flex', justifyContent:'space-between', alignItems:'center', borderBottom:'1px solid rgba(155,48,255,0.18)', background:'rgba(0,0,0,0.4)', backdropFilter:'blur(10px)' }}>
          <div style={{ textAlign:'center', minWidth:'80px' }}>
            <div style={{ fontSize:'0.62rem', fontWeight:800, color:'rgba(255,217,61,0.75)', textTransform:'uppercase', letterSpacing:'0.12em', marginBottom:2 }}>Score</div>
            <div style={{ fontSize:'1.35rem', fontWeight:800, color:'white', lineHeight:1, fontFamily:'monospace' }}>{score.toLocaleString()}</div>
          </div>
          <div style={{ textAlign:'center' }}>
            <div style={{ fontSize:'0.62rem', fontWeight:800, color:'rgba(248,127,214,0.75)', textTransform:'uppercase', letterSpacing:'0.12em', marginBottom:2 }}>Time</div>
            <div style={{ fontSize:'2rem', fontWeight:800, color:gameTimer<=10?'#FF5555':'white', lineHeight:1, fontFamily:'monospace', transition:'color 0.3s' }}>{gameTimer}s</div>
          </div>
          <div style={{ textAlign:'center', minWidth:'80px' }}>
            <div style={{ fontSize:'0.62rem', fontWeight:800, color:'rgba(110,231,160,0.75)', textTransform:'uppercase', letterSpacing:'0.12em', marginBottom:2 }}>Combo</div>
            <div style={{ fontSize:'1.35rem', fontWeight:800, color:combo>=8?'#FFD93D':combo>0?'white':'rgba(255,255,255,0.35)', lineHeight:1, fontFamily:'monospace', textShadow:combo>=8?'0 0 12px rgba(255,217,61,0.8)':'none', transition:'color 0.15s' }}>×{combo}</div>
          </div>
        </div>
        <div style={{ position:'relative', flex:'1 1 auto', display:'flex', overflow:'hidden', minHeight:0 }}>
          {/* ⚠️ A stage, not a spreadsheet. This was two repeating-linear-gradients drawing a
              grid of faint rectangles across the whole playfield, which read as graph paper
              behind the notes. 🚫 Do not put a grid back: the lanes are the structure. */}
          <div style={{ position:'absolute', inset:0, pointerEvents:'none', zIndex:0,
            background:'radial-gradient(ellipse 70% 45% at 50% 100%, rgba(155,48,255,0.22), transparent 70%), radial-gradient(ellipse 120% 60% at 50% 0%, rgba(103,216,247,0.07), transparent 60%)' }} />
          {/* ⚠️⚠️ THE DANCER IS SCENERY AND MUST STAY BEHIND THE NOTES. At zIndex 3 she sat
              ON TOP of the lanes, in the middle of the Leaping lane, and swallowed any beat
              falling through her — the one lane a student could not read.
              🚫 Never raise this above the lanes. If she needs to be more visible, light
                 her with the spotlight below, do not move her forward. */}
          <div style={{ position:'absolute', bottom:'96px', left:'50%', transform:'translateX(-50%)', zIndex:0, pointerEvents:'none', opacity:0.55, filter:'saturate(0.85)' }}>
            <div style={{ position:'absolute', left:'50%', bottom:'-18px', transform:'translateX(-50%)', width:'210px', height:'90px', borderRadius:'50%', background:'radial-gradient(ellipse, rgba(248,127,214,0.30), transparent 70%)' }} />
            <LemurDancer anim={lemurAnim} size={120} tapLane={tapFlash} tapKey={tapCount} />
          </div>
          {LEMUR_BEATS.map((beat, laneIdx) => {
            const laneNotes = notes.filter(n => n.lane === laneIdx);
            const isFlashing = tapFlash === laneIdx;
            return (
              <div key={beat.id} style={{ flex:1, position:'relative', borderRight:laneIdx<4?'1px solid rgba(255,255,255,0.05)':'none', overflow:'hidden', zIndex:1 }}>
                <div style={{ position:'absolute', inset:0, background:`linear-gradient(to bottom,${beat.color}04 0%,transparent 45%,${beat.color}10 100%)`, pointerEvents:'none' }} />
                {/* the lane's glow below the line, brightening on a tap */}
                <div style={{ position:'absolute', top:`${HIT_Y}%`, left:0, right:0, bottom:0, background:`linear-gradient(to bottom,${beat.color}${isFlashing?'4D':'14'},transparent)`, transition:'background 0.08s', pointerEvents:'none' }} />
                {/* ⚠️⚠️ THE HIT LINE AND THE RECEPTOR. A rhythm game has to say, without
                    words, "the beat is judged HERE". There was no line and no target: the
                    note stopped in empty space and the only ring on screen was a button in
                    the row below, which the note never reached.
                    🚫 Do not remove the receptor to "clean up" the lane. It is the one
                       thing the student's eye tracks. */}
                <div style={{ position:'absolute', top:`${HIT_Y}%`, left:0, right:0, height:2, background:`linear-gradient(to right, transparent, ${beat.color}${isFlashing?'FF':'99'}, transparent)`, boxShadow:isFlashing?`0 0 14px ${beat.color}`:'none', transition:'box-shadow 0.08s', pointerEvents:'none', zIndex:3 }} />
                <div style={{ position:'absolute', top:`${HIT_Y}%`, left:'50%', transform:`translate(-50%,-50%) scale(${isFlashing?1.18:1})`, width:'54px', height:'54px', borderRadius:'50%', border:`2px dashed ${beat.color}${isFlashing?'FF':'66'}`, background:isFlashing?`radial-gradient(circle,${beat.color}55,transparent 70%)`:'transparent', boxShadow:isFlashing?`0 0 22px ${beat.color}99`:'none', transition:'all 0.1s', pointerEvents:'none', zIndex:3 }} />
                {laneNotes.map(note => {
                  if (note.state === 'missed') return null;
                  const yPct = note.progress * 100;
                  const isHit = note.state === 'hit';
                  const hitFade = isHit ? Math.max(0, 1 - (note.progress - (note.hitAt || 0)) * 10) : 1;
                  return (<div key={note.id} style={{ position:'absolute', left:'50%', top:`${Math.min(yPct,HIT_Y)}%`, width:'50px', height:'50px', borderRadius:'50%', background:isHit?`radial-gradient(circle,white 0%,${beat.color} 50%,transparent 100%)`:`radial-gradient(circle,rgba(255,255,255,0.95) 0%,${beat.color} 45%,${beat.color}55 100%)`, border:`2.5px solid ${beat.color}`, boxShadow:isHit?`0 0 28px 12px ${beat.color}88`:`0 0 12px 3px ${beat.color}66,inset 0 1px 0 rgba(255,255,255,0.5)`, display:'flex', alignItems:'center', justifyContent:'center', opacity:isHit?hitFade:1, transform:isHit?`translate(-50%,-50%) scale(${1.3+(1-hitFade)*0.3})`:'translate(-50%,-50%) scale(1)', pointerEvents:'none', zIndex:4, animation:!isHit&&note.progress<0.08?'noteSlide 0.12s ease-out':'none' }}><div style={{ width:'12px', height:'12px', borderRadius:'50%', background:'white', opacity:0.9 }}/></div>);
                })}
                {feedback.filter(f => f.lane === laneIdx).map(f => (
                  <div key={f.id} style={{ position:'absolute', top:`calc(${HIT_Y}% - 62px)`, left:0, right:0, textAlign:'center', fontSize:'0.72rem', fontWeight:800, color:f.labelColor, pointerEvents:'none', zIndex:10, textShadow:`0 0 10px ${f.labelColor}`, animation:'feedbackFloat 0.85s ease-out forwards' }}>
                    {f.label}<div style={{ fontSize:'0.65rem', color:'white', opacity:0.9, fontFamily:'monospace' }}>+{f.pts}</div>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
        <div style={{ flexShrink:0, display:'flex', borderTop:'2px solid rgba(155,48,255,0.35)', background:'rgba(4,0,14,0.85)', backdropFilter:'blur(14px)' }}>
          {LEMUR_BEATS.map((beat, laneIdx) => {
            const isFlashing = tapFlash === laneIdx;
            return (
              <button key={beat.id} onPointerDown={e => { e.preventDefault(); tapLane(laneIdx); }}
                style={{ flex:1, padding:'0.85rem 0.2rem', border:'none', borderRight:laneIdx<4?'1px solid rgba(255,255,255,0.05)':'none', background:isFlashing?`linear-gradient(to top,${beat.color}66,${beat.color}22)`:'transparent', cursor:'pointer', display:'flex', flexDirection:'column', alignItems:'center', gap:'0.25rem', transition:'background 0.1s', WebkitTapHighlightColor:'transparent', touchAction:'manipulation' }}>
                <div style={{ width:'52px', height:'52px', borderRadius:'50%', background:isFlashing?`radial-gradient(circle,white 0%,${beat.color} 60%)`:`${beat.color}33`, border:`2.5px solid ${beat.color}${isFlashing?'':'88'}`, display:'flex', alignItems:'center', justifyContent:'center', boxShadow:isFlashing?`0 0 24px ${beat.color},0 0 48px ${beat.color}66`:`0 0 6px ${beat.color}33`, transition:'all 0.1s', transform:isFlashing?'scale(1.18)':'scale(1)' }}>
                  <div style={{ width:'20px', height:'20px', borderRadius:'50%', background:isFlashing?'white':beat.color, opacity:isFlashing?1:0.9 }}/>
                </div>
                <span style={{ fontSize:'0.58rem', fontWeight:700, color:`${beat.color}BB`, textTransform:'uppercase', letterSpacing:'0.07em' }}>{beat.label}</span>
              </button>
            );
          })}
        </div>
        {/* 🚫 NO StudentGuide ON THIS SCREEN. Dr. Cam is a fixed element in the bottom-right
            corner and it sits directly on top of the fifth lane button, so the Resting lane
            could not be tapped. It is on every other phase of this mission, including the
            one immediately before and after, and nobody needs a help bot during a
            sixty-second rhythm game. */}
      </div>
    );
  }

  // ── PHASE: GAME RESULTS (ENGLISH) ────────────────────────────────────────
  if (schlPhase === 'game' && gamePhase === 'results' && isEnglish) {
    const BEAT_STORY = {
      sunbathing: 'basked in the warm sun',
      foraging:   'searched for food',
      leaping:    'leapt between branches',
      calling:    'called out across the trees',
      resting:    'curled up to rest',
    };
    const topBeats = LEMUR_BEATS
      .filter(b => (hits[b.id] || 0) > 0)
      .sort((a, b) => (hits[b.id] || 0) - (hits[a.id] || 0))
      .slice(0, 3);
    return (
      <div style={{ position:'fixed', inset:0, background:'linear-gradient(160deg,#020D06 0%,#0A2F1F 55%,#020D06 100%)', display:'flex', flexDirection:'column', overflowY:'auto' }}>
        <div style={{ flex:'1 1 auto', display:'flex', flexDirection:'column', alignItems:'center', padding:'1.5rem', maxWidth:'440px', margin:'0 auto', width:'100%' }}>
          <LemurDancer anim="jump" size={100} />
          <h1 style={{ fontSize:'clamp(1.8rem,7vw,2.5rem)', color:'white', letterSpacing:'0.08em', margin:'0.3rem 0 0.2rem', textAlign:'center' }}>Dance Complete!</h1>
          <p style={{ fontSize:'0.82rem', color:'rgba(255,255,255,0.6)', margin:'0 0 1.2rem', textAlign:'center' }}>Here is what your lemur got up to...</p>
          <div style={{ width:'100%', background:'rgba(255,255,255,0.05)', border:'1px solid rgba(155,48,255,0.3)', borderRadius:'18px', padding:'1rem 1.1rem', marginBottom:'1.2rem' }}>
            <p style={{ fontSize:'0.65rem', fontWeight:800, color:'rgba(155,48,255,0.85)', textTransform:'uppercase', letterSpacing:'0.12em', margin:'0 0 0.7rem' }}>Your story moments</p>
            {topBeats.length > 0 ? topBeats.map(b => (
              <div key={b.id} style={{ display:'flex', alignItems:'center', gap:'0.7rem', marginBottom:'0.55rem' }}>
                <div style={{ width:'10px', height:'10px', borderRadius:'50%', background:b.color, flexShrink:0 }} />
                <span style={{ fontSize:'0.9rem', color:'white', fontWeight:500 }}>I <span style={{ color:b.color, fontWeight:700 }}>{BEAT_STORY[b.id]}</span></span>
              </div>
            )) : (
              <p style={{ fontSize:'0.85rem', color:'rgba(255,255,255,0.5)', margin:0 }}>The lemur danced through all its moves.</p>
            )}
          </div>
          <div style={{ width:'100%', background:'rgba(255,255,255,0.04)', border:'1px solid rgba(103,216,247,0.2)', borderRadius:'14px', padding:'0.75rem 1rem', marginBottom:'1.2rem' }}>
            <p style={{ fontSize:'0.82rem', color:'rgba(255,255,255,0.7)', lineHeight:1.55, margin:0 }}>Now look at the real lemurs and use these moments to write your story in first person.</p>
          </div>
          <button onClick={handleWriteStory}
            style={{ width:'100%', padding:'1.1rem', borderRadius:'40px', border:'none', background:'linear-gradient(135deg,#9B30FF,#F87FD6)', color:'white', fontSize:'1.05rem', fontWeight:800, cursor:'pointer', textTransform:'uppercase', letterSpacing:'0.12em', boxShadow:'0 8px 32px rgba(155,48,255,0.5)' }}>
            Write the story →
          </button>
        </div>
        <StudentGuide screen="mission-lemur" />
      </div>
    );
  }

  // ── PHASE: GAME RESULTS ───────────────────────────────────────────────────
  if (schlPhase === 'game' && gamePhase === 'results') {
    const totalH = Object.values(hits).reduce((a, b) => a + b, 0) || 1;
    const accuracy = totalH > 0 ? Math.round(totalH / (totalH + misses) * 100) : 0;
    const rank = score>=8000?['🌟 Legendary Biologist','#FFD93D']:score>=5000?['🏆 Expert Tracker','#6EE7A0']:score>=2500?['🎯 Field Researcher','#F87FD6']:['🌱 Junior Observer','#67D8F7'];
    const topPlayerBeat = LEMUR_BEATS.reduce((best, b) => (hits[b.id]||0) > (hits[best.id]||0) ? b : best, LEMUR_BEATS[0]);
    const topRealBeat   = LEMUR_BEATS.reduce((best, b) => LEMUR_REAL_PCT[b.id] > LEMUR_REAL_PCT[best.id] ? b : best, LEMUR_BEATS[0]);
    const matchedTop    = topPlayerBeat.id === topRealBeat.id;
    return (
      <div style={{ position:'fixed', inset:0, background:'linear-gradient(160deg,#020D06 0%,#0A2F1F 55%,#020D06 100%)', display:'flex', flexDirection:'column', overflowY:'auto' }}>
        <div style={{ flex:'1 1 auto', display:'flex', flexDirection:'column', alignItems:'center', padding:'1.5rem', maxWidth:'440px', margin:'0 auto', width:'100%' }}>
          <div style={{ display:'flex', flexDirection:'column', alignItems:'center', marginBottom:'0.8rem' }}>
            <LemurDancer anim="jump" size={100} />
            <h1 style={{ fontSize:'clamp(1.8rem,7vw,2.5rem)', color:'white', letterSpacing:'0.08em', margin:'0.3rem 0 0.1rem', textAlign:'center' }}>Dance Complete!</h1>
            <div style={{ background:`${rank[1]}22`, border:`1.5px solid ${rank[1]}55`, borderRadius:'40px', padding:'0.3rem 1rem', marginTop:'0.4rem' }}>
              <span style={{ fontSize:'0.82rem', fontWeight:800, color:rank[1] }}>{rank[0]}</span>
            </div>
          </div>
          <div style={{ display:'flex', gap:'0.7rem', marginBottom:'1rem', width:'100%' }}>
            {[['Score',score.toLocaleString(),'#FFD93D'],['Combo',`×${maxCombo}`,'#F87FD6'],['Accuracy',`${accuracy}%`,'#6EE7A0']].map(([lbl,val,col]) => (
              <div key={lbl} style={{ flex:1, background:'rgba(255,255,255,0.07)', border:`1px solid ${col}33`, borderRadius:'14px', padding:'0.65rem 0.4rem', textAlign:'center' }}>
                <div style={{ fontSize:'0.58rem', fontWeight:700, color:`${col}88`, textTransform:'uppercase', letterSpacing:'0.1em', marginBottom:'0.2rem' }}>{lbl}</div>
                <div style={{ fontSize:'1.45rem', fontWeight:800, color:'white' }}>{val}</div>
              </div>
            ))}
          </div>
          <div style={{ width:'100%', background:'rgba(255,255,255,0.05)', border:'1px solid rgba(155,48,255,0.3)', borderRadius:'18px', padding:'1rem 1.1rem', marginBottom:'1rem' }}>
            <p style={{ fontSize:'0.68rem', fontWeight:800, color:'rgba(155,48,255,0.85)', textTransform:'uppercase', letterSpacing:'0.1em', margin:'0 0 0.6rem' }}>Your Field Tally vs. Game</p>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0.5rem', marginBottom:'0.75rem' }}>
              {BEHAVIOURS.map(b => (
                <div key={b.key} style={{ background:'rgba(255,255,255,0.06)', borderRadius:'8px', padding:'0.5rem 0.7rem' }}>
                  <div style={{ fontSize:'0.72rem', color:'rgba(255,255,255,0.55)', marginBottom:'0.15rem' }}>{b.label}</div>
                  <div style={{ fontSize:'1rem', fontWeight:800, color:'#B87FFF' }}>{counts[b.key]} <span style={{ fontSize:'0.65rem', fontWeight:400, color:'rgba(255,255,255,0.4)' }}>taps</span></div>
                </div>
              ))}
            </div>
            {/* 🚫 No left accent bar on this card. It was a 3px green/amber stripe and it is
                the only element on the results screen shaped like that, so it read as a
                stray line rather than as emphasis. The coloured behaviour name inside the
                sentence already carries the meaning. */}
            <div style={{ padding:'0.6rem 0.8rem', background:'rgba(255,255,255,0.05)', borderRadius:'10px' }}>
              <p style={{ fontSize:'0.78rem', color:'rgba(255,255,255,0.82)', lineHeight:1.55, margin:0 }}>
                {matchedTop
                  ? <><strong style={{ color:topRealBeat.color }}>{topRealBeat.label}</strong> was most common in the game - matching real lemur field data! Did your tally agree?</>
                  : <>In the game, <strong style={{ color:topPlayerBeat.color }}>{topPlayerBeat.label}</strong> was your top tap. Compare this to your real-life tally - do they match?</>
                }
              </p>
            </div>
          </div>
          <button onClick={() => setSchlPhase('question')}
            style={{ width:'100%', padding:'1.05rem', borderRadius:'40px', border:'none', background:'linear-gradient(135deg,var(--t-eucalyptus),var(--t-mid))', color:'white', fontSize:'1.05rem', fontWeight:700, cursor:'pointer', textTransform:'uppercase', letterSpacing:'0.12em', boxShadow:'0 6px 24px rgba(30,100,50,0.4)', marginBottom:'1.5rem' }}>
            Answer the Question →
          </button>
        </div>
        <StudentGuide screen="mission-lemur" />
      </div>
    );
  }

  // ── PHASE: QUESTION ───────────────────────────────────────────────────────
  if (isEnglish) return null; // English path navigates directly to observation via handlePerspectiveChoice

  const totalObs = BEHAVIOURS.reduce((s, b) => s + counts[b.key], 0);
  const gamePct  = { feeding: LEMUR_REAL_PCT.foraging, resting: LEMUR_REAL_PCT.sunbathing + LEMUR_REAL_PCT.resting, moving: LEMUR_REAL_PCT.leaping, social: LEMUR_REAL_PCT.calling };
  // 🚫 `obsMax` and `BAR_H` are gone on purpose. They were the two halves of the broken
  //    comparison: bar height = count / obsMax * BAR_H for your series, and
  //    pct / max(gamePct) * BAR_H for the real-world one — two different scales on the same
  //    chart. The comparison chart below shares a single 0-100% axis now and needs neither.
  const maxDiffIdx = BEHAVIOURS.reduce((bestIdx, b, i) => {
    const obsPct = totalObs > 0 ? (counts[b.key] / totalObs) * 100 : 0;
    const diff   = Math.abs(obsPct - (gamePct[b.key] || 0));
    const bestObsPct = totalObs > 0 ? (counts[BEHAVIOURS[bestIdx].key] / totalObs) * 100 : 0;
    const bestDiff   = Math.abs(bestObsPct - (gamePct[BEHAVIOURS[bestIdx].key] || 0));
    return diff > bestDiff ? i : bestIdx;
  }, 0);

  return (
    <div style={{ position:'fixed', inset:0, background: showResult ? (isCorrect ? 'linear-gradient(135deg,#10b981 0%,#059669 100%)' : 'linear-gradient(135deg,#ef4444 0%,#dc2626 100%)') : 'var(--mist-light)', transition:'background 0.5s ease', display:'flex', flexDirection:'column' }}>
      <div style={{ background:'linear-gradient(135deg,var(--jungle-deep) 0%,var(--jungle-mid) 100%)', padding:'0.6rem 1rem', flex:'0 0 auto', zIndex:100 }}>
        <div style={{ maxWidth:'900px', margin:'0 auto', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
          <button onClick={() => { setShowResult(false); setIsProcessingAnswer(false); setSchlPhase('game'); setGamePhase('results'); }}
            style={{ background:'rgba(255,255,255,0.15)', border:'none', color:'white', padding:'0.5rem 1rem', borderRadius:'var(--t-r-pill)', cursor:'pointer', fontSize:'0.85rem', fontWeight:600 }}>← Back</button>
          <img src="images/logo.png" alt="Taronga Tracka" style={{ height:'45px', width:'auto' }} onError={e => e.target.style.display='none'} />
          <div style={{ width:'70px' }} />
        </div>
      </div>
      {showResult && (
        <div className="animate-scale-in" style={{ textAlign:'center', padding:'clamp(1.5rem,3vh,2rem)', background:'rgba(255,255,255,0.95)', borderRadius:'var(--t-r-xl)', boxShadow:'var(--t-shadow-lg)', margin:'clamp(1rem,2vh,1.5rem)', maxWidth:'90%', marginLeft:'auto', marginRight:'auto', marginTop:'clamp(1rem,3vh,2rem)' }}>
          <div style={{ fontSize:'clamp(3rem,8vh,4.5rem)', marginBottom:'0.5rem' }}>{isCorrect ? '✓' : '✗'}</div>
          <h2 className="heading-display" style={{ fontSize:'clamp(2rem,5vh,3rem)', color:isCorrect?'#10b981':'#ef4444', marginBottom:'0.4rem', lineHeight:1.1 }}>{isCorrect ? 'Correct!' : 'Not Quite'}</h2>
          {isCorrect && <p style={{ fontSize:'clamp(0.9rem,2vh,1rem)', color:'#555', marginBottom:'0.8rem', fontStyle:'italic' }}>Your observation data was spot on!</p>}
          {!isCorrect && <p style={{ fontSize:'clamp(0.9rem,2vh,1rem)', color:'#555', marginBottom:'0.8rem' }}>Check your tally above - what did you record most?</p>}
          {(q?.stageFacts?.[classStage] || q?.fact) && (
            <div style={{ background:'linear-gradient(135deg,#F3EEFF 0%,#E8D8FF 100%)', borderRadius:'var(--t-r-md)', padding:'clamp(1rem,2vh,1.5rem)', marginTop:'0.8rem', marginBottom:'1rem' }}>
              <p style={{ color:'#333', fontSize:'clamp(0.9rem,2vh,1.1rem)', lineHeight:1.5, fontWeight:500 }}>💡 {q.stageFacts?.[classStage] || q.fact}</p>
            </div>
          )}
          <button onClick={() => { if (isCorrect) { handleNextQuestion(1); } else { setIsProcessingAnswer(false); setShowResult(false); } }}
            style={{ background:isCorrect?'linear-gradient(135deg,var(--t-eucalyptus),var(--t-mid))':'linear-gradient(135deg,#DC2626,#991B1B)', color:'white', border:'none', padding:'clamp(0.8rem,2vh,1.2rem) clamp(2rem,5vw,3rem)', fontSize:'clamp(1rem,2.5vh,1.3rem)', fontWeight:700, borderRadius:'var(--t-r-pill)', cursor:'pointer', textTransform:'uppercase', letterSpacing:'0.05em', boxShadow:'0 4px 12px rgba(0,0,0,0.2)', marginTop:'0.5rem' }}>
            {isCorrect ? 'Continue to Observation →' : 'Try Again'}
          </button>
        </div>
      )}
      {!showResult && (
        <div style={{ flex:'1 1 0', minHeight:0, overflowY:'auto', width:'100%', paddingTop:'1rem', paddingBottom:'1rem', paddingLeft:'max(1rem, calc((100% - 600px) / 2))', paddingRight:'max(1rem, calc((100% - 600px) / 2))' }}>
          <div style={{ background:'white', borderRadius:'var(--t-r-md)', padding:'1rem 1.2rem', boxShadow:'0 8px 32px rgba(0,0,0,0.08)', marginBottom:'1rem' }}>
            {/* ⚠️⚠️ THE TWO SERIES WERE DRAWN ON DIFFERENT SCALES, ON THE ONE SCREEN WHOSE
                WHOLE JOB IS COMPARING THEM. Your bars were scaled to YOUR largest count
                (`counts / obsMax`) and the real-world bars to THEIR largest value
                (`gPct / gMax`), so two bars of the same height meant nothing. Worked
                through with 5/1/1/1 taps:

                  Feeding  yours 63%  real 32%  gap 31 pts  ->  80px vs 71px   (9px apart)
                  Resting  yours 13%  real 36%  gap 23 pts  ->  16px vs 80px  (64px apart)

                The question under this chart asks which behaviour had the BIGGEST
                difference. The picture made the biggest gap look like the smallest and a
                smaller gap look enormous — it answered the question wrongly.
                ✅ One shared 0-100% axis. Both series are percentages of the same whole, so
                   the same width has to mean the same percentage.
                🚫 Never scale a series to its own maximum on a comparison chart.
                🚫 Do not mark which gap is the largest. That is the quiz answer. */}
            <p style={{ fontSize:'0.78rem', fontWeight:800, color:'var(--jungle-deep)', textTransform:'uppercase', letterSpacing:'0.08em', margin:'0 0 0.2rem' }}>Your Observation vs Real-World Data</p>
            <p style={{ fontSize:'0.74rem', color:'#7b857d', margin:'0 0 0.9rem' }}>Both bars are a share of all behaviour seen, so they can be compared directly.</p>

            <div style={{ display:'flex', gap:'1.1rem', marginBottom:'0.9rem' }}>
              <span style={{ display:'flex', alignItems:'center', gap:'0.4rem', fontSize:'0.72rem', fontWeight:700, color:'#48544b' }}>
                <span style={{ width:20, height:11, borderRadius:3, background:'#5a6a5e' }} />You
              </span>
              <span style={{ display:'flex', alignItems:'center', gap:'0.4rem', fontSize:'0.72rem', fontWeight:700, color:'#48544b' }}>
                <span style={{ width:20, height:11, borderRadius:3, border:'1.5px solid #5a6a5e', background:'repeating-linear-gradient(135deg,#5a6a5e33 0 4px,transparent 4px 8px)', boxSizing:'border-box' }} />Real lemurs
              </span>
            </div>

            <div style={{ display:'flex', flexDirection:'column', gap:'0.8rem' }}>
              {BEHAVIOURS.map(b => {
                const obsPct = totalObs > 0 ? Math.round((counts[b.key] / totalObs) * 100) : 0;
                const gPct   = gamePct[b.key] || 0;
                return (
                  <div key={b.key}>
                    <div style={{ display:'flex', alignItems:'center', gap:'0.4rem', marginBottom:'0.3rem' }}>
                      <span style={{ width:9, height:9, borderRadius:'50%', background:b.color, flexShrink:0 }} />
                      <span style={{ fontSize:'0.84rem', fontWeight:700, color:'var(--jungle-deep)' }}>{b.label}</span>
                    </div>
                    {[['You', obsPct, true], ['Real lemurs', gPct, false]].map(([who, pct, solid]) => (
                      <div key={who} style={{ display:'flex', alignItems:'center', gap:'0.5rem', marginBottom:'0.22rem' }}>
                        <span style={{ width:66, flexShrink:0, fontSize:'0.66rem', fontWeight:600, color:'#8d968f' }}>{who}</span>
                        <div style={{ position:'relative', flex:1, height:15, borderRadius:8, background:'#F1F0F4' }}>
                          {[25, 50, 75].map(t => (
                            <div key={t} style={{ position:'absolute', left:`${t}%`, top:0, bottom:0, width:1, background:'rgba(0,0,0,0.07)' }} />
                          ))}
                          <div style={{ position:'absolute', left:0, top:0, bottom:0, width:`${pct}%`, minWidth:pct > 0 ? 7 : 0, borderRadius:8,
                            ...(solid
                              ? { background:b.color }
                              : { border:`1.5px solid ${b.color}`, background:`repeating-linear-gradient(135deg,${b.color}44 0 4px,transparent 4px 8px)`, boxSizing:'border-box' }),
                            transition:'width 0.4s ease' }} />
                        </div>
                        <span style={{ width:34, flexShrink:0, textAlign:'right', fontSize:'0.8rem', fontWeight:800, color:'var(--jungle-deep)', fontVariantNumeric:'tabular-nums' }}>{pct}%</span>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>

            {/* the axis the two series now share */}
            <div style={{ display:'flex', alignItems:'center', gap:'0.5rem', marginTop:'0.5rem' }}>
              <span style={{ width:66, flexShrink:0 }} />
              <div style={{ position:'relative', flex:1, height:14 }}>
                {[0, 25, 50, 75, 100].map(t => (
                  <span key={t} style={{ position:'absolute', left:`${t}%`, transform:t === 0 ? 'none' : t === 100 ? 'translateX(-100%)' : 'translateX(-50%)', fontSize:'0.6rem', fontWeight:700, color:'#a6aea8' }}>{t}%</span>
                ))}
              </div>
              <span style={{ width:34, flexShrink:0 }} />
            </div>
          </div>
          <div style={{ background:'white', borderRadius:'var(--t-r-md)', padding:'1.2rem', boxShadow:'0 8px 32px rgba(0,0,0,0.08)', marginBottom:'1rem' }}>
            <p style={{ fontSize:'clamp(0.9rem,2vh,1.1rem)', fontWeight:600, color:'var(--jungle-deep)', marginBottom:'1rem', lineHeight:1.4 }}>{q?.q}</p>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0.75rem' }}>
              {(q?.options || []).map((opt, i) => (
                <button key={i} onClick={() => handleQuizAnswer(0, i, maxDiffIdx)}
                  style={{ textAlign:'center', padding:'clamp(1rem,2.5vh,1.5rem) clamp(0.5rem,1vh,0.8rem)', borderRadius:'var(--t-r-md)', border:'3px solid #D4C8E8', background:'white', cursor:'pointer', transition:'all 0.2s ease', fontSize:'clamp(0.85rem,1.8vh,1rem)', fontWeight:600, color:'var(--jungle-deep)', lineHeight:1.2, minHeight:'clamp(70px,12vh,90px)', display:'flex', alignItems:'center', justifyContent:'center', touchAction:'manipulation', WebkitTapHighlightColor:'transparent' }}>
                  {opt}
                </button>
              ))}
            </div>
            <MathsCalculator />
          </div>
        </div>
      )}
      <StudentGuide screen="mission-lemur" />
    </div>
  );
}
