'use client'

import { useEffect, useRef, useState, useMemo } from 'react'
import { createPortal } from 'react-dom'
import TimeInput from './TimeInput'
import DurationPicker from './DurationPicker'
import {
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
  type SessionTimesError,
} from '@/lib/utils/sessionTimes'
import { useTimeFormat } from '@/lib/utils/useTimeFormat'
import { BRAND_ICONS } from '@/lib/utils/timerConstants'
import { useTranslation } from '@/lib/i18n/useTranslation'

// ─── Types ────────────────────────────────────────────────────────────────────

export interface EditSessionData {
  id: string
  timer_id: string
  start_time: string // UTC ISO string
  end_time: string   // UTC ISO string
  duration_seconds: number
}

export interface TimerOption {
  id: string
  name: string
  color: string
  icon: string
}

export interface SavePayload {
  timerId: string
  startTime: Date
  endTime: Date
}

interface EditEntryModalProps {
  session: EditSessionData
  timers: TimerOption[]
  onClose: () => void
  onSave: (payload: SavePayload) => void
  onDelete: () => void
}

const ERROR_KEYS = {
  endAfterStart: 'entryModal.errorEndAfterStart',
  startFuture: 'entryModal.errorStartFuture',
  endFuture: 'entryModal.errorEndFuture',
} as const satisfies Record<SessionTimesError, string>

// ─── Component ────────────────────────────────────────────────────────────────

