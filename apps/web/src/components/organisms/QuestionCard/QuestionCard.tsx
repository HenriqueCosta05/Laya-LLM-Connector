import { memo } from 'react'
import type { Dispatch } from 'react'
import IconButton from '@mui/material/IconButton'
import MenuItem from '@mui/material/MenuItem'
import TextField from '@mui/material/TextField'
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined'
import {
  QUESTION_TYPES,
  QUESTION_TYPE_HELP,
  QUESTION_TYPE_LABEL,
} from '@laya/contracts'
import type {
  DraftAction,
  DraftQuestion,
  QuestionPatch,
  QuestionType,
} from '@laya/contracts'

import NoulFields from '#/components/molecules/NoulFields/NoulFields'
import OptionRows from '#/components/molecules/OptionRows/OptionRows'
import { Card, Head, Issues, TypeAndThreshold } from './QuestionCard.style'

export interface QuestionCardProps {
  question: DraftQuestion
  /** Why this question cannot be sent yet; shown only once the user tried to send. */
  issues: string[]
  dispatch: Dispatch<DraftAction>
}

/** One typed question: id, type, the question itself, its criteria and its confidence threshold. */
const QuestionCard = memo(function QuestionCard({
  question: q,
  issues,
  dispatch,
}: QuestionCardProps) {
  const update = (patch: QuestionPatch) =>
    dispatch({ type: 'updateQuestion', key: q.key, patch })

  return (
    <Card
      invalid={issues.length > 0}
      aria-label={`Pergunta ${q.id || 'sem identificador'}`}
    >
      <Head>
        <TextField
          size="small"
          label="Identificador"
          value={q.id}
          onChange={(e) => update({ id: e.target.value })}
          slotProps={{ htmlInput: { spellCheck: false } }}
          sx={{
            '& input': { fontFamily: (t) => t.typography.code.fontFamily },
          }}
        />
        <TypeAndThreshold>
          <TextField
            select
            size="small"
            label="Tipo"
            value={q.type}
            onChange={(e) =>
              dispatch({
                type: 'changeType',
                key: q.key,
                questionType: e.target.value as QuestionType,
              })
            }
          >
            {QUESTION_TYPES.map((t) => (
              <MenuItem key={t} value={t}>
                {QUESTION_TYPE_LABEL[t]}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            size="small"
            type="number"
            label="Limiar"
            value={q.threshold}
            onChange={(e) => update({ threshold: Number(e.target.value) })}
            slotProps={{ htmlInput: { min: 0, max: 1, step: 0.05 } }}
            title="Respostas abaixo desta confiança são marcadas para conferir"
          />
        </TypeAndThreshold>
        <IconButton
          aria-label={`Remover pergunta ${q.id}`}
          onClick={() => dispatch({ type: 'removeQuestion', key: q.key })}
          sx={{ mt: 0.25 }}
        >
          <DeleteOutlinedIcon />
        </IconButton>
      </Head>
      <TextField
        size="small"
        multiline
        minRows={2}
        label="Pergunta"
        placeholder={QUESTION_TYPE_HELP[q.type]}
        value={q.instructions}
        onChange={(e) => update({ instructions: e.target.value })}
        helperText={QUESTION_TYPE_HELP[q.type]}
      />
      {q.type === 'noul' ? (
        <NoulFields
          questionKey={q.key}
          falseText={q.noulFalse}
          trueText={q.noulTrue}
          dispatch={dispatch}
        />
      ) : (
        <OptionRows
          questionKey={q.key}
          kind={q.type}
          options={q.options}
          dispatch={dispatch}
        />
      )}
      {issues.length > 0 && (
        <Issues>
          {issues.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </Issues>
      )}
    </Card>
  )
})

export default QuestionCard
