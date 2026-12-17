// Deterministic stand-in API responses for the before/after screenshots.
// Shapes follow the types in api/meta.ts, api/excel.ts and api/zoho.ts. Numbers are made up
// but fixed, so the same values render before and after the redesign.
export const NOW = Date.parse('2026-12-05T09:00:00+05:30')
const iso = (minsAgo) => new Date(NOW - minsAgo * 60_000).toISOString()
const day = (d) => new Date(NOW - d * 86_400_000).toISOString().slice(0, 10)

const tot = (spend, hiringSpend, leads, hiring) => ({ spend, hiringSpend, impressions: spend * 52, reach: spend * 31, clicks: Math.round(spend / 9), leads, hiring })
const PROJ = ['Sky Villas Kokapet', 'Aurum Tellapur', 'Konu Commercial']
const daily = Array.from({ length: 90 }, (_, i) => {
  const d = 89 - i
  const s = 900 + ((i * 37) % 700)
  const l = (i * 7) % 6
  return { date: day(d), spend: s, leads: l, hiring: i % 9 === 0 ? 1 : 0, byProject: { [PROJ[0]]: { spend: s * 0.5, leads: Math.ceil(l / 2) }, [PROJ[1]]: { spend: s * 0.3, leads: Math.floor(l / 3) }, [PROJ[2]]: { spend: s * 0.2, leads: 0 } } }
})
export const meta = {
  ok: true,
  fetchedAt: iso(1),
  apiVersion: 'v21.0',
  account: { id: 'act_1', name: 'Konu', currency: 'INR', timezone: 'Asia/Kolkata' },
  lifetime: { ...tot(684210, 42000, 1290, 88), since: '2025-06-01' },
  thisMonth: { ...tot(18420, 1200, 41, 3), from: '2026-12-01', to: '2026-12-05' },
  lastMonth: { ...tot(96310, 6400, 213, 11), from: '2026-11-01', to: '2026-11-30' },
  last30: tot(91200, 5200, 198, 9),
  daily,
  weekly: Array.from({ length: 12 }, (_, i) => ({ week: day(7 * (11 - i) + 4), spend: 14000 + ((i * 1311) % 9000), leads: 20 + ((i * 7) % 30) })),
  chartProjects: PROJ,
  funnel: { seen: 2843100, clicks: 31240, leads: 213 },
  alerts: [
    { id: 'cpl-up', level: 'bad', text: 'Cost per lead is up 22% on last month', since: iso(180) },
    { id: 'adset-learning', level: 'warn', text: '4 ad sets are stuck in learning', since: iso(1500) },
  ],
  monthly: Array.from({ length: 6 }, (_, i) => {
    // per-project split, varying month to month; totals are the sum of the parts
    const sh = [[0.5, 0.3, 0.1], [0.45, 0.3, 0.15], [0.4, 0.35, 0.15], [0.55, 0.2, 0.15], [0.35, 0.4, 0.15], [0.5, 0.3, 0.12]][i]
    const spend = [52000, 61000, 78000, 96000, 88000, 18420][i]
    const leads = [120, 150, 190, 213, 170, 41][i]
    const hiringSpend = [3000, 3500, 4000, 4500, 5000, 900][i]
    const byProject = Object.fromEntries([
      ...PROJ.map((p, k) => [p, { spend: Math.round((spend - hiringSpend) * sh[k]), leads: Math.round(leads * sh[k] * (k === 2 ? 0.6 : 1.1)) }]),
      ['Other', { spend: Math.round((spend - hiringSpend) * (1 - sh[0] - sh[1] - sh[2])), leads: 4 }],
      ['Hiring', { spend: hiringSpend, leads: 0 }],
    ])
    return { month: `2026-${String(7 + i).padStart(2, '0')}`, spend, hiringSpend, leads, hiring: 6 + i, byProject }
  }),
  running: { campaigns: 5, adSets: 4, dailyBudget: 3800 },
  totalCampaigns: 14,
  lastSpendDate: day(0),
  campaigns: [
    { id: 'c1', name: 'Sky Villas Kokapet | Leads | Nov', project: PROJ[0], goal: 'Leads', hiring: false, running: true, dailyBudget: 1500, spend30: 41200, leads30: 102, impressions30: 2142400, clicks30: 4578, updated: iso(600) },
    { id: 'c2', name: 'Aurum Tellapur | Leads', project: PROJ[1], goal: 'Leads', hiring: false, running: true, dailyBudget: 1000, spend30: 26400, leads30: 61, impressions30: 1372800, clicks30: 2933, updated: iso(3000) },
    { id: 'c3', name: 'Konu Commercial | Awareness', project: PROJ[2], goal: 'Awareness', hiring: false, running: true, dailyBudget: 600, spend30: 14100, leads30: 18, impressions30: 733200, clicks30: 1567, updated: iso(9000) },
    { id: 'c4', name: 'Hiring | Sales associates Hyderabad', project: 'Hiring', goal: 'Leads', hiring: true, running: true, dailyBudget: 400, spend30: 5200, leads30: 9, impressions30: 270400, clicks30: 578, updated: iso(20000) },
    { id: 'c5', name: 'Retargeting | All projects', project: 'Other', goal: 'Leads', hiring: false, running: true, dailyBudget: 300, spend30: 4300, leads30: 8, impressions30: 223600, clicks30: 478, updated: iso(40000) },
  ],
  campaignDaily: {
    days: Array.from({ length: 30 }, (_, i) => day(29 - i)),
    campaigns: [
      ['c1', 'Sky Villas Kokapet | Leads | Nov', PROJ[0], 'Leads', 1370, 9.2],
      ['c2', 'Aurum Tellapur | Leads', PROJ[1], 'Leads', 880, 11],
      ['c3', 'Konu Commercial | Awareness', PROJ[2], 'Awareness', 470, 0.55],
      ['c5', 'Retargeting | All projects', 'Other', 'Leads', 143, 42],
      ['c4', 'Hiring | Sales associates Hyderabad', 'Hiring', 'Leads', 173, 7],
    ].map(([id, name, project, goal, perDay, cpe], k) => ({
      id, name, project, goal, running: true, hiring: project === 'Hiring',
      spend: Array.from({ length: 30 }, (_, i) => Math.round(perDay * (0.7 + ((i * (k + 3)) % 7) / 10))),
      engagement: Array.from({ length: 30 }, (_, i) => Math.round((perDay * (0.7 + ((i * (k + 3)) % 7) / 10)) / cpe * (0.8 + ((i * 5) % 4) / 10))),
      leads: Array.from({ length: 30 }, (_, i) => (goal === 'Leads' ? (i * (k + 2)) % 5 : 0)),
    })),
  },
  projects: [
    { name: PROJ[0], spend30: 41200, leads30: 102, impressions30: 2142400, clicks30: 4578, running: true, hiring: false },
    { name: PROJ[1], spend30: 26400, leads30: 61, impressions30: 1372800, clicks30: 2933, running: true, hiring: false },
    { name: PROJ[2], spend30: 14100, leads30: 18, impressions30: 733200, clicks30: 1567, running: true, hiring: false },
    { name: 'Other', spend30: 4300, leads30: 8, impressions30: 223600, clicks30: 478, running: true, hiring: false },
    { name: 'Hiring', spend30: 5200, leads30: 9, impressions30: 270400, clicks30: 578, running: true, hiring: true },
  ],
  recentEdits: [
    { name: 'Sky Villas Kokapet | Leads | Nov', when: iso(600) },
    { name: 'Aurum Tellapur | Leads', when: iso(3000) },
  ],
}

