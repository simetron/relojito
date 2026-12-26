import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import {
  initNew,
  initEdit,
  durationSeconds,
  dateValue,
  startTimeValue,
  endTimeValue,
  endDayOffset,
  setDuration,
  setStartTime,
  setEndTime,
  setDate,
  isUnchanged,
  validate,
  canRegisterNew,
} from '../sessionTimes'

// Local-time constructor so tests don't depend on the machine's time zone.
const at = (d: number, h: number, mi: number, s = 0, month = 11, year = 2026) =>
  new Date(year, month, d, h, mi, s)
const iso = (d: Date) => d.toISOString()

// ─── initNew ──────────────────────────────────────────────────────────────────

describe('initNew', () => {
  it('zeroes seconds and sets start = end', () => {
    const t = initNew(at(26, 14, 32, 45))
    expect(t.end).toEqual(at(26, 14, 32))
    expect(t.start).toEqual(t.end)
    expect(durationSeconds(t)).toBe(0)
  })
})

// ─── setDuration ──────────────────────────────────────────────────────────────

describe('setDuration new', () => {
  it('moves the start back', () => {
    const t = setDuration(initNew(at(26, 14, 32)), 45 * 60, 'new')
    expect(startTimeValue(t)).toBe('13:47')
    expect(endTimeValue(t)).toBe('14:32')
    expect(dateValue(t)).toBe('2026-12-26')
    expect(endDayOffset(t)).toBe(0)
  })

  it('moves the date back when the start crosses midnight', () => {
    const t = setDuration(initNew(at(27, 0, 30, 10)), 2 * 3600, 'new')
    expect(dateValue(t)).toBe('2026-12-26')
    expect(startTimeValue(t)).toBe('22:30')
    expect(endTimeValue(t)).toBe('00:30')
    expect(endDayOffset(t)).toBe(1)
  })
})

describe('setDuration edit', () => {
  it('keeps the start and moves the end', () => {
    const t0 = initEdit(iso(at(26, 10, 0)), iso(at(26, 11, 23, 47)))
    expect(durationSeconds(t0)).toBe(5027)
    const t = setDuration(t0, 2 * 3600, 'edit')
    expect(t.start).toEqual(at(26, 10, 0))
    expect(t.end).toEqual(at(26, 12, 0))
  })

  it('pushes the end to the next day', () => {
    const t = setDuration(initEdit(iso(at(26, 22, 0)), iso(at(26, 23, 0))), 3 * 3600, 'edit')
    expect(endTimeValue(t)).toBe('01:00')
    expect(endDayOffset(t)).toBe(1)
  })
})

// ─── setStartTime ─────────────────────────────────────────────────────────────

describe('setStartTime', () => {
  it('keeps the exact duration', () => {
    const t = setStartTime(initEdit(iso(at(26, 10, 0)), iso(at(26, 11, 23, 47))), '09:00')
    expect(t.end).toEqual(at(26, 10, 23, 47))
    expect(durationSeconds(t)).toBe(5027)
  })

  it('can push the end to the next day', () => {
    const t = setStartTime(initEdit(iso(at(26, 22, 0)), iso(at(26, 23, 0))), '23:30')
    expect(endTimeValue(t)).toBe('00:30')
    expect(endDayOffset(t)).toBe(1)
  })

  it('returns the same object for the current value or bad input', () => {
    const t = initEdit(iso(at(26, 10, 0, 30)), iso(at(26, 11, 0, 15)))
    expect(setStartTime(t, '10:00')).toBe(t)
    expect(setStartTime(t, '')).toBe(t)
    expect(isUnchanged(setStartTime(t, '10:00'), t)).toBe(true)
  })
})

// ─── setEndTime ───────────────────────────────────────────────────────────────

