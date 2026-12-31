/* Marketing: the content calendar. What went out on which day and at what time, from the platforms themselves, next to
   what the team's Google Sheet had planned. A press on a post opens it; a press on a day lists that day in full. */
import { useState } from 'react'
import { CalendarClock, ChevronLeft, ChevronRight, CircleHelp, CircleSlash, Clock, ExternalLink, Facebook, Globe, Instagram, Linkedin, Plus, TriangleAlert, Twitter, Youtube, type LucideIcon } from 'lucide-react'
import type { PlanPlatform } from '../api/_plan'
import { count } from './meta'
import { ChartSource } from './shared'
import { InShort, LastRead } from './ui'
import { addDays, addMonths, daysOf, istDay, lineUp, useMonth, usePlan, type Entry } from './month'
import { KIND, NAME, Picture, sourcesOf, statsOf, timeOf, titleOf, Viewer, type Platform } from './posts'

const LOOK: Record<PlanPlatform, { name: string; Icon: LucideIcon }> = {
  instagram: { name: NAME.instagram, Icon: Instagram },
  youtube: { name: NAME.youtube, Icon: Youtube },
  facebook: { name: NAME.facebook, Icon: Facebook },
  linkedin: { name: NAME.linkedin, Icon: Linkedin },
  x: { name: NAME.x, Icon: Twitter },
  other: { name: 'Another platform', Icon: Globe },
}
const look = (e: Entry) => (e.platform ? LOOK[e.platform] : { name: 'Any platform', Icon: CalendarClock })
const fmt = (o: Intl.DateTimeFormatOptions) => (d: string) => new Intl.DateTimeFormat('en-IN', { ...o, timeZone: 'UTC' }).format(new Date(`${d.length === 7 ? `${d}-01` : d}T00:00:00Z`))
const monthName = fmt({ month: 'long', year: 'numeric' })
const longDay = fmt({ weekday: 'long', day: 'numeric', month: 'long' })
const dayMonth = fmt({ day: 'numeric', month: 'short' })
const weekday = (d: string) => (new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7
const clock = (hhmm: string) => timeOf(`2026-01-01T${hhmm}:00+05:30`)
const s = (n: number, one: string, many = `${one}s`) => `${count(n)} ${n === 1 ? one : many}`

const nameOf = (e: Entry) => (e.post ? titleOf(e.post) : e.plan!.title)
const timeText = (e: Entry) => (e.post ? timeOf(e.post.date) : e.plan?.time ? clock(e.plan.time) : null)

type Tag = { text: string; Icon?: LucideIcon; tone?: 'warn' }
function tagOf(e: Entry, planned: boolean): Tag | null {
  if (e.state === 'missing') return { text: 'Not posted', Icon: TriangleAlert, tone: 'warn' }
  if (e.state === 'planned') return { text: 'Planned', Icon: Clock }
  if (e.state === 'dropped') return { text: e.plan?.status ?? 'Dropped', Icon: CircleSlash }
  if (e.state === 'unknown') return { text: 'Can’t check', Icon: CircleHelp }
  if (!e.plan) return planned ? { text: 'Not in the plan', Icon: Plus } : null
  if (e.days) return { text: `${s(Math.abs(e.days), 'day')} ${e.days > 0 ? 'late' : 'early'}`, Icon: Clock, tone: e.days > 0 ? 'warn' : undefined }
  // only the platform and the day agree, so it is not claimed to be the planned post
  return { text: e.byDay ? 'Posted that day' : 'As planned' }
}

export function ContentCalendar() {
  const today = istDay(Date.now())
  const [month, setMonth] = useState(today.slice(0, 7))
  const [picked, setPicked] = useState<string | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const { data, error, checkedAt } = useMonth(month)
  const sheet = usePlan()
  const plan = sheet.data && 'items' in sheet.data ? sheet.data : null

  const days = daysOf(month)
  const go = (n: number) => {
    setMonth(addMonths(month, n))
    setPicked(null)
    setOpenId(null)
  }
  const feeds = (data?.platforms ?? []).filter((p) => p.ok)
  const entries = data ? lineUp(month, today, feeds, plan?.items ?? null) : []
  // posts are only called unplanned in a month the sheet covers
  const covered = !!plan?.items.some((i) => i.date.startsWith(month))
  const on = (d: string) => entries.filter((e) => e.day === d)
  const out = entries.filter((e) => e.post)
  const day = picked ?? (month === today.slice(0, 7) ? today : (out.at(-1)?.day ?? entries[0]?.day ?? days[0]))
  const at = out.findIndex((e) => e.post!.id === openId)

  return (
    <section className="panel" aria-labelledby="mcal-h">
      <div className="panel-head posts-head">
        <div>
          <h2 id="mcal-h" className="panel-title">
            Content calendar
          </h2>
          <p className="muted panel-sub">{plan ? 'What went out and when, checked against the team’s plan.' : 'What went out on each day, and at what time.'} Times are in India.</p>
        </div>
        <div className="mcal-nav">
          <button type="button" className="pv-btn" onClick={() => go(-1)} aria-label={`Go to ${monthName(addMonths(month, -1))}`}>
            <ChevronLeft size={18} aria-hidden />
          </button>
          <strong aria-live="polite">{monthName(month)}</strong>
          <button type="button" className="pv-btn" onClick={() => go(1)} aria-label={`Go to ${monthName(addMonths(month, 1))}`}>
            <ChevronRight size={18} aria-hidden />
          </button>
          {month !== today.slice(0, 7) && (
            <button
              type="button"
              className="btn-quiet"
              onClick={() => {
                setMonth(today.slice(0, 7))
                setPicked(null)
              }}
            >
              This month
            </button>
          )}
        </div>
      </div>

      {error && (
        <p className="soc-why" role="status">
          Could not read the calendar: {error.replace(/\.+$/, '')}. <LastRead at={checkedAt} every={10} />
        </p>
      )}
      {!data && !error && <div className="skeleton mcal-wait" aria-hidden />}
      {data && (
        <>
          <Summary entries={entries} days={days} today={today} covered={covered} whole={feeds.every((f) => f.complete)} month={month} />
          {feeds.some((f) => !f.complete) && <p className="soc-why">This month is far back and not all of it could be read in time. It carries on from here at the next check.</p>}
          {data.platforms.some((p) => !p.ok) && <p className="soc-why">Not shown, because not read: {data.platforms.filter((p) => !p.ok).map((p) => NAME[p.key]).join(', ')}.</p>}

          <Key entries={entries} />

          <div className="mcal-dow" aria-hidden>
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
              <span key={d}>{d}</span>
            ))}
          </div>
          <ol className="mcal-grid" aria-label={monthName(month)}>
            {days.map((d, i) => {
              const list = on(d)
              const show = list.length > 3 ? list.slice(0, 2) : list
              return (
                <li key={d} className={`mcal-day${d === today ? ' is-today' : ''}${d === day ? ' is-on' : ''}${d > today ? ' is-next' : ''}`} style={i === 0 ? { gridColumnStart: weekday(d) + 1 } : undefined}>
                  <button type="button" className="mcal-date" onClick={() => setPicked(d)} aria-pressed={d === day} aria-label={`${longDay(d)}${d === today ? ', today' : ''}: ${dayWords(list)}`}>
                    <span>{Number(d.slice(8))}</span>
                  </button>
                  {show.map((e) => {
                    const { Icon, name } = look(e)
                    const tag = tagOf(e, covered)
                    const body = (
                      <>
                        {e.state === 'missing' ? <TriangleAlert size={13} aria-hidden /> : <Icon size={13} aria-hidden />}
                        <span>{nameOf(e)}</span>
                      </>
                    )
                    return e.post ? (
                      <button key={e.id} type="button" className="mcal-item" data-pl={e.platform} onClick={() => setOpenId(e.post!.id)} aria-haspopup="dialog" title={`${name}, ${timeText(e)}${tag ? `, ${tag.text.toLowerCase()}` : ''}`}>
                        {body}
                      </button>
                    ) : (
                      <span key={e.id} className={`mcal-item is-${e.state}`} data-pl={e.platform ?? 'other'} title={`${name}${tag ? `, ${tag.text.toLowerCase()}` : ''}`}>
                        {body}
                      </span>
                    )
                  })}
                  {list.length > show.length && <span className="mcal-more">{list.length - show.length} more</span>}
                  <span className="mcal-dots" aria-hidden>
                    {list.slice(0, 3).map((e) => (
                      <i key={e.id} data-pl={e.platform ?? 'other'} className={e.post ? 'is-out' : `is-${e.state}`} />
                    ))}
                    {list.length > 3 && <b>+{list.length - 3}</b>}
                  </span>
                </li>
              )
            })}
          </ol>

          <Agenda day={day} list={on(day)} covered={covered} today={today} onOpen={setOpenId} />
        </>
      )}

      <SheetLine sheet={sheet} plan={plan} covered={covered} month={month} />
      <ChartSource from={sourcesOf(feeds.map((f) => f.key))} detail={plan ? `plan from the Google Sheet “${plan.name}”` : 'published posts'} />
      {at >= 0 && (
        <Viewer
          key={out[at].id}
          p={out[at].post!}
          platform={out[at].platform as Platform}
          usual={null}
          onClose={() => setOpenId(null)}
          go={{ prev: out[at - 1]?.post?.id, next: out[at + 1]?.post?.id, to: setOpenId }}
        />
      )}
    </section>
  )
}

