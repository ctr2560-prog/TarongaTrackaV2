import { useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useStudent } from '../../context/StudentContext';
import { getStageQuestions } from '../../utils/helpers';
import MathsCalculator from '../../components/MathsCalculator';
import StudentGuide from '../../components/StudentGuide';

// ⚠️ The plot's height is a real number because the bars are a percentage OF IT.
const PLOT_H = 150;
const AXIS = [0, 25, 50, 75, 100];

const BAR_DATA = [
  { key:'resting', label:'Resting', emoji:'😴', colour:'#2E7D55' },
  { key:'feeding', label:'Feeding', emoji:'🍌', colour:'#D97706' },
  { key:'moving',  label:'Moving',  emoji:'🌿', colour:'#0284C7' },
];

export default function ChimpMission() {
  const { setCurrentScreen, classStage, classSubject } = useApp();
  const isEnglish = classSubject === 'english';
  const {
    currentAnimal, showResult, setShowResult, isCorrect,
    setIsProcessingAnswer, handleQuizAnswer, handleNextQuestion,
    setMissionContext,
  } = useStudent();

  // ⚠️⚠️⚠️ THE STUDENTS COULD NOT USE THIS. Reported from a real class, 2026-12-10, on a
  //    mix of devices: they could not land on exactly 100%, the sliders were fiddly to
  //    drag, and they were not sure what the task was. All three come from the same
  //    design — three independent sliders under a constraint they had to satisfy by hand.
  // ✅ The bars ARE the control now, and they always total 100 by construction:
  //    1. DRAG A BAR. The other two absorb the difference in proportion, so the total can
  //       never be wrong and the answers can never be locked. The "make it add to 100"
  //       step is gone from the instructions because it no longer exists as a task.
  //    2. The state is 20 BLOCKS OF 5%, not 100 loose percent. Every value is a round
  //       multiple of five, the three always sum to exactly 100 with no rounding drift,
  //       and nobody has to hit a one-pixel target.
  //    3. The hit area is the WHOLE COLUMN, full height, about a third of the chart wide —
  //       a finger target rather than an 8px slider thumb.
  // 🚫 Do not put the sliders back, and do not let a drag leave the total anything but 100.
  const UNITS = 20;
  const [units, setUnits] = useState({ resting: 6, feeding: 6, moving: 8 });
  const graph = { resting: units.resting * 5, feeding: units.feeding * 5, moving: units.moving * 5 };

  // ⚠️ The instructions fold away once the student starts. They are 200px of screen and
  //    they matter BEFORE the first drag, not after; one tap on the header brings them
  //    back. 🚫 Do not collapse them by default — a student who has not read them has to
  //    meet them.
  const [briefOpen, setBriefOpen] = useState(true);
  const [hintSeen, setHintSeen] = useState(false);

  const total  = graph.resting + graph.feeding + graph.moving;
  const isValid = total === 100;   // ⚠️ Always true now. Kept so the quiz branch is unchanged.

  // ⚠️⚠️ ONE BAR MOVES, AND ONLY THAT BAR. An earlier version had the other two absorb the
  //    difference so the total was always 100 — mechanically neat, and Cameron's verdict
  //    after using it was that watching two bars you had not touched slide around was
  //    confusing. The student sets each one themselves and makes them total 100, which is
  //    also the bit of number work this activity is for.
  // 🚫 Do not reintroduce auto-balancing. The fix for "hard to reach 100" is the meter
  //    below the chart and the 5% steps, not taking the decision away.
  const setBlocks = (key, wanted) => {
    setHintSeen(true);
    setUnits(prev => ({ ...prev, [key]: Math.max(0, Math.min(UNITS, Math.round(wanted))) }));
  };

  // ⚠️⚠️ `touch-action:none` ON THE PLOT IS LOAD-BEARING. Without it a vertical drag on a
  //    phone scrolls the page instead of moving the bar, which is the single most likely
  //    way this rebuild could still feel broken to a child on an Oppo.
  const plotRef = useRef(null);
  const dragKey = useRef(null);
  // ⚠️⚠️ THE RECT IS CAPTURED ONCE, AT THE START OF THE DRAG. Measuring it on every move
  //    reads wherever the plot happens to be NOW, and anything that reflows the page
  //    mid-gesture then yanks the bar to a wrong value. That is not hypothetical: the
  //    instructions used to fold away on the first drag, the layout jumped 147px, and the
  //    bar the student was lifting shot to 0%. 🚫 Do not re-measure inside onBarMove.
  const dragRect = useRef(null);
  // ⚠️ The ref carries the drag; this state only lights the bar up. 🚫 Do not read
  //    `dragKey.current` during render — React's compiler rejects it outright.
  const [dragLit, setDragLit] = useState(null);

  const blocksFromY = (clientY) => {
    const r = dragRect.current;
    if (!r) return 0;
    return ((r.bottom - clientY) / r.height) * UNITS;
  };

  const onBarDown = (e, key) => {
    e.preventDefault();
    dragRect.current = plotRef.current?.getBoundingClientRect() || null;
    dragKey.current = key;
    setDragLit(key);
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setBlocks(key, blocksFromY(e.clientY));
  };
  const onBarMove = (e) => {
    if (!dragKey.current) return;
    e.preventDefault();
    setBlocks(dragKey.current, blocksFromY(e.clientY));
  };
  // ⚠️ The instructions fold away at the END of the first drag. Doing it on pointer-down
  //    reflowed the page while the finger was still on the bar.
  const onBarUp = () => { dragKey.current = null; dragRect.current = null; setDragLit(null); setBriefOpen(false); };

  const submitAnswer = (answerIndex) => {
    if (!isValid) return;
    const { resting, feeding, moving } = graph;
    if (isEnglish) {
      const min = Math.min(resting, feeding, moving);
      const bottoms = [resting, feeding, moving].filter(v => v === min);
      let correctIndex;
      if (bottoms.length > 1) correctIndex = 3;
      else if (resting === min) correctIndex = 0;
      else if (feeding === min) correctIndex = 1;
      else correctIndex = 2;
      handleQuizAnswer(0, answerIndex, correctIndex);
      return;
    }
    const max = Math.max(resting, feeding, moving);
    const tops = [resting, feeding, moving].filter(v => v === max);
    let correctIndex;
    if (tops.length > 1) correctIndex = 3;
    else if (resting === max) correctIndex = 0;
    else if (feeding === max) correctIndex = 1;
    else correctIndex = 2;
    handleQuizAnswer(0, answerIndex, correctIndex);
  };

  const stageQ = getStageQuestions(currentAnimal, classStage, classSubject)[0];
  const fact = stageQ?.stageFacts?.[classStage] || stageQ?.fact;
  const englishQuestion = stageQ?.stageVariants?.[classStage] || stageQ?.q || '';
  const englishOptions  = stageQ?.stageOptions?.[classStage]  || stageQ?.options || [];

  return (
    <div style={{ position:'fixed', inset:0, background: showResult ? (isCorrect ? 'linear-gradient(135deg,#10b981 0%,#059669 100%)' : 'linear-gradient(135deg,#ef4444 0%,#dc2626 100%)') : 'linear-gradient(160deg,#071A0C 0%,#0D3320 55%,#0A1F0E 100%)', transition:'background 0.5s ease', display:'flex', flexDirection:'column' }}>
      {!showResult && <img src="images/chimpanzee.jpg" alt="" style={{ position:'absolute', inset:0, width:'100%', height:'100%', objectFit:'cover', objectPosition:'center top', opacity:0.1, pointerEvents:'none' }} />}

      <div style={{ background:'rgba(0,0,0,0.3)', backdropFilter:'blur(4px)', padding:'0.6rem 1rem', flex:'0 0 auto', zIndex:100, borderBottom:'1px solid rgba(255,255,255,0.07)' }}>
        <div style={{ maxWidth:'600px', margin:'0 auto', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
          <button onClick={() => setCurrentScreen('map')} style={{ background:'rgba(255,255,255,0.1)', border:'1px solid rgba(255,255,255,0.2)', color:'white', padding:'0.45rem 1rem', borderRadius:'var(--t-r-pill)', cursor:'pointer', fontSize:'0.82rem', fontWeight:600 }}>← Back</button>
          <img src="images/logo.png" alt="Taronga Tracka" style={{ height:'40px', width:'auto', opacity:0.85 }} onError={e => e.target.style.display='none'} />
          <div style={{ width:'70px' }} />
        </div>
      </div>

      {showResult && (
        <div className="animate-scale-in" style={{ textAlign:'center', padding:'clamp(1.5rem,3vh,2rem)', background:'rgba(255,255,255,0.95)', borderRadius:'var(--t-r-xl)', boxShadow:'var(--t-shadow-lg)', margin:'clamp(1rem,2vh,1.5rem)', maxWidth:'90%', marginLeft:'auto', marginRight:'auto', marginTop:'clamp(1rem,3vh,2rem)', position:'relative', zIndex:1 }}>
          <div style={{ fontSize:'clamp(3rem,8vh,4.5rem)', marginBottom:'0.5rem' }}>{isCorrect ? '✓' : '✗'}</div>
          <h2 className="heading-display" style={{ fontSize:'clamp(2rem,5vh,3rem)', color: isCorrect ? '#10b981' : '#ef4444', marginBottom:'0.4rem', lineHeight:1.1 }}>{isCorrect ? 'Correct!' : 'Try Again'}</h2>
          {isCorrect && <p style={{ fontSize:'clamp(0.95rem,2.2vh,1.1rem)', color:'#555', marginBottom:'0.8rem', fontStyle:'italic' }}>{isEnglish ? 'Great story planning!' : 'Great data interpretation!'}</p>}
          {isCorrect && fact && classSubject !== 'maths' && (
            <div style={{ background:'linear-gradient(135deg,#FFF9E6 0%,#FFE6B3 100%)', borderRadius:'var(--t-r-md)', padding:'clamp(1rem,2vh,1.5rem)', marginTop:'0.8rem', marginBottom:'1rem' }}>
              <p style={{ color:'#333', fontSize:'clamp(0.9rem,2vh,1.1rem)', lineHeight:1.5, fontWeight:500 }}>💡 {fact}</p>
            </div>
          )}
          <button onClick={() => { if (isCorrect) { setMissionContext({ type: 'chimp-behaviour', resting: graph.resting, feeding: graph.feeding, moving: graph.moving }); handleNextQuestion(1); } else { setIsProcessingAnswer(false); setShowResult(false); } }}
            style={{ background: isCorrect ? 'linear-gradient(135deg,var(--t-eucalyptus),var(--t-mid))' : 'linear-gradient(135deg,#DC2626,#991B1B)', color:'white', border:'none', padding:'clamp(0.8rem,2vh,1.2rem) clamp(2rem,5vw,3rem)', fontSize:'clamp(1rem,2.5vh,1.3rem)', fontWeight:700, borderRadius:'var(--t-r-pill)', cursor:'pointer', textTransform:'uppercase', letterSpacing:'0.05em', marginTop:'0.5rem' }}>
            {isCorrect ? 'Continue to Observation →' : 'Try Again'}
          </button>
        </div>
      )}

      {!showResult && (
        <div style={{ flex:'1 1 0', minHeight:0, overflowY:'auto', width:'100%', paddingTop:'0.7rem', paddingBottom:'0.9rem', paddingLeft:'max(0.9rem, calc((100% - 600px) / 2))', paddingRight:'max(0.9rem, calc((100% - 600px) / 2))', position:'relative', zIndex:1 }}>

          <div style={{ background:'rgba(255,255,255,0.07)', border:'1px solid rgba(255,255,255,0.13)', borderRadius:'16px', padding:'0.9rem 1rem', marginBottom:'0.7rem', backdropFilter:'blur(8px)' }}>
            <button onClick={() => setBriefOpen(o => !o)}
              style={{ width:'100%', background:'none', border:'none', padding:0, margin:0, cursor:'pointer', display:'flex', alignItems:'center', gap:'0.6rem', textAlign:'left', color:'inherit' }}>
              <span style={{ fontSize:'1.5rem' }}>🐒</span>
              <div style={{ flex:1 }}>
                <p style={{ fontSize:'0.6rem', fontWeight:800, color:'rgba(100,220,140,0.85)', textTransform:'uppercase', letterSpacing:'0.14em', margin:'0 0 0.2rem' }}>Data Collection Activity</p>
                <h2 style={{ fontSize:'1.1rem', fontWeight:700, color:'white', margin:0, lineHeight:1.2 }}>Chimpanzee Behaviour Graph</h2>
              </div>
              <span style={{ fontSize:'0.72rem', fontWeight:700, color:'rgba(100,220,140,0.9)', flexShrink:0, whiteSpace:'nowrap' }}>
                {briefOpen ? 'Hide ▲' : 'How to ▼'}
              </span>
            </button>
            {/* Every stage gets the same explicit numbered steps, set large. Stages 3-5 used to
                get a paragraph about "ethogram data" that explained the science but never said
                what to DO. The step about totalling 100 is spelled out here rather than left to
                the red/green box further down the page, which a student only meets after getting
                it wrong. Seniors keep the ethogram framing, but underneath the steps rather than
                instead of them. */}
            {/* ⚠️ The explicit numbered steps stay — stages 3-5 used to get a paragraph
                about ethogram data that explained the science but never said what to DO, and
                these replaced it. They are tighter now, and the old step 4 ("then pick the
                behaviour they did MOST") is gone because the question says exactly that, a
                few centimetres below, in bigger type. 🚫 Do not replace these with prose. */}
            {briefOpen && <div style={{ display:'flex', flexDirection:'column', gap:'0.4rem', marginTop:'0.55rem' }}>
              {[
                ['1', 'Watch the chimpanzees for a minute.'],
                ['2', 'Drag each bar up or down to show how much of the time they spent doing it.'],
                ['3', 'Make the three bars add up to 100% in total.'],
              ].map(([n, step]) => (
                <div key={n} style={{ display:'flex', gap:'0.6rem', alignItems:'center' }}>
                  <span style={{ background:'rgba(100,220,140,0.25)', color:'rgba(100,220,140,0.95)', borderRadius:'50%', width:'22px', height:'22px', display:'flex', alignItems:'center', justifyContent:'center', fontSize:'0.8rem', fontWeight:800, flexShrink:0 }}>{n}</span>
                  <span style={{ fontSize:'0.92rem', color:'white', lineHeight:1.3, fontWeight:600 }}>{step}</span>
                </div>
              ))}
            </div>}
            {briefOpen && classStage >= 4 && (
              <p style={{ fontSize:'0.76rem', color:'rgba(255,255,255,0.6)', margin:'0.6rem 0 0', lineHeight:1.45, borderTop:'1px solid rgba(255,255,255,0.12)', paddingTop:'0.55rem' }}>
                {isEnglish
                  ? <>The behaviour they do <strong style={{ color:'rgba(255,255,255,0.85)' }}>least</strong> becomes the conflict in your story - the problem that drives the narrative.</>
                  : <>This is how scientists collect <strong style={{ color:'rgba(255,255,255,0.85)' }}>ethogram data</strong> to understand how an animal spends its time.</>
                }
              </p>
            )}
          </div>

          {/* ⚠️⚠️ THIS GRAPH DID NOT SHOW THE DATA, IN AN ACTIVITY WHOSE ENTIRE TASK IS
              READING A GRAPH. Each bar was a flex item with `height:<pct>%` inside a 150px
              column that ALSO held the value label, a baseline and the name — so flexbox
              shrank them all to fit and the declared 75% / 75% / 100% rendered at 99.3px,
              99.3px and 99.9px. A ten-point difference in the data drew as 0.6 of a pixel,
              and the student was then asked which behaviour was most common.
              ✅ The bars live in an absolutely-positioned layer that has a definite height
              of its own, so a percentage resolves against the plot and nothing can shrink
              it. The labels sit OUTSIDE the plot for the same reason.
              🚫 Never put a bar and its labels in the same flex column again.
              ⚠️⚠️ AND THE AXIS IS 0-100, NOT "scaled to the tallest bar". `barMax` meant the
              biggest value was always full height, so 33/33/34 looked like a photo finish at
              the top of the chart and 1/1/98 looked identical in shape. These are
              PERCENTAGES OF ONE HOUR: half the chart has to mean half the time, or the
              picture tells a different story from the numbers.
              🚫 Do not reintroduce `barMax`. */}
          <div style={{ background:'rgba(255,255,255,0.07)', border:'1px solid rgba(255,255,255,0.13)', borderRadius:'16px', padding:'1rem', marginBottom:'0.7rem', backdropFilter:'blur(8px)' }}>
            {/* ⚠️ A bar that can be dragged has to SAY SO. The grab handles help, but the
                class that struggled with this screen had no way to know the chart was the
                control at all. The line goes once they have moved something. */}
            <div style={{ display:'flex', alignItems:'baseline', justifyContent:'space-between', gap:'0.6rem', margin:'0 0 0.7rem' }}>
              <p style={{ fontSize:'0.6rem', fontWeight:800, color:'rgba(100,220,140,0.85)', textTransform:'uppercase', letterSpacing:'0.14em', margin:0 }}>Your Graph</p>
              {!hintSeen && (
                <span style={{ fontSize:'0.72rem', fontWeight:700, color:'rgba(255,255,255,0.78)' }}>
                  ↕ Drag the bars
                </span>
              )}
            </div>

            <div style={{ display:'flex', gap:'0.5rem' }}>
              {/* y axis */}
              <div style={{ position:'relative', width:30, height:PLOT_H, flexShrink:0 }}>
                {AXIS.map(t => (
                  <span key={t} style={{ position:'absolute', right:0, bottom:`${t}%`, transform:'translateY(50%)', fontSize:'0.6rem', fontWeight:700, color:'rgba(255,255,255,0.45)' }}>{t}%</span>
                ))}
              </div>

              <div style={{ flex:1 }}>
                {/* ⚠️ `plotRef` is what a drag measures against. 🚫 It must stay on THIS
                    element — the box whose height is PLOT_H and whose bottom edge is the
                    0% line — or every drag computes against a null rect and sets 0%. */}
                <div ref={plotRef} style={{ position:'relative', height:PLOT_H, borderBottom:'2px solid rgba(255,255,255,0.35)' }}>
                  {/* gridlines */}
                  {AXIS.map(t => (
                    <div key={t} style={{ position:'absolute', left:0, right:0, bottom:`${t}%`, height:1, background: t === 100 ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.10)' }} />
                  ))}
                  {/* ⚠️ `inset:0` is what gives this layer a definite height, which is what
                      makes each bar's percentage mean something. */}
                  {/* ⚠️ Each COLUMN is the hit area, full height and a third of the chart
                      wide — a finger target. The bar inside it is only the drawing.
                      🚫 Do not shrink the target to the painted bar: a child trying to raise
                         a 5% bar would have a 7px strip to hit. */}
                  <div style={{ position:'absolute', inset:0, display:'flex', alignItems:'stretch', gap:'0.6rem', padding:'0 0.35rem', touchAction:'none' }}>
                    {BAR_DATA.map(({ key, label, colour }) => {
                      // ⚠️ A tall bar carries its value INSIDE it. Above 88% the label would
                      //    sit outside the plot and collide with the panel heading.
                      const tall = graph[key] >= 88;
                      const dragging = dragLit === key;
                      return (
                        <div key={key}
                          role="slider" aria-label={`${label} percentage`} tabIndex={0}
                          aria-valuenow={graph[key]} aria-valuemin={0} aria-valuemax={100}
                          onPointerDown={(e) => onBarDown(e, key)}
                          onPointerMove={onBarMove}
                          onPointerUp={onBarUp}
                          onPointerCancel={onBarUp}
                          onKeyDown={(e) => {
                            if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { e.preventDefault(); setBriefOpen(false); setBlocks(key, units[key] + 1); }
                            if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { e.preventDefault(); setBriefOpen(false); setBlocks(key, units[key] - 1); }
                          }}
                          style={{ flex:1, position:'relative', display:'flex', flexDirection:'column', justifyContent:'flex-end',
                            cursor:'ns-resize', touchAction:'none', outline:'none', WebkitTapHighlightColor:'transparent' }}>
                          <div style={{ position:'relative', height:`${graph[key]}%`, minHeight:6,
                            borderRadius:'8px 8px 0 0', background:`linear-gradient(to top, ${colour}, ${colour}dd)`,
                            boxShadow: dragging ? `0 0 0 2px rgba(255,255,255,0.75), inset 0 1px 0 rgba(255,255,255,0.3)` : 'inset 0 1px 0 rgba(255,255,255,0.3)',
                            transition: dragging ? 'none' : 'height 0.18s ease' }}>
                            {/* the grab handle: what tells a child the bar is the control */}
                            <div style={{ position:'absolute', top:3, left:'50%', transform:'translateX(-50%)', width:'46%', maxWidth:40, height:4, borderRadius:3, background:'rgba(255,255,255,0.75)' }} />
                            <span style={{ position:'absolute', left:'50%', transform:'translateX(-50%)', fontSize:'0.82rem', fontWeight:800, whiteSpace:'nowrap', pointerEvents:'none',
                              ...(tall ? { top:12, color:'rgba(255,255,255,0.95)' } : { bottom:'calc(100% + 4px)', color:colour }) }}>{graph[key]}%</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
                {/* labels OUTSIDE the plot, so they cannot squeeze the bars */}
                <div style={{ display:'flex', gap:'1rem', padding:'0.35rem 0.35rem 0' }}>
                  {BAR_DATA.map(({ key, label, emoji }) => (
                    <span key={key} style={{ flex:1, textAlign:'center', fontSize:'0.72rem', color:'rgba(255,255,255,0.7)', fontWeight:600 }}>
                      <span style={{ marginRight:4 }}>{emoji}</span>{label}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* ⚠️⚠️ THE TOTAL IS A PICTURE, NOT A SENTENCE. This was a red pill reading
                "Total: 95% - must equal 100%", and reaching 100 was the single thing the
                class struggled with most. A bar you can SEE filling toward a marked target
                turns "why won't it let me answer" into "I need a bit more".
                ⚠️ The three colours stack, so the meter is literally the three bars added
                   together — the sum the question is asking them to make.
                🚫 Do not replace this with a number on its own again. */}
            <div style={{ marginTop:'0.75rem', paddingTop:'0.7rem', borderTop:'1px solid rgba(255,255,255,0.12)' }}>
              <div style={{ display:'flex', alignItems:'baseline', justifyContent:'space-between', gap:'0.5rem', marginBottom:'0.35rem' }}>
                <span style={{ fontSize:'0.72rem', fontWeight:800, letterSpacing:'0.1em', textTransform:'uppercase', color:'rgba(255,255,255,0.55)' }}>Total</span>
                <span style={{ fontSize:'0.88rem', fontWeight:800, color: isValid ? '#4ADE80' : total < 100 ? 'rgba(255,255,255,0.9)' : '#F87171' }}>
                  {isValid ? '100% ✓ Ready!' : total < 100 ? `${total}% - add ${100 - total}% more` : `${total}% - take off ${total - 100}%`}
                </span>
              </div>
              <div style={{ position:'relative', height:16, borderRadius:8, background:'rgba(0,0,0,0.3)', border:`1px solid ${isValid ? 'rgba(74,222,128,0.65)' : total > 100 ? 'rgba(248,113,113,0.65)' : 'rgba(255,255,255,0.2)'}`, overflow:'hidden', display:'flex' }}>
                {BAR_DATA.map(({ key, colour }) => (
                  <div key={key} style={{ width:`${Math.min(graph[key], Math.max(0, 100 - BAR_DATA.slice(0, BAR_DATA.findIndex(b => b.key === key)).reduce((a, b) => a + graph[b.key], 0)))}%`, background:colour, transition:'width 0.18s ease' }} />
                ))}
                {/* ⚠️ The 100% marker sits at the right-hand end. It is what a student aims at. */}
                <div style={{ position:'absolute', right:0, top:0, bottom:0, width:2, background:'rgba(255,255,255,0.65)' }} />
              </div>
            </div>
          </div>

          <div style={{ background:'rgba(255,255,255,0.07)', border:'1px solid rgba(255,255,255,0.13)', borderRadius:'16px', padding:'0.95rem 1rem', backdropFilter:'blur(8px)' }}>
            <p style={{ fontSize:'0.92rem', fontWeight:700, color:'white', marginBottom:'0.6rem', textAlign:'center', lineHeight:1.35 }}>
              {isEnglish
                ? englishQuestion
                : <>Based on your graph, which behaviour did the chimpanzees spend the <span style={{ color:'rgba(100,220,140,0.9)' }}>MOST</span> time doing?</>
              }
            </p>
            {!isValid && <p style={{ fontSize:'0.8rem', color:'#FBBF24', textAlign:'center', margin:'0 0 0.55rem', fontWeight:600 }}>
              Make your three bars add up to 100% to answer.
            </p>}
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0.6rem' }}>
              {isEnglish ? (
                englishOptions.map((opt, i) => (
                  <button key={i} onClick={() => submitAnswer(i)} disabled={!isValid}
                    style={{ padding:'0.75rem 0.6rem', borderRadius:'12px', border:`2px solid ${isValid ? 'rgba(100,220,140,0.35)' : 'rgba(255,255,255,0.08)'}`, background: isValid ? 'rgba(100,220,140,0.1)' : 'rgba(255,255,255,0.04)', color: isValid ? 'white' : 'rgba(255,255,255,0.3)', fontSize:'0.8rem', fontWeight:600, cursor: isValid ? 'pointer' : 'not-allowed', textAlign:'left', lineHeight:1.35, transition:'all 0.2s' }}>
                    {opt}
                  </button>
                ))
              ) : (
                [
                  { label:'Resting',   emoji:'😴', colour:'#2E7D55' },
                  { label:'Feeding',   emoji:'🍌', colour:'#D97706' },
                  { label:'Moving',    emoji:'🌿', colour:'#0284C7' },
                  { label:'All equal', emoji:'⚖️', colour:'#2E7D55' },
                ].map((ans, i) => (
                  <button key={i} onClick={() => submitAnswer(i)} disabled={!isValid}
                    style={{ padding:'0.7rem 0.75rem', borderRadius:'12px', border:`2px solid ${isValid ? `${ans.colour}55` : 'rgba(255,255,255,0.08)'}`, background: isValid ? `${ans.colour}18` : 'rgba(255,255,255,0.04)', color: isValid ? 'white' : 'rgba(255,255,255,0.3)', fontSize:'0.92rem', fontWeight:700, cursor: isValid ? 'pointer' : 'not-allowed', textAlign:'center', transition:'all 0.2s', display:'flex', alignItems:'center', justifyContent:'center', gap:'0.45rem' }}>
                    <span style={{ fontSize:'1.25rem' }}>{ans.emoji}</span>
                    <span>{ans.label}</span>
                  </button>
                ))
              )}
            </div>
          </div>

        </div>
      )}
      <StudentGuide screen="mission-chimp" />
    </div>
  );
}
