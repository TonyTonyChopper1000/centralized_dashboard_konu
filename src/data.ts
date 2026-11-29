// Sample data only. Every value here is a stand-in until the real feeds are connected.
// IDs in comments map to the BRD Appendix E parameter dictionary.

export type Status = 'ok' | 'warn' | 'bad'
export type Period = 'today' | '7d' | '30d' | 'mtd'
export type TeamId = 'sales' | 'marketing' | 'finance' | 'tech' | 'data' | 'gis'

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
  team: TeamId
}

export const KPIS: Kpi[] = [
  { id: 'S-08', label: 'Bookings', value: 48_200_000, format: 'inr', flow: true, vsTarget: 0.12, higherIsBetter: true, team: 'sales' },
  { id: 'F-03', label: 'Cash collected', value: 31_400_000, format: 'inr', flow: true, vsTarget: -0.08, higherIsBetter: true, team: 'finance' },
  { id: 'S-01', label: 'New leads', value: 1284, format: 'count', flow: true, vsTarget: 0.06, higherIsBetter: true, team: 'sales' },
  { id: 'M-05', label: 'Cost per qualified lead', value: 742, format: 'inrUnit', flow: false, vsTarget: 0.14, higherIsBetter: false, team: 'marketing' },
  { id: 'F-11', label: 'Runway', value: 14, format: 'months', flow: false, vsTarget: 0.17, higherIsBetter: true, team: 'finance' },
  { id: 'D-04', label: 'Verified listings live', value: 0.68, format: 'pct', flow: false, vsTarget: -0.03, higherIsBetter: true, team: 'data' },
]

export type Metric = { label: string; value: string; note?: string; status?: Status }
export type Row = { label: string; value: string; share?: number; status?: Status; note?: string }

export type Team = {
  id: TeamId
  name: string
  group?: string // who does the work, shown in brackets
  status: Status
  headline: string
  metrics: Metric[] // first two show on Overview
  trend: { label: string; months: string[]; values: number[]; unit: string }
  detail: { title: string; rows: Row[] }
  live?: boolean // numbers come from a live source
}

const MONTHS = ['Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov']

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
      { label: 'Win rate', value: '18%', note: 'Same as last month' },
      { label: 'Open pipeline', value: '₹21.8 Cr', note: '1.4× next month target', status: 'ok' },
    ],
    trend: { label: 'Bookings, ₹ Cr', months: MONTHS, values: [3.1, 3.4, 3.2, 3.9, 4.2, 4.66], unit: 'Cr' },
    detail: {
      title: 'Lead journey this month',
      rows: [
        { label: 'New leads', value: '1,241', share: 1 },
        { label: 'Contacted', value: '1,018', share: 0.82 },
        { label: 'Qualified', value: '412', share: 0.33 },
        { label: 'Site visit', value: '186', share: 0.15 },
        { label: 'Booked', value: '74', share: 0.06 },
      ],
    },
  },
  {
    id: 'marketing',
    name: 'Marketing',
    status: 'warn',
    headline: 'Lead cost too high',
    metrics: [
      { label: 'Cost per qualified lead', value: '₹742', note: 'Limit ₹650', status: 'warn' },
      { label: 'Ad spend this month', value: '₹30.6 L', note: '94% of budget' },
      { label: 'Cost per booking', value: '₹41,200', note: '−6% vs last month', status: 'ok' },
      { label: 'Paid vs organic leads', value: '61 : 39' },
      { label: 'Website to lead', value: '2.8%', note: '+0.3 pts', status: 'ok' },
      { label: 'Campaigns live', value: '14' },
    ],
    trend: { label: 'Cost per qualified lead, ₹', months: MONTHS, values: [598, 612, 640, 655, 701, 742], unit: '₹' },
    detail: {
      title: 'Leads by channel this month',
      rows: [
        { label: 'Meta ads', value: '486', share: 0.39 },
        { label: 'Google ads', value: '271', share: 0.22 },
        { label: 'Website, organic', value: '258', share: 0.21 },
        { label: 'WhatsApp', value: '149', share: 0.12 },
        { label: 'Referrals', value: '77', share: 0.06 },
      ],
    },
  },
  {
    id: 'finance',
    name: 'Finance',
    status: 'warn',
    headline: 'Collections behind pace',
    metrics: [
      { label: 'Cash collected', value: '₹3.04 Cr', note: '−8% vs pace', status: 'warn' },
      { label: 'Revenue this month', value: '₹2.94 Cr', note: '+4% vs target', status: 'ok' },
      { label: 'Cash in bank', value: '₹18.7 Cr' },
      { label: 'Runway', value: '14 months', note: 'Floor 12 months', status: 'ok' },
      { label: 'Monthly burn', value: '₹1.34 Cr', note: '−3% vs last month', status: 'ok' },
      { label: 'Overdue invoices', value: '₹62 L', note: '23 invoices', status: 'warn' },
    ],
    trend: { label: 'Cash collected, ₹ Cr', months: MONTHS, values: [2.2, 2.5, 2.4, 2.9, 3.1, 3.04], unit: 'Cr' },
    detail: {
      title: 'Money owed to us, by age',
      rows: [
        { label: 'Not yet due', value: '₹1.12 Cr', share: 0.55 },
        { label: '1–30 days late', value: '₹38 L', share: 0.19 },
        { label: '31–60 days late', value: '₹16 L', share: 0.08, status: 'warn' },
        { label: '60+ days late', value: '₹8 L', share: 0.04, status: 'bad' },
      ],
    },
  },
  {
    id: 'tech',
    name: 'Tech',
    group: 'PeopleTech',
    status: 'bad',
    headline: 'Release blocked',
    metrics: [
      { label: 'Urgent bugs open', value: '2', note: 'Block release v2.4', status: 'bad' },
      { label: 'BRD features done', value: '72%', note: '+6 pts this sprint', status: 'ok' },
      { label: 'Sprint delivered', value: '86%', note: 'Target 90%', status: 'warn' },
      { label: 'Tests passing', value: '94%', note: '1,128 of 1,200' },
      { label: 'Uptime', value: '99.92%', note: 'Last 30 days', status: 'ok' },
      { label: 'Next release', value: 'v2.4', note: 'Planned 4 Dec' },
    ],
    trend: { label: 'BRD features done, %', months: MONTHS, values: [31, 40, 48, 57, 66, 72], unit: '%' },
    detail: {
      title: 'Progress by module',
      rows: [
        { label: 'MLS & listings', value: '88%', share: 0.88 },
        { label: 'MySecure', value: '81%', share: 0.81 },
        { label: 'K-Report', value: '74%', share: 0.74 },
        { label: 'Kestimate', value: '62%', share: 0.62 },
        { label: 'Bujji AI', value: '41%', share: 0.41, status: 'warn' },
      ],
    },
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
      { label: 'Properties on file', value: '1,18,512' },
      { label: 'Verified listings live', value: '68%', note: 'Target 70%', status: 'warn' },
    ],
    trend: { label: 'Rows collected, lakh', months: MONTHS, values: [6.1, 7.4, 8.8, 10.9, 14.2, 18.4], unit: 'L' },
    detail: { title: 'Sources', rows: [] }, // the live source list renders here
  },
  {
    // GIS check of Nawabpet Mandal, 29 Nov 2026 (see src/gis.ts): a snapshot, not a live feed
    id: 'gis',
    name: 'GIS',
    status: 'warn',
    headline: 'Only 14% of parcels fully usable',
    metrics: [
      { label: 'Fully usable parcels', value: '14.1%', note: '671 of 4,750', status: 'bad' },
      { label: 'Complete boundary', value: '18.8%', note: '81% cut off in export', status: 'bad' },
      { label: 'Survey number present', value: '89.3%', note: '507 blank', status: 'ok' },
      { label: 'Villages covered', value: '18', note: 'All of Nawabpet Mandal', status: 'ok' },
      { label: 'Parcels digitised', value: '4,750' },
      { label: 'Numbering issues', value: '111', note: '12 duplicates · ~99 gaps', status: 'warn' },
    ],
    trend: { label: 'Fully usable, %', months: MONTHS, values: [0, 0, 0, 0, 0, 14.1], unit: '%' },
    detail: {
      title: 'Most parcels by village',
      rows: [
        { label: 'Pulumamidi', value: '683', share: 1 },
        { label: 'Chittiguda', value: '613', share: 0.9 },
        { label: 'Yellakonda', value: '500', share: 0.73 },
        { label: 'Aknapur', value: '337', share: 0.49 },
        { label: 'Poolapalle', value: '306', share: 0.45 },
      ],
    },
  },
]

