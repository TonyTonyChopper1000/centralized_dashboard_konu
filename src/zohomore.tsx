/* Sales: the parts of Zoho beyond enquiries and deals — the Clients module, the lists and forms enquiries
   came in from, calls/meetings/site visits by status, and whether the CRM's fields are filled in properly.
   Every number is computed in api/zoho.ts; nothing here adds or changes a figure. */
import { useSpan } from "./sfilter";
import { ChartSource } from "./shared";
import { RankBars } from "./bizcharts";
import { Ticks } from "./viz";
import { InShort, StatusIcon } from "./ui";
import { Nil } from "./bits";
import { compactRupees, count, shortDate } from "./meta";
import { ZTemperature } from "./zohocharts";
import type { ZohoOk } from "./zoho";

const pct = (n: number, of: number) => (of ? Math.round((n / of) * 100) : 0);
// the first stage holds everyone and no later stage has anyone
const stuckAtStart = (xs: { label: string; count: number }[]) =>
  xs.length > 1 && xs[0].count > 0 && xs.slice(1).every((x) => x.count === 0 || /^not\s/i.test(x.label));
const top = (xs: { label: string; count: number }[]) => [...xs].sort((a, b) => b.count - a.count)[0];

/* ---------- clients ---------- */

export function ZClients({ d }: { d: ZohoOk }) {
  const c = d.clients;
  const span = useSpan();
  return (
    <section className="panel" aria-labelledby="zcl-h">
      <h3 id="zcl-h" className="panel-title">
        Clients in Zoho
      </h3>
      <p className="muted panel-sub">The Clients module: people who became clients, with their follow-up dates</p>
      {!c ? (
        <p className="zhint">The Clients module couldn’t be read from Zoho. Check that the connection can see Contacts.</p>
      ) : (
        <>
          <InShort>
            <strong>{count(c.total)}</strong> client{c.total === 1 ? "" : "s"}, {count(c.new30)} added in the last {span} days.
            {c.nextOverdue > 0 && (
              <>
                {" "}
                <strong>{count(c.nextOverdue)}</strong> {c.nextOverdue === 1 ? "has a" : "have a"} next follow-up date that has passed.
              </>
            )}
            {stuckAtStart(c.journey) && (
              <>
                {" "}
                Zoho’s follow-up journey isn’t moving: every client with one is still at “{c.journey[0].label}”.
              </>
            )}
          </InShort>
          <div className="fup-tiles ztiles">
            <div className="fup-tile is-plain">
              <span className="fup-n">{count(c.total)}</span>
              <span className="fup-l">Clients</span>
              <span className="ztile-note">{count(c.new30)} in the last {span} days</span>
            </div>
            <div className={`fup-tile ${c.nextOverdue ? "is-warn" : "is-plain"}`}>
              <span className="fup-n">
                {c.nextOverdue > 0 && <StatusIcon level="warn" />}
                {count(c.nextOverdue)}
              </span>
              <span className="fup-l">Follow-up date passed</span>
              <span className="ztile-note">{count(c.nextDue)} still to come</span>
            </div>
            <div className="fup-tile is-plain">
              <span className="fup-n">{count(c.followUpOpen)}</span>
              <span className="fup-l">Follow-up not completed</span>
              <span className="ztile-note">
                {count(c.followUpDone)} completed{c.lastFollowUp ? ` · last ${shortDate(c.lastFollowUp)}` : ""}
              </span>
            </div>
            <div className="fup-tile is-plain">
              <span className="fup-n">{count(c.siteVisitDone)}</span>
              <span className="fup-l">Site visit done</span>
              <span className="ztile-note">{pct(c.siteVisitDone, c.total)}% of clients</span>
            </div>
            <div className="fup-tile is-plain">
              <span className="fup-n">{count(c.withEnquiry)}</span>
              <span className="fup-l">Linked to an enquiry</span>
              <span className="ztile-note">{count(c.total - c.withEnquiry)} not linked</span>
            </div>
          </div>
          <h4 className="sub-h">How warm the clients are</h4>
          <ZTemperature items={c.byStatus} />
          <div className="zsrc">
            {c.journey.length > 0 && (
              <div>
                <h4 className="sub-h">Follow-up journey in Zoho</h4>
                <RankBars items={c.journey} />
                <p className="zmini">
                  Auto follow-up is on for {count(c.autoFollowUp)} of {count(c.total)}
                </p>
              </div>
            )}
            {c.enquiries.length > 0 && (
              <div>
                <h4 className="sub-h">How many times they enquired</h4>
                <RankBars items={c.enquiries} />
                <p className="zmini">{count(c.enquiredAgain30)} enquired in the last {span} days</p>
              </div>
            )}
          </div>
          <div className="zsrc">
            <div>
              <h4 className="sub-h">Where they came from</h4>
              <RankBars items={c.bySource} />
            </div>
            {c.byClientType.length > 0 && (
              <div>
                <h4 className="sub-h">Buyer, seller or tenant</h4>
                <RankBars items={c.byClientType} />
              </div>
            )}
            {c.byList.length > 0 && (
              <div>
                <h4 className="sub-h">Imported lists</h4>
                <RankBars items={c.byList} />
              </div>
            )}
            {c.byCampaign.length > 0 && (
              <div>
                <h4 className="sub-h">Campaign</h4>
                <RankBars items={c.byCampaign} />
              </div>
            )}
          </div>
          <p className="zhint">A source like “Zoho CRM | Instagram” counts as Instagram; “Added in Zoho” means no other source was given.</p>
        </>
      )}
      <ChartSource from="Zoho CRM" detail="Contacts: Client Status, Lead Source, Client Type, follow-up dates, Follow-Up Journey Status, Auto Follow-Up, Number of Client Enquiries and Latest Enquiry" />
    </section>
  );
}

