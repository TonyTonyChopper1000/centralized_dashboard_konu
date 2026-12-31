import { useEffect, useSyncExternalStore } from "react";
import type { ZohoSummary } from "../api/zoho";
import type { Alert, Metric, Team } from "./data";
import { ago, count, type Change } from "./meta";
import { apiFetch } from "./session";

export type ZohoOk = Extract<ZohoSummary, { ok: true }>;

type State = {
  data: ZohoOk | null;
  error: string | null;
  loading: boolean;
  checkedAt: number | null; // when the numbers on screen were read; a failed read never moves it
  changes: Change[];
  changedKeys: string[];
};

const POLL_MS = 2 * 60_000; // how often an open page asks again
export const MAX_AGE_MS = 30 * 60_000; // older than this is never shown: it is dropped and read again straight from Zoho
const TIMEOUT_MS = 90_000; // a request that hangs (a laptop waking up) must not block the next one
const STORE_KEY = "konu.zoho.snapshot.v1";

let state: State = {
  data: null,
  error: null,
  loading: false,
  checkedAt: null,
  changes: [],
  changedKeys: [],
};
const listeners = new Set<() => void>();
const emit = (next: Partial<State>) => {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
};

/* ---------- the pipeline, in order: every step is a count from Zoho ---------- */

export const statusCount = (d: ZohoOk, ...names: string[]) =>
  d.enquiries.byStatus
    .filter((s) => names.includes(s.label))
    .reduce((n, s) => n + s.count, 0);

export function pipelineSteps(d: ZohoOk) {
  return [
    {
      k: "enq",
      label: "Enquiries",
      n: d.enquiries.total,
      note: `${d.enquiries.new7} this week`,
    },
    {
      k: "worked",
      label: "Given a status",
      n: d.enquiries.worked,
      note: "Called and rated",
    },
    {
      k: "warm",
      label: "Warm or hot",
      n: statusCount(d, "Warm", "Hot"),
      note: "Worth chasing",
    },
    {
      k: "visits",
      label: "Site visits",
      n: d.activity.siteVisits ?? 0,
      note: "Booked in Zoho",
    },
    {
      k: "offers",
      label: "Offers",
      n: d.activity.offers ?? 0,
      note: "Made on a listing",
    },
    {
      k: "won",
      label: "Deals won",
      n: d.deals.won,
      note: `${d.deals.open} still open`,
    },
  ];
}

/* ---------- what moved since the last check ---------- */

type Snapshot = {
  steps: Record<string, number>;
  stages: Record<string, number>;
  calls: number;
  logs: number;
};

function snapshot(d: ZohoOk): Snapshot {
  return {
    steps: Object.fromEntries(pipelineSteps(d).map((s) => [s.k, s.n])),
    stages: Object.fromEntries(d.deals.stages.map((s) => [s.stage, s.count])),
    calls: d.activity.calls.total,
    logs: d.activity.followUpLogs ?? 0,
  };
}

function diff(
  prev: Snapshot,
  d: ZohoOk,
): { changes: Change[]; keys: string[] } {
  const now = snapshot(d);
  const changes: Change[] = [];
  const keys: string[] = [];
  const words: Record<string, string> = {
    enq: "new enquiries",
    worked: "more enquiries given a status",
    warm: "more warm or hot leads",
    visits: "site visits booked",
    offers: "offers made",
    won: "deals won",
  };
  for (const [k, n] of Object.entries(now.steps)) {
    const delta = n - (prev.steps[k] ?? 0);
    if (delta > 0) {
      changes.push({
        key: `z-${k}`,
        text: `${count(delta)} ${words[k]}`,
        tone: "up",
      });
      keys.push(k);
    } else if (delta < 0 && k === "warm") {
      changes.push({
        key: "z-warm-down",
        text: `${count(-delta)} fewer warm or hot leads`,
        tone: "down",
      });
      keys.push(k);
    }
  }
  for (const [st, n] of Object.entries(now.stages)) {
    const delta = n - (prev.stages[st] ?? 0);
    if (delta > 0 && !/won/i.test(st)) {
      changes.push({
        key: `z-stage-${st}`,
        text: `${delta} deal${delta > 1 ? "s" : ""} moved to ${st}`,
        tone: /lost/i.test(st) ? "down" : "up",
      });
      keys.push("deals");
    }
  }
  if (now.calls > prev.calls) {
    changes.push({
      key: "z-calls",
      text: `${count(now.calls - prev.calls)} calls logged`,
      tone: "info",
    });
    keys.push("calls");
  }
  if (now.logs > prev.logs) {
    changes.push({
      key: "z-logs",
      text: `${count(now.logs - prev.logs)} follow-ups logged`,
      tone: "info",
    });
    keys.push("logs");
  }
  return { changes, keys };
}

