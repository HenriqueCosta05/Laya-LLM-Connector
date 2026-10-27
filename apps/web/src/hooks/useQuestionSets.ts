import { useEffect, useState } from 'react'
import type { QuestionSetList } from '@laya/contracts'

import { portal } from '#/global/portal'

/** The schemas/*.json question sets, loaded once; empty while loading or if the portal fails. */
export function useQuestionSets(): QuestionSetList {
  const [sets, setSets] = useState<QuestionSetList>([])

  useEffect(() => {
    const controller = new AbortController()
    portal
      .questionSets(controller.signal)
      .then(setSets)
      .catch(() => {
        // presets are a convenience: without them the editor still works from scratch
      })
    return () => controller.abort()
  }, [])

  return sets
}
