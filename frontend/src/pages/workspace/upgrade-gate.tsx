import { Lock } from 'lucide-react'
import { Button, ButtonLink } from '@/components/ui/button'
import { Badge } from '@/components/ui/misc'
import { useSubscribeCta } from '@/features/billing/use-checkout'

/**
 * Screen 06 — what a signed-in non-subscriber sees at /app.
 * The copy states that the server checks every request on purpose: the gate is
 * an explanation of the real authorization, not the authorization itself.
 */
export default function UpgradeGate() {
  const cta = useSubscribeCta('upgrade_gate')

  return (
    <div className="flex flex-1 items-center justify-center p-s6 md:p-s8">
      <div className="flex w-full max-w-[520px] flex-col gap-s5 rounded-lg border border-border bg-surface p-s6 md:p-s7">
        <Badge className="self-start bg-warning-soft text-[#8a6a1f]">
          <Lock size={14} aria-hidden />
          Subscription required
        </Badge>

        <h1 className="font-display text-[clamp(1.75rem,4vw,36px)] leading-[1.12] font-bold text-ink">
          Documents are for subscribers
        </h1>

        <p className="text-[15px] leading-[1.65] text-ink-muted">
          Your account is active, but creating and editing documents needs a
          Papyrus Pro subscription. The server checks this on every request —
          nothing unlocks until Stripe confirms the payment.
        </p>

        {cta.error && (
          <p role="alert" className="text-sm text-danger">
            We couldn't open checkout. Try again in a moment.
          </p>
        )}

        <div className="flex flex-col gap-s3 sm:flex-row">
          <Button size="lg" onClick={cta.onClick} disabled={cta.isPending}>
            {cta.isPending ? 'Opening checkout…' : 'Subscribe — $12/month'}
          </Button>
          <ButtonLink to="/" variant="secondary" size="lg">
            Back to home
          </ButtonLink>
        </div>

        <p className="text-xs text-ink-faint">
          Stripe test mode — card 4242 4242 4242 4242, any future expiry.
        </p>
      </div>
    </div>
  )
}
