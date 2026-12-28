/**
 * Wraps an async function so that only one call can be in flight at a time.
 * Calls made while a previous one is still pending are ignored (resolve to
 * undefined) instead of running a second time.
 *
 * Used to stop a double tap on a submit button from sending the same insert
 * twice. The flag lives in this closure and is set synchronously, so it also
 * blocks a second tap that lands before React has re-rendered with a
 * disabled button (React state would still read "not saving" at that point).
 */
export function singleFlight<Args extends unknown[], R>(
  fn: (...args: Args) => Promise<R>
): (...args: Args) => Promise<R | undefined> {
  let inFlight = false
  return async (...args: Args) => {
    if (inFlight) return undefined
    inFlight = true
    try {
      return await fn(...args)
    } finally {
      inFlight = false
    }
  }
}
