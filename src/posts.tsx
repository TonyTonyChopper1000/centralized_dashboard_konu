/* Marketing: every post on Instagram, YouTube, Facebook, LinkedIn and X, laid out the way Instagram does it: a grid of pictures,
   each with its own counts, and a press opens the post with everything known about it.
   Kept light: one platform is read at a time, 25 to 48 posts a time, pictures load as they are scrolled to, and reach,
   saves and shares are asked for only when a post is opened. */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { Award, Bookmark, ChevronLeft, ChevronRight, ExternalLink, Eye, Facebook, Heart, Images, Instagram, Linkedin, MessageCircle, Play, Radio, Send, Twitter, X, Youtube, type LucideIcon } from 'lucide-react'
import type { PlatformKey, Post, PostInsights, PostsPage } from '../api/social'
import { ChartSource } from './shared'
import { InShort, LastRead } from './ui'
import { createLive, readLive, tooOld } from './live'
import { count, shortDate } from './meta'
import { Extra, sizeOf, Words } from './message'

export type Platform = PlatformKey
export const NAME: Record<Platform, string> = { instagram: 'Instagram', youtube: 'YouTube', facebook: 'Facebook', linkedin: 'LinkedIn', x: 'X' }
const ICON: Record<Platform, LucideIcon> = { instagram: Instagram, youtube: Youtube, facebook: Facebook, linkedin: Linkedin, x: Twitter }
const ORDER: Platform[] = ['instagram', 'youtube', 'facebook', 'linkedin', 'x']
const API: Record<Platform, string> = { instagram: 'Meta Graph API', facebook: 'Meta Graph API', youtube: 'YouTube Data API', linkedin: 'LinkedIn API', x: 'X API' }
export const sourcesOf = (list: Platform[]) => new Intl.ListFormat('en-GB').format([...new Set(ORDER.filter((p) => list.includes(p)).map((p) => API[p]))]) || 'Not connected yet'
// these say how often every post was seen; Instagram only says it for one post at a time
const SEEN: Partial<Record<Platform, string>> = { youtube: 'Views', x: 'Views', linkedin: 'Impressions' }
const SHARED: Partial<Record<Platform, string>> = { facebook: 'Shares', x: 'Reposts', linkedin: 'Reposts' }
const pathOf = (p: Platform) => `/api/social?posts=${p}`
const source = (p: Platform) => createLive<PostsPage, object>({ path: pathOf(p), name: NAME[p], poll: 10 * 60_000, empty: {}, onRead: () => ({}) })
const LIVE = { instagram: source('instagram'), youtube: source('youtube'), facebook: source('facebook'), linkedin: source('linkedin'), x: source('x') }

export const KIND: Record<Post['kind'], string> = { photo: 'Photo', video: 'Video', reel: 'Reel', album: 'Album', text: 'Text post', article: 'Article', poll: 'Poll', document: 'Document' }
type Sort = 'new' | 'engaged' | 'viewed'
const SORT: Record<Sort, string> = { new: 'Newest', engaged: 'Most engagement', viewed: 'Most views' }

