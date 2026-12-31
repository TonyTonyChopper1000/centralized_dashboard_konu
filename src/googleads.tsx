/* Marketing: Google Ads. The same date range and project as the rest of the page, set beside Meta for the same days. */
import { useState } from 'react'
import { ProjectDays } from './charts'
import { Nil } from './bits'
import { conv, costPer, moneyIn, scopeGoogle, useGoogle, type GoogleOk } from './google'
import { count, leadCost, rupees, shortDate } from './meta'
import { scopeLabel, type MFilter, type Scoped } from './mfilter'
import { ChartSource } from './shared'
import { Group, InShort, KpiCard, KpiGrid, LastRead, StatusIcon } from './ui'

export function GoogleAds({ f, meta }: { f: MFilter; meta: Scoped | null }) {
  const { ads, off, error, checkedAt } = useGoogle()
  return (
    <Group id="mgg" title="Google Ads" summary="What Google ads cost and what they brought in, next to Meta for the same days.">
      {error && (
        <div className="notice is-warn" role="alert">
          <strong>Could not load Google Ads.</strong> {error.replace(/\.+$/, '')}. <LastRead at={checkedAt} every={5} />
        </div>
      )}
      {!ads && !off && !error && <div className="skeleton" aria-hidden />}
      {off && (
        <article className="soc-card is-off" aria-label="Google Ads: not connected">
          <header className="soc-head">
            <h3>Google Ads</h3>
            <span className="soc-state">
              <StatusIcon level="soon" size={14} /> Not connected
            </span>
          </header>
          <p className="soc-why">{off.note}</p>
          <p className="zhint">
            Add <code>{off.missing[0]}</code> in Vercel’s Environment Variables, then redeploy. The README lists the steps.
          </p>
        </article>
      )}
      {ads && <Connected d={ads} f={f} meta={meta} />}
    </Group>
  )
}

function Connected({ d, f, meta }: { d: GoogleOk; f: MFilter; meta: Scoped | null }) {
  const s = scopeGoogle(d, f.days, f.project)
  const { now, before, running } = s
  const money = moneyIn(d.account.currency)
  const per = costPer(now)
  const perBefore = costPer(before)
  const prev = `Previous ${f.days} days`
  const detail = `ads account ${d.account.name}`
  if (f.project && !s.campaigns.length && !now.spend) return <p className="empty muted">No Google campaign names mention {f.project}, so there is nothing to show for it here.</p>
  return (
    <>
      <KpiGrid label="Google Ads numbers">
        <KpiCard label={`Google ad spend, ${f.days} days`} value={money(now.spend)} note={`${prev} ${money(before.spend)}`} />
        <KpiCard label={`Conversions, ${f.days} days`} value={conv(now.conversions)} note={`${prev} ${conv(before.conversions)}`} />
        <KpiCard
          label="Cost per conversion"
          value={per === null ? '—' : money(per)}
          note={perBefore === null ? `No conversions in the ${prev.toLowerCase()}` : `${prev} ${money(perBefore)}`}
          dir={per !== null && perBefore !== null && per !== perBefore ? (per > perBefore ? 'up' : 'down') : undefined}
          tone={per !== null && perBefore !== null && per > perBefore ? 'warn' : undefined}
        />
        <KpiCard label={`Clicks, ${f.days} days`} value={count(now.clicks)} note={now.impressions ? `From ${count(now.impressions)} views` : 'No views'} />
        <KpiCard
          label="Google ads running now"
          value={`${running.campaigns} of ${running.total}`}
          note={running.campaigns ? 'Campaigns' : d.lastSpendDate ? `Last spend ${shortDate(d.lastSpendDate)}` : 'None yet'}
          tone={running.campaigns ? undefined : 'warn'}
        />
        <KpiCard label="Daily Google budget live" value={money(running.dailyBudget)} note={running.campaigns ? 'Average a day' : 'All paused'} />
      </KpiGrid>
      {meta && d.account.currency === 'INR' && <SideBySide google={now} meta={meta} f={f} detail={detail} />}
      <section className="panel" aria-labelledby="gday-h">
        <h2 id="gday-h" className="panel-title">
          Google Ads day by day, by project
        </h2>
        <p className="muted panel-sub">{scopeLabel(f)} · point at a day for details. Press a project to show or hide it.</p>
        <ProjectDays key={`gd-${f.project ?? 'all'}`} daily={s.daily} projects={s.projects} range={f.days} result="conversions" money={money} source="Google" />
        <ChartSource from="Google Ads" detail={detail} />
      </section>
      <Campaigns d={d} list={s.campaigns} days={f.days} detail={detail} />
    </>
  )
}

