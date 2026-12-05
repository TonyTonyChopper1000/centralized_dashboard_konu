/* The front door: email and password checked by Supabase Auth, then a short wake-up sequence before the dashboard.
   The password goes only to Supabase over HTTPS and is never kept in this app's state after the check. */
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ArrowRight, Eye, EyeOff, Lock, Mail } from 'lucide-react'
import { LOGO_SRC } from './shared'
import { signIn } from './session'
import LoginHero from './LoginHero'
import './login.css'

const WAKE = ['Checking your sign-in', 'Waking up the pulse', 'Reading six live sources', 'Lining up what needs attention']
const TEAMS = ['Sales', 'Marketing', 'Finance', 'Tech', 'Data', 'GIS', 'Agents']
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export default function Login({ onEnter }: { onEnter: () => void }) {
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [show, setShow] = useState(false)
  const [err, setErr] = useState<{ email?: string; pw?: string; form?: string }>({})
  const [ok, setOk] = useState(false) // Supabase accepted the email and password
  const [step, setStep] = useState(-1) // -1: the form; 0..n: the wake-up lines
  const emailRef = useRef<HTMLInputElement>(null)
  const pwRef = useRef<HTMLInputElement>(null)

  useEffect(() => emailRef.current?.focus(), [])

  // the wake-up lines tick through, then the door opens; the first line waits for Supabase's answer
  useEffect(() => {
    if (step < 0 || (step === 0 && !ok)) return
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const t = window.setTimeout(
      () => {
        if (step < WAKE.length - 1) setStep(step + 1)
        else onEnter()
      },
      calm ? 120 : 420,
    )
    return () => window.clearTimeout(t)
  }, [step, ok, onEnter])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const next: typeof err = {}
    if (!EMAIL.test(email.trim())) next.email = 'Enter your work email, like name@konu.in'
    if (!pw) next.pw = 'Enter your password'
    setErr(next)
    if (next.email) return emailRef.current?.focus()
    if (next.pw) return pwRef.current?.focus()
    setStep(0)
    signIn(email.trim(), pw).then((r) => {
      setPw('') // never kept
      if (r.ok) return setOk(true)
      setStep(-1)
      setErr({ form: r.message })
      window.setTimeout(() => pwRef.current?.focus(), 0)
    })
  }

  const busy = step >= 0

  return (
    <main className="login">
      <LoginHero teams={TEAMS} />

      <section className="login-panel">
        <div className="login-card">
          <img className="login-logo" src={LOGO_SRC} alt="Konu" width={99} height={24} />
          <h1 className="login-h">Welcome back</h1>
          <p className="login-sub">Sign in to see what moved since you last looked.</p>

          {busy ? (
            <div className="login-wake" role="status" aria-live="polite">
              <span className="login-pulse" aria-hidden />
              <ul>
                {WAKE.map((w, i) => (
                  <li key={w} className={i < step ? 'is-done' : i === step ? 'is-now' : ''}>
                    {w}
                    {i === step ? '…' : ''}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <form className="login-form" onSubmit={submit} noValidate>
              <Field label="Work email" icon={<Mail size={18} aria-hidden />} error={err.email} id="login-email">
                <input
                  ref={emailRef}
                  id="login-email"
                  type="email"
                  autoComplete="username"
                  inputMode="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  aria-invalid={!!err.email}
                  aria-describedby={err.email ? 'login-email-err' : undefined}
                  placeholder="name@konu.in"
                />
              </Field>
              <Field label="Password" icon={<Lock size={18} aria-hidden />} error={err.pw} id="login-pw">
                <input
                  ref={pwRef}
                  id="login-pw"
                  type={show ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={pw}
                  onChange={(e) => setPw(e.target.value)}
                  aria-invalid={!!err.pw}
                  aria-describedby={err.pw ? 'login-pw-err' : undefined}
                  placeholder="••••••••"
                />
                <button type="button" className="login-eye" onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show}>
                  {show ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
                </button>
              </Field>
              {err.form && (
                <p className="login-err login-form-err" role="alert">
                  {err.form}
                </p>
              )}
              <button type="submit" className="login-go">
                Enter Pulse <ArrowRight size={18} aria-hidden />
              </button>
            </form>
          )}
          <p className="login-foot">Live data from Zoho, Meta and SharePoint</p>
        </div>
      </section>
    </main>
  )
}

function Field({ label, icon, error, id, children }: { label: string; icon: ReactNode; error?: string; id: string; children: ReactNode }) {
  return (
    <div className={`login-field ${error ? 'is-error' : ''}`}>
      <label htmlFor={id}>{label}</label>
      <div className="login-input">
        {icon}
        {children}
      </div>
      {error && (
        <p className="login-err" id={`${id}-err`}>
          {error}
        </p>
      )}
    </div>
  )
}
