// The Google service account in GOOGLE_ADS_KEY, shared by Google Ads (api/google.ts) and the content plan (api/_plan.ts).

export type Key = { client_email: string; private_key: string }

export function readKey(raw: string): Key {
  let k: Partial<Key>
  try {
    k = JSON.parse(raw) as Partial<Key>
  } catch {
    throw new Error('GOOGLE_ADS_KEY is not the JSON key file. Paste the whole file, from { to }')
  }
  if (!k?.client_email || !k.private_key) throw new Error('GOOGLE_ADS_KEY is not a service account key: client_email or private_key is missing')
  return k as Key
}

const bytes = (s: string) => new TextEncoder().encode(s)
const b64 = (data: Uint8Array) => btoa(Array.from(data, (x) => String.fromCharCode(x)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

const tokens = new Map<string, { value: string; until: number }>()
export async function accessToken(key: Key, scope: 'adwords' | 'spreadsheets.readonly'): Promise<string> {
  const who = `${key.client_email}|${scope}`
  const kept = tokens.get(who)
  if (kept && kept.until > Date.now()) return kept.value
  const now = Math.floor(Date.now() / 1000)
  const body = `${b64(bytes(JSON.stringify({ alg: 'RS256', typ: 'JWT' })))}.${b64(
    bytes(JSON.stringify({ iss: key.client_email, scope: `https://www.googleapis.com/auth/${scope}`, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })),
  )}`
  let signature: ArrayBuffer
  try {
    const der = Uint8Array.from(atob(key.private_key.replace(/-----[^-]+-----/g, '').replace(/\\n|\s/g, '')), (c) => c.charCodeAt(0))
    const pk = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign'])
    signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pk, bytes(body))
  } catch {
    throw new Error('The private key inside GOOGLE_ADS_KEY can’t be read. Paste the key file again, unchanged')
  }
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${body}.${b64(new Uint8Array(signature))}` }),
    signal: AbortSignal.timeout(15_000),
  })
  const out = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error_description?: string; error?: string }
  if (!out.access_token) throw new Error(`Google did not accept the key: ${out.error_description ?? out.error ?? `HTTP ${res.status}`}`)
  tokens.set(who, { value: out.access_token, until: Date.now() + ((Number(out.expires_in) || 0) - 120) * 1000 })
  return out.access_token
}
