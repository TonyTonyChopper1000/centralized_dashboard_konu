/* The questions Ask Pulse offers before you type */
import type { Route } from './shared'

export const SUGGEST = ['What needs attention today?', 'How are leads from ads this month?', 'Which follow-ups are overdue?', 'Summarise finance for me']

/* starting questions for the page you are on: each is about numbers that page shows */
const ABOUT: Record<string, string[]> = {
  sales: ['Which follow-ups are overdue?', 'What are clients asking for?', 'Where do enquiries drop off?'],
  marketing: ['How are leads from ads this month?', 'Which project gets the cheapest leads?', 'How does cost per lead compare with last month?'],
  finance: ['Summarise finance for me', 'How much commission is still to collect?', 'Which deals are still waiting for payment?'],
  tech: ['Which property fields are ready to use?', 'What needs fixing first in the property data?'],
  data: ['What data have we collected so far?', 'What is still missing or unfinished?'],
  gis: ['Which parcel sets are done?', 'What is missing from the parcel map?'],
  agents: ['How many agents have we onboarded?', 'Which areas have the most agent leads?'],
}
export const suggestFor = (r: Route) => {
  const own = ABOUT[r.page === 'team' ? r.id : r.page === 'agentmap' ? 'agents' : r.page]
  return own ? [...own, SUGGEST[0]] : SUGGEST
}