// the colours' key: each platform with what went out on it this month, then the marks for posts that aren't out
function Key({ entries }: { entries: Entry[] }) {
  const order = Object.keys(LOOK) as PlanPlatform[]
  const shown = order.filter((k) => entries.some((e) => e.platform === k))
  if (!shown.length) return null
  return (
    <ul className="mcal-key" aria-label="Platforms this month">
      {shown.map((k) => {
        const { name, Icon } = LOOK[k]
        const n = entries.filter((e) => e.platform === k && e.post).length
        return (
          <li key={k} data-pl={k}>
            <Icon size={15} aria-hidden /> {name} {n > 0 ? <strong>{count(n)}</strong> : <span className="muted">planned only</span>}
          </li>
        )
      })}
      {entries.some((e) => e.state === 'planned') && (
        <li className="is-mark">
          <i className="is-planned" aria-hidden /> Planned
        </li>
      )}
      {entries.some((e) => e.state === 'missing') && (
        <li className="is-mark">
          <i className="is-missing" aria-hidden /> Not posted
        </li>
      )}
    </ul>
  )
}

function dayWords(list: Entry[]) {
  const n = (f: (e: Entry) => boolean) => list.filter(f).length
  const parts = [
    [n((e) => !!e.post), 'posted'],
    [n((e) => e.state === 'planned'), 'planned'],
    [n((e) => e.state === 'missing'), 'not posted'],
    [n((e) => e.state === 'unknown' || e.state === 'dropped'), 'other in the plan'],
  ] as const
  return parts.filter(([k]) => k).map(([k, w]) => `${k} ${w}`).join(', ') || 'nothing'
}

