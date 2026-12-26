/**
 * What TimeInput reports to its form for the current hour/minute text.
 * - '' when either part is empty, so the form knows the field is incomplete
 * - 'HH:MM' (24h) when both parts are numbers
 * - null when there's nothing sensible to report (e.g. non-numeric text)
 */
export function timeInputValue(
  h: string,
  m: string,
  period: 'AM' | 'PM',
  use12h: boolean,
): string | null {
  if (h === '' || m === '') return ''
  const hNum = parseInt(h, 10)
  const mNum = parseInt(m, 10)
  if (isNaN(hNum) || isNaN(mNum)) return null
  const h24 = use12h ? to24h(hNum, period) : Math.min(hNum, 23)
  return `${String(h24).padStart(2, '0')}:${String(Math.min(mNum, 59)).padStart(2, '0')}`
}

/** Convert 12h hour + period to 24h hour */
export function to24h(h12: number, period: 'AM' | 'PM'): number {
  if (period === 'AM') return h12 === 12 ? 0 : h12
  return h12 === 12 ? 12 : h12 + 12
}

/** Refill the field from the form only when the form moved the time and the user isn't typing. */
export function shouldSyncFromValue(value: string, lastEmitted: string, isTyping: boolean): boolean {
  return !isTyping && value !== lastEmitted
}

/** On blur, report only what's new, so a stale typed time can't undo a change made elsewhere. */
export function shouldEmitOnBlur(next: string | null, lastEmitted: string): boolean {
  return next !== null && next !== lastEmitted
}
