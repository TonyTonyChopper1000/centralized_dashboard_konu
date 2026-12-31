// Which project a campaign belongs to, read from its name. Used for Meta Ads and Google Ads, so both count alike.
// Add a line for a new project.

export const isHiring = (name: string) => /hiring|recruit|intern/i.test(name)

// Campaign names carry the project; map them to names a CEO recognises.
const PROJECTS: [RegExp, string][] = [
  [/hiring|recruit|intern/i, 'Hiring'],
  [/rainbow|naveen|_rm_/i, 'Rainbow Meadows'],
  [/cyber\s?city/i, 'Cyber City Opus'],
  [/kanakamamidi|open land/i, 'Open Land Chevella'],
  [/fortune/i, 'Fortune Valley'],
  [/my\s?casa/i, 'My Casa'],
  [/my_?\s?secure/i, 'MySecure'],
  [/mango/i, 'Mango Leaf Villa'],
  [/patiganapur/i, 'Patiganapur'],
  [/sai\s?krishna/i, 'Sri Sai Krishna'],
  [/leasing/i, 'Leasing'],
  [/influencer/i, 'Influencer collabs'],
  [/konu/i, 'Konu brand'],
]
export const projectOf = (name: string) => PROJECTS.find(([re]) => re.test(name))?.[1] ?? 'Other'
