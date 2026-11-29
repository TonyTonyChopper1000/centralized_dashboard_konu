// Data inventory of the Telangana property sources, measured on disk on 29 Nov 2026 at 14:09
// (crawls ran 26–29 Nov). A snapshot, not a live feed: it changes when a new inventory is shared
// or the scraping run log is connected. Every number is copied from that inventory, except the parcel
// outlines, which were finished later the same day and are counted from the Konu GIS map data (src/gis.ts).

export const DATA_AS_OF = '2026-11-29'
export const DATA_SOURCE_URL = 'https://docs.google.com/document/d/122gidoYyxhlm0eLvbqj_xkMDlDW8uw_eBwNmptjuK70/edit?usp=sharing'
export const SCRAPE_DASHBOARD_URL = 'https://dashboard-red-one-92.vercel.app/'
export const DATA_SOURCE = 'Data inventory, Telangana property sources'
export const DATA_DETAIL = 'measured 29 Nov, 14:09'

export const INV = {
  links: 20,
  collected: 11,
  captcha: 4,
  other: 5,
  csvRows: 30_800_000,
  parcelsSaved: 3_823_192, // drawn on the GIS map; 283 rows had no usable outline
  parcelsExpected: 3_823_475,
  parcelsNoOutline: 283,
  ghmcTownSurvey: 147_250, // GHMC town survey export (TGRAC)
  ghmcOrr: 63_686, // ORR cadastral export (TGRAC)
  documents: 6_781,
  documentsGb: 14.7,
  pages: 672,
  tables: 274,
  diskGb: 20.7,
}

export type SourceState = 'done' | 'partial' | 'running' | 'stopped'

export const SOURCES: { name: string; kind: string; metric: string; state: SourceState; note: string }[] = [
  { name: 'Bhu Bharati location lists', kind: 'Districts, mandals, villages, survey numbers', metric: '22,784,794 survey numbers', state: 'done', note: 'Complete' },
  { name: 'TGRAC map service: layer data', kind: 'Attribute records of map layers', metric: '7,966,654 rows in 193 layers', state: 'partial', note: '9 of 49 folders' },
  { name: 'TGRAC parcel outlines', kind: 'Survey parcels as map shapes', metric: '3,823,475 parcels', state: 'done', note: 'Complete · 283 without a usable outline' },
  { name: 'TGRAC GHMC and ORR parcels', kind: 'Town survey and ORR cadastral map shapes', metric: '210,936 parcels', state: 'done', note: 'Complete · 36 without a usable outline' },
  { name: 'TGRAC map service: catalogue', kind: 'List of every map layer', metric: '2,038 layers, ~81.4 M records listed', state: 'done', note: 'Complete' },
  { name: 'HMDA planning reports', kind: 'Building, layout and NOC permissions', metric: '7,833 rows in 10 reports', state: 'done', note: 'Complete' },
  { name: 'Telangana RERA', kind: 'Orders, circulars, cause lists, notices', metric: '2,072 table rows, 2,032 documents', state: 'done', note: 'Complete for open pages' },
  { name: 'HMDA proceedings and plans', kind: 'Permission documents', metric: '1,150 files (4.4 GB)', state: 'done', note: '84 missing on the server' },
  { name: 'HMDA website', kind: 'Pages, tables, PDFs, images', metric: '187 pages, 1,993 files (4.9 GB)', state: 'done', note: '43 dead links' },
  { name: 'GHMC', kind: 'Municipal pages, tables, documents', metric: '1,060 table rows, 322 documents', state: 'done', note: 'Complete for linked pages' },
  { name: 'CGWB', kind: 'Groundwater notices, reports', metric: '622 table rows, 1,105 documents', state: 'done', note: 'Complete within page limit' },
  { name: 'Bhu Bharati khata numbers', kind: 'Khata number per survey number', metric: '60,317 rows', state: 'stopped', note: '49 of 10,889 villages' },
  { name: 'TGRAC website', kind: 'Project pages, newsletters', metric: '199 table rows, 178 documents', state: 'done', note: 'Complete' },
  { name: 'TG-bPASS', kind: 'Public pages only', metric: '3 pages, 1 document', state: 'done', note: 'Little is public' },
  { name: 'MeeSeva FAQ', kind: 'Questions and answers', metric: '1 page', state: 'done', note: 'Complete' },
]

export const HMDA = [
  { label: 'Building permissions', count: 4_849 },
  { label: 'Layout permissions', count: 1_943 },
  { label: 'Change of land use', count: 322 },
  { label: 'Extended area layouts', count: 298 },
  { label: 'Single window permissions', count: 254 },
  { label: 'NOCs', count: 100 },
  { label: 'Extended area NOCs', count: 24 },
  { label: 'Extended area building permissions', count: 21 },
  { label: 'HADA layouts', count: 19 },
  { label: 'HADA building permissions', count: 3 },
]

