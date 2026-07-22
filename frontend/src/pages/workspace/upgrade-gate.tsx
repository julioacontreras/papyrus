import { Lock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/misc'
import { useSubscribeCta } from '@/features/billing/use-checkout'

/**
 * Shown when a free account runs into its one-document allowance. No longer a
 * routed full-page gate: free users work inside the app and only meet this
 * card at the limit. The copy states that the server enforces the cap on
 * purpose — this is an explanation of the real authorization, not the
 * authorization itself.
 */
export default function UpgradePrompt({ source }: { source: string }) {
  const cta = useSubscribeCta(source)

  return (
    <div className="flex w-full max-w-[520px] flex-col gap-s4 rounded-lg border border-border bg-surface p-s5 md:p-s6">
      <Badge className="self-start bg-warning-soft text-[#8a6a1f]">
        <Lock size={14} aria-hidden />
        Free limit reached
      </Badge>

      <h2 className="font-display text-[clamp(1.3rem,3vw,26px)] leading-[1.15] font-bold text-ink">
        You've used your free document
      </h2>

      <p className="text-[15px] leading-[1.65] text-ink-muted">
        Free accounts include one document. Upgrade to Papyrus Pro for
        unlimited documents — the server checks this on every request, so
        nothing unlocks until Stripe confirms the payment.
      </p>

      {cta.error && (
        <p role="alert" className="text-sm text-danger">
          We couldn't open checkout. Try again in a moment.
        </p>
      )}

      <Button size="lg" onClick={cta.onClick} disabled={cta.isPending}>
        {cta.isPending ? 'Opening checkout…' : 'Subscribe — $12/month'}
      </Button>

      <p className="text-xs text-ink-faint">
        Stripe test mode — card 4242 4242 4242 4242, any future expiry.
      </p>
    </div>
  )
}
