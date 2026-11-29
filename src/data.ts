// Sample data only. Every value here is a stand-in until the real feeds are connected.
// IDs in comments map to the BRD Appendix E parameter dictionary.

export type Status = 'ok' | 'warn' | 'bad'
export type Period = 'today' | '7d' | '30d' | 'mtd'
export type TeamId = 'sales' | 'marketing' | 'finance' | 'operations' | 'data' | 'gis'

export const PERIODS: { id: Period; label: string; scale: number }[] = [
  { id: 'today', label: 'Today', scale: 1 / 30 },
  { id: '7d', label: '7 days', scale: 7 / 30 },
  { id: '30d', label: '30 days', scale: 1 },
  { id: 'mtd', label: 'Month', scale: 29 / 30 },
]

export type Kpi = {
  id: string
  label: string
  value: number // 30-day base value
  format: 'inr' | 'count' | 'pct' | 'months' | 'inrUnit'
  flow: boolean // scales with the period
  vsTarget: number // fraction, +0.12 = 12% ahead of target
  higherIsBetter: boolean
}

export const KPIS: Kpi[] = [
  { id: 'S-08', label: 'Bookings', value: 48_200_000, format: 'inr', flow: true, vsTarget: 0.12, higherIsBetter: true },
  { id: 'F-03', label: 'Cash collected', value: 31_400_000, format: 'inr', flow: true, vsTarget: -0.08, higherIsBetter: true },
  { id: 'S-01', label: 'New leads', value: 1284, format: 'count', flow: true, vsTarget: 0.06, higherIsBetter: true },
  { id: 'M-05', label: 'Cost per qualified lead', value: 742, format: 'inrUnit', flow: false, vsTarget: 0.14, higherIsBetter: false },
  { id: 'F-11', label: 'Runway', value: 14, format: 'months', flow: false, vsTarget: 0.17, higherIsBetter: true },
  { id: 'D-04', label: 'Verified listings live', value: 0.68, format: 'pct', flow: false, vsTarget: -0.03, higherIsBetter: true },
]

export type Metric = { label: string; value: string; note?: string; status?: Status }

export type Team = {
  id: TeamId
  name: string
  status: Status
  headline: string
  metrics: Metric[]
}

export const TEAMS: Team[] = [
  {
    id: 'sales',
    name: 'Sales',
    status: 'ok',
    headline: 'Ahead of target',
    metrics: [
      { label: 'Bookings this month', value: '₹4.66 Cr', note: '+12% vs target', status: 'ok' },
      { label: 'Qualified leads', value: '412', note: '32% of new leads' },
      { label: 'Site visits done', value: '186', note: '+9% vs last month', status: 'ok' },
      { label: 'Speed to lead', value: '11 min', note: 'Target 15 min', status: 'ok' },
    ],
  },
  {
    id: 'marketing',
    name: 'Marketing',
    status: 'warn',
    headline: 'Lead cost too high',
    metrics: [
      { label: 'Ad spend this month', value: '₹30.6 L', note: '94% of budget' },
      { label: 'Cost per qualified lead', value: '₹742', note: 'Limit ₹650', status: 'warn' },
      { label: 'Cost per booking', value: '₹41,200', note: '−6% vs last month', status: 'ok' },
      { label: 'Paid vs organic leads', value: '61 : 39' },
    ],
  },
  {
    id: 'finance',
    name: 'Finance',
    status: 'warn',
    headline: 'Collections behind pace',
    metrics: [
      { label: 'Revenue this month', value: '₹2.94 Cr', note: '+4% vs target', status: 'ok' },
      { label: 'Cash collected', value: '₹3.04 Cr', note: '−8% vs pace', status: 'warn' },
      { label: 'Cash in bank', value: '₹18.7 Cr' },
      { label: 'Runway', value: '14 months', note: 'Floor 12 months', status: 'ok' },
    ],
  },
  {
    id: 'operations',
    name: 'Operations',
    status: 'bad',
    headline: 'Inspections missed',
    metrics: [
      { label: 'MySecure plans active', value: '2,318', note: '+74 this month', status: 'ok' },
      { label: 'Inspections on time', value: '88%', note: 'Target 95%', status: 'bad' },
      { label: 'K-Report turnaround', value: '3.2 days', note: 'Target 4 days', status: 'ok' },
      { label: 'Renewals due in 30 days', value: '146' },
    ],
  },
  {
    id: 'data',
    name: 'Data',
    status: 'warn',
    headline: 'One source late',
    metrics: [
      { label: 'Rows added today', value: '41,280', note: '+6% vs yesterday', status: 'ok' },
      { label: 'Duplicates merged', value: '18%', note: 'Of raw rows' },
      { label: 'Fresh records', value: '91%', note: 'Updated within 7 days', status: 'ok' },
      { label: 'TG-RERA match', value: '83%', note: 'Projects matched', status: 'warn' },
    ],
  },
  {
    id: 'gis',
    name: 'GIS',
    status: 'ok',
    headline: 'Maps on track',
    metrics: [
      { label: 'Valid coordinates', value: '94.6%', note: 'Target 95%' },
      { label: 'Mapped properties', value: '1,12,480' },
      { label: 'Missing location', value: '6,032', note: '−1,140 this week', status: 'ok' },
      { label: 'Layers live', value: '7 of 9', note: 'Zoning pending licence' },
    ],
  },
]

