import { memo } from 'react'
import type { Dispatch } from 'react'
import TextField from '@mui/material/TextField'
import type { DraftAction } from '@laya/contracts'

import { Pair } from './NoulFields.style'

export interface NoulFieldsProps {
  questionKey: string
  falseText: string
  trueText: string
  dispatch: Dispatch<DraftAction>
}

/** Optional meaning of false and true; left empty, Laya reads the question on its own. */
const NoulFields = memo(function NoulFields({
  questionKey,
  falseText,
  trueText,
  dispatch,
}: NoulFieldsProps) {
  return (
    <Pair>
      <TextField
        size="small"
        label="Quando é verdadeiro (opcional)"
        value={trueText}
        onChange={(e) =>
          dispatch({
            type: 'updateQuestion',
            key: questionKey,
            patch: { noulTrue: e.target.value },
          })
        }
      />
      <TextField
        size="small"
        label="Quando é falso (opcional)"
        value={falseText}
        onChange={(e) =>
          dispatch({
            type: 'updateQuestion',
            key: questionKey,
            patch: { noulFalse: e.target.value },
          })
        }
      />
    </Pair>
  )
})

export default NoulFields
