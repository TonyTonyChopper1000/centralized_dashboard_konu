// Chat with the dashboard, answered by Claude. POST /api/chat, signed-in users only.
// The browser sends the conversation and a snapshot of what the dashboard has loaded (totals only: no client
// names, phones or e-mails exist in it); the answer streams back as plain text.
//
// Env: ANTHROPIC_API_KEY (required). Optional: CHAT_MODEL (default claude-opus-5-5).
import Anthropic from '@anthropic-ai/sdk'
import { CHAT_PROMPT } from './_chat-prompt.js'

type Env = Record<string, string | undefined>
type Turn = { role: 'user' | 'assistant'; content: string }
export type ChatBody = { messages: Turn[]; data: unknown; today: string }

const MAX_TURNS = 40
const MAX_CHARS = 4_000 // one message from the person
const MAX_ANSWER = 12_000 // one earlier answer sent back as history: a chart's numbers make answers longer
const MAX_DATA = 600_000 // the dashboard snapshot, as JSON

/* ---------- checking what the browser sent ---------- */

function readBody(raw: unknown): ChatBody | string {
  const b = (typeof raw === 'string' ? JSON.parse(raw) : raw) as Partial<ChatBody> | null
  if (!b || !Array.isArray(b.messages) || b.messages.length === 0) return 'Send at least one message.'
  if (b.messages.length > MAX_TURNS) return 'This chat is long. Start a new one to keep going.'
  for (const [i, m] of b.messages.entries()) {
    if (!m || typeof m.content !== 'string' || !m.content.trim()) return 'A message was empty.'
    if (m.content.length > (m.role === 'assistant' ? MAX_ANSWER : MAX_CHARS)) return 'That message is too long. Keep it under 4,000 characters.'
    if (m.role !== (i % 2 === 0 ? 'user' : 'assistant')) return 'The conversation is out of order.'
  }
  if (b.messages.length % 2 === 0) return 'The last message must be yours.'
  const data = JSON.stringify(b.data ?? null)
  if (data.length > MAX_DATA) return 'The dashboard data is too large to send.'
  const today = typeof b.today === 'string' ? b.today.slice(0, 80) : ''
  return { messages: b.messages, data: b.data ?? null, today }
}

/* ---------- the request to Claude ---------- */

// The dashboard data rides on the first message and is frozen for the whole chat, so every later turn reads it from the cache.
function toMessages(body: ChatBody): Anthropic.Beta.BetaMessageParam[] {
  const [first, ...rest] = body.messages
  const data = `<dashboard_data today="${body.today.replace(/"/g, '')}">\n${JSON.stringify(body.data)}\n</dashboard_data>`
  return [
    {
      role: 'user',
      content: [
        { type: 'text', text: data, cache_control: { type: 'ephemeral' } },
        { type: 'text', text: first.content },
      ],
    },
    ...rest.map((m) => ({ role: m.role, content: m.content })),
  ]
}

export async function streamAnswer(env: Env, raw: unknown, write: (text: string) => void): Promise<{ status: number; error?: string }> {
  const key = env.ANTHROPIC_API_KEY?.trim()
  if (!key) return { status: 500, error: 'Chat isn’t set up on the server yet: add ANTHROPIC_API_KEY in Vercel.' }
  let body: ChatBody | string
  try {
    body = readBody(raw)
  } catch {
    return { status: 400, error: 'The request could not be read.' }
  }
  if (typeof body === 'string') return { status: 400, error: body }

  const client = new Anthropic({ apiKey: key, timeout: 120_000 })
  let started = false
  try {
    const stream = client.beta.messages.stream({
      model: env.CHAT_MODEL?.trim() || 'claude-opus-5-5',
      max_tokens: 16_000,
      output_config: { effort: 'medium' },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default', // a declined answer is re-run on Anthropic's recommended fallback model
      system: [{ type: 'text', text: CHAT_PROMPT, cache_control: { type: 'ephemeral' } }],
      messages: toMessages(body),
    })
    for await (const event of stream) {
      if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
        started = true
        write(event.delta.text)
      }
    }
    const final = await stream.finalMessage()
    if (final.stop_reason === 'refusal') write(started ? '\n\nI can’t finish that answer. Try asking about the dashboard another way.' : 'I can’t answer that one. Ask me about the dashboard’s numbers instead.')
    else if (final.stop_reason === 'max_tokens') write('\n\n(The answer was cut short. Ask a narrower question.)')
    return { status: 200 }
  } catch (e) {
    const msg =
      e instanceof Anthropic.AuthenticationError
        ? 'The Claude API key on the server was refused. Check ANTHROPIC_API_KEY in Vercel.'
        : e instanceof Anthropic.RateLimitError
          ? 'Claude is busy right now. Try again in a minute.'
          : e instanceof Anthropic.APIError
            ? `Claude couldn’t answer just now (error ${e.status ?? 'unknown'}). Try again.`
            : 'Couldn’t reach Claude just now. Try again.'
    if (started) {
      write(`\n\n${msg}`)
      return { status: 200 }
    }
    return { status: 502, error: msg }
  }
}

