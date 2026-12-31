import { useState } from 'react'
import { ChartSource } from './shared'
import { ProjectDays, WeeklyCpl } from './charts'
import { ZPipeline } from './zohocharts'
import { CampaignDays, EngagementTable } from './engagement'
import { refreshSocial, SocialEngagement } from './social'
import { refreshCalendar } from './month'
import { GoogleAds } from './googleads'
import { googleProjects, refreshGoogle, useGoogle } from './google'
import { MonthByMonth } from './monthly'
import { FilterBar, projectsOf, scopeLabel, scopeMeta, useMarketingFilter, type MFilter, type Scoped } from './mfilter'
import { Megaphone, RefreshCw } from 'lucide-react'
import { useLiveTeams } from './shared'
import { AlertList, Group, InShort, JumpNav, KpiCard, KpiGrid, LastRead, LivePill, PageHeader, StatusIcon } from './ui'
import { colorOf } from './palette'
import { projectColors } from './charts'
import { Nil } from './bits'
import {
  ago,
  compactRupees,
  count,
  cpl,
  leadCost,
  refreshMeta,
  rupees,
  shortDate,
  useMeta,
  type MetaOk,
} from './meta'

/* ---------- page ---------- */

function Figures({ s, f, changed }: { s: Scoped; f: MFilter; changed: string[] }) {
  const { now, before, running } = s
  const hiringOnly = f.project === 'Hiring'
  const per = leadCost(now)
  const perBefore = before ? leadCost(before) : null
  const prev = `Previous ${f.days} days`
  const paused = running.campaigns === 0
  return (
    <KpiGrid label="Marketing numbers">
      <KpiCard changed={changed.includes('spend')} label={`Meta ad spend, ${f.days} days`} value={rupees(now.spend)} note={before ? `${prev} ${rupees(before.spend)}` : 'Meta returns 90 days, so there is no earlier period'} />
      {hiringOnly ? (
        <KpiCard changed={changed.includes('hiring')} label={`Hiring applicants, ${f.days} days`} value={count(now.hiring)} note={before ? `${prev} ${count(before.hiring)}` : ' '} />
      ) : (
        <KpiCard changed={changed.includes('leads')} label={`Business leads, ${f.days} days`} value={count(now.leads)} note={before ? `${prev} ${count(before.leads)}` : ' '} />
      )}
      {!hiringOnly && (
        <KpiCard
          changed={changed.includes('cpl')}
          label="Cost per lead"
          value={per ? rupees(per) : '—'}
          note={before ? (perBefore ? `${prev} ${rupees(perBefore)}` : `No leads in the ${prev.toLowerCase()}`) : ' '}
          dir={per && perBefore && per !== perBefore ? (per > perBefore ? 'up' : 'down') : undefined}
          tone={per && perBefore && per > perBefore ? 'warn' : undefined}
        />
      )}
      <KpiCard
        changed={changed.includes('running')}
        label="Meta ads running now"
        value={`${running.campaigns} of ${running.total}`}
        note={paused ? (f.project ? 'None running' : s.v.lastSpendDate ? `Last spend ${shortDate(s.v.lastSpendDate)}` : 'None yet') : f.project ? f.project : `${s.v.running.adSets} ad sets`}
        tone={paused ? 'warn' : undefined}
      />
      <KpiCard
        changed={changed.includes('budget')}
        label="Daily Meta budget live"
        value={rupees(running.dailyBudget)}
        note={paused ? 'All paused' : `About ${rupees(running.dailyBudget * 30)} a month`}
        tone={paused ? 'warn' : undefined}
      />
      {!f.project && (
        <KpiCard changed={changed.includes('hiring')} label={`Hiring applicants, ${f.days} days`} value={count(now.hiring)} note={before ? `${prev} ${count(before.hiring)}` : ' '} />
      )}
    </KpiGrid>
  )
}

// the chart's colours, plus a free slot for rows the chart leaves out (Hiring)
const swatchOf = (d: MetaOk) => {
  const pc = projectColors([...d.chartProjects, 'Hiring'])
  return (name: string) => pc[name] ?? colorOf(name)
}

