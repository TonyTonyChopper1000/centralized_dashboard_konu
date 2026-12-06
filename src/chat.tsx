/* Chat: ask the dashboard a question by typing or by voice, answered by Claude (api/chat.ts).
   Claude sees only what the dashboard has loaded (src/chatdata.ts) and is told to answer only about it
   (api/_chat-prompt.ts). Answers stream in as they are written. */
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowUp, Maximize2, Mic, Minimize2, Sparkles, Square, SquarePen, X } from 'lucide-react'
import { useMeta } from './meta'
import { useLiveTeams } from './shared'
import { useBusiness } from './business'
import { useZoho } from './zoho'
import { apiFetch } from './session'
import { dashboardSnapshot, todayLabel } from './chatdata'
import { ChartPending, ChatChart } from './chatchart'
import { readChart } from './chatspec'

type Msg = { id: number; who: 'you' | 'pulse'; text: string; busy?: boolean; failed?: boolean }

const SUGGEST = ['What needs attention today?', 'How are leads from ads this month?', 'Which follow-ups are overdue?', 'Summarise finance for me']

/* ---------- the greeting: by the clock in India, like the Today page ---------- */

function greeting(now = new Date()) {
  const hour = Number(new Intl.DateTimeFormat('en-IN', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Kolkata' }).format(now))
  if (hour < 5) return { hello: 'Up late', line: 'The numbers kept going while you slept. What would you like to look at?' }
  if (hour < 12) return { hello: 'Good morning', line: 'Coffee and the numbers. What would you like to know first?' }
  if (hour < 17) return { hello: 'Good afternoon', line: 'How is the day going? Ask me anything about leads, ads, deals or alerts.' }
  if (hour < 21) return { hello: 'Good evening', line: 'Winding down? Ask me how today went.' }
  return { hello: 'Good evening', line: 'Still at it. Ask me anything the dashboard shows.' }
}

/* ---------- answers: plain sentences, "- " bullets, **bold** and links to the dashboard's own pages ---------- */

function inline(text: string): ReactNode[] {
  const out: ReactNode[] = []
  const re = /\*\*([^*]+)\*\*|\[([^\]]+)\]\((#\/[^)\s]*)\)/g
  let last = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index))
    out.push(m[1] !== undefined ? <strong key={m.index}>{m[1]}</strong> : <a key={m.index} href={m[3]} data-chat-link>{m[2]}</a>)
    last = re.lastIndex
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

// A chart arrives as a ```chart block of JSON (api/_chat-prompt.ts). An unclosed block is still streaming.
function Answer({ text, done }: { text: string; done: boolean }) {
  const parts: ReactNode[] = []
  let last = 0
  for (const m of text.matchAll(/```chart[^\S\n]*\n?([\s\S]*?)(```|$)/g)) {
    if (m.index > last) parts.push(<Prose key={`t${last}`} text={text.slice(last, m.index)} />)
    if (!m[2] && !done) parts.push(<ChartPending key={`c${m.index}`} />)
    else {
      const spec = readChart(m[1].trim())
      parts.push(typeof spec === 'string' ? <p key={`c${m.index}`} className="cc-note">{spec}</p> : <ChatChart key={`c${m.index}`} spec={spec} />)
    }
    last = m.index + m[0].length
  }
  if (last < text.length) parts.push(<Prose key={`t${last}`} text={text.slice(last)} />)
  return <>{parts}</>
}

function Prose({ text }: { text: string }) {
  const blocks: ReactNode[] = []
  let list: string[] = []
  const flush = () => {
    if (list.length) blocks.push(<ul key={`l${blocks.length}`}>{list.map((li, i) => <li key={i}>{inline(li)}</li>)}</ul>)
    list = []
  }
  for (const line of text.split('\n')) {
    const bullet = line.match(/^\s*[-*•]\s+(.*)/)
    if (bullet) list.push(bullet[1])
    else {
      flush()
      if (line.trim()) blocks.push(<p key={`p${blocks.length}`}>{inline(line.replace(/^#+\s*/, ''))}</p>)
    }
  }
  flush()
  return <>{blocks.map((b, i) => <Fragment key={i}>{b}</Fragment>)}</>
}

/* ---------- asking Claude ---------- */

function useAsk() {
  const { teams, alerts } = useLiveTeams()
  const meta = useMeta()
  const biz = useBusiness()
  const zoho = useZoho()
  const now = useRef({ teams, alerts, meta, biz, zoho })
  useLayoutEffect(() => {
    now.current = { teams, alerts, meta, biz, zoho }
  })
  const snap = useRef<{ data: unknown; today: string } | null>(null)

  const ask = async (history: { role: 'user' | 'assistant'; content: string }[], onText: (t: string) => void, signal: AbortSignal) => {
    // the numbers are read once per chat, so every answer in it works from the same figures
    if (!snap.current) snap.current = { data: await dashboardSnapshot(now.current), today: todayLabel() }
    const res = await apiFetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: history, data: snap.current.data, today: snap.current.today }),
      signal,
    })
    const type = res.headers.get('Content-Type') ?? ''
    if (!res.ok || !type.startsWith('text/plain') || !res.body) {
      const body = (await res.json().catch(() => null)) as { error?: string } | null
      throw new Error(body?.error ?? `The server returned ${res.status}.`)
    }
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      onText(value)
    }
  }
  const reset = () => {
    snap.current = null
  }
  return { ask, reset }
}

