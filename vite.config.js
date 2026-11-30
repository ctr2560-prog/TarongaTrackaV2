import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs'
import path from 'node:path'

// ⚠️⚠️ DEV ONLY, AND `apply: 'serve'` IS WHAT GUARANTEES THAT. This plugin writes files to disk
//    from an unauthenticated POST. That is fine on a dev server bound to localhost and would be
//    a remote-write hole in a built site, so it must never run in a build.
// 🚫 Do not remove the `apply`, and do not move the recorder page into public/ — anything there
//    is deployed to tarongatracka.com.au.
//
// It serves tools/wd-recorder (the Wildest Dreams voice recorder) at /wd-recorder and saves each
// take to tools/wd-recorder/takes/. See scripts/finish-wd-voice.sh for the conversion step.
function wdVoiceRecorder() {
  const root = path.resolve('tools/wd-recorder')
  const takes = path.join(root, 'takes')
  return {
    name: 'wd-voice-recorder',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/wd-recorder', (req, res, next) => {
        const url = (req.url || '/').split('?')[0]

        if (req.method === 'POST' && url === '/save') {
          const key = new URL(req.url, 'http://x').searchParams.get('key') || ''
          // 🚫 The key becomes a filename, so it is matched against a strict pattern rather
          //    than sanitised — no path separators, no dots, no traversal.
          if (!/^[a-z][a-z0-9-]{1,40}$/.test(key)) {
            res.statusCode = 400; res.end('bad key'); return
          }
          const chunks = []
          req.on('data', c => chunks.push(c))
          req.on('end', () => {
            fs.mkdirSync(takes, { recursive: true })
            const buf = Buffer.concat(chunks)
            fs.writeFileSync(path.join(takes, `${key}.webm`), buf)
            res.setHeader('content-type', 'application/json')
            res.end(JSON.stringify({ ok: true, key, bytes: buf.length }))
          })
          return
        }

        if (req.method === 'GET' && url === '/status') {
          let done = []
          try { done = fs.readdirSync(takes).filter(f => f.endsWith('.webm')).map(f => f.slice(0, -5)) } catch { /* none yet */ }
          res.setHeader('content-type', 'application/json')
          res.end(JSON.stringify({ done }))
          return
        }

        if (req.method === 'GET' && (url === '/' || url === '/index.html')) {
          res.setHeader('content-type', 'text/html; charset=utf-8')
          res.end(fs.readFileSync(path.join(root, 'index.html')))
          return
        }
        next()
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), wdVoiceRecorder()],
})