export const engagement = (p: Post) => (p.likes ?? 0) + (p.comments ?? 0) + (p.shares ?? 0)
const small = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 })
const clock = (s: number) => `${s >= 3600 ? `${Math.floor(s / 3600)}:` : ''}${s >= 3600 ? String(Math.floor((s % 3600) / 60)).padStart(2, '0') : Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
const day = (iso: string) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(new Date(iso))
export const timeOf = (iso: string) => new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }).format(new Date(iso))
export const titleOf = (p: Post) => p.text.split('\n')[0].trim() || p.card?.title || `${KIND[p.kind]} without a caption`

export function Posts({ connected }: { connected: Platform[] }) {
  const tabs = ORDER.filter((p) => connected.includes(p))
  const [picked, setPicked] = useState<Platform | null>(null)
  const now = picked && tabs.includes(picked) ? picked : tabs[0]
  if (!now) return null
  return (
    <section className="panel" aria-labelledby="posts-h">
      <div className="panel-head posts-head">
        <div>
          <h2 id="posts-h" className="panel-title">
            Every post
          </h2>
          <p className="muted panel-sub">Each post with its own engagement, all the way back. Press one to open it.</p>
        </div>
        <div className={`seg seg-sm${tabs.length > 3 ? ' is-many' : ''}`} role="radiogroup" aria-label="Platform">
          {tabs.map((p) => {
            const Icon = ICON[p]
            return (
              <button key={p} role="radio" aria-checked={p === now} className="seg-btn pl-tab" data-pl={p} aria-label={NAME[p]} title={NAME[p]} onClick={() => setPicked(p)}>
                <Icon size={15} aria-hidden /> <span>{NAME[p]}</span>
              </button>
            )
          })}
        </div>
      </div>
      <Feed key={now} platform={now} />
      <ChartSource from={API[now]} detail={`${NAME[now]} posts, newest first`} />
    </section>
  )
}

const STEP = 12

function Feed({ platform }: { platform: Platform }) {
  const { data, error, checkedAt } = LIVE[platform].useLive()
  const [sort, setSort] = useState<Sort>('new')
  const [show, setShow] = useState(STEP)
  const [openId, setOpenId] = useState<string | null>(null)
  // posts further back; they belong to one read of the newest page and go when that page moves on or they get old
  const [older, setOlder] = useState<{ after: string; at: number; posts: Post[]; next: string | null } | null>(null)
  const [more, setMore] = useState<{ busy: boolean; error: string | null }>({ busy: false, error: null })

  if (!data)
    return error ? (
      <p className="soc-why" role="status">
        Could not read the posts: {error.replace(/\.+$/, '')}. <LastRead at={checkedAt} every={10} />
      </p>
    ) : (
      <div className="skeleton" aria-hidden />
    )

  const back = older && older.after === data.next && !tooOld(older.at) ? older : null
  const seen = new Set(data.posts.map((p) => p.id))
  const all = [...data.posts, ...(back?.posts ?? []).filter((p) => !seen.has(p.id))]
  const next = back ? back.next : data.next
  const by: Record<Sort, (a: Post, b: Post) => number> = {
    new: (a, b) => b.date.localeCompare(a.date),
    engaged: (a, b) => engagement(b) - engagement(a),
    viewed: (a, b) => (b.views ?? 0) - (a.views ?? 0),
  }
  const list = [...all].sort(by[sort])
  const shown = list.slice(0, show)
  const best = [...all].sort(by.engaged)[0]
  const at = openId ? list.findIndex((p) => p.id === openId) : -1

  const showMore = async () => {
    if (show < list.length || !next) return setShow((n) => n + STEP * 2)
    setMore({ busy: true, error: null })
    try {
      const page = await readLive<PostsPage>(`${pathOf(platform)}&after=${encodeURIComponent(next)}`, NAME[platform])
      setOlder({ after: data.next!, at: back?.at ?? Date.now(), posts: [...(back?.posts ?? []), ...page.posts], next: page.next })
      setShow((n) => n + STEP * 2)
      setMore({ busy: false, error: null })
    } catch (e) {
      setMore({ busy: false, error: e instanceof Error ? e.message : 'Try again' })
    }
  }

  if (!all.length) return <p className="empty muted">Nothing has been posted on {NAME[platform]} yet.</p>
  return (
    <>
      {best && engagement(best) > 0 && (
        <InShort>
          Of the newest {count(all.length)} posts, <strong>“{cut(titleOf(best), 70)}”</strong> ({shortDate(best.date)}) drew the most engagement: <strong>{count(engagement(best))}</strong>.
        </InShort>
      )}
      {error && (
        <p className="soc-why" role="status">
          The last check failed. <LastRead at={checkedAt} every={10} />
        </p>
      )}
      <div className="posts-bar">
        <div className="seg seg-sm" role="radiogroup" aria-label="Order">
          {(SEEN[platform] ? (['new', 'engaged', 'viewed'] as Sort[]) : (['new', 'engaged'] as Sort[])).map((k) => (
            <button key={k} role="radio" aria-checked={sort === k} className="seg-btn" onClick={() => setSort(k)}>
              {SORT[k]}
            </button>
          ))}
        </div>
        {sort !== 'new' && next && <span className="muted posts-of">Among the newest {count(all.length)}; load more to widen it</span>}
      </div>
      <ul className={`posts is-${platform}${WORDY.includes(platform) ? ' is-wordy' : ''}`} data-pl={platform}>
        {shown.map((p) => (
          <li key={p.id}>
            {WORDY.includes(platform) ? (
              <Message p={p} platform={platform} top={p === best && engagement(p) > 0 && all.length > 4} onOpen={() => setOpenId(p.id)} />
            ) : (
              <Tile p={p} platform={platform} onOpen={() => setOpenId(p.id)} />
            )}
          </li>
        ))}
      </ul>
      <div className="posts-more">
        <span className="muted" aria-live="polite">
          {more.error ? `Could not load older posts: ${more.error}` : `Showing ${count(shown.length)} of ${next ? 'the newest ' : ''}${count(list.length)}`}
        </span>
        {(show < list.length || next) && (
          <button className="btn-quiet" onClick={() => void showMore()} disabled={more.busy} aria-busy={more.busy}>
            {more.busy ? 'Loading' : show < list.length ? 'Show more' : 'Load older posts'}
          </button>
        )}
      </div>
      {at >= 0 && <Viewer key={list[at].id} p={list[at]} platform={platform} usual={usual(all)} onClose={() => setOpenId(null)} go={{ prev: list[at - 1]?.id, next: list[at + 1]?.id, to: setOpenId }} />}
    </>
  )
}

const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s)
// the middle post of those loaded: one viral post doesn't move it
export const usual = (posts: Post[]) => {
  const x = posts.map(engagement).sort((a, b) => a - b)
  return posts.length >= 5 ? x[Math.floor(x.length / 2)] : null
}

// on these the words are the post, with or without a picture
const WORDY: Platform[] = ['linkedin', 'x']

type Stat = { k: string; Icon: LucideIcon; n: number | null; label: string }
export const statsOf = (p: Post, platform: Platform): Stat[] => [
  ...(SEEN[platform] ? [{ k: 'views', Icon: Eye, n: p.views, label: SEEN[platform]! }] : []),
  { k: 'likes', Icon: Heart, n: p.likes, label: platform === 'facebook' || platform === 'linkedin' ? 'Reactions' : 'Likes' },
  { k: 'comments', Icon: MessageCircle, n: p.comments, label: platform === 'x' ? 'Replies' : 'Comments' },
  ...(SHARED[platform] ? [{ k: 'shares', Icon: Send, n: p.shares, label: SHARED[platform]! }] : []),
]

export function Picture({ p, eager }: { p: Post; eager?: boolean }) {
  const [broken, setBroken] = useState(false)
  if (!p.image || broken) return <span className="post-words">{cut(p.text, 140) || KIND[p.kind]}</span>
  return <img src={p.image} alt="" loading={eager ? 'eager' : 'lazy'} decoding="async" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
}

function Tile({ p, platform, onOpen }: { p: Post; platform: Platform; onOpen: () => void }) {
  const stats = statsOf(p, platform)
  const Mark = p.kind === 'album' ? Images : p.kind === 'reel' || p.kind === 'video' ? Play : null
  const said = stats.filter((s) => s.n !== null).map((s) => `${count(s.n!)} ${s.label.toLowerCase()}`)
  return (
    <button type="button" className="post" onClick={onOpen} aria-haspopup="dialog" aria-label={`${cut(titleOf(p), 90)}. ${KIND[p.kind]}, ${day(p.date)}. ${said.join(', ')}`}>
      <span className="post-pic">
        <Picture p={p} />
        {p.seconds ? <span className="post-tag">{clock(p.seconds)}</span> : Mark && <span className="post-tag is-icon"><Mark size={14} aria-hidden /></span>}
      </span>
      {platform === 'youtube' && <span className="post-title">{titleOf(p)}</span>}
      <span className="post-stats">
        {stats.map(({ k, Icon, n }) => (
          <span key={k}>
            <Icon size={14} aria-hidden /> {n === null ? '—' : small.format(n)}
          </span>
        ))}
      </span>
      <span className="post-date">{day(p.date)}</span>
    </button>
  )
}

function Message({ p, platform, top, onOpen }: { p: Post; platform: Platform; top: boolean; onOpen: () => void }) {
  const [broken, setBroken] = useState(false)
  const stats = statsOf(p, platform)
  const Mark = ICON[platform]
  const pic = p.image && !broken ? p.image : null
  const alone = !pic && !p.card?.title && !p.card?.poll // nothing but words: they get the whole card
  const said = stats.filter((s) => s.n !== null).map((s) => `${count(s.n!)} ${s.label.toLowerCase()}`)
  return (
    <button type="button" className={`msg${pic ? ' has-pic' : ''}${alone ? ' is-alone' : ''}`} onClick={onOpen} aria-haspopup="dialog" aria-label={`${cut(titleOf(p), 90)}. ${KIND[p.kind]}, ${day(p.date)}.${top ? ' Most engagement.' : ''} ${said.join(', ')}`}>
      <span className="msg-top">
        <Mark size={16} aria-hidden />
        <span>
          {p.kind === 'text' ? '' : `${KIND[p.kind]} · `}
          {day(p.date)}
        </span>
        {top && (
          <span className="msg-best">
            <Award size={13} aria-hidden /> Most engagement
          </span>
        )}
      </span>
      {(p.text || !p.card) && (
        <span className={alone ? 'msg-say' : undefined}>
          <span className={`msg-words ${alone ? sizeOf(p.text) : 'is-s'}`}>{p.text ? <Words text={p.text} /> : `${KIND[p.kind]} without words`}</span>
        </span>
      )}
      {pic && (
        <span className="msg-pic">
          <img src={pic} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
          {p.kind === 'album' ? <span className="post-tag is-icon"><Images size={14} aria-hidden /></span> : p.kind === 'video' ? <span className="post-tag is-icon"><Play size={14} aria-hidden /></span> : null}
        </span>
      )}
      <Extra p={p} />
      <span className="post-stats">
        {stats.map(({ k, Icon, n }) => (
          <span key={k}>
            <Icon size={14} aria-hidden /> {n === null ? '—' : small.format(n)}
          </span>
        ))}
      </span>
    </button>
  )
}

/* ---------- one post, opened ---------- */

const insights = new Map<string, { at: number; data: Extract<PostInsights, { ok: true }> }>()

function useInsights(p: Post, platform: Platform) {
  const kept = insights.get(p.id)
  const [state, setState] = useState<{ data: Extract<PostInsights, { ok: true }> | null; error: string | null }>({ data: kept && !tooOld(kept.at) ? kept.data : null, error: null })
  const need = platform === 'instagram' && !state.data
  useEffect(() => {
    if (!need) return
    let here = true
    readLive<PostInsights>(`/api/social?insights=${encodeURIComponent(p.id)}`, 'Instagram')
      .then((data) => {
        insights.set(p.id, { at: Date.now(), data })
        if (here) setState({ data, error: null })
      })
      .catch((e: Error) => here && setState({ data: null, error: e.message }))
    return () => {
      here = false
    }
  }, [need, p.id])
  return state
}

function Media({ p, platform }: { p: Post; platform: Platform }) {
  const [i, setI] = useState(0)
  const [play, setPlay] = useState(false)
  if (platform === 'youtube')
    return play ? (
      <iframe className="pv-yt" src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(p.id)}?autoplay=1`} title={titleOf(p)} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen />
    ) : (
      <button type="button" className="pv-play" onClick={() => setPlay(true)} aria-label="Play the video">
        <Picture p={p} eager />
        <span className="pv-play-mark" aria-hidden>
          <Play size={24} fill="currentColor" />
        </span>
      </button>
    )
  const m = p.media[i]
  return (
    <>
      {!m ? <Picture p={p} eager /> : m.type === 'video' ? <video key={m.url} src={m.url} poster={p.image ?? undefined} controls playsInline preload="metadata" /> : <Picture key={m.url} p={{ ...p, image: m.url }} eager />}
      {p.media.length > 1 && (
        <div className="pv-album">
          <button type="button" onClick={() => setI((n) => n - 1)} disabled={i === 0} aria-label="Previous picture">
            <ChevronLeft size={18} aria-hidden />
          </button>
          <span aria-live="polite">
            {i + 1} of {p.media.length}
          </span>
          <button type="button" onClick={() => setI((n) => n + 1)} disabled={i === p.media.length - 1} aria-label="Next picture">
            <ChevronRight size={18} aria-hidden />
          </button>
        </div>
      )}
    </>
  )
}