const ST = ['New', 'In discussion', 'Site visit', 'Negotiation', 'On hold', 'Closed', 'Lost', 'Not mentioned']
const stages = (base) => ST.map((stage, i) => ({ stage, count: Math.max(0, base - i * Math.ceil(base / 9)) }))
export const business = {
  ok: true,
  // BLOCKED=1 shows the notice for a sheet Microsoft would not open
  blocked: process.env.BLOCKED === '1'
    ? [{ key: 'budget', name: 'KONU BUDGET.xlsx', url: 'https://example.sharepoint.com/personal/former_user/Documents/KONU%20BUDGET.xlsx', where: 'Former User’s OneDrive', error: 'Microsoft Graph 423: Access to this site has been blocked. Please contact the administrator to resolve this problem' }]
    : [],
  checkedAt: iso(2),
  sales: {
    pipeline: {
      total: 312,
      stages: stages(80),
      raw: [{ label: 'Interested', count: 120 }, { label: 'Call back', count: 88 }, { label: 'Visited', count: 41 }, { label: 'Not interested', count: 63 }],
      byOwner: [
        { owner: 'Ravi Kumar', total: 118, stages: { New: 30, 'In discussion': 40, 'Site visit': 20, Negotiation: 8, Closed: 4 } },
        { owner: 'Sneha Reddy', total: 96, stages: { New: 22, 'In discussion': 31, 'Site visit': 18, Negotiation: 6, Closed: 3 } },
        { owner: 'Arjun Varma', total: 98, stages: { New: 40, 'In discussion': 28, 'Site visit': 9, Negotiation: 3, Lost: 5 } },
      ],
      byRequirement: [{ label: '3 BHK', count: 140 }, { label: '4 BHK villa', count: 72 }, { label: 'Commercial', count: 51 }, { label: 'Plot', count: 49 }],
      mandates: 12,
      kReport: [{ label: 'Hot', count: 24 }, { label: 'Warm', count: 61 }, { label: 'Cold', count: 99 }],
      asOf: day(1),
    },
    leads: {
      total: 214,
      stages: stages(60),
      raw: [{ label: 'Follow up', count: 90 }, { label: 'Site visit planned', count: 30 }],
      bySalesPerson: [
        { name: 'Ravi Kumar', total: 88, overdue: 9, revenue: 6400000 },
        { name: 'Sneha Reddy', total: 71, overdue: 4, revenue: 4200000 },
        { name: 'Arjun Varma', total: 55, overdue: 13, revenue: 2100000 },
      ],
      expectedRevenue: 12700000,
      followUps: { overdue: 26, today: 7, next7: 31, later: 40, none: 110 },
      unreadDates: ['next week', 'after diwali'],
      calendar: Array.from({ length: 14 }, (_, i) => ({ date: day(-i), count: (i * 5) % 7 })),
    },
    siteVisits: { leads: 64, done: 41, pending: 17, rejected: 6, sourced: 22, upcoming: [{ date: day(-1), count: 3 }, { date: day(-3), count: 2 }] },
    calling: { total: 1480, raw: [{ label: 'Connected', count: 620 }, { label: 'Not reachable', count: 540 }, { label: 'Busy', count: 320 }], stages: stages(50) },
    campaigns: {
      total: 422,
      followedUp: 238,
      projects: [
        { project: PROJ[0], leads: 220, followedUp: 140, stages: stages(30) },
        { project: PROJ[1], leads: 150, followedUp: 80, stages: stages(20) },
        { project: PROJ[2], leads: 52, followedUp: 18, stages: stages(8) },
      ],
      byMonth: [{ month: '2026-09', count: 90 }, { month: '2026-10', count: 140 }, { month: '2026-11', count: 151 }, { month: '2026-12', count: 41 }],
      inventoryRequests: 17,
    },
  },
  finance: {
    closures: {
      deals: 6,
      dealValue: 42200000,
      commission: 844000,
      tokens: 300000,
      received: 640000,
      invoiced: 5,
      paid: 4,
      items: [
        { label: 'Sky Villas Kokapet · Villa 14', dealValue: 18500000, commission: 370000, token: 100000, invoiced: true, paid: true, expectedBy: null, payment: 'Received' },
        { label: 'Aurum Tellapur · 3B-1204', dealValue: 9400000, commission: 188000, token: 50000, invoiced: true, paid: true, expectedBy: null, payment: 'Received' },
        { label: 'Konu Commercial · Unit 3', dealValue: 7200000, commission: 144000, token: 100000, invoiced: true, paid: false, expectedBy: day(-12), payment: 'Pending' },
        { label: 'Resale · Gachibowli 2BHK', dealValue: 5274000, commission: 105480, token: 50000, invoiced: true, paid: true, expectedBy: null, payment: 'Received' },
        { label: 'Plot · Shankarpally', dealValue: 1826000, commission: 36520, token: null, invoiced: false, paid: true, expectedBy: null, payment: 'Received' },
        { label: 'Rental · Kondapur office', dealValue: null, commission: null, token: null, invoiced: false, paid: false, expectedBy: null, payment: '' },
      ],
    },
    pipelineRevenue: { total: 12700000, byStage: [{ stage: 'Negotiation', amount: 6400000, count: 9 }, { stage: 'Site visit', amount: 4200000, count: 18 }, { stage: 'In discussion', amount: 2100000, count: 40 }] },
    revenuePlan: { total: 2400000, byMonth: [{ month: '2026-12', amount: 640000, count: 3 }, { month: '2027-01', amount: 900000, count: 4 }, { month: '2027-02', amount: 860000, count: 3 }], lastModified: iso(4000) },
    adPlan: { title: 'December ad budget', projects: [{ project: PROJ[0], daily: 1500, monthly: 45000, gst: 8100, total: 53100 }, { project: PROJ[1], daily: 1000, monthly: 30000, gst: 5400, total: 35400 }, { project: PROJ[2], daily: 600, monthly: 18000, gst: 3240, total: 21240 }], monthly: 93000, total: 109740, lastModified: iso(8000) },
  },
  alerts: [
    { id: 'overdue', team: 'sales', level: 'bad', text: '26 follow-ups are overdue', since: iso(240) },
    { id: 'adleads', team: 'sales', level: 'warn', text: '184 ad leads not followed up yet', since: iso(2000) },
    { id: 'collect', team: 'finance', level: 'warn', text: '₹2,04,000 commission still to collect', since: iso(5000) },
  ],
  sources: [
    { key: 'active_leads', name: 'Active leads', url: 'https://example.sharepoint.com/a', lastModified: iso(90), owner: 'Sales', tabs: ['Leads'] },
    { key: 'targets', name: 'Targets', url: 'https://example.sharepoint.com/b', lastModified: iso(3000), owner: 'Finance', tabs: ['Closures'] },
    { key: 'campaign_leads', name: 'Campaign leads', url: 'https://example.sharepoint.com/c', lastModified: iso(400), owner: 'Marketing', tabs: ['Sky Villas', 'Aurum'] },
  ],
  unmapped: [],
}

