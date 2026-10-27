import { memo, useState } from 'react'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogContentText from '@mui/material/DialogContentText'
import DialogTitle from '@mui/material/DialogTitle'
import TextField from '@mui/material/TextField'
import { importRequest } from '@laya/contracts'
import type { Draft } from '@laya/contracts'

export interface ImportDialogProps {
  open: boolean
  onClose: () => void
  onImport: (draft: Draft) => void
}

/** Paste a request as JSON ({ state, questions } with optional thresholds and model) to edit it here. */
const ImportDialog = memo(function ImportDialog({
  open,
  onClose,
  onImport,
}: ImportDialogProps) {
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)

  const close = () => {
    setError(null)
    onClose()
  }

  const submit = () => {
    const result = importRequest(text)
    if ('error' in result) {
      setError(result.error)
      return
    }
    setText('')
    setError(null)
    onImport(result.draft)
  }

  return (
    <Dialog open={open} onClose={close} fullWidth maxWidth="md">
      <DialogTitle>Importar pedido em JSON</DialogTitle>
      <DialogContent>
        <DialogContentText variant="body2" sx={{ mb: 2 }}>
          Cole um objeto com <code>state</code> e <code>questions</code> (o
          corpo de <code>/v1/systemone</code>). O campo <code>model</code> é
          ignorado: o portal usa o checkpoint configurado. Substitui o rascunho
          atual.
        </DialogContentText>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}
        <TextField
          autoFocus
          fullWidth
          multiline
          minRows={12}
          maxRows={24}
          label="JSON"
          value={text}
          onChange={(e) => setText(e.target.value)}
          slotProps={{ htmlInput: { spellCheck: false } }}
          sx={{
            '& textarea': { fontFamily: (t) => t.typography.code.fontFamily },
          }}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={close}>Cancelar</Button>
        <Button variant="contained" onClick={submit} disabled={!text.trim()}>
          Importar
        </Button>
      </DialogActions>
    </Dialog>
  )
})

export default ImportDialog
