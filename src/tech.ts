// PeopleTech's property scrape: the profile of All_Merged_Updated.csv shared on 29 Nov 2026.
// A snapshot, not a live feed: it changes only when a new profile is shared or the scrape output is connected.
// Every number below is copied from that profile; nothing is estimated here.

export const TECH_AS_OF = '2026-11-29'
export const TECH_SOURCE_URL = 'https://docs.google.com/document/d/122gidoYyxhlm0eLvbqj_xkMDlDW8uw_eBwNmptjuK70/edit?usp=sharing'
export const TECH_SOURCE = 'PeopleTech scrape profile'
export const TECH_DETAIL = 'All_Merged_Updated.csv, 29 Nov'

export const SCRAPE = {
  rows: 93_621,
  columns: 30,
  sizeMb: 30.4,
  links: 40_529, // distinct listing links
  listings: 27_848, // distinct once "#..." suffixes are removed
  linkRows: 73_698, // rows with a link, which map to those listings
  clean: 77_900, // after removing exact duplicates and price/area outliers
  hyderabad: 69_528, // clean rows inside Hyderabad
  withCoords: 87_795,
  inHyderabadCoords: 76_702,
  mainPeriod: 'Nov 2025 to Jun 2026',
  mainPeriodRows: 87_700,
  peakMonth: { label: 'May 2026', rows: 37_895 },
  rentRows: 1_345,
}

// colours: the validated categorical palette; "Not mentioned" is the neutral grey
export const PORTALS = [
  { label: 'NoBroker', count: 44_504, color: '#257de0' },
  { label: 'MagicBricks', count: 18_818, color: '#f47230' },
  { label: 'SquareYards', count: 6_225, color: '#00b894' },
  { label: '99acres', count: 4_149, color: '#1b64be' },
  { label: 'Not mentioned', count: 19_923, color: '#d6d1c7' },
]

export const BHK = [
  { label: '1 BHK', count: 6_581 },
  { label: '2 BHK', count: 27_488 },
  { label: '3 BHK', count: 32_982 },
  { label: '4 BHK', count: 17_164 },
]

export const STATUS = [
  { label: 'Ready to move', count: 63_135, color: '#1d7f52' },
  { label: 'Under construction', count: 14_524, color: '#d9a441' },
  { label: 'New launch', count: 11_722, color: '#257de0' },
]

export const FURNISHING = [
  { label: 'Unfurnished', count: 48_357 },
  { label: 'Semi-furnished', count: 11_789 },
  { label: 'Furnished', count: 10_034 },
]

export const FACING = [
  { label: 'East', count: 35_313 },
  { label: 'West', count: 16_772 },
  { label: 'North', count: 8_218 },
  { label: 'Corner', count: 5_700 },
  { label: 'South', count: 3_170 },
]

// median and middle 50% (quartiles)
export const SPREAD = [
  { k: 'price', label: 'Price', unit: 'inr', low: 7_000_000, mid: 12_500_000, high: 22_500_000, min: 0, max: 30_000_000 },
  { k: 'rate', label: 'Price per sq ft', unit: 'inr', low: 5_517, mid: 7_514, high: 10_840, min: 0, max: 14_000 },
  { k: 'area', label: 'Size', unit: 'sqft', low: 1_090, mid: 1_500, high: 2_250, min: 0, max: 3_000 },
] as const

export const COSTS = [
  { label: 'Cement', value: '₹380', unit: 'per 50 kg bag', range: '₹300 to ₹418' },
  { label: 'Steel (TMT)', value: '₹58,000', unit: 'per tonne', range: '₹48,000 to ₹71,000' },
]

// share of the 93,621 rows that hold a value; "real" is the share left once placeholder text is ignored
export const FIELDS: { label: string; fill: number; real?: number; note?: string }[] = [
  { label: 'Area (sq ft)', fill: 98.7 },
  { label: 'Transaction type', fill: 98.3, real: 31, note: '“Immediately” is a possession date, not a type' },
  { label: 'Year and month', fill: 98.2 },
  { label: 'Price', fill: 97.0 },
  { label: 'Bathrooms', fill: 96.4 },
  { label: 'BHK', fill: 96.1 },
  { label: 'Construction status', fill: 95.5 },
  { label: 'Price per sq ft', fill: 95.2, note: 'Disagrees with price ÷ area in 13,671 rows' },
  { label: 'Latitude and longitude', fill: 93.8, note: 'Many are locality centres, not exact points' },
  { label: 'Locality', fill: 86.4, note: '2,586 names, with repeats' },
  { label: 'Listing link', fill: 78.7 },
  { label: 'Furnishing', fill: 76.2 },
  { label: 'Property age', fill: 75.8 },
  { label: 'Society or project', fill: 74.9 },
  { label: 'Facing', fill: 74.4 },
  { label: 'Ownership', fill: 71.5, real: 32, note: '“Ownership Type” placeholder in 36,422 rows' },
  { label: 'Overlooking', fill: 69.5, note: 'Mixed with landmark names' },
  { label: 'Car parking', fill: 62.3 },
  { label: 'Total floors', fill: 60.3 },
  { label: 'Floor number', fill: 58.6 },
  { label: 'Balconies', fill: 56.2 },
  { label: 'PIN code', fill: 26.0 },
]

export type Fix = { issue: string; size: string; fix: string; level: 'bad' | 'warn' }

// the profile's cleaning list, biggest first
export const FIXES: Fix[] = [
  { issue: 'Same listing scraped more than once', size: '73,698 rows → 27,848 listings', fix: 'Strip the #… suffix; keep one row per link per month', level: 'bad' },
  { issue: 'Rows outside Hyderabad', size: '11,093 rows', fix: 'Exclude, or put behind a city filter', level: 'warn' },
  { issue: 'Price and size outliers', size: '~9,200 rows', fix: 'Keep ₹10 L–₹100 Cr, 100–20,000 sq ft, ₹1,000–₹50,000 per sq ft', level: 'warn' },
  { issue: 'Exact duplicate rows', size: '7,069 rows', fix: 'Remove', level: 'bad' },
  { issue: 'Price per sq ft disagrees with price ÷ area', size: '13,671 rows', fix: 'Recompute it', level: 'warn' },
  { issue: 'Placeholder values', size: '36,422 ownership · 51,888 transaction', fix: 'Treat as blank', level: 'warn' },
  { issue: 'Text in number columns', size: '~7,700 values', fix: 'Pull out the number (BHK, balconies, parking)', level: 'warn' },
  { issue: 'Values in the wrong column', size: '~1,930 rows', fix: 'Drop or re-align', level: 'warn' },
  { issue: 'Rent listings mixed with sale', size: '~1,345 rows', fix: 'Flag as rent or leave out', level: 'warn' },
  { issue: 'Mixed date formats', size: '3 formats', fix: 'Rebuild the date from Year + Month', level: 'warn' },
  { issue: 'Same value spelled several ways', size: '5 columns', fix: 'Map to one label each (furnishing, facing, status, age, locality)', level: 'warn' },
  { issue: 'Header row and near-empty rows', size: '158 rows', fix: 'Remove', level: 'warn' },
]
