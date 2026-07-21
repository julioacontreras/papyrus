import { useId, forwardRef } from 'react'
import { cn } from '@/lib/utils'

/**
 * `Field` from docs/screens.pen — label + input + hint.
 * The design has no error state; the invalid styling and `aria-describedby`
 * wiring below are added because a form without them isn't accessible.
 */
interface FieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string
  hint?: string
  error?: string
}

export const Field = forwardRef<HTMLInputElement, FieldProps>(
  ({ label, hint, error, className, id, ...props }, ref) => {
    const generatedId = useId()
    const inputId = id ?? generatedId
    const describedBy = error
      ? `${inputId}-error`
      : hint
        ? `${inputId}-hint`
        : undefined

    return (
      <div className="flex w-full flex-col gap-s2">
        <label
          htmlFor={inputId}
          className="text-[13px] font-semibold text-ink"
        >
          {label}
        </label>
        <input
          ref={ref}
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            'w-full rounded-md border bg-surface px-s4 py-s3 text-[15px] text-ink',
            'placeholder:text-ink-faint',
            error ? 'border-danger' : 'border-border',
            className,
          )}
          {...props}
        />
        {error ? (
          <p id={`${inputId}-error`} role="alert" className="text-xs text-danger">
            {error}
          </p>
        ) : hint ? (
          <p id={`${inputId}-hint`} className="text-xs text-ink-muted">
            {hint}
          </p>
        ) : null}
      </div>
    )
  },
)
Field.displayName = 'Field'
