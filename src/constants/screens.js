// ⚠️⚠️ SCREENS A SAVED STUDENT SESSION MUST NOT HIJACK.
//
// Two separate mechanisms used to swallow these. The initial screen in AppContext forces 'map'
// whenever a student session exists, BEFORE it ever reads the URL; and the mode short-circuits
// in App.jsx run before the screen switch. Between them, anyone who had once joined a class as
// a student on that browser could type /adminLogin and get the student's programme instead,
// with nothing on screen to say why. Found on a real device: a Wildest Dreams session for
// "Wombat" made the staff portal unreachable, and the only way out was the Leave button INSIDE
// the mode — which is not something you think of when you are trying to reach the staff portal.
//
// ⚠️ These are the "I am not a student mid-mission" destinations. Student screens are
//    deliberately absent, so a reload still drops a student back into their session. That
//    resume behaviour is load-bearing and is the whole reason the short-circuits exist.
// 🚫 Do not add a student screen here.
//
// ⚠️ It lives in its own file because AppContext and App both need it, and exporting a plain
//    constant from a module that also exports components breaks Fast Refresh
//    (react-refresh/only-export-components).
export const MODE_EXEMPT_SCREENS = new Set([
  'adminLogin', 'adminDashboard', 'adminClassView',
  'teacherLogin', 'teacherDashboard', 'createClass', 'classDetails',
  'resourceHub', 'curriculumAlignment', 'teacherGuide', 'teacherMap',
  'excursionPlan', 'accessibility', 'assessmentIdeas', 'conservationGallery',
  'deviceBooking',
]);