// D-07: micro-market coverage, shown under GIS
export const MICRO_MARKETS: { name: string; coverage: number }[] = [
  { name: 'Kokapet', coverage: 0.92 },
  { name: 'Financial District', coverage: 0.87 },
  { name: 'Narsingi', coverage: 0.81 },
  { name: 'Neopolis', coverage: 0.74 },
  { name: 'Manchirevula', coverage: 0.58 },
]

export type Alert = { id: string; team: TeamId; level: 'bad' | 'warn'; text: string; ago: string }

export const ALERTS: Alert[] = [
  { id: 'a1', team: 'operations', level: 'bad', text: '3 inspections missed deadline', ago: '25 min' },
  { id: 'a2', team: 'marketing', level: 'warn', text: 'Lead cost ₹742, limit ₹650', ago: '1 h' },
  { id: 'a3', team: 'finance', level: 'warn', text: 'Collections 8% behind pace', ago: '3 h' },
  { id: 'a4', team: 'data', level: 'warn', text: 'TG-RERA feed 26 h late', ago: '5 h' },
]

export type Decision = { id: string; team: string; text: string; due: string }

export const DECISIONS: Decision[] = [
  { id: 'd1', team: 'Marketing', text: 'Approve December ad budget', due: 'Tue' },
  { id: 'd2', team: 'Sales', text: 'Kokapet developer tie-up', due: 'Fri' },
  { id: 'd3', team: 'GIS', text: 'Buy zoning layer licence', due: '5 Dec' },
]

// D-02: scraping pipeline by source tier
export type Source = {
  id: string
  name: string
  tier: string
  rows: number
  columns: number
  lastRun: string
  status: Status
  rate: number // rows added per tick, sample only
}

export const SOURCES: Source[] = [
  { id: 'T1', name: 'Property portals', tier: 'T1', rows: 1_024_880, columns: 46, lastRun: '2 min ago', status: 'ok', rate: 340 },
  { id: 'T2', name: 'Classifieds', tier: 'T2', rows: 512_430, columns: 31, lastRun: '6 min ago', status: 'ok', rate: 180 },
  { id: 'T3', name: 'Builder sites', tier: 'T3', rows: 218_760, columns: 38, lastRun: '14 min ago', status: 'ok', rate: 60 },
  { id: 'T4', name: 'TG-RERA', tier: 'T4', rows: 86_240, columns: 52, lastRun: '26 h ago', status: 'warn', rate: 0 },
]

// Rows collected per hour, last 24 hours (sample)
export const HOURLY = [
  62, 48, 31, 22, 18, 20, 44, 71, 96, 118, 124, 131, 127, 122, 119, 126, 134, 141, 129, 112, 98, 87, 79, 70,
]
