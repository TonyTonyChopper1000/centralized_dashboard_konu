/* Marketing: what the ad money buys in engagement, per campaign and per day (Meta "post engagement":
   reactions, comments, shares, saves, clicks and video plays on the ad). Everything here is computed from
   the last-30-day daily series the Meta function returns. */
import { useId, useState } from 'react'
import { ChartSource } from './shared'
import { DailyBars } from './bizcharts'
import { InShort, StatusIcon } from './ui'
import { Nil } from './bits'
import { compactRupees, count, rupees, shortDate, type MetaOk } from './meta'

type Daily = MetaOk['campaignDaily']['campaigns'][number]
type Row = Daily & { spend30: number; eng30: number; leads30: number; cpe: number | null; gap: string | null }

// cost per engagement is often a few rupees, so keep the paise below ₹100
const each = (n: number) => (n < 100 ? `₹${n.toFixed(2)}` : rupees(n))
const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0)
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b)
  return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null
}
const MIN_SPEND = 1000 // below this a campaign hasn't spent enough to judge

// One row per campaign with 30-day totals and, where it stands out, why it needs attention.
// A campaign is compared with others of the same goal when there are at least three; lead ads are not
// built for engagement, so judging them against awareness ads would flag them unfairly.
function engagementRows(d: MetaOk): Row[] {
  const base = d.campaignDaily.campaigns.map((c) => {
    const spend30 = sum(c.spend)
    const eng30 = sum(c.engagement)
    return { ...c, spend30, eng30, leads30: sum(c.leads), cpe: eng30 > 0 ? spend30 / eng30 : null, gap: null as string | null }
  })
  const judged = base.filter((r) => r.spend30 >= MIN_SPEND && r.cpe !== null)
  const overall = median(judged.map((r) => r.cpe!))
  for (const r of base) {
    if (r.spend30 < MIN_SPEND) continue
    if (r.eng30 === 0) {
      r.gap = `${compactRupees(r.spend30)} spent with no engagement`
      continue
    }
    const peers = judged.filter((p) => p.goal === r.goal)
    const typical = peers.length >= 3 ? median(peers.map((p) => p.cpe!)) : overall
    if (typical && r.cpe! > typical * 2) r.gap = `${each(r.cpe!)} per engagement, ${(r.cpe! / typical).toFixed(1)}× the usual ${each(typical)}`
  }
  return base
}

/* ---------- day by day, one campaign or all ---------- */

