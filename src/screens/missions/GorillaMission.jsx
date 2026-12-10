import { useState, useEffect, useRef, useCallback } from 'react';
import { useApp } from '../../context/AppContext';
import { useStudent } from '../../context/StudentContext';
import { getStageQuestions } from '../../utils/helpers';
import MathsCalculator from '../../components/MathsCalculator';
import StudentGuide from '../../components/StudentGuide';

// ⚠️⚠️ EVERY ASSET HERE IS A SIZED .webp, AND THE SIZES ARE NOT ARBITRARY. These were
//    1080x1350 PNGs — `icon-leaves.png` was 968KB and is drawn at 60 pixels. All fifteen
//    files together came to 11.7MB and are now 380KB, a 31x cut with nothing visible lost,
//    because each one is now encoded at roughly what a 3x phone screen can actually show:
//    icons 256px, customers 512px, the gorilla 800px, the jungle 1280px.
// 🚫 Do not drop a fresh 1080px PNG in beside these. Re-encode it, or a single new icon
//    costs more than the whole game does now.
// ⚠️ The emoji are no longer drawn anywhere — the chips carry the real icon. They are kept
//    only because the intro screen's How to Play list uses its own, unrelated set.
const INGREDIENTS = [
  { id:'leaves',   emoji:'🍃', label:'Leaves',   icon:'/gorilla-game/icon-leaves.webp' },
  { id:'bamboo',   emoji:'🎋', label:'Bamboo',    icon:'/gorilla-game/icon-bamboo.webp' },
  { id:'fruit',    emoji:'🍎', label:'Fruit',     icon:'/gorilla-game/icon-fruit.webp' },
  { id:'termites', emoji:'🐜', label:'Termites',  icon:'/gorilla-game/icon-termite.webp' },
];
const CUSTOMERS = [
  { name:'Mila', title:'Mila the Lady Gorilla', ready:'Waiting for her whopper',
    img:{n:'/gorilla-game/Customer1_neutral.webp',h:'/gorilla-game/Customer1_happy.webp',m:'/gorilla-game/Customer1_angry.webp'} },
  { name:'Koko', title:'Koko the Jungle Queen', ready:'Ready for a giant order',
    img:{n:'/gorilla-game/Customer3-neutral.webp',h:'/gorilla-game/Customer3-happy.webp',m:'/gorilla-game/Customer3-angry.webp'} },
  // ⚠️ Zuri was drawn with MILA'S portraits, so two of the three customers were the same
  //    gorilla in the same clothes while a complete third character sat unused on disk.
  { name:'Zuri', title:'Zuri the Forest Foodie', ready:'Craving fresh snacks',
    img:{n:'/gorilla-game/Customer2_neutral.webp',h:'/gorilla-game/Customer2_happy.webp',m:'/gorilla-game/Customer2_angry.webp'} },
];
const GAME_DUR = 45;

// ⚠️⚠️ THE SCORE WAS ARBITRARY AND IT WAS SHOWN TO CHILDREN AS IF IT MEANT SOMETHING.
//    A correct order paid (60 + 30 per ingredient + up to 75 speed bonus) x a combo of up
//    to 9, so a good shift read "2,340" — a number with no unit, no ceiling anyone could
//    name, and no effect on anything. The buffalo had exactly this fault and it was fixed
//    on 2026-12-03; this is the same fix.
// ✅ The unit is CUSTOMERS SERVED, which is the thing the student actually did, and it is
//    worth real badge points on the same 30-point ceiling every game gets.
// 🚫 Do not raise 30 here alone. Every animal's game has to be worth the same, or the map
//    turns into a points hunt. The writing is 100 and the quiz is 20.
// ⚠️ Scaled, not all-or-nothing: serving two customers is worth something and serving
//    twelve is worth more, which is what makes a student play it twice.
const ptsForServed = (n) =>
  n >= 12 ? 30 : n >= 10 ? 26 : n >= 8 ? 22 : n >= 6 ? 18
  : n >= 4 ? 14 : n >= 3 ? 10 : n >= 2 ? 6 : n >= 1 ? 3 : 0;

// ⚠️⚠️ THE RENDERED HEIGHT OF EACH FILLING, INCLUDING ITS MARGIN, AND IT IS A COPY.
//    The real values live in `.gwr-layer.leaves` and friends in global.css; this is what
//    places the top bun on top of the stack rather than through it.
// 🚫 Change a layer's height in the CSS and you must change it here, or the lid floats.
const LAYER_H = { leaves:14, bamboo:15, fruit:20, termites:14 };

function genOrder(round) {
  const n = round < 2 ? 2 : round < 4 ? 3 : round < 7 ? 4 : (Math.random() < 0.25 ? 5 : 4);
  const ids = INGREDIENTS.map(x => x.id);
  const order = [];
  for (let i = 0; i < n; i++) {
    let pick = ids[Math.floor(Math.random() * ids.length)];
    let tries = 0;
    while (pick === order[order.length - 1] && tries < 6) { pick = ids[Math.floor(Math.random() * ids.length)]; tries++; }
    order.push(pick);
  }
  const ms = round < 2 ? 3000 : round < 4 ? 2400 : round < 6 ? 1800 : 1400;
  return { order, ms };
}

