import { describe, it, expect } from 'vitest'
import { timeInputValue } from '../timeInputValue'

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
