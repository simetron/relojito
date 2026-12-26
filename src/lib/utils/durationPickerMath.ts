/**
 * Pure helpers behind DurationPicker (wheel and arrow variants).
 */

export const MAX_HOURS = 23
export const MAX_MINUTES = 59
/** Copies of the minute list rendered so the wheel can spin "forever". */
export const LOOP_COPIES = 9

const MAX_SECONDS = MAX_HOURS * 3600 + MAX_MINUTES * 60

/** Whole hours and minutes of a duration, floored and clamped to 23h 59m. */
export function splitDuration(seconds: number): { hours: number; minutes: number } {
  const s = Math.min(Math.max(0, Math.floor(seconds)), MAX_SECONDS)
  return { hours: Math.floor(s / 3600), minutes: Math.floor((s % 3600) / 60) }
}

export function joinDuration(hours: number, minutes: number): number {
  return hours * 3600 + minutes * 60
}

/** Adds delta and wraps within 0..max (inclusive). */
export function stepWrap(value: number, delta: number, max: number): number {
  const size = max + 1
  return (((value + delta) % size) + size) % size
}

/** The value shown at a row index of a list repeated in copies of `size`. */
export function loopIndexToValue(index: number, size: number): number {
  return ((index % size) + size) % size
}

/** The row index holding the same value in the middle copy. */
export function recentreIndex(index: number, size: number, copies: number): number {
  return Math.floor(copies / 2) * size + loopIndexToValue(index, size)
}

/** True only when the chosen h/m differ from what the current duration shows. */
export function shouldEmit(currentSeconds: number, hours: number, minutes: number): boolean {
  const current = splitDuration(currentSeconds)
  return current.hours !== hours || current.minutes !== minutes
}

/**
 * Whether a wheel column should scroll itself to `value`. Never while the user
 * is spinning it (that would fight their flick); otherwise only if it differs.
 */
export function shouldScrollToValue(value: number, shown: number, active: boolean): boolean {
  return !active && shown !== value
}
