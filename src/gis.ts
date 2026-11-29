// GIS parcel map of Telangana, from the Konu GIS map data (konu_gis repo, public/data), counted on 29 Nov 2026.
// A snapshot, not a live feed: it changes when the parcel map data is rebuilt and these counts are run again.
// Three data sets, kept apart in the map:
//   Telangana: statewide TGRAC Bhunaksha parcels (District > Mandal > Village > Survey number)
//   GHMC town survey: inside the city (Mandal > Ward > Block > TS number), from TGRAC
//   ORR cadastral: out to the Outer Ring Road (District > Mandal > Village > Survey number), from TGRAC
// "Mapped" = drawn on the map with its outline. "Left out" = in the source, but the outline was unusable.

export const GIS_AS_OF = '2026-11-29'
export const GIS_SOURCE = 'Konu GIS map data'
export const GIS_DETAIL = 'counted 29 Nov'

export type DataSet = {
  id: 'tg' | 'ts' | 'orr'
  name: string
  covers: string
  source: number // rows in the source file
  mapped: number // drawn with an outline
  leftOut: number // outline unusable
  noNumber: number // mapped, but no survey / TS number
  areas: string
}

export const SETS: DataSet[] = [
  { id: 'tg', name: 'Telangana', covers: 'Statewide survey parcels', source: 3_823_475, mapped: 3_823_192, leftOut: 283, noNumber: 129_625, areas: '10,852 villages · 643 mandals' },
  { id: 'ts', name: 'GHMC town survey', covers: 'Inside the city, by ward and block', source: 147_250, mapped: 147_217, leftOut: 33, noNumber: 6_310, areas: '2,792 blocks · 15 mandals' },
  { id: 'orr', name: 'ORR cadastral', covers: 'Out to the Outer Ring Road', source: 63_686, mapped: 63_683, leftOut: 3, noNumber: 3_846, areas: '279 villages · 31 mandals' },
]

const add = (k: 'source' | 'mapped' | 'leftOut' | 'noNumber') => SETS.reduce((s, d) => s + d[k], 0)

export const GIS_TOTALS = {
  source: add('source'), // 4,034,411
  mapped: add('mapped'), // 4,034,092
  leftOut: add('leftOut'), // 319
  noNumber: add('noNumber'), // 139,781
  withNumber: add('mapped') - add('noNumber'), // 3,894,311
  overlap: 33_200, // ORR parcels that are also in the statewide set (about)
  districts: 33,
  mandals: 643,
  villages: 10_852,
  bhuVillages: 10_889, // villages in the Bhu Bharati lists (Data page)
}

export type District = { name: string; parcels: number; mandals: number; villages: number; noNumber: number }

// Statewide set by district, as the source names them. Left out here: 263 parcels under a stray
// "Warangal" label and 1 under "Hyderabad" (they are on the map).
export const DISTRICTS: District[] = [
  { name: 'Nizamabad', parcels: 239006, mandals: 30, villages: 448, noNumber: 7361 },
  { name: 'Nalgonda', parcels: 220368, mandals: 35, villages: 568, noNumber: 7345 },
  { name: 'Siddipet', parcels: 211020, mandals: 22, villages: 367, noNumber: 5153 },
  { name: 'Sangareddy', parcels: 172502, mandals: 26, villages: 596, noNumber: 7554 },
  { name: 'Medak', parcels: 170705, mandals: 22, villages: 396, noNumber: 5798 },
  { name: 'Jagtial', parcels: 161541, mandals: 18, villages: 280, noNumber: 7565 },
  { name: 'Khammam', parcels: 160520, mandals: 37, villages: 404, noNumber: 5529 },
  { name: 'Kamareddy', parcels: 158230, mandals: 22, villages: 472, noNumber: 5668 },
  { name: 'Rangareddy', parcels: 147313, mandals: 32, villages: 586, noNumber: 5674 },
  { name: 'Nirmal', parcels: 137323, mandals: 19, villages: 425, noNumber: 2958 },
  { name: 'Nagarkurnool', parcels: 134530, mandals: 20, villages: 357, noNumber: 3919 },
  { name: 'Karimnagar', parcels: 134529, mandals: 18, villages: 220, noNumber: 6130 },
  { name: 'Warangal Rural', parcels: 125784, mandals: 16, villages: 229, noNumber: 4134 },
  { name: 'Suryapet', parcels: 120926, mandals: 23, villages: 279, noNumber: 4506 },
  { name: 'Yadadri Bhuvanagiri', parcels: 118945, mandals: 17, villages: 316, noNumber: 3724 },
  { name: 'Mancherial', parcels: 112430, mandals: 18, villages: 383, noNumber: 3682 },
  { name: 'Vikarabad', parcels: 108716, mandals: 18, villages: 496, noNumber: 3830 },
  { name: 'Peddapalli', parcels: 105831, mandals: 13, villages: 204, noNumber: 5229 },
  { name: 'Mahabubabad', parcels: 105413, mandals: 16, villages: 287, noNumber: 2978 },
  { name: 'Mahabubnagar', parcels: 101403, mandals: 17, villages: 316, noNumber: 3481 },
  { name: 'Jangoan', parcels: 98814, mandals: 12, villages: 175, noNumber: 1876 },
  { name: 'Jayashankar Bhupalpally', parcels: 98030, mandals: 11, villages: 223, noNumber: 2285 },
  { name: 'Rajanna Sircilla', parcels: 94949, mandals: 13, villages: 170, noNumber: 3132 },
  { name: 'Wanaparthy', parcels: 92582, mandals: 14, villages: 220, noNumber: 2392 },
  { name: 'Narayanpet', parcels: 79750, mandals: 11, villages: 252, noNumber: 2410 },
  { name: 'Jogulamba Gadwal', parcels: 78895, mandals: 12, villages: 202, noNumber: 2866 },
  { name: 'Warangal Urban', parcels: 76470, mandals: 11, villages: 123, noNumber: 1934 },
  { name: 'Bhadradri Kothagudem', parcels: 62252, mandals: 23, villages: 373, noNumber: 2470 },
  { name: 'Kumurambheem Asifabad', parcels: 53657, mandals: 15, villages: 430, noNumber: 2434 },
  { name: 'Mulugu', parcels: 53422, mandals: 9, villages: 321, noNumber: 1282 },
  { name: 'Adilabad', parcels: 49234, mandals: 47, villages: 553, noNumber: 2500 },
  { name: 'Medchal Malkajgiri', parcels: 37838, mandals: 15, villages: 158, noNumber: 1768 },
]

