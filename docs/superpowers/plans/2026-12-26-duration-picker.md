# Duration Picker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make duration something you set directly in the New Entry and Edit Entry forms, with a scroll wheel on touch devices and wrapping arrows on desktop, while start, end and duration stay linked.

**Architecture:** All rules linking start, end and duration live in one pure module (`sessionTimes.ts`) that works on two `Date`s. Both modals keep a `SessionTimes` value in state and derive every field from it. A self-contained `DurationPicker` component, backed by pure helpers in `durationPickerMath.ts`, emits whole-minute seconds. The server action is unchanged.

**Tech Stack:** Next.js 14, React 18, TypeScript, Tailwind + CSS tokens, Vitest (node environment). No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-26-duration-picker-design.md`

## Global Constraints

- No new npm dependencies.
- Duration range 0–23 h, 0–59 min, 1-minute steps. Max picker value = 86,340 s (23h 59m).
- Wheel: row height **44px**, **5** visible rows, **minutes loop**, hours do not loop.
- Arrows: **wrap** at the ends (23→0 h, 59→0 m and back). Hold to repeat: **400ms** delay, then every **70ms**. ↑/↓ step 1; PageUp/PageDown step **15 min** or **1 h**. No typing into the values.
- Wheel vs arrows chosen by `matchMedia('(pointer: coarse)')`, updated live on its `change` event.
- The date field is the **start date**. An end on the next day shows the translated "+1 day" label.
- A typed end earlier than or equal to the start → `entryModal.errorEndAfterStart`. It is never read as the next day.
- Save checks unchanged: end > start, start ≤ now, end ≤ now, using the existing keys `errorEndAfterStart`, `errorStartFuture`, `errorEndFuture`.
- Every new UI string goes in both `en` and `es` in `src/lib/i18n/translations.ts`.
- `saveManualSession` and the database are not changed.
- Test runs: run only the files named in each task. `src/app/(auth)/__tests__/auth.test.ts` and `src/app/actions/__tests__/timers.test.ts` already fail on `main` and are out of scope.

## Review Focus

1. **Tabbing through an untouched time field.** `TimeInput` calls `onChange` on every blur, even with no change (`handleMinutesBlur`). Re-entering the current HH:MM must not drop seconds or make the session "changed". Tested in Task 1 (`setStartTime`/`setEndTime` with the current value return the same object).
2. **The picker emitting on mount or settle.** A wheel that reports its starting position as a change would round 1:23:47 to 1:23:00 and break the "unchanged" shortcut. Tested in Task 2 (`shouldEmit`) and checked by hand in Task 5.
3. **Clearing a time field.** `TimeInput` emits `''` when both parts are erased. Saving must be blocked, not done silently with the previous value. Handled in Tasks 4/5 and checked by hand.
4. **Daylight-saving days.** Moving the start across a DST change must keep the real duration. Tested in Task 1 with `TZ=Europe/Madrid` on 2026-03-29.
5. **Typing an end while the session is +1 day.** The end goes back onto the start date and errors if it's not after the start. Tested in Task 1.

---

### Task 0: Branch

- [ ] **Step 1:** `git switch -c feature/duration-picker` (from `main`, which already holds the design doc and this plan).

---

### Task 1: Session time model

**Files:**
- Create: `src/lib/utils/sessionTimes.ts`
- Test: `src/lib/utils/__tests__/sessionTimes.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface SessionTimes { readonly start: Date; readonly end: Date }
  export type DurationMode = 'new' | 'edit'
  export type SessionTimesError = 'endAfterStart' | 'startFuture' | 'endFuture'

  export function initNew(now: Date): SessionTimes            // end = now with seconds/ms zeroed; start = end
  export function initEdit(startIso: string, endIso: string): SessionTimes  // exact, seconds kept
  export function durationSeconds(t: SessionTimes): number    // Math.floor((end - start) / 1000)
  export function dateValue(t: SessionTimes): string          // local YYYY-MM-DD of start
  export function startTimeValue(t: SessionTimes): string     // local "HH:MM" (24h)
  export function endTimeValue(t: SessionTimes): string       // local "HH:MM" (24h)
  export function endDayOffset(t: SessionTimes): number       // local calendar days from start date to end date
  export function setDuration(t: SessionTimes, seconds: number, mode: DurationMode): SessionTimes
  export function setStartTime(t: SessionTimes, hhmm: string): SessionTimes
  export function setEndTime(t: SessionTimes, hhmm: string): SessionTimes
  export function setDate(t: SessionTimes, yyyyMmDd: string): SessionTimes
  export function isUnchanged(t: SessionTimes, original: SessionTimes): boolean  // same ms for start and end
  export function validate(t: SessionTimes, now: Date): SessionTimesError | null
  ```

Rules (from the spec):
- `setDuration`: `'new'` → start = end − seconds. `'edit'` → end = start + seconds.
- `setStartTime`: new start = start's local date at HH:MM:00; end = new start + previous duration in ms (keeps the duration, so the end may land on the next day).
- `setEndTime`: end = start's local date at HH:MM:00 (never the next day; may end up ≤ start).
- `setDate`: start = new date at start's local h:m:s; end = new start + previous duration in ms.
- `setStartTime` / `setEndTime` return **the same object** (`===`) when `hhmm` is not `/^\d{2}:\d{2}$/`, or equals the current `startTimeValue` / `endTimeValue`. `setDate` does the same for an invalid date or the current one.
- `endDayOffset`: compare `new Date(y, m, d)` of both local dates, `Math.round(diffMs / 86_400_000)`.
- `validate` order: `end <= start` → `'endAfterStart'`; `start > now` → `'startFuture'`; `end > now` → `'endFuture'`; else `null`.

- [ ] **Step 1: Write the failing tests.** Build every date with the local constructor `new Date(y, m, d, h, mi, s)`, so the tests don't depend on the time zone (except the DST case). Use a helper `const at = (d: number, h: number, mi: number, s = 0, month = 11, year = 2026) => new Date(year, month, d, h, mi, s)`.

  ```ts
  describe('initNew', () => {
    it('zeroes seconds and sets start = end', () => {
      const t = initNew(at(26, 14, 32, 45))
      expect(t.end).toEqual(at(26, 14, 32))
      expect(t.start).toEqual(t.end)
      expect(durationSeconds(t)).toBe(0)
    })
  })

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
    const iso = (d: Date) => d.toISOString()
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

  describe('setStartTime', () => {
    it('keeps the exact duration', () => {
      const t = setStartTime(initEdit(at(26, 10, 0).toISOString(), at(26, 11, 23, 47).toISOString()), '09:00')
      expect(t.end).toEqual(at(26, 10, 23, 47))
      expect(durationSeconds(t)).toBe(5027)
    })
    it('can push the end to the next day', () => {
      const t = setStartTime(initEdit(at(26, 22, 0).toISOString(), at(26, 23, 0).toISOString()), '23:30')
      expect(endTimeValue(t)).toBe('00:30')
      expect(endDayOffset(t)).toBe(1)
    })
    it('returns the same object for the current value or bad input', () => {
      const t = initEdit(at(26, 10, 0, 30).toISOString(), at(26, 11, 0, 15).toISOString())
      expect(setStartTime(t, '10:00')).toBe(t)
      expect(setStartTime(t, '')).toBe(t)
      expect(isUnchanged(setStartTime(t, '10:00'), t)).toBe(true)
    })
  })

  describe('setEndTime', () => {
    it('updates the duration', () => {
      const t = setEndTime(initEdit(at(26, 10, 0).toISOString(), at(26, 11, 0).toISOString()), '12:15')
      expect(durationSeconds(t)).toBe(8100)
    })
    it('an end before the start is an error, never next day', () => {
      const t = setEndTime(initEdit(at(26, 22, 0).toISOString(), at(26, 23, 0).toISOString()), '01:00')
      expect(endDayOffset(t)).toBe(0)
      expect(validate(t, at(27, 12, 0))).toBe('endAfterStart')
    })
    it('brings a +1 day end back onto the start date', () => {
      const t0 = setDuration(initEdit(at(26, 22, 0).toISOString(), at(26, 23, 0).toISOString()), 3 * 3600, 'edit')
      const t = setEndTime(t0, '23:00')
      expect(endDayOffset(t)).toBe(0)
      expect(durationSeconds(t)).toBe(3600)
    })
    it('returns the same object for the current value', () => {
      const t = initEdit(at(26, 10, 0).toISOString(), at(26, 11, 0, 15).toISOString())
      expect(setEndTime(t, '11:00')).toBe(t)
    })
  })

  describe('setDate', () => {
    it('moves the whole session and keeps +1 day', () => {
      const t0 = setDuration(initEdit(at(26, 22, 0).toISOString(), at(26, 23, 0).toISOString()), 3 * 3600, 'edit')
      const t = setDate(t0, '2026-12-20')
      expect(dateValue(t)).toBe('2026-12-20')
      expect(startTimeValue(t)).toBe('22:00')
      expect(endTimeValue(t)).toBe('01:00')
      expect(endDayOffset(t)).toBe(1)
    })
  })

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

  describe('DST (Europe/Madrid, 2026-03-29)', () => {
    // Set process.env.TZ = 'Europe/Madrid' in beforeAll and restore it in afterAll.
    it('setStartTime keeps the real duration across the change', () => {
      const t0 = { start: new Date('2026-03-29T00:30:00+01:00'), end: new Date('2026-03-29T01:30:00+01:00') }
      const t = setStartTime(t0, '01:30')            // clocks jump 02:00 → 03:00
      expect(durationSeconds(t)).toBe(3600)
      expect(endTimeValue(t)).toBe('03:30')
    })
  })
  ```

- [ ] **Step 2:** Run `npx vitest run src/lib/utils/__tests__/sessionTimes.test.ts`. Expected: FAIL, cannot resolve `../sessionTimes`.
- [ ] **Step 3:** Implement the module to the interface and rules above, using local-time getters/constructors only (no date library).
- [ ] **Step 4:** Run the same command. Expected: all pass. If the DST test can't switch TZ at runtime on this Node version, run that file with `TZ=Europe/Madrid npx vitest run …` and note it in the test.
- [ ] **Step 5:** Commit `src/lib/utils/sessionTimes.ts` and its test: `feat: add session time model linking start, end and duration`.

---

### Task 2: Picker math

**Files:**
- Create: `src/lib/utils/durationPickerMath.ts`
- Test: `src/lib/utils/__tests__/durationPickerMath.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export const MAX_HOURS = 23
  export const MAX_MINUTES = 59
  export const LOOP_COPIES = 9
  export function splitDuration(seconds: number): { hours: number; minutes: number }  // floor, clamped to 23h59m
  export function joinDuration(hours: number, minutes: number): number                 // seconds
  export function stepWrap(value: number, delta: number, max: number): number          // wraps in 0..max
  export function loopIndexToValue(index: number, size: number): number                // ((i % s) + s) % s
  export function recentreIndex(index: number, size: number, copies: number): number   // same value, middle copy
  export function shouldEmit(currentSeconds: number, hours: number, minutes: number): boolean
  ```

- [ ] **Step 1: Write the failing tests.**
  ```ts
  expect(splitDuration(5027)).toEqual({ hours: 1, minutes: 23 })
  expect(splitDuration(0)).toEqual({ hours: 0, minutes: 0 })
  expect(splitDuration(90_000)).toEqual({ hours: 23, minutes: 59 })
  expect(joinDuration(1, 23)).toBe(4980)
  expect(stepWrap(23, 1, 23)).toBe(0)
  expect(stepWrap(0, -1, 59)).toBe(59)
  expect(stepWrap(10, 15, 59)).toBe(25)
  expect(stepWrap(50, 15, 59)).toBe(5)
  expect(loopIndexToValue(125, 60)).toBe(5)
  expect(loopIndexToValue(-1, 60)).toBe(59)
  expect(recentreIndex(65, 60, 9)).toBe(245)   // floor(9/2) * 60 + 5
  expect(recentreIndex(245, 60, 9)).toBe(245)
  expect(shouldEmit(5027, 1, 23)).toBe(false)  // 1:23:47 shown as 1h 23m is not a change
  expect(shouldEmit(5027, 1, 24)).toBe(true)
  ```
- [ ] **Step 2:** Run `npx vitest run src/lib/utils/__tests__/durationPickerMath.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3:** Implement. `shouldEmit` compares against `splitDuration(currentSeconds)`.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: add duration picker math helpers`.

---

### Task 3: DurationPicker component and strings

**Files:**
- Create: `src/components/sessions/DurationPicker.tsx` (switch + arrow steppers)
- Create: `src/components/sessions/DurationWheel.tsx` (wheel columns)
- Modify: `src/lib/i18n/translations.ts`

**Interfaces:**
- Consumes: Task 2 helpers.
- Produces:
  ```ts
  // DurationPicker.tsx (default export)
  interface DurationPickerProps {
    seconds: number                       // current duration, may include seconds
    onChange: (seconds: number) => void   // always whole minutes: joinDuration(h, m)
    id?: string
  }
  ```
  New translation keys (en / es):
  | key | en | es |
  |---|---|---|
  | `entryModal.nextDay` | `+1 day` | `+1 día` |
  | `entryModal.hours` | `Hours` | `Horas` |
  | `entryModal.minutes` | `Minutes` | `Minutos` |
  | `entryModal.increase` | `Increase` | `Aumentar` |
  | `entryModal.decrease` | `Decrease` | `Disminuir` |

Behaviour:
- `onChange` is called **only** when `shouldEmit(seconds, h, m)` is true. Never on mount, rebuild, or a programmatic scroll.
- Wheel: carry over from the spike (`/private/tmp/claude-501/s/422420318526/scratchpad/spike/duration-wheel.html`, `makeColumn`): scroll-snap columns, `overscroll-behavior: contain`, top/bottom padding of 2 rows, centre band, fade/scale by distance, settling via `scrollend` with a 120ms debounce fallback, programmatic scrolls with `behavior: 'instant'`, and one mouse-wheel notch = one row when the pointer is fine. Minutes use `LOOP_COPIES` copies and `recentreIndex` on settle. Hours use one copy. When the `seconds` prop changes from outside, scroll to the new value without emitting.
- Arrows: ▲/▼ buttons using `stepWrap`, hold-repeat 400ms/70ms via pointer events, values focusable as `role="spinbutton"` with `aria-valuenow/min/max` and `aria-label` from `t('entryModal.hours' | 'entryModal.minutes')`, buttons labelled `t('entryModal.increase')`/`t('entryModal.decrease')` plus the unit.
- Pointer detection: a small `useCoarsePointer()` hook inside `DurationPicker.tsx` (`matchMedia` + `change` listener). Safe at first render because both modals only render after mount.
- Styling with existing tokens: band `var(--color-surface-container)`, values `var(--color-on-surface)`, arrows `var(--color-primary)`.

- [ ] **Step 1:** Add the five keys to both `en` and `es`.
- [ ] **Step 2:** Implement `DurationWheel.tsx` and `DurationPicker.tsx` as above.
- [ ] **Step 3:** Run `npx tsc --noEmit` and `npm run lint`. Expected: no new errors in these files.
- [ ] **Step 4:** Commit: `feat: add DurationPicker with touch wheel and desktop arrows`.

---

### Task 4: New Entry form

**Files:**
- Modify: `src/components/sessions/ManualEntryModal.tsx`

**Interfaces:**
- Consumes: Task 1 (`initNew`, `setDuration(…, 'new')`, `setStartTime`, `setEndTime`, `setDate`, the value getters, `validate`), Task 3 (`DurationPicker`, `entryModal.nextDay`).
- Produces: unchanged props and `ManualSavePayload` (`HistoryClient.tsx` needs no change).

Changes:
- Replace `dateValue`/`startTimeValue`/`endTimeValue` state and the local `todayLocalDateValue`, `combineDateAndTime`, `formatDuration`, `durationDisplay`, `isValidRange` with `const [times, setTimes] = useState(() => initNew(new Date()))`, plus `startIncomplete` / `endIncomplete` booleans.
- Date input `value={dateValue(times)}`, `onChange` → `setDate`. The `TimeInput`s get `startTimeValue(times)` / `endTimeValue(times)`. A `''` emit sets the matching incomplete flag; any other value clears it and applies `setStartTime` / `setEndTime`.
- Next to the end `TimeInput`, render `t('entryModal.nextDay')` when `endDayOffset(times) === 1`.
- Replace the read-only duration row with a labelled `<DurationPicker seconds={durationSeconds(times)} onChange={s => setTimes(setDuration(times, s, 'new'))} />`.
- Register: disabled when `!selectedTimerId || durationSeconds(times) === 0 || startIncomplete || endIncomplete`. On click: `validate(times, new Date())` maps to the existing error keys; if `null`, `onSave({ timerId, startTime: times.start, endTime: times.end })`.
- Clear `validationError` on every field change, as today.

- [ ] **Step 1:** Make the changes.
- [ ] **Step 2:** Run `npx tsc --noEmit` and `npx vitest run src/lib/utils/__tests__`. Expected: no type errors, all pass.
- [ ] **Step 3:** Manual check in `npm run dev` (History → "+"). Opens with end = now and 0h 0m with Register disabled. 45 min moves the start to now − 45. At a time shortly after midnight (or after setting the clock), 2 h moves the date to yesterday and shows "+1 day". Clearing the start hours and minutes disables Register.
- [ ] **Step 4:** Commit: `feat: duration picker in new entry form`.

---

### Task 5: Edit Entry form

**Files:**
- Modify: `src/components/sessions/EditEntryModal.tsx`

**Interfaces:**
- Consumes: Task 1 (`initEdit`, `setDuration(…, 'edit')`, setters, getters, `validate`, `isUnchanged`), Task 3.
- Produces: unchanged props and `SavePayload`.

Changes:
- Same state swap as Task 4, with `const original = useMemo(() => initEdit(session.start_time, session.end_time), [session])` and `useState(original)`. Remove `toLocalDateValue`, `toLocalTimeValue`, `combineDateAndTime`, `formatDuration`.
- Duration picker uses mode `'edit'`. "+1 day" label as in Task 4.
- Save: if `selectedTimerId === session.timer_id && isUnchanged(times, original)` → `onClose()` without calling `onSave`. Otherwise validate as in Task 4 and `onSave`. Save is disabled while either time is incomplete. It is **not** disabled at 0 duration (the validation error shows instead, as in the spec).
- Delete flow unchanged.

- [ ] **Step 1:** Make the changes.
- [ ] **Step 2:** Run `npx tsc --noEmit` and `npx vitest run src/lib/utils/__tests__`. Expected: clean, all pass.
- [ ] **Step 3:** Manual check. Open an automatic session, tab through every field without changing anything, then Save. In Supabase or the History row, `source` stays `automatic` and the duration is unchanged to the second. Turn the wheel past midnight to see "+1 day". Type an end before the start to see the error. Change only the timer, save, and check the exact seconds are kept.
- [ ] **Step 4:** Commit: `feat: duration picker in edit entry form`.

---

### Task 6: Final verification

- [ ] **Step 1:** `npx vitest run src/lib/utils/__tests__ src/components/sessions/__tests__`. Expected: all pass. (Running the full `npm test` still shows the two failures already on `main`, named in Global Constraints.)
- [ ] **Step 2:** `npm run build`. Expected: succeeds.
- [ ] **Step 3:** Phone check over the LAN (`npm run dev -- -H 0.0.0.0`, open `http://<mac-ip>:3000`). The wheel feels like the spike, the modal doesn't scroll while spinning, the 12h setting still formats start/end, and the arrows wrap on desktop.
- [ ] **Step 4:** Stop the spike server (port 8765) if it's still running.