export const files = {
  ok: true,
  checkedAt: iso(3),
  total: 14,
  hidden: 2,
  groups: [
    { id: 'campaign-leads', name: 'Campaign leads', files: [
      { id: 'f1', name: 'Leads of both campaigns - Sky Villas Kokapet and Aurum Tellapur (final, updated weekly).xlsx', url: 'https://example.sharepoint.com/f1', owner: 'Marketing', lastModified: iso(400), copies: 3 },
      { id: 'f2', name: 'Campaign leads Nov.xlsx', url: 'https://example.sharepoint.com/f2', owner: 'Marketing', lastModified: iso(9000), copies: 1 },
    ] },
    { id: 'sales-leads', name: 'Sales leads & clients', files: [
      { id: 'f3', name: 'Active leads tracker 2026.xlsx', url: 'https://example.sharepoint.com/f3', owner: 'Sales', lastModified: iso(90), copies: 1 },
      { id: 'f4', name: 'Agent leads - Hyderabad west zone - Gachibowli, Kondapur, Madhapur.xlsx', url: 'https://example.sharepoint.com/f4', owner: 'Sales', lastModified: iso(20000), copies: 2 },
      { id: 'f5', name: 'Cold calling list.xlsx', url: 'https://example.sharepoint.com/f5', owner: 'Sales', lastModified: null, copies: 1 },
    ] },
    { id: 'finance', name: 'Finance & budgets', files: [
      { id: 'f6', name: 'Konu budget FY26-27.xlsx', url: 'https://example.sharepoint.com/f6', owner: 'Finance', lastModified: iso(3000), copies: 1 },
      { id: 'f7', name: 'P&L monthly.xlsx', url: 'https://example.sharepoint.com/f7', owner: 'Finance', lastModified: iso(30000), copies: 1 },
    ] },
  ],
}

