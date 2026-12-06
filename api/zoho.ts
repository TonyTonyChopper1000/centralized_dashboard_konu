// Zoho CRM, read-only. GET /api/zoho returns sales totals for the dashboard; ?check=1 returns the
// CRM's structure (every module, field, dropdown option and count); ?check=1&module=Leads shows how
// each of that module's columns is filled; ?check=full does both for every module. Neither sends names, phone numbers or e-mails.
//
// Env: ZOHO_CLIENT_ID, ZOHO_CLIENT_SECRET, ZOHO_REFRESH_TOKEN,
//      ZOHO_ACCOUNTS_URL (default https://accounts.zoho.in), ZOHO_API_DOMAIN (default https://www.zohoapis.in)

type Env = Record<string, string | undefined>;

const ACCOUNTS = new Set([
  "accounts.zoho.in",
  "accounts.zoho.com",
  "accounts.zoho.eu",
  "accounts.zoho.com.au",
  "accounts.zoho.jp",
]);
const APIS = new Set([
  "www.zohoapis.in",
  "www.zohoapis.com",
  "www.zohoapis.eu",
  "www.zohoapis.com.au",
  "www.zohoapis.jp",
]);
const REQUIRED = [
  "ZOHO_CLIENT_ID",
  "ZOHO_CLIENT_SECRET",
  "ZOHO_REFRESH_TOKEN",
] as const;

export type ZohoField = {
  api: string;
  label: string;
  type: string;
  custom?: boolean;
  options?: string[];
  lookup?: string;
};
// how one column is actually used: how many records fill it, and for dropdowns how often each option is picked
export type ZohoFieldUse = {
  api: string;
  label: string;
  type: string;
  filled: number;
  values?: { label: string; count: number }[];
  unused?: string[];
};
export type ZohoProfile =
  | { ok: true; checkedAt: string; module: string; total: number | null; read: number; fields: ZohoFieldUse[] }
  | { ok: false; error: string; step?: string; missing?: string[] };
export type ZohoModuleInfo = {
  module: string;
  count: number | null;
  fields: ZohoField[];
  error?: string;
};
export type ZohoCheck =
  | {
      ok: true;
      checkedAt: string;
      apiDomain: string;
      scopes: string[];
      modules: { api: string; label: string }[];
      users: number | null;
      detail: ZohoModuleInfo[];
    }
  | { ok: false; error: string; step?: string; missing?: string[] };

function origin(
  raw: string | undefined,
  fallback: string,
  allowed: Set<string>,
  name: string,
) {
  const u = new URL((raw?.trim() || fallback).replace(/\/+$/, ""));
  if (u.protocol !== "https:" || !allowed.has(u.hostname))
    throw new Error(`${name} must be a Zoho address such as ${fallback}`);
  return u.origin;
}

let tokenCache: { token: string; expires: number; scopes: string[] } | null =
  null;

