import { useState, useMemo, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import { useStudent } from '../../context/StudentContext';
import { getStageQuestions } from '../../utils/helpers';
import MathsCalculator from '../../components/MathsCalculator';
import StudentGuide from '../../components/StudentGuide';

// ⚠️⚠️ PARAGRAPHS ARE PRESENTATION ONLY — NOT ONE WORD IS CHANGED. This was a single
//    230-word string rendered as one unbroken block at 0.9rem, which is a wall of text for
//    the Stage 3 readers it is aimed at. The breaks fall at the narrative beats: the chase,
//    the stop, the words that change it, and what followed.
// 🚫 Do not edit the wording of a Dreaming story to make it fit a layout. If the text ever
//    needs to change, that is a conversation with Taronga and the source, not a code edit.
const DREAMING_PASSAGE = [
  'Warrigal, the old dingo, was hungry. He had been stalking a wallaby through the scrub when an old mundurra, a hunter, scared it away. The mundurra spotted Warrigal and raised his spear (his tura), so Warrigal ran.',
  'But both were old and tired, and when Warrigal could run no further, he turned and faced the hunter. "Why do you chase me, old brother?" he panted. The mundurra was also relieved to stop.',
  '"We are both lonely hunters," said Warrigal, "and our old age unites us." The mundurra lowered his spear and sat down. Together they worked out that they might both eat better if they hunted as a team.',
  'And so they did, sharing food and campfires, and becoming close friends. So did all their descendants. Men and dogs have hunted together ever since.',
];

const DINGO_ENGLISH_MCQ = {
  stageQ: {
    1: 'Why does Warrigal stop running away from the hunter?',
    2: 'Why does the old mundurra lower his spear and sit down?',
    3: 'Warrigal calls the hunter "old brother." How does this change the situation?',
    4: 'What does the writer suggest is more powerful than the urge to survive alone?',
    5: 'The story ends: "So did all their descendants - men and dogs." What kind of story is this, and what does that ending do?',
  },
  stageOptions: {
    1: [
      'He is too fast for the hunter and stops to rest',
      'He cannot run any further - he is too old and tired',
      'He decides he wants to fight',
      'He wants to make friends straight away',
    ],
    2: [
      'He has caught Warrigal and is resting before eating him',
      'He thinks Warrigal is too skinny to bother with',
      'He is also exhausted from the chase, and Warrigal\'s words give him a reason to stop',
      'He has spotted another animal to hunt',
    ],
    3: [
      'It insults the hunter and makes him more angry',
      'It reminds the hunter they are enemies',
      'It reframes their relationship - instead of predator and prey, they share something in common',
      'It confuses the hunter who does not understand dingoes',
    ],
    4: [
      'Youth and physical strength',
      'The hunter\'s skill with the spear',
      'Recognising a shared struggle and choosing to cooperate',
      'The dingo\'s speed and cunning',
    ],
    5: [
      'It is an adventure story - the ending shows what happened to the main characters',
      'It is an informative text - the ending summarises facts about dingoes',
      'It is a Dreaming story - the ending extends meaning beyond two characters to explain the origin of the bond between humans and dogs across all time',
      'It is a persuasive text trying to convince readers to respect dingoes',
    ],
  },
  stageCorrect: { 1: 1, 2: 2, 3: 2, 4: 2, 5: 2 },
  stageFacts: {
    1: 'Age and exhaustion level the playing field. When neither hunter can keep going, both must find another way. Warrigal uses words instead of speed - that is how the story turns.',
    2: 'Warrigal uses words as tools. By naming a shared identity - "old brother" - he gives the hunter a reason to stop. This is the story\'s turning point: language, not strength, changes everything.',
    3: 'In this story, shared vulnerability is stronger than rivalry. The moment Warrigal names what they have in common, the hunter stops thinking of him as prey. Connection comes from recognising what we share.',
    4: 'The story suggests that cooperation, born from recognising a shared struggle, is more powerful than competing alone. Both hunter and dingo eat better together than separately.',
    5: 'This is a Dreaming story - a form of Aboriginal storytelling that carries cultural knowledge and explains how the world came to be. The ending moves from a single event to a universal truth: the bond between humans and dogs began with one act of choosing partnership over predation.',
  },
};

const STORY_SEQUENCE = [
  { id:'hunt',    label:'Warrigal stalks the bunderra',           desc:'Both are hungry hunters' },
  { id:'scare',   label:'The mundurra scares the wallaby away',   desc:'Both miss out on food' },
  { id:'chase',   label:'The mundurra chases Warrigal',           desc:'Both exhausted, neither fast' },
  { id:'brother', label:'"Why do you chase me, old brother?"',    desc:'Warrigal uses words, not speed' },
  { id:'agree',   label:'They agree to hunt together',            desc:'Shared struggle becomes partnership' },
  { id:'friends', label:'They share food and campfires for life', desc:'The beginning of all their kind' },
];

// ⚠️⚠️ NO EMOJI AND NO PHOTOGRAPHS ON THE STORY BEATS, and the second half of that is the
//    part worth keeping. The science side of this mission now uses five photographs, so the
//    obvious move is to give this side pictures too — it is the WRONG move twice over.
//    First, these are narrative moments, not things: "Why do you chase me, old brother?"
//    cannot be photographed, and a stock photo standing in for a line of dialogue reads as
//    filler. Second, this is a Dreaming story, and decorating it with bought stock imagery
//    of someone else's hunt is careless in a way a blank space never is.
// ✅ The beats are numbered 1-6 in the timeline and carry their own label and description.
//    That is enough: the ORDER is the activity, and the words are the content.
// ⚠️ `emoji` and `name` are separate fields. They used to be one `label` string that the
//    render pulled apart with `label.split(' ')[0]` for the icon and `.slice(1).join(' ')`
//    for the text — which silently breaks the moment a name contains a space or an emoji
//    is swapped for one that is two code points.
// ⚠️⚠️ PHOTOGRAPHS, NOT EMOJI AND NOT DRAWINGS. This mission was the only one in the app
//    whose entire visual content was system emoji on white cards — 11 of them, and not one
//    image file — while the gorilla ships 17 pieces of painted art and the sea lion 22.
//    That is what made it look cheap. Flat SVG silhouettes were tried next and still did
//    not carry it: a food chain is about real living things, and a drawn kangaroo beside a
//    drawn mushroom reads as clip art however carefully it is drawn.
// ✅ Five photographs, cropped square and shown as circular tokens.
// ⚠️⚠️ THE SET WAS CHOSEN FOR ONE PALETTE, NOT ONE SUBJECT. A bright blue-sky sun was
//    rejected outright because it fought the dusk bushland this mission is set in — the
//    chain reads as one thing only because all five are warm and golden. 🚫 Do not swap one
//    of these for a photo picked on subject alone; a single cool or grey image breaks the
//    set, and five mismatched photos look worse than the drawings did.
// 🚫 Do not mix these with emoji or drawn icons in the same chain. Half-photo, half-drawn
//    looks worse than either on its own.
// ⚠️ Sources: sun, grass and decomposer are Pexels (free licence, commercial use, no
//    attribution required — IDs 4096864, 6331042, 8258138). The kangaroo and dingo are the
//    app's OWN existing photos, re-cropped — so nothing new was licensed for those.
// ⚠️ 256px WebP, ~76KB for all five. They are displayed at 38-44px, so that is roughly 3x
//    for a retina screen and there is no reason to ship them larger.
const CHAIN_PHOTO = {
  sun:        'images/chain-sun.webp',
  grass:      'images/chain-grass.webp',
  kangaroo:   'images/chain-kangaroo.webp',
  dingo:      'images/chain-dingo.webp',
  decomposer: 'images/chain-decomposer.webp',
};

function ChainIcon({ id, size = 44 }) {
  const src = CHAIN_PHOTO[id];
  if (!src) return null;
  return (
    <span style={{
      width: size, height: size, flexShrink: 0, display: 'block',
      borderRadius: '50%', overflow: 'hidden',
      border: '1.5px solid rgba(232,163,61,0.45)',
      boxShadow: '0 2px 7px rgba(0,0,0,0.32)',
      background: 'rgba(255,255,255,0.05)',
    }}>
      <img src={src} alt="" aria-hidden="true" loading="lazy"
        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
    </span>
  );
}

const CORRECT_SEQUENCE = [
  // 🚫 No `emoji` field here any more — these are drawn by <ChainIcon id={...} />.
  { id:'sun',        name:'Sun',        role:'Energy source' },
  { id:'grass',      name:'Grass',      role:'Producer' },
  { id:'kangaroo',   name:'Kangaroo',   role:'Herbivore' },
  { id:'dingo',      name:'Dingo',      role:'Apex predator' },
  { id:'decomposer', name:'Decomposer', role:'Breaks down matter' },
];

// ⚠️ A press that travels less than this is a TAP, not a drag. 6px is small enough that a
//    deliberate drag always beats it and large enough to absorb the wobble of a finger on a
//    moving bus, which is where half these lessons happen.
// ⚠️⚠️ A SCOPED STYLESHEET, BECAUSE INLINE STYLES CANNOT DO MEDIA QUERIES. The chain was a
//    560px column stranded in a field of empty brown on anything wider than a phone, and a
//    phone is not the only place this gets looked at. It is built as an ARRAY OF LINES rather
//    than a template literal on purpose: this repo has already lost a build to a stray
//    backtick inside a CSS string, and an array of single-quoted lines cannot do that.
// ⚠️ The SPINE is the point of the redesign. Five bordered boxes stacked up read as five
//    separate things — a form with five empty fields. One continuous rail down the left with
//    the numbers sitting on it reads as a chain, which is the thing being taught.
const DINGO_CSS = [
  '.dg-col { width:100%; max-width:560px; margin:0 auto; }',
  '@media (min-width: 980px) {',
  '  .dg-col { max-width:980px; display:grid; grid-template-columns:1fr 360px; gap:1.5rem; align-items:start; }',
  '  .dg-col > .dg-full { grid-column:1 / -1; }',
  '}',
  '.dg-row { display:grid; grid-template-columns:30px 1fr; column-gap:0.7rem; }',
  '.dg-spine { position:relative; display:flex; flex-direction:column; align-items:center; }',
  '.dg-num { width:28px; height:28px; border-radius:50%; display:flex; align-items:center; justify-content:center;',
  '  font-size:0.76rem; font-weight:800; flex-shrink:0; margin-top:24px; z-index:1; transition:all 0.2s;',
  '  background:#3A2415; border:1.5px solid rgba(255,255,255,0.18); color:rgba(255,255,255,0.42); }',
  '.dg-row.is-full .dg-num { background:#E8A33D; border-color:#E8A33D; color:#2C1A0E; }',
  '.dg-row.is-right .dg-num { background:#4ADE80; border-color:#4ADE80; color:#14321E; }',
  '.dg-row.is-wrong .dg-num { background:#ef4444; border-color:#ef4444; color:#ffffff; }',
  '.dg-rail { flex:1; width:2px; background:rgba(255,255,255,0.1); margin:4px 0 -6px; }',
  '.dg-row.is-full .dg-rail, .dg-row.is-right .dg-rail { background:rgba(232,163,61,0.45); }',
  '.dg-slot { min-height:76px; border-radius:14px; display:flex; align-items:center; gap:0.75rem;',
  '  padding:0.5rem 0.75rem; margin-bottom:0.55rem; transition:background 0.18s, border-color 0.18s, transform 0.12s;',
  '  border:1.5px dashed rgba(255,255,255,0.15); background:rgba(255,255,255,0.022); }',
  '.dg-row.is-full .dg-slot { border:1.5px solid rgba(232,163,61,0.6); background:rgba(232,163,61,0.11); }',
  '.dg-row.is-right .dg-slot { border:1.5px solid rgba(74,222,128,0.55); background:rgba(74,222,128,0.10); }',
  '.dg-row.is-wrong .dg-slot { border:1.5px solid rgba(239,68,68,0.7); background:rgba(239,68,68,0.13); }',
  '.dg-row.is-over .dg-slot { border:2px solid rgba(255,214,140,0.95); background:rgba(255,214,140,0.2);',
  '  transform:scale(1.015); box-shadow:0 6px 20px rgba(0,0,0,0.35); }',
  '.dg-ring { width:56px; height:56px; border-radius:50%; flex-shrink:0;',
  '  border:1.5px dashed rgba(255,255,255,0.18); background:rgba(0,0,0,0.14); }',
  '.dg-row.is-over .dg-ring { border-color:rgba(255,214,140,0.85); background:rgba(255,214,140,0.12); }',
  '.dg-card { display:flex; align-items:center; gap:0.6rem; padding:0.55rem; border-radius:13px; cursor:grab;',
  '  touch-action:none; user-select:none; -webkit-user-select:none;',
  '  transition:opacity 0.15s, transform 0.12s, border-color 0.15s, background 0.15s;',
  '  border:1.5px solid rgba(255,255,255,0.14); background:rgba(255,255,255,0.055); }',
  '.dg-card:active { transform:scale(0.97); }',
  '@media (hover:hover) { .dg-card:hover { border-color:rgba(232,163,61,0.65); background:rgba(232,163,61,0.1); } }',
  '.dg-tray { display:grid; grid-template-columns:1fr 1fr; gap:0.55rem; align-content:start; min-height:132px; }',
  '@media (min-width: 980px) { .dg-tray { grid-template-columns:1fr; min-height:0; } }',
].join('\n');

const DRAG_SLOP = 6;

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export default function DingoMission() {
  const { setCurrentScreen, classStage, classSubject } = useApp();
  const {
    currentAnimal, showResult, setShowResult, isCorrect,
    setIsProcessingAnswer, handleQuizAnswer, handleNextQuestion,
  } = useStudent();

  const isEnglish = classSubject === 'english';

  const [slots,     setSlots]     = useState(() => Array(CORRECT_SEQUENCE.length).fill(null));
  const [dragId,    setDragId]    = useState(null);
  const [dragXY,    setDragXY]    = useState({ x: 0, y: 0 });
  const [hoverSlot, setHoverSlot] = useState(null);
  const [storySlots,    setStorySlots]    = useState(() => Array(STORY_SEQUENCE.length).fill(null));
  const [englishPhase,  setEnglishPhase]  = useState(0);
  // ⚠️⚠️ THE QUESTION IS ITS OWN PAGE. It used to be revealed UNDER the finished chain, so a
  //    student who had just got the chain right had to scroll past it to find the thing they
  //    had unlocked — on a phone the question was entirely below the fold and nothing said so.
  //    0 = building the chain, 1 = answering. 🚫 Do not put the MCQ back under the chain.
  const [chainPhase,    setChainPhase]    = useState(0);
  const shuffled      = useMemo(() => shuffle(CORRECT_SEQUENCE), []);
  const storyShuffled = useMemo(() => shuffle(STORY_SEQUENCE), []);
  const currentQuestion = getStageQuestions(currentAnimal, classStage, classSubject)[0];
  const correctAnswerIndex = isEnglish
    ? (DINGO_ENGLISH_MCQ.stageCorrect[classStage] ?? 1)
    : (currentQuestion?.correct ?? 0);
  const fact = isEnglish
    ? DINGO_ENGLISH_MCQ.stageFacts[classStage]
    : (currentQuestion?.stageFacts?.[classStage] || currentQuestion?.fact);

  // ⚠️⚠️ POINTER EVENTS, NOT THE HTML5 DRAG-AND-DROP API. `draggable` + `onDragStart` fires
  //    NOTHING on a touch screen, so that route ships an activity that works on the laptop it
  //    was built on and is dead on every device a student actually holds — the Oppos, the
  //    school iPads, any phone. 🚫 Never reach for `draggable` in this app.
  // ⚠️ `touchAction:'none'` on every card is load-bearing. Without it the browser claims a
  //    vertical drag for scrolling and the card never moves.
  // ✅ TAP STILL WORKS, and that is not a nicety. Tap a tray card and it goes to the first
  //    empty slot; tap a placed card and it comes back. A drag-only activity excludes any
  //    student who cannot hold and move a finger precisely, and this app is used by support
  //    units. 🚫 Do not remove the tap path to "simplify" the gesture handling.
  const placedCount     = slots.filter(Boolean).length;
  const allPlaced       = placedCount === CORRECT_SEQUENCE.length;
  const chainCorrect    = allPlaced && slots.every((id, i) => id === CORRECT_SEQUENCE[i].id);
  const isCompleteChain = chainCorrect;
  const trayItems       = shuffled.filter(o => !slots.includes(o.id));

  // ⚠️ The slot rectangles are measured ONCE at pointer-down and reused for the whole
  //    gesture. Measuring them live would re-read a layout that the drag itself is changing
  //    — the same trap that made the chimpanzee graph read every drag against a stale rect.
  const dragRef = useRef({ id: null, from: null, x0: 0, y0: 0, moved: false, rects: [] });
  const slotEls = useRef([]);

  // ⚠️⚠️ ONE DRAG IMPLEMENTATION, USED BY BOTH HALVES OF THIS MISSION. The science food
  //    chain and the English story timeline are the same activity — put N things in order —
  //    so they share the gesture code and differ only in which array they write to.
  // 🚫 Do not fork it per half. A fix to one would silently miss the other, which is exactly
  //    how the three video stitchers in this repo ended up carrying identical bugs for weeks.
  // ⚠️ The drag STATE is shared on purpose too: only one of the two screens is ever mounted,
  //    so a second copy of dragId/hoverSlot would just be two names for the same thing.
  // ⚠️ `ctx` is captured at pointer-down and used for the whole gesture. That is safe because
  //    the slots cannot change mid-drag, and it is what lets one set of handlers serve both.
  const placeIn = (ctx, id, index) => {
    ctx.setSlots(prev => {
      const next = [...prev];
      const from = next.indexOf(id);
      const displaced = next[index];
      next[index] = id;
      // Dropping a placed card on an occupied slot SWAPS the two. A student rearranging two
      // cards that are both down but the wrong way round should not have to pick one up off
      // the floor to do it. A card dragged from the TRAY onto an occupied slot has from === -1,
      // so the card it lands on is simply left out of `slots` and reappears in the tray, which
      // is derived — nothing is ever lost either way.
      if (from !== -1) next[from] = displaced;
      return next;
    });
  };

  const returnToTray = (ctx, id) => ctx.setSlots(prev => prev.map(sl => (sl === id ? null : sl)));

  const onCardDown = (e, id, from, ctx) => {
    if (ctx.locked) return;
    dragRef.current = {
      id, from, ctx, x0: e.clientX, y0: e.clientY, moved: false,
      // ⚠️ Sliced to THIS half's slot count. slotEls is shared, and the English timeline has
      //    six slots to the food chain's five — without the slice a stale sixth entry from the
      //    other screen survives here. A detached element measures 0x0, so it could only ever
      //    be hit at clientX exactly 0, but that would index past the end of a 5-slot array.
      rects: slotEls.current.slice(0, ctx.slots.length).map(el => (el ? el.getBoundingClientRect() : null)),
    };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* capture refused; the move handler still tracks */ }
    setDragXY({ x: e.clientX, y: e.clientY });
  };

  const onCardMove = (e) => {
    const d = dragRef.current;
    if (!d.id) return;
    if (!d.moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < DRAG_SLOP) return;
    if (!d.moved) { d.moved = true; setDragId(d.id); }
    setDragXY({ x: e.clientX, y: e.clientY });
    let hit = null;
    for (let i = 0; i < d.rects.length; i++) {
      const r = d.rects[i];
      if (r && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) hit = i;
    }
    setHoverSlot(hit);
  };

  const onCardUp = () => {
    const d = dragRef.current;
    if (!d.id) return;
    if (!d.moved) {
      if (d.from === 'tray') {
        const empty = d.ctx.slots.indexOf(null);
        if (empty !== -1) placeIn(d.ctx, d.id, empty);
      } else {
        returnToTray(d.ctx, d.id);
      }
    } else if (hoverSlot !== null) {
      placeIn(d.ctx, d.id, hoverSlot);
    } else if (d.from !== 'tray') {
      // dragged out of the chain and dropped on nothing — that reads as "take it off me"
      returnToTray(d.ctx, d.id);
    }
    dragRef.current = { id: null, from: null, ctx: null, x0: 0, y0: 0, moved: false, rects: [] };
    setDragId(null);
    setHoverSlot(null);
  };

  // ⚠️⚠️ MOVE AND UP ARE ON THE CONTAINER, NOT ON THE CARD. They were on each card, which
  //    works only while the pointer stays captured by that card — and a lost or refused
  //    capture (which `setPointerCapture` can do, and which the try/catch around it swallows)
  //    means the pointerup lands on the SLOT instead, where there is no handler. The gesture
  //    then never ends: the card is never dropped and the ghost stays stuck to the cursor
  //    with no way to let go. Caught by dragging it in a real browser; a tap still worked, so
  //    nothing about the code looked wrong.
  // ✅ On a common ancestor the events reach the handler whether capture held or not.
  // 🚫 Do not move these back onto the cards.
  const dragSurface = {
    onPointerMove: onCardMove,
    onPointerUp: onCardUp,
    onPointerCancel: onCardUp,
  };

  // ⚠️⚠️ THE DRAGGED CARD IS DEFINED ONCE AND RENDERED ON BOTH SCREENS. It was written
  //    inline inside the English branch, so the food chain had NO dragged card at all —
  //    the slot under the finger lit up correctly and nothing appeared to be moving, which
  //    looks like the drag is broken even though it works. Found by screenshotting a held
  //    drag; no amount of reading the handlers would have shown it.
  // ⚠️ A VARIABLE, NOT A COMPONENT. Declaring a component inside render is what the eight
  //    standing lint errors in this file are, and this would have been a ninth.
  // ⚠️ `position:fixed` because the chain sits in a scrolling column — an absolutely
  //    positioned card would anchor to the document and slide away under the finger.
  // 🚫 `pointerEvents:'none'` is load-bearing: a card under the cursor becomes the event
  //    target and swallows the very moves driving it, freezing the drag as it starts.
  const dragGhost = dragId ? (
    <div style={{ position:'fixed', left:dragXY.x, top:dragXY.y, transform:'translate(-50%,-50%) rotate(-2deg)',
      pointerEvents:'none', zIndex:9999, display:'flex', alignItems:'center', gap:'0.55rem',
      padding:'0.6rem 0.8rem', borderRadius:'13px', background:'rgba(60,36,18,0.96)',
      border:'1.5px solid rgba(255,214,140,0.8)', boxShadow:'0 10px 28px rgba(0,0,0,0.5)' }}>
      {/* a food-chain card has a photograph; a story beat deliberately has none */}
      <ChainIcon id={dragId} size={40} />
      <div style={{ maxWidth:'62vw' }}>
        <div style={{ fontSize:'0.82rem', fontWeight:800, color:'#FFF6E8', lineHeight:1.25 }}>
          {CORRECT_SEQUENCE.find(o => o.id === dragId)?.name || STORY_SEQUENCE.find(o => o.id === dragId)?.label}
        </div>
        <div style={{ fontSize:'0.66rem', color:'rgba(255,246,232,0.55)' }}>
          {CORRECT_SEQUENCE.find(o => o.id === dragId)?.role || STORY_SEQUENCE.find(o => o.id === dragId)?.desc}
        </div>
      </div>
    </div>
  ) : null;

  const chainCtx = { slots, setSlots, locked: chainCorrect };

  const Header = () => (
    <div style={{ background:'linear-gradient(135deg,var(--jungle-deep) 0%,var(--jungle-mid) 100%)', padding:'0.6rem 1rem', flex:'0 0 auto', zIndex:100 }}>
      <div style={{ maxWidth:'900px', margin:'0 auto', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
        <button onClick={() => setCurrentScreen('map')} style={{ background:'rgba(255,255,255,0.15)', border:'none', color:'white', padding:'0.5rem 1rem', borderRadius:'var(--t-r-pill)', cursor:'pointer', fontSize:'0.85rem', fontWeight:600 }}>← Back</button>
        <img src="images/logo.png" alt="Taronga Tracka" style={{ height:'45px', width:'auto' }} onError={e => e.target.style.display='none'} />
        <div style={{ width:'70px' }} />
      </div>
    </div>
  );

  const ResultCard = ({ feedbackText, factFallback }) => (
    <div className="animate-scale-in" style={{ textAlign:'center', padding:'clamp(1.5rem,3vh,2rem)', background:'rgba(255,255,255,0.95)', borderRadius:'var(--t-r-xl)', boxShadow:'var(--t-shadow-lg)', margin:'clamp(1rem,2vh,1.5rem)', maxWidth:'90%', marginLeft:'auto', marginRight:'auto', marginTop:'clamp(1rem,3vh,2rem)' }}>
      <div style={{ fontSize:'clamp(3rem,8vh,4.5rem)', marginBottom:'0.5rem' }}>{isCorrect ? '✓' : '✗'}</div>
      <h2 className="heading-display" style={{ fontSize:'clamp(2rem,5vh,3rem)', color:isCorrect?'#10b981':'#ef4444', marginBottom:'0.4rem', lineHeight:1.1 }}>{isCorrect ? 'Correct!' : 'Try Again'}</h2>
      {isCorrect && feedbackText && <p style={{ fontSize:'clamp(0.95rem,2.2vh,1.1rem)', color:'#555', marginBottom:'0.8rem', fontStyle:'italic' }}>{feedbackText}</p>}
      {isCorrect && (fact || factFallback) && (
        <div style={{ background:'linear-gradient(135deg,#FFF9E6 0%,#FFE6B3 100%)', borderRadius:'var(--t-r-md)', padding:'clamp(1rem,2vh,1.5rem)', marginTop:'0.8rem', marginBottom:'1rem' }}>
          <p style={{ color:'#333', fontSize:'clamp(0.9rem,2vh,1.1rem)', lineHeight:1.5, fontWeight:500 }}>💡 {fact || factFallback}</p>
        </div>
      )}
      <button onClick={() => { if (isCorrect) { handleNextQuestion(1); } else { setIsProcessingAnswer(false); setShowResult(false); } }}
        style={{ background:isCorrect?'linear-gradient(135deg,var(--t-eucalyptus),var(--t-mid))':'linear-gradient(135deg,#DC2626,#991B1B)', color:'white', border:'none', padding:'clamp(0.8rem,2vh,1.2rem) clamp(2rem,5vw,3rem)', fontSize:'clamp(1rem,2.5vh,1.3rem)', fontWeight:700, borderRadius:'var(--t-r-pill)', cursor:'pointer', textTransform:'uppercase', letterSpacing:'0.05em', boxShadow:'0 4px 12px rgba(0,0,0,0.2)', marginTop:'0.5rem' }}>
        {isCorrect ? 'Continue to Observation →' : 'Try Again'}
      </button>
    </div>
  );

  // ── English phase 0: Dreaming story ─────────────────────────────────────
  if (isEnglish && englishPhase === 0) {
    return (
      <div style={{ position:'fixed', inset:0, background:'#2C1A0E', display:'flex', flexDirection:'column' }}>
        <Header />
        <div style={{ flex:'1 1 0', minHeight:0, overflowY:'auto', width:'100%', paddingTop:'1rem', paddingBottom:'1rem', paddingLeft:'max(1rem, calc((100% - 560px) / 2))', paddingRight:'max(1rem, calc((100% - 560px) / 2))' }}>

          <div style={{ background:'rgba(255,255,255,0.07)', border:'1px solid rgba(255,220,150,0.2)', borderRadius:'14px', padding:'1rem 1.2rem', marginBottom:'0.85rem' }}>
            <p style={{ fontSize:'0.6rem', fontWeight:800, color:'rgba(255,200,100,0.8)', textTransform:'uppercase', letterSpacing:'0.14em', margin:'0 0 0.35rem' }}>Aboriginal Dreaming Story</p>
            <h2 style={{ fontSize:'1.15rem', fontWeight:700, color:'white', margin:'0 0 0.15rem', lineHeight:1.3 }}>Warrigal and the Mundurra</h2>
            <p style={{ fontSize:'0.8rem', color:'rgba(255,255,255,0.55)', margin:0, lineHeight:1.5 }}>Read it all the way through - you will be asked to put the events back in order.</p>
          </div>

          {/* ⚠️ SET TO BE READ, not to fill a card. 0.9rem sans at line-height 1.8 in one
              unbroken block is a wall; this is a story a child has to follow well enough to
              put six events back in order. Serif, 1.05rem, generous leading, and a first
              line that announces itself.
              🚫 The italic-if-it-starts-with-a-quote rule is gone. It styled a whole
                 paragraph as speech because its first character happened to be a quote
                 mark, which italicised narration along with the dialogue. */}
          <div style={{ background:'rgba(255,255,255,0.05)', border:'1px solid rgba(255,220,150,0.15)', borderRadius:'14px', padding:'1.3rem 1.4rem 1.1rem', marginBottom:'0.85rem' }}>
            {DREAMING_PASSAGE.map((para, i) => (
              <p key={i} style={{
                fontFamily:'Instrument Serif, Georgia, serif',
                fontSize:'1.12rem', color:'rgba(255,248,236,0.92)', lineHeight:1.72,
                margin: i === 0 ? '0' : '0.85rem 0 0',
                ...(i === 0 ? { fontSize:'1.2rem' } : null),
              }}>{para}</p>
            ))}
            <p style={{ fontSize:'0.7rem', color:'rgba(255,255,255,0.4)', marginTop:'1.4rem', marginBottom:0, paddingTop:'0.8rem', borderTop:'1px solid rgba(255,220,150,0.12)' }}>
              A Dreaming story, retold. Source: dingoden.net
            </p>
          </div>

          <button onClick={() => setEnglishPhase(1)}
            style={{ width:'100%', background:'linear-gradient(135deg,#C4873A,#9B5E1E)', color:'white', border:'none', padding:'1rem', borderRadius:'14px', fontSize:'1rem', fontWeight:700, cursor:'pointer', marginBottom:'1.5rem' }}>
            Put the events in order →
          </button>

        </div>
        <StudentGuide screen="dingo-reading" />
      </div>
    );
  }

  // ── English phase 1: story sequencing ────────────────────────────────────
  if (isEnglish && englishPhase === 1) {
    const storyPlaced     = storySlots.filter(Boolean).length;
    const storyAllDown    = storyPlaced === STORY_SEQUENCE.length;
    const storyCorrect    = storyAllDown && storySlots.every((id, i) => id === STORY_SEQUENCE[i].id);
    const isCompleteStory = storyCorrect;
    const storyTray       = storyShuffled.filter(o => !storySlots.includes(o.id));
    const storyCtx        = { slots: storySlots, setSlots: setStorySlots, locked: storyCorrect };

    if (showResult) {
      return (
        <div style={{ position:'fixed', inset:0, background:'linear-gradient(135deg,#10b981 0%,#059669 100%)', display:'flex', flexDirection:'column' }}>
          <Header />
          <ResultCard feedbackText="You know this story." factFallback={null} />
      {dragGhost}
      <StudentGuide screen="mission-dingo" />
        </div>
      );
    }

    return (
      <div style={{ position:'fixed', inset:0, background:'#2C1A0E', display:'flex', flexDirection:'column' }}>
        <Header />
        <div {...dragSurface} style={{ flex:'1 1 0', minHeight:0, overflowY:'auto', width:'100%', paddingTop:'1rem', paddingBottom:'1rem', paddingLeft:'max(1rem, calc((100% - 560px) / 2))', paddingRight:'max(1rem, calc((100% - 560px) / 2))' }}>

          <div style={{ background:'rgba(255,255,255,0.07)', border:'1px solid rgba(255,220,150,0.2)', borderRadius:'14px', padding:'0.85rem 1.1rem', marginBottom:'0.85rem' }}>
            <p style={{ fontSize:'0.6rem', fontWeight:800, color:'rgba(255,200,100,0.8)', textTransform:'uppercase', letterSpacing:'0.14em', margin:'0 0 0.25rem' }}>Reading comprehension</p>
            <h2 style={{ fontSize:'1.1rem', fontWeight:700, color:'white', margin:'0 0 0.15rem', lineHeight:1.3 }}>Put the events in order</h2>
            <p style={{ fontSize:'0.75rem', color:'rgba(255,255,255,0.5)', margin:0 }}>Tap the events in the order they happen in the story.</p>
          </div>

          <div style={{ background:'rgba(255,255,255,0.06)', border:'1px solid rgba(255,220,150,0.15)', borderRadius:'14px', padding:'1rem 1.1rem', marginBottom:'0.85rem' }}>

            {/* ⚠️⚠️ THE TIMELINE IS DRAWN, same reasoning as the food chain on the science
                side. The order the student is building was shown only as a line of 0.78rem
                text — "a → b → c" — under six thin segments that carried no meaning. The
                task IS the sequence, so the sequence has to be the thing on screen.
                🚫 An empty slot does not name the event that belongs there. That is the
                   question. */}
            <div style={{ display:'flex', flexDirection:'column', marginBottom:'1.1rem' }}>
              {STORY_SEQUENCE.map((slot, i) => {
                const id      = storySlots[i];
                const item    = id ? STORY_SEQUENCE.find(o => o.id === id) : null;
                const isHover = dragId !== null && hoverSlot === i;
                const isGhost = dragId !== null && id === dragId;
                const isWrong = storyAllDown && !storyCorrect && id !== slot.id;
                const isRight = storyAllDown && storyCorrect;
                const border  = isHover ? '2px solid rgba(255,220,150,0.95)'
                              : isWrong ? '1.5px solid rgba(239,68,68,0.7)'
                              : isRight ? '1.5px solid rgba(74,222,128,0.6)'
                              : item    ? '1.5px solid rgba(255,200,100,0.55)'
                              : '1.5px dashed rgba(255,255,255,0.14)';
                const background = isHover ? 'rgba(255,220,150,0.18)'
                              : isWrong ? 'rgba(239,68,68,0.13)'
                              : isRight ? 'rgba(74,222,128,0.09)'
                              : item    ? 'rgba(255,200,100,0.10)'
                              : 'rgba(255,255,255,0.025)';
                return (
                  <div key={slot.id}>
                    <div
                      ref={el => { slotEls.current[i] = el; }}
                      style={{ display:'flex', alignItems:'center', gap:'0.65rem', padding:'0.5rem 0.65rem', borderRadius:'12px',
                        minHeight:'54px', border, background,
                        transform: isHover ? 'scale(1.015)' : 'none',
                        boxShadow: isHover ? '0 4px 16px rgba(0,0,0,0.3)' : 'none',
                        opacity: isGhost ? 0.3 : 1,
                        transition:'background 0.18s, border-color 0.18s, transform 0.12s' }}>
                      <span style={{ width:20, flexShrink:0, textAlign:'center', fontSize:'0.72rem', fontWeight:800,
                        color: item ? 'rgba(255,200,100,0.9)' : 'rgba(255,255,255,0.3)' }}>{i + 1}</span>
                      {item ? (
                        <div
                          onPointerDown={e => onCardDown(e, item.id, i, storyCtx)}
                          style={{ display:'flex', alignItems:'center', gap:'0.5rem', flex:1, minWidth:0,
                            touchAction:'none', cursor: storyCorrect ? 'default' : 'grab' }}>
                          <div style={{ flex:1, minWidth:0 }}>
                            <div style={{ fontSize:'0.82rem', fontWeight:700, color:'rgba(255,255,255,0.92)', lineHeight:1.3 }}>{item.label}</div>
                            <div style={{ fontSize:'0.66rem', color:'rgba(255,255,255,0.45)' }}>{item.desc}</div>
                          </div>
                          {isWrong && <span style={{ fontSize:'0.82rem', color:'#fca5a5', fontWeight:800, flexShrink:0 }}>✗</span>}
                          {isRight && <span style={{ fontSize:'0.82rem', color:'#86EFAC', fontWeight:800, flexShrink:0 }}>✓</span>}
                        </div>
                      ) : (
                        <span style={{ flex:1, fontSize:'0.78rem', fontWeight:600,
                          color: isHover ? 'rgba(255,235,195,0.95)' : 'rgba(255,255,255,0.24)' }}>
                          {isHover ? 'Drop it here' : 'Drag an event here'}
                        </span>
                      )}
                    </div>
                    {i < STORY_SEQUENCE.length - 1 && (
                      <div style={{ padding:'0.1rem 0 0.1rem 1.05rem', fontSize:'0.85rem', lineHeight:1, color: storySlots[i] && storySlots[i+1] ? 'rgba(255,200,100,0.7)' : 'rgba(255,255,255,0.14)' }}>↓</div>
                    )}
                  </div>
                );
              })}
            </div>

            <p style={{ fontSize:'0.62rem', fontWeight:800, color:'rgba(255,255,255,0.4)', textTransform:'uppercase', letterSpacing:'0.12em', margin:'0 0 0.5rem' }}>
              {storyAllDown ? 'All six placed' : 'Drag these into the order they happen'}
            </p>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0.55rem', marginBottom:'0.75rem', minHeight:'150px', alignContent:'start' }}>
              {storyTray.map((item) => (
                <div key={item.id}
                  onPointerDown={e => onCardDown(e, item.id, 'tray', storyCtx)}
                  style={{ padding:'0.7rem 0.6rem', borderRadius:'12px', border:'1.5px solid rgba(255,255,255,0.12)',
                    background:'rgba(255,255,255,0.045)', cursor:'grab', textAlign:'left',
                    touchAction:'none', userSelect:'none',
                    opacity: dragId === item.id ? 0.3 : 1, transition:'opacity 0.15s' }}>
                  <div style={{ fontSize:'0.78rem', fontWeight:700, color:'rgba(255,255,255,0.9)', lineHeight:1.3 }}>{item.label}</div>
                  <div style={{ fontSize:'0.65rem', color:'rgba(255,255,255,0.45)', marginTop:'0.12rem' }}>{item.desc}</div>
                </div>
              ))}
              {storyTray.length === 0 && !storyCorrect && (
                <p style={{ gridColumn:'1 / -1', fontSize:'0.76rem', color:'rgba(255,255,255,0.35)', margin:0, textAlign:'center', alignSelf:'center' }}>
                  Tap an event in the timeline to bring it back down here.
                </p>
              )}
            </div>

            {storyAllDown && !storyCorrect && (
              <div style={{ background:'rgba(239,68,68,0.15)', border:'1px solid rgba(239,68,68,0.4)', borderRadius:'10px', padding:'0.55rem 0.8rem', marginBottom:'0.6rem', textAlign:'center' }}>
                <p style={{ fontSize:'0.82rem', color:'#fca5a5', fontWeight:700, margin:0 }}>
                  {storySlots.filter((id, i) => id !== STORY_SEQUENCE[i].id).length} {storySlots.filter((id, i) => id !== STORY_SEQUENCE[i].id).length === 1 ? 'event is' : 'events are'} out of order
                </p>
                <p style={{ fontSize:'0.72rem', color:'rgba(255,255,255,0.5)', margin:'0.2rem 0 0' }}>Drag them to swap, or tap one to send it back.</p>
              </div>
            )}

            {/* 🚫 The "story so far" sentence is gone — the timeline above IS the story. */}
          </div>

          {!isCompleteStory ? (
            <div style={{ background:'rgba(255,200,100,0.06)', border:'1.5px dashed rgba(255,200,100,0.3)', borderRadius:'14px', padding:'1rem', textAlign:'center', marginBottom:'1rem' }}>
              <p style={{ fontSize:'0.88rem', color:'rgba(255,200,100,0.8)', fontWeight:600, margin:0 }}>
                {storyPlaced === 0 ? 'Drag the six events into the order they happen'
                  : storyAllDown ? 'All six are down - now get the order right'
                  : `${STORY_SEQUENCE.length - storyPlaced} still to place`}
              </p>
            </div>
          ) : (
            <button className="mcq-option" onClick={() => handleQuizAnswer(0, correctAnswerIndex, correctAnswerIndex)}
              style={{ width:'100%', background:'linear-gradient(135deg,var(--t-eucalyptus),var(--t-mid))', color:'white', border:'none', borderRadius:'14px', fontWeight:700, cursor:'pointer', marginBottom:'1.5rem' }}>
              Continue to Writing →
            </button>
          )}

        </div>
        {dragGhost}
      <StudentGuide screen="mission-dingo" />
      </div>
    );
  }

  // ── Stage 1-2: simple quiz ────────────────────────────────────────────────
  if (classStage <= 2) {
    return (
      <div style={{ position:'fixed', inset:0, background: showResult ? (isCorrect ? 'linear-gradient(135deg,#10b981 0%,#059669 100%)' : 'linear-gradient(135deg,#ef4444 0%,#dc2626 100%)') : 'var(--mist-light)', display:'flex', flexDirection:'column' }}>
        <Header />
        {showResult && <ResultCard feedbackText={null} factFallback={currentQuestion?.fact} />}
        {!showResult && (
          <div style={{ flex:'1 1 0', minHeight:0, overflowY:'auto', width:'100%', paddingTop:'1.5rem', paddingBottom:'1.5rem', paddingLeft:'max(1.5rem, calc((100% - 540px) / 2))', paddingRight:'max(1.5rem, calc((100% - 540px) / 2))' }}>
            <div style={{ background:'white', borderRadius:'var(--t-r-md)', padding:'1.4rem', boxShadow:'var(--t-shadow-md)', marginBottom:'1rem', textAlign:'center' }}>
              <div style={{ fontSize:'3rem', marginBottom:'0.5rem' }}>🐕</div>
              <h2 style={{ fontSize:'1.3rem', fontWeight:700, color:'var(--jungle-deep)', marginBottom:'0.3rem' }}>Dingo Quiz</h2>
              <p style={{ fontSize:'1rem', fontWeight:600, color:'#444', margin:0 }}>{currentQuestion?.q || 'Which animal does the dingo eat?'}</p>
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0.75rem' }}>
              {(currentQuestion?.options || ['A','B','C','D']).map((opt, i) => (
                <button className="mcq-option" key={i} onClick={() => handleQuizAnswer(0, i, correctAnswerIndex)}
                  style={{ borderRadius:'14px', border:'2px solid transparent', background:'white', color:'var(--jungle-deep)', fontWeight:700, cursor:'pointer', boxShadow:'0 2px 8px rgba(0,0,0,0.07)', transition:'all 0.15s' }}>
                  {opt}
                </button>
              ))}
            </div>
            <MathsCalculator />
          </div>
        )}
        {dragGhost}
      <StudentGuide screen="mission-dingo" />
      </div>
    );
  }

  // ── Stage 3+: food chain builder + quiz ───────────────────────────────────
  // ⚠️⚠️ DUSK BUSHLAND, NOT A WHITE FORM. This screen was `var(--mist-light)` with white
  //    cards and a generic shadow — the same chrome as a settings page — while the English
  //    half of this very mission already sat in warm dark brown. One mission now has one
  //    world. 🚫 Do not take it back to white cards: the activity is a dingo at dusk, and
  //    the drawn icons are coloured for this ground.
  return (
    <div style={{ position:'fixed', inset:0, background: showResult ? (isCorrect ? 'linear-gradient(135deg,#10b981 0%,#059669 100%)' : 'linear-gradient(135deg,#ef4444 0%,#dc2626 100%)') : 'linear-gradient(180deg,#2C1A0E 0%,#3A2415 45%,#2A1A10 100%)', transition:'background 0.5s ease', display:'flex', flexDirection:'column' }}>
      <style>{DINGO_CSS}</style>
      <Header />
      {showResult && <ResultCard feedbackText="You understand the dingo's place in the ecosystem!" factFallback={null} />}
      {!showResult && chainPhase === 0 && (
        <div style={{ flex:'1 1 0', minHeight:0, overflowY:'auto', width:'100%', padding:'1rem' }}>
         {/* ⚠️ .dg-col is one column on a phone and TWO from 980px up — chain on the left,
             tray beside it. Hand-centring a 560px strip left ~450px of empty brown down each
             side of a laptop, which is most of why this screen looked unfinished. */}
         <div className="dg-col" {...dragSurface}>

          {/* ⚠️ `images/dingo.jpg` already existed in the repo and this mission never used
              it — the header was the 🐕 emoji. The scrim keeps the type readable over any
              crop of the photograph. */}
          <div className="dg-full" style={{ position:'relative', borderRadius:'16px', overflow:'hidden', marginBottom:'1rem', minHeight:'132px', display:'flex', alignItems:'flex-end', border:'1px solid rgba(255,220,150,0.18)' }}>
            <img src="images/dingo.jpg" alt="" style={{ position:'absolute', inset:0, width:'100%', height:'100%', objectFit:'cover', objectPosition:'center 38%' }} onError={e => { e.target.style.display='none'; }} />
            <div style={{ position:'absolute', inset:0, background:'linear-gradient(180deg, rgba(20,12,6,0.15) 0%, rgba(20,12,6,0.55) 55%, rgba(20,12,6,0.92) 100%)' }} />
            <div style={{ position:'relative', padding:'1rem 1.1rem 0.9rem' }}>
              <p style={{ fontSize:'0.6rem', fontWeight:800, color:'rgba(255,200,100,0.9)', textTransform:'uppercase', letterSpacing:'0.14em', margin:'0 0 0.2rem' }}>Build the food chain</p>
              <h2 style={{ fontSize:'1.3rem', fontWeight:700, color:'#FFF6E8', margin:'0 0 0.2rem' }}>Where does the dingo fit?</h2>
              <p style={{ fontSize:'0.82rem', color:'rgba(255,246,232,0.78)', margin:0, lineHeight:1.45 }}>Start with where the energy comes from, then follow it up the chain.</p>
            </div>
          </div>

          <div style={{ background:'rgba(255,255,255,0.055)', border:'1px solid rgba(255,220,150,0.16)', borderRadius:'16px', padding:'1.2rem', marginBottom:'1rem' }}>
            {/* ⚠️⚠️ THE CHAIN IS BUILT BY DRAGGING, AND THE ORDER IS FREE. It used to be a
                strict sequence: tap the one correct next card or it flashes red.
                That is a guess-until-it-goes-green mechanic — a student can finish it without
                ever thinking about energy flowing. ✅ Any card goes in any slot, the chain is
                judged once all five are down, and the wrong ones are named.
                🚫 Do not put the step-by-step gate back.
                ⚠️ ONLY THE NEXT EMPTY SLOT CARRIES A PROMPT. Five boxes all reading "Drag an
                   organism here" is the thing that made this look like an empty form — the
                   same sentence five times is noise, not instruction. The others show the
                   ring the photo will land in, which says "something round goes here"
                   without saying it five times. */}
            <div className="dg-chain">
              {CORRECT_SEQUENCE.map((slot, i) => {
                const id        = slots[i];
                const item      = id ? CORRECT_SEQUENCE.find(o => o.id === id) : null;
                const isOver    = dragId !== null && hoverSlot === i;
                const isGhost   = dragId !== null && id === dragId;
                const isWrong   = allPlaced && !chainCorrect && id !== slot.id;
                const isRight   = allPlaced && chainCorrect;
                const isNextGap = !item && slots.indexOf(null) === i;
                const cls = ['dg-row',
                  item && !isWrong && !isRight ? 'is-full' : '',
                  isRight ? 'is-right' : '', isWrong ? 'is-wrong' : '', isOver ? 'is-over' : ''
                ].filter(Boolean).join(' ');
                return (
                  <div className={cls} key={slot.id}>
                    <div className="dg-spine">
                      <span className="dg-num">{i + 1}</span>
                      {i < CORRECT_SEQUENCE.length - 1 && <span className="dg-rail" />}
                    </div>
                    <div className="dg-slot" ref={el => { slotEls.current[i] = el; }}
                      style={{ opacity: isGhost ? 0.3 : 1 }}>
                      {item ? (
                        <div
                          onPointerDown={e => onCardDown(e, item.id, i, chainCtx)}
                          style={{ display:'flex', alignItems:'center', gap:'0.75rem', flex:1, minWidth:0,
                            touchAction:'none', cursor: chainCorrect ? 'default' : 'grab' }}>
                          <ChainIcon id={item.id} size={56} />
                          <div style={{ flex:1, minWidth:0 }}>
                            <div style={{ fontSize:'1rem', fontWeight:800, color:'#FFF6E8', lineHeight:1.2 }}>{item.name}</div>
                            <div style={{ fontSize:'0.72rem', color:'rgba(255,246,232,0.52)', marginTop:'0.1rem' }}>{item.role}</div>
                          </div>
                          {isWrong && <span style={{ fontSize:'1rem', color:'#fca5a5', fontWeight:800, flexShrink:0 }}>✗</span>}
                          {isRight && <span style={{ fontSize:'1rem', color:'#86EFAC', fontWeight:800, flexShrink:0 }}>✓</span>}
                        </div>
                      ) : (
                        <>
                          <span className="dg-ring" />
                          <span style={{ flex:1, fontSize:'0.85rem', fontWeight:600,
                            color: isOver ? 'rgba(255,235,195,0.95)' : 'rgba(255,255,255,0.3)' }}>
                            {isOver ? 'Drop it here' : isNextGap ? 'Drag a card here' : ''}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

          </div>

          {/* ⚠️ The tray card STOPS EXISTING once the chain is right. Leaving it up rendered an
              empty bordered box reading "ALL FIVE PLACED" beside the finished chain — a panel
              whose only content is the news that it has no content. */}
          {!chainCorrect && (
          <div style={{ background:'rgba(255,255,255,0.055)', border:'1px solid rgba(255,220,150,0.16)', borderRadius:'16px', padding:'1.2rem', marginBottom:'1rem' }}>
            {/* ⚠️ The tray holds its height as it empties (min-height in DINGO_CSS). Without
                it the page shortens under the student's finger as each card leaves, which on
                a phone moves the slot they were aiming at mid-drag. */}
            <p style={{ fontSize:'0.63rem', fontWeight:800, color:'rgba(255,255,255,0.42)', textTransform:'uppercase', letterSpacing:'0.12em', margin:'0 0 0.5rem' }}>
              {allPlaced ? 'All five placed' : 'Drag these into the chain'}
            </p>
            <div className="dg-tray">
              {trayItems.map((opt) => (
                <div key={opt.id} className="dg-card"
                  onPointerDown={e => onCardDown(e, opt.id, 'tray', chainCtx)}
                  style={{ opacity: dragId === opt.id ? 0.3 : 1 }}>
                  <ChainIcon id={opt.id} size={46} />
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ fontSize:'0.88rem', fontWeight:700, color:'#FFF6E8' }}>{opt.name}</div>
                    <div style={{ fontSize:'0.7rem', color:'rgba(255,246,232,0.48)' }}>{opt.role}</div>
                  </div>
                </div>
              ))}
              {trayItems.length === 0 && !chainCorrect && (
                <p style={{ gridColumn:'1 / -1', fontSize:'0.78rem', color:'rgba(255,255,255,0.35)', margin:0, textAlign:'center', alignSelf:'center' }}>
                  Tap a card in the chain to bring it back down here.
                </p>
              )}
            </div>

            {allPlaced && !chainCorrect && (
              <div style={{ background:'rgba(239,68,68,0.15)', border:'1px solid rgba(239,68,68,0.4)', borderRadius:'10px', padding:'0.6rem 0.8rem', marginBottom:'0.75rem', textAlign:'center' }}>
                <p style={{ fontSize:'0.84rem', color:'#fca5a5', fontWeight:700, margin:0 }}>
                  {slots.filter((id, i) => id !== CORRECT_SEQUENCE[i].id).length} {slots.filter((id, i) => id !== CORRECT_SEQUENCE[i].id).length === 1 ? 'is' : 'are'} in the wrong place
                </p>
                <p style={{ fontSize:'0.74rem', color:'rgba(255,255,255,0.5)', margin:'0.2rem 0 0' }}>Drag them to swap, or tap one to send it back.</p>
              </div>
            )}

            {/* 🚫 The "your chain so far" sentence is gone — the diagram above IS the chain,
                and repeating it as text was the only place it was ever actually shown. */}
          </div>
          )}

          <div className="dg-full">
          {!isCompleteChain ? (
            <div style={{ background:'rgba(232,163,61,0.06)', border:'1.5px dashed rgba(232,163,61,0.3)', borderRadius:'14px', padding:'1.1rem', textAlign:'center' }}>
              <p style={{ fontSize:'0.9rem', color:'rgba(232,163,61,0.85)', fontWeight:600, margin:0 }}>Complete the food chain to unlock the question</p>
              <p style={{ fontSize:'0.78rem', color:'rgba(255,255,255,0.4)', marginTop:'0.3rem', marginBottom:0 }}>
                {placedCount === 0 ? 'Drag the five cards into the right order'
                  : allPlaced ? 'All five are down - now get the order right'
                  : `${CORRECT_SEQUENCE.length - placedCount} still to place`}
              </p>
            </div>
          ) : (
            <div style={{ background:'rgba(74,222,128,0.1)', border:'1px solid rgba(74,222,128,0.35)', borderRadius:'16px', padding:'1.2rem', textAlign:'center' }}>
              <p style={{ fontSize:'0.95rem', fontWeight:800, color:'#86EFAC', margin:'0 0 0.15rem' }}>✓ Food chain complete!</p>
              <p style={{ fontSize:'0.8rem', color:'rgba(255,255,255,0.55)', margin:'0 0 0.9rem' }}>You have followed the energy all the way from the sun.</p>
              <button onClick={() => setChainPhase(1)}
                style={{ background:'linear-gradient(135deg,#E8A33D,#C07A3E)', color:'#2C1A0E', border:'none',
                  padding:'0.85rem 2rem', fontSize:'1rem', fontWeight:800, borderRadius:'var(--t-r-pill)',
                  cursor:'pointer', letterSpacing:'0.02em', boxShadow:'0 4px 14px rgba(0,0,0,0.3)' }}>
                Continue to the question →
              </button>
            </div>
          )}
          </div>{/* /.dg-full */}

         </div>{/* /.dg-col */}
        </div>
      )}
      {/* ⚠️⚠️ THE QUESTION PAGE. Centred and sized to the viewport so nothing scrolls — that
          is the whole reason it is a separate page. 🚫 Do not add content here that pushes
          the options below the fold; if something new is needed, it replaces something.
          ⚠️ The mini chain is NOT decoration: the question is about the chain the student
          just built, and without it they would have to go back to remember their answer. */}
      {!showResult && chainPhase === 1 && (
        <div style={{ flex:'1 1 0', minHeight:0, overflowY:'auto', width:'100%', padding:'1rem',
          display:'flex', flexDirection:'column', justifyContent:'center' }}>
          <div style={{ width:'100%', maxWidth:'560px', margin:'0 auto' }}>

            <div style={{ display:'flex', alignItems:'center', justifyContent:'center', gap:'0.25rem', flexWrap:'wrap', marginBottom:'1.1rem' }}>
              {CORRECT_SEQUENCE.map((o, i) => (
                <div key={o.id} style={{ display:'flex', alignItems:'center', gap:'0.25rem' }}>
                  <div style={{ textAlign:'center', width:'52px' }}>
                    <ChainIcon id={o.id} size={38} />
                    <div style={{ fontSize:'0.56rem', color:'rgba(255,246,232,0.5)', marginTop:'0.2rem', lineHeight:1.1 }}>{o.name}</div>
                  </div>
                  {i < CORRECT_SEQUENCE.length - 1 && (
                    <span style={{ color:'rgba(232,163,61,0.65)', fontSize:'0.8rem', marginBottom:'0.7rem' }}>→</span>
                  )}
                </div>
              ))}
            </div>

            <div style={{ background:'rgba(255,255,255,0.055)', border:'1px solid rgba(255,220,150,0.16)', borderRadius:'16px', padding:'1.3rem' }}>
              <p style={{ fontSize:'0.6rem', fontWeight:800, color:'rgba(255,200,100,0.8)', textTransform:'uppercase', letterSpacing:'0.14em', margin:'0 0 0.5rem', textAlign:'center' }}>Your question</p>
              <p style={{ fontSize:'1.05rem', fontWeight:700, color:'#FFF6E8', margin:'0 0 1rem', textAlign:'center', lineHeight:1.35 }}>{currentQuestion?.q}</p>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0.6rem' }}>
                {(currentQuestion?.options || []).map((opt, i) => (
                  <button className="mcq-option" key={i} onClick={() => handleQuizAnswer(0, i, correctAnswerIndex)}
                    style={{ borderRadius:'12px', border:'1.5px solid rgba(255,220,150,0.25)', background:'rgba(255,255,255,0.05)', color:'#FFF6E8', fontWeight:600, cursor:'pointer', textAlign:'left', transition:'all 0.15s', lineHeight:1.3 }}>
                    {opt}
                  </button>
                ))}
              </div>
              <MathsCalculator />
            </div>

            <div style={{ textAlign:'center', marginTop:'0.9rem' }}>
              <button onClick={() => setChainPhase(0)}
                style={{ background:'none', border:'none', color:'rgba(255,255,255,0.4)', fontSize:'0.78rem', cursor:'pointer', padding:'0.4rem', textDecoration:'underline' }}>
                ← Look at my food chain again
              </button>
            </div>

          </div>
        </div>
      )}
      {dragGhost}
      <StudentGuide screen="mission-dingo" />
    </div>
  );
}
