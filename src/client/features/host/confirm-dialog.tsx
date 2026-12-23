import { useState } from 'react'
import type { Reply } from '@shared/protocol'
import { FieldError } from '@/components/field-error'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'

interface ConfirmDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  confirm: string
  cancel: string
  action: () => Promise<Reply>
  onDone?: () => void
}

export function ConfirmDialog({ action, onDone, confirm, cancel, ...dialog }: ConfirmDialogProps) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <Dialog
      {...dialog}
      onOpenChange={(open) => {
        setError(null)
        dialog.onOpenChange(open)
      }}
    >
      {error && <FieldError message={error} className="mb-3 text-destructive" />}
      <div className="mt-2 flex flex-wrap justify-end gap-3">
        <Button variant="outline" onClick={() => dialog.onOpenChange(false)}>
          {cancel}
        </Button>
        <Button
          variant="destructive"
          loading={busy}
          onClick={async () => {
            setBusy(true)
            const reply = await action()
            setBusy(false)
            if (!reply.ok) return setError(reply.message)
            dialog.onOpenChange(false)
            onDone?.()
          }}
        >
          {confirm}
        </Button>
      </div>
    </Dialog>
  )
}
