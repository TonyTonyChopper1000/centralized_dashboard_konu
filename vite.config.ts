import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'

// Serves /api/* in local dev with the same code Vercel runs in production.
function localApi(env: Record<string, string>): Plugin {
  return {
    name: 'local-api',
    configureServer(server) {
      server.middlewares.use('/api/meta', async (req, res) => {
        const mod = await server.ssrLoadModule('/api/meta.ts')
        const fresh = new URL(req.url ?? '', 'http://x').searchParams.get('fresh') === '1'
        const data = await mod.getMetaSummary({ ...process.env, ...env }, fresh)
        res.statusCode = data.ok ? 200 : 502
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify(data))
      })
      server.middlewares.use('/api/google', async (req, res) => {
        const mod = await server.ssrLoadModule('/api/google.ts')
        const fresh = new URL(req.url ?? '', 'http://x').searchParams.get('fresh') === '1'
        const data = await mod.getGoogleSummary({ ...process.env, ...env }, fresh)
        res.statusCode = data.ok ? 200 : 502
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify(data))
      })
      server.middlewares.use('/api/social', async (req, res) => {
        const mod = await server.ssrLoadModule('/api/social.ts')
        const data = await mod.socialAnswer({ ...process.env, ...env }, Object.fromEntries(new URL(req.url ?? '', 'http://x').searchParams))
        res.statusCode = 200
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify(data))
      })
      server.middlewares.use('/api/zoho', async (req, res) => {
        const mod = await server.ssrLoadModule('/api/zoho.ts')
        const q = new URL(req.url ?? '', 'http://x').searchParams
        const all = { ...process.env, ...env }
        const data = q.get('check') === 'full' ? await mod.fullZoho(all) : q.get('check') === '1' ? (q.get('module') ? await mod.profileZoho(all, q.get('module')) : await mod.checkZoho(all)) : await mod.zohoSummary(all, q.get('fresh') === '1')
        res.statusCode = data.ok ? 200 : 502
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify(data))
      })
      server.middlewares.use('/api/chat', async (req, res) => {
        const mod = await server.ssrLoadModule('/api/chat.ts')
        let raw = ''
        for await (const chunk of req) raw += chunk
        let opened = false
        const out = await mod.streamAnswer({ ...process.env, ...env }, raw, (text: string) => {
          if (!opened) {
            opened = true
            res.statusCode = 200
            res.setHeader('Content-Type', 'text/plain; charset=utf-8')
          }
          res.write(text)
        })
        if (!opened) {
          res.statusCode = out.status
          res.setHeader('Content-Type', 'application/json')
          res.write(JSON.stringify({ ok: false, error: out.error ?? 'Claude sent an empty answer. Try again.' }))
        }
        res.end()
      })
      server.middlewares.use('/api/excel', async (req, res) => {
        const mod = await server.ssrLoadModule('/api/excel.ts')
        const inspect = new URL(req.url ?? '', 'http://x').searchParams.get('inspect') === '1'
        const all = { ...process.env, ...env }
        const q = new URL(req.url ?? '', 'http://x').searchParams
        const data = q.get('business') === '1' ? await mod.business(all, q.get('fresh') === '1') : q.get('files') === '1' ? await mod.teamFiles(all, q.get('fresh') === '1') : inspect ? await mod.inspectCandidates(all) : await mod.checkExcel(all)
        res.statusCode = data.ok ? 200 : 502
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify(data))
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '') // reads .env / .env.local (never sent to the browser)
  return { plugins: [react(), localApi(env)] }
})