/* ---------- where enquiries came in ---------- */

export function ZOrigins({ d }: { d: ZohoOk }) {
  const e = d.enquiries;
  const list = top(e.byList);
  return (
    <section className="panel" aria-labelledby="zor-h">
      <h3 id="zor-h" className="panel-title">
        Lists and forms
      </h3>
      <p className="muted panel-sub">How the {count(e.total)} enquiries were added, and what they asked about</p>
      <InShort>
        {list ? (
          <>
            <strong>{count(e.byList.reduce((n, x) => n + x.count, 0))}</strong> enquiries came in from imported lists, the largest “{list.label}” ({count(list.count)}).{" "}
          </>
        ) : null}
        {count(e.linkedToClient)} of {count(e.total)} are linked to a client record.
      </InShort>
      <div className="zsrc">
        {e.byList.length > 0 && (
          <div>
            <h4 className="sub-h">Imported lists</h4>
            <RankBars items={e.byList} />
          </div>
        )}
        {e.byClientType.length > 0 && (
          <div>
            <h4 className="sub-h">Buyer, seller or tenant</h4>
            <RankBars items={e.byClientType} />
          </div>
        )}
        {e.byForm.length > 0 && (
          <div>
            <h4 className="sub-h">Ad form</h4>
            <RankBars items={e.byForm} />
          </div>
        )}
      </div>
      {e.rounds.length > 0 && (
        <>
          <h4 className="sub-h">Calling-round notes filled in</h4>
          <RankBars items={e.rounds.map((r) => ({ label: r.label, count: r.filled }))} />
          <p className="zhint">One column per calling round in Zoho; the bar counts enquiries with a note in that round.</p>
        </>
      )}
      <ChartSource from="Zoho CRM" detail="Enquiries: Client Type (lists), form name, area of interest, Client link and dated remarks" />
    </section>
  );
}

/* ---------- calls, meetings and site visits ---------- */

