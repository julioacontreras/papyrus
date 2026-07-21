import { forwardRef } from 'react'
import { Link, type LinkProps } from 'react-router-dom'
import { cn } from '@/lib/utils'

/**
 * `Button / Primary` and `Button / Secondary` from docs/screens.pen.
 * The design defines no hover/disabled states, so those are added here as the
 * minimum an interactive control needs; everything else is transcribed.
 */

export type ButtonVariant = 'primary' | 'secondary' | 'destructive' | 'ghost'
export type ButtonSize = 'sm' | 'md' | 'lg'

const base =
  'inline-flex items-center justify-center gap-s2 rounded-md font-semibold ' +
  'transition-[background-color,opacity,box-shadow] duration-150 ' +
  'disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap'

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-on-accent hover:brightness-95 active:brightness-90',
  secondary:
    'bg-surface text-ink border border-border hover:bg-surface-sunken',
  // The design uses a lighter red (#ff675c) than the `danger` token for the
  // confirm button; kept verbatim so the dialog matches the mock.
  destructive: 'bg-[#ff675c] text-ink-inverse hover:brightness-95',
  ghost: 'text-ink-muted hover:text-ink',
}

const sizes: Record<ButtonSize, string> = {
  sm: 'px-s3 py-s1 text-xs rounded-sm', // sidebar "New"
  md: 'px-s5 py-s3 text-[15px]', // component default
  lg: 'px-s6 py-s4 text-base', // submits and page CTAs
}

interface CommonProps {
  variant?: ButtonVariant
  size?: ButtonSize
  fullWidth?: boolean
}

export type ButtonProps = CommonProps &
  React.ButtonHTMLAttributes<HTMLButtonElement>

function classesFor({
  variant = 'primary',
  size = 'md',
  fullWidth,
  className,
}: CommonProps & { className?: string }) {
  return cn(base, variants[variant], sizes[size], fullWidth && 'w-full', className)
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant, size, fullWidth, className, type = 'button', ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={classesFor({ variant, size, fullWidth, className })}
      {...props}
    />
  ),
)
Button.displayName = 'Button'

export type ButtonLinkProps = CommonProps & LinkProps

/** Same skin, but a real anchor — navigation should not be a click handler. */
export function ButtonLink({
  variant,
  size,
  fullWidth,
  className,
  ...props
}: ButtonLinkProps) {
  return (
    <Link
      className={classesFor({ variant, size, fullWidth, className })}
      {...props}
    />
  )
}
