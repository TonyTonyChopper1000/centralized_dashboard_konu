// GIS parcel check for Nawabpet Mandal, from the analysis shared on 29 Nov 2026.
// A snapshot, not a live feed: it changes only when a new check is shared or the parcel file is connected.
// "Fully usable" = a parcel with both a complete boundary and a survey number.

export const GIS_AS_OF = '2026-11-29'
export const GIS_SOURCE_URL = 'https://docs.google.com/document/d/122gidoYyxhlm0eLvbqj_xkMDlDW8uw_eBwNmptjuK70/edit?usp=sharing'

export type Village = {
  name: string
  parcels: number
  complete: number // complete boundary
  truncated: number // boundary cut at 254 characters
  blankSurvey: number // no survey number
  usable: number // complete boundary + survey number
}

export const VILLAGES: Village[] = [
  { name: 'Pulumamidi', parcels: 683, complete: 121, truncated: 562, blankSurvey: 39, usable: 106 },
  { name: 'Chittiguda', parcels: 613, complete: 58, truncated: 555, blankSurvey: 90, usable: 6 },
  { name: 'Yellakonda', parcels: 500, complete: 68, truncated: 432, blankSurvey: 85, usable: 29 },
  { name: 'Aknapur', parcels: 337, complete: 22, truncated: 315, blankSurvey: 28, usable: 14 },
  { name: 'Poolapalle', parcels: 306, complete: 88, truncated: 218, blankSurvey: 8, usable: 87 },
  { name: 'Gangeda', parcels: 291, complete: 52, truncated: 239, blankSurvey: 9, usable: 51 },
  { name: 'Madireddipalle', parcels: 264, complete: 102, truncated: 162, blankSurvey: 37, usable: 75 },
  { name: 'Kojjavanampalle', parcels: 219, complete: 34, truncated: 185, blankSurvey: 41, usable: 22 },
  { name: 'Lingampalle', parcels: 203, complete: 58, truncated: 145, blankSurvey: 7, usable: 57 },
  { name: 'Madyaram', parcels: 180, complete: 51, truncated: 129, blankSurvey: 33, usable: 34 },
  { name: 'Attapur', parcels: 178, complete: 9, truncated: 169, blankSurvey: 5, usable: 8 },
  { name: 'Mubarakpur', parcels: 171, complete: 23, truncated: 148, blankSurvey: 12, usable: 22 },
  { name: 'Kadicherla', parcels: 159, complete: 49, truncated: 110, blankSurvey: 43, usable: 29 },
  { name: 'Arkatala', parcels: 157, complete: 25, truncated: 132, blankSurvey: 12, usable: 24 },
  { name: 'Vattiminapalle', parcels: 147, complete: 39, truncated: 108, blankSurvey: 37, usable: 19 },
  { name: 'Gubbadfathepur', parcels: 129, complete: 25, truncated: 104, blankSurvey: 5, usable: 25 },
  { name: 'Dathapur', parcels: 111, complete: 37, truncated: 74, blankSurvey: 9, usable: 35 },
  { name: 'Yavapur', parcels: 102, complete: 30, truncated: 72, blankSurvey: 7, usable: 28 },
]

// Lingampalle is in Rangareddy; every other village is in Vikarabad.
export const DISTRICT_NOTE: Record<string, string> = { Lingampalle: 'Rangareddy' }

const sum = (k: keyof Omit<Village, 'name'>) => VILLAGES.reduce((s, v) => s + v[k], 0)

export const GIS_TOTALS = {
  parcels: sum('parcels'), // 4,750
  villages: VILLAGES.length, // 18
  complete: sum('complete'), // 891
  truncated: sum('truncated'), // 3,859
  blankSurvey: sum('blankSurvey'), // 507
  withSurvey: sum('parcels') - sum('blankSurvey'), // 4,243
  usable: sum('usable'), // 671
  duplicates: 12,
  gaps: 99,
}

export const DUPLICATES = [
  { village: 'Pulumamidi', count: 11 },
  { village: 'Yavapur', count: 1 },
]

// Likely skipped survey numbers (gaps in each village's numbering); an indicator, not a fact.
export const GAPS = [
  { village: 'Yellakonda', count: 25 },
  { village: 'Kojjavanampalle', count: 14 },
  { village: 'Pulumamidi', count: 12 },
  { village: 'Kadicherla', count: 10 },
  { village: 'Other villages', count: 38 },
]

export const DONE = [
  'All 18 villages of Nawabpet Mandal captured: 4,750 parcels',
  'Every parcel carries state, district, mandal and village',
  '89% of parcels have a survey number',
  'The map viewer (filters, map, labels, pop-ups) is built',
]

export const MISSING = [
  '81% of boundaries are cut off at 254 characters, likely an export limit',
  '507 parcels have no survey number',
  '12 survey numbers are duplicated and about 99 appear skipped',
  'No area, land-use, owner, status or date field yet, so no acres or progress over time',
]
