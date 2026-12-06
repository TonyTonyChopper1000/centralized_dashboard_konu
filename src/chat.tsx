/* Chat: ask the dashboard a question by typing or by voice.
   There is no AI model behind it yet. Answers come only from the numbers already on these pages
   (the same hooks and the same fields), and anything else gets an honest "I can't answer that yet". */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowUp, Mic, Sparkles, X } from 'lucide-react'
import type { Status } from './data'
import { leadCost, rupees, useMeta } from './meta'
import { STATUS_WORD, formatInr, href, inr, useLiveTeams } from './shared'
import { useBusiness } from './business'

type Msg = { id: number; who: 'you' | 'pulse'; text: string; link?: { to: string; label: string } }

const SUGGEST = ['What needs attention?', 'How many leads from ads?', 'Follow-ups overdue?', 'Closed deals so far']

/* ---------- the greeting: by the clock in India, like the Today page ---------- */

function greeting(now = new Date()) {
  const hour = Number(new Intl.DateTimeFormat('en-IN', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Kolkata' }).format(now))
  if (hour < 5) return { hello: 'Up late', line: 'The numbers kept going while you slept. What would you like to look at?' }
  if (hour < 12) return { hello: 'Good morning', line: 'Coffee and the numbers. What would you like to know first?' }
  if (hour < 17) return { hello: 'Good afternoon', line: 'How is the day going? Ask me about leads, ads, deals or alerts.' }
  if (hour < 21) return { hello: 'Good evening', line: 'Winding down? Here is what I can tell you about today.' }
  return { hello: 'Good evening', line: 'Still at it. Ask me anything the dashboard shows.' }
}

/* ---------- answers, from the dashboard's own numbers ---------- */

function useAnswer() {
  const { teams, alerts } = useLiveTeams()
  const meta = useMeta()
  const biz = useBusiness()
  return (q: string): Omit<Msg, 'id' | 'who'> => {
    const s = q.toLowerCase()
    const m = meta.data
    const b = biz.data
    const metaWait = meta.error ? 'I could not reach Meta Ads just now.' : 'Meta Ads is still loading; ask me again in a moment.'
    const bizWait = biz.error ? 'I could not reach the team sheets just now.' : 'The team sheets are still loading; ask me again in a moment.'
    const has = (...w: string[]) => w.some((x) => s.includes(x))

    if (/^(hi|hey|hello|namaste|yo)\b/.test(s)) return { text: 'Hello! Ask me about leads, ad spend, follow-ups, deals or what needs attention.' }
    if (has('thank')) return { text: 'Any time.' }

    if (has('attention', 'alert', 'urgent', 'problem', 'issue', 'wrong', 'risk')) {
      if (!alerts.length) return { text: 'Nothing needs attention right now.', link: { to: href.home, label: 'Open Today' } }
      const top = [...alerts].sort((a, c) => (a.level === 'bad' ? 0 : 1) - (c.level === 'bad' ? 0 : 1)).slice(0, 3)
      const act = alerts.filter((a) => a.level === 'bad').length
      return {
        text: `${alerts.length} open alert${alerts.length === 1 ? '' : 's'}, ${act} marked Act now. The top ${top.length}:\n${top.map((a) => `• ${a.level === 'bad' ? 'Act now' : 'Watch'}: ${a.text}`).join('\n')}`,
        link: { to: href.home, label: 'See them all on Today' },
      }
    }
    if (has('follow')) {
      if (!b) return { text: bizWait }
      const n = b.sales.leads.followUps.overdue
      return { text: n ? `${inr.format(n)} follow-up${n === 1 ? ' is' : 's are'} overdue.` : 'No follow-ups are overdue.', link: { to: href.team('sales'), label: 'Open Sales' } }
    }
    if (has('cost per lead', 'cpl', 'per lead')) {
      if (!m) return { text: metaWait }
      const now = leadCost(m.thisMonth)
      const before = leadCost(m.lastMonth)
      return {
        text: now ? `Cost per lead this month is ${rupees(now)}${before ? `, against ${rupees(before)} last month` : ''}.` : 'No business leads from ads yet this month, so there is no cost per lead.',
        link: { to: href.team('marketing'), label: 'Open Marketing' },
      }
    }
    if (has('spend', 'spent', 'budget')) {
      if (!m) return { text: metaWait }
      return { text: `Meta Ads spend this month is ${rupees(m.thisMonth.spend)}; last month it was ${rupees(m.lastMonth.spend)}.`, link: { to: href.team('marketing'), label: 'Open Marketing' } }
    }
    if (has('deal', 'closed', 'closure', 'commission', 'revenue', 'money')) {
      if (!b) return { text: bizWait }
      const c = b.finance.closures
      return {
        text: `${inr.format(c.deals)} closed deal${c.deals === 1 ? '' : 's'} worth ${formatInr(c.dealValue)}. Konu's commission is ${formatInr(c.commission)}, of which ${formatInr(c.received)} is received.`,
        link: { to: href.team('finance'), label: 'Open Finance' },
      }
    }
    if (has('lead', 'enquir', 'campaign', 'ads', ' ad ')) {
      const parts: string[] = []
      if (m) parts.push(`${inr.format(m.thisMonth.leads)} business lead${m.thisMonth.leads === 1 ? '' : 's'} from ads this month (last month ${inr.format(m.lastMonth.leads)})`)
      if (b) parts.push(`${inr.format(b.sales.pipeline.total)} active leads in the sales sheet`)
      if (!parts.length) return { text: metaWait }
      return { text: `${parts.join(', and ')}.`, link: { to: href.team(m ? 'marketing' : 'sales'), label: m ? 'Open Marketing' : 'Open Sales' } }
    }
    if (has('status', 'summary', 'overview', 'today', 'how are we', 'how is', 'team')) {
      const n = (st: Status) => teams.filter((t) => t.status === st).length
      const worst = teams.filter((t) => t.status === 'bad').map((t) => t.name)
      return {
        text: `${n('bad')} team${n('bad') === 1 ? '' : 's'} ${STATUS_WORD.bad}, ${n('warn')} ${STATUS_WORD.warn}, ${n('ok')} ${STATUS_WORD.ok}.${worst.length ? ` Act now: ${worst.join(', ')}.` : ''}`,
        link: { to: href.home, label: 'Open Today' },
      }
    }
    return { text: 'I can’t answer that yet. For now I know what this dashboard shows: alerts, leads from ads, ad spend, cost per lead, follow-ups and closed deals.' }
  }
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
  cb.current = { onFinal, onInterim }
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
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [draft, setDraft] = useState('')
  const answer = useAnswer()
  const [hi] = useState(greeting)

  const send = (text: string) => {
    const q = text.trim()
    if (!q) return
    const id = Date.now()
    setMsgs((m) => [...m, { id, who: 'you', text: q }, { id: id + 1, who: 'pulse', ...answer(q) }])
    setDraft('')
  }
  const voice = useVoice(send, setDraft)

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
      className="chat"
      aria-labelledby="chat-h"
      onClose={() => {
        voice.stop()
        onClose()
      }}
      onClick={(e) => e.target === e.currentTarget && box.current?.close()} // a press on the backdrop
    >
      <div className="chat-in">
        <header className="chat-head">
          <p id="chat-h" className="chat-title">
            <Sparkles size={16} strokeWidth={2} aria-hidden /> Chat
          </p>
          <button type="button" className="chat-x" onClick={() => box.current?.close()} aria-label="Close chat">
            <X size={18} strokeWidth={1.9} aria-hidden />
          </button>
        </header>

        <div className="chat-body" aria-live="polite">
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
            <ol className="chat-log">
              {msgs.map((m) => (
                <li key={m.id} className={`chat-msg is-${m.who}`}>
                  <span className="sr-only">{m.who === 'you' ? 'You:' : 'Pulse:'}</span>
                  <p>{m.text}</p>
                  {m.link && (
                    <a href={m.link.to} onClick={() => box.current?.close()}>
                      {m.link.label}
                    </a>
                  )}
                </li>
              ))}
            </ol>
          )}
          <div ref={end} />
        </div>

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
          <button type="submit" className="chat-send" aria-label="Send" disabled={!draft.trim()}>
            <ArrowUp size={18} strokeWidth={2.2} aria-hidden />
          </button>
        </form>
        <p className="chat-foot" role={voice.error ? 'alert' : undefined}>
          {voice.error ?? (voice.supported ? 'Type or press the mic to speak. Answers come from this dashboard’s numbers.' : 'Answers come from this dashboard’s numbers. Voice needs Chrome, Edge or Safari.')}
        </p>
      </div>
    </dialog>
  )
}