export function CampaignDays({ d }: { d: MetaOk }) {
  const rows = engagementRows(d)
  const [pick, setPick] = useState('all')
  const id = useId()
  const days = d.campaignDaily.days
  const chosen = pick === 'all' ? null : rows.find((r) => r.id === pick) ?? null
  const spend = days.map((_, i) => (chosen ? chosen.spend[i] : sum(rows.map((r) => r.spend[i]))))
  const eng = days.map((_, i) => (chosen ? chosen.engagement[i] : sum(rows.map((r) => r.engagement[i]))))
  const total = sum(spend)
  const totalEng = sum(eng)
  const best = eng.indexOf(Math.max(...eng))
  return (
    <section className="panel" aria-labelledby="ce-h">
      <div className="panel-head">
        <div>
          <h2 id="ce-h" className="panel-title">
            Spend and engagement, day by day
          </h2>
          <p className="muted panel-sub">Last 30 days · engagement is reactions, comments, shares, saves, clicks and video plays on the ads</p>
        </div>
        <label className="ce-pick" htmlFor={id}>
          <span className="sr-only">Campaign</span>
          <select id={id} className="ag-select" value={pick} onChange={(e) => setPick(e.target.value)}>
            <option value="all">All campaigns</option>
            {rows.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {total > 0 ? (
        <InShort>
          {chosen ? <>“{chosen.name}”</> : 'All campaigns'} spent <strong>{compactRupees(total)}</strong> for <strong>{count(totalEng)}</strong> engagements
          {totalEng > 0 ? <> ({each(total / totalEng)} each)</> : null}.{totalEng > 0 && <> The most engagement came on {shortDate(days[best])} ({count(eng[best])}).</>}
        </InShort>
      ) : (
        <p className="zhint">Nothing was spent in the last 30 days.</p>
      )}
      <h3 className="sub-h">Spent each day</h3>
      <DailyBars days={days.map((date, i) => ({ date, value: spend[i] }))} noun="spent" format={compactRupees} />
      <h3 className="sub-h">Engagement each day</h3>
      <DailyBars days={days.map((date, i) => ({ date, value: eng[i] }))} noun="engagements" />
      <ChartSource from="Meta Ads" detail="daily campaign insights: spend and post engagement" />
    </section>
  )
}

/* ---------- where engagement is weak ---------- */

export function EngagementGaps({ d }: { d: MetaOk }) {
  const rows = engagementRows(d).filter((r) => r.gap)
  return (
    <aside className="panel" aria-labelledby="cg-h">
      <h2 id="cg-h" className="panel-title">
        Needs attention
      </h2>
      <p className="muted panel-sub">Campaigns that spent {rupees(MIN_SPEND)}+ in 30 days and got little engagement for it</p>
      {rows.length === 0 ? (
        <p className="cg-none">
          <StatusIcon level="ok" size={16} /> No campaign stands out as weak.
        </p>
      ) : (
        <ul className="cg-list">
          {rows.map((r) => (
            <li key={r.id}>
              <span className="cg-name">
                <StatusIcon level="warn" size={14} /> {r.name}
              </span>
              <span className="cg-why">{r.gap}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="zhint">Each campaign is compared with others that have the same goal, so lead ads aren’t judged as if they were awareness ads.</p>
    </aside>
  )
}

/* ---------- campaign comparison ---------- */

export function EngagementTable({ d }: { d: MetaOk }) {
  const rows = engagementRows(d)
  const worst = Math.max(1, ...rows.map((r) => r.cpe ?? 0))
  const judged = rows.filter((r) => r.cpe !== null && r.spend30 >= MIN_SPEND).sort((a, b) => a.cpe! - b.cpe!)
  return (
    <section className="panel" aria-labelledby="ct-h">
      <h2 id="ct-h" className="panel-title">
        Which campaigns get the most for the money
      </h2>
      <p className="muted panel-sub">Last 30 days · a shorter bar is cheaper engagement</p>
      {judged.length >= 2 && (
        <InShort>
          <strong>“{judged[0].name}”</strong> gets engagement cheapest ({each(judged[0].cpe!)} each); <strong>“{judged[judged.length - 1].name}”</strong> costs the most (
          {each(judged[judged.length - 1].cpe!)} each).
        </InShort>
      )}
      <div className="table-wrap">
        <table className="table campaigns ce-table">
          <thead>
            <tr>
              <th scope="col">Campaign</th>
              <th scope="col">Goal</th>
              <th scope="col" className="t-num">
                Spent
              </th>
              <th scope="col" className="t-num">
                Engagements
              </th>
              <th scope="col">Cost per engagement</th>
              <th scope="col" className="t-num">
                Leads
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className={r.gap ? 'is-gap' : ''}>
                <th scope="row" className="camp-name">
                  {r.name}
                  {r.gap && (
                    <span className="ce-flag">
                      <StatusIcon level="warn" size={13} /> Needs attention
                    </span>
                  )}
                </th>
                <td className="muted" data-label="Goal">
                  {r.goal || <Nil />}
                </td>
                <td className="t-num" data-label="Spent">
                  {rupees(r.spend30)}
                </td>
                <td className="t-num" data-label="Engagements">
                  {count(r.eng30)}
                </td>
                <td data-label="Cost per engagement">
                  {r.cpe === null ? (
                    <Nil />
                  ) : (
                    <span className="ce-cpe">
                      <span className="ce-bar" aria-hidden>
                        <span style={{ width: `${Math.max(3, (r.cpe / worst) * 100)}%` }} />
                      </span>
                      {each(r.cpe)}
                    </span>
                  )}
                </td>
                <td className="t-num" data-label="Leads">
                  {r.leads30 ? count(r.leads30) : <Nil />}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ChartSource from="Meta Ads" detail="daily campaign insights: spend, post engagement and leads" />
    </section>
  )
}
