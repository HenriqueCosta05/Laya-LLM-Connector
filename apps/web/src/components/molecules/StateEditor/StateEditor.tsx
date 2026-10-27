import { memo } from 'react'
import TextField from '@mui/material/TextField'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import { MAX_STATE_CHARS, formatInt } from '@laya/contracts'
import type { StateMode } from '@laya/contracts'

import { Hint, Top } from './StateEditor.style'

export interface StateEditorProps {
  mode: StateMode
  text: string
  /** Text mode sends { [stateKey]: text } when set. */
  stateKey: string | null
  /** Why the state cannot be sent, shown under the field. */
  error: string | null
  onModeChange: (mode: StateMode) => void
  onTextChange: (text: string) => void
}

/** What Laya reads: plain text, or JSON (an object, or a list of conversation turns). */
const StateEditor = memo(function StateEditor({
  mode,
  text,
  stateKey,
  error,
  onModeChange,
  onTextChange,
}: StateEditorProps) {
  const hint =
    mode === 'json' ? (
      <>
        Um objeto JSON (como o <code>state</code> do seu pedido) ou uma lista de
        turnos.
      </>
    ) : stateKey ? (
      <>
        Enviado como <code>{`{ "${stateKey}": … }`}</code>, igual ao hook.
      </>
    ) : (
      <>Enviado como texto puro.</>
    )

  return (
    <div>
      <Top>
        <Hint>{hint}</Hint>
        <ToggleButtonGroup
          size="small"
          exclusive
          value={mode}
          onChange={(_, next: StateMode | null) => next && onModeChange(next)}
          aria-label="Formato do state"
        >
          <ToggleButton value="text">Texto</ToggleButton>
          <ToggleButton value="json">JSON</ToggleButton>
        </ToggleButtonGroup>
      </Top>
      <TextField
        fullWidth
        multiline
        minRows={mode === 'json' ? 8 : 4}
        maxRows={24}
        label="State"
        value={text}
        onChange={(e) => onTextChange(e.target.value)}
        error={Boolean(error) && text.trim() !== ''}
        helperText={`${error && text.trim() ? `${error} · ` : ''}${formatInt(text.length)} / ${formatInt(MAX_STATE_CHARS)} caracteres`}
        slotProps={{ htmlInput: { spellCheck: mode === 'text' } }}
        sx={
          mode === 'json'
            ? {
                '& textarea': {
                  fontFamily: (t) => t.typography.code.fontFamily,
                },
              }
            : undefined
        }
      />
    </div>
  )
})

export default StateEditor
