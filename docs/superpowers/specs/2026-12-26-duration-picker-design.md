# Duration picker for manual and edited sessions

Date: 2026-12-26
Status: awaiting approval

## Intent

Logging forgotten time should be quick. Today the New Entry and Edit Entry forms in
History ask for a start and an end clock time, and duration is only a read-only result.
The usual case is "I just did 45 minutes and forgot to press start". That case should
take a duration turn, not two typed clock times.

Duration becomes a field you set directly. Touch devices get a scroll wheel like the
iOS Clock alarm. Mouse/keyboard users get up/down arrows. Both session forms get it.

## Goals

- Set a session's length directly in both session forms.
- On a phone, the picker feels like the native iOS wheel.
- Start, end and duration always stay consistent with one another.
- Editing a session never changes its exact length by accident.

## Non-goals

- The timer forms (New Timer / Edit Timer). They have no time fields.
- Connecting the overlap warning from the MVP spec (Req 7.4). `src/lib/utils/overlap.ts`
  exists but is not called. The user left it out of this work.
- Keeping the picker from reaching "now". A future end still shows an error on save.
- Server or database changes.

## Anti-goals

- A wheel that feels like a web imitation on iPhone (laggy, no momentum, visible jumps).
- Opening and saving an untouched session changes its length or its source.
- A typo silently becomes a long session. That is why a typed end earlier than the
  start is an error, and is never read as the next day.

## Constraints

- Next.js 14 / React 18. The app has no UI dependencies beyond Font Awesome, and this
  work adds none.
- Vitest runs in the `node` environment. Logic that needs tests must be pure functions.
- The server action `saveManualSession` (`src/app/actions/sessions.ts`) accepts any
  `start < end <= now` and works out `duration_seconds` itself. The forms keep sending
  start and end as UTC ISO strings.
- Time fields follow the user's 12h/24h setting (`useTimeFormat`). The duration picker
  is always hours + minutes.
- Two languages, `en` and `es` (`src/lib/i18n/translations.ts`).

## Behaviour

### Fields

Both forms keep the timer grid, date, start time and end time. The read-only duration
row is replaced by the duration picker. The date field is the **start date**.

### New Entry form

- Opens with end = now (seconds dropped), duration = 0h 0m, start = end.
- Turning the duration wheel moves the **start** back: start = end − duration. This
  holds even after the user has typed a start (decided: the wheel always moves the
  start in this form).
- When the start falls before midnight, the date field switches to that earlier day.
- Register is disabled while duration is 0h 0m.

### Edit Entry form

- Opens with the session's own start, end and duration, seconds included. The wheel
  shows whole minutes (1:23:47 shows as 1h 23m).
- Turning the duration wheel moves the **end** and keeps the start: end = start + h:m.
- Exact seconds are kept until the user changes a time. Changing only the timer keeps
  the times exact.
- If the timer, start and end all match the original, Save closes the form without
  calling the server. The session stays `automatic`. Any real change saves as `manual`,
  as it does today.

### Rules in both forms

| User changes | Result |
|---|---|
| Start time (typed) | Duration stays the same, the end moves. The end may move onto the next day. |
| End time (typed) | Taken as falling on the start date. Duration = end − start. If end ≤ start, show `errorEndAfterStart` and clear any +1 day. |
| Date | The whole session moves by the same number of days. |
| Duration (wheel or arrows) | New: the start moves. Edit: the end moves. |

- An end on the day after the start shows a "+1 day" label next to the end field. Only
  the duration control (or a typed start, through "keep duration") can cause this. A
  typed end never does.
- Duration range: 0–23 h and 0–59 min, in 1-minute steps.
- Save checks stay as they are: end > start, start ≤ now, end ≤ now.

### Duration picker

Picked by input type through `matchMedia('(pointer: coarse)')`, and updated live if it
changes:

- **Wheel (touch).** Two columns, hours and minutes, using native CSS scroll-snap.
  Settings chosen after the spike:
  - row height 44px, 5 visible rows, centre selection band, rows fade and shrink with
    distance from the centre
  - **minutes loop** (59 → 0 scrolls on). Hours do not loop (0–23 with hard ends).
  - the value updates live while spinning
- **Arrows (mouse).** Two steppers, ▲ value ▼, for hours and minutes.
  - **Wrap at the ends**: 23 → 0 h, 59 → 0 m, and back the other way.
  - Holding a button repeats (400ms delay, then every 70ms).
  - ↑/↓ keys step when a value has focus. PageUp/PageDown step 15 minutes or 1 hour.
  - Values cannot be typed into *(my call: arrows plus keys cover it, and typing would
    copy `TimeInput`'s complexity)*.
- Accessibility: each column/stepper is `role="spinbutton"` with
  `aria-valuenow/min/max` and a translated label.

## Approaches

| | Approach | Trade-off | Decision |
|---|---|---|---|
| A | Native scroll-snap columns; looping by repeating the minute list and silently jumping back to the middle copy once scrolling settles | Feels native because the browser supplies the momentum; little code; the looping jump is the one risk | **Chosen.** Spike tried on a phone: "feels good", no visible jump. |
| B | Custom pointer-drag with our own physics | Full control and true looping, but the most code and tuning | Fallback if A fails on some device |
| C | A picker library (e.g. `react-mobile-picker`) | Fastest to start, but adds the app's first UI dependency | Rejected |

## What the spike taught

The spike was a standalone throwaway HTML page, tried on the user's phone and desktop.

- Snapping and momentum through scroll-snap feel right on the phone.
- Preferred settings: 44px rows, 5 visible rows, minutes loop, hours don't, arrows wrap.
- Recentring onto the middle copy (9 copies of 0–59) was not noticeable.
- Points to carry over: `overscroll-behavior: contain` on each column so the modal
  doesn't scroll along; scroll the column with `behavior: 'instant'` when setting a
  value from code; on desktop in forced wheel mode, one mouse-wheel notch = one row.

## Shape of the build

- **Pure time model**, e.g. `src/lib/utils/sessionTimes.ts`. It holds the start and end
  `Date`s (seconds included) and works out the date, start/end field values, duration
  and day offset. Its transitions are `setDuration(seconds, mode: 'new' | 'edit')`,
  `setStartTime`, `setEndTime`, `setDate`, `isUnchanged(original)` and `validate(now)`.
  Unit tests go in `src/lib/utils/__tests__/sessionTimes.test.ts`.
- **`src/components/sessions/DurationPicker.tsx`**: a controlled `{ seconds, onChange }`
  component with the wheel and arrow variants inside. Both modals only render after
  mount (their `mounted` guard), so `matchMedia` is safe at the first render.
- **`ManualEntryModal.tsx` and `EditEntryModal.tsx`**: replace their local
  `combineDateAndTime`/duration logic with the model, render the picker and the
  "+1 day" label, and add the unchanged-save short-cut in edit.
- **i18n**: new keys for "+1 day" and the picker's hours/minutes labels, in `en` and `es`.

## Left to the builder

- Exact internal shape of the model's state and helper names.
- Styling details beyond those above, using the existing tokens
  (`--color-surface-container`, `--color-primary`, …).
- Whether `TimeInput` needs a small change so the start field updates when the wheel
  moves it. It syncs from `value` only while the user isn't typing, which should be
  enough.

## Verification

- `npm test`: model tests cover the new-form wheel crossing midnight (date moves back),
  the edit-form wheel pushing the end to +1 day, a typed start keeping the duration, a
  typed end before the start giving an error, seconds kept, unchanged detection, and
  the date shift moving both times.
- `npm run build` passes.
- Manual, in `npm run dev` on a phone (LAN) and desktop: log 45 min now; log 2 h at
  00:30; push an edit session's duration past midnight; open and save an automatic
  session without changes (still automatic, length unchanged); arrows wrap; the
  12h setting still works for start/end.
