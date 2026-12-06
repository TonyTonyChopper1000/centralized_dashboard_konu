// Screenshots every route with fixed stand-in API data and a frozen clock.
// usage: node design-review/shoot.mjs <before|after> [widths=1440,380] [routes...]
import { createRequire } from 'node:module'
const { chromium } = createRequire(process.env.PW_PATH ?? import.meta.url)('playwright')
import { mkdirSync, writeFileSync } from 'node:fs'
import { NOW, meta, business, files, zoho, social } from './fixtures.mjs'

const [phase = 'after', w = '1440,380', ...only] = process.argv.slice(2)
const widths = w.split(',').map(Number)
const BASE = process.env.BASE ?? 'http://localhost:5173/'
const ROUTES = only.length
  ? only
  : ['#/', '#/overview', '#/files', '#/agents', '#/agents/map', '#/team/sales', '#/team/marketing', '#/team/finance', '#/team/tech', '#/team/data', '#/team/gis']
const out = new URL(`./${phase}/`, import.meta.url).pathname
mkdirSync(out, { recursive: true })

const browser = await chromium.launch()
const errors = []
for (const width of widths) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 1, hasTouch: width < 640 })
  const page = await ctx.newPage()
  // past the front door, unless the login screen itself is being shot (SIGNED_OUT=1)
  // signed in: seed a fake Supabase session (never sent anywhere; the fixtures answer every request)
  if (process.env.SIGNED_OUT !== '1')
    await page.addInitScript(() => {
      const ref = 'tfceensikkfqlxrrgaki'
      const exp = Math.floor(Date.now() / 1000) + 3600
      const user = { id: 'shoot', aud: 'authenticated', role: 'authenticated', email: 'shoot@konu.in', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' }
      localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify({ access_token: 'a.b.c', token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r', user }))
    })
  await page.clock.setFixedTime(NOW)
  page.on('console', (m) => m.type() === 'error' && errors.push(`${width} ${page.url()} ${m.text()}`))
  page.on('pageerror', (e) => errors.push(`${width} ${page.url()} ${e.message}`))
  await page.route('**/api/meta*', (r) => r.fulfill({ json: meta }))
  await page.route('**/api/zoho*', (r) => r.fulfill({ json: zoho }))
  await page.route('**/api/social*', (r) => r.fulfill({ json: social }))
  await page.route('**/api/excel*', (r) => r.fulfill({ json: r.request().url().includes('files=1') ? files : business }))
  await page.route(/tile|basemaps|openstreetmap/, (r) => r.abort())
  for (const route of ROUTES) {
    await page.goto(BASE + route)
    await page.waitForTimeout(1200)
    const name = (route.replace(/[#/]+/g, '-').replace(/^-|-$/g, '') || 'home') + `-${width}`
    await page.screenshot({ path: `${out}${name}.png`, fullPage: true })
    const text = await page.evaluate(() => document.querySelector('main')?.innerText ?? '')
    writeFileSync(`${out}${name}.txt`, text)
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    if (over > 0) errors.push(`${width} ${route} horizontal overflow ${over}px`)
  }
  await ctx.close()
}
await browser.close()
writeFileSync(`${out}errors.txt`, errors.join('\n'))
console.log(errors.length ? errors.join('\n') : 'no console errors')