// GHMC town survey by mandal (29 parcels with no mandal are left out here).
export const TS_MANDALS: { name: string; parcels: number; areas: number; noNumber: number }[] = [
  { name: 'Bahadurpura', parcels: 21219, areas: 373, noNumber: 1183 },
  { name: 'Nampally', parcels: 20196, areas: 326, noNumber: 1670 },
  { name: 'Asifnagar', parcels: 17869, areas: 292, noNumber: 894 },
  { name: 'Musheerabad', parcels: 13166, areas: 303, noNumber: 64 },
  { name: 'Secunderabad', parcels: 11398, areas: 224, noNumber: 25 },
  { name: 'Charminar', parcels: 9549, areas: 120, noNumber: 909 },
  { name: 'Himayatnagar', parcels: 9013, areas: 215, noNumber: 534 },
  { name: 'Bandlaguda', parcels: 8888, areas: 162, noNumber: 266 },
  { name: 'Amberpet', parcels: 8347, areas: 137, noNumber: 335 },
  { name: 'Khairatabad', parcels: 8072, areas: 163, noNumber: 124 },
  { name: 'Marredpally', parcels: 6413, areas: 195, noNumber: 3 },
  { name: 'Saidabad', parcels: 4327, areas: 81, noNumber: 272 },
  { name: 'Golconda', parcels: 3325, areas: 83, noNumber: 0 },
  { name: 'Shaikpet', parcels: 2997, areas: 72, noNumber: 5 },
  { name: 'Ameerpet', parcels: 2409, areas: 40, noNumber: 1 },
]

// ORR cadastral by district (pre-2016 names, as published; 5 parcels with no district left out here).
export const ORR_DISTRICTS: District[] = [
  { name: 'Rangareddy', parcels: 50267, mandals: 16, villages: 230, noNumber: 2669 },
  { name: 'Medak', parcels: 8737, mandals: 3, villages: 20, noNumber: 249 },
  { name: 'Hyderabad', parcels: 4674, mandals: 12, villages: 25, noNumber: 923 },
]

// Nawabpet (Vikarabad): the one mandal the earlier check covered, then and now.
export const NAWABPET = {
  before: { parcels: 4_750, villages: 18, complete: 891 },
  now: { parcels: 5_091, villages: 21 },
}

export const DONE = [
  'Every district of the statewide map: 3,823,192 parcels in 10,852 villages',
  'GHMC town survey (147,217) and ORR cadastral (63,683) added as their own layers',
  'Full outlines, none cut off: 99.99% of source rows drawn',
  'Every parcel has a unique GIS ID (TG-, GH-TS-, GH-ORR-)',
  'The map: village search, district to survey number filters, satellite and 3D',
]

export const MISSING = [
  '139,781 parcels have no survey or TS number (3.5%), mostly rivers, roads and village sites',
  '319 parcels left out: outline too small to draw',
  'Tirumalagiri is not in the town survey layer',
  'Base survey numbers only, not the Bhu Bharati sub-divisions',
  'No owner or land-use field; area is measured from the outline, so approximate',
]