/* ---------- Vercel handler ---------- */

type Req = { method?: string; body?: unknown; headers?: Record<string, string | string[] | undefined> }
type Res = {
  setHeader: (k: string, v: string) => void
  status: (code: number) => { json: (body: unknown) => void }
  write: (chunk: string) => void
  end: () => void
  statusCode: number
}

/* ---------- only signed-in dashboard users may use this ----------
   Repeated in each api/*.ts on purpose: every file here is its own Vercel function. */
const signedIn = new Map<string, number>()
async function signInCheck(env: Env, header: string | string[] | undefined): Promise<'yes' | 'no' | 'unset' | 'down'> {
  const token = [header].flat()[0]?.match(/^Bearer\s+(\S+)$/i)?.[1]
  const url = (env.SUPABASE_URL ?? env.VITE_SUPABASE_URL)?.trim().replace(/\/+$/, '')
  const key = (env.SUPABASE_PUBLISHABLE_KEY ?? env.VITE_SUPABASE_PUBLISHABLE_KEY)?.trim()
  if (!url || !key) return 'unset'
  if (!token) return 'no'
  if ((signedIn.get(token) ?? 0) > Date.now()) return 'yes'
  try {
    const res = await fetch(`${url}/auth/v1/user`, { headers: { apikey: key, Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8_000) })
    if (res.status === 401 || res.status === 403) return 'no'
    if (!res.ok) return 'down'
    if (signedIn.size > 500) signedIn.clear()
    signedIn.set(token, Date.now() + 5 * 60_000)
    return 'yes'
  } catch {
    return 'down'
  }
}

// a few questions a minute per signed-in browser is plenty; this stops a stuck loop from running up the bill
const recent = new Map<string, number[]>()
function tooMany(token: string) {
  const now = Date.now()
  const hits = (recent.get(token) ?? []).filter((t) => now - t < 60_000)
  hits.push(now)
  if (recent.size > 500) recent.clear()
  recent.set(token, hits)
  return hits.length > 12
}

export default async function handler(req: Req, res: Res) {
  const env = (globalThis as unknown as { process: { env: Env } }).process.env
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Use POST.' })
  const check = await signInCheck(env, req.headers?.authorization)
  if (check !== 'yes') {
    const [code, error] =
      check === 'no'
        ? [401, 'Sign in to the dashboard to use chat.']
        : check === 'unset'
          ? [500, 'The sign-in check isn’t set up on the server: add SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY (or the VITE_ ones).']
          : [503, 'Couldn’t confirm the sign-in just now. Try again in a minute.']
    return res.status(code as number).json({ ok: false, step: 'sign-in', error })
  }
  const token = [req.headers?.authorization].flat()[0] ?? ''
  if (tooMany(token)) return res.status(429).json({ ok: false, error: 'That’s a lot of questions at once. Wait a minute and try again.' })

  let opened = false
  const out = await streamAnswer(env, req.body, (text) => {
    if (!opened) {
      opened = true
      res.statusCode = 200
      res.setHeader('Content-Type', 'text/plain; charset=utf-8')
      res.setHeader('X-Accel-Buffering', 'no')
    }
    res.write(text)
  })
  if (opened) return res.end()
  if (out.error) return res.status(out.status).json({ ok: false, error: out.error })
  res.status(200).json({ ok: false, error: 'Claude sent an empty answer. Try again.' })
}
