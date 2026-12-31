/* Chat: ask the dashboard a question by typing or by voice, answered by Claude (api/chat.ts).
   Claude sees only what the dashboard has loaded (src/chatdata.ts) and is told to answer only about it
   (api/_chat-prompt.ts). Answers stream in as they are written. */
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowUp, Maximize2, MessageCircle, Mic, Minimize2, Square, SquarePen, X } from 'lucide-react'
import { DOCK, closeAssistant, useAssistant, useMedia } from './assistant'
import { useGoogle } from './google'
import { useMeta } from './meta'
import { useLiveTeams, type Route } from './shared'
import { useBusiness } from './business'
import { tooOld } from './live'
import { useZoho } from './zoho'
import { apiFetch } from './session'
import { dashboardSnapshot, todayLabel } from './chatdata'
import { ChartPending, ChatChart } from './chatchart'
import { readChart } from './chatspec'
import { suggestFor } from './suggest'

type Msg = { id: number; who: 'you' | 'pulse'; text: string; busy?: boolean; failed?: boolean }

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
  const google = useGoogle()
  const now = useRef({ teams, alerts, meta, google, biz, zoho })
  useLayoutEffect(() => {
    now.current = { teams, alerts, meta, google, biz, zoho }
  })
  const snap = useRef<{ data: unknown; today: string; at: number } | null>(null)

  const ask = async (history: { role: 'user' | 'assistant'; content: string }[], onText: (t: string) => void, signal: AbortSignal) => {
    // answers in one chat work from the same figures, until those figures are 30 minutes old
    if (!snap.current || tooOld(snap.current.at)) {
      const read = [now.current.zoho, now.current.biz, now.current.meta, now.current.google].map((s) => s.checkedAt ?? Date.now())
      snap.current = { data: await dashboardSnapshot(now.current), today: todayLabel(), at: Math.min(...read) }
    }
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

/* ---------- the panel ----------
   One <dialog>, two ways to stand. On a wide window it docks at the right edge and the page makes room, so
   the numbers stay readable and usable beside the conversation. Narrower, or full screen, it is modal.
   Moving between the two keeps the conversation: it is the same element. */

export function ChatPanel({ route, full, setFull }: { route: Route; full: boolean; setFull: (f: boolean) => void }) {
  const { open, calm, ask: handed } = useAssistant()
  const docked = useMedia(DOCK) && !full
  const box = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const log = useRef<HTMLDivElement>(null)
  const stopper = useRef<AbortController | null>(null)
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [draft, setDraft] = useState('')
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
    if (d.open) d.close() // stand up again the other way
    if (!open) return
    if (docked) d.show()
    else d.showModal()
    input.current?.focus()
  }, [open, docked])

  // a question handed over by the page is sent once; while an answer is still coming it waits in the box
  const taken = useRef(0)
  useEffect(() => {
    if (!handed || handed.n === taken.current) return
    taken.current = handed.n
    // oxlint-disable-next-line react-hooks/exhaustive-deps
    if (busy) setDraft(handed.q)
    else send(handed.q)
  })

  const close = () => {
    voice.stop()
    closeAssistant()
    setFull(false)
    // a docked panel is not modal, so the browser does not hand the focus back by itself
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) document.getElementById('ask-pulse')?.focus()
    })
  }
  useEffect(() => {
    // only the conversation scrolls: scrollIntoView would move the page behind a docked panel too
    const el = log.current
    if (el) el.scrollTop = msgs.length ? el.scrollHeight : 0
  }, [msgs])

  return (
    <dialog
      ref={box}
      id="assistant"
      className={`chat ${docked ? 'is-docked' : ''} ${full ? 'is-full' : ''}`}
      data-calm={calm || undefined}
      aria-labelledby="chat-h"
      onClose={() => {
        if (open && !box.current?.open) close() // closed by the browser (Esc, a phone's Back)
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        e.stopPropagation() // Esc here closes the assistant; it must not also leave the page
        if (docked) close()
      }}
      onClick={(e) => {
        if (docked) return // the page beside it already shows whatever a link opens
        if (e.target === e.currentTarget) close() // a press on the backdrop
        if ((e.target as HTMLElement).closest('a[data-chat-link]')) close() // a link to a page: show the page
      }}
    >
      <div className="chat-in">
        <header className="chat-head">
          <p id="chat-h" className="chat-title">
            <MessageCircle size={17} strokeWidth={1.9} aria-hidden /> Ask Pulse
          </p>
          <div className="chat-tools">
            {msgs.length > 0 && (
              <button type="button" className="chat-x" onClick={newChat} aria-label="New chat" title="New chat">
                <SquarePen size={17} strokeWidth={1.9} aria-hidden />
              </button>
            )}
            <button type="button" className="chat-x" onClick={() => setFull(!full)} aria-pressed={full} aria-label="Full screen" title={full ? 'Exit full screen' : 'Full screen'}>
              {full ? <Minimize2 size={17} strokeWidth={1.9} aria-hidden /> : <Maximize2 size={17} strokeWidth={1.9} aria-hidden />}
            </button>
            <button type="button" className="chat-x" onClick={close} aria-label="Close Ask Pulse" title="Close">
              <X size={18} strokeWidth={1.9} aria-hidden />
            </button>
          </div>
        </header>

        <div className="chat-body" ref={log}>
          <div className="chat-col">
            {msgs.length === 0 ? (
              <div className="chat-hello">
                <img className="chat-mark" src="/konu-mark.png" alt="" width={56} height={56} />
                <h2>{hi.hello}</h2>
                <p>{hi.line}</p>
                <ul className="chat-suggest" aria-label="Try asking">
                  {suggestFor(route).map((s) => (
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
