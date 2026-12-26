'use client'

import { useEffect, useRef, useState } from 'react'
import DurationWheel from './DurationWheel'
import {
  MAX_HOURS,
  MAX_MINUTES,
  joinDuration,
  shouldEmit,
  splitDuration,
  stepWrap,
} from '@/lib/utils/durationPickerMath'
import { useTranslation } from '@/lib/i18n/useTranslation'

const HOLD_DELAY_MS = 400
const HOLD_REPEAT_MS = 70

interface DurationPickerProps {
  seconds: number                       // current duration, may include seconds
  onChange: (seconds: number) => void   // always whole minutes
  id?: string
}

// ─── Pointer type ─────────────────────────────────────────────────────────────

/** True on touch-first devices. Safe at first render: callers only render after mount. */
function useCoarsePointer(): boolean {
  const [coarse, setCoarse] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches,
  )
  useEffect(() => {
    const mq = window.matchMedia('(pointer: coarse)')
    const onChange = () => setCoarse(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return coarse
}

// ─── Arrow stepper ────────────────────────────────────────────────────────────

interface StepperProps {
  id?: string
  value: number
  max: number
  pageStep: number
  onStep: (delta: number) => void
  label: string
  unit: string
  increaseLabel: string
  decreaseLabel: string
}

function Stepper({ id, value, max, pageStep, onStep, label, unit, increaseLabel, decreaseLabel }: StepperProps) {
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const holdInterval = useRef<ReturnType<typeof setInterval> | null>(null)
  // Always step with the latest callback while a button is held.
  const onStepRef = useRef(onStep)
  onStepRef.current = onStep

  const stopHold = () => {
    if (holdTimer.current) clearTimeout(holdTimer.current)
    if (holdInterval.current) clearInterval(holdInterval.current)
    holdTimer.current = null
    holdInterval.current = null
  }
  useEffect(() => stopHold, [])

  const startHold = (delta: number) => (e: React.PointerEvent) => {
    e.preventDefault()
    onStepRef.current(delta)
    holdTimer.current = setTimeout(() => {
      holdInterval.current = setInterval(() => onStepRef.current(delta), HOLD_REPEAT_MS)
    }, HOLD_DELAY_MS)
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    const deltas: Record<string, number> = {
      ArrowUp: 1, ArrowDown: -1, PageUp: pageStep, PageDown: -pageStep,
    }
    const delta = deltas[e.key]
    if (delta !== undefined) {
      e.preventDefault()
      onStep(delta)
    }
  }

  const buttonClass = 'w-14 h-8 rounded-lg text-[14px] transition-transform active:scale-95'
  const buttonStyle = { backgroundColor: 'var(--color-surface-container)', color: 'var(--color-primary)' }

  return (
    <div className="flex items-center gap-xs">
      <div className="flex flex-col items-center gap-[2px]">
        <button
          type="button"
          tabIndex={-1}
          onPointerDown={startHold(1)}
          onPointerUp={stopHold}
          onPointerLeave={stopHold}
          onPointerCancel={stopHold}
          className={buttonClass}
          style={buttonStyle}
          aria-label={`${increaseLabel} ${label.toLowerCase()}`}
        >
          <i className="fa-solid fa-chevron-up" aria-hidden="true" />
        </button>
        <div
          id={id}
          tabIndex={0}
          role="spinbutton"
          aria-label={label}
          aria-valuenow={value}
          aria-valuemin={0}
          aria-valuemax={max}
          onKeyDown={handleKeyDown}
          className="w-14 h-11 leading-[44px] text-center text-[26px] tabular-nums rounded-lg outline-none focus-visible:ring-2"
          style={{ color: 'var(--color-on-surface)' }}
        >
          {String(value).padStart(2, '0')}
        </div>
        <button
          type="button"
          tabIndex={-1}
          onPointerDown={startHold(-1)}
          onPointerUp={stopHold}
          onPointerLeave={stopHold}
          onPointerCancel={stopHold}
          className={buttonClass}
          style={buttonStyle}
          aria-label={`${decreaseLabel} ${label.toLowerCase()}`}
        >
          <i className="fa-solid fa-chevron-down" aria-hidden="true" />
        </button>
      </div>
      <span className="w-8 text-[15px] font-semibold" style={{ color: 'var(--color-on-surface)' }} aria-hidden="true">
        {unit}
      </span>
    </div>
  )
}

// ─── Picker ───────────────────────────────────────────────────────────────────

export default function DurationPicker({ seconds, onChange, id }: DurationPickerProps) {
  const { t } = useTranslation()
  const coarse = useCoarsePointer()
  const { hours, minutes } = splitDuration(seconds)

  // Emit only real changes, so showing a 1:23:47 session as 1h 23m changes nothing.
  const pick = (h: number, m: number) => {
    if (shouldEmit(seconds, h, m)) onChange(joinDuration(h, m))
  }

  const hoursLabel = t('entryModal.hours')
  const minutesLabel = t('entryModal.minutes')

  if (coarse) {
    return (
      <DurationWheel
        hours={hours}
        minutes={minutes}
        onPick={pick}
        hoursLabel={hoursLabel}
        minutesLabel={minutesLabel}
      />
    )
  }

  return (
    <div className="flex justify-center items-center gap-sm">
      <Stepper
        id={id}
        value={hours}
        max={MAX_HOURS}
        pageStep={1}
        onStep={(d) => pick(stepWrap(hours, d, MAX_HOURS), minutes)}
        label={hoursLabel}
        unit="h"
        increaseLabel={t('entryModal.increase')}
        decreaseLabel={t('entryModal.decrease')}
      />
      <Stepper
        value={minutes}
        max={MAX_MINUTES}
        pageStep={15}
        onStep={(d) => pick(hours, stepWrap(minutes, d, MAX_MINUTES))}
        label={minutesLabel}
        unit="m"
        increaseLabel={t('entryModal.increase')}
        decreaseLabel={t('entryModal.decrease')}
      />
    </div>
  )
}