function readSnapshot(): Snapshot | null {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    return raw ? (JSON.parse(raw) as Snapshot) : null;
  } catch {
    return null;
  }
}
function saveSnapshot(s: Snapshot) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(s));
  } catch {
    /* private mode */
  }
}

/* ---------- fetching ---------- */

let inflight: Promise<void> | null = null;
let triedAt = 0;

// one read of /api/zoho: never a browser copy, and given up on after TIMEOUT_MS whatever it is stuck on
export async function readZoho(query = ""): Promise<ZohoOk> {
  let timer = 0;
  const late = new Promise<never>((_, no) => {
    timer = window.setTimeout(() => no(new Error("Zoho took too long to answer")), TIMEOUT_MS);
  });
  try {
    const r = await Promise.race([apiFetch(`/api/zoho${query}`, { cache: "no-store" }), late]);
    const body = (await Promise.race([r.json().catch(() => null), late])) as ZohoSummary | null;
    if (!body) throw new Error(`Server returned ${r.status}`);
    if (!body.ok) throw new Error(body.error);
    return body;
  } finally {
    window.clearTimeout(timer);
  }
}

export const tooOld = (at: number | null) => at !== null && Date.now() - at >= MAX_AGE_MS;

export function refreshZoho(force = false) {
  if (inflight) return inflight;
  triedAt = Date.now();
  emit({ loading: true });
  inflight = readZoho(force ? "?fresh=1" : "")
    .then((body) => {
      const prev = state.data ? snapshot(state.data) : readSnapshot();
      const { changes, keys } = prev
        ? diff(prev, body)
        : { changes: [], keys: [] };
      saveSnapshot(snapshot(body));
      emit({
        data: body,
        error: null,
        checkedAt: Date.now(),
        changes: changes.length ? changes : state.changes,
        changedKeys: keys,
      });
    })
    .catch((e: unknown) =>
      emit({
        error: e instanceof Error ? e.message : "Could not reach Zoho",
      }),
    )
    .finally(() => {
      inflight = null;
      emit({ loading: false });
    });
  return inflight;
}

// Drops numbers past MAX_AGE_MS, then reads again if the last try is `wait` old. With nothing recent on screen the
// read skips the server's copy too.
function check(wait: number) {
  if (tooOld(state.checkedAt))
    emit({ data: null, checkedAt: null, changes: [], changedKeys: [] });
  if (document.visibilityState === "visible" && Date.now() - triedAt >= wait)
    refreshZoho(state.checkedAt === null);
}

let started = false;
function start() {
  if (started) return;
  started = true;
  refreshZoho();
  // a short beat, so a computer that slept or a throttled tab catches up within seconds
  window.setInterval(() => check(POLL_MS), 10_000);
  const back = () => check(60_000);
  document.addEventListener("visibilitychange", back);
  window.addEventListener("pageshow", back);
  window.addEventListener("online", () => check(5_000));
}

export function useZoho(): State {
  useEffect(start, []);
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => state,
  );
}

export function liveZohoAlerts(d: ZohoOk): Alert[] {
  return d.alerts.map((a) => ({
    id: a.id,
    team: "sales",
    level: a.level,
    text: a.text,
    ago: ago(d.checkedAt),
    source: "Zoho CRM",
    since: d.checkedAt,
  }));
}

/* Zoho's numbers on the Sales card: CRM enquiries replace the ad-sheet follow-up figure */
export function withZoho(t: Team, d: ZohoOk, alerts: Alert[]): Team {
  const metric: Metric = {
    label: "CRM enquiries",
    value: count(d.enquiries.total),
    note: `${d.enquiries.new7} this week · ${statusCount(d, "Warm", "Hot")} warm`,
  };
  const metrics = [...t.metrics];
  const i = metrics.findIndex((m) => m.label === "Ad leads followed up");
  if (i >= 0) metrics[i] = metric;
  else metrics.unshift(metric);
  const mine = alerts.filter((a) => a.team === "sales");
  const worst = mine.find((a) => a.level === "bad") ?? mine[0];
  const rank = { ok: 0, soon: 0, warn: 1, bad: 2 } as const;
  const fromAlerts = worst ? worst.level : "ok";
  return rank[fromAlerts] > rank[t.status] && worst
    ? { ...t, status: fromAlerts, headline: worst.text, metrics }
    : { ...t, metrics };
}
