import { createContext, useContext, useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { doc, getDoc, onSnapshot, setDoc, serverTimestamp, increment } from 'firebase/firestore';
import { db } from '../firebase';
import { useApp } from './AppContext';
import { animals as hardcodedAnimals } from '../data/animals';
import { normaliseCode, safeStudentId, getDistance, getStageQuestions } from '../utils/helpers';
import { buildObservationScore } from '../utils/scoring';

const StudentContext = createContext(null);

function loadProgress() {
  try {
    const saved = localStorage.getItem('tarongaTrackaProgress');
    if (saved) return JSON.parse(saved);
  } catch (e) {}
  return null;
}

export function StudentProvider({ children }) {
  const { currentScreen, setCurrentScreen, studentName, classCode, classStage, classSubject, appMode } = useApp();

  const savedProgress = useMemo(() => loadProgress(), []);

  // ── Session key — incremented by resetProgress to force Firestore reload ──
  const [sessionKey, setSessionKey] = useState(0);

  // ── Core student state ─────────────────────────────────────────────────────
  const [foundAnimals,   setFoundAnimals]   = useState(() => new Set(savedProgress?.foundAnimals || []));
  const [badges,         setBadges]         = useState(savedProgress?.badges || []);
  const [activityCompleted, setActivityCompleted] = useState(savedProgress?.activityCompleted || false);
  const [isSubmittingActivity, setIsSubmittingActivity] = useState(false);
  const [studentStatus,  setStudentStatus]  = useState('incomplete');
  const [statusLoaded,   setStatusLoaded]   = useState(false);
  const [studentPreloadError, setStudentPreloadError] = useState(null);

  // ── Quiz / observation state ───────────────────────────────────────────────
  const [currentAnimal,        setCurrentAnimal]        = useState(null);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [quizAnswers,          setQuizAnswers]          = useState({});
  const [firstAttemptResults,  setFirstAttemptResults]  = useState({});
  const [firstAttemptAnswers,  setFirstAttemptAnswers]  = useState({});
  const [showResult,           setShowResult]           = useState(false);
  const [isCorrect,            setIsCorrect]            = useState(false);
  const [isProcessingAnswer,   setIsProcessingAnswer]   = useState(false);
  const [observation,          setObservation]          = useState('');

  // ── Conservation statement ─────────────────────────────────────────────────
  const [conservationStatement,   setConservationStatement]   = useState('');
  const [showConservationScreen,  setShowConservationScreen]  = useState(false);

  // ── Completion card dismissed (persists across navigation) ─────────────────
  const [completionCardDismissed, setCompletionCardDismissed] = useState(false);

  // ── Mission context (data from mission to carry into observation) ──────────
  const [missionContext, setMissionContext] = useState(null);

  // ── Warn before reload / back while session is active ────────────────────
  useEffect(() => {
    if (!studentName || !classCode || activityCompleted) return;
    const handler = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [studentName, classCode, activityCompleted]);

  // ── GPS required — global admin setting AND per-class teacher setting ────────
  // Both must be true for GPS to be enforced. Either can disable it independently.
  const [globalGpsEnabled, setGlobalGpsEnabled] = useState(true);
  const [classGpsEnabled,  setClassGpsEnabled]  = useState(true);
  const gpsRequired = globalGpsEnabled && classGpsEnabled;

  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'settings', 'app'), snap => {
      if (snap.exists()) setGlobalGpsEnabled(snap.data().gpsEnabled !== false);
    }, () => {});
    return unsub;
  }, []);

  useEffect(() => {
    if (!classCode) return;
    const code = normaliseCode(classCode);
    const unsub = onSnapshot(doc(db, 'classes', code), snap => {
      setClassGpsEnabled(snap.exists() ? snap.data().gpsEnabled !== false : true);
    }, () => {});
    return unsub;
  }, [classCode]);

  // ── Geolocation ────────────────────────────────────────────────────────────
  const [userLocation,    setUserLocation]    = useState(null);
  const [locationEnabled, setLocationEnabled] = useState(savedProgress?.locationEnabled || false);
  const geoWatchIdRef    = useRef(null);
  const hasEnteredMapRef = useRef(false);

  // ── Zoo map modal ──────────────────────────────────────────────────────────
  const [showZooMap, setShowZooMap] = useState(false);

  // ── Animals ────────────────────────────────────────────────────────────────
  const animalsToRender = useMemo(() => Array.isArray(hardcodedAnimals) ? hardcodedAnimals : [], []);

  // ── Points derived from badges ─────────────────────────────────────────────
  const totalPoints = useMemo(() => badges.reduce((sum, b) => {
    const obs = b.observationScore || {};
    const obsTotal = (obs.behaviour || 0) + (obs.detail || 0) + (obs.writing || 0);
    const obsPoints = Math.round((obsTotal / 15) * 100);
    const qPoints = (b.quizResults || []).filter(q => q.correctOnFirstAttempt).length * 20;
    const gamePoints = b.gamePoints || 0;
    return sum + obsPoints + qPoints + gamePoints;
  }, 0), [badges]);

  // ── Save progress to localStorage ─────────────────────────────────────────
  useEffect(() => {
    if (!currentScreen) return;
    if (!['map','animal','observation','badge','collection','submissionComplete'].includes(currentScreen)) return;
    const progress = {
      currentScreen,
      foundAnimals: Array.from(foundAnimals),
      totalPoints,
      badges,
      locationEnabled,
      activityCompleted,
    };
    localStorage.setItem('tarongaTrackaProgress', JSON.stringify(progress));
  }, [currentScreen, foundAnimals, totalPoints, badges, locationEnabled, activityCompleted]);

  // ── Live Firestore student status ──────────────────────────────────────────
  useEffect(() => {
    if (!studentName || !classCode) return;
    const code = normaliseCode(classCode);
    const sid  = safeStudentId(studentName);
    const ref  = doc(db, 'classes', code, 'students', sid);
    const unsub = onSnapshot(ref, snap => {
      if (snap.exists()) {
        const d = snap.data();
        setStudentStatus(d.status || (d.completed ? 'complete' : 'incomplete'));
        if (d.badges && Array.isArray(d.badges)) {
          setBadges(prev => prev.length > 0 ? prev : d.badges);
          setFoundAnimals(prev => prev.size > 0 ? prev : new Set(d.badges.map(b => b.animalId).filter(Boolean)));
        }
      }
      setStatusLoaded(true);
    }, () => setStatusLoaded(true));
    return unsub;
  }, [studentName, classCode, sessionKey]);

  // ── Geolocation ────────────────────────────────────────────────────────────
  const [locationError, setLocationError] = useState(null);

  const startWatch = useCallback(() => {
    if (geoWatchIdRef.current !== null) {
      navigator.geolocation.clearWatch(geoWatchIdRef.current);
      geoWatchIdRef.current = null;
    }

    const onSuccess = (position) => {
      setLocationError(null);
      setUserLocation({ latitude: position.coords.latitude, longitude: position.coords.longitude, accuracy: position.coords.accuracy });
      setLocationEnabled(true);
      if (!hasEnteredMapRef.current) {
        hasEnteredMapRef.current = true;
        setCurrentScreen(prev => (prev === 'home' ? 'map' : prev));
      }
    };

    const onError = (error) => {
      geoWatchIdRef.current = null;
      if (error.code === 1) {
        setLocationError('Location access was denied. Please allow location in your browser settings and refresh.');
      } else if (error.code === 2) {
        setLocationError('Unable to determine your location. Make sure GPS is enabled on your device.');
      } else {
        setLocationError('Location timed out. Please check your signal and try again.');
      }
    };

    geoWatchIdRef.current = navigator.geolocation.watchPosition(
      onSuccess, onError,
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 1000 }
    );
  }, [setCurrentScreen]);

  const enableLocation = useCallback(() => {
    if (!('geolocation' in navigator)) { alert('Geolocation not supported on this device.'); return; }
    if (geoWatchIdRef.current !== null) return;
    setLocationError(null);
    startWatch();
  }, [startWatch]);

  const retryLocation = useCallback(() => {
    setLocationError(null);
    startWatch();
  }, [startWatch]);

  // Restart watchPosition when the page becomes visible again (iOS pauses it in background)
  useEffect(() => {
    const onVisible = () => {
      if (!document.hidden && geoWatchIdRef.current !== null) startWatch();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [startWatch]);

  useEffect(() => {
    return () => {
      if (geoWatchIdRef.current !== null) {
        navigator.geolocation.clearWatch(geoWatchIdRef.current);
        geoWatchIdRef.current = null;
      }
    };
  }, []);

  const checkAnimalProximity = useCallback((animal) => {
    if (!gpsRequired) return { nearby: true, distance: null };
    if (!userLocation) return { nearby: false, distance: null };
    const distance = getDistance(userLocation.latitude, userLocation.longitude, animal.latitude, animal.longitude);
    return { nearby: distance <= (animal.radius || 30), distance: Math.round(distance) };
  }, [userLocation, gpsRequired]);

  // ── Discover animal ────────────────────────────────────────────────────────
  const discoverAnimal = useCallback((animal, event) => {
    if (event) event.stopPropagation();
    if (activityCompleted) return;
    if (foundAnimals.has(animal.id)) return;
    if (gpsRequired && !checkAnimalProximity(animal).nearby) return;

    setCurrentAnimal(animal);
    setQuizAnswers({});
    setFirstAttemptResults({});
    setCurrentQuestionIndex(0);
    setShowResult(false);
    setIsCorrect(false);
    setObservation('');
    setIsProcessingAnswer(false);
    setMissionContext(null);
    setCurrentScreen('animal');
    setTimeout(() => window.scrollTo({ top: 0, behavior: 'instant' }), 0);
  }, [activityCompleted, foundAnimals, checkAnimalProximity, setCurrentScreen]);

  // ── Reset in-memory progress for a new student session ────────────────────
  const resetProgress = useCallback(() => {
    setSessionKey(k => k + 1);
    setFoundAnimals(new Set());
    setBadges([]);
    setActivityCompleted(false);
    setStudentStatus('incomplete');
    setStatusLoaded(false);
    setCurrentAnimal(null);
    setCurrentQuestionIndex(0);
    setQuizAnswers({});
    setFirstAttemptResults({});
    setShowResult(false);
    setIsCorrect(false);
    setIsProcessingAnswer(false);
    setObservation('');
    setConservationStatement('');
    setShowConservationScreen(false);
    setCompletionCardDismissed(false);
    setMissionContext(null);
  }, []);

  // ── Add badge ──────────────────────────────────────────────────────────────
  const addBadge = useCallback((badgeData) => {
    setFoundAnimals(prev => new Set([...prev, badgeData.animalId]));
    setBadges(prev => {
      const existingIndex = prev.findIndex(b => b.animalId === badgeData.animalId);
      const newBadges = existingIndex === -1
        ? [...prev, badgeData]
        : prev.map((b, i) => i !== existingIndex ? b : {
            ...b, ...badgeData,
            quizResults: badgeData.quizResults?.length > 0 ? badgeData.quizResults : b.quizResults,
          });

      // Save progress to Firestore so teachers see it live and it survives reloads
      if (studentName && classCode) {
        const code = normaliseCode(classCode);
        const sid  = safeStudentId(studentName);
        const cleanBadges = newBadges.map(b => ({
          animalId:         b.animalId || '',
          animal:           b.animal || '',
          quizResults:      (b.quizResults || []).map(qr => ({
            question:              qr.question || '',
            correctOnFirstAttempt: qr.correctOnFirstAttempt === true,
            missionType:           qr.missionType || 'knowledge',
          })),
          observation:      b.observation || '',
          observationScore: (b.observationScore && typeof b.observationScore === 'object') ? b.observationScore : null,
          timestamp:        b.timestamp || '',
          gamePoints:       b.gamePoints || 0,
        }));
        const pts = newBadges.reduce((sum, b) => {
          const obs = b.observationScore || {};
          return sum
            + Math.round(((obs.behaviour || 0) + (obs.detail || 0) + (obs.writing || 0)) / 15 * 100)
            + (b.quizResults || []).filter(q => q.correctOnFirstAttempt).length * 20
            + (b.gamePoints || 0);
        }, 0);
        setDoc(doc(db, 'classes', code, 'students', sid), {
          badges:      cleanBadges,
          totalPoints: pts,
        }, { merge: true }).catch(e => console.warn('badge save:', e));
      }

      return newBadges;
    });
  }, [studentName, classCode]);

  // ── Quiz answer handler (shared by standard + mission screens) ────────────
  const handleQuizAnswer = useCallback((questionIndex, answerIndex, correctIndex) => {
    if (isProcessingAnswer) return;
    setIsProcessingAnswer(true);
    const correct = answerIndex === correctIndex;
    setIsCorrect(correct);
    setShowResult(true);
    setFirstAttemptResults(prev => {
      if (prev[questionIndex] !== undefined) return prev;
      return { ...prev, [questionIndex]: correct };
    });
    setFirstAttemptAnswers(prev => {
      if (prev[questionIndex] !== undefined) return prev;
      return { ...prev, [questionIndex]: answerIndex };
    });
    if (correct) {
      const audio = new Audio('images/ding.mp3');
      audio.play().catch(() => {});
    }
  }, [isProcessingAnswer]);

  const handleNextQuestion = useCallback((questionsLength) => {
    setIsProcessingAnswer(false);
    setShowResult(false);
    if (currentQuestionIndex < (questionsLength || 1) - 1) {
      setCurrentQuestionIndex(i => i + 1);
    } else {
      setCurrentScreen('observation');
    }
  }, [currentQuestionIndex, setCurrentScreen]);

  // ── Submit observation ─────────────────────────────────────────────────────
  const submitObservation = useCallback(() => {
    if (activityCompleted || !currentAnimal) return;
    const minW = { 1: 3, 2: 5, 3: 8, 4: 10, 5: 12 }[classStage] || 10;
    const wc = observation.trim().match(/\b\w+\b/g)?.length || 0;
    if (wc < minW) { alert(`Your response needs at least ${minW} words. You have ${wc}.`); return; }

    const stageQs = getStageQuestions(currentAnimal, classStage, classSubject);
    const quizResults = stageQs
      .map((q, i) => {
        if (firstAttemptResults[i] === undefined) return null;
        const opts = q.stageOptions?.[classStage] || q.options || [];
        const selIdx = firstAttemptAnswers[i];
        return {
          question: q.stageVariants?.[classStage] || q.q || q.question || 'Question unavailable',
          correctOnFirstAttempt: firstAttemptResults[i] === true,
          selectedAnswer: selIdx !== undefined ? (opts[selIdx] || null) : null,
          missionType: 'knowledge',
        };
      })
      .filter(Boolean);

    const observationScore = buildObservationScore(observation.trim(), currentAnimal.id, classStage, classSubject);

    addBadge({
      animalId: currentAnimal.id,
      animal: currentAnimal.name,
      quizResults,
      observation: observation.trim(),
      observationScore,
      timestamp: new Date().toISOString(),
      // ⚠️⚠️ THE MISSING LINK. `addBadge` has always SAVED gamePoints and totalPoints has
      //    always ADDED them, but nothing ever put a number in — so every mini-game in Tracka
      //    Trek was worth exactly zero, and the Buffalo game told students on screen that they
      //    had earned up to 200. A mission now leaves its score on missionContext and it
      //    reaches the badge here.
      // ⚠️ `selectAnimal` clears missionContext, so one animal's score cannot leak to the next.
      gamePoints: Math.max(0, Math.round(missionContext?.gamePoints || 0)),
    });
    setCurrentScreen('badge');
  }, [activityCompleted, currentAnimal, classStage, observation, firstAttemptResults, addBadge, setCurrentScreen, missionContext]);

  // ── Complete activity ──────────────────────────────────────────────────────
  const completeActivity = useCallback(async (statementOverride) => {
    if (!studentName || !classCode) return;
    if (activityCompleted) return;

    const validOverride = typeof statementOverride === 'string' ? statementOverride : null;
    if (!validOverride) {
      setShowConservationScreen(true);
      return;
    }

    if (!window.confirm('Submit your activity results to your teacher?\n\nYou will not be able to earn more badges after this.')) return;

    setIsSubmittingActivity(true);
    const code = normaliseCode(classCode);
    const sid  = safeStudentId(studentName);

    const cleanBadges = badges.map(b => ({
      animalId: b.animalId || '',
      animal: b.animal || '',
      quizResults: (b.quizResults || []).map(qr => ({
        question: qr.question || '',
        correctOnFirstAttempt: qr.correctOnFirstAttempt === true,
        missionType: qr.missionType || 'knowledge',
      })),
      observation: b.observation || '',
      observationScore: (b.observationScore && typeof b.observationScore === 'object') ? b.observationScore : null,
      timestamp: b.timestamp || '',
    }));

    const allQuizResults = cleanBadges.flatMap(b => b.quizResults || []);
    const quizTotal = allQuizResults.length;
    const quizCorrect = allQuizResults.filter(q => q.correctOnFirstAttempt === true).length;
    const quizPercent = quizTotal === 0 ? 0 : Math.round((quizCorrect / quizTotal) * 100);

    try {
      await setDoc(
        doc(db, 'classes', code, 'students', sid),
        {
          name: studentName,
          classCode: code,
          totalPoints,
          badges: cleanBadges,
          quizCorrect,
          quizTotal,
          quizPercentage: quizPercent,
          quizPercent,
          conservationStatement: validOverride.trim(),
          completed: true,
          completedAt: serverTimestamp(),
          status: 'complete',
        },
        { merge: true }
      );
      setActivityCompleted(true);
      setIsSubmittingActivity(false);
      setCurrentScreen('submissionComplete');

      // Award 10 points to the school (non-blocking)
      try {
        const classSnap = await getDoc(doc(db, 'classes', code));
        const schoolName = classSnap.data()?.schoolName;
        if (schoolName) {
          const schoolId = schoolName.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
          await setDoc(doc(db, 'schools', schoolId), { name: schoolName, totalPoints: increment(10), lastUpdated: serverTimestamp() }, { merge: true });
        }
      } catch {}
    } catch (err) {
      console.error('Submission error:', err);
      setIsSubmittingActivity(false);
      alert(`Submission failed: ${err.message}\n\nPlease check your connection and try again.`);
    }
  }, [studentName, classCode, activityCompleted, badges, totalPoints, setCurrentScreen]);

  return (
    <StudentContext.Provider value={{
      // Animals
      animalsToRender,
      // Student state
      foundAnimals,    setFoundAnimals,
      badges,          setBadges,
      totalPoints,
      activityCompleted,
      isSubmittingActivity,
      studentStatus,
      statusLoaded,
      studentPreloadError,
      // Quiz / observation
      currentAnimal,   setCurrentAnimal,
      currentQuestionIndex, setCurrentQuestionIndex,
      quizAnswers,     setQuizAnswers,
      firstAttemptResults, setFirstAttemptResults,
      showResult,      setShowResult,
      isCorrect,       setIsCorrect,
      isProcessingAnswer, setIsProcessingAnswer,
      observation,     setObservation,
      // Conservation
      conservationStatement,  setConservationStatement,
      showConservationScreen, setShowConservationScreen,
      // Completion card
      completionCardDismissed, setCompletionCardDismissed,
      // Mission context (data carried into observation screen)
      missionContext, setMissionContext,
      // Geolocation
      userLocation,
      locationEnabled,
      locationError,
      gpsRequired,
      enableLocation,
      retryLocation,
      checkAnimalProximity,
      // Zoo map
      showZooMap, setShowZooMap,
      // Actions
      resetProgress,
      discoverAnimal,
      addBadge,
      handleQuizAnswer,
      handleNextQuestion,
      submitObservation,
      completeActivity,
    }}>
      {children}
    </StudentContext.Provider>
  );
}

export const useStudent = () => useContext(StudentContext);
