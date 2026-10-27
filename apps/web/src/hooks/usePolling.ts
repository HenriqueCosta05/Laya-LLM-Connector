import { useEffect, useRef, useState } from 'react'

export interface Polled<T> {
  data: T | null
  error: Error | null
  /** When `data` was last refreshed. */
  updatedAt: Date | null
}

/**
 * Calls `load` now and every `intervalMs`, pausing while the tab is hidden.
 * A failed refresh keeps the last good data and reports the error beside it.
 */
export function usePolling<T>(
  load: (signal: AbortSignal) => Promise<T>,
  intervalMs: number,
): Polled<T> {
  const [state, setState] = useState<Polled<T>>({
    data: null,
    error: null,
    updatedAt: null,
  })
  const loadRef = useRef(load)
  loadRef.current = load

  useEffect(() => {
    let controller: AbortController | null = null
    let timer: ReturnType<typeof setTimeout> | undefined

    const tick = async () => {
      controller?.abort()
      controller = new AbortController()
      const { signal } = controller
      try {
        const data = await loadRef.current(signal)
        if (!signal.aborted) {
          setState({ data, error: null, updatedAt: new Date() })
        }
      } catch (err) {
        if (!signal.aborted) {
          const error = err instanceof Error ? err : new Error(String(err))
          setState((prev) => ({ ...prev, error }))
        }
      }
      if (!signal.aborted && document.visibilityState === 'visible') {
        timer = setTimeout(tick, intervalMs)
      }
    }

    const onVisibility = () => {
      clearTimeout(timer)
      if (document.visibilityState === 'visible') void tick()
    }

    void tick()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      clearTimeout(timer)
      controller?.abort()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [intervalMs])

  return state
}
