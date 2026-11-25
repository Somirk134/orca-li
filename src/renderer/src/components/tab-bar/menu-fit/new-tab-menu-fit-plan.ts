export type NewTabMenuFitMode = 'fit' | 'peek' | 'menu'

export type NewTabMenuFitPlan = {
  /** fit: the list shows whole; peek: the list scrolls with a half row showing; menu: the whole menu scrolls. */
  mode: NewTabMenuFitMode
  listMaxHeight: number | null
}

export const NEW_TAB_MENU_LIST_MAX_ROWS = 12
const MIN_PEEK_ROWS = 2.5

/**
 * Sizes the + menu's agent list to the room Radix gives the menu.
 * Shrinks the list to a 2.5-row peek, then hands scrolling to the whole menu.
 */
export function planNewTabMenuFit({
  available,
  chrome,
  natural,
  row,
  maxRows = NEW_TAB_MENU_LIST_MAX_ROWS
}: {
  /** Height Radix allows the menu on the side it opened. */
  available: number
  /** Everything in the menu but the list. */
  chrome: number
  /** The list's full content height. */
  natural: number
  row: number
  maxRows?: number
}): NewTabMenuFitPlan {
  const minPeek = MIN_PEEK_ROWS * row
  const cap = (space: number): number => Math.min(space, maxRows * row)
  const peek = (space: number): number =>
    Math.max(minPeek, (Math.floor(cap(space) / row) - 0.5) * row)
  const space = available - chrome
  if (natural <= cap(space)) {
    return { mode: 'fit', listMaxHeight: cap(space) }
  }
  if (cap(space) >= minPeek) {
    return { mode: 'peek', listMaxHeight: peek(space) }
  }
  return { mode: 'menu', listMaxHeight: null }
}

export function sameNewTabMenuFitPlan(a: NewTabMenuFitPlan, b: NewTabMenuFitPlan): boolean {
  return a.mode === b.mode && a.listMaxHeight === b.listMaxHeight
}

/** Bottom scroll padding so keyboard focus never rests under the 16px fade. */
export function fadeScrollPadding(row: number): number {
  return 16 + row / 2
}
