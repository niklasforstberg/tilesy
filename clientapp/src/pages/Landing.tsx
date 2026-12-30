import { useMutation, useQuery } from '@tanstack/react-query'
import { enter, getSetup } from '../api/auth'

// Inloggning. Första gången skapas kontot här.
export default function Landing({ onEnter }: { onEnter: () => void }) {
  const setup = useQuery({ queryKey: ['setup'], queryFn: getSetup })
  const isNew = setup.data?.needed ?? false
  const submit = useMutation({
    mutationFn: (form: FormData) => enter(isNew ? 'register' : 'login', String(form.get('email')), String(form.get('password')), form.get('code')?.toString()),
    onSuccess: onEnter,
  })
  return (
    <form
      className="gate"
      onSubmit={(e) => {
        e.preventDefault()
        submit.mutate(new FormData(e.currentTarget))
      }}
    >
      <h1>Tilesy</h1>
      {isNew && <p>Skapa kontot som äger kartan.</p>}
      <label htmlFor="email">E-post</label>
      <input id="email" name="email" type="email" autoComplete="username" required autoFocus />
      <label htmlFor="password">Lösenord{isNew && ', minst 12 tecken'}</label>
      <input id="password" name="password" type="password" autoComplete={isNew ? 'new-password' : 'current-password'} minLength={isNew ? 12 : undefined} required />
      {isNew && setup.data?.code && (
        <>
          <label htmlFor="code">Startkod från servern</label>
          <input id="code" name="code" autoComplete="off" required />
        </>
      )}
      <button disabled={submit.isPending || setup.isPending}>{isNew ? 'Skapa konto' : 'Logga in'}</button>
      <p role="alert">{(submit.error ?? setup.error)?.message}</p>
    </form>
  )
}
