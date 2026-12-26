import { describe, it, expect } from 'vitest'
import {
  splitDuration,
  joinDuration,
  stepWrap,
  loopIndexToValue,
  recentreIndex,
  shouldEmit,
  shouldScrollToValue,
} from '../durationPickerMath'

describe('splitDuration', () => {
  it('floors to whole minutes', () => {
    expect(splitDuration(5027)).toEqual({ hours: 1, minutes: 23 })
  })
  it('handles zero', () => {
    expect(splitDuration(0)).toEqual({ hours: 0, minutes: 0 })
  })
  it('clamps to 23h 59m', () => {
    expect(splitDuration(90_000)).toEqual({ hours: 23, minutes: 59 })
  })
})

describe('joinDuration', () => {
  it('returns seconds', () => {
    expect(joinDuration(1, 23)).toBe(4980)
  })
})

describe('stepWrap', () => {
  it('wraps past the top', () => {
    expect(stepWrap(23, 1, 23)).toBe(0)
  })
  it('wraps past the bottom', () => {
    expect(stepWrap(0, -1, 59)).toBe(59)
  })
  it('steps without wrapping', () => {
    expect(stepWrap(10, 15, 59)).toBe(25)
  })
  it('wraps a big step', () => {
    expect(stepWrap(50, 15, 59)).toBe(5)
  })
})

describe('loopIndexToValue', () => {
  it('maps a repeated-list index to its value', () => {
    expect(loopIndexToValue(125, 60)).toBe(5)
  })
  it('handles negative indexes', () => {
    expect(loopIndexToValue(-1, 60)).toBe(59)
  })
})

describe('recentreIndex', () => {
  it('moves to the same value in the middle copy', () => {
    expect(recentreIndex(65, 60, 9)).toBe(245)
  })
  it('leaves the middle copy alone', () => {
    expect(recentreIndex(245, 60, 9)).toBe(245)
  })
})

describe('shouldEmit', () => {
  it('is false when the shown h/m match the current duration', () => {
    expect(shouldEmit(5027, 1, 23)).toBe(false)
  })
  it('is true when the minutes differ', () => {
    expect(shouldEmit(5027, 1, 24)).toBe(true)
  })
})

describe('shouldScrollToValue', () => {
  it('never pulls the column while the user is spinning it', () => {
    expect(shouldScrollToValue(23, 25, true)).toBe(false)
  })
  it('follows an outside change once the column is still', () => {
    expect(shouldScrollToValue(23, 25, false)).toBe(true)
  })
  it('does nothing when the column already shows the value', () => {
    expect(shouldScrollToValue(23, 23, false)).toBe(false)
  })
})
