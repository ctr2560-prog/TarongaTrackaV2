import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { useStudent } from '../../context/StudentContext';
import { getStageQuestions } from '../../utils/helpers';
import MathsCalculator from '../../components/MathsCalculator';
import StudentGuide from '../../components/StudentGuide';

// ⚠️⚠️ THE ONLY REAL PROBLEM HERE WAS THE STANZAS, and the fix is this component.
//    The clue was split on every "\n" and each line became its own <p> with a 0.3rem
//    margin — so the BLANK lines in "\n\n" became empty paragraphs and the stanza breaks
//    the riddles are written with collapsed into the same tiny gap as a line break. A
//    riddle, its direction ("Head to the waterfall") and its question all ran together.
// ✅ Split on blank lines into stanzas; keep the line breaks inside each one.
// ⚠️ NOT ITALIC. The whole clue used to be italicised whenever its label happened to
//    contain the word "Riddle", which also meant the Stage 1-2 clue labelled just "Clue 3"
//    was set differently from identical content elsewhere. Italic body copy is harder to
//    read for the children holding four lines in their head in front of an animal.
// 🚫 Styling stays the mission's own: its sans, its sizes, its green. An earlier pass gave
//    this a cream paper card and a serif face and it did not belong to the screen around
//    it. Do not decorate it again.
function ClueText({ text }) {
  const stanzas = String(text || '').split(/\n\s*\n/);
  return (
    <>
      {stanzas.map((stanza, si) => {
        const lines = stanza.split('\n').filter(l => l.trim() !== '');
        const isQuestion = si === stanzas.length - 1 && stanza.trim().endsWith('?');
        return (
          <p key={si} style={{
            fontSize: '1rem',
            color: '#333',
            lineHeight: 1.65,
            margin: si === 0 ? 0 : '0.85rem 0 0',
            fontWeight: isQuestion ? 600 : 400,
          }}>
            {lines.map((line, li) => (
              <span key={li} style={{ display: 'block', fontWeight: line.startsWith('Secret location') ? 700 : 'inherit' }}>{line}</span>
            ))}
          </p>
        );
      })}
    </>
  );
}

