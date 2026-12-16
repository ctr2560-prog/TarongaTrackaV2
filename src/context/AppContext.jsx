import { createContext, useContext, useState, useEffect, useRef } from 'react';
import { MODE_EXEMPT_SCREENS } from '../constants/screens';
import { auth } from '../firebase';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { ensureStudentAuth, claimStudentRecord } from '../utils/studentAuth';
import { safeStudentId } from '../utils/helpers';

const AppContext = createContext(null);

function readLocal(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
}

// ── Browser history integration ──────────────────────────────────────────────
// Screens that are safe to load directly from a URL (no in-memory state needed).
// Everything else falls back to home on a cold load; within a session, back/forward
// works across all screens because their state is still in memory.
const DEEP_LINK_SCREENS = new Set([
  'home', 'comingSoon', 'studentJoin', 'schoolEntry',
  'teacherLogin', 'teacherDashboard', 'createClass', 'resourceHub',
  'curriculumAlignment', 'teacherGuide', 'teacherMap',
  'excursionPlan', 'accessibility', 'conservationGallery', 'deviceBooking',
  'adminLogin',
  'publicEntry', 'publicLeaderboard',
]);

// Screens that cannot load cold because they need something held in memory — classDetails
// needs selectedClass, adminClassView needs selectedAdminClass. On a reload they fall back to
// the nearest screen that CAN load, rather than dumping the user on home.
//
// This matters because GitHub Pages has no SPA routing: every reload of /classDetails is a
// fresh document load. dist/404.html (a copy of index.html, made by the postbuild step) is what
// stops that being GitHub's "File not found" page.
const DEEP_LINK_FALLBACKS = {
  classDetails:   'teacherDashboard',
  adminClassView: 'adminDashboard',
  adminDashboard: 'adminLogin',
};

// Auto-advancing screens: navigating away replaces their history entry so the
// back button never lands on them (they would immediately bounce forward again).
const TRANSIENT_SCREENS = new Set(['studentLoading']);

const screenToPath = (screen) => screen === 'home' ? '/' : `/${screen}`;
const pathToScreen = (pathname) => {
  const s = pathname.replace(/^\/+|\/+$/g, '');
  return s === '' ? 'home' : s;
};