export default function GorillaMission() {
  const { setCurrentScreen, classStage, classSubject } = useApp();
  const { currentAnimal, showResult, setShowResult, isCorrect, isProcessingAnswer,
          setIsProcessingAnswer, handleQuizAnswer, handleNextQuestion,
          setMissionContext } = useStudent();
  const isEnglish = classSubject === 'english';

  const [schlPhase, setSchlPhase] = useState('game');
  const [phase,     setPhase]     = useState('intro');
  // ⚠️ STREAK, not "combo". It was a 1-9 multiplier on the invented score, and with that
  //    score gone a thing called Combo that multiplies nothing is the same dishonesty in
  //    miniature. It is what it has always really been: orders right in a row.
  const [streak,    setStreak]    = useState(0);
  const [timeLeft,  setTimeLeft]  = useState(GAME_DUR);
  const [order,     setOrder]     = useState([]);
  const [selected,  setSelected]  = useState([]);
  const [customers, setCustomers] = useState(0);
  // ⚠️ `bestServed`, not the last shift's count: a student who does better on their second
  //    go keeps the better result, which is the whole reason Play Again exists.
  const [bestServed, setBestServed] = useState(0);
  const [custIdx,   setCustIdx]   = useState(0);
  const [mood,      setMood]      = useState('ready');
  const [orderHidden, setOrderHidden] = useState(false);
  const [toastText,   setToastText]   = useState('');
  const [toastGood,   setToastGood]   = useState(true);
  const [toastKey,    setToastKey]    = useState(0);
  const [comboBurstText, setComboBurstText] = useState('');
  const [comboBurstKey,  setComboBurstKey]  = useState(0);
  // ⚠️ The picked-up ingredient FLIES from the tray into the burger. It used to be a
  //    42px icon pinned to the scene's left or right edge, floating in the bamboo a long
  //    way from the gorilla's hands — the same class of fault as the buffalo's detached
  //    shadow, and it read as a bug rather than as feedback.
  const [flyIng, setFlyIng] = useState(null);
  const [flyKey, setFlyKey] = useState(0);

  // ⚠️⚠️ THE 1.15s BEAT BETWEEN SERVING AND THE NEXT ORDER USED TO ACCEPT TAPS AND THEN
  //    THROW THEM AWAY. The finished burger stays on screen while the customer reacts, so
  //    `selected` is still the old order's stack — a student who starts the next order
  //    during that beat saw their ingredients land on the burger, and then `beginOrder`
  //    wiped them. They tapped the rest of the new recipe, served, and were told they were
  //    wrong. On a 45-second clock, tapping the moment you have served is exactly what a
  //    quick student does, so this was not an edge case.
  // 🚫 The ref is the real guard, not the `resolving` state: state is one render behind, and
  //    a tap landing in that gap is the whole bug. The state exists only to dim the tray,
  //    because input that silently does nothing is worse than input that is visibly locked.
  const resolvingRef = useRef(false);
  const [resolving, setResolving] = useState(false);

  // ⚠️ Mirrors `customers`. Recording the best shift from inside a setCustomers updater
  //    double-counts under StrictMode (React runs updaters twice to catch side effects),
  //    and doing it in an effect triggers a cascading render. A ref is neither.
  const servedRef    = useRef(0);
  const roundRef     = useRef(0);
  const gameRef      = useRef({ combo:1, streak:0, scoreClaimed:false });
  const orderTimeRef = useRef(0);
  const hideTimerRef = useRef(null);
  const grabTimerRef = useRef(null);

  const [assetsLoaded,  setAssetsLoaded]  = useState(false);
  const [loadProgress,  setLoadProgress]  = useState(0);

  useEffect(() => {
    const srcs = [
      'images/gorilla.jpg', 'images/logo.png',
      // ⚠️ A protocol-relative URL. This was '//gorilla-game/background.png', which the
      //    browser resolves against the SCHEME, not the site — it asked a host literally
      //    named "gorilla-game" for the file, so the one asset the scene cannot do without
      //    was never preloaded and the progress bar counted its failure as progress.
      '/gorilla-game/background.webp',
      '/gorilla-game/server_body_idle.webp',
      ...INGREDIENTS.map(i => i.icon),
      ...CUSTOMERS.flatMap(c => [c.img.n, c.img.h, c.img.m]),
    ];
    const total = srcs.length;
    let loaded = 0;
    let allLoaded = false;
    let minDone   = false;
    const tryFinish = () => { if (allLoaded && minDone) setAssetsLoaded(true); };
    setTimeout(() => { minDone = true; tryFinish(); }, 700);
    srcs.forEach(src => {
      const img = new Image();
      img.onload = img.onerror = () => {
        loaded++;
        setLoadProgress(Math.round((loaded / total) * 100));
        if (loaded === total) { allLoaded = true; tryFinish(); }
      };
      img.src = src;
    });
  }, []);

  const questions = getStageQuestions(currentAnimal, classStage, classSubject);
  const mcqQ      = questions[0];

  useEffect(() => {
    if (phase !== 'playing') return;
    const id = setInterval(() => {
      setTimeLeft(t => {
        if (t <= 0.05) { clearInterval(id); setPhase('results'); return 0; }
        return t - 0.05;
      });
    }, 50);
    return () => clearInterval(id);
  }, [phase]);

  const showToast = useCallback((text, good) => {
    setToastText(text); setToastGood(good); setToastKey(k => k + 1);
  }, []);

  const beginOrder = useCallback((newOrder, ms) => {
    // ⚠️ The unlock happens HERE and nowhere else, because this is the moment the stack on
    //    screen stops being the last customer's burger and starts being this one's.
    resolvingRef.current = false; setResolving(false);
    setOrder(newOrder); setSelected([]);
    orderTimeRef.current = performance.now();
    setCustIdx(Math.floor(Math.random() * CUSTOMERS.length));
    setMood('ready'); setOrderHidden(false);
    clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => setOrderHidden(true), ms);
  }, []);

  const startGame = useCallback(() => {
    roundRef.current = 0;
    gameRef.current = { combo:1, streak:0, scoreClaimed:false };
    setStreak(0); setTimeLeft(GAME_DUR);
    servedRef.current = 0;
    setCustomers(0); setCustIdx(0); setMood('ready');
    setFlyIng(null); setOrderHidden(false); setSelected([]);
    resolvingRef.current = false; setResolving(false);
    clearTimeout(hideTimerRef.current); clearTimeout(grabTimerRef.current);
    const { order: o, ms } = genOrder(0);
    setOrder(o);
    orderTimeRef.current = performance.now();
    hideTimerRef.current = setTimeout(() => setOrderHidden(true), ms);
    setPhase('playing');
  }, []);

  const addIngredient = useCallback((id) => {
    if (phase !== 'playing') return;
    // 🚫 Never accept an ingredient between Serve and the next order — see `resolvingRef`.
    if (resolvingRef.current) return;
    if (selected.length >= 7) { showToast('Too tall!', false); return; }
    clearTimeout(grabTimerRef.current);
    // ⚠️ `flyKey` is what restarts the animation — React reuses the node otherwise and a
    //    second tap on the same ingredient would play nothing at all.
    setFlyIng(INGREDIENTS.find(x => x.id === id) || null);
    setFlyKey(k => k + 1);
    grabTimerRef.current = setTimeout(() => setFlyIng(null), 420);
    setSelected(prev => [...prev, id]);
  }, [phase, selected, showToast]);

  const serveOrder = useCallback(() => {
    if (phase !== 'playing' || selected.length === 0) return;
    const correct = selected.length === order.length && selected.every((id, i) => id === order[i]);
    resolvingRef.current = true; setResolving(true);
    clearTimeout(hideTimerRef.current);
    clearTimeout(grabTimerRef.current); setFlyIng(null);
    // ⚠️ THE RECIPE COMES BACK THE MOMENT IT IS SERVED. The card used to still read
    //    "Remember!" through the whole result beat, so a student who got it wrong was told
    //    off and never shown what the order actually was — the one second in this game
    //    where seeing the answer teaches something.
    setOrderHidden(false);
    roundRef.current += 1;
    const nextGen = genOrder(roundRef.current);
    if (correct) {
      const elapsed = (performance.now() - orderTimeRef.current) / 1000;
      const newStreak = gameRef.current.streak + 1;
      gameRef.current.streak = newStreak;
      const served = servedRef.current + 1;
      servedRef.current = served;
      setStreak(newStreak); setCustomers(served); setBestServed(b => Math.max(b, served));
      setMood('happy');
      // ⚠️⚠️ THE TOAST REPORTS SECONDS, WHICH IS THE ONLY CURRENCY THIS GAME HAS. It used to
      //    read "+2,340", a number with no unit that bought nothing. The time bonus below is
      //    unchanged — it is what has always been awarded, and it is now simply named.
      // 🚫 Do not add a speed or streak bonus on top of it without re-checking the pacing:
      //    an order takes 4-6s to complete including the result beat, so paying much more
      //    than this per order makes the clock climb and the shift never ends.
      const secs = 2 + order.length * 0.35;
      setTimeLeft(t => Math.min(GAME_DUR, t + secs));
      showToast(`+${secs.toFixed(1)}s ${elapsed < 2.2 ? 'Perfect!' : elapsed < 4 ? 'Nice!' : 'Good!'}`, true);
      if (newStreak >= 3) { setComboBurstText(`${newStreak} IN A ROW!`); setComboBurstKey(k => k + 1); }
    } else {
      gameRef.current.streak = 0; gameRef.current.combo = 1;
      setStreak(0); setMood('mad');
      // ⚠️ NOT "Try again!" — there is no retry. A wrong serve generates a NEW order, so
      //    that wording sent students back to rebuild a recipe that no longer applied and
      //    turned one mistake into a run of them.
      showToast('Not quite!', false);
      setSelected([]); setTimeLeft(t => Math.max(0, t - 4));
    }
    setTimeout(() => beginOrder(nextGen.order, nextGen.ms), 1150);
  }, [phase, selected, order, beginOrder, showToast]);

  const cust      = CUSTOMERS[custIdx];
  const timerAng  = Math.max(0, (timeLeft / GAME_DUR) * 360);
  // ⚠️ The top bun is placed on the REAL height of what is under it. It used to add a
  //    flat 14px per layer while the layers are 14-20px tall, so a fruit-heavy burger
  //    had its lid sunk into the filling and a termite one left a gap.
  //    🚫 These must match the heights (plus margins) in .gwr-layer.* in global.css.
  const topBunBot = 39 + selected.reduce((sum, id) => sum + (LAYER_H[id] || 15), 0);

  if (!assetsLoaded) {
    return (
      <div style={{ position:'fixed', inset:0, background:'linear-gradient(160deg,#071A0C 0%,#0D3320 50%,#0A2010 100%)', display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', gap:'1.25rem' }}>
        <img src="images/gorilla.jpg" alt="" style={{ position:'absolute', inset:0, width:'100%', height:'100%', objectFit:'cover', opacity:0.13, pointerEvents:'none' }} />
        <div style={{ position:'relative', zIndex:1, textAlign:'center' }}>
          <div style={{ fontSize:'2.8rem', marginBottom:'0.75rem' }}>🦍</div>
          <h2 style={{ color:'white', fontWeight:700, fontSize:'1.3rem', margin:'0 0 0.35rem', fontFamily:'inherit' }}>Gorilla Feeding Game</h2>
          <p style={{ color:'rgba(255,255,255,0.55)', fontSize:'0.85rem', margin:'0 0 1.5rem' }}>Loading game assets… {loadProgress}%</p>
          <div style={{ width:'200px', height:'6px', background:'rgba(255,255,255,0.12)', borderRadius:'999px', overflow:'hidden', margin:'0 auto' }}>
            <div style={{ height:'100%', width:`${loadProgress}%`, background:'linear-gradient(to right,#2b9c46,#4CAF50)', borderRadius:'999px', transition:'width 0.25s ease' }} />
          </div>
        </div>
        <StudentGuide screen="mission-gorilla" />
      </div>
    );
  }

  // INTRO
  if (schlPhase === 'game' && phase === 'intro') {
    return (
      <div style={{ position:'fixed', inset:0, background:'linear-gradient(160deg,#071A0C 0%,#0D3320 50%,#0A2010 100%)', display:'flex', flexDirection:'column', overflowY:'auto' }}>
        <img src="images/gorilla.jpg" alt="" style={{ position:'absolute', inset:0, width:'100%', height:'100%', objectFit:'cover', opacity:0.13, pointerEvents:'none' }} />
        <div style={{ flexShrink:0, display:'flex', alignItems:'center', justifyContent:'space-between', padding:'0.85rem 1.1rem 0', position:'relative', zIndex:1 }}>
          <button onClick={() => setCurrentScreen('map')} style={{ background:'rgba(255,255,255,0.08)', border:'1px solid rgba(255,255,255,0.14)', color:'rgba(255,255,255,0.75)', padding:'0.4rem 0.95rem', borderRadius:'40px', cursor:'pointer', fontSize:'0.82rem', fontWeight:600 }}>← Back</button>
          <img src="images/logo.png" alt="Taronga" style={{ height:'32px', width:'auto', opacity:0.75 }} onError={e => e.target.style.display='none'} />
        </div>
        <div style={{ flex:'1 1 auto', display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', padding:'1.5rem 1.25rem 1.75rem', maxWidth:'440px', margin:'0 auto', width:'100%', position:'relative', zIndex:1 }}>
          <h1 className="taronga-title" style={{ fontSize:'clamp(2.2rem,9vw,3rem)', color:'white', letterSpacing:'0.06em', margin:'0 0 0.2rem', textAlign:'center' }}>Gorilla Whopper Rush</h1>
          <p style={{ fontSize:'0.78rem', color:'rgba(100,220,140,0.8)', fontWeight:700, letterSpacing:'0.14em', textTransform:'uppercase', margin:'0 0 0.5rem', textAlign:'center' }}>Western Lowland Gorilla · Taronga Zoo</p>
          <div style={{ width:'48px', height:'2px', background:'rgba(100,220,140,0.55)', margin:'0.5rem auto 1.4rem' }} />
          <div style={{ width:'100%', background:'rgba(255,255,255,0.06)', border:'1px solid rgba(255,255,255,0.11)', borderRadius:'14px', padding:'1.1rem 1.2rem', marginBottom:'0.85rem' }}>
            <p style={{ fontSize:'0.65rem', fontWeight:800, color:'rgba(100,220,140,0.85)', textTransform:'uppercase', letterSpacing:'0.12em', margin:'0 0 0.55rem' }}>Gorilla Diet Facts</p>
            <p style={{ fontSize:'0.9rem', color:'rgba(255,255,255,0.88)', lineHeight:1.65, margin:0 }}>
              Gorillas eat <strong style={{ color:'white' }}>leaves, bamboo &amp; fruit</strong> every day - up to <strong style={{ color:'#F4A460' }}>18 kg!</strong> They also eat <strong style={{ color:'white' }}>termites</strong> for protein. No meat, ever!
            </p>
          </div>
          <div style={{ width:'100%', background:'rgba(255,255,255,0.06)', border:'1px solid rgba(255,255,255,0.11)', borderRadius:'14px', padding:'1.1rem 1.2rem', marginBottom:'1.1rem' }}>
            <p style={{ fontSize:'0.65rem', fontWeight:800, color:'rgba(100,220,140,0.85)', textTransform:'uppercase', letterSpacing:'0.12em', margin:'0 0 0.55rem' }}>How to Play</p>
            {[['🍃','Tap ingredients in the order shown'],['🧠','Memorise the recipe before it hides!'],['🍽️','Hit Serve when your stack is ready'],['🔥','Build combos for bonus points']].map(([em,txt]) => (
              <div key={em} style={{ display:'flex', alignItems:'flex-start', gap:'0.55rem', marginBottom:'0.38rem' }}>
                <span style={{ fontSize:'1rem', lineHeight:1.3, flexShrink:0 }}>{em}</span>
                <span style={{ fontSize:'0.85rem', color:'rgba(255,255,255,0.8)', lineHeight:1.45 }}>{txt}</span>
              </div>
            ))}
          </div>
          <button onClick={startGame} style={{ width:'100%', padding:'1.05rem', borderRadius:'40px', border:'none', background:'linear-gradient(to right,#2A8A40,#1E6A30)', color:'white', fontSize:'1.05rem', fontWeight:700, cursor:'pointer', textTransform:'uppercase', letterSpacing:'0.12em' }}>
            Start Serving! 🦍
          </button>
        </div>
        <StudentGuide screen="mission-gorilla" />
      </div>
    );
  }

  // PLAYING
  if (schlPhase === 'game' && phase === 'playing') {
    const moodImg = cust.img[mood === 'happy' ? 'h' : mood === 'mad' ? 'm' : 'n'];
    return (
      <div className="gwr-wrap">
        <div className="gwr-game">
          {/* ⚠️ Score, timer and combo are one row INSIDE the grid. The timer used to be a
              lone disc pinned to the top-right of the viewport, so it clipped off the top
              of the screen — and the score was not on the play screen at all, which left a
              child building combos with no idea what they were worth until the shift ended. */}
          <div className="gwr-hud">
            {/* ⚠️ SERVED, not a score. The HUD used to count an invented currency into the
                thousands; this is the number the student is actually playing for and the
                one their badge points come from. */}
            <div className="gwr-hudStat">
              <span className="gwr-hudLabel">Served</span>
              <span className="gwr-hudValue">{customers}</span>
            </div>
            <div className={`gwr-timer${timeLeft <= 10 ? ' low' : ''}`} style={{ '--timerAngle': `${timerAng}deg` }}>
              <span>{Math.ceil(timeLeft)}</span>
            </div>
            <div className="gwr-hudStat right">
              <span className="gwr-hudLabel">Streak</span>
              <span className={`gwr-hudValue combo${streak < 1 ? ' off' : ''}`}>{streak}</span>
            </div>
          </div>

          <div className="gwr-order">
            <div className="gwr-orderName">{cust.title}</div>
            <div className="gwr-orderSpeech">Gorilla Whopper!</div>
            <div className="gwr-orderMood">
              {mood === 'happy' ? `${cust.name} is happy!` : mood === 'mad' ? `${cust.name} is mad!` : cust.ready}
            </div>
            {/* ⚠️ The chips carry the REAL ingredient icon. Emoji beside painted icons was the
                clash of this whole screen in miniature, and it made the student match two
                different drawings of the same thing.
                🚫 DO NOT NUMBER THE CHIPS. A 1 and a 2 were added here to make the sequence
                   explicit and were read as QUANTITIES instead — "2x Fruit" rather than
                   "Fruit second". Left to right is already the order, and a badge on a food
                   chip means how many of it, to everyone who has ever ordered anything. */}
            <div className={`gwr-recipe${orderHidden ? ' hidden' : ''}`}>
              {order.map((id, i) => {
                const ing = INGREDIENTS.find(x => x.id === id);
                return (
                  <span key={i} className="gwr-chip">
                    <img src={ing.icon} alt="" />
                    {ing.label}
                  </span>
                );
              })}
            </div>
            <div className={`gwr-cover${orderHidden ? ' show' : ''}`}>
              <span className="gwr-coverText">Remember!</span>
              <span className="gwr-coverDots">{order.map((_, i) => <span key={i} />)}</span>
            </div>
            <div className={`gwr-portrait${mood === 'happy' ? ' happy' : mood === 'mad' ? ' mad' : ''}`}>
              <img src={moodImg} alt={cust.name} />
            </div>
          </div>

          <div className="gwr-scene">
            <div key={`gt-${toastKey}`} className={`gwr-toast${toastGood ? ' good' : ' bad'}${toastKey > 0 ? ' show' : ''}`}>{toastText}</div>
            <div key={`gc-${comboBurstKey}`} className={`gwr-burst${comboBurstKey > 0 ? ' show' : ''}`}>{comboBurstText}</div>
            <div className="gwr-counter" />
            {/* 🚫 No mix-blend-mode on this sprite — see the note in global.css. */}
            <div className="gwr-serverSprite">
              <img src="/gorilla-game/server_body_idle.webp" alt="" />
            </div>
            <div className="gwr-stackArea">
              <div className="gwr-burger">
                <div className="gwr-topBun" style={{ bottom: `${topBunBot}px` }} />
                <div className="gwr-fillings">
                  {selected.map((id, i) => <div key={i} className={`gwr-layer ${id}`} />)}
                </div>
                <div className="gwr-bottomBun" />
              </div>
              <div className="gwr-board" />
            </div>
            {flyIng && (
              <div key={`gf-${flyKey}`} className="gwr-fly">
                <img src={flyIng.icon} alt="" />
              </div>
            )}
          </div>

          <div className="gwr-serveRow">
            <button className="gwr-btn gwr-btnServe" onClick={serveOrder} disabled={resolving || selected.length === 0}>Serve</button>
            <button className="gwr-btn gwr-btnClear" onClick={() => !resolving && setSelected([])}>Clear</button>
          </div>

          {/* ⚠️ Named tiles on a shelf. Four unlabelled pictures against a recipe written in
              words is a reading task bolted onto a memory game, and it lands hardest on the
              Stage 2 and 3 classes this mission is meant to be easiest for. */}
          <div className={`gwr-tray${resolving ? ' locked' : ''}`}>
            {INGREDIENTS.map(ing => (
              <button key={ing.id} className="gwr-tile" onClick={() => addIngredient(ing.id)}>
                <img src={ing.icon} alt="" />
                <span className="gwr-tileName">{ing.label}</span>
              </button>
            ))}
          </div>
        </div>
        <StudentGuide screen="mission-gorilla" />
      </div>
    );
  }
  // RESULTS
  if (schlPhase === 'game' && phase === 'results') {
    return (
      <div style={{ position:'fixed', inset:0, background:'linear-gradient(160deg,#071A0C 0%,#0D3320 50%,#0A2010 100%)', display:'flex', flexDirection:'column', overflowY:'auto' }}>
        <img src="images/gorilla.jpg" alt="" style={{ position:'absolute', inset:0, width:'100%', height:'100%', objectFit:'cover', opacity:0.13, pointerEvents:'none' }} />
        <div style={{ flex:'1 1 auto', display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', padding:'1.5rem 1.25rem', maxWidth:'440px', margin:'0 auto', width:'100%', position:'relative', zIndex:1 }}>
          <div style={{ fontSize:'3.5rem', lineHeight:1, marginBottom:'0.4rem', textAlign:'center' }}>🦍</div>
          <h1 className="taronga-title" style={{ fontSize:'clamp(2.2rem,9vw,3rem)', color:'white', margin:'0 0 0.5rem', textAlign:'center' }}>Shift Over!</h1>
          <div style={{ display:'flex', justifyContent:'center', gap:'2.5rem', background:'rgba(255,255,255,0.06)', border:'1px solid rgba(255,255,255,0.11)', borderRadius:'14px', padding:'1.1rem', marginBottom:'0.85rem', width:'100%' }}>
            <div style={{ textAlign:'center' }}>
              <div style={{ fontSize:'2.4rem', fontWeight:900, color:'rgba(100,220,140,0.95)' }}>{customers}</div>
              <div style={{ fontSize:'0.65rem', color:'rgba(255,255,255,0.55)', fontWeight:700, textTransform:'uppercase', letterSpacing:'0.1em' }}>Served</div>
            </div>
            <div style={{ width:'1px', background:'rgba(255,255,255,0.12)' }} />
            <div style={{ textAlign:'center' }}>
              <div style={{ fontSize:'2.4rem', fontWeight:900, color:'rgba(100,220,140,0.95)' }}>{bestServed}</div>
              <div style={{ fontSize:'0.65rem', color:'rgba(255,255,255,0.55)', fontWeight:700, textTransform:'uppercase', letterSpacing:'0.1em' }}>Best</div>
            </div>
          </div>
          {/* ⚠️⚠️ THIS IS WHERE THE GAME STOPS BEING DECORATION. Until now the mission
              awarded nothing: a student saw a four-figure score and it went nowhere.
              `gamePoints` rides on missionContext because the badge is not written until
              they submit their observation, two screens later. */}
          <div style={{ width:'100%', background:'rgba(100,220,140,0.1)', border:'1px solid rgba(100,220,140,0.3)', borderRadius:'14px', padding:'1rem 1.2rem', marginBottom:'0.85rem', textAlign:'center' }}>
            <div style={{ fontSize:'0.7rem', fontWeight:700, color:'rgba(100,220,140,0.75)', textTransform:'uppercase', letterSpacing:'0.12em', marginBottom:'0.3rem' }}>Game Points Earned</div>
            <div style={{ fontSize:'3rem', fontWeight:800, color:'white', lineHeight:1 }}>{ptsForServed(bestServed)}</div>
            <div style={{ fontSize:'0.75rem', color:'rgba(255,255,255,0.5)', marginTop:'0.2rem' }}>
              from your best shift of {bestServed} {bestServed === 1 ? 'customer' : 'customers'}
            </div>
          </div>
          <div style={{ width:'100%', background:'rgba(255,255,255,0.06)', border:'1px solid rgba(255,255,255,0.11)', borderRadius:'14px', padding:'1rem 1.2rem', marginBottom:'0.85rem', textAlign:'left' }}>
            <p style={{ fontSize:'0.88rem', color:'rgba(255,255,255,0.82)', lineHeight:1.65, margin:0 }}>
              <strong style={{ color:'rgba(100,220,140,0.9)' }}>Did you know?</strong> Gorillas spend up to <strong style={{ color:'white' }}>6 hours a day</strong> foraging - mostly leaves, bark, roots and fruit from the rainforest floor.
            </p>
          </div>

          {/* 🚫 Do not move this to the badge screen. A student who closes the app after the
              quiz would lose points they have already been shown. */}
          <button onClick={() => {
              setMissionContext(prev => ({ ...(prev || {}), gamePoints: ptsForServed(bestServed) }));
              setSchlPhase('mcq'); setShowResult(false); setIsProcessingAnswer(false);
            }}
            style={{ width:'100%', padding:'1.05rem', borderRadius:'40px', border:'none', background:'linear-gradient(to right,#2A8A40,#1E6A30)', color:'white', fontSize:'1.05rem', fontWeight:700, cursor:'pointer', textTransform:'uppercase', letterSpacing:'0.12em', marginBottom:'0.55rem' }}>
            {isEnglish ? 'Read the Story →' : 'Answer the Diet Question →'}
          </button>
          <button onClick={startGame}
            style={{ width:'100%', padding:'0.8rem', borderRadius:'40px', border:'1px solid rgba(255,255,255,0.14)', background:'rgba(255,255,255,0.06)', color:'rgba(255,255,255,0.75)', fontSize:'0.9rem', fontWeight:700, cursor:'pointer' }}>
            Play Again
          </button>
        </div>
        <StudentGuide screen="mission-gorilla" />
      </div>
    );
  }

  // MCQ
  if (schlPhase === 'mcq') {
    return (
      <div style={{ position:'fixed', inset:0, background: showResult ? (isCorrect ? 'linear-gradient(135deg,#10b981 0%,#059669 100%)' : 'linear-gradient(135deg,#ef4444 0%,#dc2626 100%)') : 'linear-gradient(160deg,#071A0C 0%,#0D3320 50%,#0A2010 100%)', transition:'background 0.5s ease', display:'flex', flexDirection:'column' }}>
        <img src="images/gorilla.jpg" alt="" style={{ position:'absolute', inset:0, width:'100%', height:'100%', objectFit:'cover', opacity:0.08, pointerEvents:'none' }} />
        <div style={{ background:'rgba(0,0,0,0.35)', backdropFilter:'blur(2px)', padding:'0.6rem 1rem', flex:'0 0 auto', zIndex:100 }}>
          <div style={{ maxWidth:'900px', margin:'0 auto', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
            <button onClick={() => setCurrentScreen('map')} style={{ background:'rgba(255,255,255,0.1)', border:'1px solid rgba(255,255,255,0.2)', color:'white', padding:'0.5rem 1rem', borderRadius:'var(--t-r-pill)', cursor:'pointer', fontSize:'0.85rem', fontWeight:600 }}>← Back</button>
            <img src="images/logo.png" alt="Taronga Tracka" style={{ height:'45px', width:'auto', opacity:0.8 }} onError={e => e.target.style.display='none'} />
            <div style={{ width:'70px' }} />
          </div>
        </div>
        {showResult && (
          <div className="animate-scale-in" style={{ textAlign:'center', padding:'clamp(1.5rem,3vh,2rem)', background:'rgba(255,255,255,0.95)', borderRadius:'var(--t-r-xl)', boxShadow:'var(--t-shadow-lg)', margin:'clamp(1rem,2vh,1.5rem)', maxWidth:'90%', marginLeft:'auto', marginRight:'auto', marginTop:'clamp(1rem,3vh,2rem)', position:'relative', zIndex:1 }}>
            <div style={{ fontSize:'clamp(3rem,8vh,4.5rem)', marginBottom:'0.5rem' }}>{isCorrect ? '✓' : '✗'}</div>
            <h2 className="heading-display" style={{ fontSize:'clamp(2rem,5vh,3rem)', color: isCorrect ? '#10b981' : '#ef4444', marginBottom:'0.4rem' }}>{isCorrect ? 'Correct!' : 'Try Again'}</h2>
            {isCorrect && mcqQ && (mcqQ.stageFacts?.[classStage] || mcqQ.fact) && (
              <div style={{ background:'linear-gradient(135deg,#FFF9E6 0%,#FFE6B3 100%)', borderRadius:'var(--t-r-md)', padding:'clamp(1rem,2vh,1.5rem)', marginTop:'0.8rem', marginBottom:'1rem' }}>
                <p style={{ color:'#333', fontSize:'clamp(0.9rem,2vh,1.1rem)', lineHeight:1.5, fontWeight:500 }}>💡 {mcqQ.stageFacts?.[classStage] || mcqQ.fact}</p>
              </div>
            )}
            <button onClick={() => { if (isCorrect) { setCurrentScreen('observation'); setSchlPhase('game'); setPhase('intro'); } else { setIsProcessingAnswer(false); setShowResult(false); } }}
              style={{ background: isCorrect ? 'linear-gradient(135deg,#10b981,#059669)' : 'linear-gradient(135deg,#ef4444,#dc2626)', color:'white', border:'none', padding:'clamp(0.8rem,2vh,1.2rem) clamp(2rem,5vw,3rem)', fontSize:'clamp(1rem,2.5vh,1.3rem)', fontWeight:700, borderRadius:'var(--t-r-pill)', cursor:'pointer', textTransform:'uppercase', marginTop:'0.5rem' }}>
              {isCorrect ? 'Continue to Observation →' : 'Try Again'}
            </button>
          </div>
        )}
        {!showResult && mcqQ && (
          <div style={{ flex:'1 1 0', minHeight:0, overflowY:'auto', width:'100%', paddingTop:'1rem', paddingBottom:'1rem', paddingLeft:'max(1rem, calc((100% - 600px) / 2))', paddingRight:'max(1rem, calc((100% - 600px) / 2))', position:'relative', zIndex:1 }}>
            <div style={{ background:'rgba(255,255,255,0.08)', border:'1px solid rgba(255,255,255,0.15)', borderRadius:'var(--t-r-md)', padding:'1.2rem', marginBottom:'1rem', backdropFilter:'blur(8px)' }}>
              <p style={{ fontSize:'0.65rem', fontWeight:800, color:'rgba(100,220,140,0.85)', textTransform:'uppercase', letterSpacing:'0.12em', margin:'0 0 0.35rem' }}>
                {isEnglish ? 'Reading Comprehension' : classSubject === 'maths' ? 'Gorilla Maths Challenge' : 'Gorilla Diet Challenge'}
              </p>
              <h2 style={{ fontSize:'1.15rem', fontWeight:700, color:'white', marginBottom:'0.25rem' }}>
                {isEnglish ? 'The Big Serve 🍔' : classSubject === 'maths' ? mcqQ?.q : 'What do gorillas mainly eat?'}
              </h2>
              <p style={{ fontSize:'0.82rem', color:'rgba(255,255,255,0.6)', margin:0 }}>
                {isEnglish ? 'Read the story, then answer the question.' : classSubject === 'maths' ? 'Use what you recorded in the game to answer.' : 'Use what you learned in the game to answer.'}
              </p>
            </div>

            {isEnglish && mcqQ.passage && (
              <div style={{ background:'rgba(255,255,255,0.95)', borderRadius:'var(--t-r-md)', padding:'1.2rem 1.4rem', marginBottom:'1rem' }}>
                {mcqQ.passage.split('\n').map((line, i) => (
                  <p key={i} style={{ fontSize: i === 0 ? '1rem' : '0.92rem', color: i === 0 ? '#1a1a1a' : '#333', margin: i === 0 ? '0 0 0.75rem' : '0.35rem 0 0', lineHeight:1.65, fontWeight: i === 0 ? 700 : 400, fontStyle: i > 0 ? 'italic' : 'normal' }}>{line}</p>
                ))}
              </div>
            )}

            <div style={{ background:'rgba(255,255,255,0.08)', border:'1px solid rgba(255,255,255,0.15)', borderRadius:'var(--t-r-md)', padding:'1.2rem', backdropFilter:'blur(8px)' }}>
              <p style={{ fontSize:'clamp(0.9rem,2vh,1.05rem)', fontWeight:600, color:'white', marginBottom:'1rem', lineHeight:1.4 }}>
                {isEnglish ? mcqQ.stageVariants?.[classStage] : classSubject === 'maths' ? 'Choose the correct answer:' : mcqQ.q}
              </p>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0.75rem' }}>
                {(isEnglish ? mcqQ.stageOptions?.[classStage] : mcqQ.options)?.map((opt, i) => (
                  <button key={i} onClick={() => !isProcessingAnswer && handleQuizAnswer(0, i, isEnglish ? mcqQ.stageCorrect?.[classStage] : mcqQ.correct)}
                    style={{ textAlign:'left', padding:'clamp(0.75rem,2vh,1.1rem) clamp(0.5rem,1vh,0.8rem)', borderRadius:'var(--t-r-md)', border:'2px solid rgba(100,220,140,0.35)', background:'rgba(255,255,255,0.07)', cursor:'pointer', fontSize:'clamp(0.82rem,1.7vh,0.95rem)', fontWeight:600, color:'white', lineHeight:1.3, minHeight:'clamp(60px,10vh,80px)', display:'flex', alignItems:'center' }}>
                    {opt}
                  </button>
                ))}
              </div>
              {!isEnglish && <div style={{ marginTop:'0.5rem' }}><MathsCalculator /></div>}
            </div>
          </div>
        )}
        <StudentGuide screen={isEnglish ? 'gorilla-reading' : 'mission-gorilla'} />
      </div>
    );
  }

  return null;
}
