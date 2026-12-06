/* Marketing: organic engagement on Facebook, Instagram and YouTube, last 30 days.
   A platform that isn't connected says so, and says what to add; nothing is guessed. */
import { useEffect, useState, type CSSProperties } from 'react'
import { Facebook, Instagram, Youtube, type LucideIcon } from 'lucide-react'
import type { SocialPlatform, SocialSummary } from '../api/social'
import { ChartSource } from './shared'
import { DailyBars } from './bizcharts'
import { InShort, StatusIcon } from './ui'
import { Nil } from './bits'
import { count, shortDate } from './meta'
import { apiFetch } from './session'

let cached: SocialSummary | null = null

function useSocial() {
  const [data, setData] = useState<SocialSummary | null>(cached)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (cached) return
    let live = true
    apiFetch('/api/social')
      .then((r) => {
        if (!r.ok) throw new Error(`Server returned ${r.status}`)
        return r.json() as Promise<SocialSummary>
      })
      .then((d) => {
        cached = d
        if (live) setData(d)
      })
      .catch(() => live && setError('Couldn’t reach the social media check.'))
    return () => {
      live = false
    }
  }, [])
  return { data, error }
}

const LOOK: Record<SocialPlatform['key'], { label: string; Icon: LucideIcon; noun: string }> = {
  facebook: { label: 'Facebook', Icon: Facebook, noun: 'reactions, comments and shares' },
  instagram: { label: 'Instagram', Icon: Instagram, noun: 'likes and comments' },
  youtube: { label: 'YouTube', Icon: Youtube, noun: 'likes and comments' },
}

function PlatformCard({ p, days }: { p: SocialPlatform; days: string[] }) {
  const { label, Icon, noun } = LOOK[p.key]
  if (!p.ok)
    return (
      <article className="soc-card is-off" aria-label={`${label}: not connected`}>
        <header className="soc-head">
          <Icon size={18} aria-hidden />
          <h3>{label}</h3>
          <span className="soc-state">
            <StatusIcon level="soon" size={14} /> Not connected
          </span>
        </header>
        <p className="soc-why">{p.error}</p>
        {p.missing && p.missing.length > 0 && (
          <p className="zhint">
            Add {p.missing.map((m, i) => (
              <span key={m}>
                {i ? ' and ' : ''}
                <code>{m}</code>
              </span>
            ))}{' '}
            in Vercel’s Environment Variables, then redeploy.
          </p>
        )}
      </article>
    )
  const per = p.posts30 ? p.engagement30 / p.posts30 : null
  return (
    <article className="soc-card" aria-label={label}>
      <header className="soc-head">
        <Icon size={18} aria-hidden />
        <h3>{label}</h3>
        {p.url ? (
          <a className="soc-name" href={p.url} target="_blank" rel="noreferrer">
            {p.name}
          </a>
        ) : (
          <span className="soc-name">{p.name}</span>
        )}
      </header>
      <dl className="soc-stats">
        <div>
          <dt>{p.key === 'youtube' ? 'Subscribers' : 'Followers'}</dt>
          <dd>{p.followers === null ? <Nil /> : count(p.followers)}</dd>
        </div>
        <div>
          <dt>Posts</dt>
          <dd>{count(p.posts30)}</dd>
        </div>
        <div>
          <dt>Engagement</dt>
          <dd>{count(p.engagement30)}</dd>
        </div>
        <div>
          <dt>{p.key === 'youtube' ? 'Views' : 'Per post'}</dt>
          <dd>{p.key === 'youtube' ? (p.views30 === null ? <Nil /> : count(p.views30)) : per === null ? <Nil /> : count(per)}</dd>
        </div>
      </dl>
      <p className="soc-noun">Engagement = {noun} on posts from the last 30 days</p>
      {p.posts30 > 0 ? (
        <>
          <DailyBars days={days.map((date, i) => ({ date, value: p.daily[i] ?? 0 }))} noun="engagements" />
          {p.top[0] && (
            <p className="soc-top">
              Best post: {p.top[0].url ? (
                <a href={p.top[0].url} target="_blank" rel="noreferrer">
                  {p.top[0].title}
                </a>
              ) : (
                p.top[0].title
              )}{' '}
              <span className="muted">
                · {shortDate(p.top[0].date)} · {count(p.top[0].engagement)}
              </span>
            </p>
          )}
        </>
      ) : (
        <p className="soc-why">Nothing was posted in the last 30 days.</p>
      )}
    </article>
  )
}

export function SocialEngagement() {
  const { data, error } = useSocial()
  const live = data?.platforms.filter((p): p is Extract<SocialPlatform, { ok: true }> => p.ok) ?? []
  const best = [...live].sort((a, b) => b.engagement30 - a.engagement30)[0]
  return (
    <section className="panel" aria-labelledby="soc-h">
      <h2 id="soc-h" className="panel-title">
        Social media engagement
      </h2>
      <p className="muted panel-sub">Facebook Page, Instagram and YouTube · posts from the last 30 days · not paid ads</p>
      {best && best.engagement30 > 0 && (
        <InShort>
          <strong>{LOOK[best.key].label}</strong> drew the most engagement: <strong>{count(best.engagement30)}</strong> from {count(best.posts30)} post{best.posts30 === 1 ? '' : 's'}.
          {live.length < 3 && ` ${3 - live.length} platform${3 - live.length === 1 ? ' is' : 's are'} not connected yet.`}
        </InShort>
      )}
      {error && <p className="soc-why">{error}</p>}
      {!data && !error && <div className="skeleton" aria-hidden />}
      {data && (
        <>
          {/* connected platforms get the full cards; a platform that isn't connected is one slim line, not an empty card */}
          {live.length > 0 && (
            <div className="soc-grid" style={{ "--soc-n": live.length } as CSSProperties}>
              {live.map((p) => (
                <PlatformCard key={p.key} p={p} days={data.days} />
              ))}
            </div>
          )}
          {data.platforms
            .filter((p) => !p.ok)
            .map((p) => (
              <PlatformCard key={p.key} p={p} days={data.days} />
            ))}
        </>
      )}
      <ChartSource from="Meta Graph API and YouTube Data API" detail="Page posts, Instagram media and channel videos" />
    </section>
  )
}
