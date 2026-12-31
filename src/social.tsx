/* Marketing: organic engagement on Facebook, Instagram, YouTube, LinkedIn and X, last 30 days.
   A platform that isn't connected says so, and says what to add; nothing is guessed. */
import type { CSSProperties } from 'react'
import { Facebook, Instagram, Linkedin, Twitter, Youtube, type LucideIcon } from 'lucide-react'
import type { SocialPlatform, SocialSummary } from '../api/social'
import { ChartSource } from './shared'
import { DailyBars } from './bizcharts'
import { InShort, LastRead, StatusIcon } from './ui'
import { Nil } from './bits'
import { count, shortDate } from './meta'
import { createLive } from './live'
import { Posts, sourcesOf } from './posts'
import { ContentCalendar } from './calendar'

const social = createLive<SocialSummary, object>({ path: '/api/social', name: 'the social media check', poll: 10 * 60_000, empty: {}, onRead: () => ({}) })
const useSocial = social.useLive
export const refreshSocial = social.refresh

const LOOK: Record<SocialPlatform['key'], { label: string; Icon: LucideIcon; noun: string }> = {
  facebook: { label: 'Facebook', Icon: Facebook, noun: 'reactions, comments and shares' },
  instagram: { label: 'Instagram', Icon: Instagram, noun: 'likes and comments' },
  youtube: { label: 'YouTube', Icon: Youtube, noun: 'likes and comments' },
  linkedin: { label: 'LinkedIn', Icon: Linkedin, noun: 'reactions, comments and reposts' },
  x: { label: 'X (Twitter)', Icon: Twitter, noun: 'likes, replies and reposts' },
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
    <article className="soc-card" data-pl={p.key} aria-label={label}>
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
      <p className="soc-noun">
        Engagement = {noun}.{!!p.uncounted && ` ${label} gave no counts for ${count(p.uncounted)} of these posts, so the real figure is higher.`}
      </p>
    </article>
  )
}

// which platform did best, before the day-by-day detail
function Rank({ list }: { list: Extract<SocialPlatform, { ok: true }>[] }) {
  const top = Math.max(1, ...list.map((p) => p.engagement30))
  return (
    <ul className="soc-rank" aria-label="Engagement by platform, last 30 days">
      {list.map((p) => {
        const { label, Icon } = LOOK[p.key]
        return (
          <li key={p.key} data-pl={p.key}>
            <span className="soc-rank-name">
              <Icon size={16} aria-hidden /> {label}
            </span>
            <span className="soc-rank-bar" aria-hidden>
              <i style={{ transform: `scaleX(${p.engagement30 / top})` }} />
            </span>
            <strong>{count(p.engagement30)}</strong>
            <span className="muted">
              {count(p.posts30)} post{p.posts30 === 1 ? '' : 's'}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

export function SocialEngagement() {
  const { data, error, checkedAt } = useSocial()
  const live = data?.platforms.filter((p): p is Extract<SocialPlatform, { ok: true }> => p.ok) ?? []
  const off = (data?.platforms.length ?? 0) - live.length
  const ranked = [...live].sort((a, b) => b.engagement30 - a.engagement30)
  const best = ranked[0]
  return (
    <>
    <section className="panel" aria-labelledby="soc-h">
      <h2 id="soc-h" className="panel-title">
        Social media engagement
      </h2>
      <p className="muted panel-sub">Your own pages and accounts · posts from the last 30 days · not paid ads</p>
      {best && best.engagement30 > 0 && (
        <InShort>
          <strong>{LOOK[best.key].label}</strong> drew the most engagement: <strong>{count(best.engagement30)}</strong> from {count(best.posts30)} post{best.posts30 === 1 ? '' : 's'}.
          {off > 0 && ` ${off} platform${off === 1 ? ' is' : 's are'} not showing yet.`}
        </InShort>
      )}
      {ranked.length > 1 && <Rank list={ranked} />}
      {error && (
        <p className="soc-why" role="status">
          Could not read social media: {error}. <LastRead at={checkedAt} every={10} />
        </p>
      )}
      {!data && !error && <div className="skeleton" aria-hidden />}
      {data && (
        <>
          {/* connected platforms get the full cards; a platform that isn't connected is one slim line, not an empty card */}
          {live.length > 0 && (
            <div className="soc-grid" data-n={live.length} style={{ '--soc-n': live.length } as CSSProperties}>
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
      <ChartSource from={sourcesOf(live.map((p) => p.key))} detail="posts and their counts" />
    </section>
    {live.length > 0 && <ContentCalendar />}
    <Posts connected={live.map((p) => p.key)} />
    </>
  )
}
