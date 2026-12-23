import { Check, Copy, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // L'API moderne exige HTTPS ; sur un réseau local en HTTP on passe par une sélection.
    const area = document.createElement('textarea')
    area.value = text
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.append(area)
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    return ok
  }
}

export function CopyButton({ value, label, done }: { value: string; label: string; done: string }) {
  const [state, setState] = useState<'idle' | 'done' | 'failed'>('idle')
  useEffect(() => {
    if (state === 'idle') return
    const timer = setTimeout(() => setState('idle'), 1800)
    return () => clearTimeout(timer)
  }, [state])
  const Icon = state === 'done' ? Check : state === 'failed' ? X : Copy
  const texts = { idle: label, done, failed: 'Copie refusée' }
  return (
    <Button variant="field-outline" onClick={async () => setState((await copy(value)) ? 'done' : 'failed')}>
      <Icon aria-hidden />
      {/* Les libellés sont superposés pour que la largeur du bouton reste fixe. */}
      <span className="grid text-left">
        {(['idle', 'done', 'failed'] as const).map((key) => (
          <span key={key} className={`col-start-1 row-start-1 ${key === state ? '' : 'invisible'}`} aria-hidden={key !== state}>
            {texts[key]}
          </span>
        ))}
      </span>
      <span role="status" className="sr-only">
        {state === 'idle' ? '' : texts[state]}
      </span>
    </Button>
  )
}