export function AppProvider({ children }) {
  // ── Saved student session ─────────────────────────────────────────────────
  const _savedName    = readLocal('tarongaStudentName', '');
  const _savedCode    = readLocal('tarongaClassCode', '');
  const _hasSavedSession = !!((_savedName) && (_savedCode));
  const _savedSession = readLocal('tarongaSessionType', 'standard');

  // ── Navigation ────────────────────────────────────────────────────────────
  const [currentScreen, setCurrentScreen] = useState(() => {
    const fromUrl = pathToScreen(window.location.pathname);
    // ⚠️ A deliberate deep link to a staff or teacher screen beats a saved student session.
    //    Without this the session wins before the URL is even looked at. See MODE_EXEMPT_SCREENS.
    if (MODE_EXEMPT_SCREENS.has(fromUrl)) {
      if (DEEP_LINK_SCREENS.has(fromUrl)) return fromUrl;
      if (DEEP_LINK_FALLBACKS[fromUrl]) return DEEP_LINK_FALLBACKS[fromUrl];
    }
    if (_hasSavedSession) return _savedSession === 'zoosnooz' ? 'zoosnooz' : 'map';
    if (DEEP_LINK_SCREENS.has(fromUrl)) return fromUrl;
    // A teacher reloading /classDetails lands on their dashboard and picks the class again,
    // rather than being sent all the way back to the public home screen.
    return DEEP_LINK_FALLBACKS[fromUrl] || 'home';
  });

  // ── Documentary viewer (NFC) ──────────────────────────────────────────────
  // Declared above the URL sync below, which has to know about it.
  const [docViewCode, setDocViewCode] = useState(() => {
    try { return new URLSearchParams(window.location.search).get('doc') || null; }
    catch(e) { return null; }
  });

  // Keep the browser URL and history in sync with the current screen, so the
  // back/forward buttons navigate between screens instead of leaving the site.
  const prevScreenRef = useRef(null);
  useEffect(() => {
    // A souvenir link owns the URL for as long as it is being viewed. screenToPath produces a
    // bare path with no query string, so syncing here would strip ?doc= on first render — the
    // page would still show (the code is in memory) but a reload, bookmark or share would land
    // on "Code not found". For an NFC tag handed to a student, that is the whole point lost.
    if (docViewCode) return;
    const path = screenToPath(currentScreen);
    // Replace (don't push) on first mount and when leaving auto-advancing screens
    const replace = prevScreenRef.current === null || TRANSIENT_SCREENS.has(prevScreenRef.current);
    if (window.location.pathname !== path) {
      window.history[replace ? 'replaceState' : 'pushState']({ screen: currentScreen }, '', path);
    } else if (!window.history.state?.screen) {
      window.history.replaceState({ screen: currentScreen }, '', path);
    }
    prevScreenRef.current = currentScreen;
    // docViewCode is a dependency so that dismissing the souvenir ("Back to App") hands the URL
    // back to the normal screen sync instead of leaving ?doc= in the address bar.
  }, [currentScreen, docViewCode]);

  useEffect(() => {
    const onPop = (e) => {
      const target = e.state?.screen || pathToScreen(window.location.pathname);
      setCurrentScreen(target);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  const [sessionType,   setSessionType]   = useState(_savedSession);
  const [zzScreen,      setZzScreen]      = useState('map');      // ZooSnooz sub-router
  const [zyScreen,      setZyScreen]      = useState('habitats'); // ZooYard sub-router
  const [evScreen,      setEvScreen]      = useState('map');      // Evolve sub-router
  const [appMode,       setAppMode]       = useState(() => localStorage.getItem('tarongaAppMode') || 'school');

  // ── Student identity ──────────────────────────────────────────────────────
  const [studentName,   setStudentName]   = useState(_savedName);

  // ⚠️ A RESUMING student needs an auth identity too, not just one who joins. Firebase persists
  //    the anonymous session in browser storage, so this is normally a no-op that returns the
  //    same uid. It matters when that storage was cleared but the student session in
  //    localStorage survived — without it their writes would carry no identity and, once the
  //    rules require one, would be refused mid-excursion.
  //    Fire-and-forget and non-fatal: see utils/studentAuth.js for why a failure must never
  //    block a student from taking part.
  const [classCode,     setClassCode]     = useState(_savedCode);

  // ── Teacher / Admin identity ─────────────────────────────────────────────
  const [teacherEmail,    setTeacherEmail]    = useState('');
  const [adminAccessCode, setAdminAccessCode] = useState('');
  const [selectedClass,  setSelectedClass]  = useState(null);
  const [selectedAdminClass, setSelectedAdminClass] = useState(null);
  const [classStage,   setClassStage]   = useState(() => readLocal('tarongaClassStage', 4));
  const [classSubject, setClassSubject] = useState(() => readLocal('tarongaClassSubject', 'science'));

  // ── Firebase Auth ─────────────────────────────────────────────────────────
  const [teacher,     setTeacher]     = useState(null);   // Firebase User | null
  const [authLoading, setAuthLoading] = useState(true);   // true until first auth state known
  const [demoMode,    setDemoMode]    = useState(false);
  const [teacherProfile, setTeacherProfile] = useState(null);

  useEffect(() => {
    // ⚠️ Claim as well as sign in. An unclaimed record would otherwise stay unclaimed for its
    //    whole life, because the uid is stamped at join and these students have already joined.
    //    See claimStudentRecord — it never overwrites an existing claim.
    if (_hasSavedSession) {
      const code = readLocal('tarongaClassCode', '');
      const name = readLocal('tarongaStudentName', '');
      if (code && name) void claimStudentRecord(code, safeStudentId(name));
      else void ensureStudentAuth();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setTeacher(user);
      if (user) setTeacherEmail(user.email || '');
      setAuthLoading(false);
    });
    return unsubscribe;
  }, []);

  // ⚠️⚠️ THE PROFILE DOCUMENT IS KEYED BY THE LOWERCASED EMAIL, ALWAYS.
  //    Sign-up and sign-in have always written it as `email.trim().toLowerCase()`, while
  //    everything that read it used `user.email` RAW — and Firebase returns the address in
  //    whatever case it was registered with. For any teacher with a capital letter in their
  //    address those are TWO DIFFERENT DOCUMENTS: the school they typed at sign-up went into
  //    one, the dashboard read the other and found nothing, the "add your school" nudge
  //    appeared, and Create Class refused to make a class because it gates on that school.
  // ⚠️ The CLASSES SUBCOLLECTION deliberately still hangs off the raw `teacherEmail`
  //    (`teachers/{teacherEmail}/classes`). Lowercasing that path too would be tidier and
  //    would ORPHAN THE EXISTING CLASSES of every mixed-case teacher, which is a far worse
  //    bug than the one being fixed. 🚫 Do not "finish the job" without migrating the data.
  // 🚫 Never read or write the profile document with a raw email again.
  const teacherProfileId = (teacherEmail || '').toLowerCase();
  useEffect(() => {
    if (!teacherProfileId) { setTeacherProfile(null); return; }
    const unsub = onSnapshot(doc(db, 'teachers', teacherProfileId), snap => {
      setTeacherProfile(snap.exists() ? snap.data() : null);
    }, () => setTeacherProfile(null));
    return () => unsub();
  }, [teacherProfileId]);

  const clearStudentSession = () => {
    ['tarongaStudentName','tarongaClassCode','tarongaClassStage','tarongaClassSubject',
     'tarongaSessionType','tarongaTrackaProgress','studentEssentialCache'].forEach(k => localStorage.removeItem(k));
  };

  const signOutTeacher = () => {
    setDemoMode(false);
    signOut(auth).then(() => {
      setTeacher(null);
      setTeacherEmail('');
      setCurrentScreen('home');
    });
  };

  return (
    <AppContext.Provider value={{
      currentScreen, setCurrentScreen,
      sessionType,   setSessionType,
      zzScreen,      setZzScreen,
      zyScreen,      setZyScreen,
      evScreen,      setEvScreen,
      appMode,       setAppMode,
      studentName,   setStudentName,
      classCode,     setClassCode,
      classStage,    setClassStage,
      classSubject,  setClassSubject,
      teacherEmail,      setTeacherEmail,  teacherProfileId,
      adminAccessCode,   setAdminAccessCode,
      selectedClass,     setSelectedClass,
      selectedAdminClass, setSelectedAdminClass,
      teacher,       signOutTeacher, authLoading, demoMode, setDemoMode, teacherProfile,
      clearStudentSession,
      docViewCode,   setDocViewCode,
    }}>
      {children}
    </AppContext.Provider>
  );
}

export const useApp = () => useContext(AppContext);