// one card per project, right under the key numbers: spend, leads and cost per lead for the last 30 days
function Projects({ d, period }: { d: MetaOk; period: string }) {
  const sw = swatchOf(d)
  const biz = d.projects.filter((p) => !p.hiring)
  // the 30-day blend across business projects, shown so "above average" is checkable
  const avg = cpl(
    biz.reduce((t, p) => t + p.spend30, 0),
    biz.reduce((t, p) => t + p.leads30, 0),
  )
  // business projects with a cost per lead, cheapest first
  const ranked = biz
    .map((p) => ({ p, c: cpl(p.spend30, p.leads30) }))
    .filter((x): x is { p: (typeof biz)[number]; c: number } => x.c !== null)
    .sort((a, b) => a.c - b.c)
  const dearest = ranked.length ? Math.max(ranked[ranked.length - 1].c, avg ?? 0) * 1.05 : 0
  return (
    <section className="proj-cards-wrap" aria-labelledby="proj-h">
      <div className="proj-cards-head">
        <h2 id="proj-h" className="panel-title">
          By project
        </h2>
        <p className="muted">{period}{avg ? ` · average ${rupees(avg)} per lead` : ''}</p>
      </div>
      {ranked.length > 1 && (
        <InShort>
          <strong>{ranked[0].p.name}</strong> gets leads cheapest ({rupees(ranked[0].c)} each); <strong>{ranked[ranked.length - 1].p.name}</strong> costs the most (
          {rupees(ranked[ranked.length - 1].c)}).
        </InShort>
      )}
      {avg !== null && ranked.length > 0 && <p className="viz-key">On each card: the dot is that project’s cost per lead, the line is the average, and the scale starts at ₹0</p>}
      {d.projects.length === 0 ? (
        <p className="empty muted">No spend in this period.</p>
      ) : (
        <ul className="proj-cards">
          {d.projects.map((p) => {
            const c = cpl(p.spend30, p.leads30)
            const high = !p.hiring && c !== null && avg !== null && c > avg
            return (
              <li key={p.name} className="proj-card" style={{ ['--sw' as string]: sw(p.name) }}>
                <div className="proj-card-top">
                  <span className="proj-card-name" title={p.name}>
                    {p.name}
                  </span>
                  <span className={`run ${p.running ? 'is-on' : ''}`}>{p.running ? 'Running' : 'Paused'}</span>
                </div>
                <dl className="proj-card-dl">
                  <div>
                    <dt>Spend</dt>
                    <dd>{rupees(p.spend30)}</dd>
                  </div>
                  <div>
                    <dt>{p.hiring ? 'Applicants' : 'Leads'}</dt>
                    <dd>{count(p.leads30)}</dd>
                  </div>
                  <div>
                    <dt>Per lead</dt>
                    <dd className={high ? 'is-high' : undefined}>
                      {c && !p.hiring ? rupees(c) : <Nil />}
                      {high && (
                        <span className="proj-high">
                          <StatusIcon level="warn" size={13} /> above average
                        </span>
                      )}
                    </dd>
                  </div>
                </dl>
                {!p.hiring && dearest > 0 && (
                  <span className="cpl-track" role="img" aria-label={c === null ? 'No cost per lead yet' : `${rupees(c)} per lead${avg ? `, average ${rupees(avg)}` : ''}`}>
                    {avg !== null && <span className="cpl-avg" style={{ left: `${(avg / dearest) * 100}%` }} />}
                    {c !== null && <span className={`cpl-at ${high ? 'is-high' : ''}`} style={{ left: `${(c / dearest) * 100}%` }} />}
                  </span>
                )}
                {p.hiring && <span className="proj-note">Applicants, so not compared on cost per lead</span>}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function Campaigns({ d }: { d: MetaOk }) {
  const sw = swatchOf(d)
  const [all, setAll] = useState(false)
  const active = d.campaigns.filter((c) => c.running || c.spend30 > 0)
  const list = all ? d.campaigns : active
  const running = d.campaigns.filter((c) => c.running).length
  const topCamp = d.campaigns.filter((c) => c.spend30 > 0).sort((a, b) => b.spend30 - a.spend30)[0]
  return (
    <section className="panel" aria-labelledby="camp-h">
      <div className="panel-head">
        <div>
          <h2 id="camp-h" className="panel-title">
            Meta campaigns
          </h2>
          <p className="muted panel-sub">{all ? `All ${d.campaigns.length}` : 'Running or spent in the last 30 days'}</p>
        </div>
        <button className="btn-quiet" onClick={() => setAll((v) => !v)} aria-expanded={all}>
          {all ? 'Show recent only' : `Show all ${d.campaigns.length}`}
        </button>
      </div>
      {topCamp && (
        <InShort>
          <strong>{running}</strong> of {d.campaigns.length} campaigns are running. <strong>“{topCamp.name}”</strong> spent the most in 30 days ({rupees(topCamp.spend30)}).
        </InShort>
      )}
      <div className="table-wrap">
        <table className="table campaigns">
          <thead>
            <tr>
              <th scope="col">Campaign</th>
              <th scope="col">Project</th>
              <th scope="col">Goal</th>
              <th scope="col">Status</th>
              <th scope="col" className="t-num">
                Daily budget
              </th>
              <th scope="col" className="t-num">
                Spend, 30 days
              </th>
              <th scope="col" className="t-num">
                Leads
              </th>
              <th scope="col" className="t-num">
                Per lead
              </th>
            </tr>
          </thead>
          <tbody>
            {list.map((c) => {
              const per = cpl(c.spend30, c.leads30)
              return (
                <tr key={c.id}>
                  <th scope="row" className="camp-name">
                    {c.name}
                  </th>
                  <td data-label="Project">
                    <span className="proj-name">
                      <span className="swatch" style={{ background: sw(c.project) }} aria-hidden />
                      {c.project}
                    </span>
                  </td>
                  <td className="muted" data-label="Goal">{c.goal}</td>
                  <td data-label="Status">
                    <span className={`run ${c.running ? 'is-on' : ''}`}>{c.running ? 'Running' : 'Paused'}</span>
                  </td>
                  <td className="t-num" data-label="Daily budget">{c.dailyBudget ? rupees(c.dailyBudget) : <Nil />}</td>
                  <td className="t-num" data-label="Spend, 30 days">{c.spend30 ? rupees(c.spend30) : <Nil />}</td>
                  <td className="t-num" data-label="Leads">{c.leads30 ? count(c.leads30) : <Nil />}</td>
                  <td className="t-num" data-label="Per lead">{per && !c.hiring ? rupees(per) : <Nil />}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <ChartSource from="Meta Ads" detail="ad account Konu Proptech Active" />
    </section>
  )
}

function Edits({ d, changed }: { d: MetaOk; changed: boolean }) {
  return (
    <section className={`panel edits-panel ${changed ? 'is-changed' : ''}`} aria-labelledby="edit-h">
      <h2 id="edit-h" className="panel-title">
        Latest edits in Meta Ads
      </h2>
      <ul className="edits">
        {d.recentEdits.map((e) => (
          <li key={e.name + e.when} className="edit">
            <span className="edit-name" title={e.name}>
              {e.name}
            </span>
            <span className="meta nowrap">
              {shortDate(e.when)} · {ago(e.when)}
            </span>
          </li>
        ))}
      </ul>
      <ChartSource from="Meta Ads" detail="ad account Konu Proptech Active" />
    </section>
  )
}

export default function MarketingPage() {
  const meta = useMeta()
  const google = useGoogle()
  const { alerts, teams } = useLiveTeams()
  const team = teams.find((t) => t.id === 'marketing')!
  const full = meta.data
  const [f, setF] = useMarketingFilter()
  const s = full ? scopeMeta(full, f) : null
  const d = s?.v ?? null // the data cut to the filter; header and alerts use the full data
  const period = scopeLabel(f)
  const busy = meta.loading || google.loading
  const projects = full ? projectsOf(full) : []
  if (google.ads) for (const name of googleProjects(google.ads)) if (!projects.includes(name)) projects.push(name)
  const mAlerts = alerts.filter((a) => a.team === 'marketing')
  // weeks that had leads, with their cost per lead, oldest first
  const weeks = (d?.weekly ?? []).map((w) => ({ week: w.week, c: cpl(w.spend, w.leads) })).filter((w): w is { week: string; c: number } => w.c !== null)
  const cheapWeek = weeks.reduce((a, b) => (b.c < a.c ? b : a), weeks[0])

  return (
    <>
      <PageHeader
        icon={Megaphone}
        title="Marketing"
        status={team.status}
        reason={team.headline}
        fresh={<LivePill checkedAt={meta.checkedAt} error={meta.error} loading={meta.loading} extra={d ? `Meta Ads · ${d.account.name}` : 'Meta Ads'} />}
        actions={
          <button className="btn" onClick={() => { void refreshMeta(true); void refreshGoogle(true); void refreshSocial(true); refreshCalendar() }} disabled={busy} aria-busy={busy}>
            <RefreshCw size={15} aria-hidden className={busy ? 'spin' : ''} /> {busy ? 'Checking' : 'Refresh'}
          </button>
        }
      />

      {meta.error && (
        <div className="notice is-warn" role="alert">
          <strong>Could not load Meta Ads.</strong> {meta.error}. <LastRead at={meta.checkedAt} every={5} />
        </div>
      )}

      {meta.changes.length > 0 && (
        <section className="changes" aria-label="What changed since the last check">
          <span className="changes-title">New since last check</span>
          <ul>
            {meta.changes.map((c) => (
              <li key={c.key} className={`change is-${c.tone}`}>
                {c.text}
              </li>
            ))}
          </ul>
        </section>
      )}

      {!d && !meta.error && <div className="skeleton" aria-hidden />}

      {d && full && s && (
        <>
          <FilterBar f={f} setF={setF} projects={projects} />

          <Figures s={s} f={f} changed={meta.changedKeys} />

          <section className="panel alerts-wide">
            <AlertList alerts={mAlerts} headingId="mk-alerts-h" checked={meta.checkedAt ? ago(meta.checkedAt) : undefined} />
          </section>

          <JumpNav
            label="On this page"
            items={[
              { id: 'mg0', label: 'Social media' },
              { id: 'mgg', label: 'Google Ads' },
              { id: 'mg1', label: 'Meta spend' },
              { id: 'mg2', label: 'Spend to leads' },
              { id: 'mg3', label: 'Campaigns' },
            ]}
          />

        </>
      )}

      {/* these two read their own sources, so they stay when Meta Ads can't be read */}
      {(d || meta.error) && (
        <>
          <Group id="mg0" title="Social media" summary="Followers and how people engage with our own posts, not the paid ads. The filters above don’t change this section.">
            <SocialEngagement />
          </Group>

          <GoogleAds f={f} meta={s} />
        </>
      )}

      {d && full && s && (
        <>
          <Group id="mg1" title="Where the Meta ad money goes" summary="Spend, leads and cost per lead for each project: this period, month by month, and since the ads began.">
          <Projects d={d} period={period} />

          <MonthByMonth key={`mm-${f.project ?? 'all'}`} d={d} colorOf={swatchOf(full)} thisMonth={d.thisMonth.from.slice(0, 7)} />
                      <section className="panel life-panel is-row" aria-labelledby="life-h">
              <h2 id="life-h" className="panel-title">
                Since {d.lifetime.since ? shortDate(d.lifetime.since) + ' ' + d.lifetime.since.slice(0, 4) : 'the start'}
              </h2>
              <dl className="life">
                <div>
                  <dt className="muted">Total spend</dt>
                  <dd>{compactRupees(d.lifetime.spend)}</dd>
                </div>
                <div>
                  <dt className="muted">People reached</dt>
                  <dd>{count(d.lifetime.reach)}</dd>
                </div>
                <div>
                  <dt className="muted">Times seen</dt>
                  <dd>{count(d.lifetime.impressions)}</dd>
                </div>
                <div>
                  <dt className="muted">Clicks</dt>
                  <dd>{count(d.lifetime.clicks)}</dd>
                </div>
              </dl>
              <ChartSource from="Meta Ads" detail="ad account Konu Proptech Active" />
            </section>


            <section className="panel" aria-labelledby="daily-h">
              <h2 id="daily-h" className="panel-title">
                Day by day, by project
              </h2>
              <p className="muted panel-sub">{period} · point at a day for details. Press a project to show or hide it.</p>
              <ProjectDays key={`pd-${f.project ?? 'all'}`} daily={d.daily} projects={d.chartProjects} range={f.days} />
              <ChartSource from="Meta Ads" detail="ad account Konu Proptech Active" />
            </section>

          </Group>

          <Group
            id="mg2"
            fold="Show week by week"
            title="Is the money turning into leads?"
            summary={
              d.funnel.leads > 0 ? (
                <>
                  <strong>{count(d.funnel.seen)}</strong> views brought <strong>{count(d.funnel.leads)} business leads</strong>
                  {weeks.length > 1 && (
                    <>
                      ; the latest week cost <strong>{rupees(weeks[weeks.length - 1].c)}</strong> per lead, the cheapest <strong>{rupees(cheapWeek.c)}</strong>
                    </>
                  )}
                  .
                </>
              ) : (
                'Cost per lead by week, and how views turn into clicks and leads.'
              )
            }
          >
            <section className="panel mk-hero" aria-labelledby="fun-h">
              <h2 id="fun-h" className="panel-title">
                From seen to lead
              </h2>
              <p className="muted panel-sub">
                {f.project ? `Last 30 days · ${f.project} · Meta gives views and clicks per campaign for 30 days only` : 'This month · not changed by the date range'}
              </p>
              {d.funnel.leads > 0 && (
                <InShort>
                  <strong>{count(d.funnel.seen)}</strong> views brought <strong>{count(d.funnel.leads)}</strong> business leads: about 1 in {count(d.funnel.clicks / d.funnel.leads)} clicks.
                </InShort>
              )}
              <ZPipeline
                per100
                label="From seen to lead"
                changed={[]}
                steps={funnelSteps(d.funnel, s.funnelSpend)}
                rate={(n, prev) => `${pctOf(n, prev.n)} of ${prev.label.toLowerCase()}`}
              />
              <ChartSource from="Meta Ads" detail="ad account Konu Proptech Active" />
            </section>
            <section className="panel" aria-labelledby="cpl-h">
              <h2 id="cpl-h" className="panel-title">
                Cost per lead, week by week
              </h2>
              <p className="muted panel-sub">{period} · ad spend except hiring, divided by business leads. Gaps are weeks with no leads.</p>
              {weeks.length > 1 && (
                <InShort>
                  The week of {shortDate(weeks[weeks.length - 1].week)} cost <strong>{rupees(weeks[weeks.length - 1].c)}</strong> per lead. The cheapest week was{' '}
                  {shortDate(cheapWeek.week)} at <strong>{rupees(cheapWeek.c)}</strong>.
                </InShort>
              )}
              <WeeklyCpl weekly={d.weekly} />
              <ChartSource from="Meta Ads" detail="ad account Konu Proptech Active" />
            </section>
          <CampaignDays key={`cd-${f.project ?? 'all'}`} d={d} period={`Last ${s.campaignDays} days${f.project ? ` · ${f.project}` : ''}${f.days > s.campaignDays ? ' (per-campaign figures go back 30 days)' : ''}`} />

          <EngagementTable d={d} period={`Last ${s.campaignDays} days${f.project ? ` · ${f.project}` : ''}`} />

          </Group>

          <Group id="mg3" fold="Show every campaign" title="Every Meta campaign" summary="Each campaign on its own, and the latest changes made to the ads.">
            <Campaigns d={d} />

            <Edits d={d} changed={meta.changedKeys.includes('edits')} />
          </Group>
        </>
      )}
    </>
  )
}

/* the ad funnel as pipeline steps: the note keeps the plain "1 in N" reading */
function funnelSteps(f: { seen: number; clicks: number; leads: number }, spend: number) {
  return [
    { k: 'seen', label: 'Times seen', n: f.seen, note: spend && f.seen ? `${rupees((spend / f.seen) * 1000)} per 1,000 views` : 'Ad views' },
    { k: 'clicks', label: 'Clicks', n: f.clicks, note: f.seen && f.clicks ? `1 in ${count(f.seen / f.clicks)} views` : 'No clicks yet' },
    { k: 'leads', label: 'Business leads', n: f.leads, note: f.clicks && f.leads ? `1 in ${count(f.clicks / f.leads)} clicks` : 'No leads yet' },
  ]
}

/* a small share with enough precision to mean something: 1.1%, 0.68% */
function pctOf(n: number, of: number) {
  if (!of) return '0%'
  const v = (n / of) * 100
  return `${v >= 10 ? Math.round(v) : v >= 1 ? v.toFixed(1) : v.toFixed(2)}%`
}