/* ---------- voice: the browser's own speech recognition, where it has one ---------- */

type Rec = {
  lang: string
  interimResults: boolean
  continuous: boolean
  start(): void
  stop(): void
  abort(): void
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onend: (() => void) | null
  onerror: ((e: { error: string }) => void) | null
}
type RecCtor = new () => Rec
const SpeechRec: RecCtor | undefined =
  typeof window === 'undefined' ? undefined : ((window as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor }).SpeechRecognition ?? (window as unknown as { webkitSpeechRecognition?: RecCtor }).webkitSpeechRecognition)

function useVoice(onFinal: (text: string) => void, onInterim: (text: string) => void) {
  const [listening, setListening] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const rec = useRef<Rec | null>(null)
  const cb = useRef({ onFinal, onInterim })
  useLayoutEffect(() => {
    cb.current = { onFinal, onInterim }
  })
  useEffect(() => {
    return () => {
      rec.current?.abort()
    }
  }, [])

  const start = () => {
    if (!SpeechRec) return
    setError(null)
    const r = new SpeechRec()
    r.lang = 'en-IN'
    r.interimResults = true
    r.continuous = false
    r.onresult = (e) => {
      let text = ''
      let final = false
      for (let i = e.resultIndex; i < e.results.length; i++) {
        text += e.results[i][0].transcript
        final = final || e.results[i].isFinal
      }
      if (final) cb.current.onFinal(text.trim())
      else cb.current.onInterim(text)
    }
    r.onerror = (e) => setError(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'Allow the microphone for this site to speak.' : e.error === 'no-speech' ? 'I didn’t hear anything. Try again.' : 'Voice stopped. Try again or type.')
    r.onend = () => setListening(false)
    rec.current = r
    r.start()
    setListening(true)
  }
  const stop = () => rec.current?.stop()
  return { supported: !!SpeechRec, listening, error, start, stop }
}

/* ---------- the panel ---------- */