function Summary({ entries, days, today, covered, whole, month }: { entries: Entry[]; days: string[]; today: string; covered: boolean; whole: boolean; month: string }) {
  if (days[0] > today) {
    const n = entries.filter((e) => e.state === 'planned').length
    return (
      <InShort>
        {n ? (
          <>
            <strong>{s(n, 'post')}</strong> planned for {monthName(month)}.
          </>
        ) : (
          `Nothing is planned for ${monthName(month)} yet.`
        )}
      </InShort>
    )
  }
  const out = entries.filter((e) => e.post)
  if (covered) {
    const due = entries.filter((e) => e.plan && (e.state === 'posted' || e.state === 'missing'))
    const late = due.filter((e) => e.days > 0).length
    const missing = due.filter((e) => e.state === 'missing').length
    const extra = out.filter((e) => !e.plan).length
    const next = entries.filter((e) => e.state === 'planned').length
    return (
      <InShort>
        {due.length > 0 ? (
          <>
            <strong>
              {count(due.length - missing)} of {count(due.length)}
            </strong>{' '}
            planned posts went out{late ? `, ${count(late)} of them late` : ''}.{' '}
          </>
        ) : (
          'No planned post was due yet. '
        )}
        {missing ? <strong>{count(missing)} did not. </strong> : ''}
        {extra ? `${s(extra, 'post')} went out without being in the plan. ` : ''}
        {next ? `${count(next)} still to come.` : ''}
      </InShort>
    )
  }
  // the longest run of days with nothing out, up to today; only when every post was read
  const busy = new Set(out.map((e) => e.day))
  let run = 0
  let quiet = { n: 0, end: '' }
  for (const d of days.filter((x) => x < today)) {
    run = busy.has(d) ? 0 : run + 1
    if (run > quiet.n) quiet = { n: run, end: d }
  }
  if (!out.length) return <InShort>Nothing has gone out in {monthName(month)}{days.at(-1)! >= today ? ' yet' : ''}.</InShort>
  return (
    <InShort>
      <strong>{s(out.length, 'post')}</strong> went out on {s(busy.size, 'day')}
      {days.at(-1)! >= today ? ' so far' : ''}.{whole && quiet.n > 1 && ` The longest quiet stretch was ${quiet.n} days, ${dayMonth(addDays(quiet.end, 1 - quiet.n))} to ${dayMonth(quiet.end)}.`}
    </InShort>
  )
}

