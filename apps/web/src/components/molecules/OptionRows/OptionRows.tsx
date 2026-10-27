import { memo } from 'react'
import type { Dispatch } from 'react'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import TextField from '@mui/material/TextField'
import AddIcon from '@mui/icons-material/Add'
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward'
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward'
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined'
import { MAX_CHOICE_OPTIONS, MAX_SCORE_LEVELS } from '@laya/contracts'
import type { DraftAction, DraftOption } from '@laya/contracts'

import { Controls, Fields, Footer, Row, Rows } from './OptionRows.style'

export interface OptionRowsProps {
  questionKey: string
  kind: 'choice' | 'score'
  options: DraftOption[]
  dispatch: Dispatch<DraftAction>
}

const COPY = {
  choice: {
    name: 'Opção',
    meaning: 'O que ela significa',
    add: 'Adicionar opção',
    hint: 'A ordem não importa.',
    max: MAX_CHOICE_OPTIONS,
  },
  score: {
    name: 'Nível',
    meaning: 'O que ele significa',
    add: 'Adicionar nível',
    hint: 'Do mais baixo ao mais alto. Enviado como "nível: significado".',
    max: MAX_SCORE_LEVELS,
  },
} as const

/** The criteria of a choice (options) or a score (ordered levels). */
const OptionRows = memo(function OptionRows({
  questionKey,
  kind,
  options,
  dispatch,
}: OptionRowsProps) {
  const copy = COPY[kind]
  const ordered = kind === 'score'

  return (
    <div>
      <Rows>
        {options.map((o, i) => (
          <Row key={o.key}>
            <Fields>
              <TextField
                size="small"
                label={ordered ? `${copy.name} ${i}` : copy.name}
                value={o.label}
                onChange={(e) =>
                  dispatch({
                    type: 'updateOption',
                    key: questionKey,
                    optionKey: o.key,
                    patch: { label: e.target.value },
                  })
                }
                slotProps={{ htmlInput: { spellCheck: false } }}
              />
              <TextField
                size="small"
                label={copy.meaning}
                value={o.meaning}
                multiline
                maxRows={4}
                onChange={(e) =>
                  dispatch({
                    type: 'updateOption',
                    key: questionKey,
                    optionKey: o.key,
                    patch: { meaning: e.target.value },
                  })
                }
              />
            </Fields>
            <Controls>
              {ordered && (
                <>
                  <IconButton
                    size="small"
                    aria-label={`Subir ${copy.name.toLowerCase()} ${i}`}
                    disabled={i === 0}
                    onClick={() =>
                      dispatch({
                        type: 'moveOption',
                        key: questionKey,
                        optionKey: o.key,
                        by: -1,
                      })
                    }
                  >
                    <ArrowUpwardIcon fontSize="small" />
                  </IconButton>
                  <IconButton
                    size="small"
                    aria-label={`Descer ${copy.name.toLowerCase()} ${i}`}
                    disabled={i === options.length - 1}
                    onClick={() =>
                      dispatch({
                        type: 'moveOption',
                        key: questionKey,
                        optionKey: o.key,
                        by: 1,
                      })
                    }
                  >
                    <ArrowDownwardIcon fontSize="small" />
                  </IconButton>
                </>
              )}
              <IconButton
                size="small"
                aria-label={`Remover ${copy.name.toLowerCase()} ${o.label || i + 1}`}
                onClick={() =>
                  dispatch({
                    type: 'removeOption',
                    key: questionKey,
                    optionKey: o.key,
                  })
                }
              >
                <DeleteOutlinedIcon fontSize="small" />
              </IconButton>
            </Controls>
          </Row>
        ))}
      </Rows>
      <Footer>
        <span>{copy.hint}</span>
        <Button
          size="small"
          startIcon={<AddIcon />}
          disabled={options.length >= copy.max}
          onClick={() => dispatch({ type: 'addOption', key: questionKey })}
        >
          {copy.add}
        </Button>
      </Footer>
    </div>
  )
})

export default OptionRows