describe('setEndTime', () => {
  it('updates the duration', () => {
    const t = setEndTime(initEdit(iso(at(26, 10, 0)), iso(at(26, 11, 0))), '12:15')
    expect(durationSeconds(t)).toBe(8100)
  })

  it('an end before the start is an error, never next day', () => {
    const t = setEndTime(initEdit(iso(at(26, 22, 0)), iso(at(26, 23, 0))), '01:00')
    expect(endDayOffset(t)).toBe(0)
    expect(validate(t, at(27, 12, 0))).toBe('endAfterStart')
  })

  it('brings a +1 day end back onto the start date', () => {
    const t0 = setDuration(initEdit(iso(at(26, 22, 0)), iso(at(26, 23, 0))), 3 * 3600, 'edit')
    const t = setEndTime(t0, '23:00')
    expect(endDayOffset(t)).toBe(0)
    expect(durationSeconds(t)).toBe(3600)
  })

  it('returns the same object for the current value', () => {
    const t = initEdit(iso(at(26, 10, 0)), iso(at(26, 11, 0, 15)))
    expect(setEndTime(t, '11:00')).toBe(t)
  })
})

// ─── setDate ──────────────────────────────────────────────────────────────────

describe('setDate', () => {
  it('moves the whole session and keeps +1 day', () => {
    const t0 = setDuration(initEdit(iso(at(26, 22, 0)), iso(at(26, 23, 0))), 3 * 3600, 'edit')
    const t = setDate(t0, '2026-12-20')
    expect(dateValue(t)).toBe('2026-12-20')
    expect(startTimeValue(t)).toBe('22:00')
    expect(endTimeValue(t)).toBe('01:00')
    expect(endDayOffset(t)).toBe(1)
  })

  it('returns the same object for the current date or bad input', () => {
    const t = initEdit(iso(at(26, 10, 0)), iso(at(26, 11, 0)))
    expect(setDate(t, '2026-12-26')).toBe(t)
    expect(setDate(t, '')).toBe(t)
  })
})

// ─── validate ─────────────────────────────────────────────────────────────────

describe('validate', () => {
  const now = at(26, 12, 0)

  it('zero duration is endAfterStart', () => {
    expect(validate(initNew(now), now)).toBe('endAfterStart')
  })

  it('future start', () => {
    expect(validate({ start: at(26, 13, 0), end: at(26, 14, 0) }, now)).toBe('startFuture')
  })

  it('future end', () => {
    expect(validate({ start: at(26, 11, 0), end: at(26, 12, 1) }, now)).toBe('endFuture')
  })

  it('valid', () => {
    expect(validate({ start: at(26, 11, 0), end: at(26, 12, 0) }, now)).toBeNull()
  })
})

// ─── DST ──────────────────────────────────────────────────────────────────────

describe('DST (Europe/Madrid, 2026-03-29)', () => {
  let originalTz: string | undefined
  beforeAll(() => {
    originalTz = process.env.TZ
    process.env.TZ = 'Europe/Madrid'
  })
  afterAll(() => {
    if (originalTz === undefined) delete process.env.TZ
    else process.env.TZ = originalTz
  })

  it('setStartTime keeps the real duration across the change', () => {
    const t0 = {
      start: new Date('2026-03-29T00:30:00+01:00'),
      end: new Date('2026-03-29T01:30:00+01:00'),
    }
    const t = setStartTime(t0, '01:30') // clocks jump 02:00 → 03:00
    expect(durationSeconds(t)).toBe(3600)
    expect(endTimeValue(t)).toBe('03:30')
  })
})

// ─── canRegisterNew ───────────────────────────────────────────────────────────

describe('canRegisterNew', () => {
  it('blocks a zero duration', () => {
    expect(canRegisterNew(initNew(at(26, 12, 0)), false)).toBe(false)
  })
  it('allows an end before the start through, so the error can show', () => {
    const t = setEndTime(initEdit(iso(at(26, 10, 0)), iso(at(26, 11, 0))), '09:00')
    expect(canRegisterNew(t, false)).toBe(true)
  })
  it('blocks while a time field is incomplete', () => {
    expect(canRegisterNew({ start: at(26, 10, 0), end: at(26, 11, 0) }, true)).toBe(false)
  })
})
