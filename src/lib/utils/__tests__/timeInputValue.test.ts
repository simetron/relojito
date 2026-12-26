import { describe, it, expect } from 'vitest'
import { timeInputValue, shouldSyncFromValue, shouldEmitOnBlur } from '../timeInputValue'

describe('timeInputValue', () => {
  it('reports empty when the hours are erased', () => {
    expect(timeInputValue('', '30', 'AM', false)).toBe('')
  })

  it('reports empty when the minutes are erased', () => {
    expect(timeInputValue('14', '', 'AM', false)).toBe('')
  })

  it('reports empty when both are erased', () => {
    expect(timeInputValue('', '', 'AM', false)).toBe('')
  })

  it('pads and clamps a 24h value', () => {
    expect(timeInputValue('9', '75', 'AM', false)).toBe('09:59')
    expect(timeInputValue('27', '05', 'AM', false)).toBe('23:05')
  })

  it('converts a 12h value', () => {
    expect(timeInputValue('12', '15', 'AM', true)).toBe('00:15')
    expect(timeInputValue('3', '00', 'PM', true)).toBe('15:00')
  })
})

describe('shouldSyncFromValue', () => {
  it('refills from the form when the form moved the time', () => {
    expect(shouldSyncFromValue('13:00', '09:15', false)).toBe(true)
  })
  it('waits while the user is typing', () => {
    expect(shouldSyncFromValue('13:00', '09:15', true)).toBe(false)
  })
  it('does nothing when the form holds what the field last reported', () => {
    expect(shouldSyncFromValue('09:15', '09:15', false)).toBe(false)
  })
})

describe('shouldEmitOnBlur', () => {
  it('does not re-send what was already reported (keeps the wheel change)', () => {
    expect(shouldEmitOnBlur('09:15', '09:15')).toBe(false)
  })
  it('sends a value the blur completed', () => {
    expect(shouldEmitOnBlur('09:00', '')).toBe(true)
  })
  it('sends nothing for unreadable text', () => {
    expect(shouldEmitOnBlur(null, '09:15')).toBe(false)
  })
})