export function Viewer({ p, platform, usual, onClose, go }: { p: Post; platform: Platform; usual: number | null; onClose: () => void; go: { prev?: string; next?: string; to: (id: string) => void } }) {
  const box = useRef<HTMLDialogElement>(null)
  const extra = useInsights(p, platform)
  useLayoutEffect(() => {
    const el = box.current
    const from = document.activeElement
    el?.showModal()
    return () => {
      el?.close()
      if (from instanceof HTMLElement && from.isConnected) from.focus({ preventScroll: true })
    }
  }, [])
  const eng = engagement(p)
  const Mark = ICON[platform]
  // no picture to show: the message itself takes the big side, and isn't repeated beside it
  const wordy = WORDY.includes(platform) && !p.media.length && !p.image
  const ig = platform === 'instagram'
  const wait = ig && !extra.data && !extra.error
  const stats: Stat[] = [
    ...statsOf(p, platform),
    ...(ig && !extra.error
      ? [
          { k: 'reach', Icon: Radio, n: extra.data?.reach ?? null, label: 'People reached' },
          { k: 'views', Icon: Eye, n: extra.data?.views ?? null, label: 'Views' },
          { k: 'saves', Icon: Bookmark, n: extra.data?.saves ?? null, label: 'Saves' },
          { k: 'shares', Icon: Send, n: extra.data?.shares ?? null, label: 'Shares' },
        ]
      : []),
  ]
  const late = ['reach', 'views', 'saves', 'shares']
  const times = usual && eng ? eng / usual : null
  return (
    <dialog
      ref={box}
      className={`pv${wordy ? ' is-wordy' : ''}`}
      aria-labelledby="pv-h"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') e.stopPropagation() // Esc closes the post; it must not also leave the page
        if ((e.target as HTMLElement).tagName === 'VIDEO') return // arrows seek there
        const to = e.key === 'ArrowLeft' ? go.prev : e.key === 'ArrowRight' ? go.next : undefined
        if (to) go.to(to)
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="pv-in">
        {wordy ? (
          <div className="pv-msg" data-pl={platform} tabIndex={0} role="group" aria-label="The post">
            {(p.text || !p.card) && <p className={`msg-words ${sizeOf(p.text)}`}>{p.text ? <Words text={p.text} links /> : `${KIND[p.kind]} without words`}</p>}
            <Extra p={p} open />
          </div>
        ) : (
          <div className={`pv-media is-${platform}`}>
            <Media p={p} platform={platform} />
          </div>
        )}
        <div className="pv-side">
          <header className="pv-head">
            <h3 id="pv-h" data-pl={platform}>
              <Mark size={18} aria-hidden />
              {NAME[platform]} {KIND[p.kind].toLowerCase()}
            </h3>
            <button type="button" className="pv-btn" onClick={() => go.prev && go.to(go.prev)} disabled={!go.prev} aria-label="Previous post">
              <ChevronLeft size={18} aria-hidden />
            </button>
            <button type="button" className="pv-btn" onClick={() => go.next && go.to(go.next)} disabled={!go.next} aria-label="Next post">
              <ChevronRight size={18} aria-hidden />
            </button>
            <button type="button" className="pv-btn" onClick={onClose} aria-label="Close" autoFocus>
              <X size={18} aria-hidden />
            </button>
          </header>
          <p className="pv-lead">
            <strong>{count(eng)}</strong> engagement{eng === 1 ? '' : 's'}
            <span className="muted">
              {' '}
              · {day(p.date)}, {timeOf(p.date)}
              {times !== null && ` · ${times >= 1.5 ? `${times.toFixed(1)} times the usual post` : times <= 0.67 ? 'below the usual post' : 'about the usual post'}`}
            </span>
          </p>
          <dl className="pv-stats" style={{ '--n': stats.length > 4 ? 3 : stats.length } as CSSProperties}>
            {stats.map(({ k, Icon, n, label }) => (
              <div key={k}>
                <dt>
                  <Icon size={14} aria-hidden /> {label}
                </dt>
                <dd>{n !== null ? count(n) : wait && late.includes(k) ? <span className="muted">…</span> : <span className="muted" title="Not given by the platform">—</span>}</dd>
              </div>
            ))}
          </dl>
          {extra.error && <p className="soc-why">Reach, saves and shares couldn’t be read. The Meta token may need the instagram_manage_insights permission. Instagram said: {extra.error}</p>}
          {!wordy && (
            <div className="pv-text" tabIndex={0} data-pl={platform}>
              {p.text ? <Words text={p.text} links /> : <span className="muted">No caption</span>}
              <Extra p={p} open />
            </div>
          )}
          {p.url && (
            <a className="btn-quiet pv-out" href={p.url} target="_blank" rel="noreferrer">
              <ExternalLink size={15} aria-hidden /> Open on {NAME[platform]}
            </a>
          )}
        </div>
      </div>
    </dialog>
  )
}
