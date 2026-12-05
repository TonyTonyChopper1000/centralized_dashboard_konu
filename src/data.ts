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
      { label: 'Closed deal value', value: '—' },
      { label: 'Konu commission', value: '—' },
      { label: 'Pending to collect', value: '—' },
      { label: 'Ad budget this month', value: '—' },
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
    // PeopleTech's property scrape, profile of 29 Nov 2026 (see src/tech.ts): a snapshot, not a live feed
    id: 'tech',
    name: 'Tech',
    group: 'PeopleTech',
    status: 'warn',
    headline: '93,621 listing rows scraped · cleaning needed',
    metrics: [
      { label: 'Rows scraped', value: '93,621', note: 'From 4 portals' },
      { label: 'Unique listings', value: '27,848', note: 'From 40,529 links', status: 'warn' },
      { label: 'Clean rows', value: '83%', note: '77,900 usable', status: 'warn' },
      { label: 'Median price', value: '₹1.25 Cr', note: '₹7,514 per sq ft' },
    ],
    trend: { label: '', months: [], values: [], unit: '' },
    detail: { title: '', rows: [] },
  },

  {
    // Telangana data inventory, measured 29 Nov 2026 14:09 (see src/datainv.ts): a snapshot, not a live feed
    id: 'data',
    name: 'Data',
    status: 'warn',
    headline: '11 of 20 sources collected · 4 blocked by CAPTCHA',
    metrics: [
      { label: 'Rows saved', value: '~30.8 M', note: '14 sources, as CSV' },
      { label: 'Sources collected', value: '11 of 20', note: '4 blocked by CAPTCHA', status: 'warn' },
      { label: 'Parcel outlines', value: '99.99%', note: '3.82 M saved, plus GHMC and ORR', status: 'ok' },
      { label: 'Documents', value: '6,781', note: '14.7 GB of PDFs and images' },
    ],
    trend: { label: '', months: [], values: [], unit: '' },
    detail: { title: '', rows: [] },
  },

  {
    // GIS parcel map of Telangana, 29 Nov 2026 (see src/gis.ts): a snapshot, not a live feed
    id: 'gis',
    name: 'GIS',
    status: 'ok',
    headline: '4.03 M parcels mapped across Telangana and GHMC',
    metrics: [
      { label: 'Parcels mapped', value: '4.03 M', note: '99.99% of the source', status: 'ok' },
      { label: 'Survey number present', value: '96.5%', note: '139,781 blank', status: 'ok' },
      { label: 'Villages mapped', value: '10,852', note: 'Bhu Bharati lists 10,889', status: 'warn' },
      { label: 'Districts covered', value: '33', note: 'Plus GHMC and ORR layers', status: 'ok' },
      { label: 'GHMC town survey', value: '147,217', note: '15 mandals' },
      { label: 'ORR cadastral', value: '63,683', note: '279 villages' },
    ],
    trend: { label: 'Parcels mapped, M', months: MONTHS, values: [0, 0, 0, 0, 0, 4.03], unit: 'M' },
    detail: {
      title: 'Most parcels by district',
      rows: [
        { label: 'Nizamabad', value: '239,006', share: 1 },
        { label: 'Nalgonda', value: '220,368', share: 0.92 },
        { label: 'Siddipet', value: '211,020', share: 0.88 },
        { label: 'Sangareddy', value: '172,502', share: 0.72 },
        { label: 'Medak', value: '170,705', share: 0.71 },
      ],
    },
  },
]

// source and since are display-only extras: where the alert comes from and its exact time, shown on hover
export type Alert = { id: string; team: TeamId; level: 'bad' | 'warn'; text: string; ago: string; source?: string; since?: string }

export const ALERTS: Alert[] = [
  { id: 'd1', team: 'data', level: 'bad', text: '4 source links blocked by CAPTCHA (Bhu Bharati, eCourts, High Court, RERA search)', ago: 'Data inventory, 29 Nov' },
  { id: 'd2', team: 'data', level: 'warn', text: 'Khata numbers stopped at 49 of 10,889 villages', ago: 'Data inventory, 29 Nov' },
  { id: 'd3', team: 'data', level: 'warn', text: 'TGRAC map data: only 9 of 49 folders downloaded', ago: 'Data inventory, 29 Nov' },
  { id: 'd4', team: 'data', level: 'warn', text: '84 HMDA permission files missing on HMDA’s server', ago: 'Data inventory, 29 Nov' },
  { id: 't1', team: 'tech', level: 'bad', text: 'Same listings scraped many times: 73,698 rows are only 27,848 listings', ago: 'Scrape profile, 29 Nov' },
  { id: 't2', team: 'tech', level: 'warn', text: '7,069 exact duplicate rows in the scrape', ago: 'Scrape profile, 29 Nov' },
  { id: 't3', team: 'tech', level: 'warn', text: '11,093 scraped rows fall outside Hyderabad', ago: 'Scrape profile, 29 Nov' },
  { id: 'g1', team: 'gis', level: 'warn', text: '37 fewer villages on the map than in the Bhu Bharati lists', ago: 'GIS map data, 29 Nov' },
  { id: 'g2', team: 'gis', level: 'warn', text: '139,781 parcels have no survey or TS number (3.5%)', ago: 'GIS map data, 29 Nov' },
  { id: 'g3', team: 'gis', level: 'warn', text: 'Tirumalagiri missing from the GHMC town survey layer', ago: 'GIS map data, 29 Nov' },
]

