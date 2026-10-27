import { useEffect, useReducer } from 'react'
import { draftReducer, emptyDraft, restoreDraft } from '@laya/contracts'
import type { Draft } from '@laya/contracts'

const STORAGE_KEY = 'laya.ask.draft.v1'

// Storage can be missing or throw (private windows, blocked site data): the editor still works,
// it just starts empty next time.
const load = (): Draft => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const restored = raw ? restoreDraft(JSON.parse(raw)) : null
    if (restored) return restored
  } catch {
    // fall through to a fresh draft
  }
  return emptyDraft()
}

/** The question editor's draft, kept in this browser so a reload does not lose it. */
export function useAskDraft() {
  const [draft, dispatch] = useReducer(draftReducer, undefined, load)

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(draft))
    } catch {
      // not persisted; nothing else depends on it
    }
  }, [draft])

  return [draft, dispatch] as const
}
