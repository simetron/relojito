'use client'

import { useCallback, useEffect, useRef } from 'react'
import { LOOP_COPIES, loopIndexToValue, recentreIndex, shouldScrollToValue } from '@/lib/utils/durationPickerMath'

// Settings chosen after the phone spike (see the design doc).
const ROW = 44
const VISIBLE_ROWS = 5
const PAD = (ROW * (VISIBLE_ROWS - 1)) / 2
const SETTLE_MS = 120

const MASK = 'linear-gradient(to bottom, transparent, #000 30%, #000 70%, transparent)'

// ─── One scroll-snap column ───────────────────────────────────────────────────

interface WheelColumnProps {
  size: number           // number of values (24 hours, 60 minutes)
  loop: boolean          // repeat the list so it spins past the ends
  value: number
  onValue: (value: number) => void
  label: string
  unit: string
}

function WheelColumn({ size, loop, value, onValue, label, unit }: WheelColumnProps) {
  const elRef = useRef<HTMLDivElement>(null)
  const reported = useRef(value)
  const latestValue = useRef(value)
  latestValue.current = value
  // True while the user is scrolling the column (from first scroll event until it settles).
  const active = useRef(false)
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const copies = loop ? LOOP_COPIES : 1
  const middle = loop ? Math.floor(LOOP_COPIES / 2) * size : 0

  // Fade and shrink rows by distance from the centre band, for the drum look.
  const shade = useCallback(() => {
    const el = elRef.current
    if (!el) return
    const center = el.scrollTop / ROW
    const items = el.querySelectorAll<HTMLElement>('[data-wheel-item]')
    const lo = Math.max(0, Math.floor(center) - VISIBLE_ROWS)
    const hi = Math.min(items.length, Math.ceil(center) + VISIBLE_ROWS + 1)
    for (let i = lo; i < hi; i++) {
      const dist = Math.abs(i - center)
      items[i].style.opacity = String(Math.max(0.25, 1 - dist * 0.28))
      items[i].style.transform = `scale(${Math.max(0.82, 1 - dist * 0.07)})`
    }
  }, [])

  const scrollToValue = useCallback((v: number) => {
    const el = elRef.current
    if (!el) return
    el.scrollTo({ top: (middle + v) * ROW, behavior: 'instant' as ScrollBehavior })
    shade()
  }, [middle, shade])

  const shownValue = useCallback(() => {
    const el = elRef.current
    return el ? loopIndexToValue(Math.round(el.scrollTop / ROW), size) : 0
  }, [size])

  // Position on mount (the looping column must start on its middle copy).
  useEffect(() => {
    scrollToValue(latestValue.current)
  }, [scrollToValue])

  // Follow value changes that came from outside, but never mid-spin: pulling the
  // column back while the user flicks it would kill the momentum.
  useEffect(() => {
    if (shouldScrollToValue(value, shownValue(), active.current)) {
      reported.current = value
      scrollToValue(value)
    }
  }, [value, shownValue, scrollToValue])

  const settle = useCallback(() => {
    const el = elRef.current
    active.current = false
    if (!el) return
    // Catch up with a value that changed from outside while the user was spinning.
    if (shouldScrollToValue(latestValue.current, shownValue(), false) &&
        latestValue.current !== reported.current) {
      reported.current = latestValue.current
      scrollToValue(latestValue.current)
      return
    }
    if (!loop) return
    const idx = Math.round(el.scrollTop / ROW)
    const target = recentreIndex(idx, size, copies)
    if (Math.abs(idx - target) >= size) {
      el.scrollTo({ top: target * ROW, behavior: 'instant' as ScrollBehavior })
      shade()
    }
  }, [loop, size, copies, shade, shownValue, scrollToValue])

  const handleScroll = () => {
    const el = elRef.current
    if (!el) return
    active.current = true
    shade()
    const v = loopIndexToValue(Math.round(el.scrollTop / ROW), size)
    if (v !== reported.current) {
      reported.current = v
      onValue(v)
    }
    if (settleTimer.current) clearTimeout(settleTimer.current)
    settleTimer.current = setTimeout(settle, SETTLE_MS)
  }

  // scrollend (where supported) and a fine-pointer mouse wheel: one notch = one row.
  useEffect(() => {
    const el = elRef.current
    if (!el) return
    const onScrollEnd = () => settle()
    const onWheel = (e: WheelEvent) => {
      if (window.matchMedia('(pointer: coarse)').matches) return
      e.preventDefault()
      el.scrollBy({ top: Math.sign(e.deltaY) * ROW, behavior: 'smooth' })
    }
    el.addEventListener('scrollend', onScrollEnd)
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      el.removeEventListener('scrollend', onScrollEnd)
      el.removeEventListener('wheel', onWheel)
      if (settleTimer.current) clearTimeout(settleTimer.current)
    }
  }, [settle])

  const rows: number[] = []
  for (let c = 0; c < copies; c++) for (let v = 0; v < size; v++) rows.push(v)

  return (
    <div className="flex items-center">
      <div
        ref={elRef}
        onScroll={handleScroll}
        className="no-scrollbar overflow-y-scroll"
        style={{
          height: ROW * VISIBLE_ROWS,
          width: 64,
          scrollSnapType: 'y mandatory',
          overscrollBehavior: 'contain',
          WebkitOverflowScrolling: 'touch',
          maskImage: MASK,
          WebkitMaskImage: MASK,
        }}
        role="spinbutton"
        aria-label={label}
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={size - 1}
        tabIndex={-1}
      >
        <div style={{ height: PAD }} aria-hidden="true" />
        {rows.map((v, i) => (
          <div
            key={i}
            data-wheel-item
            className="text-right pr-[6px] text-[22px] tabular-nums"
            style={{
              height: ROW,
              lineHeight: `${ROW}px`,
              scrollSnapAlign: 'center',
              color: 'var(--color-on-surface)',
            }}
            aria-hidden="true"
          >
            {v}
          </div>
        ))}
        <div style={{ height: PAD }} aria-hidden="true" />
      </div>
      <span
        className="w-8 text-[15px] font-semibold relative z-[1]"
        style={{ color: 'var(--color-on-surface)' }}
        aria-hidden="true"
      >
        {unit}
      </span>
    </div>
  )
}

// ─── Two-column wheel ─────────────────────────────────────────────────────────

interface DurationWheelProps {
  hours: number
  minutes: number
  onPick: (hours: number, minutes: number) => void
  hoursLabel: string
  minutesLabel: string
}

export default function DurationWheel({ hours, minutes, onPick, hoursLabel, minutesLabel }: DurationWheelProps) {
  return (
    <div className="relative flex justify-center gap-xs select-none">
      <div
        className="absolute left-0 right-0 rounded-[10px] pointer-events-none"
        style={{ top: PAD, height: ROW, backgroundColor: 'var(--color-surface-container)' }}
        aria-hidden="true"
      />
      <WheelColumn
        size={24}
        loop={false}
        value={hours}
        onValue={(h) => onPick(h, minutes)}
        label={hoursLabel}
        unit="h"
      />
      <WheelColumn
        size={60}
        loop
        value={minutes}
        onValue={(m) => onPick(hours, m)}
        label={minutesLabel}
        unit="m"
      />
    </div>
  )
}
