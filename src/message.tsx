/* Marketing: LinkedIn and X posts are messages first, so they are laid out to be read: the words lead, large when
   there are few of them, and a link, poll or document gets its own small block. A picture is a bonus, not a must. */
import { FileText, Link2 } from 'lucide-react'
import type { Post } from '../api/social'
import { count } from './meta'

const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s)
const PARTS = /(https?:\/\/[^\s]+|(?<![\p{L}\p{N}_/])[#@][\p{L}\p{M}\p{N}_]+)/u

// hashtags, names and links stand out; links can only be pressed where the text isn't itself a button
export function Words({ text, links }: { text: string; links?: boolean }) {
  return (
    <>
      {text.split(PARTS).map((s, i) => {
        if (i % 2 === 0) return s
        if (!s.startsWith('http')) return <b key={i}>{s}</b>
        const seen = cut(s.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''), 34)
        return links ? (
          <a key={i} href={s} target="_blank" rel="noreferrer">
            {seen}
          </a>
        ) : (
          <b key={i}>{seen}</b>
        )
      })}
    </>
  )
}

// few words are set large, like the platforms do with a short post
export const sizeOf = (text: string) => (text.length <= 70 ? 'is-l' : text.length <= 180 ? 'is-m' : 'is-s')

function Poll({ poll }: { poll: NonNullable<NonNullable<Post['card']>['poll']> }) {
  const known = poll.every((o) => o.votes !== null)
  const all = poll.reduce((s, o) => s + (o.votes ?? 0), 0)
  const top = Math.max(...poll.map((o) => o.votes ?? 0))
  return (
    <span className="msg-poll">
      {poll.map((o, i) => {
        const share = known && all ? (o.votes ?? 0) / all : null
        return (
          <span key={i} className={share !== null && o.votes === top ? 'is-top' : undefined}>
            {share !== null && <i style={{ transform: `scaleX(${share})` }} aria-hidden />}
            <span>{o.label}</span>
            {share !== null && <strong>{Math.round(share * 100)}%</strong>}
          </span>
        )
      })}
      {known && (
        <small>
          {count(all)} vote{all === 1 ? '' : 's'}
        </small>
      )}
    </span>
  )
}

/* what came with the words: a poll, a document, a link, or another post */
export function Extra({ p, open }: { p: Post; open?: boolean }) {
  const c = p.card
  if (!c) return null
  const Icon = p.kind === 'document' ? FileText : Link2
  const body = (
    <>
      <i className="msg-chip" aria-hidden>
        <Icon size={18} />
      </i>
      <span>
        {c.title && <strong>{cut(c.title, open ? 200 : 80)}</strong>}
        {c.site && <small>{c.site}</small>}
      </span>
    </>
  )
  return (
    <>
      {c.poll && c.title && <span className="msg-q">{c.title}</span>}
      {c.poll && <Poll poll={c.poll} />}
      {!c.poll && (c.title || c.site) && (open && c.link ? <a className="msg-link" href={c.link} target="_blank" rel="noreferrer">{body}</a> : <span className="msg-link">{body}</span>)}
      {c.shared && <span className="msg-shared">Shared another post</span>}
    </>
  )
}
