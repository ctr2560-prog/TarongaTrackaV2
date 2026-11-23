import { initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import { getAuth } from 'firebase/auth';
import { getFunctions } from 'firebase/functions';

const firebaseConfig = {
  apiKey: "AIzaSyCFS0oFiThCyjgoRxgoJ6nyO34fzgyW2IM",
  authDomain: "tarongatracka.firebaseapp.com",
  projectId: "tarongatracka",
  storageBucket: "tarongatracka.firebasestorage.app",
  messagingSenderId: "925190436532",
  appId: "1:925190436532:web:47d2c5016dc1b28d7d09e1"
};

// The apiKey above is NOT a secret and never has been. It identifies the project; it does
// not authorise anything. Firebase keys are meant to ship in the browser. What actually
// guards the data is firestore.rules, storage.rules and App Check below.

const app = initializeApp(firebaseConfig);

// ─────────────────────────────────────────────────────────────────────────────────────────
// App Check — proves a request came from the real app, not a script.
//
// ⚠️ WHY. Students have no logins, so large parts of Firestore and Storage must accept
// unauthenticated requests for the app to work at all. That means anyone who copies the
// config above (it is in the public bundle) can read and write the same data from a script.
// Demonstrated against the live project on 2026-10-02: an unauthenticated script read 104
// student records in 1.4s and listed every student video in Storage.
//
// App Check does not replace the rules. It narrows WHO can reach them: a request without a
// valid attestation token is rejected before the rules are evaluated.
//
// ─────────────────────────────────────────────────────────────────────────────────────────
// ⚠️⚠️ ROLLOUT — READ BEFORE ENABLING ENFORCEMENT IN THE FIREBASE CONSOLE ⚠️⚠️
//
// This code is deliberately INERT until VITE_APPCHECK_SITE_KEY is set, so it is safe to
// ship today and turn on later. Enabling it is a three-step job, in this order:
//
//   1. Firebase Console → App Check → register the web app under **Fraud Defense**. Copy the
//      SITE key (public, belongs in .env; the SECRET key stays in the Console).
//   2. Put `VITE_APPCHECK_SITE_KEY=<site key>` in `.env` and in the GitHub Actions build
//      env, then deploy. Tokens now flow but NOTHING is blocked yet — watch the Console's
//      "unverified requests" metric until it reads close to zero for real traffic.
//   3. ONLY THEN turn on Enforcement, per service (Firestore, then Storage).
//
// 🚫 DO NOT skip to step 3. The moment enforcement is on, anything not sending a token is
//    cut off instantly, and that includes:
//      · WILDLY BY TARONGA — a separate repo on a different domain sharing THIS Firebase
//        project. If Wildly is not also sending App Check tokens, enforcing here takes
//        Wildly down. Do that repo first or at the same time, never after.
//      · the `zz-*.mjs` inspection scripts in this repo (expected — that is the point).
//      · any half-finished student session on a device that has not reloaded.
//
// ─────────────────────────────────────────────────────────────────────────────────────────
// LOCAL DEVELOPMENT — App Check is ENFORCED on Firestore and Storage, so localhost gets its
// reads refused until this machine holds a registered debug token. Two ways, and the first
// is much the better one:
//
//   1. A FIXED token, in `.env.local` (gitignored):
//        VITE_APPCHECK_DEBUG_TOKEN=<the uuid registered in the Console>
//      Register the same value once under Firebase Console → App Check → the web app →
//      ⋮ → Manage debug tokens. It then survives a cleared profile, an incognito window and
//      a different browser, because the value comes from the env rather than the SDK.
//
//   2. VITE_APPCHECK_DEBUG=true, which makes the SDK MINT a random token and print it to the
//      browser console for registering by hand. ⚠️ It is regenerated whenever site data is
//      cleared, so every wipe needs another trip to the Console. Useful for a one-off.
//
// 🚫 A DEBUG TOKEN IS A BYPASS OF APP CHECK FOR WHOEVER HOLDS IT. Never commit one, never
//    put one in CI, and remove it from the Console the moment a machine stops needing it.
// ⚠️⚠️ BOTH PATHS ARE NOW GATED ON `import.meta.env.DEV`, and that guard is load-bearing.
//    Without it a `VITE_APPCHECK_DEBUG=true` left in a build environment would ship a
//    PRODUCTION bundle that asks Firebase to accept a debug token — App Check switched off
//    for every student, with nothing on screen to say so.
// ⚠️ A reCAPTCHA site key is PUBLIC by design — it ships in the browser on every site that
// uses reCAPTCHA, and it only works on the domains registered against it. It is checked in
// deliberately rather than kept as a build secret: an env-only key silently ships a build
// with App Check DISABLED the first time someone forgets to set it in CI, and a security
// control that fails silently is worse than none. The env var still overrides it, so a
// different key can be used per environment without a code change.
const APPCHECK_SITE_KEY = '6LckH9stAAAAABNS8suCHEo2TJUGFh2L2m-QzcU0';
const appCheckSiteKey = import.meta.env.VITE_APPCHECK_SITE_KEY || APPCHECK_SITE_KEY;
if (appCheckSiteKey) {
  // Firebase reads this global; it must be set before initializeAppCheck runs.
  if (import.meta.env.DEV) {
    const fixed = import.meta.env.VITE_APPCHECK_DEBUG_TOKEN;
    if (fixed) {
      self.FIREBASE_APPCHECK_DEBUG_TOKEN = fixed;
      console.info('[appCheck] using the fixed debug token from .env.local');
    } else if (import.meta.env.VITE_APPCHECK_DEBUG === 'true') {
      self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
      console.info('[appCheck] debug mode: register the token printed below, then reload');
    }
  }
  try {
    initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(appCheckSiteKey),
      isTokenAutoRefreshEnabled: true,
    });
  } catch (err) {
    // Never let an App Check failure take the whole app down for a class mid-excursion.
    // With enforcement ON the requests will fail anyway and that is the correct outcome;
    // with enforcement OFF the app carries on exactly as before.
    console.warn('[appCheck] could not initialise:', err);
  }
}

export const db        = getFirestore(app);
export const storage   = getStorage(app);
export const auth      = getAuth(app);
export const functions = getFunctions(app, 'australia-southeast1');
export default app;