export function ZFieldWork({ d }: { d: ZohoOk }) {
  const a = d.activity;
  const v = a.visits;
  const m = d.deals.money;
  return (
    <section className="panel" aria-labelledby="zfw-h">
      <h3 id="zfw-h" className="panel-title">
        Calls, visits and offers
      </h3>
      <p className="muted panel-sub">Status as entered in Zoho · team totals</p>
      {(a.calls.overdue > 0 || (v && v.notUpdated > 0)) && (
        <InShort>
          {a.calls.overdue > 0 && (
            <>
              <strong>{count(a.calls.overdue)}</strong> scheduled call{a.calls.overdue === 1 ? " is" : "s are"} overdue.{" "}
            </>
          )}
          {v && v.notUpdated > 0 && (
            <>
              <strong>{count(v.notUpdated)}</strong> site visit{v.notUpdated === 1 ? "’s" : "s’"} time has passed but {v.notUpdated === 1 ? "it still says" : "they still say"} Scheduled.
            </>
          )}
        </InShort>
      )}
      <div className="zsrc">
        {a.calls.byStatus.length > 0 && (
          <div>
            <h4 className="sub-h">Calls, by status</h4>
            <RankBars items={a.calls.byStatus} />
            <p className="zmini">
              {count(a.calls.scheduledInCrm)} scheduled in Zoho · {count(a.calls.withAgenda)} with an agenda written
            </p>
          </div>
        )}
        {a.calls.byPurpose.length > 0 && (
          <div>
            <h4 className="sub-h">Why the calls were made</h4>
            <RankBars items={a.calls.byPurpose} />
          </div>
        )}
        {(a.followUps?.byType.length ?? 0) > 0 && (
          <div>
            <h4 className="sub-h">How follow-ups were done</h4>
            <RankBars items={a.followUps!.byType} />
            <p className="zmini">From the follow-up log’s “Follow-Up Type”</p>
          </div>
        )}
        {v && v.byStatus.length > 0 && (
          <div>
            <h4 className="sub-h">Site visits</h4>
            <RankBars items={v.byStatus} />
            <p className="zmini">{count(v.upcoming)} coming up</p>
          </div>
        )}
        {a.meetings.byVenue.length > 0 && (
          <div>
            <h4 className="sub-h">Where meetings happen</h4>
            <RankBars items={a.meetings.byVenue} />
          </div>
        )}
        {a.offerStatus.length > 0 && (
          <div>
            <h4 className="sub-h">Offers</h4>
            <RankBars items={a.offerStatus} />
            {a.offerValue > 0 && <p className="zmini">Accepted offers total {compactRupees(a.offerValue)}</p>}
          </div>
        )}
        {d.deals.byType.length > 0 && (
          <div>
            <h4 className="sub-h">Deals, by type</h4>
            <RankBars items={d.deals.byType} />
          </div>
        )}
      </div>
      {(m.agreedWon > 0 || m.commissionAll > 0 || m.booking > 0) && (
        <dl className="soc-stats zmoney">
          <div>
            <dt>Agreed price, won</dt>
            <dd>{m.agreedWon ? compactRupees(m.agreedWon) : <Nil />}</dd>
          </div>
          <div>
            <dt>Commission, won</dt>
            <dd>{m.commissionWon ? compactRupees(m.commissionWon) : <Nil />}</dd>
          </div>
          <div>
            <dt>Commission, all deals</dt>
            <dd>{m.commissionAll ? compactRupees(m.commissionAll) : <Nil />}</dd>
          </div>
          <div>
            <dt>Booking amounts</dt>
            <dd>{m.booking ? compactRupees(m.booking) : <Nil />}</dd>
          </div>
        </dl>
      )}
      <ChartSource
        from="Zoho CRM"
        detail={`Calls: status, purpose, scheduled in CRM and agenda (counted); Follow-Up type; Showings; Meetings: venue; Offers; Deals: type, agreed price, commission, booking${a.notes !== null ? ` · ${count(a.notes)} notes in Zoho` : ""}`}
      />
    </section>
  );
}

/* ---------- is Zoho filled in properly? ---------- */

export function ZHealth({ d }: { d: ZohoOk }) {
  const rows = d.health.map((h) => ({ ...h, p: pct(h.filled, h.total), weak: h.total > 0 && (pct(h.filled, h.total) < 80 || h.offList.length > 0) }));
  const weak = rows.filter((r) => r.weak);
  return (
    <section className="panel" aria-labelledby="zhl-h">
      <h3 id="zhl-h" className="panel-title">
        Is Zoho filled in properly?
      </h3>
      <p className="muted panel-sub">How many records fill each key field, and values typed in that aren’t one of the dropdown’s options</p>
      <InShort>
        {weak.length === 0 ? (
          <>Every key field is at least 80% filled and uses its dropdown options.</>
        ) : (
          <>
            <strong>{weak.length}</strong> of {rows.length} key fields need tidying. Values outside the dropdown split one group into several in reports, so the team should pick from the list.
          </>
        )}
      </InShort>
      <ul className="wl-list zh-list">
        {rows.map((r) => (
          <li key={`${r.module}-${r.field}`} className={r.weak ? "is-stale" : ""}>
            <span className="wl-n">{r.p}%</span>
            <span className="wl-l">
              {r.module} · {r.field}
              <span className="muted"> · {count(r.filled)} of {count(r.total)} filled</span>
              <Ticks share={r.total ? r.filled / r.total : 0} of={1} color={r.weak ? "var(--warning)" : "var(--ramp-3)"} />
              {r.offList.length > 0 && (
                <span className="zh-off">
                  Not in the dropdown: {r.offList.map((o) => `${o.label} (${count(o.count)})`).join(", ")}
                </span>
              )}
            </span>
            <span className="wl-when">
              <StatusIcon level={r.weak ? "warn" : "ok"} size={14} />
              {r.weak ? "Needs tidying" : "Good"}
            </span>
          </li>
        ))}
      </ul>
      <p className="zhint">“Warm Lead” and “warm” are counted as Warm everywhere on this page, so the charts stay right while the records are tidied.</p>
      <ChartSource from="Zoho CRM" detail="field settings (dropdown options) compared with every record’s value" />
    </section>
  );
}