export async function zohoToken(env: Env) {
  if (tokenCache && Date.now() < tokenCache.expires - 60_000) return tokenCache;
  const accounts = origin(
    env.ZOHO_ACCOUNTS_URL,
    "https://accounts.zoho.in",
    ACCOUNTS,
    "ZOHO_ACCOUNTS_URL",
  );
  const res = await fetch(`${accounts}/oauth/v2/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: env.ZOHO_REFRESH_TOKEN!.trim(),
      client_id: env.ZOHO_CLIENT_ID!.trim(),
      client_secret: env.ZOHO_CLIENT_SECRET!.trim(),
    }).toString(),
    signal: AbortSignal.timeout(12_000),
  });
  const body = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
    scope?: string;
    error?: string;
  };
  if (!body.access_token) {
    const hint: Record<string, string> = {
      invalid_client:
        "Client ID or secret is wrong, or the client is in a different Zoho data centre",
      invalid_code:
        "Refresh token is invalid or was made by a different client",
      invalid_client_secret: "Client secret is wrong",
    };
    throw new Error(
      `Zoho sign-in failed: ${hint[body.error ?? ""] ?? body.error ?? `HTTP ${res.status}`}`,
    );
  }
  tokenCache = {
    token: body.access_token,
    expires: Date.now() + (body.expires_in ?? 3600) * 1000,
    scopes: body.scope?.split(/[ ,]+/).filter(Boolean) ?? [],
  };
  return tokenCache;
}

async function zget<T>(api: string, token: string, path: string): Promise<T> {
  const res = await fetch(`${api}/crm/v8${path}`, {
    headers: { Authorization: `Zoho-oauthtoken ${token}` },
    signal: AbortSignal.timeout(15_000),
  });
  if (res.status === 204) return {} as T; // Zoho answers 204 when a list is empty
  const body = (await res.json().catch(() => ({}))) as T & {
    code?: string;
    message?: string;
  };
  if (!res.ok)
    throw new Error(
      `${body.code ?? `HTTP ${res.status}`}${body.message ? `: ${body.message}` : ""}`,
    );
  return body;
}

async function moduleInfo(
  api: string,
  token: string,
  module: string,
): Promise<ZohoModuleInfo> {
  try {
    const [fields, count] = await Promise.all([
      zget<{
        fields?: {
          api_name: string;
          field_label: string;
          data_type: string;
          custom_field?: boolean;
          pick_list_values?: { display_value: string }[];
          lookup?: { module?: { api_name?: string } };
        }[];
      }>(api, token, `/settings/fields?module=${module}`),
      zget<{ count?: number }>(api, token, `/${module}/actions/count`).catch(
        () => ({ count: undefined }),
      ),
    ]);
    return {
      module,
      // an empty module comes back as 204 with no body: that is a count of 0; a failed call stays unknown
      count: count.count ?? ("count" in count ? null : 0),
      fields: (fields.fields ?? []).map((f) => ({
        api: f.api_name,
        label: f.field_label,
        type: f.data_type,
        ...(f.custom_field ? { custom: true } : {}),
        ...(/picklist/.test(f.data_type)
          ? { options: (f.pick_list_values ?? []).map((p) => p.display_value) }
          : {}),
        ...(f.lookup?.module?.api_name ? { lookup: f.lookup.module.api_name } : {}),
      })),
    };
  } catch (e) {
    return {
      module,
      count: null,
      fields: [],
      error: e instanceof Error ? e.message : "Could not read",
    };
  }
}

export async function checkZoho(env: Env): Promise<ZohoCheck> {
  const missing = REQUIRED.filter((k) => !env[k]?.trim());
  if (missing.length)
    return {
      ok: false,
      step: "settings",
      error: "Zoho details are not set",
      missing,
    };
  let api: string;
  try {
    api = origin(
      env.ZOHO_API_DOMAIN,
      "https://www.zohoapis.in",
      APIS,
      "ZOHO_API_DOMAIN",
    );
  } catch (e) {
    return { ok: false, step: "settings", error: (e as Error).message };
  }
  let tok: Awaited<ReturnType<typeof zohoToken>>;
  try {
    tok = await zohoToken(env);
  } catch (e) {
    return { ok: false, step: "sign-in", error: (e as Error).message };
  }
  try {
    const mods = await zget<{
      modules?: {
        api_name: string;
        module_name?: string;
        plural_label?: string;
        api_supported?: boolean;
      }[];
    }>(api, tok.token, "/settings/modules");
    const modules = (mods.modules ?? [])
      .filter((m) => m.api_supported !== false)
      .map((m) => ({
        api: m.api_name,
        label: m.plural_label ?? m.module_name ?? m.api_name,
      }));
    const users = await zget<{ users?: unknown[]; info?: { count?: number } }>(
      api,
      tok.token,
      "/users?type=ActiveUsers&per_page=200",
    ).catch(() => null);
    // every module the API can read, five at a time to stay inside Zoho's rate limit
    const detail: ZohoModuleInfo[] = [];
    for (let i = 0; i < modules.length; i += 5)
      detail.push(
        ...(await Promise.all(
          modules.slice(i, i + 5).map((m) => moduleInfo(api, tok.token, m.api)),
        )),
      );
    return {
      ok: true,
      checkedAt: new Date().toISOString(),
      apiDomain: api,
      scopes: tok.scopes,
      modules,
      users: users?.users?.length ?? null,
      detail,
    };
  } catch (e) {
    return {
      ok: false,
      step: "read",
      error: `Signed in, but reading the CRM failed: ${(e as Error).message}`,
    };
  }
}

/* ---------- Sales summary: totals only, for the dashboard ---------- */

export type ZCount = { label: string; count: number };
export type ZStage = {
  stage: string;
  count: number;
  value: number;
  kind: "open" | "won" | "lost";
};
export type ZohoAlert = { id: string; level: "warn" | "bad"; text: string };
export type ZohoSummary =
  | {
      ok: true;
      checkedAt: string;
      lastChange: string | null;
      // Zoho's client list (Contacts): every person, enquiry or not
      clients: {
        total: number;
        new30: number;
        byStatus: ZCount[];
        bySource: ZCount[]; // a client tagged with two sources counts once in each
        byPropertyType: ZCount[];
        byLocation: ZCount[];
        byList: ZCount[]; // imported lead lists, typed into the Client Type field
        byClientType: ZCount[]; // Buyer, Seller, Tenant and the other real client types
        byCampaign: ZCount[];
        followUpOpen: number; // last follow-up marked Not Completed
        followUpDone: number;
        lastFollowUp: string | null;
        nextDue: number; // next follow-up date set and still ahead
        nextOverdue: number; // next follow-up date set and already passed
        siteVisitDone: number;
        withEnquiry: number;
      } | null;
      // how well the key fields are filled, and values typed in that are not one of the dropdown's options
      health: {
        module: string;
        field: string;
        filled: number;
        total: number;
        offList: ZCount[];
      }[];
      enquiries: {
        total: number;
        converted: number;
        new7: number;
        new30: number;
        prev30: number;
        worked: number;
        untouched: number;
        quiet14: number;
        weekly: { week: string; count: number }[];
        byStatus: ZCount[];
        bySource: ZCount[];
        byCampaign: ZCount[];
        byInterest: ZCount[];
        byPlatform: ZCount[];
        lost: number; // enquiries marked lost, not interested, junk and the like
        lostReasons: ZCount[]; // from the Leads lost-reason field, when there is one
        lastLost: string | null;
        byList: ZCount[]; // imported lead lists, typed into the Client Type field
        byClientType: ZCount[];
        byForm: ZCount[];
        byArea: ZCount[]; // the "which area are you interested in" answer on the lead form
        linkedToClient: number;
        // the dated note columns added for each calling round, and how many enquiries each has a note in
        rounds: { label: string; filled: number }[];
      };
      deals: {
        total: number;
        open: number;
        openValue: number;
        weighted: number;
        won: number;
        wonValue: number;
        lost: number;
        lostValue: number;
        withAmount: number;
        stages: ZStage[];
        lossReasons: ZCount[];
        closingSoon: number;
        pastClose: number;
        stuck14: number;
        // freshness: when a deal last moved to won / lost, so stale data is visible
        won30: number;
        lost30: number;
        lastWon: string | null;
        lastLost: string | null;
        byType: ZCount[];
        // money fields the team fills in instead of Amount
        money: {
          agreedWon: number; // Final Accepted Price on won deals
          agreedCount: number;
          booking: number; // Booking Amount, all deals
          bookingCount: number;
          commissionWon: number; // Company Net Commission on won deals
          commissionAll: number;
        };
      };
      activity: {
        calls: {
          total: number;
          last30: number;
          prev30: number;
          avgMinutes: number | null;
          byResult: ZCount[];
          byType: ZCount[];
          byStatus: ZCount[]; // Completed, Cancelled, Overdue, Scheduled
          byPurpose: ZCount[];
          overdue: number;
          weekly: { week: string; count: number }[];
        };
        meetings: { last30: number; next7: number; byVenue: ZCount[] };
        tasks: { open: number; overdue: number };
        siteVisits: number | null;
        offers: number | null;
        followUpLogs: number | null;
        visits: { byStatus: ZCount[]; upcoming: number; notUpdated: number } | null;
        offerStatus: ZCount[];
        offerValue: number;
        notes: number | null;
        // the follow-up log itself: when entries were made and why (null when the module can't be read)
        followUps: {
          daily: { date: string; count: number }[]; // last 30 days, India time, oldest first
          last7: number;
          prev7: number;
          last: string | null; // newest entry
          reasonField: string | null; // the CRM field the reasons come from
          reasons: ZCount[];
        } | null;
      };
      alerts: ZohoAlert[];
    }
  | { ok: false; error: string; step?: string; missing?: string[] };

type Row = Record<string, unknown>;
type PickField = {
  api_name: string;
  field_label?: string;
  data_type: string;
  pick_list_values?: {
    display_value: string;
    actual_value?: string;
    forecast_type?: string;
    probability?: number;
  }[];
};

const DAY = 86_400_000;
const LEAD_FIELDS = [
  "Created_Time",
  "Modified_Time",
  "Lead_Source",
  "Client_Status",
  "Lead_Type",
  "Converted__s",
  "campaign_name",
  "platform",
  "is_organic",
  "KONU_Property_Type",
  "I_m_interested_in",
  "Property_Category",
  "Last_Activity_Time",
  "Client",
  "which_area_are_you_interested_in",
  "form_name",
  "Lost_Reason",
  "Reason_for_Lost",
  "Lost_Reason__s",
  "Reason_For_Loss__s",
];
const DEAL_FIELDS = [
  "Created_Time",
  "Modified_Time",
  "Stage",
  "Amount",
  "Probability",
  "Closing_Date",
  "Reason_For_Loss__s",
  "Stage_Modified_Time",
  "Last_Activity_Time",
  "Type",
  "Final_Accepted_Price",
  "Booking_Amount",
  "Company_Net_Commission_Amount",
];
const CONTACT_FIELDS = [
  "Created_Time",
  "Modified_Time",
  "Client_Status",
  "Lead_Source",
  "Property_Type",
  "Preferred_Locations",
  "Client_Type",
  "Campaign_Name",
  "Follow_Up_Status",
  "Follow_Up_Date",
  "Next_Follow_Up_Date",
  "Site_Vist_Completed",
  "Recent_Inquiry",
];
const CALL_FIELDS = [
  "Call_Start_Time",
  "Call_Duration_in_seconds",
  "Call_Result",
  "Call_Type",
  "Outgoing_Call_Status",
  "Call_Purpose",
];

async function allRows(
  api: string,
  token: string,
  module: string,
  want: string[],
  known: Set<string> | null,
): Promise<Row[]> {
  const fields = (known ? want.filter((f) => known.has(f)) : want).join(",");
  const rows: Row[] = [];
  let pageToken: string | undefined;
  for (let page = 1; page <= 50; page++) {
    const q = new URLSearchParams({
      fields,
      per_page: "200",
      ...(pageToken ? { page_token: pageToken } : { page: String(page) }),
    });
    const body = await zget<{
      data?: Row[];
      info?: { more_records?: boolean; next_page_token?: string };
    }>(api, token, `/${module}?${q}`);
    rows.push(...(body.data ?? []));
    if (!body.info?.more_records) break;
    pageToken = body.info.next_page_token ?? undefined;
  }
  // a record that shifts between pages while they are read must count once
  const seen = new Set<string>();
  return rows.filter((r) => {
    const id = r.id === undefined || r.id === null ? "" : String(r.id);
    if (!id) return true;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

async function fieldMeta(api: string, token: string, module: string) {
  const body = await zget<{ fields?: PickField[] }>(
    api,
    token,
    `/settings/fields?module=${module}`,
  ).catch(() => ({ fields: [] as PickField[] }));
  const list = body.fields ?? [];
  return {
    names: list.length ? new Set(list.map((f) => f.api_name)) : null,
    list,
    pick: (name: string) =>
      list.find((f) => f.api_name === name)?.pick_list_values ?? [],
  };
}

const text = (v: unknown): string =>
  typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "";
const isNone = (s: string) =>
  !s || s === "-None-" || s.toLowerCase() === "none";
const time = (v: unknown) => {
  const t = Date.parse(text(v));
  return Number.isFinite(t) ? t : null;
};
const num = (v: unknown) =>
  (typeof v === "number" ? v : Number.parseFloat(text(v))) || 0;

function tally(
  values: string[],
  order: string[] = [],
  empty = "Not mentioned",
  top = 0,
): ZCount[] {
  const m = new Map<string, number>();
  for (const raw of values) {
    const k = isNone(raw) ? empty : raw;
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  const rank = (l: string) =>
    order.indexOf(l) === -1 ? 999 : order.indexOf(l);
  const list = [...m].map(([label, count]) => ({ label, count }));
  list.sort((a, b) =>
    order.length
      ? rank(a.label) - rank(b.label) || b.count - a.count
      : b.count - a.count,
  );
  if (!top || list.length <= top) return list;
  const rest = list.slice(top).reduce((n, c) => n + c.count, 0);
  return [...list.slice(0, top), { label: "Other", count: rest }];
}

const mondayOf = (t: number) => {
  const d = new Date(t + 5.5 * 3600_000); // India time
  const day = (d.getUTCDay() + 6) % 7;
  return new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day),
  )
    .toISOString()
    .slice(0, 10);
};
function weekly(times: (number | null)[], weeks = 12) {
  const now = Date.now();
  const out: { week: string; count: number }[] = [];
  for (let i = weeks - 1; i >= 0; i--)
    out.push({ week: mondayOf(now - i * 7 * DAY), count: 0 });
  for (const t of times) {
    if (t === null) continue;
    const w = out.find((x) => x.week === mondayOf(t));
    if (w) w.count++;
  }
  return out;
}

// "Warm Lead", "warm" and "Warm" are one status: drop a trailing "Lead" and fix the case
const tidyStatus = (s: string) => {
  if (isNone(s)) return "";
  const t = s.replace(/\s+leads?$/i, "").trim() || s.trim();
  return t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();
};
const values = (v: unknown): string[] => (Array.isArray(v) ? v.map(text) : [text(v)]).filter((x) => !isNone(x));
const optionsOf = (picks: { display_value: string; actual_value?: string }[]) =>
  new Set(picks.flatMap((p) => [p.display_value, p.actual_value ?? ""]).filter((x) => !isNone(x)));

// Sources are typed by hand and by imports ("fb", "Zoho CRM | Instagram"): split them, use one name for each
const SOURCE_ALIAS: Record<string, string> = { fb: "Facebook", facebook: "Facebook", ig: "Instagram", instagram: "Instagram", "meta ads": "Meta Ads", "zoho crm": "Added in Zoho" };
function sourcesOf(v: unknown): string[] {
  const parts = values(v)
    .flatMap((x) => x.split("|"))
    .map((x) => x.trim())
    .filter((x) => !isNone(x))
    .map((x) => SOURCE_ALIAS[x.toLowerCase()] ?? x);
  const real = parts.filter((x) => x !== "Added in Zoho");
  return [...new Set(real.length ? real : parts)];
}

// One CRM field: how many records fill it, and which typed-in values are not one of the dropdown's options
function fieldHealth(module: string, field: string, rows: Row[], key: string, options: Set<string> | null) {
  const filled = rows.filter((r) => (options ? values(r[key]).length > 0 : num(r[key]) > 0)).length;
  const off = options && options.size ? rows.flatMap((r) => values(r[key]).filter((x) => !options.has(x))) : [];
  return { module, field, filled, total: rows.length, offList: tally(off, [], "Not mentioned", 6) };
}

function stageKind(name: string, forecast?: string): ZStage["kind"] {
  const f = (forecast ?? "").toLowerCase();
  if (f.includes("won")) return "won";
  if (f.includes("lost")) return "lost";
  if (f && f !== "open") return "open";
  if (/closed\s*won|\bwon\b/i.test(name)) return "won";
  if (/lost/i.test(name)) return "lost";
  return "open";
}

type FieldInfo = { api_name: string; field_label?: string; data_type: string };

// The follow-up module's own fields decide where the reason lives; nothing is assumed about its name.
async function readFollowUps(api: string, token: string, now: number) {
  const meta = await zget<{ fields?: FieldInfo[] }>(api, token, "/settings/fields?module=Follow_Up_Entries");
  const fields = meta.fields ?? [];
  if (!fields.length) return null;
  const rank = [/reason/i, /purpose/i, /outcome|result|disposition/i, /follow.?up.?type|type|mode|status/i];
  const usable = fields.filter((f) => /picklist|multiselectpicklist|text/i.test(f.data_type) && !/name|owner|email|phone|mobile|description|remark|note|comment/i.test(`${f.api_name} ${f.field_label ?? ""}`));
  let reason: FieldInfo | undefined;
  for (const re of rank) {
    reason = usable.find((f) => re.test(f.api_name) || re.test(f.field_label ?? ""));
    if (reason) break;
  }
  const rows = await allRows(api, token, "Follow_Up_Entries", ["Created_Time", ...(reason ? [reason.api_name] : [])], new Set(fields.map((f) => f.api_name)));
  const ist = (t: number) => new Date(t + 5.5 * 3600_000).toISOString().slice(0, 10);
  const days = new Map<string, number>();
  for (let i = 29; i >= 0; i--) days.set(ist(now - i * DAY), 0);
  let last: number | null = null;
  let last7 = 0;
  let prev7 = 0;
  for (const r of rows) {
    const t = time(r.Created_Time);
    if (t === null) continue;
    if (last === null || t > last) last = t;
    const d = ist(t);
    if (days.has(d)) days.set(d, (days.get(d) ?? 0) + 1);
    if (now - t < 7 * DAY) last7++;
    else if (now - t < 14 * DAY) prev7++;
  }
  const values = reason
    ? rows.flatMap((r) => {
        const v = r[reason!.api_name];
        return Array.isArray(v) ? v.map(text) : [text(v)];
      })
    : [];
  return {
    daily: [...days].map(([date, count]) => ({ date, count })),
    last7,
    prev7,
    last: last === null ? null : new Date(last).toISOString(),
    reasonField: reason ? (reason.field_label ?? reason.api_name) : null,
    reasons: reason ? tally(values, [], "Not mentioned", 8) : [],
  };
}


// How one module's columns are really used, from its newest records (up to 2,000). Only counts leave the
// server: how many records fill each column and, for dropdowns, how often each option is chosen.
// Free text, names, phones and e-mails are counted, never returned.
export async function profileZoho(env: Env, module: string): Promise<ZohoProfile> {
  const missing = REQUIRED.filter((k) => !env[k]?.trim());
  if (missing.length) return { ok: false, step: "settings", error: "Zoho details are not set", missing };
  if (!/^[A-Za-z0-9_]{1,60}$/.test(module)) return { ok: false, step: "settings", error: "Module name is not valid" };
  let api: string;
  let tok: Awaited<ReturnType<typeof zohoToken>>;
  try {
    api = origin(env.ZOHO_API_DOMAIN, "https://www.zohoapis.in", APIS, "ZOHO_API_DOMAIN");
    tok = await zohoToken(env);
  } catch (e) {
    return { ok: false, step: "sign-in", error: (e as Error).message };
  }
  try {
    const info = await moduleInfo(api, tok.token, module);
    if (info.error) return { ok: false, step: "read", error: info.error };
    // Zoho returns at most 50 columns a request, so read the columns in groups and join by record id
    const readable = info.fields.filter((f) => !/^(subform|formula_ai|profileimage|imageupload|fileupload|textarea_rich)$/i.test(f.type));
    const groups: ZohoField[][] = [];
    for (let i = 0; i < readable.length; i += 49) groups.push(readable.slice(i, i + 49));
    const rows = new Map<string, Row>();
    // column groups are read side by side; each group pages through the same newest records
    await Promise.all(groups.map(async (g) => {
      let pageToken: string | undefined;
      for (let page = 1; page <= 10; page++) {
        const q = new URLSearchParams({
          fields: ["id", ...g.map((f) => f.api)].join(","),
          per_page: "200",
          sort_by: "Created_Time",
          sort_order: "desc",
          ...(pageToken ? { page_token: pageToken } : { page: String(page) }),
        });
        const body = await zget<{ data?: Row[]; info?: { more_records?: boolean; next_page_token?: string } }>(api, tok.token, `/${module}?${q}`);
        for (const r of body.data ?? []) rows.set(String(r.id), { ...(rows.get(String(r.id)) ?? {}), ...r });
        if (!body.info?.more_records) break;
        pageToken = body.info.next_page_token ?? undefined;
      }
    }));
    const list = [...rows.values()];
    const isFilled = (v: unknown) =>
      v !== null && v !== undefined && v !== false && !(typeof v === "string" && isNone(v.trim())) && !(Array.isArray(v) && v.length === 0);
    const fields: ZohoFieldUse[] = readable.map((f) => {
      const vals = list.map((r) => r[f.api]).filter(isFilled);
      const use: ZohoFieldUse = { api: f.api, label: f.label, type: f.type, filled: vals.length };
      if (f.options) {
        const picked = vals.flatMap((v) => (Array.isArray(v) ? v.map(text) : [text(v)]));
        use.values = tally(picked);
        const seen = new Set(picked);
        use.unused = f.options.filter((o) => !isNone(o) && !seen.has(o));
      } else if (f.type === "boolean") {
        use.values = tally(list.map((r) => (r[f.api] === true ? "Yes" : "No")));
      }
      return use;
    });
    return { ok: true, checkedAt: new Date().toISOString(), module, total: info.count, read: list.length, fields };
  } catch (e) {
    return { ok: false, step: "read", error: `Signed in, but reading ${module} failed: ${(e as Error).message}` };
  }
}

// Everything at once: the structure of every module, then column use for each module that has records
// (largest first, at most 20), three modules at a time.
export async function fullZoho(env: Env) {
  const structure = await checkZoho(env);
  if (!structure.ok) return structure;
  const busy = structure.detail
    .filter((m) => (m.count ?? 0) > 0 && !m.error)
    .sort((a, b) => (b.count ?? 0) - (a.count ?? 0))
    .slice(0, 20);
  const usage: ZohoProfile[] = [];
  for (let i = 0; i < busy.length; i += 3)
    usage.push(...(await Promise.all(busy.slice(i, i + 3).map((m) => profileZoho(env, m.module)))));
  return { ...structure, usage };
}

let summaryCache: { at: number; data: ZohoSummary } | null = null;

export async function zohoSummary(
  env: Env,
  force = false,
): Promise<ZohoSummary> {
  if (!force && summaryCache && Date.now() - summaryCache.at < 90_000)
    return summaryCache.data;
  const missing = REQUIRED.filter((k) => !env[k]?.trim());
  if (missing.length)
    return {
      ok: false,
      step: "settings",
      error: "Zoho details are not set",
      missing,
    };
  let api: string;
  try {
    api = origin(
      env.ZOHO_API_DOMAIN,
      "https://www.zohoapis.in",
      APIS,
      "ZOHO_API_DOMAIN",
    );
  } catch (e) {
    return { ok: false, step: "settings", error: (e as Error).message };
  }
  let token: string;
  try {
    token = (await zohoToken(env)).token;
  } catch (e) {
    return { ok: false, step: "sign-in", error: (e as Error).message };
  }
  try {
    const now = Date.now();
    const [leadMeta, dealMeta, callMeta] = await Promise.all([
      fieldMeta(api, token, "Leads"),
      fieldMeta(api, token, "Deals"),
      fieldMeta(api, token, "Calls"),
    ]);
    const count = (m: string) =>
      zget<{ count?: number }>(api, token, `/${m}/actions/count`)
        .then((c) => c.count ?? 0)
        .catch(() => null);
    // the team adds a dated note column for each calling round ("Remarks(29-09-2026)"); find them by the date in the name
    const DATED = /\d{1,2}[-/._]\d{1,2}[-/._]\d{2,4}/;
    const roundFields = leadMeta.list
      .filter((f) => /^(text|textarea)$/i.test(f.data_type) && DATED.test(`${f.field_label ?? ""} ${f.api_name}`))
      .slice(0, 10);
    const [
      leads,
      deals,
      calls,
      events,
      tasks,
      siteVisits,
      offers,
      followUpLogs,
    ] = await Promise.all([
      allRows(api, token, "Leads", [...LEAD_FIELDS, ...roundFields.map((f) => f.api_name)], leadMeta.names),
      allRows(api, token, "Deals", DEAL_FIELDS, dealMeta.names),
      allRows(api, token, "Calls", CALL_FIELDS, callMeta.names).catch(
        () => [] as Row[],
      ),
      allRows(api, token, "Events", ["Start_DateTime", "Meeting_Venue__s"], null).catch(
        () => [] as Row[],
      ),
      allRows(api, token, "Tasks", ["Status", "Due_Date"], null).catch(
        () => [] as Row[],
      ),
      count("Showings"),
      count("Offers"),
      count("Follow_Up_Entries"),
    ]);
    const followUps = await readFollowUps(api, token, now).catch(() => null);
    // second round, so no more than eight requests run at once
    const contactMeta = await fieldMeta(api, token, "Contacts");
    const [contacts, showings, offerRows, notes] = await Promise.all([
      contactMeta.names ? allRows(api, token, "Contacts", CONTACT_FIELDS, contactMeta.names).catch(() => null) : Promise.resolve(null),
      allRows(api, token, "Showings", ["Status", "Showing_DateTime"], null).catch(() => null),
      allRows(api, token, "Offers", ["Offer_Status", "Offer_Price"], null).catch(() => [] as Row[]),
      count("Notes"),
    ]);

    /* enquiries */
    const created = leads.map((l) => time(l.Created_Time));
    const inWindow = (t: number | null, from: number, to: number) =>
      t !== null && t >= now - from * DAY && t < now - to * DAY;
    // lead temperature: same word in any case is one status; coldest first
    const tidy = tidyStatus;
    const statusOrder = [
      "Not mentioned",
      "New",
      "Cold",
      "Warm",
      "Hot",
      ...leadMeta.pick("Client_Status").map((p) => tidy(p.display_value)),
    ];
    const statuses = leads.map((l) => tidy(text(l.Client_Status)));
    const firstStatus = statusOrder.find((s) => !isNone(s))?.toLowerCase();
    const worked = leads.filter((l) => {
      const s = text(l.Client_Status);
      return (
        l.Converted__s === true ||
        (!isNone(s) &&
          s.toLowerCase() !== firstStatus &&
          !/^new|not contacted|yet to/i.test(s))
      );
    }).length;
    const untouched = leads.filter((l) => {
      const c = time(l.Created_Time);
      const m = time(l.Modified_Time);
      return (
        l.Converted__s !== true &&
        isNone(text(l.Client_Status)) &&
        c !== null &&
        (m === null || m - c < 60_000)
      );
    }).length;
    const quiet14 = leads.filter((l) => {
      const last = time(l.Last_Activity_Time) ?? time(l.Modified_Time);
      return l.Converted__s !== true && last !== null && now - last > 14 * DAY;
    }).length;
    const interests = leads.flatMap((l) => {
      const v =
        l.I_m_interested_in ?? l.KONU_Property_Type ?? l.Property_Category;
      return Array.isArray(v) ? v.map(text) : [text(v)];
    });
    const LOST = /lost|not interested|not intrested|junk|dead|invalid|wrong|fake|spam|duplicate|reject|drop/i;
    const lostLeads = leads.filter((l) => LOST.test(text(l.Client_Status)));
    const lostLeadTimes = lostLeads.map((l) => time(l.Modified_Time)).filter((t): t is number => t !== null);
    const leadReason = (l: Row) => text(l.Lost_Reason ?? l.Reason_for_Lost ?? l.Lost_Reason__s ?? l.Reason_For_Loss__s);
    const leadTypes = optionsOf(leadMeta.pick("Lead_Type"));
    const leadTypeVals = leads.flatMap((l) => values(l.Lead_Type));
    const enquiries = {
      byList: tally(leadTypeVals.filter((v) => !leadTypes.has(v)), [], "Not mentioned", 8),
      byClientType: tally(leadTypeVals.filter((v) => leadTypes.has(v))),
      byForm: tally(leads.flatMap((l) => values(l.form_name)), [], "Not mentioned", 6),
      byArea: tally(
        leads.flatMap((l) => values(l.which_area_are_you_interested_in)).map((a) => a.replace(/_/g, " ").replace(/\s+/g, " ").trim()).map((a) => a.charAt(0).toUpperCase() + a.slice(1)),
        [],
        "Not mentioned",
        8,
      ),
      linkedToClient: leads.filter((l) => l.Client !== null && l.Client !== undefined && l.Client !== "").length,
      rounds: roundFields.map((f) => ({ label: f.field_label ?? f.api_name, filled: leads.filter((l) => values(l[f.api_name]).length > 0).length })),
      lost: lostLeads.length,
      lostReasons: lostLeads.some((l) => !isNone(leadReason(l))) ? tally(lostLeads.map(leadReason), [], "Not mentioned", 6) : [],
      lastLost: lostLeadTimes.length ? new Date(Math.max(...lostLeadTimes)).toISOString() : null,
      total: leads.length,
      converted: leads.filter((l) => l.Converted__s === true).length,
      new7: created.filter((t) => inWindow(t, 7, 0)).length,
      new30: created.filter((t) => inWindow(t, 30, 0)).length,
      prev30: created.filter((t) => inWindow(t, 60, 30)).length,
      worked,
      untouched,
      quiet14,
      weekly: weekly(created),
      byStatus: tally(statuses, statusOrder),
      bySource: tally(
        leads.map((l) => text(l.Lead_Source)),
        [],
        "Not mentioned",
        7,
      ),
      byCampaign: tally(
        leads.map((l) => text(l.campaign_name)).filter((s) => !isNone(s)),
        [],
        "Not mentioned",
        6,
      ),
      byInterest: tally(
        interests.filter((s) => !isNone(s)),
        [],
        "Not mentioned",
        6,
      ),
      byPlatform: tally(
        leads
          .map((l) =>
            l.is_organic === true ? "Organic" : text(l.platform).toLowerCase(),
          )
          .map(
            (p) =>
              ({
                fb: "Facebook",
                facebook: "Facebook",
                ig: "Instagram",
                instagram: "Instagram",
                an: "Audience Network",
                msg: "Messenger",
                wa: "WhatsApp",
              })[p] ?? p,
          )
          .filter((p) => !isNone(p)),
      ),
    };

    /* deals */
    const stagePicks = dealMeta.pick("Stage");
    const kindOf = (st: string) =>
      stageKind(
        st,
        stagePicks.find((p) => p.display_value === st || p.actual_value === st)
          ?.forecast_type,
      );
    const probOf = (d: Row) => {
      const p =
        num(d.Probability) ||
        stagePicks.find((x) => x.display_value === text(d.Stage))
          ?.probability ||
        0;
      return Math.max(0, Math.min(100, p)) / 100;
    };
    const byStage = new Map<string, ZStage>();
    for (const d of deals) {
      const st = text(d.Stage) || "No stage";
      const cur = byStage.get(st) ?? {
        stage: st,
        count: 0,
        value: 0,
        kind: kindOf(st),
      };
      cur.count++;
      cur.value += num(d.Amount);
      byStage.set(st, cur);
    }
    const order = stagePicks.map((p) => p.display_value);
    const kindRank = { open: 0, won: 1, lost: 2 };
    const stages = [...byStage.values()].sort(
      (a, b) =>
        kindRank[a.kind] - kindRank[b.kind] ||
        (order.indexOf(a.stage) + 1 || 999) -
          (order.indexOf(b.stage) + 1 || 999),
    );
    const openDeals = deals.filter((d) => kindOf(text(d.Stage)) === "open");
    const sum = (list: Row[]) => list.reduce((n, d) => n + num(d.Amount), 0);
    const wonDeals = deals.filter((d) => kindOf(text(d.Stage)) === "won");
    const lostDeals = deals.filter((d) => kindOf(text(d.Stage)) === "lost");
    const closeT = (d: Row) => time(`${text(d.Closing_Date)}T23:59:59+05:30`);
    const movedAt = (d: Row) => time(d.Stage_Modified_Time) ?? time(d.Modified_Time);
    const movedWithin = (d: Row, days: number) => {
      const t = movedAt(d);
      return t !== null && now - t < days * DAY;
    };
    const newest = (list: Row[]) => {
      const ts = list.map(movedAt).filter((t): t is number => t !== null);
      return ts.length ? new Date(Math.max(...ts)).toISOString() : null;
    };
    const dealsOut = {
      total: deals.length,
      open: openDeals.length,
      openValue: sum(openDeals),
      weighted: Math.round(
        openDeals.reduce((n, d) => n + num(d.Amount) * probOf(d), 0),
      ),
      won: wonDeals.length,
      wonValue: sum(wonDeals),
      lost: lostDeals.length,
      lostValue: sum(lostDeals),
      withAmount: deals.filter((d) => num(d.Amount) > 0).length,
      stages,
      lossReasons: tally(
        lostDeals.map((d) => text(d.Reason_For_Loss__s)),
        [],
        "Not mentioned",
      ),
      closingSoon: openDeals.filter((d) => {
        const t = closeT(d);
        return t !== null && t >= now && t < now + 30 * DAY;
      }).length,
      pastClose: openDeals.filter((d) => {
        const t = closeT(d);
        return t !== null && t < now;
      }).length,
      stuck14: openDeals.filter((d) => {
        const t = time(d.Stage_Modified_Time) ?? time(d.Modified_Time);
        return t !== null && now - t > 14 * DAY;
      }).length,
      won30: wonDeals.filter((d) => movedWithin(d, 30)).length,
      lost30: lostDeals.filter((d) => movedWithin(d, 30)).length,
      lastWon: newest(wonDeals),
      lastLost: newest(lostDeals),
      byType: tally(deals.map((d) => text(d.Type))),
      money: {
        agreedWon: wonDeals.reduce((n, d) => n + num(d.Final_Accepted_Price), 0),
        agreedCount: deals.filter((d) => num(d.Final_Accepted_Price) > 0).length,
        booking: deals.reduce((n, d) => n + num(d.Booking_Amount), 0),
        bookingCount: deals.filter((d) => num(d.Booking_Amount) > 0).length,
        commissionWon: wonDeals.reduce((n, d) => n + num(d.Company_Net_Commission_Amount), 0),
        commissionAll: deals.reduce((n, d) => n + num(d.Company_Net_Commission_Amount), 0),
      },
    };

    /* clients (Contacts) */
    let clients: Extract<ZohoSummary, { ok: true }>["clients"] = null;
    if (contacts) {
      const clientTypes = optionsOf(contactMeta.pick("Client_Type"));
      const typeVals = contacts.flatMap((c) => values(c.Client_Type));
      const fuTimes = contacts.map((c) => time(c.Follow_Up_Date)).filter((t): t is number => t !== null);
      const nextT = contacts.map((c) => time(c.Next_Follow_Up_Date)).filter((t): t is number => t !== null);
      const cStatusOrder = ["Not mentioned", "New", "Cold", "Warm", "Hot", ...contactMeta.pick("Client_Status").map((p) => tidy(p.display_value))];
      clients = {
        total: contacts.length,
        new30: contacts.filter((c) => inWindow(time(c.Created_Time), 30, 0)).length,
        byStatus: tally(contacts.map((c) => tidy(text(c.Client_Status))), cStatusOrder),
        bySource: tally(contacts.flatMap((c) => { const s = sourcesOf(c.Lead_Source); return s.length ? s : [""]; }), [], "Not mentioned", 7),
        byPropertyType: tally(contacts.flatMap((c) => values(c.Property_Type))),
        byLocation: tally(contacts.flatMap((c) => values(c.Preferred_Locations)).filter((x) => x.toLowerCase() !== "option"), [], "Not mentioned", 8),
        byList: tally(typeVals.filter((v) => !clientTypes.has(v)), [], "Not mentioned", 8),
        byClientType: tally(typeVals.filter((v) => clientTypes.has(v))),
        byCampaign: tally(contacts.flatMap((c) => values(c.Campaign_Name)), [], "Not mentioned", 6),
        followUpOpen: contacts.filter((c) => /not\s*completed/i.test(text(c.Follow_Up_Status))).length,
        followUpDone: contacts.filter((c) => /^completed$/i.test(text(c.Follow_Up_Status))).length,
        lastFollowUp: fuTimes.length ? new Date(Math.max(...fuTimes)).toISOString() : null,
        nextDue: nextT.filter((t) => t >= now).length,
        nextOverdue: nextT.filter((t) => t < now).length,
        siteVisitDone: contacts.filter((c) => c.Site_Vist_Completed === true).length,
        withEnquiry: contacts.filter((c) => c.Recent_Inquiry !== null && c.Recent_Inquiry !== undefined && c.Recent_Inquiry !== "").length,
      };
    }

    /* CRM data health */
    const health = [
      fieldHealth("Enquiries", "Client Status", leads, "Client_Status", optionsOf(leadMeta.pick("Client_Status"))),
      fieldHealth("Enquiries", "Enquiry Source", leads, "Lead_Source", optionsOf(leadMeta.pick("Lead_Source"))),
      fieldHealth("Enquiries", "Client Type", leads, "Lead_Type", leadTypes),
      ...(contacts
        ? [
            fieldHealth("Clients", "Client Status", contacts, "Client_Status", optionsOf(contactMeta.pick("Client_Status"))),
            fieldHealth("Clients", "Enquiry Source", contacts, "Lead_Source", optionsOf(contactMeta.pick("Lead_Source"))),
            fieldHealth("Clients", "Client Type", contacts, "Client_Type", optionsOf(contactMeta.pick("Client_Type"))),
            fieldHealth("Clients", "Property Type", contacts, "Property_Type", optionsOf(contactMeta.pick("Property_Type"))),
          ]
        : []),
      fieldHealth("Deals", "Amount", deals, "Amount", null),
    ];

    /* activity */
    const callTimes = calls.map((c) => time(c.Call_Start_Time));
    const secs = calls
      .map((c) => num(c.Call_Duration_in_seconds))
      .filter((n) => n > 0);
    const eventTimes = events.map((e) => time(e.Start_DateTime));
    const openTasks = tasks.filter(
      (t) => !/completed|done|closed/i.test(text(t.Status)),
    );
    const activity = {
      calls: {
        total: calls.length,
        last30: callTimes.filter((t) => inWindow(t, 30, 0)).length,
        prev30: callTimes.filter((t) => inWindow(t, 60, 30)).length,
        avgMinutes: secs.length
          ? Math.round(
              (secs.reduce((a, b) => a + b, 0) / secs.length / 60) * 10,
            ) / 10
          : null,
        byResult: tally(
          calls.map((c) => text(c.Call_Result)),
          [],
          "Not mentioned",
          6,
        ),
        byType: tally(calls.map((c) => text(c.Call_Type))),
        byStatus: tally(calls.map((c) => text(c.Outgoing_Call_Status)).filter((x) => !isNone(x))),
        byPurpose: tally(
          calls.map((c) => text(c.Call_Purpose)).filter((x) => !isNone(x)).map((x) => (/^follow.?up$/i.test(x) ? "Follow-up" : x)),
        ),
        overdue: calls.filter((c) => /overdue/i.test(text(c.Outgoing_Call_Status))).length,
        weekly: weekly(callTimes),
      },
      meetings: {
        byVenue: tally(events.map((e) => text(e.Meeting_Venue__s)).filter((x) => !isNone(x))),
        last30: eventTimes.filter((t) => inWindow(t, 30, 0)).length,
        next7: eventTimes.filter(
          (t) => t !== null && t >= now && t < now + 7 * DAY,
        ).length,
      },
      tasks: {
        open: openTasks.length,
        overdue: openTasks.filter((t) => {
          const d = time(`${text(t.Due_Date)}T23:59:59+05:30`);
          return d !== null && d < now;
        }).length,
      },
      siteVisits,
      offers,
      followUpLogs,
      visits: showings
        ? {
            byStatus: tally(showings.map((v) => text(v.Status))),
            upcoming: showings.filter((v) => { const t = time(v.Showing_DateTime); return t !== null && t >= now; }).length,
            // still "Scheduled" after the visit time has passed: the result was never entered
            notUpdated: showings.filter((v) => { const t = time(v.Showing_DateTime); return /scheduled/i.test(text(v.Status)) && t !== null && t < now; }).length,
          }
        : null,
      offerStatus: tally(offerRows.map((o) => text(o.Offer_Status))),
      offerValue: offerRows.filter((o) => /accept/i.test(text(o.Offer_Status))).reduce((n, o) => n + num(o.Offer_Price), 0),
      notes,
      followUps,
    };

    /* alerts */
    const alerts: ZohoAlert[] = [];
    if (enquiries.untouched > 0)
      alerts.push({
        id: "z-untouched",
        level: enquiries.untouched >= 10 ? "bad" : "warn",
        text: `${enquiries.untouched} Zoho enquir${enquiries.untouched === 1 ? "y has" : "ies have"} no status yet`,
      });
    if (enquiries.new7 === 0 && enquiries.total > 0)
      alerts.push({
        id: "z-nonew",
        level: "warn",
        text: "No new enquiries in Zoho this week",
      });
    if (dealsOut.pastClose > 0)
      alerts.push({
        id: "z-pastclose",
        level: "warn",
        text: `${dealsOut.pastClose} open deal${dealsOut.pastClose === 1 ? "" : "s"} past the closing date`,
      });
    if (dealsOut.stuck14 > 0)
      alerts.push({
        id: "z-stuck",
        level: "warn",
        text: `${dealsOut.stuck14} deal${dealsOut.stuck14 === 1 ? "" : "s"} stuck in one stage for 2+ weeks`,
      });
    if (activity.calls.overdue > 0)
      alerts.push({
        id: "z-calls-overdue",
        level: "warn",
        text: `${activity.calls.overdue} scheduled call${activity.calls.overdue === 1 ? " is" : "s are"} overdue in Zoho`,
      });
    if (activity.visits && activity.visits.notUpdated > 0)
      alerts.push({
        id: "z-visits",
        level: "warn",
        text: `${activity.visits.notUpdated} site visit${activity.visits.notUpdated === 1 ? " has passed but still says" : "s have passed but still say"} Scheduled`,
      });
    if (activity.tasks.overdue > 0)
      alerts.push({
        id: "z-tasks",
        level: "warn",
        text: `${activity.tasks.overdue} CRM task${activity.tasks.overdue === 1 ? "" : "s"} overdue`,
      });

    const touched = [...leads, ...deals, ...(contacts ?? [])]
      .map((r) => time(r.Modified_Time))
      .filter((t): t is number => t !== null);
    const data: ZohoSummary = {
      ok: true,
      checkedAt: new Date().toISOString(),
      lastChange: touched.length
        ? new Date(Math.max(...touched)).toISOString()
        : null,
      clients,
      health,
      enquiries,
      deals: dealsOut,
      activity,
      alerts,
    };
    summaryCache = { at: Date.now(), data };
    return data;
  } catch (e) {
    return {
      ok: false,
      step: "read",
      error: `Signed in, but reading the CRM failed: ${(e as Error).message}`,
    };
  }
}

/* ---------- Vercel handler ---------- */

type Req = { query?: Record<string, string | string[]> };
type Res = {
  setHeader: (k: string, v: string) => void;
  status: (code: number) => { json: (body: unknown) => void };
};

export default async function handler(req: Req, res: Res) {
  const env = (globalThis as unknown as { process: { env: Env } }).process.env;
  const q = (k: string) => [req.query?.[k]].flat()[0];
  const data =
    q("check") === "full"
      ? await fullZoho(env)
      : q("check") === "1"
      ? q("module")
        ? await profileZoho(env, q("module")!)
        : await checkZoho(env)
      : await zohoSummary(env, q("fresh") === "1");
  res.setHeader("Cache-Control", "no-store");
  res.status(data.ok ? 200 : 502).json(data);
}