const zc = (pairs) => pairs.map(([label, count]) => ({ label, count }))
export const zoho = {
  filter: { days: null, source: null, sources: [{ label: 'Meta Ads', count: 146 }, { label: 'Instagram', count: 61 }, { label: 'Walk-in', count: 22 }, { label: 'Referral', count: 14 }, { label: 'Website', count: 9 }] },
  ok: true,
  checkedAt: iso(1),
  lastChange: iso(25),
  enquiries: {
    total: 1874,
    converted: 64,
    new7: 52,
    new30: 230,
    prev30: 205,
    worked: 1210,
    untouched: 664,
    quiet14: 118,
    weekly: Array.from({ length: 12 }, (_, i) => ({ week: day(7 * (11 - i) + 4), count: 30 + ((i * 13) % 40) })),
    byStatus: zc([['Cold', 99], ['Warm', 31], ['Hot', 9], ['Not interested', 7], ['Unknown', 4]]),
    bySource: zc([['Meta Ads', 820], ['NoBroker', 310], ['99acres', 290], ['MagicBricks', 160], ['Website', 120], ['Walk-in', 80], ['Agents and brokers', 94]]),
    byCampaign: zc([['Sky Villas Kokapet Nov', 410], ['Aurum Tellapur', 260], ['Retargeting', 150]]),
    byInterest: zc([['3 BHK', 700], ['Villa', 420], ['Commercial', 190], ['Plot', 140]]),
    byPlatform: zc([['Facebook', 520], ['Instagram', 300], ['NoBroker', 310], ['99acres', 290], ['Housing.com', 110]]),
    lost: 7, lostReasons: [], lastLost: iso(1440 * 3),
    byList: zc([['Oct calling list', 420], ['Expo walk-ins', 180], ['Old database', 95]]),
    byClientType: zc([['Buyer', 940], ['Tenant', 210], ['Seller', 60]]),
    byForm: zc([['Sky Villas lead form', 380], ['Aurum enquiry form', 240]]),
    byArea: zc([['Kokapet', 310], ['Tellapur', 220], ['Gachibowli', 140], ['Narsingi', 90]]),
    linkedToClient: 248,
    rounds: [{ label: 'Remarks(29-09-2026)', filled: 310 }, { label: 'Remarks(14-10-2026)', filled: 180 }],
  },
  clients: {
    total: 278, new30: 22, byStatus: zc([['Cold', 120], ['Warm', 64], ['Hot', 18], ['Not mentioned', 76]]),
    bySource: zc([['Facebook', 96], ['Instagram', 54], ['Walk-in', 30], ['Added in Zoho', 70]]),
    byPropertyType: zc([['Apartment', 150], ['Villa', 60], ['Plot', 20]]),
    byLocation: zc([['Kokapet', 70], ['Tellapur', 52], ['Gachibowli', 31]]),
    byList: zc([['Nov list', 40]]), byClientType: zc([['Buyer', 190], ['Tenant', 30]]), byCampaign: [],
    followUpOpen: 88, followUpDone: 140, lastFollowUp: iso(600), nextDue: 34, nextOverdue: 19, siteVisitDone: 61, withEnquiry: 200,
    journey: zc([['Start', 261], ['In Progress', 0], ['Completed', 0], ['Not set', 17]]), autoFollowUp: 278, enquiries: zc([['1 enquiry', 120], ['2 enquiries', 22], ['3 or more', 6], ['No enquiry', 130]]), enquiredAgain30: 41,
  },
  asks: {
    clients: 278, clear: 236,
    segments: [
      { label: '2BHK apartment, resale', count: 96, warm: 14, lost: 22, visits: 3, budget: '₹50 L – 1 Cr', place: 'Medchal', purpose: 'To live in' },
      { label: 'Plot', count: 88, warm: 6, lost: 31, visits: 1, budget: 'Under ₹50 L', place: 'Medchal', purpose: 'Investment' },
      { label: '3BHK apartment', count: 18, warm: 6, lost: 2, visits: 1, budget: '₹1 – 2 Cr', place: 'Kondapur', purpose: null },
      { label: 'Villa', count: 11, warm: 2, lost: 3, visits: 0, budget: '₹1 – 2 Cr', place: null, purpose: null },
      { label: 'Land', count: 9, warm: 1, lost: 4, visits: 0, budget: null, place: 'Nawabpet', purpose: 'Investment' },
      { label: '2BHK apartment, new', count: 7, warm: 2, lost: 1, visits: 0, budget: '₹50 L – 1 Cr', place: null, purpose: null },
      { label: 'Commercial', count: 4, warm: 0, lost: 1, visits: 0, budget: '₹2 Cr and up', place: null, purpose: null },
      { label: 'Commercial to rent', count: 3, warm: 1, lost: 0, visits: 0, budget: null, place: null, purpose: null },
    ],
    byBudget: zc([['Under ₹50 L', 61], ['₹50 L – 1 Cr', 70], ['₹1 – 2 Cr', 19], ['₹2 Cr and up', 4]]),
    byKind: zc([['Apartment', 121], ['Plot', 88], ['Villa', 11], ['Land', 9], ['Commercial', 7]]),
    byPurpose: zc([['Investment', 34], ['To live in', 22]]),
    byPlace: zc([['Medchal', 64], ['Rudraram', 18], ['Kompally', 12], ['Kondapur', 9], ['Nawabpet', 6], ['Beeramguda', 4]]),
  },
  notesRead: {
    texts: 1180, unclear: 212, people: 264, readable: 221,
    sources: zc([['Notes', 544], ['Follow-up log', 230], ['Client follow-up notes', 223], ['Client remarks', 138], ['Call notes', 79], ['Calling-round remarks', 130]]),
    blockers: [
      { label: 'Can’t be reached', people: 96, recent: 18 }, { label: 'Not interested', people: 58, recent: 7 }, { label: 'Budget doesn’t fit', people: 31, recent: 4 },
      { label: 'Not now, maybe later', people: 26, recent: 5 }, { label: 'Wants a different area', people: 19, recent: 2 }, { label: 'Only enquiring', people: 14, recent: 1 },
      { label: 'Bought elsewhere', people: 11, recent: 2 }, { label: 'Needs family’s say', people: 9, recent: 3 }, { label: 'Wrong or invalid number', people: 7, recent: 0 },
    ],
    progress: [
      { label: 'Details sent or asked for', people: 88, recent: 21 }, { label: 'Asked to call back', people: 64, recent: 12 }, { label: 'Interested', people: 41, recent: 9 },
      { label: 'Site visit planned', people: 9, recent: 3 }, { label: 'Site visit done', people: 4, recent: 1 },
    ],
    standing: zc([['Can’t be reached', 62], ['Not interested', 44], ['Asked to call back', 31], ['Details sent or asked for', 27], ['Budget doesn’t fit', 16], ['Not now, maybe later', 12], ['Bought elsewhere', 9], ['Interested', 11], ['Site visit planned', 5], ['Nothing clear in the notes', 43]]),
    lostSaid: zc([['Not interested', 38], ['Budget doesn’t fit', 14], ['Bought elsewhere', 9], ['Wants a different area', 6]]),
  },
  adLeads: {
    total: 99, followed: 71, waiting3: 22, within1: 38, medianHours: 19, reached: 44, warm: 12, lost: 21,
    how: zc([['Calling-round remarks', 65], ['Note added', 41], ['Call logged', 24], ['Client record notes', 52], ['Follow-up log', 30]]),
    byCampaign: [{ label: 'Naveen_Leads_RainbowMedows', total: 38, followed: 31 }, { label: 'rainbowmeadows_leads_telangana_sep2026', total: 26, followed: 22 }, { label: 'SriSaiKrishna_Leads_Telegana+AP_Sep2026', total: 19, followed: 9 }, { label: 'Campaign not recorded', total: 16, followed: 9 }],
    monthly: [{ month: '2026-07', total: 0, followed: 0 }, { month: '2026-08', total: 4, followed: 4 }, { month: '2026-09', total: 41, followed: 36 }, { month: '2026-10', total: 33, followed: 24 }, { month: '2026-11', total: 15, followed: 6 }, { month: '2026-12', total: 6, followed: 1 }],
  },
  health: [
    { module: 'Enquiries', field: 'Client Status', filled: 150, total: 1874, offList: zc([['Warm Lead', 12], ['Cold Lead', 30]]) },
    { module: 'Enquiries', field: 'Enquiry Source', filled: 1780, total: 1874, offList: zc([['fb', 22]]) },
    { module: 'Clients', field: 'Client Type', filled: 260, total: 278, offList: [] },
    { module: 'Deals', field: 'Amount', filled: 70, total: 92, offList: [] },
  ],
  deals: {
    total: 92, open: 61, openValue: 312000000, weighted: 88000000, won: 6, wonValue: 42200000, lost: 25, lostValue: 61000000, withAmount: 70,
    stages: [
      { stage: 'Qualification', count: 22, value: 90000000, kind: 'open' },
      { stage: 'Site visit', count: 18, value: 82000000, kind: 'open' },
      { stage: 'Negotiation', count: 14, value: 96000000, kind: 'open' },
      { stage: 'Booking', count: 7, value: 44000000, kind: 'open' },
      { stage: 'Closed won', count: 6, value: 42200000, kind: 'won' },
      { stage: 'Closed lost', count: 25, value: 61000000, kind: 'lost' },
    ],
    lossReasons: zc([['Budget', 9], ['Location', 7], ['Bought elsewhere', 5], ['No response', 4]]),
    closingSoon: 5, pastClose: 8, stuck14: 11,
    won30: 0, lost30: 3, lastWon: iso(1440 * 47), lastLost: iso(1440 * 6),
    byType: zc([['Resale', 40], ['New booking', 38], ['Rental', 14]]),
    money: { agreedWon: 41500000, agreedCount: 6, booking: 3200000, bookingCount: 9, commissionWon: 830000, commissionAll: 2100000 },
  },
  activity: {
    calls: { total: 6420, last30: 890, prev30: 940, avgMinutes: 3.4, byResult: zc([['Connected', 520], ['Not reachable', 240], ['Busy', 130]]), byType: zc([['Outbound', 800], ['Inbound', 90]]), byStatus: zc([['Completed', 610], ['Scheduled', 40], ['Overdue', 9]]), byPurpose: zc([['Follow-up', 400], ['Prospecting', 120], ['Negotiation', 40]]), overdue: 9, scheduledInCrm: 96, withAgenda: 14, weekly: Array.from({ length: 12 }, (_, i) => ({ week: day(7 * (11 - i) + 4), count: 180 + ((i * 29) % 80) })) },
    meetings: { last30: 34, next7: 6, byVenue: zc([['Client location', 20], ['Office', 12], ['Online', 2]]) },
    visits: { byStatus: zc([['Completed', 30], ['Scheduled', 9], ['Cancelled', 2]]), upcoming: 5, notUpdated: 4 },
    offerStatus: zc([['Accepted', 6], ['Negotiation', 5], ['Rejected', 2]]), offerValue: 39000000, notes: 1420,
    tasks: { open: 48, overdue: 12 },
    siteVisits: 41,
    offers: 13,
    followUpLogs: 2210,
    followUps: {
      daily: Array.from({ length: 30 }, (_, i) => ({ date: day(29 - i), count: [12, 18, 9, 0, 22, 25, 17][i % 7] + (i % 5) })),
      last7: 118, prev7: 104, last: iso(180), reasonField: 'Follow-up reason',
      reasons: zc([['Site visit reminder', 410], ['Price discussion', 320], ['Documents pending', 190], ['Not reachable, call back', 170], ['Requirement change', 90], ['Not mentioned', 260]]),
      byType: zc([['Call', 90], ['Email', 1], ['Meeting', 1], ['Not given', 138]]),
    },
  },
  alerts: [
    { id: 'untouched', level: 'bad', text: '664 enquiries have no status yet', },
    { id: 'pastclose', level: 'warn', text: '8 deals are past their closing date' },
  ],
}

// organic social, last 30 days (YouTube not connected, to show that state)
const sdays = Array.from({ length: 30 }, (_, i) => day(29 - i))
const spark = (seed, every) => sdays.map((_, i) => (i % every === seed % every ? 80 + ((i * seed * 37) % 400) : 0))
export const social = {
  ok: true,
  fetchedAt: iso(2),
  days: sdays,
  platforms: [
    { key: 'facebook', ok: true, name: 'Konu Proptech', url: 'https://facebook.com/', followers: 12840, posts30: 9, engagement30: 2140, views30: null, daily: spark(3, 3), top: [{ title: 'Sky Villas Kokapet: site walk-through this Sunday', date: iso(1440 * 6), engagement: 512, url: null }] },
    { key: 'instagram', ok: true, name: '@konu.proptech', url: 'https://instagram.com/', followers: 8710, posts30: 14, engagement30: 3910, views30: null, daily: spark(2, 2), top: [{ title: 'Before and after: a 3 BHK in Tellapur', date: iso(1440 * 11), engagement: 864, url: null }] },
    { key: 'youtube', ok: false, error: 'YouTube is not connected yet', missing: ['YOUTUBE_API_KEY', 'YOUTUBE_CHANNEL_ID'] },
  ],
}