export type Alert = { id: string; team: TeamId; level: 'bad' | 'warn'; text: string; ago: string }

export const ALERTS: Alert[] = [
  { id: 'g1', team: 'gis', level: 'warn', text: '81% of parcel boundaries cut off in the export', ago: 'GIS check, 29 Nov' },
  { id: 'g2', team: 'gis', level: 'warn', text: '507 parcels have no survey number', ago: 'GIS check, 29 Nov' },
  { id: 'g3', team: 'gis', level: 'warn', text: '12 duplicate survey numbers (11 in Pulumamidi)', ago: 'GIS check, 29 Nov' },
  { id: 'a1', team: 'tech', level: 'bad', text: '2 urgent bugs block release v2.4', ago: '25 min ago' },
  { id: 'a2', team: 'marketing', level: 'warn', text: 'Lead cost ₹742, limit ₹650', ago: '1 h ago' },
  { id: 'a3', team: 'finance', level: 'warn', text: 'Collections 8% behind pace', ago: '3 h ago' },
  { id: 'a4', team: 'data', level: 'warn', text: 'TG-RERA feed 26 h late', ago: '5 h ago' },
]

export type Decision = { id: string; team: TeamId; text: string; due: string }

export const DECISIONS: Decision[] = [
  { id: 'd1', team: 'marketing', text: 'Approve December ad budget', due: 'Tue' },
  { id: 'd2', team: 'sales', text: 'Kokapet developer tie-up', due: 'Fri' },
  { id: 'd3', team: 'gis', text: 'Buy zoning layer licence', due: '5 Dec' },
]

// D-02: scraping pipeline by source tier
export type Source = {
  id: string
  name: string
  rows: number
  columns: number
  lastRun: string
  status: Status
  rate: number // rows added per tick, sample only
}

export const SOURCES: Source[] = [
  { id: 'T1', name: 'Property portals', rows: 1_024_880, columns: 46, lastRun: '2 min ago', status: 'ok', rate: 340 },
  { id: 'T2', name: 'Classifieds', rows: 512_430, columns: 31, lastRun: '6 min ago', status: 'ok', rate: 180 },
  { id: 'T3', name: 'Builder sites', rows: 218_760, columns: 38, lastRun: '14 min ago', status: 'ok', rate: 60 },
  { id: 'T4', name: 'TG-RERA', rows: 86_240, columns: 52, lastRun: '26 h ago', status: 'warn', rate: 0 },
]

// Rows collected per hour, last 24 hours (sample)
export const HOURLY = [
  62, 48, 31, 22, 18, 20, 44, 71, 96, 118, 124, 131, 127, 122, 119, 126, 134, 141, 129, 112, 98, 87, 79, 70,
]
