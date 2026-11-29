// Sample data only. Every value here is a stand-in until the real feeds are connected.
// IDs in comments map to the BRD Appendix E parameter dictionary.

export type Status = 'ok' | 'warn' | 'bad' | 'soon' // soon = not connected yet, shows as Coming soon
export type Period = 'today' | '7d' | '30d' | 'mtd'
export type TeamId = 'sales' | 'marketing' | 'finance' | 'tech' | 'data' | 'gis'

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
    status: 'soon',
    headline: 'Coming soon · PeopleTech tracker',
    metrics: [],
    trend: { label: '', months: [], values: [], unit: '' },
    detail: { title: '', rows: [] },
  },

  {
    id: 'data',
    name: 'Data',
    status: 'soon',
    headline: 'Coming soon · scraping feed',
    metrics: [],
    trend: { label: '', months: [], values: [], unit: '' },
    detail: { title: '', rows: [] },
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
]

export type Decision = { id: string; team: TeamId; text: string; due: string }

// Filled from a real decision log once one is connected.
export const DECISIONS: Decision[] = []