function Agenda({ day, list, covered, today, onOpen }: { day: string; list: Entry[]; covered: boolean; today: string; onOpen: (id: string) => void }) {
  return (
    <div className="mcal-agenda">
      <h3 aria-live="polite">
        {longDay(day)}
        <span className="muted"> {list.length ? dayWords(list) : day > today ? 'Nothing planned' : day === today ? 'Nothing posted yet' : 'Nothing was posted'}</span>
      </h3>
      {list.length > 0 && (
        <ul className={covered || list.some((e) => !e.post) ? 'has-tags' : undefined}>
          {list.map((e) => {
            const { Icon, name } = look(e)
            const tag = tagOf(e, covered)
            const time = timeText(e)
            const what = e.post ? KIND[e.post.kind] : e.plan?.format
            const body = (
              <>
                <span className={`mcal-thumb${e.post ? '' : ' is-empty'}`}>{e.post?.image ? <Picture p={e.post} /> : <Icon size={18} aria-hidden />}</span>
                <span className="mcal-what">
                  <span className="mcal-name">{nameOf(e)}</span>
                  <span className="mcal-meta">
                    <Icon size={13} aria-hidden /> {[name, what, time, e.plan?.owner].filter(Boolean).join(' · ')}
                  </span>
                  {e.plan && e.post && (e.byDay || e.days !== 0) && (
                    <span className="mcal-meta">
                      Plan: “{e.plan.title}”{e.days !== 0 ? ` for ${dayMonth(e.plan.date)}` : ', going by platform and day only'}
                    </span>
                  )}
                </span>
                {e.post && (
                  <span className="post-stats mcal-stats">
                    {statsOf(e.post, e.platform as Platform).map(({ k, Icon: I, n, label }) => (
                      <span key={k} aria-label={`${label} ${n === null ? 'not given' : count(n)}`}>
                        <I size={14} aria-hidden /> {n === null ? '—' : count(n)}
                      </span>
                    ))}
                  </span>
                )}
                {tag && (
                  <span className={`mcal-tag${tag.tone ? ` is-${tag.tone}` : ''}`}>
                    {tag.Icon && <tag.Icon size={13} aria-hidden />} {tag.text}
                  </span>
                )}
              </>
            )
            return (
              <li key={e.id}>
                {e.post ? (
                  <button type="button" className="mcal-row" data-pl={e.platform} onClick={() => onOpen(e.post!.id)} aria-haspopup="dialog">
                    {body}
                  </button>
                ) : (
                  <div className="mcal-row" data-pl={e.platform ?? 'other'}>{body}</div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

function SheetLine({ sheet, plan, covered, month }: { sheet: ReturnType<typeof usePlan>; plan: { url: string; skipped: number } | null; covered: boolean; month: string }) {
  if (plan)
    return (
      <p className="mcal-sheet">
        <a href={plan.url} target="_blank" rel="noreferrer">
          <ExternalLink size={14} aria-hidden /> Open the content sheet
        </a>
        {!covered && <span className="muted">It has no rows for {monthName(month)}.</span>}
        {plan.skipped > 0 && <span className="muted">{s(plan.skipped, 'row')} left out: the date couldn’t be read.</span>}
      </p>
    )
  if (sheet.error) return <p className="soc-why" role="status">Could not read the content sheet: {sheet.error.replace(/\.+$/, '')}.</p>
  if (sheet.data && 'missing' in sheet.data)
    return (
      <p className="soc-why">
        To check these against the team’s plan, connect its Google Sheet: add {sheet.data.missing.map((m, i) => (
          <span key={m}>
            {i ? ' and ' : ''}
            <code>{m}</code>
          </span>
        ))}{' '}
        in Vercel. The README lists the steps.
      </p>
    )
  return null
}
