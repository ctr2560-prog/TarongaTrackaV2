import { Component } from 'react';

// ⚠️⚠️ WITHOUT THIS, A CRASH LOOKS LIKE A KOALA VIDEO. The splash lives OUTSIDE #root in
//    index.html and is only ever hidden by JavaScript (SplashDismisser). So when any screen
//    threw, React unmounted the whole tree, nothing was left to hide the splash, and the user
//    sat looking at a full-screen animal video forever — with no error, no message, and
//    nothing to click. Reported as "I put in my email and password and still get to this".
//    🚫 Never remove the splash-hiding below: a fallback rendered UNDERNEATH the splash is
//       invisible, which is exactly the failure this exists to end.
// ⚠️ The message is shown, not swallowed. A teacher or staff member who can read "X is not a
//    function" can tell us what broke; "Something went wrong" cannot be acted on by anyone.
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    // Keep it in the console too, with the component stack, which the panel has no room for.
    console.error('[tracka] screen crashed:', error, info?.componentStack);
    try {
      const el = document.getElementById('splash');
      if (el) { el.classList.add('splash-hide'); el.style.display = 'none'; }
    } catch { /* no splash in this document */ }
  }

  render() {
    if (!this.state.error) return this.props.children;
    const msg = String(this.state.error?.message || this.state.error);
    return (
      <div style={{ minHeight:'100vh', display:'flex', alignItems:'center', justifyContent:'center',
                    background:'#F4F6F2', padding:'1.5rem', fontFamily:'inherit' }}>
        <div style={{ background:'#fff', border:'1px solid #E2E6DF', borderRadius:'14px',
                      padding:'1.75rem', maxWidth:'560px', width:'100%', textAlign:'center' }}>
          <h1 style={{ fontSize:'1.15rem', fontWeight:800, color:'#0A2F1F', margin:'0 0 0.5rem' }}>
            This screen could not load
          </h1>
          <p style={{ fontSize:'0.88rem', color:'#6B736D', lineHeight:1.55, margin:'0 0 1rem' }}>
            Nothing has been lost — student work is saved on the server, not in this page.
          </p>
          <pre style={{ textAlign:'left', background:'#F4F6F2', border:'1px solid #E2E6DF',
                        borderRadius:'8px', padding:'0.7rem 0.8rem', fontSize:'0.74rem',
                        color:'#B91C1C', whiteSpace:'pre-wrap', wordBreak:'break-word',
                        margin:'0 0 1.2rem', maxHeight:'180px', overflow:'auto' }}>{msg}</pre>
          <button
            onClick={() => { window.location.href = '/'; }}
            style={{ background:'#1A5238', color:'#fff', border:'none', padding:'0.75rem 1.6rem',
                     fontSize:'0.92rem', fontWeight:700, borderRadius:'999px', cursor:'pointer' }}>
            Back to the start
          </button>
        </div>
      </div>
    );
  }
}