export default function EditEntryModal({
  session,
  timers,
  onClose,
  onSave,
  onDelete,
}: EditEntryModalProps) {
  const { t } = useTranslation()
  // ── Form state ─────────────────────────────────────────────────────────────
  const [selectedTimerId, setSelectedTimerId] = useState<string>(session.timer_id)
  // Exact recorded times (seconds included); the duration control moves the end.
  const original = useMemo(
    () => initEdit(session.start_time, session.end_time),
    [session.start_time, session.end_time],
  )
  const [times, setTimes] = useState(original)
  const [startIncomplete, setStartIncomplete] = useState(false)
  const [endIncomplete, setEndIncomplete] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [validationError, setValidationError] = useState<string | null>(null)

  const [timeFormat] = useTimeFormat()
  const use12h = timeFormat === '12h'

  const duration = durationSeconds(times)
  const canSave = !!selectedTimerId && !startIncomplete && !endIncomplete

  // ── Focus trap ─────────────────────────────────────────────────────────────
  const modalRef = useRef<HTMLDivElement>(null)
  const startHoursRef = useRef<HTMLInputElement>(null)
  const startMinutesRef = useRef<HTMLInputElement>(null)
  const endHoursRef = useRef<HTMLInputElement>(null)
  const endMinutesRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const el = modalRef.current
    if (!el) return

    const focusable = el.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])'
    )
    focusable[0]?.focus()

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showDeleteConfirm) {
          setShowDeleteConfirm(false)
        } else {
          onClose()
        }
      }
      if (e.key === 'Tab' && focusable.length > 0) {
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (e.shiftKey) {
          if (document.activeElement === first) {
            e.preventDefault()
            last.focus()
          }
        } else {
          if (document.activeElement === last) {
            e.preventDefault()
            first.focus()
          }
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose, showDeleteConfirm])

  // ── Handlers ───────────────────────────────────────────────────────────────
  const handleSave = () => {
    // Nothing changed: close without writing, so the session keeps its exact
    // length and its source (e.g. stays 'automatic').
    if (selectedTimerId === session.timer_id && isUnchanged(times, original)) {
      onClose()
      return
    }
    const error = validate(times, new Date())
    if (error) {
      setValidationError(t(ERROR_KEYS[error]))
      return
    }
    setValidationError(null)
    onSave({ timerId: selectedTimerId, startTime: times.start, endTime: times.end })
  }

  const handleStartChange = (v: string) => {
    setValidationError(null)
    setStartIncomplete(v === '')
    if (v) setTimes((prev) => setStartTime(prev, v))
  }

  const handleEndChange = (v: string) => {
    setValidationError(null)
    setEndIncomplete(v === '')
    if (v) setTimes((prev) => setEndTime(prev, v))
  }

  const handleDeleteConfirm = () => {
    onDelete()
  }

  // ── Portal target ──────────────────────────────────────────────────────────
  // Guard for SSR — createPortal requires document
  const [mounted, setMounted] = useState(false)
  useEffect(() => { setMounted(true) }, [])
  if (!mounted) return null

  // ── Render ─────────────────────────────────────────────────────────────────
  const modal = (
    /* Overlay */
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center"
      style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !showDeleteConfirm) onClose()
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-entry-title"
    >
      {/* Modal panel */}
      <div
        ref={modalRef}
        className="w-full sm:max-w-[480px] rounded-t-2xl sm:rounded-2xl overflow-hidden flex flex-col max-h-[90vh]"
        style={{
          backgroundColor: 'var(--color-surface-container-lowest)',
          border: '1px solid var(--color-outline-variant)',
        }}
      >
        {/* ── Header ── */}
        <div
          className="flex items-center justify-between px-lg py-md flex-shrink-0"
          style={{ borderBottom: '1px solid var(--color-outline-variant)' }}
        >
          <h2
            id="edit-entry-title"
            className="text-[18px] font-semibold leading-[1.4]"
            style={{ color: 'var(--color-on-surface)' }}
          >
            {t('entryModal.editEntry')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-lg transition-colors"
            style={{ color: 'var(--color-on-surface-variant)' }}
            aria-label="Close"
          >
            <i className="fa-solid fa-xmark" aria-hidden="true" />
          </button>
        </div>

        {/* ── Scrollable body ── */}
        <div className="flex-1 overflow-y-auto px-lg py-lg space-y-lg">

          {/* Timer selector */}
          <section>
            <label
              className="block text-[12px] font-medium tracking-[0.02em] uppercase mb-md"
              style={{ color: 'var(--color-outline)' }}
            >
              {t('entryModal.activity')}
            </label>
            <div className="grid grid-cols-4 gap-sm">
              {timers.map((timer) => {
                const isSelected = selectedTimerId === timer.id
                return (
                  <button
                    key={timer.id}
                    type="button"
                    onClick={() => { setSelectedTimerId(timer.id); setValidationError(null) }}
                    className="flex flex-col items-center gap-xs p-sm rounded-lg transition-all active:scale-95"
                    style={{
                      backgroundColor: 'transparent',
                      color: isSelected ? timer.color : 'var(--color-on-surface-variant)',
                      border: isSelected ? `2px solid ${timer.color}` : '2px solid transparent',
                    }}
                    aria-label={`${timer.name}${isSelected ? ' (selected)' : ''}`}
                    aria-pressed={isSelected}
                  >
                    {/* Icon square */}
                    <div
                      className="w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0"
                      style={{
                        backgroundColor: timer.color,
                      }}
                      aria-hidden="true"
                    >
                      <i
                        className={`${BRAND_ICONS.has(timer.icon) ? 'fa-brands' : 'fa-solid'} fa-${timer.icon} text-[18px] text-white`}
                      />
                    </div>
                    <span
                      className="text-[10px] font-medium leading-tight text-center w-full truncate"
                      style={{
                        color: isSelected ? timer.color : 'var(--color-on-surface-variant)',
                      }}
                    >
                      {timer.name}
                    </span>
                  </button>
                )
              })}
            </div>
          </section>

          {/* Date picker */}
          <section>
            <label
              htmlFor="edit-entry-date"
              className="block text-[12px] font-medium tracking-[0.02em] uppercase mb-md"
              style={{ color: 'var(--color-outline)' }}
            >
              {t('entryModal.date')}
            </label>
            <div
              className="flex items-center gap-sm px-md rounded-xl"
              style={{
                backgroundColor: 'var(--color-surface-container)',
                border: '1px solid var(--color-outline-variant)',
              }}
            >
              <i
                className="fa-regular fa-calendar text-[16px] flex-shrink-0"
                style={{ color: 'var(--color-outline)' }}
                aria-hidden="true"
              />
              <input
                id="edit-entry-date"
                type="date"
                value={dateValue(times)}
                onChange={(e) => { setTimes((prev) => setDate(prev, e.target.value)); setValidationError(null) }}
                className="flex-1 h-12 bg-transparent text-[14px] outline-none"
                style={{ color: 'var(--color-on-surface)' }}
              />
            </div>
          </section>

          {/* Start / End time pickers */}
          <section className="grid grid-cols-2 gap-md">
            {/* Start time */}
            <div>
              <label
                htmlFor="edit-entry-start"
                className="block text-[12px] font-medium tracking-[0.02em] uppercase mb-md"
                style={{ color: 'var(--color-outline)' }}
              >
                {t('entryModal.startTime')}
              </label>
              <TimeInput
                id="edit-entry-start"
                value={startTimeValue(times)}
                onChange={handleStartChange}
                use12h={use12h}
                hoursRef={startHoursRef}
                minutesRef={startMinutesRef}
                nextRef={endHoursRef}
                aria-label="Start time"
              />
            </div>

            {/* End time */}
            <div>
              <label
                htmlFor="edit-entry-end"
                className="block text-[12px] font-medium tracking-[0.02em] uppercase mb-md"
                style={{ color: 'var(--color-outline)' }}
              >
                {t('entryModal.endTime')}
                {endDayOffset(times) === 1 && (
                  <span
                    className="ml-xs normal-case tracking-normal font-semibold"
                    style={{ color: 'var(--color-primary)' }}
                  >
                    {t('entryModal.nextDay')}
                  </span>
                )}
              </label>
              <TimeInput
                id="edit-entry-end"
                value={endTimeValue(times)}
                onChange={handleEndChange}
                use12h={use12h}
                hoursRef={endHoursRef}
                minutesRef={endMinutesRef}
                aria-label="End time"
              />
            </div>
          </section>

          {/* Validation error */}
          {validationError && (
            <div className="flex items-center gap-sm px-md py-sm rounded-lg" style={{ backgroundColor: 'var(--color-error-container)', color: 'var(--color-on-error-container)' }}>
              <i className="fa-solid fa-circle-exclamation text-[14px]" aria-hidden="true" />
              <span className="text-[13px]">{validationError}</span>
            </div>
          )}

          {/* Duration picker: moves the end (start stays put) */}
          <section>
            <label
              htmlFor="edit-entry-duration"
              className="block text-[12px] font-medium tracking-[0.02em] uppercase mb-md"
              style={{ color: 'var(--color-outline)' }}
            >
              {t('entryModal.duration')}
            </label>
            <DurationPicker
              id="edit-entry-duration"
              seconds={duration}
              onChange={(s) => { setTimes((prev) => setDuration(prev, s, 'edit')); setValidationError(null) }}
            />
          </section>

        </div>

        {/* ── Footer actions ── */}
        <div
          className="flex items-center gap-md px-lg py-md flex-shrink-0"
          style={{ borderTop: '1px solid var(--color-outline-variant)' }}
        >
          {/* Delete button */}
          <button
            type="button"
            onClick={() => setShowDeleteConfirm(true)}
            className="flex items-center gap-sm px-md py-sm rounded-lg text-[14px] font-medium transition-colors"
            style={{ color: 'var(--color-error)' }}
            aria-label="Delete this session"
          >
            <i className="fa-solid fa-trash-can" aria-hidden="true" />
            {t('entryModal.delete')}
          </button>

          <div className="flex-1" />

          {/* Cancel button */}
          <button
            type="button"
            onClick={onClose}
            className="h-12 px-md text-[14px] font-medium transition-colors active:opacity-70"
            style={{ color: 'var(--color-on-surface-variant)' }}
          >
            {t('entryModal.cancel')}
          </button>

          {/* Save button */}
          <button
            type="button"
            onClick={handleSave}
            disabled={!canSave}
            className="h-12 px-lg rounded-xl text-[14px] font-semibold transition-all active:scale-[0.98] disabled:opacity-50"
            style={{
              backgroundColor: 'var(--color-secondary)',
              color: 'var(--color-on-secondary)',
            }}
          >
            {t('entryModal.save')}
          </button>
        </div>
      </div>

      {/* ── Delete confirmation dialog ── */}
      {showDeleteConfirm && (
        <div
          className="absolute inset-0 flex items-center justify-center p-lg"
          style={{ backgroundColor: 'rgba(0,0,0,0.6)' }}
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-session-title"
          aria-describedby="delete-session-desc"
        >
          <div
            className="w-full max-w-sm rounded-2xl p-lg space-y-lg"
            style={{
              backgroundColor: 'var(--color-surface-container-lowest)',
              border: '1px solid var(--color-outline-variant)',
            }}
          >
            <div className="space-y-sm">
              <h3
                id="delete-session-title"
                className="text-[18px] font-semibold"
                style={{ color: 'var(--color-on-surface)' }}
              >
                {t('entryModal.deleteTitle')}
              </h3>
              <p
                id="delete-session-desc"
                className="text-[14px] leading-[1.5]"
                style={{ color: 'var(--color-on-surface-variant)' }}
              >
                {t('entryModal.deleteDesc')}
              </p>
            </div>

            <div className="flex gap-md">
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(false)}
                className="flex-1 h-12 rounded-xl text-[14px] font-medium transition-colors"
                style={{
                  backgroundColor: 'var(--color-surface-container)',
                  color: 'var(--color-on-surface)',
                }}
              >
                {t('entryModal.cancel')}
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirm}
                className="flex-1 h-12 rounded-xl text-[14px] font-semibold transition-all active:scale-[0.98]"
                style={{
                  backgroundColor: 'var(--color-error)',
                  color: 'var(--color-on-error)',
                }}
              >
                {t('entryModal.delete')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )

  return createPortal(modal, document.body)
}