function SideBySide({ google, meta, f, detail }: { google: Parameters<typeof costPer>[0]; meta: Scoped; f: MFilter; detail: string }) {
  const hiring = f.project === 'Hiring'
  const metaPer = hiring ? null : leadCost(meta.now)
  const googlePer = costPer(google)
  const total = meta.now.spend + google.spend
  const rows = [
    { name: 'Meta', spend: meta.now.spend, got: hiring ? `${count(meta.now.hiring)} applicants` : `${count(meta.now.leads)} business leads`, per: metaPer },
    { name: 'Google', spend: google.spend, got: `${conv(google.conversions)} conversions`, per: googlePer },
  ]
  return (
    <section className="panel" aria-labelledby="gvm-h">
      <h2 id="gvm-h" className="panel-title">
        Meta and Google, side by side
      </h2>
      <p className="muted panel-sub">{scopeLabel(f)}</p>
      {total > 0 && (
        <InShort>
          <strong>{rupees(total)}</strong> spent on ads in all; Google took <strong>{Math.round((google.spend / total) * 100)}%</strong> of it.
        </InShort>
      )}
      <div className="table-wrap">
        <table className="table campaigns gvm">
          <thead>
            <tr>
              <th scope="col">Platform</th>
              <th scope="col">Share of spend</th>
              <th scope="col" className="t-num">Spend</th>
              <th scope="col" className="t-num">Brought in</th>
              <th scope="col" className="t-num">Cost for each</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name}>
                <th scope="row" className="camp-name">{r.name}</th>
                <td data-label="Share of spend">
                  <span className="gvm-share">
                    <span className="gvm-track" aria-hidden>
                      <span style={{ transform: `scaleX(${total ? r.spend / total : 0})` }} />
                    </span>
                    {total ? Math.round((r.spend / total) * 100) : 0}%
                  </span>
                </td>
                <td className="t-num" data-label="Spend">{rupees(r.spend)}</td>
                <td className="t-num" data-label="Brought in">{r.got}</td>
                <td className="t-num" data-label="Cost for each">{r.per === null ? <Nil /> : rupees(r.per)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="zhint">
        A Google conversion is whatever the ads account counts as one, such as a form or a call. It isn’t the same as a Meta lead, so the two are not added together. Hiring ads are left out of the cost for each
        unless Hiring is picked.
      </p>
      <ChartSource from="Meta Ads and Google Ads" detail={detail} />
    </section>
  )
}

function Campaigns({ d, list, days, detail }: { d: GoogleOk; list: GoogleOk['campaigns']; days: 7 | 30 | 90; detail: string }) {
  const [all, setAll] = useState(false)
  const money = moneyIn(d.account.currency)
  const key = String(days) as '7' | '30' | '90'
  const rows = list.map((c) => ({ c, x: c.last[key] })).sort((a, b) => Number(b.c.running) - Number(a.c.running) || b.x.spend - a.x.spend)
  const recent = rows.filter(({ c, x }) => c.running || x.spend > 0 || c.status === 'Can’t show')
  const shown = all ? rows : recent
  const top = [...rows].sort((a, b) => b.x.spend - a.x.spend)[0]
  return (
    <section className="panel" aria-labelledby="gcamp-h">
      <div className="panel-head">
        <div>
          <h2 id="gcamp-h" className="panel-title">
            Google campaigns
          </h2>
          <p className="muted panel-sub">{all ? `All ${rows.length}` : `Running, or spent in the last ${days} days`}</p>
        </div>
        {recent.length < rows.length && (
          <button className="btn-quiet" onClick={() => setAll((v) => !v)} aria-expanded={all}>
            {all ? 'Show recent only' : `Show all ${rows.length}`}
          </button>
        )}
      </div>
      {top && top.x.spend > 0 && (
        <InShort>
          <strong>“{top.c.name}”</strong> spent the most in {days} days ({money(top.x.spend)}) and brought {conv(top.x.conversions)} conversion{top.x.conversions === 1 ? '' : 's'}.
        </InShort>
      )}
      {shown.length === 0 ? (
        <p className="empty muted">No Google campaign ran in the last {days} days.</p>
      ) : (
        <div className="table-wrap">
          <table className="table campaigns">
            <thead>
              <tr>
                <th scope="col">Campaign</th>
                <th scope="col">Project</th>
                <th scope="col">Type</th>
                <th scope="col">Status</th>
                <th scope="col" className="t-num">Daily budget</th>
                <th scope="col" className="t-num">Spend</th>
                <th scope="col" className="t-num">Clicks</th>
                <th scope="col" className="t-num">Conversions</th>
                <th scope="col" className="t-num">Cost for each</th>
              </tr>
            </thead>
            <tbody>
              {shown.map(({ c, x }) => (
                <tr key={c.id}>
                  <th scope="row" className="camp-name">{c.name}</th>
                  <td data-label="Project">{c.project}</td>
                  <td className="muted" data-label="Type">{c.type}</td>
                  <td data-label="Status">
                    <span className={`run ${c.running ? 'is-on' : ''}`}>{c.status}</span>
                  </td>
                  <td className="t-num" data-label="Daily budget">
                    {c.dailyBudget ? money(c.dailyBudget) : <Nil />}
                    {c.sharedBudget && c.dailyBudget > 0 && <span className="muted"> shared</span>}
                  </td>
                  <td className="t-num" data-label="Spend">{x.spend ? money(x.spend) : <Nil />}</td>
                  <td className="t-num" data-label="Clicks">{x.clicks ? count(x.clicks) : <Nil />}</td>
                  <td className="t-num" data-label="Conversions">{x.conversions ? conv(x.conversions) : <Nil />}</td>
                  <td className="t-num" data-label="Cost for each">{x.conversions ? money(x.spend / x.conversions) : <Nil />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ChartSource from="Google Ads" detail={detail} />
    </section>
  )
}
