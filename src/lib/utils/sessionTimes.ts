/**
 * Session time model shared by the New Entry and Edit Entry forms.
 *
 * A session is two exact moments, start and end. Everything the forms show
 * (date, clock fields, duration, "+1 day") is derived from them, so the
 * fields can never disagree. All functions are pure and work in local time.
 */

export interface SessionTimes {
  readonly start: Date
  readonly end: Date
}

export type DurationMode = 'new' | 'edit'
export type SessionTimesError = 'endAfterStart' | 'startFuture' | 'endFuture'

const HHMM = /^(\d{2}):(\d{2})$/
const YMD = /^(\d{4})-(\d{2})-(\d{2})$/
const DAY_MS = 86_400_000

const pad2 = (n: number) => String(n).padStart(2, '0')

function localYmd(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

function localHm(d: Date): string {
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

function parseHm(hhmm: string): { h: number; m: number } | null {
  const match = HHMM.exec(hhmm)
  if (!match) return null
  const h = Number(match[1])
  const m = Number(match[2])
  if (h > 23 || m > 59) return null
  return { h, m }
}

/** The start's local calendar day at the given clock time (seconds zeroed). */
function onStartDay(t: SessionTimes, h: number, m: number): Date {
  const s = t.start
  return new Date(s.getFullYear(), s.getMonth(), s.getDate(), h, m, 0, 0)
}

function durationMs(t: SessionTimes): number {
  return t.end.getTime() - t.start.getTime()
}

// ─── Construction ─────────────────────────────────────────────────────────────

export function initNew(now: Date): SessionTimes {
  const end = new Date(now)
  end.setSeconds(0, 0)
  return { start: new Date(end), end }
}

export function initEdit(startIso: string, endIso: string): SessionTimes {
  return { start: new Date(startIso), end: new Date(endIso) }
}

// ─── Derived values ───────────────────────────────────────────────────────────

export function durationSeconds(t: SessionTimes): number {
  return Math.floor(durationMs(t) / 1000)
}

export function dateValue(t: SessionTimes): string {
  return localYmd(t.start)
}

export function startTimeValue(t: SessionTimes): string {
  return localHm(t.start)
}

export function endTimeValue(t: SessionTimes): string {
  return localHm(t.end)
}

export function endDayOffset(t: SessionTimes): number {
  const s = new Date(t.start.getFullYear(), t.start.getMonth(), t.start.getDate())
  const e = new Date(t.end.getFullYear(), t.end.getMonth(), t.end.getDate())
  return Math.round((e.getTime() - s.getTime()) / DAY_MS)
}

// ─── Transitions ──────────────────────────────────────────────────────────────

/** New form: the end is the anchor and the start moves. Edit: the start is the anchor. */
export function setDuration(t: SessionTimes, seconds: number, mode: DurationMode): SessionTimes {
  const ms = seconds * 1000
  if (mode === 'new') {
    return { start: new Date(t.end.getTime() - ms), end: t.end }
  }
  return { start: t.start, end: new Date(t.start.getTime() + ms) }
}

/** Typed start: keeps the duration, so the end may move onto the next day. */
export function setStartTime(t: SessionTimes, hhmm: string): SessionTimes {
  const hm = parseHm(hhmm)
  if (!hm || hhmm === startTimeValue(t)) return t
  const start = onStartDay(t, hm.h, hm.m)
  return { start, end: new Date(start.getTime() + durationMs(t)) }
}

/** Typed end: always on the start date, never the next day (may end up ≤ start). */
export function setEndTime(t: SessionTimes, hhmm: string): SessionTimes {
  const hm = parseHm(hhmm)
  if (!hm || hhmm === endTimeValue(t)) return t
  return { start: t.start, end: onStartDay(t, hm.h, hm.m) }
}

/** Moves the whole session to another start date, keeping clock time and duration. */
export function setDate(t: SessionTimes, yyyyMmDd: string): SessionTimes {
  const match = YMD.exec(yyyyMmDd)
  if (!match || yyyyMmDd === dateValue(t)) return t
  const s = t.start
  const start = new Date(
    Number(match[1]), Number(match[2]) - 1, Number(match[3]),
    s.getHours(), s.getMinutes(), s.getSeconds(), s.getMilliseconds(),
  )
  if (isNaN(start.getTime())) return t
  return { start, end: new Date(start.getTime() + durationMs(t)) }
}

// ─── Checks ───────────────────────────────────────────────────────────────────

export function isUnchanged(t: SessionTimes, original: SessionTimes): boolean {
  return t.start.getTime() === original.start.getTime() && t.end.getTime() === original.end.getTime()
}

export function validate(t: SessionTimes, now: Date): SessionTimesError | null {
  if (t.end.getTime() <= t.start.getTime()) return 'endAfterStart'
  if (t.start.getTime() > now.getTime()) return 'startFuture'
  if (t.end.getTime() > now.getTime()) return 'endFuture'
  return null
}

/**
 * New Entry's Register button: blocked at exactly 0 and while a time field is
 * incomplete. A negative duration (end typed before start) gets through so
 * validate() can show errorEndAfterStart.
 */
export function canRegisterNew(t: SessionTimes, incomplete: boolean): boolean {
  return durationSeconds(t) !== 0 && !incomplete
}
