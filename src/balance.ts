/* Side-by-side cards that no longer fit together.
   Cards in a two-column row share one height, so when a filter or new data makes one much shorter than its
   neighbour it fills with blank white. This watches the two-column rows that filters reshape: it measures each card at its own
   height, and when the short one would carry more than 120px of blank space and is under 85% of the tall one,
   the row stacks, each card full width at its own height. A smaller difference is shared out between the
   short card's blocks. It runs in an animation frame, before the browser
   paints, so the switch is never seen as a jump. */

const MIN_GAP = 120
const MAX_RATIO = 0.85

// the card that gets the spare height: a panel, or the last panel of a column of panels
const fillerOf = (el: HTMLElement) => (el.classList.contains('stack') ? (el.lastElementChild as HTMLElement | null) : el)

function balance(grid: HTMLElement) {
  grid.classList.remove('is-stacked')
  for (const el of grid.querySelectorAll('.is-filled')) el.classList.remove('is-filled')
  const kids = [...grid.children].filter((k): k is HTMLElement => k instanceof HTMLElement && k.offsetParent !== null)
  if (kids.length !== 2) return
  if (getComputedStyle(grid).gridTemplateColumns.split(' ').length !== 2) return
  grid.setAttribute('data-measuring', '')
  const [a, b] = kids.map((k) => k.getBoundingClientRect().height)
  grid.removeAttribute('data-measuring')
  const lo = Math.min(a, b)
  const hi = Math.max(a, b)
  if (hi - lo > MIN_GAP && lo / hi < MAX_RATIO) grid.classList.add('is-stacked')
  // a smaller difference: the shorter card spreads its blocks over the height instead of ending in a blank band
  else if (hi - lo > 40) fillerOf(a < b ? kids[0] : kids[1])?.classList.add('is-filled')
}

let queued = false
function balanceAll() {
  queued = false
  // only rows whose contents a filter or new data reshapes; rows built around a card that fills its neighbour's
  // height (Needs attention, maps) are laid out by hand and left alone
  for (const g of document.querySelectorAll<HTMLElement>('.mk-grid[data-balance], .zview .mk-grid')) balance(g)
}
const schedule = () => {
  if (queued) return
  queued = true
  requestAnimationFrame(balanceAll)
}

export function watchBalance() {
  // new data changes the cards' contents; hover tips are left alone (they sit in role=status boxes)
  const mo = new MutationObserver((list) => {
    if (list.some((m) => !(m.target instanceof Element && m.target.closest('[role="status"]')))) schedule()
  })
  mo.observe(document.body, { childList: true, subtree: true, characterData: true })
  // the page's own width: the window, the sidebar and the docked assistant all change it
  const page = document.querySelector('.page')
  const ro = new ResizeObserver(schedule)
  if (page) ro.observe(page)
  schedule()
  return () => {
    mo.disconnect()
    ro.disconnect()
  }
}
