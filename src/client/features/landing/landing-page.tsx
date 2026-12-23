import { useState, type FormEvent } from 'react'
import { Header } from '@/components/header'
import { FieldError } from '@/components/field-error'
import { Button } from '@/components/ui/button'
import { codeGroups } from '@/lib/format'
import { useTitle } from '@/lib/hooks'
import { navigate } from '@/lib/router'
import { hostTicket } from '@/lib/storage'
import { request } from '@/net/connection'
import { CodeInput } from './code-input'

export function LandingPage() {
  useTitle('Toccata, la course de frappe en direct')
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [checking, setChecking] = useState(false)
  const [hosting] = useState(() => hostTicket.get()?.code)

  async function check(value: string) {
    if (value.length !== 6) return setError('Le code comporte six chiffres.')
    setChecking(true)
    const reply = await request('room:check', { code: value })
    setChecking(false)
    if (reply.ok) navigate(`/j/${value}`)
    else setError(reply.message)
  }

  function change(value: string) {
    setCode(value)
    setError(null)
    // Le sixième chiffre suffit : pas de clic supplémentaire.
    if (value.length === 6 && value !== code) void check(value)
  }

  return (
    <div className="on-field screen-height flex flex-col bg-field text-field-foreground">
      <Header field />
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-4 pb-10 pt-6 sm:px-8 sm:pb-20">
        <h1 className="max-w-[16ch] text-[clamp(2.1rem,5.4vw,4rem)]">Qui tapera ce texte le plus vite ?</h1>
        <form
          className="mt-8 sm:mt-12"
          noValidate
          onSubmit={(e: FormEvent) => {
            e.preventDefault()
            if (!checking) void check(code)
          }}
        >
          <CodeInput value={code} onChange={change} invalid={error !== null} describedBy="code-error" />
          <FieldError id="code-error" message={error} className="mt-3" />
          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Button type="submit" variant="field" size="lg" loading={checking}>
              Rejoindre la partie
            </Button>
            <Button variant="field-outline" size="lg" onClick={() => navigate('/creer')}>
              Créer une partie
            </Button>
            {hosting && (
              <Button variant="field-ghost" size="lg" className="tabular" onClick={() => navigate(`/hote/${hosting}`)}>
                Reprendre ma partie {codeGroups(hosting)}
              </Button>
            )}
          </div>
        </form>
      </main>
    </div>
  )
}
