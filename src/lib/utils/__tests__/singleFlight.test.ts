import { describe, it, expect, vi } from 'vitest'
import { singleFlight } from '../singleFlight'

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('singleFlight', () => {
  it('ignores a second call made while the first is still in flight (double tap)', async () => {
    const pending = deferred<string>()
    const fn = vi.fn<(x: string) => Promise<string>>(() => pending.promise)
    const guarded = singleFlight(fn)

    const first = guarded('a')
    const second = guarded('a')

    expect(fn).toHaveBeenCalledTimes(1)
    expect(await second).toBeUndefined()

    pending.resolve('done')
    expect(await first).toBe('done')
  })

  it('allows a new call once the previous one has finished', async () => {
    const fn = vi.fn(async (x: number) => x * 2)
    const guarded = singleFlight(fn)

    expect(await guarded(1)).toBe(2)
    expect(await guarded(2)).toBe(4)
    expect(fn).toHaveBeenCalledTimes(2)
  })

  it('releases the lock when the call fails, so the user can retry', async () => {
    const fn = vi
      .fn<(x: number) => Promise<number>>()
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce(7)
    const guarded = singleFlight(fn)

    await expect(guarded(1)).rejects.toThrow('network')
    expect(await guarded(1)).toBe(7)
    expect(fn).toHaveBeenCalledTimes(2)
  })
})
