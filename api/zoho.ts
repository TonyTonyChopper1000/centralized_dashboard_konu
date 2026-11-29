// Zoho CRM, read-only. GET /api/zoho?check=1 returns the CRM's structure only (modules, fields,
// lead statuses, deal stages, record counts): no names, phone numbers or e-mails.
//
// Env: ZOHO_CLIENT_ID, ZOHO_CLIENT_SECRET, ZOHO_REFRESH_TOKEN,
//      ZOHO_ACCOUNTS_URL (default https://accounts.zoho.in), ZOHO_API_DOMAIN (default https://www.zohoapis.in)

type Env = Record<string, string | undefined>

const ACCOUNTS = new Set(['accounts.zoho.in', 'accounts.zoho.com', 'accounts.zoho.eu', 'accounts.zoho.com.au', 'accounts.zoho.jp'])
const APIS = new Set(['www.zohoapis.in', 'www.zohoapis.com', 'www.zohoapis.eu', 'www.zohoapis.com.au', 'www.zohoapis.jp'])
const REQUIRED = ['ZOHO_CLIENT_ID', 'ZOHO_CLIENT_SECRET', 'ZOHO_REFRESH_TOKEN'] as const

export type ZohoField = { api: string; label: string; type: string; options?: string[] }
export type ZohoModuleInfo = { module: string; count: number | null; fields: ZohoField[]; error?: string }
export type ZohoCheck =
  | {
      ok: true
      checkedAt: string
      apiDomain: string
      scopes: string[]
      modules: { api: string; label: string }[]
      users: number | null
      detail: ZohoModuleInfo[]
    }
  | { ok: false; error: string; step?: string; missing?: string[] }

function origin(raw: string | undefined, fallback: string, allowed: Set<string>, name: string) {
  const u = new URL((raw?.trim() || fallback).replace(/\/+$/, ''))
  if (u.protocol !== 'https:' || !allowed.has(u.hostname)) throw new Error(`${name} must be a Zoho address such as ${fallback}`)
  return u.origin
}

let tokenCache: { token: string; expires: number; scopes: string[] } | null = null