export function ChatPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const end = useRef<HTMLDivElement>(null)
  const stopper = useRef<AbortController | null>(null)
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [draft, setDraft] = useState('')
  const [full, setFull] = useState(false)
  const { ask, reset } = useAsk()
  const [hi] = useState(greeting)
  const busy = msgs.some((m) => m.busy)
  const seq = useRef(0)

  const send = (text: string) => {
    const q = text.trim()
    if (!q || busy) return
    const id = (seq.current += 2)
    // earlier answers that failed are left out of what Claude sees
    const history = [...msgs.filter((m) => !m.failed), { id, who: 'you' as const, text: q }]
      .filter((m, i, all) => m.who === 'you' ? all[i + 1]?.who !== 'you' : true)
      .map((m) => ({ role: m.who === 'you' ? ('user' as const) : ('assistant' as const), content: m.text }))
    setMsgs((m) => [...m, { id, who: 'you', text: q }, { id: id + 1, who: 'pulse', text: '', busy: true }])
    setDraft('')
    const ctrl = new AbortController()
    stopper.current = ctrl
    const patch = (f: (m: Msg) => Msg) => setMsgs((all) => all.map((m) => (m.id === id + 1 ? f(m) : m)))
    ask(history, (t) => patch((m) => ({ ...m, text: m.text + t })), ctrl.signal)
      .then(() => patch((m) => ({ ...m, busy: false, text: m.text || 'No answer came back. Try again.', failed: !m.text })))
      .catch((e: unknown) =>
        patch((m) =>
          ctrl.signal.aborted
            ? { ...m, busy: false, text: m.text || 'Stopped.', failed: !m.text }
            : { ...m, busy: false, failed: true, text: e instanceof Error ? e.message : 'Couldn’t reach Claude. Try again.' },
        ),
      )
  }
  const voice = useVoice(send, setDraft)

  const newChat = () => {
    stopper.current?.abort()
    setMsgs([])
    reset()
    input.current?.focus()
  }

  useLayoutEffect(() => {
    const d = box.current
    if (!d) return
    if (open && !d.open) {
      d.showModal()
      input.current?.focus()
    } else if (!open && d.open) d.close()
  }, [open])
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' })
  }, [msgs])

  return (
    <dialog
      ref={box}
      className={`chat ${full ? 'is-full' : ''}`}
      aria-labelledby="chat-h"
      onClose={() => {
        voice.stop()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) box.current?.close() // a press on the backdrop
        if ((e.target as HTMLElement).closest('a[data-chat-link]')) box.current?.close() // a link to a page: show the page
      }}
    >
      <div className="chat-in">
        <header className="chat-head">
          <p id="chat-h" className="chat-title">
            <Sparkles size={16} strokeWidth={2} aria-hidden /> Chat
          </p>
          <div className="chat-tools">
            {msgs.length > 0 && (
              <button type="button" className="chat-x" onClick={newChat} aria-label="New chat" title="New chat">
                <SquarePen size={17} strokeWidth={1.9} aria-hidden />
              </button>
            )}
            <button type="button" className="chat-x" onClick={() => setFull((f) => !f)} aria-pressed={full} aria-label="Full screen" title={full ? 'Exit full screen' : 'Full screen'}>
              {full ? <Minimize2 size={17} strokeWidth={1.9} aria-hidden /> : <Maximize2 size={17} strokeWidth={1.9} aria-hidden />}
            </button>
            <button type="button" className="chat-x" onClick={() => box.current?.close()} aria-label="Close chat" title="Close">
              <X size={18} strokeWidth={1.9} aria-hidden />
            </button>
          </div>
        </header>

        <div className="chat-body">
          <div className="chat-col">
            {msgs.length === 0 ? (
              <div className="chat-hello">
                <span className="chat-mark" aria-hidden>
                  <Sparkles size={22} strokeWidth={1.8} />
                </span>
                <h2>{hi.hello}</h2>
                <p>{hi.line}</p>
                <ul className="chat-suggest" aria-label="Try asking">
                  {SUGGEST.map((s) => (
                    <li key={s}>
                      <button type="button" onClick={() => send(s)}>
                        {s}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <ol className="chat-log" aria-live="polite" aria-busy={busy}>
                {msgs.map((m) => (
                  <li key={m.id} className={`chat-msg is-${m.who} ${m.failed ? 'is-failed' : ''} ${m.who === 'pulse' && m.text.includes('```chart') ? 'has-chart' : ''}`}>
                    <span className="sr-only">{m.who === 'you' ? 'You:' : 'Pulse:'}</span>
                    {m.who === 'you' ? (
                      <p>{m.text}</p>
                    ) : m.busy && !m.text ? (
                      <p className="chat-typing">
                        <span className="sr-only">Pulse is reading the numbers…</span>
                        <i aria-hidden />
                        <i aria-hidden />
                        <i aria-hidden />
                      </p>
                    ) : (
                      <Answer text={m.text} done={!m.busy} />
                    )}
                  </li>
                ))}
              </ol>
            )}
            <div ref={end} />
          </div>
        </div>

        <div className="chat-foot-wrap">
          <form
            className={`chat-form ${voice.listening ? 'is-listening' : ''}`}
            onSubmit={(e) => {
              e.preventDefault()
              send(draft)
            }}
          >
            <label htmlFor="chat-q" className="sr-only">
              Ask Pulse
            </label>
            <textarea
              id="chat-q"
              ref={input}
              rows={1}
              value={draft}
              maxLength={4000}
              placeholder={voice.listening ? 'Listening…' : 'Ask about leads, ads, deals…'}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  send(draft)
                }
              }}
            />
            {voice.supported && (
              <button
                type="button"
                className="chat-mic"
                aria-pressed={voice.listening}
                aria-label={voice.listening ? 'Stop listening' : 'Speak your question'}
                onClick={() => (voice.listening ? voice.stop() : voice.start())}
              >
                <Mic size={18} strokeWidth={1.9} aria-hidden />
              </button>
            )}
            {busy ? (
              <button type="button" className="chat-send" aria-label="Stop the answer" onClick={() => stopper.current?.abort()}>
                <Square size={14} strokeWidth={2.4} fill="currentColor" aria-hidden />
              </button>
            ) : (
              <button type="submit" className="chat-send" aria-label="Send" disabled={!draft.trim()}>
                <ArrowUp size={18} strokeWidth={2.2} aria-hidden />
              </button>
            )}
          </form>
          <p className="chat-foot" role={voice.error ? 'alert' : undefined}>
            {voice.error ?? 'Claude answers from this dashboard’s numbers only. Check key figures on the page.'}
          </p>
        </div>
      </div>
    </dialog>
  )
}
