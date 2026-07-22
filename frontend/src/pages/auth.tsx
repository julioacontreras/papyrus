import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Brand } from '@/components/ui/misc'
import { useLogin, useRegister, useSession } from '@/features/auth/use-session'
import { ApiError } from '@/lib/api-error'
import { credentialsSchema, loginCredentialsSchema } from '@/lib/types'
import { cn } from '@/lib/utils'

type Mode = 'register' | 'login'

const COPY = {
  register: {
    title: 'Create your account',
    subtitle: "Free to register. You'll choose a plan on the next step.",
    submit: 'Create account',
    pending: 'Creating account…',
    altText: 'Already have an account?',
    altLink: 'Log in',
    altHref: '/login',
    passwordHint: 'At least 12 characters.',
    autoComplete: 'new-password',
  },
  login: {
    title: 'Welcome back',
    subtitle: 'Log in to get back to your documents.',
    submit: 'Log in',
    pending: 'Logging in…',
    altText: 'New to Papyrus?',
    altLink: 'Create an account',
    altHref: '/register',
    passwordHint: undefined,
    autoComplete: 'current-password',
  },
} as const

export function RegisterPage() {
  return <AuthPage mode="register" />
}

export function LoginPage() {
  return <AuthPage mode="login" />
}

function AuthPage({ mode }: { mode: Mode }) {
  const copy = COPY[mode]
  const location = useLocation()
  const { session, isLoading } = useSession()
  const register = useRegister()
  const login = useLogin()
  const mutation = mode === 'register' ? register : login

  const [fieldErrors, setFieldErrors] = useState<{
    email?: string
    password?: string
  }>({})

  // Already signed in — there is nothing to do on this page.
  if (!isLoading && session) {
    const to = (location.state as { from?: string } | null)?.from ?? '/app'
    return <Navigate to={to} replace />
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const candidate = {
      email: String(form.get('email') ?? ''),
      password: String(form.get('password') ?? ''),
    }

    // Client validation is for fast feedback only; the server validates the
    // same schema and is the one that can reject.
    const schema = mode === 'register' ? credentialsSchema : loginCredentialsSchema
    const parsed = schema.safeParse(candidate)
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors
      setFieldErrors({ email: flat.email?.[0], password: flat.password?.[0] })
      return
    }

    setFieldErrors({})
    mutation.mutate(parsed.data)
  }

  const submitError =
    mutation.error instanceof ApiError
      ? mutation.error.message
      : mutation.error
        ? 'Something went wrong. Try again.'
        : null

  return (
    <main className="flex min-h-dvh flex-col items-center gap-s7 bg-bg px-6 pt-s8 pb-s9">
      <Brand size={24} />

      <form
        onSubmit={onSubmit}
        noValidate
        className="flex w-full max-w-[460px] flex-col gap-s5 rounded-lg border border-border bg-surface p-s6 md:p-s7"
      >
        <div className="flex flex-col gap-s2">
          <h1 className="font-display text-[clamp(1.9rem,5vw,40px)] leading-[1.1] font-bold text-ink">
            {copy.title}
          </h1>
          <p className="text-[15px] leading-[1.6] text-ink-muted">
            {copy.subtitle}
          </p>
        </div>

        <div className="flex flex-col gap-s4">
          <Field
            label="Email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="you@company.com"
            required
            error={fieldErrors.email}
          />
          <Field
            label="Password"
            name="password"
            type="password"
            autoComplete={copy.autoComplete}
            placeholder="••••••••••"
            required
            hint={copy.passwordHint}
            error={fieldErrors.password}
          />
        </div>

        {submitError && (
          <p
            role="alert"
            className="rounded-md bg-danger-soft px-s4 py-s3 text-sm text-danger"
          >
            {submitError}
          </p>
        )}

        <Button type="submit" size="lg" fullWidth disabled={mutation.isPending}>
          {mutation.isPending ? copy.pending : copy.submit}
        </Button>

        <p className="flex justify-center gap-s2 text-sm text-ink-muted">
          {copy.altText}
          <Link to={copy.altHref} className="font-semibold text-accent-ink">
            {copy.altLink}
          </Link>
        </p>

        {mode === 'register' && (
          <p className="text-center text-xs leading-[1.6] text-ink-faint">
            By creating an account you agree to the Terms and Privacy Policy.
          </p>
        )}
      </form>

      {mode === 'register' && <StepStrip />}
    </main>
  )
}

/** Register → Subscribe → Write, with step 1 active. */
function StepStrip() {
  const steps = ['Register', 'Subscribe', 'Write']

  return (
    <ol className="flex w-full max-w-[460px] items-center justify-center gap-s3">
      {steps.map((label, index) => {
        const active = index === 0
        return (
          <li key={label} className="flex items-center gap-s2">
            <span
              className={cn(
                'flex size-[22px] items-center justify-center rounded-full text-[11px] font-bold',
                active ? 'bg-accent text-on-accent' : 'bg-border text-ink-muted',
              )}
            >
              {index + 1}
            </span>
            <span
              className={cn(
                'text-[13px]',
                active ? 'font-semibold text-ink' : 'text-ink-faint',
              )}
            >
              {label}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
