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

// At most eight Zoho requests in flight at once (Zoho limits concurrent calls per org); the rest wait their turn,
// so the summary can ask for everything in one round instead of waiting for one batch before the next.
const MAX_AT_ONCE = 8;
let inFlight = 0;
const queue: (() => void)[] = [];
async function gate<T>(work: () => Promise<T>): Promise<T> {
  if (inFlight >= MAX_AT_ONCE) await new Promise<void>((go) => queue.push(go));
  inFlight++;
  try {
    return await work();
  } finally {
    inFlight--;
    queue.shift()?.();
  }
}

async function zget<T>(api: string, token: string, path: string): Promise<T> {
  const res = await gate(() =>
    fetch(`${api}/crm/v8${path}`, {
      headers: { Authorization: `Zoho-oauthtoken ${token}` },
      signal: AbortSignal.timeout(15_000),
    }),
  );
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
      // what this summary is cut to, and the enquiry sources the page can filter by
      filter: { days: 7 | 30 | 90 | null; source: string | null; sources: ZCount[] };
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
        // Zoho's follow-up automation: every option of the journey dropdown, unused ones at 0
        journey: ZCount[];
        autoFollowUp: number; // clients with Auto Follow-Up on
        enquiries: ZCount[]; // clients by how many enquiries they have made (Zoho's rollup)
        enquiredAgain30: number; // clients whose latest enquiry is from the last 30 days
      } | null;
      // what clients ask for, grouped from their Requirement text and property fields
      asks: {
        clients: number;
        clear: number;
        segments: { label: string; count: number; warm: number; lost: number; visits: number; budget: string | null; place: string | null; purpose: string | null }[];
        byBudget: ZCount[];
        byKind: ZCount[];
        byPurpose: ZCount[];
        byPlace: ZCount[];
      } | null;
      // the team's typed notes, read for reasons; only counts of fixed labels, never the text
      notesRead: {
        texts: number;
        unclear: number; // texts the reader found nothing in ("ok", "called")
        people: number;
        readable: number;
        sources: ZCount[];
        blockers: { label: string; people: number; recent: number }[];
        progress: { label: string; people: number; recent: number }[];
        standing: ZCount[];
        lostSaid: ZCount[];
      } | null;
      // enquiries from ads (Meta) and whether anyone followed them up
      adLeads: {
        total: number;
        followed: number;
        waiting3: number;
        within1: number;
        medianHours: number | null;
        reached: number;
        warm: number;
        lost: number;
        how: ZCount[];
        byCampaign: { label: string; total: number; followed: number }[];
        monthly: { month: string; total: number; followed: number }[];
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
          scheduledInCrm: number; // calls Zoho marks as scheduled in the CRM
          withAgenda: number; // calls with a Call Agenda written (text is counted, never sent)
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
          reasonFromNotes?: boolean; // no reason field, so the Follow-Up Notes text was read for reasons
          unclearNotes?: number;
          reasons: ZCount[];
          byType: ZCount[]; // how the follow-up was done: Call, Email, Meeting…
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

/* ---------- reading typed notes and requirements ---------- */
// Reads the team's typed notes (follow-up notes, remarks, call notes, requirements) and turns them into
// counts under fixed labels. The text itself never leaves the server: only the labels and how many
// clients each one applies to are returned, so names or numbers written in a note can't leak.

type Theme = { label: string; re: RegExp; kind: "blocker" | "progress" };

const W = (s: string) => new RegExp(s, "i");

// Why a client isn't moving. Checked in this order; one note can carry several.
const THEMES: Theme[] = [
  { kind: "blocker", label: "Can’t be reached", re: W(String.raw`\b(not|nt|n't|didn'?t|did\s*not|never)\s*(reachable|answer\w*|respond\w*|pick\w*|lift\w*|receiv\w*|connect\w*|available)|\bno\s*(answer|response|reply|pick)|switch\w*\s*off|out\s*of\s*(coverage|reach|station)|\brnr\b|\bringing\b|unreachable|\bbusy\b|call\s*not\s*(connect|pick)|disconnect\w*|not\s*lifting|phone\s*off`) },
  { kind: "blocker", label: "Not interested", re: W(String.raw`\b(not|no|nt|n't|non)[\s-]*(intere?s?t\w*|intrest\w*)|no\s*need|not\s*looking|don'?t\s*(want|need)|not\s*required|no\s*requirement|intere?st\w*\s*ledu|\bvaddu\b|\bnahi\b|not\s*keen|dropped\s*(the\s*)?(plan|idea)`) },
  { kind: "blocker", label: "Budget doesn’t fit", re: W(String.raw`(budget|price|rate|cost)\w*\s*(is\s*)?(issue|problem|constraint|mismatch|high|too|low|less|not\s*(match|fit|ok|suit))|(high|over|out\s*of|exceed\w*|beyond|above)\s*(the\s*|his\s*|her\s*|their\s*)?(budget|price|rate)|expensive|costly|can'?t\s*afford|not\s*affordable|low\s*budget|less\s*budget|budget\s*constraint`) },
  { kind: "blocker", label: "Wants a different area", re: W(String.raw`(location|area|place|distance)\s*(is\s*)?(issue|problem|not\s*(suit|ok|match|good|prefer)|mismatch|far)|too\s*far|far\s*(away|from)|(other|different|another)\s*(location|area|side)|not\s*(in\s*)?(this|that)\s*(location|area)`) },
  { kind: "blocker", label: "Bought elsewhere", re: W(String.raw`already\s*(bought|purchased|booked|took|taken|finali[sz]ed|has\s*a|have\s*a)|(bought|purchased|booked|finali[sz]ed)\s*(it\s*)?(else\w*|other|another|some\s*where|with\s*(other|another|someone))|went\s*with\s*(other|another)`) },
  { kind: "blocker", label: "Not now, maybe later", re: W(String.raw`\bnot\s*now\b|next\s*(month|year)|after\s*\d+\s*(month|year|week)s?|in\s*\d+\s*(month|year)s?|postpon\w*|in\s*future|future\s*plan|few\s*months|not\s*(urgent|immediate\w*)|plan\w*\s*(for\s*)?(later|next\s*year)|on\s*hold|\bhold\b|later\s*(stage|date|on)|after\s*(diwali|sankranti|dasara|festival|marriage|wedding)`) },
  { kind: "blocker", label: "Only enquiring", re: W(String.raw`just\s*(enquir|inquir|check|explor|brows|looking|asking|for\s*info)|only\s*(enquir|inquir|for\s*info|check)|casual\w*|time\s*pass|general\s*(enquiry|inquiry)|explor\w*\s*options|by\s*mistake|clicked\s*(by\s*)?mistake|didn'?t\s*(fill|apply|enquire)|not\s*(filled|enquired)`) },
  { kind: "blocker", label: "Wrong or invalid number", re: W(String.raw`wrong\s*(number|no|person|contact)|invalid|not\s*(exist\w*|in\s*service|valid|a\s*valid)|does\s*not\s*exist|incorrect\s*(number|no)|number\s*(not\s*working|is\s*wrong)|not\s*working`) },
  { kind: "blocker", label: "Needs family’s say", re: W(String.raw`\bfamily|discuss\w*\s*(with|at\s*home)|\b(wife|husband|parents|father|mother|brother|son|daughter|relatives)\b|consult\w*`) },
  { kind: "blocker", label: "Waiting on a loan", re: W(String.raw`\b(loan|emi|mortgage|cibil|financ\w*)\b|bank\s*(approval|process)`) },
  { kind: "blocker", label: "Property doesn’t match", re: W(String.raw`(size|sq\.?\s*ft|sft|sq\.?\s*yd|facing|vastu|layout|floor|amenit\w*|approval|dtcp|hmda|rera|legal|document\w*|construction|quality)\s*(is\s*)?(issue|problem|not|mismatch|concern)|not\s*(matching|suitable|satisf\w*|happy)|requirement\s*(not\s*match|mismatch|changed)|didn'?t\s*like|did\s*not\s*like|not\s*like`) },
  { kind: "blocker", label: "Asked not to be called", re: W(String.raw`(don'?t|do\s*not|stop)\s*(call|contact|disturb|message)|\bdnd\b|blocked|\bspam\b`) },
  { kind: "blocker", label: "Language barrier", re: W(String.raw`language|(only|speaks?)\s*(telugu|hindi|tamil|kannada|urdu|marathi)`) },
  { kind: "progress", label: "Interested", re: W(String.raw`(?<!not\s|no\s|nt\s|n't\s|non[\s-])\b(intere?sted|intrested|keen|liked|likes\s*the|positive|good\s*response|ready\s*to)\b`) },
  { kind: "progress", label: "Details sent or asked for", re: W(String.raw`\b(shared|sent|send|forwarded|whats\s*app|brochure|details|location\s*(pin|link)|photos|videos?|catalog\w*|pdf|quotation|proposal|price\s*list)\b`) },
  { kind: "progress", label: "Asked to call back", re: W(String.raw`call\s*back|callback|call\s*(me\s*)?(later|tomorrow|evening|morning|afternoon|after|next|again|on\s)|asked\s*to\s*call|will\s*call|reschedul\w*`) },
  { kind: "progress", label: "Site visit planned", re: W(String.raw`(site\s*visit|\bsv\b|visit)\s*(is\s*)?(plan\w*|schedul\w*|fix\w*|confirm\w*|tomorrow|on\s|this|next)|(plan\w*|will|going\s*to|ready\s*(for|to)|agreed\s*(for|to))\s*(a\s*|the\s*)?(site\s*)?visit|come\s*(to|for)\s*(the\s*)?(site|visit)`) },
  { kind: "progress", label: "Site visit done", re: W(String.raw`visit\w*\s*(done|completed|over|finished)|\bvisited\b|came\s*to\s*(the\s*)?site|saw\s*the\s*(property|site|plot|flat|villa)|after\s*(the\s*)?(site\s*)?visit|site\s*seen`) },
  { kind: "progress", label: "Negotiating or booking", re: W(String.raw`negotiat\w*|offer\s*(made|given|price)|discount|\btoken\b|advance|\bbooking\b|\bbooked\b|agreement|registration|deal\s*(done|closed)|final\s*price`) },
];

const CALL_LATER = /call\s*(back\s*)?(later|after)/gi;

// The themes one piece of text carries. "Not interested" cancels "Interested"; "bought elsewhere" cancels
// "booked"; a visit done cancels "visit planned"; "call later" is a call-back, not "maybe later".
function themesOf(raw: string): string[] {
  const t = ` ${raw.replace(/\s+/g, " ").trim()} `;
  if (t.trim().length < 3) return [];
  const hits = new Set<string>();
  for (const th of THEMES) {
    const probe = th.label === "Not now, maybe later" ? t.replace(CALL_LATER, " ") : t;
    if (th.re.test(probe)) hits.add(th.label);
  }
  if (hits.has("Not interested")) hits.delete("Interested");
  if (hits.has("Bought elsewhere")) hits.delete("Negotiating or booking");
  if (hits.has("Site visit done")) hits.delete("Site visit planned");
  return [...hits];
}

const BLOCKERS = THEMES.filter((t) => t.kind === "blocker").map((t) => t.label);
const PROGRESS = THEMES.filter((t) => t.kind === "progress").map((t) => t.label);
// when a note says several things, the one that best says where the client stands now
const STANDING = [
  "Bought elsewhere",
  "Not interested",
  "Wrong or invalid number",
  "Asked not to be called",
  "Negotiating or booking",
  "Site visit done",
  "Site visit planned",
  "Budget doesn’t fit",
  "Wants a different area",
  "Property doesn’t match",
  "Waiting on a loan",
  "Needs family’s say",
  "Not now, maybe later",
  "Only enquiring",
  "Language barrier",
  "Can’t be reached",
  "Asked to call back",
  "Interested",
  "Details sent or asked for",
];
const standingOf = (themes: string[]) => STANDING.find((s) => themes.includes(s)) ?? null;

/* ---------- what a client is asking for ---------- */

type Ask = {
  kind: string | null; // Plot, Apartment, Villa, Land, Commercial
  size: string | null; // 2BHK
  build: string | null; // Resale, New
  budget: number | null; // rupees, the highest mentioned
  purpose: string | null; // Investment, To live in
  rent: boolean;
  locations: string[];
};

const KINDS: [string, RegExp][] = [
  ["Commercial", /\b(commercial|shop|office|showroom|warehouse|godown|retail)\b/i],
  ["Villa", /\bvilla/i],
  ["Land", /\b(agri\w*|farm\s*land|acres?|land)\b/i],
  ["Plot", /\b(open\s*plots?|plots?|sq\.?\s*y(ar)?ds?|gunta|yards?|venture)\b/i],
  ["Apartment", /\b(apartment|flats?|\d(\.5)?\s*-?\s*bhk|gated\s*community)\b/i],
];
const KIND_ALIAS: Record<string, string> = { apartment: "Apartment", flat: "Apartment", plot: "Plot", "villa plot": "Plot", villa: "Villa", land: "Land", "commercial property": "Commercial", commercial: "Commercial", "individual villa": "Villa" };

const lakhs = (n: number, unit: string) => (/^c/i.test(unit) ? n * 1e7 : /^l/i.test(unit) ? n * 1e5 : /^k/i.test(unit) ? n * 1e3 : n);
function budgetIn(raw: string): number | null {
  let best: number | null = null;
  for (const m of raw.matchAll(/(\d+(?:\.\d+)?)\s*(crores?|cr|c\b|lakhs?|lacs?|lac|l\b|k\b)/gi)) {
    const v = lakhs(Number.parseFloat(m[1]), m[2]);
    if (v >= 1e5 && v <= 1e10 && (best === null || v > best)) best = v;
  }
  return best;
}

const firstMatch = (list: [string, RegExp][], s: string) => list.find(([, re]) => re.test(s))?.[0] ?? null;

function requirementOf(text: string, fields: { kinds: string[]; sizes: string[]; builds: string[]; money: number[]; purpose: string; locations: string[] }, knownPlaces: string[]): Ask {
  const kindF = fields.kinds.map((k) => KIND_ALIAS[k.toLowerCase()]).find(Boolean) ?? null;
  const kind = firstMatch(KINDS, text) ?? kindF;
  const sizeT = text.match(/(\d(?:\.5)?)\s*-?\s*bhk/i);
  const size = sizeT ? `${sizeT[1]}BHK` : fields.sizes[0] ?? null;
  const build = /\b(resale|second\s*hand|old\s*(flat|house))/i.test(text)
    ? "Resale"
    : /\b(new\s*(launch|project|construction)|under\s*construction|ready\s*to\s*move|pre-?launch)\b/i.test(text)
      ? "New"
      : fields.builds.length === 1
        ? fields.builds[0] === "New Construction" ? "New" : fields.builds[0]
        : null;
  const money = [budgetIn(text), ...fields.money.filter((n) => n > 0)].filter((n): n is number => n !== null);
  const purpose = /invest/i.test(`${text} ${fields.purpose}`) ? "Investment" : /\b(own|self)\s*(use|stay)|\bto\s*stay|for\s*living|end\s*use|\bself\b/i.test(`${text} ${fields.purpose}`) ? "To live in" : null;
  const lower = text.toLowerCase();
  const places = new Set(fields.locations);
  for (const p of knownPlaces) if (p.length > 3 && new RegExp(`\\b${p.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(lower)) places.add(p);
  return {
    kind: kind ?? (size ? "Apartment" : null),
    size: kind && kind !== "Apartment" && kind !== "Villa" ? null : size,
    build,
    budget: money.length ? Math.max(...money) : null,
    purpose,
    rent: /\b(rent|rental|lease|tenant)\b/i.test(text),
    locations: [...places],
  };
}

const budgetBand = (n: number | null) =>
  n === null ? null : n < 50e5 ? "Under ₹50 L" : n < 1e7 ? "₹50 L – 1 Cr" : n < 2e7 ? "₹1 – 2 Cr" : "₹2 Cr and up";
const BAND_ORDER = ["Under ₹50 L", "₹50 L – 1 Cr", "₹1 – 2 Cr", "₹2 Cr and up"];

function segmentOf(r: Ask): string {
  if (!r.kind) return "Not clear yet";
  const base = r.kind === "Apartment" || r.kind === "Villa" ? `${r.size ? `${r.size} ` : ""}${r.kind.toLowerCase()}` : r.kind.toLowerCase();
  const name = base.charAt(0).toUpperCase() + base.slice(1);
  return `${r.rent ? `${name} to rent` : name}${r.build ? `, ${r.build.toLowerCase()}` : ""}`;
}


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
  "leadchain0__Social_Lead_ID",
  "Preferred_Location",
  "Description",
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
  "Contact_Name", // the client lookup: only its id is used, to match deals to the source filter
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
  "Requirement",
  "Special_Requirements",
  "Description",
  "Preferred_Property_Type",
  "Unit_Type",
  "Preferred_Unit_Types",
  "Construction_Type",
  "Preferred_Construction_Types",
  "Budget",
  "Minimum_Expected_Price",
  "Maximum_Expected_Price",
  "Purpose1",
  "Follow_Up_Notes",
  "Remarks",
  "Current_Status",
  "journey_Status",
  "Auto_Followup_Enabled",
  "Total_Inquries_Count",
  "Recent_Inquiry_Created_Time",
];
const CALL_FIELDS = [
  "Call_Start_Time",
  "Call_Duration_in_seconds",
  "Call_Result",
  "Call_Type",
  "Outgoing_Call_Status",
  "Call_Purpose",
  "Description",
  "Who_Id",
  "What_Id",
  "Scheduled_In_CRM",
  "Call_Agenda",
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
function followUpReason(fields: FieldInfo[]) {
  // only a field that records why; the follow-up type (Call, Email) or status is how, not why
  const rank = [/reason/i, /purpose/i, /outcome|result|disposition/i];
  const usable = fields.filter((f) => /picklist|multiselectpicklist|text/i.test(f.data_type) && !/name|owner|email|phone|mobile|description|remark|note|comment/i.test(`${f.api_name} ${f.field_label ?? ""}`));
  let reason: FieldInfo | undefined;
  for (const re of rank) {
    reason = usable.find((f) => re.test(f.api_name) || re.test(f.field_label ?? ""));
    if (reason) break;
  }
  return reason;
}

// Daily counts and reasons from the follow-up log, read once with the notes it carries.
function readFollowUps(rows: Row[], inRange: Row[], reason: FieldInfo | undefined, now: number, span = 30) {
  const ist = (t: number) => new Date(t + 5.5 * 3600_000).toISOString().slice(0, 10);
  const days = new Map<string, number>();
  for (let i = span - 1; i >= 0; i--) days.set(ist(now - i * DAY), 0);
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
    ? inRange.flatMap((r) => {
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
    reasonFromNotes: false,
    unclearNotes: 0,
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

async function readRaw(api: string, token: string) {
  // round 1: every module's field list, so each read below asks only for columns that exist
  const [leadMeta, dealMeta, callMeta, contactMeta, logMeta] = await Promise.all([
    fieldMeta(api, token, "Leads"),
    fieldMeta(api, token, "Deals"),
    fieldMeta(api, token, "Calls"),
    fieldMeta(api, token, "Contacts"),
    fieldMeta(api, token, "Follow_Up_Entries"),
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
  const reason = logMeta.list.length ? followUpReason(logMeta.list) : undefined;
  // round 2: everything else at once (zget lets eight run together). The modules with several pages go first,
  // so their next pages are not stuck behind the one-page reads.
  const [
    noteRows,
    contacts,
    leads,
    logRows,
    deals,
    calls,
    events,
    tasks,
    showings,
    offerRows,
    siteVisits,
    offers,
    followUpLogs,
    notes,
  ] = await Promise.all([
    allRows(api, token, "Notes", ["Note_Title", "Note_Content", "Parent_Id", "Created_Time"], null).catch(() => null),
    contactMeta.names ? allRows(api, token, "Contacts", CONTACT_FIELDS, contactMeta.names).catch(() => null) : Promise.resolve(null),
    allRows(api, token, "Leads", [...LEAD_FIELDS, ...roundFields.map((f) => f.api_name)], leadMeta.names),
    logMeta.names
      ? allRows(
          api,
          token,
          "Follow_Up_Entries",
          ["Follow_Up_Notes", "Associated_Client", "Follow_Up_Datetime", "Created_Time", "Follow_Up_Type", ...(reason ? [reason.api_name] : [])],
          logMeta.names,
        ).catch(() => null)
      : Promise.resolve(null),
    allRows(api, token, "Deals", DEAL_FIELDS, dealMeta.names),
    allRows(api, token, "Calls", CALL_FIELDS, callMeta.names).catch(() => [] as Row[]),
    allRows(api, token, "Events", ["Start_DateTime", "Meeting_Venue__s"], null).catch(() => [] as Row[]),
    allRows(api, token, "Tasks", ["Status", "Due_Date"], null).catch(() => [] as Row[]),
    allRows(api, token, "Showings", ["Status", "Showing_DateTime"], null).catch(() => null),
    allRows(api, token, "Offers", ["Offer_Status", "Offer_Price"], null).catch(() => [] as Row[]),
    count("Showings"),
    count("Offers"),
    count("Follow_Up_Entries"),
    count("Notes"),
  ]);
  return { leadMeta, dealMeta, callMeta, contactMeta, logMeta, roundFields, reason, noteRows, contacts, leads, logRows, deals, calls, events, tasks, showings, offerRows, siteVisits, offers, followUpLogs, notes };
}

/* ---------- the Sales page's filters ----------
   source: only people whose enquiry source is this one (their enquiries, client records, deals, calls, notes and
   follow-ups). days: only records from the last N days (enquiries and clients created, deals created or moved,
   calls, notes and follow-ups made); counts that compare "this period with the one before" use N days. With no
   filter (all time, every source) the summary is exactly what it was before filters existed. */
export type ZFilter = { days: 7 | 30 | 90 | null; source: string | null };
export const Z_ALL: ZFilter = { days: null, source: null };

const idOfRow = (v: unknown) => (v && typeof v === "object" && "id" in v ? String((v as { id: unknown }).id) : "");
const leadSources = (l: Row) => sourcesOf(l.Lead_Source);

// the sources people can pick: every enquiry source on enquiries and clients, most used first
function sourceOptions(raw: Awaited<ReturnType<typeof readRaw>>) {
  const n = new Map<string, number>();
  for (const l of raw.leads) for (const x of leadSources(l)) n.set(x, (n.get(x) ?? 0) + 1);
  for (const c of raw.contacts ?? []) for (const x of sourcesOf(c.Lead_Source)) n.set(x, (n.get(x) ?? 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([label, count]) => ({ label, count }));
}

function filterRaw(raw: Awaited<ReturnType<typeof readRaw>>, f: ZFilter, now: number) {
  const D = f.days ?? 30;
  // 1. source
  let srcLeads = raw.leads;
  let srcContacts = raw.contacts;
  let srcDeals = raw.deals;
  let srcCalls = raw.calls;
  let srcNotes = raw.noteRows;
  let srcLogRows = raw.logRows;
  if (f.source) {
    srcLeads = raw.leads.filter((l) => leadSources(l).includes(f.source!));
    const clientIds = new Set<string>();
    for (const l of srcLeads) if (idOfRow(l.Client)) clientIds.add(idOfRow(l.Client));
    for (const c of raw.contacts ?? []) if (sourcesOf(c.Lead_Source).includes(f.source)) clientIds.add(String(c.id));
    const leadIds = new Set(srcLeads.map((l) => String(l.id)));
    srcContacts = raw.contacts ? raw.contacts.filter((c) => clientIds.has(String(c.id))) : null;
    srcDeals = raw.deals.filter((d) => clientIds.has(idOfRow(d.Contact_Name)));
    srcCalls = raw.calls.filter((c) => clientIds.has(idOfRow(c.Who_Id)) || leadIds.has(idOfRow(c.What_Id)));
    srcNotes = raw.noteRows
      ? raw.noteRows.filter((n) => {
          const par = n.Parent_Id as { id?: unknown } | undefined;
          const pid = par?.id ? String(par.id) : "";
          return clientIds.has(pid) || leadIds.has(pid);
        })
      : null;
    srcLogRows = raw.logRows ? raw.logRows.filter((r) => clientIds.has(idOfRow(r.Associated_Client))) : null;
  }
  // 2. date range
  const since = f.days === null ? null : now - f.days * DAY;
  const inRange = (...ts: (number | null)[]) => since === null || ts.some((t) => t !== null && t >= since);
  const keep = <T extends Row>(rows: T[], ...keys: string[]) => (since === null ? rows : rows.filter((r) => inRange(...keys.map((k) => time(r[k])))));
  return {
    D,
    srcLeads,
    srcContacts,
    srcCalls,
    srcLogRows,
    leads: keep(srcLeads, "Created_Time"),
    contacts: srcContacts ? keep(srcContacts, "Created_Time") : null,
    deals: keep(srcDeals, "Created_Time", "Stage_Modified_Time"),
    calls: keep(srcCalls, "Call_Start_Time"),
    noteRows: srcNotes ? keep(srcNotes, "Created_Time") : null,
    logRows: srcLogRows ? keep(srcLogRows, "Follow_Up_Datetime", "Created_Time") : null,
    events: since === null ? raw.events : raw.events.filter((e) => { const t = time(e.Start_DateTime); return t !== null && (t >= since); }),
  };
}

// Both caches are aged from when Zoho was read, never from when the copy was last used, so reusing a copy can't keep
// it alive. A summary is reused only while it comes from the newest read.
const FRESH_MS = 90_000;
let rawCache: { at: number; raw: Awaited<ReturnType<typeof readRaw>> } | null = null;
const summaryCache = new Map<string, { at: number; data: ZohoSummary }>();

export async function zohoSummary(
  env: Env,
  force = false,
  filter: ZFilter = Z_ALL,
  after = 0, // the caller already has numbers read at this time, so an older copy won't do
): Promise<ZohoSummary> {
  if (after && (!rawCache || rawCache.at < after)) force = true;
  const key = `${filter.days ?? "all"}|${filter.source ?? ""}`;
  const hit = summaryCache.get(key);
  if (!force && hit && hit.at === rawCache?.at && Date.now() - hit.at < FRESH_MS) return hit.data;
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
    let read = rawCache;
    if (force || !read || now - read.at >= FRESH_MS) {
      read = { at: now, raw: await readRaw(api, token) };
      // a slow read that finishes late must not replace a newer one
      if (!rawCache || read.at >= rawCache.at) rawCache = read;
    }
    const fresh = read.raw;
    const { leadMeta, dealMeta, contactMeta, logMeta, roundFields, reason, siteVisits, offers, followUpLogs, notes, tasks, showings, offerRows } = fresh;
    const view = filterRaw(fresh, filter, now);
    const { noteRows, contacts, leads, logRows, deals, calls, events, srcLeads, srcContacts, srcCalls, srcLogRows, D } = view;
    const followUps = srcLogRows && logRows
      ? {
          ...readFollowUps(srcLogRows, logRows, reason, now, D),
          byType: tally(
            logRows.map((r) => text(r.Follow_Up_Type)),
            logMeta.pick("Follow_Up_Type").map((p) => p.display_value),
            "Not given",
          ),
        }
      : null;

    /* enquiries */
    const srcCreated = srcLeads.map((l) => time(l.Created_Time));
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
      new7: srcCreated.filter((t) => inWindow(t, 7, 0)).length,
      new30: srcCreated.filter((t) => inWindow(t, D, 0)).length,
      prev30: srcCreated.filter((t) => inWindow(t, 2 * D, D)).length,
      worked,
      untouched,
      quiet14,
      weekly: weekly(srcCreated),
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
      won30: wonDeals.filter((d) => movedWithin(d, D)).length,
      lost30: lostDeals.filter((d) => movedWithin(d, D)).length,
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
        new30: (srcContacts ?? []).filter((c) => inWindow(time(c.Created_Time), D, 0)).length,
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
        journey: (() => {
          const opts = contactMeta.pick("journey_Status").map((p) => p.display_value).filter((v) => !isNone(v));
          const counted = tally(contacts.map((c) => text(c.journey_Status)), opts, "Not set");
          return [...opts.filter((o) => !counted.some((x) => x.label === o)).map((label) => ({ label, count: 0 })), ...counted].sort(
            (a, b) => (opts.indexOf(a.label) === -1 ? 999 : opts.indexOf(a.label)) - (opts.indexOf(b.label) === -1 ? 999 : opts.indexOf(b.label)),
          );
        })(),
        autoFollowUp: contacts.filter((c) => c.Auto_Followup_Enabled === true).length,
        enquiries: tally(
          contacts.map((c) => {
            const n = num(c.Total_Inquries_Count);
            return n <= 0 ? "No enquiry" : n === 1 ? "1 enquiry" : n === 2 ? "2 enquiries" : "3 or more";
          }),
          ["1 enquiry", "2 enquiries", "3 or more", "No enquiry"],
        ),
        enquiredAgain30: (srcContacts ?? []).filter((c) => inWindow(time(c.Recent_Inquiry_Created_Time), D, 0)).length,
      };
    }

    /* reading the notes: who each text is about, when, and what it says */
    const idOf = (v: unknown) => (v && typeof v === "object" && "id" in v ? String((v as { id: unknown }).id) : "");
    const personOfLead = new Map<string, string>();
    for (const l of leads) personOfLead.set(String(l.id), idOf(l.Client) ? `c:${idOf(l.Client)}` : `l:${l.id}`);
    const statusOf = new Map<string, string>();
    for (const l of leads) statusOf.set(personOfLead.get(String(l.id))!, tidy(text(l.Client_Status)));
    for (const c of contacts ?? []) if (!isNone(text(c.Client_Status))) statusOf.set(`c:${c.id}`, tidy(text(c.Client_Status)));
    type Said = { key: string; text: string; t: number | null; source: string };
    const said: Said[] = [];
    const say = (key: string, v: unknown, t: number | null, source: string) => {
      const s = values(v).join(" ");
      if (key && s.length >= 2) said.push({ key, text: s, t, source });
    };
    const dated = (label: string) => {
      const m = label.match(/(\d{1,2})[-/._](\d{1,2})[-/._](\d{4})/);
      return m ? Date.UTC(+m[3], +m[2] - 1, +m[1]) : null;
    };
    for (const n of noteRows ?? []) {
      const par = n.Parent_Id as { id?: unknown; module?: { api_name?: string } } | undefined;
      const pid = par?.id ? String(par.id) : "";
      const mod = par?.module?.api_name ?? "";
      const key = mod === "Contacts" ? `c:${pid}` : mod === "Leads" ? personOfLead.get(pid) ?? `l:${pid}` : pid ? `o:${pid}` : "";
      say(key, `${text(n.Note_Title)} ${text(n.Note_Content)}`, time(n.Created_Time), "Notes");
    }
    for (const f of logRows ?? []) say(idOf(f.Associated_Client) ? `c:${idOf(f.Associated_Client)}` : "", f.Follow_Up_Notes, time(f.Follow_Up_Datetime) ?? time(f.Created_Time), "Follow-up log");
    for (const c of contacts ?? []) {
      say(`c:${c.id}`, c.Follow_Up_Notes, time(c.Follow_Up_Date) ?? time(c.Modified_Time), "Client follow-up notes");
      say(`c:${c.id}`, `${text(c.Remarks)} ${text(c.Current_Status)}`.trim(), time(c.Modified_Time), "Client remarks");
    }
    const leadIds = new Set(leads.map((l) => String(l.id)));
    const callPeople = new Map<string, number[]>();
    for (const c of calls) {
      const who = idOf(c.Who_Id) ? `c:${idOf(c.Who_Id)}` : leadIds.has(idOf(c.What_Id)) ? personOfLead.get(idOf(c.What_Id))! : "";
      if (!who) continue;
      const t = time(c.Call_Start_Time);
      callPeople.set(who, [...(callPeople.get(who) ?? []), ...(t === null ? [] : [t])]);
      say(who, c.Description, t, "Call notes");
    }
    for (const l of leads) for (const f of roundFields) say(personOfLead.get(String(l.id))!, l[f.api_name], dated(f.field_label ?? f.api_name), "Calling-round remarks");

    // the follow-up log has no reason field: read its notes for reasons instead
    const logSaid = said.filter((x) => x.source === "Follow-up log");
    if (followUps && !followUps.reasonField && logSaid.length) {
      const th = logSaid.map((x) => themesOf(x.text));
      followUps.reasonField = "Follow-Up Notes";
      followUps.reasonFromNotes = true;
      followUps.unclearNotes = th.filter((t) => !t.length).length;
      followUps.reasons = tally(th.flat(), [], "Not mentioned", 10);
    }

    let notesRead: Extract<ZohoSummary, { ok: true }>["notesRead"] = null;
    type Person = { themes: Set<string>; recent: Set<string>; latest: { t: number; themes: string[] } | null; channels: Set<string>; first: number | null };
    const people = new Map<string, Person>();
    const personOf = (k: string) => {
      let p = people.get(k);
      if (!p) people.set(k, (p = { themes: new Set(), recent: new Set(), latest: null, channels: new Set(), first: null }));
      return p;
    };
    let unclear = 0;
    for (const s of said) {
      const p = personOf(s.key);
      p.channels.add(s.source);
      // a client record's modified time isn't when anyone followed up, so only dated entries set the first touch
      if (s.t !== null && !s.source.startsWith("Client ")) p.first = p.first === null ? s.t : Math.min(p.first, s.t);
      const th = themesOf(s.text);
      if (!th.length) unclear++;
      for (const x of th) {
        p.themes.add(x);
        if (s.t !== null && now - s.t < D * DAY) p.recent.add(x);
      }
      const t = s.t ?? 0;
      if (th.length && (!p.latest || t >= p.latest.t)) p.latest = { t, themes: th };
    }
    for (const [k, ts] of callPeople) {
      const p = personOf(k);
      p.channels.add("Call logged");
      for (const t of ts) p.first = p.first === null ? t : Math.min(p.first, t);
    }
    if (said.length) {
      const talked = [...people.entries()].filter(([, p]) => [...p.channels].some((c) => c !== "Call logged"));
      const per = (labels: string[]) =>
        labels
          .map((label) => ({ label, people: talked.filter(([, p]) => p.themes.has(label)).length, recent: talked.filter(([, p]) => p.recent.has(label)).length }))
          .filter((x) => x.people > 0)
          .sort((a, b) => b.people - a.people);
      const lostPeople = talked.filter(([k]) => statusOf.get(k) === "Lost");
      notesRead = {
        texts: said.length,
        unclear,
        people: talked.length,
        readable: talked.filter(([, p]) => p.themes.size > 0).length,
        sources: tally(said.map((s) => s.source)),
        blockers: per(BLOCKERS),
        progress: per(PROGRESS),
        standing: tally(talked.map(([, p]) => (p.latest ? standingOf(p.latest.themes) ?? "" : "")), [], "Nothing clear in the notes"),
        lostSaid: tally(lostPeople.flatMap(([, p]) => [...p.themes].filter((x) => BLOCKERS.includes(x))), [], "Not mentioned", 8),
      };
    }

    /* what clients ask for */
    let asks: Extract<ZohoSummary, { ok: true }>["asks"] = null;
    if (contacts) {
      const areaOf = new Map<string, string[]>();
      for (const l of leads) {
        const k = personOfLead.get(String(l.id))!;
        areaOf.set(k, [...(areaOf.get(k) ?? []), ...values(l.which_area_are_you_interested_in), ...values(l.Preferred_Location), ...values(l.Description)]);
      }
      const places = [
        ...contactMeta.pick("Preferred_Locations").map((p) => p.display_value),
        ...enquiries.byArea.filter((a) => a.count >= 2).map((a) => a.label),
      ].filter((x) => !isNone(x) && x.toLowerCase() !== "option");
      const reqs = contacts.map((c) => {
        const k = `c:${c.id}`;
        const words = [text(c.Requirement), text(c.Special_Requirements), text(c.Description), ...(areaOf.get(k) ?? [])].join(" · ");
        const r = requirementOf(
          words,
          {
            kinds: [...values(c.Property_Type), ...values(c.Preferred_Property_Type)],
            sizes: [...values(c.Unit_Type), ...values(c.Preferred_Unit_Types)],
            builds: [...new Set([...values(c.Construction_Type), ...values(c.Preferred_Construction_Types)])],
            money: [num(c.Budget), num(c.Maximum_Expected_Price), num(c.Minimum_Expected_Price)],
            purpose: text(c.Purpose1),
            locations: values(c.Preferred_Locations).filter((x) => x.toLowerCase() !== "option"),
          },
          places,
        );
        const st = statusOf.get(k) ?? "";
        const p = people.get(k);
        return { r, seg: segmentOf(r), warm: st === "Warm" || st === "Hot", lost: st === "Lost", visit: c.Site_Vist_Completed === true || !!p?.themes.has("Site visit done") };
      });
      const topOf = (xs: (string | null)[]) => {
        const t = tally(xs.filter((x): x is string => !!x));
        return t.length ? t.sort((a, b) => b.count - a.count)[0].label : null;
      };
      const clear = reqs.filter((x) => x.seg !== "Not clear yet");
      const groups = new Map<string, typeof reqs>();
      for (const x of clear) groups.set(x.seg, [...(groups.get(x.seg) ?? []), x]);
      asks = {
        clients: reqs.length,
        clear: clear.length,
        segments: [...groups.entries()]
          .map(([label, xs]) => ({
            label,
            count: xs.length,
            warm: xs.filter((x) => x.warm).length,
            lost: xs.filter((x) => x.lost).length,
            visits: xs.filter((x) => x.visit).length,
            budget: topOf(xs.map((x) => budgetBand(x.r.budget))),
            place: topOf(xs.flatMap((x) => x.r.locations)),
            purpose: topOf(xs.map((x) => x.r.purpose)),
          }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 8),
        byBudget: tally(reqs.map((x) => budgetBand(x.r.budget) ?? "").filter((x) => !!x), BAND_ORDER),
        byKind: tally(reqs.map((x) => x.r.kind).filter((x): x is string => !!x)),
        byPurpose: tally(reqs.map((x) => x.r.purpose).filter((x): x is string => !!x)),
        byPlace: tally(reqs.flatMap((x) => x.r.locations), [], "Not mentioned", 8),
      };
    }

    /* ad enquiries: were they followed up? */
    const isAd = (l: Row) => /meta|facebook|instagram|\bads?\b|\bfb\b|\big\b/i.test(text(l.Lead_Source)) || !isNone(text(l.platform)) || !isNone(text(l.leadchain0__Social_Lead_ID));
    const ads = leads.filter(isAd);
    let adLeads: Extract<ZohoSummary, { ok: true }>["adLeads"] = null;
    if (ads.length) {
      const rows = ads.map((l) => {
        const k = personOfLead.get(String(l.id))!;
        const p = people.get(k);
        const created = time(l.Created_Time);
        const rounds = roundFields.some((f) => values(l[f.api_name]).length > 0);
        const WAY: Record<string, string> = { "Call notes": "Call logged", "Client follow-up notes": "Client record notes", "Client remarks": "Client record notes", Notes: "Note added" };
        const channels = new Set([...(p?.channels ?? []), ...(rounds ? ["Calling-round remarks"] : [])].map((c) => WAY[c] ?? c));
        const followed = channels.size > 0;
        const first = p?.first !== null && p?.first !== undefined && created !== null && p.first >= created - DAY ? p.first : null;
        const st = statusOf.get(k) ?? "";
        return {
          followed,
          channels,
          created,
          wait: first !== null && created !== null ? Math.max(0, first - created) : null,
          reached: !!p && [...p.themes].some((x) => x !== "Can’t be reached" && x !== "Wrong or invalid number"),
          warm: st === "Warm" || st === "Hot",
          lost: st === "Lost",
          campaign: text(l.campaign_name),
        };
      });
      const waits = rows.map((r) => r.wait).filter((w): w is number => w !== null).sort((a, b) => a - b);
      const med = waits.length ? waits[Math.floor((waits.length - 1) / 2)] : null;
      const monthKey = (t: number) => new Date(t + 5.5 * 3600_000).toISOString().slice(0, 7);
      const months = new Map<string, { month: string; total: number; followed: number }>();
      for (let i = 5; i >= 0; i--) {
        const d = new Date(now + 5.5 * 3600_000);
        const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1)).toISOString().slice(0, 7);
        months.set(m, { month: m, total: 0, followed: 0 });
      }
      for (const r of rows) {
        const m = r.created === null ? null : months.get(monthKey(r.created));
        if (m) {
          m.total++;
          if (r.followed) m.followed++;
        }
      }
      const camps = new Map<string, { label: string; total: number; followed: number }>();
      for (const r of rows) {
        const label = isNone(r.campaign) ? "Campaign not recorded" : r.campaign;
        const c = camps.get(label) ?? { label, total: 0, followed: 0 };
        c.total++;
        if (r.followed) c.followed++;
        camps.set(label, c);
      }
      adLeads = {
        total: rows.length,
        followed: rows.filter((r) => r.followed).length,
        waiting3: rows.filter((r) => !r.followed && r.created !== null && now - r.created > 3 * DAY).length,
        within1: waits.filter((w) => w <= DAY).length,
        medianHours: med === null ? null : Math.round(med / 3600_000),
        reached: rows.filter((r) => r.reached).length,
        warm: rows.filter((r) => r.warm).length,
        lost: rows.filter((r) => r.lost).length,
        how: tally(rows.flatMap((r) => [...r.channels])),
        byCampaign: [...camps.values()].sort((a, b) => b.total - a.total).slice(0, 6),
        monthly: [...months.values()],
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
    const callTimes = srcCalls.map((c) => time(c.Call_Start_Time));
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
        last30: callTimes.filter((t) => inWindow(t, D, 0)).length,
        prev30: callTimes.filter((t) => inWindow(t, 2 * D, D)).length,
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
        scheduledInCrm: calls.filter((c) => c.Scheduled_In_CRM === true || /^true$/i.test(text(c.Scheduled_In_CRM))).length,
        withAgenda: calls.filter((c) => text(c.Call_Agenda).trim() !== "").length,
      },
      meetings: {
        byVenue: tally(events.map((e) => text(e.Meeting_Venue__s)).filter((x) => !isNone(x))),
        last30: eventTimes.filter((t) => inWindow(t, D, 0)).length,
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
      checkedAt: new Date(read.at).toISOString(),
      filter: { days: filter.days, source: filter.source, sources: sourceOptions(fresh) },
      lastChange: touched.length
        ? new Date(Math.max(...touched)).toISOString()
        : null,
      clients,
      asks,
      notesRead,
      adLeads,
      health,
      enquiries,
      deals: dealsOut,
      activity,
      alerts,
    };
    summaryCache.set(key, { at: read.at, data });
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

type Req = { query?: Record<string, string | string[]>; headers?: Record<string, string | string[] | undefined> };
type Res = {
  setHeader: (k: string, v: string) => void;
  status: (code: number) => { json: (body: unknown) => void };
};

/* ---------- only signed-in dashboard users may read this ----------
   The browser sends its Supabase session token; Supabase confirms it, and a confirmed token is trusted for five
   minutes. Repeated in each api/*.ts on purpose: every file here is its own Vercel function. */
const signedIn = new Map<string, number>()
async function signInCheck(env: Env, header: string | string[] | undefined): Promise<'yes' | 'no' | 'unset' | 'down'> {
  const token = [header].flat()[0]?.match(/^Bearer\s+(\S+)$/i)?.[1]
  const url = (env.SUPABASE_URL ?? env.VITE_SUPABASE_URL)?.trim().replace(/\/+$/, '')
  const key = (env.SUPABASE_PUBLISHABLE_KEY ?? env.VITE_SUPABASE_PUBLISHABLE_KEY)?.trim()
  if (!url || !key) return 'unset'
  if (!token) return 'no'
  if ((signedIn.get(token) ?? 0) > Date.now()) return 'yes'
  try {
    const res = await fetch(`${url}/auth/v1/user`, { headers: { apikey: key, Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8_000) })
    if (res.status === 401 || res.status === 403) return 'no'
    if (!res.ok) return 'down'
    if (signedIn.size > 500) signedIn.clear()
    signedIn.set(token, Date.now() + 5 * 60_000)
    return 'yes'
  } catch {
    return 'down'
  }
}

// answers the request itself and returns false when the caller isn't signed in
async function allowed(env: Env, req: Req, res: Res) {
  const check = await signInCheck(env, req.headers?.authorization)
  if (check === 'yes') return true
  const [code, error] =
    check === 'no'
      ? [401, 'Sign in to the dashboard to see this.']
      : check === 'unset'
        ? [500, 'The sign-in check isn’t set up on the server: add SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY (or the VITE_ ones).']
        : [503, 'Couldn’t confirm the sign-in just now. Try again in a minute.']
  res.setHeader('Cache-Control', 'no-store')
  res.status(code as number).json({ ok: false, step: 'sign-in', error })
  return false
}

export default async function handler(req: Req, res: Res) {
  const env = (globalThis as unknown as { process: { env: Env } }).process.env;
  if (!(await allowed(env, req, res))) return
  const q = (k: string) => [req.query?.[k]].flat()[0];
  const data =
    q("check") === "full"
      ? await fullZoho(env)
      : q("check") === "1"
      ? q("module")
        ? await profileZoho(env, q("module")!)
        : await checkZoho(env)
      : await zohoSummary(env, q("fresh") === "1", {
          days: (["7", "30", "90"].includes(q("days") ?? "") ? Number(q("days")) : null) as ZFilter["days"],
          source: q("source")?.trim().slice(0, 80) || null,
        }, Math.min(Number(q("after")) || 0, Date.now()));
  // never a shared edge copy: Vercel's edge would hand it out without the sign-in check above
  res.setHeader("Cache-Control", "no-store");
  res.status(data.ok ? 200 : 502).json(data);
}