export async function zohoToken(env: Env) {
  if (tokenCache && Date.now() < tokenCache.expires - 60_000) return tokenCache
  const accounts = origin(env.ZOHO_ACCOUNTS_URL, 'https://accounts.zoho.in', ACCOUNTS, 'ZOHO_ACCOUNTS_URL')
  const res = await fetch(`${accounts}/oauth/v2/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: env.ZOHO_REFRESH_TOKEN!.trim(),
      client_id: env.ZOHO_CLIENT_ID!.trim(),
      client_secret: env.ZOHO_CLIENT_SECRET!.trim(),
    }).toString(),
    signal: AbortSignal.timeout(12_000),
  })
  const body = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; scope?: string; error?: string }
  if (!body.access_token) {
    const hint: Record<string, string> = {
      invalid_client: 'Client ID or secret is wrong, or the client is in a different Zoho data centre',
      invalid_code: 'Refresh token is invalid or was made by a different client',
      invalid_client_secret: 'Client secret is wrong',
    }
    throw new Error(`Zoho sign-in failed: ${hint[body.error ?? ''] ?? body.error ?? `HTTP ${res.status}`}`)
  }
  tokenCache = { token: body.access_token, expires: Date.now() + (body.expires_in ?? 3600) * 1000, scopes: body.scope?.split(/[ ,]+/).filter(Boolean) ?? [] }
  return tokenCache
}

async function zget<T>(api: string, token: string, path: string): Promise<T> {
  const res = await fetch(`${api}/crm/v8${path}`, { headers: { Authorization: `Zoho-oauthtoken ${token}` }, signal: AbortSignal.timeout(15_000) })
  if (res.status === 204) return {} as T // Zoho answers 204 when a list is empty
  const body = (await res.json().catch(() => ({}))) as T & { code?: string; message?: string }
  if (!res.ok) throw new Error(`${body.code ?? `HTTP ${res.status}`}${body.message ? `: ${body.message}` : ''}`)
  return body
}

// Fields worth knowing for the dashboard; picklist values are shown only for these.
const KEY_PICKLISTS = /^(lead_status|lead_source|stage|industry|rating|type|loss_reason|lost_reason|reason_for_loss|service_line|service_interest|micro_market|project)/i

async function moduleInfo(api: string, token: string, module: string): Promise<ZohoModuleInfo> {
  try {
    const [fields, count] = await Promise.all([
      zget<{ fields?: { api_name: string; field_label: string; data_type: string; pick_list_values?: { display_value: string }[] }[] }>(
        api,
        token,
        `/settings/fields?module=${module}`,
      ),
      zget<{ count?: number }>(api, token, `/${module}/actions/count`).catch(() => ({ count: undefined })),
    ])
    return {
      module,
      // an empty module comes back as 204 with no body: that is a count of 0; a failed call stays unknown
      count: count.count ?? ('count' in count ? null : 0),
      fields: (fields.fields ?? []).map((f) => ({
        api: f.api_name,
        label: f.field_label,
        type: f.data_type,
        ...(f.data_type === 'picklist' && KEY_PICKLISTS.test(f.api_name) ? { options: (f.pick_list_values ?? []).map((p) => p.display_value) } : {}),
      })),
    }
  } catch (e) {
    return { module, count: null, fields: [], error: e instanceof Error ? e.message : 'Could not read' }
  }
}

export async function checkZoho(env: Env): Promise<ZohoCheck> {
  const missing = REQUIRED.filter((k) => !env[k]?.trim())
  if (missing.length) return { ok: false, step: 'settings', error: 'Zoho details are not set', missing }
  let api: string
  try {
    api = origin(env.ZOHO_API_DOMAIN, 'https://www.zohoapis.in', APIS, 'ZOHO_API_DOMAIN')
  } catch (e) {
    return { ok: false, step: 'settings', error: (e as Error).message }
  }
  let tok: Awaited<ReturnType<typeof zohoToken>>
  try {
    tok = await zohoToken(env)
  } catch (e) {
    return { ok: false, step: 'sign-in', error: (e as Error).message }
  }
  try {
    const mods = await zget<{ modules?: { api_name: string; module_name?: string; plural_label?: string; api_supported?: boolean }[] }>(api, tok.token, '/settings/modules')
    const modules = (mods.modules ?? []).filter((m) => m.api_supported !== false).map((m) => ({ api: m.api_name, label: m.plural_label ?? m.module_name ?? m.api_name }))
    const users = await zget<{ users?: unknown[]; info?: { count?: number } }>(api, tok.token, '/users?type=ActiveUsers&per_page=200').catch(() => null)
    const want = ['Leads', 'Deals', 'Contacts', 'Accounts', 'Tasks', 'Calls', 'Events'].filter((m) => modules.some((x) => x.api === m))
    const detail = await Promise.all(want.map((m) => moduleInfo(api, tok.token, m)))
    return { ok: true, checkedAt: new Date().toISOString(), apiDomain: api, scopes: tok.scopes, modules, users: users?.users?.length ?? null, detail }
  } catch (e) {
    return { ok: false, step: 'read', error: `Signed in, but reading the CRM failed: ${(e as Error).message}` }
  }
}

/* ---------- Vercel handler ---------- */

type Req = { query?: Record<string, string | string[]> }
type Res = { setHeader: (k: string, v: string) => void; status: (code: number) => { json: (body: unknown) => void } }

export default async function handler(_req: Req, res: Res) {
  const env = (globalThis as unknown as { process: { env: Env } }).process.env
  const data = await checkZoho(env)
  res.setHeader('Cache-Control', 'no-store')
  res.status(data.ok ? 200 : 502).json(data)
}
