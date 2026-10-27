import { useCallback, useEffect, useRef, useState } from 'react'
import type { AskRequest, AskResult } from '@laya/contracts'

import { portal } from '#/global/portal'

export type AskState =
  | { status: 'idle' }
  | { status: 'loading'; request: AskRequest }
  | { status: 'done'; request: AskRequest; result: AskResult }
  | { status: 'error'; request: AskRequest; error: Error }

/** Sends one AskRequest at a time; a new send cancels the one in flight. */
export function useAsk() {
  const [state, setState] = useState<AskState>({ status: 'idle' })
  const inFlight = useRef<AbortController | null>(null)

  useEffect(() => () => inFlight.current?.abort(), [])

  const ask = useCallback(async (request: AskRequest) => {
    inFlight.current?.abort()
    const controller = new AbortController()
    inFlight.current = controller
    setState({ status: 'loading', request })
    try {
      const result = await portal.ask(request, controller.signal)
      if (!controller.signal.aborted)
        setState({ status: 'done', request, result })
    } catch (err) {
      if (!controller.signal.aborted) {
        const error = err instanceof Error ? err : new Error(String(err))
        setState({ status: 'error', request, error })
      }
    }
  }, [])

  return [state, ask] as const
}