export const SITES = [
  { site: 'RERA', pages: 200, tables: 21, rows: 2_072, saved: 2_032, size: '1.0 GB', missed: 0 },
  { site: 'GHMC', pages: 84, tables: 74, rows: 1_060, saved: 322, size: '839 MB', missed: 31 },
  { site: 'CGWB', pages: 132, tables: 58, rows: 622, saved: 1_105, size: '2.8 GB', missed: 5 },
  { site: 'TGRAC website', pages: 65, tables: 15, rows: 199, saved: 178, size: '750 MB', missed: 3 },
  { site: 'TG-bPASS', pages: 3, tables: 0, rows: 0, saved: 1, size: '', missed: 0 },
  { site: 'MeeSeva FAQ', pages: 1, tables: 0, rows: 0, saved: 0, size: '', missed: 0 },
]

export const TGRAC_CATALOGUE = [
  { label: 'Folders', value: '49' },
  { label: 'Services', value: '154' },
  { label: 'Layers', value: '2,038' },
  { label: 'Records listed', value: '~81.4 M' },
]

export const TGRAC_FOLDERS = [
  { label: 'Bhunaksha', count: 5_062_934, layers: 14, holds: 'Survey parcels and urban cadastral layers' },
  { label: 'Tanks and water bodies', count: 1_332_343, layers: 92, holds: 'Tanks, lakes, water-body change' },
  { label: 'Base layers (TGIIC)', count: 735_915, layers: 40, holds: 'Boundaries, roads, lakes, power, industrial parks' },
  { label: 'Groundwater potential', count: 631_437, layers: 13, holds: 'Groundwater prospect zones' },
  { label: 'Stamps and Registrations', count: 81_498, layers: 7, holds: 'Registration circles, buildings with a price field' },
  { label: 'Hydra', count: 77_924, layers: 11, holds: 'Tank levels and parcels inside the ORR' },
  { label: 'HMDA', count: 19_308, layers: 7, holds: 'Zones, villages, cadastral and industrial parcels' },
  { label: 'Bhu Bharati resurvey pilot', count: 18_590, layers: 6, holds: 'Field boundaries of one village' },
  { label: 'Groundwater wells', count: 6_705, layers: 3, holds: 'Wells and contours' },
]

export const BHU = [
  { label: 'Districts', n: 32 },
  { label: 'Mandals', n: 606 },
  { label: 'Villages', n: 10_889 },
  { label: 'Survey numbers', n: 22_784_794 },
]

export const KHATA = { villagesDone: 49, villages: 10_889, rows: 60_317, daysLeft: 53 }

export const NOT_COLLECTED = [
  { source: 'Bhu Bharati land status', reason: 'CAPTCHA on every search', captcha: true },
  { source: 'Bhu Bharati registered documents', reason: 'CAPTCHA on every search', captcha: true },
  { source: 'eCourts case status', reason: 'CAPTCHA on the search', captcha: true },
  { source: 'Telangana High Court case status', reason: 'CAPTCHA on the search', captcha: true },
  { source: 'RERA project and agent search', reason: 'CAPTCHA on the search (11,457 projects and 5,441 agents listed)', captcha: true },
  { source: 'Telangana Ground Water Department', reason: 'Site did not respond', captcha: false },
  { source: 'ISRO Bhuvan 2D and Bhuvan Lite', reason: 'Map viewers; an open map service with 6,678 layers exists, nothing collected yet', captcha: false },
  { source: 'Google Earth, Mappls', reason: 'Terms of use do not allow scraping', captcha: false },
]

export const UNFINISHED = [
  { item: 'Khata numbers', state: 'Stopped at 49 villages', next: 'About 53 days for the whole state at 5 requests a second' },
  { item: 'TGRAC land information folder', state: 'Not started', next: '38 million records listed; days of downloading' },
  { item: 'Three Bhunaksha layers', state: 'Partial files', next: 'A rerun retries them' },
  { item: 'Other 39 TGRAC folders', state: 'Not queued', next: 'Choose from the catalogue' },
]

export const CAVEATS = [
  { title: 'Double counting in TGRAC', text: 'Many layers are published twice (a display copy and a query copy), so row totals overstate the distinct data.' },
  { title: 'Parcel outlines overlap', text: 'The parcel file covers the same parcels as one Bhunaksha layer already counted; it adds their outlines.' },
  { title: 'Parcels are base survey numbers', text: 'Bhu Bharati lists 22.8 million sub-divisions; the parcel map has 3.8 million parcels.' },
  { title: 'Personal details left out', text: 'Name, Aadhaar, mobile, passport and PAN columns were not downloaded from TGRAC.' },
  { title: 'Not legal records', text: 'Map data is reference mapping, and a portal listing is not proof of title.' },
  { title: 'Point in time', text: 'Everything reflects the sites as they were on the crawl dates.' },
]