export default function BushwalkMission() {
  const { setCurrentScreen, classStage, classSubject } = useApp();
  const {
    currentAnimal,
    showResult, setShowResult,
    isCorrect, setIsCorrect,
    setIsProcessingAnswer,
    setFirstAttemptResults,
    handleNextQuestion,
  } = useStudent();

  const [clueIdx,      setClueIdx]      = useState(0);
  const [selected,     setSelected]     = useState(null);
  const [showFeedback, setShowFeedback] = useState(false);
  const [results,      setResults]      = useState([]);
  const [miniKeyOpen,  setMiniKeyOpen]  = useState(false);
  const [typedAnswer,  setTypedAnswer]  = useState('');
  const [spellingWrong,setSpellingWrong]= useState(false);

  const isEnglish = classSubject === 'english';
  const SPELLING_ANSWERS = ['platypus', 'lizard', 'lyrebird'];

  const getSpellingHint = (word) => {
    if (classStage >= 4) return null;
    if (classStage <= 2) return word[0].toUpperCase() + ' ' + Array(word.length - 1).fill('_').join(' ');
    return `${word.length} letters`;
  };

  const handleSpellingSubmit = () => {
    if (!typedAnswer.trim()) return;
    const given = typedAnswer.trim().toLowerCase();
    if (given === SPELLING_ANSWERS[clueIdx]) {
      setResults(prev => [...prev, true]);
      setShowFeedback(true);
    } else {
      setSpellingWrong(true);
      setTimeout(() => setSpellingWrong(false), 900);
    }
  };

  const handleSpellingContinue = () => {
    const nextIdx = clueIdx + 1;
    setTypedAnswer('');
    setShowFeedback(false);
    if (nextIdx >= CLUES.length) {
      setFirstAttemptResults({ 0: true, 1: true, 2: true });
      setIsProcessingAnswer(true);
      setIsCorrect(true);
      setShowResult(true);
    } else {
      setClueIdx(nextIdx);
    }
  };

  const CLUES = classSubject === 'pdhpe'
    ? [
        {
          label: 'Clue 1: Identity',
          clue: classStage <= 2
            ? 'Head to the waterfall and find the animal that doesn\'t quite fit in. It\'s a mammal that lays eggs and has a bill like a duck.\n\n\'Which animal at Taronga shows us that we don\'t have to fit into just one box?\''
            : classStage === 3
            ? 'Make your way to the waterfall. Find the animal that breaks all the rules: a mammal with a bill, webbed feet and venom.\n\n\'Which animal best shows that identity can be made up of many different, unexpected parts?\''
            : 'Head to the waterfall and find the animal that defies every category: a venomous, egg-laying mammal that uses electroreception to hunt.\n\n\'Which animal demonstrates that a unique combination of traits can form a powerful and distinctive identity?\'',
        },
        {
          label: 'Clue 2: Identity',
          clue: classStage <= 2
            ? 'I am a large statue and I represent a cold-blooded animal that needs the sun and warm ground to survive. Just like this animal, my wellbeing is shaped by my environment.\n\n\'What am I?\''
            : classStage === 3
            ? 'I am a large statue and I represent a reptile entirely shaped by its environment. Just like this animal, my wellbeing is shaped by my environment.\n\n\'What am I?\''
            : 'I am a large statue. Just like this animal, my wellbeing is shaped by my environment.\n\n\'What am I?\'',
        },
        {
          label: 'Clue 3: Identity',
          clue: classStage <= 2
            ? 'Find the bird that can copy almost any sound it hears: chainsaws, cameras, even other birds! But it still has its own unique call.\n\n\'Which bird teaches us that there\'s a difference between being inspired by others and being yourself?\''
            : classStage === 3
            ? 'Find the famous Australian bird that mimics almost every sound in its environment. Underneath all that mimicry, its own unique call still exists.\n\n\'Which bird shows that being influenced by others doesn\'t mean losing your true identity?\''
            : 'Find the bird renowned for its extraordinary mimicry. It absorbs sounds from its environment, yet its own call remains. This is the challenge of identity.\n\n\'Which bird best represents the tension between social influence and your authentic self?\'',
        },
      ]
    : [
        classSubject === 'maths'
          ? {
              label: 'Clue 1: Cipher',
              clue: 'I am a mammal, but I lay eggs.\nI swim and hide near moving water.\n\nUse the mini key to solve where to find me.\n\nSecret location code:\n23 – 1 – 20 – 5 – 18 – 6 – 1 – 12 – 12',
            }
          : {
              label: classStage <= 2 ? 'Clue 1: Riddle' : 'Clue 1: Riddle',
              clue: classStage <= 2
                ? 'Head to the waterfall.\n\nFind the shy animal hiding near the water.\nIt\'s a mammal that lays eggs and has a bill like a duck.\n\nWhich animal is it?'
                : 'I am a mammal, but I break the rules.\nI lay eggs, have webbed feet, and a bill that can sense electric fields underwater.\n\nHead to the waterfall to find me.\n\nWhich animal am I?',
            },
        classSubject === 'maths'
          ? {
              label: 'Clue 2: Ratio',
              clue: 'Find the 4:1 Animal\n\nNow find the cold-blooded animal that is about 4 times larger than the real thing.',
            }
          : {
              label: 'Clue 2: Scale',
              clue: 'Find the large statue of a cold-blooded reptile.\n\nThe statue is much bigger than the real animal. Which reptile does it represent?',
            },
        classSubject === 'maths'
          ? {
              label: 'Clue 3: Sequence',
              clue: 'Find the Mimic Bird\n\nA bird starts with 20 sounds.\nIt learns 4 new sounds each month.\n\nAfter 5 months, how many sounds does it know?\n\n20 + (4 × 5) = ___\n\nNow find the forest bird famous for copying sounds.',
            }
          : {
              label: classStage <= 2 ? 'Clue 3' : 'Clue 3: Riddle',
              clue: classStage <= 2
                ? 'Which bird copies sounds?'
                : 'I live in the forest, hidden from sight,\nMy voice can copy sounds day and night.\nChainsaws, cameras, even a call,\nI can mimic almost them all…',
            },
      ];

  const questions      = getStageQuestions(currentAnimal, classStage, classSubject);
  const clue           = CLUES[clueIdx];
  const q              = questions[clueIdx];
  const isClueCorrect  = selected !== null && selected === q?.correct;
  const correctCount   = results.filter(Boolean).length;

  const handleSelect = (idx) => {
    if (showFeedback) return;
    setSelected(idx);
  };

  const handleSubmit = () => {
    if (selected === null) return;
    const correct = selected === q?.correct;
    if (!correct) {
      setShowFeedback(true);
      setTimeout(() => { setShowFeedback(false); setSelected(null); }, 1200);
      return;
    }
    setResults(prev => [...prev, true]);
    setShowFeedback(true);
  };

  const handleContinue = () => {
    const nextIdx = clueIdx + 1;
    if (nextIdx >= CLUES.length) {
      const allResults = [...results, isClueCorrect];
      const newFAR = {};
      allResults.forEach((r, i) => { newFAR[i] = r; });
      setFirstAttemptResults(newFAR);
      setIsProcessingAnswer(true);
      const allCorrect = allResults.filter(Boolean).length === CLUES.length;
      setIsCorrect(allCorrect);
      setShowResult(true);
    } else {
      setClueIdx(nextIdx);
      setSelected(null);
      setShowFeedback(false);
    }
  };

  // ── English: riddle + spelling input ─────────────────────────────────────
  if (isEnglish) {
    const hint = getSpellingHint(SPELLING_ANSWERS[clueIdx]);
    return (
      <div style={{ position:'fixed', inset:0, background: showResult ? 'linear-gradient(135deg,#10b981 0%,#059669 100%)' : 'var(--mist-light)', transition:'background 0.5s ease', display:'flex', flexDirection:'column' }}>
        <div style={{ background:'linear-gradient(135deg,var(--jungle-deep) 0%,var(--jungle-mid) 100%)', padding:'0.6rem 1rem', flex:'0 0 auto', zIndex:100 }}>
          <div style={{ maxWidth:'900px', margin:'0 auto', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
            <button onClick={() => setCurrentScreen('map')} style={{ background:'rgba(255,255,255,0.15)', border:'none', color:'white', padding:'0.5rem 1rem', borderRadius:'var(--t-r-pill)', cursor:'pointer', fontSize:'0.85rem', fontWeight:600 }}>← Back</button>
            <img src="images/logo.png" alt="Taronga Tracka" style={{ height:'45px', width:'auto' }} onError={e => e.target.style.display='none'} />
            <div style={{ width:'70px' }} />
          </div>
        </div>

        {showResult && (
          <div className="animate-scale-in" style={{ textAlign:'center', padding:'clamp(1.5rem,3vh,2rem)', background:'rgba(255,255,255,0.95)', borderRadius:'var(--t-r-xl)', boxShadow:'var(--t-shadow-lg)', margin:'clamp(1rem,2vh,1.5rem)', maxWidth:'90%', marginLeft:'auto', marginRight:'auto', marginTop:'clamp(1rem,3vh,2rem)' }}>
            <div style={{ fontSize:'clamp(3rem,8vh,4rem)', marginBottom:'0.5rem' }}>✓</div>
            <h2 className="heading-display" style={{ fontSize:'clamp(1.8rem,4.5vh,2.8rem)', color:'#10b981', marginBottom:'0.4rem', lineHeight:1.1 }}>Spelling Complete!</h2>
            <p style={{ fontSize:'clamp(0.85rem,2vh,1rem)', color:'#555', marginBottom:'1rem', lineHeight:1.6 }}>You spelled all {CLUES.length} words correctly.</p>
            <button onClick={() => handleNextQuestion(1)} style={{ background:'linear-gradient(135deg,#5B8C5A,#3d6b3c)', color:'white', border:'none', padding:'1rem 2.5rem', fontSize:'1.1rem', fontWeight:700, borderRadius:'var(--t-r-pill)', cursor:'pointer', textTransform:'uppercase', letterSpacing:'0.05em', boxShadow:'0 4px 12px rgba(0,0,0,0.2)' }}>
              Continue to Observation →
            </button>
          </div>
        )}

        {!showResult && (
          <div style={{ flex:'1 1 0', minHeight:0, overflowY:'auto', width:'100%', paddingTop:'1rem', paddingBottom:'1rem', paddingLeft:'max(1rem, calc((100% - 560px) / 2))', paddingRight:'max(1rem, calc((100% - 560px) / 2))' }}>

            <div style={{ background:'white', borderRadius:'var(--t-r-md)', padding:'1rem 1.2rem', boxShadow:'var(--t-shadow-md)', marginBottom:'1rem' }}>
              <h2 style={{ fontSize:'1.2rem', fontWeight:700, color:'var(--jungle-deep)', margin:'0 0 0.15rem' }}>Bushwalk Spelling</h2>
              <p style={{ fontSize:'0.82rem', color:'#666', margin:'0 0 0.6rem' }}>Solve the riddle, then spell the answer</p>
              <div style={{ display:'flex', gap:'0.4rem' }}>
                {CLUES.map((_, i) => (
                  <div key={i} style={{ flex:1, height:'6px', borderRadius:'3px', transition:'background 0.3s', background: i < clueIdx ? '#5B8C5A' : i === clueIdx ? (showFeedback ? '#10b981' : '#C4873A') : '#E5E5E5' }} />
                ))}
              </div>
              <p style={{ fontSize:'0.72rem', color:'#888', margin:'0.4rem 0 0', textAlign:'right' }}>Word {clueIdx + 1} of {CLUES.length}</p>
            </div>

            <div style={{ background:'white', borderRadius:'var(--t-r-md)', padding:'1.4rem', boxShadow:'var(--t-shadow-md)', marginBottom:'1rem' }}>
              <p style={{ fontSize:'0.72rem', fontWeight:700, color:'#5B8C5A', textTransform:'uppercase', letterSpacing:'0.08em', marginBottom:'0.6rem' }}>{clue?.label}</p>
              <div style={{ background:'#F4F8F4', border:'1px solid #DEE9DE', borderRadius:'var(--t-r-sm)', padding:'1.1rem 1.2rem', marginBottom:'1.1rem' }}>
                <ClueText text={clue?.clue} />
              </div>

              {!showFeedback ? (
                <>
                  <p style={{ fontSize:'0.82rem', fontWeight:700, color:'var(--jungle-deep)', textAlign:'center', margin:'0 0 0.5rem' }}>What animal is it? Spell your answer:</p>
                  {hint && (
                    <p style={{ fontSize:'1rem', fontWeight:700, color:'#5B8C5A', textAlign:'center', letterSpacing:'0.25em', margin:'0 0 0.6rem', fontFamily:'monospace' }}>{hint}</p>
                  )}
                  <input
                    type="text"
                    value={typedAnswer}
                    onChange={e => { setTypedAnswer(e.target.value); setSpellingWrong(false); }}
                    onKeyDown={e => e.key === 'Enter' && handleSpellingSubmit()}
                    placeholder="Type your answer..."
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    style={{ width:'100%', padding:'0.9rem 1rem', fontSize:'1.2rem', fontWeight:600, textAlign:'center', border:`2px solid ${spellingWrong ? '#ef4444' : '#D1D5DB'}`, borderRadius:'var(--t-r-md)', outline:'none', boxSizing:'border-box', color:'var(--jungle-deep)', background: spellingWrong ? '#FEF2F2' : 'white', transition:'border-color 0.2s, background 0.2s', letterSpacing:'0.05em' }}
                  />
                  {spellingWrong && (
                    <p style={{ fontSize:'0.78rem', color:'#ef4444', fontWeight:600, textAlign:'center', margin:'0.4rem 0 0' }}>Not quite - check your spelling and try again</p>
                  )}
                </>
              ) : (
                <div style={{ background:'#D1FAE5', border:'1px solid #6EE7B7', borderRadius:'var(--t-r-md)', padding:'0.85rem', textAlign:'center' }}>
                  <p style={{ fontSize:'1rem', fontWeight:700, color:'#065F46', margin:'0 0 0.25rem' }}>✓ Correct!</p>
                  <p style={{ fontSize:'1rem', color:'#065F46', margin:0, fontStyle:'italic', letterSpacing:'0.05em' }}>{SPELLING_ANSWERS[clueIdx]}</p>
                </div>
              )}
            </div>

            {!showFeedback ? (
              <button onClick={handleSpellingSubmit} disabled={!typedAnswer.trim()}
                style={{ width:'100%', padding:'1rem', borderRadius:'var(--t-r-pill)', border:'none', background: typedAnswer.trim() ? 'linear-gradient(135deg,#5B8C5A,#3d6b3c)' : '#CCC', color:'white', fontSize:'1rem', fontWeight:700, cursor: typedAnswer.trim() ? 'pointer' : 'not-allowed', textTransform:'uppercase', letterSpacing:'0.08em', transition:'all 0.2s', boxShadow: typedAnswer.trim() ? '0 4px 12px rgba(91,140,90,0.4)' : 'none' }}>
                Check Spelling
              </button>
            ) : (
              <button onClick={handleSpellingContinue}
                style={{ width:'100%', padding:'1rem', borderRadius:'var(--t-r-pill)', border:'none', background:'linear-gradient(135deg,var(--sunset-orange),var(--earth-clay))', color:'white', fontSize:'1rem', fontWeight:700, cursor:'pointer', textTransform:'uppercase', letterSpacing:'0.08em', boxShadow:'0 4px 12px rgba(232,106,51,0.4)' }}>
                {clueIdx < CLUES.length - 1 ? 'Next Clue →' : 'Complete Mission ✓'}
              </button>
            )}

          </div>
        )}
        <StudentGuide screen="mission-bushwalk" />
      </div>
    );
  }

  return (
    <div style={{ position:'fixed', inset:0, background: showResult ? 'linear-gradient(135deg,#10b981 0%,#059669 100%)' : 'var(--mist-light)', transition:'background 0.5s ease', display:'flex', flexDirection:'column' }}>
      <div style={{ background:'linear-gradient(135deg,var(--jungle-deep) 0%,var(--jungle-mid) 100%)', padding:'0.6rem 1rem', flex:'0 0 auto', zIndex:100 }}>
        <div style={{ maxWidth:'900px', margin:'0 auto', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
          <button onClick={() => setCurrentScreen('map')} style={{ background:'rgba(255,255,255,0.15)', border:'none', color:'white', padding:'0.5rem 1rem', borderRadius:'var(--t-r-pill)', cursor:'pointer', fontSize:'0.85rem', fontWeight:600 }}>← Back</button>
          <img src="images/logo.png" alt="Taronga Tracka" style={{ height:'45px', width:'auto' }} onError={e => e.target.style.display='none'} />
          <div style={{ width:'70px' }} />
        </div>
      </div>

      {showResult && (
        <div className="animate-scale-in" style={{ textAlign:'center', padding:'clamp(1.5rem,3vh,2rem)', background:'rgba(255,255,255,0.95)', borderRadius:'var(--t-r-xl)', boxShadow:'var(--t-shadow-lg)', margin:'clamp(1rem,2vh,1.5rem)', maxWidth:'90%', marginLeft:'auto', marginRight:'auto', marginTop:'clamp(1rem,3vh,2rem)' }}>
          <div style={{ fontSize:'clamp(3rem,8vh,4rem)', marginBottom:'0.5rem' }}>🌿</div>
          <h2 className="heading-display" style={{ fontSize:'clamp(1.8rem,4.5vh,2.8rem)', color:'#10b981', marginBottom:'0.4rem', lineHeight:1.1 }}>
            Hunt Complete!
          </h2>
          <p style={{ fontSize:'clamp(0.85rem,2vh,1rem)', color:'#555', marginBottom:'1rem', lineHeight:1.6 }}>
            You solved {Math.min(correctCount + (isClueCorrect ? 1 : 0), CLUES.length)} of {CLUES.length} clues.
          </p>
          <button onClick={() => handleNextQuestion(1)}
            style={{ background:'linear-gradient(135deg,#5B8C5A,#3d6b3c)', color:'white', border:'none', padding:'1rem 2.5rem', fontSize:'1.1rem', fontWeight:700, borderRadius:'var(--t-r-pill)', cursor:'pointer', textTransform:'uppercase', letterSpacing:'0.05em', boxShadow:'0 4px 12px rgba(0,0,0,0.2)' }}>
            Continue to Observation →
          </button>
        </div>
      )}

      {!showResult && (
        <div style={{ flex:'1 1 0', minHeight:0, overflowY:'auto', width:'100%', paddingTop:'1rem', paddingBottom:'1rem', paddingLeft:'max(1rem, calc((100% - 560px) / 2))', paddingRight:'max(1rem, calc((100% - 560px) / 2))' }}>

          <div style={{ background:'white', borderRadius:'var(--t-r-md)', padding:'1rem 1.2rem', boxShadow:'var(--t-shadow-md)', marginBottom:'1rem' }}>
            <h2 style={{ fontSize:'1.2rem', fontWeight:700, color:'var(--jungle-deep)', margin:'0 0 0.15rem' }}>Bushwalk Scavenger Hunt</h2>
            <p style={{ fontSize:'0.82rem', color:'#666', margin:'0 0 0.6rem' }}>Solve each clue as you explore</p>
            <div style={{ display:'flex', gap:'0.4rem' }}>
              {CLUES.map((_, i) => (
                <div key={i} style={{ flex:1, height:'6px', borderRadius:'3px', transition:'background 0.3s', background: i < clueIdx ? '#5B8C5A' : i === clueIdx ? (showFeedback ? (isClueCorrect ? '#10b981' : '#ef4444') : '#C4873A') : '#E5E5E5' }} />
              ))}
            </div>
            <p style={{ fontSize:'0.72rem', color:'#888', margin:'0.4rem 0 0', textAlign:'right' }}>Clue {clueIdx + 1} of {CLUES.length}</p>
          </div>

          <div style={{ background:'white', borderRadius:'var(--t-r-md)', padding:'1.4rem', boxShadow:'var(--t-shadow-md)', marginBottom:'1rem' }}>
            {/* 🚫 No left accent stripe — the same shape that was removed from the lemur
                results card for reading as a stray line rather than as emphasis. */}
            <p style={{ fontSize:'0.72rem', fontWeight:700, color:'#5B8C5A', textTransform:'uppercase', letterSpacing:'0.08em', marginBottom:'0.6rem' }}>{clue?.label}</p>
            <div style={{ background:'#F4F8F4', border:'1px solid #DEE9DE', borderRadius:'var(--t-r-sm)', padding:'1.1rem 1.2rem', marginBottom:'1rem' }}>
              <ClueText text={clue?.clue} />
              {clueIdx === 0 && classSubject === 'maths' && (
                <div style={{ marginTop:'0.85rem' }}>
                  <button onClick={() => setMiniKeyOpen(o => !o)} style={{ display:'flex', alignItems:'center', justifyContent:'space-between', width:'100%', background:'#E3EEE3', border:'1px solid #5B8C5A', borderRadius:miniKeyOpen ? 'var(--t-r-xs) var(--t-r-xs) 0 0' : 'var(--t-r-xs)', padding:'0.38rem 0.8rem', cursor:'pointer', fontSize:'0.78rem', fontWeight:700, color:'#3d5c3c' }}>
                    <span>Mini Key (A → Z)</span>
                    <span style={{ fontSize:'0.7rem' }}>{miniKeyOpen ? '▴' : '▾'}</span>
                  </button>
                  {miniKeyOpen && (
                    <div style={{ background:'white', border:'1px solid #5B8C5A', borderTop:'none', borderRadius:'0 0 var(--t-r-xs) var(--t-r-xs)', padding:'0.5rem 0.75rem' }}>
                      <div style={{ display:'grid', gridTemplateColumns:'repeat(7,1fr)', gap:'0.25rem', textAlign:'center' }}>
                        {[['A','1'],['E','5'],['F','6'],['L','12'],['R','18'],['T','20'],['W','23']].map(([letter, num]) => (
                          <div key={letter} style={{ background:'#F4F8F4', borderRadius:'4px', padding:'0.3rem 0.1rem' }}>
                            <div style={{ fontSize:'0.82rem', fontWeight:800, color:'#3d5c3c' }}>{letter}</div>
                            <div style={{ fontSize:'0.75rem', color:'#555' }}>{num}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
            {classSubject !== 'pdhpe' && <p style={{ fontSize:'0.9rem', fontWeight:600, color:'var(--jungle-deep)', margin:'0 0 0.75rem', textAlign:'center' }}>{q?.q}</p>}
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0.6rem' }}>
              {(q?.options || []).map((opt, oi) => (
                <button key={oi} onClick={() => handleSelect(oi)} disabled={showFeedback}
                  style={{ padding:'0.85rem 0.6rem', borderRadius:'var(--t-r-md)', border:`2px solid ${selected===oi?'#5B8C5A':'#E5E5E5'}`, background:selected===oi?'#F0F7F0':'#F8F8F8', color:'var(--jungle-deep)', fontSize:'0.88rem', fontWeight:600, cursor:showFeedback?'default':'pointer', textAlign:'left', transition:'all 0.15s', opacity:showFeedback&&selected!==oi?0.5:1 }}>
                  {String.fromCharCode(65 + oi)}. {opt}
                </button>
              ))}
            </div>
          </div>

          {showFeedback && (
            <div style={{ background:isClueCorrect?'#D1FAE5':'#FEE2E2', border:`1px solid ${isClueCorrect?'#6EE7B7':'#FCA5A5'}`, borderRadius:'var(--t-r-md)', padding:'0.85rem 1rem', marginBottom:'1rem', textAlign:'center' }}>
              <p style={{ fontSize:'0.9rem', fontWeight:700, color:isClueCorrect?'#065F46':'#991B1B', margin:0 }}>
                {isClueCorrect ? '✓ Great observation! Keep going.' : '✕ Look carefully and try the next clue.'}
              </p>
            </div>
          )}

          {classSubject === 'maths' && <MathsCalculator />}

          {!showFeedback ? (
            <button onClick={handleSubmit} disabled={selected === null}
              style={{ width:'100%', padding:'1rem', borderRadius:'var(--t-r-pill)', border:'none', background:selected!==null?'linear-gradient(135deg,#5B8C5A,#3d6b3c)':'#CCC', color:'white', fontSize:'1rem', fontWeight:700, cursor:selected!==null?'pointer':'not-allowed', textTransform:'uppercase', letterSpacing:'0.08em', transition:'all 0.2s', boxShadow:selected!==null?'0 4px 12px rgba(91,140,90,0.4)':'none' }}>
              Submit Answer
            </button>
          ) : (
            <button onClick={handleContinue}
              style={{ width:'100%', padding:'1rem', borderRadius:'var(--t-r-pill)', border:'none', background:'linear-gradient(135deg,var(--sunset-orange),var(--earth-clay))', color:'white', fontSize:'1rem', fontWeight:700, cursor:'pointer', textTransform:'uppercase', letterSpacing:'0.08em', boxShadow:'0 4px 12px rgba(232,106,51,0.4)' }}>
              {clueIdx < CLUES.length - 1 ? 'Next Clue →' : 'Complete Mission ✓'}
            </button>
          )}

        </div>
      )}
      <StudentGuide screen="mission-bushwalk" />
    </div>
  );
}
