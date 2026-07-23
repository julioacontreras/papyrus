import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Bold,
  Check,
  ChevronDown,
  CloudCheck,
  Feather,
  Gauge,
  Heading,
  Italic,
  Link as LinkIcon,
  List,
  Lock,
  ShieldCheck,
  Sparkles,
  SquarePen,
  X,
  Zap,
} from 'lucide-react'
import FloatingLines from '@/components/backgrounds/floating-lines'
import { Button, ButtonLink } from '@/components/ui/button'
import { Badge, Brand } from '@/components/ui/misc'
import { useSession } from '@/features/auth/use-session'
import { useSubscribeCta } from '@/features/billing/use-checkout'
import { useApi } from '@/lib/api-context'
import { useReveal } from '@/lib/use-reveal'
import { cn } from '@/lib/utils'

/** Content band: 1440 design width minus the 64px side padding. */
const band = 'mx-auto w-full max-w-[1312px] px-6 md:px-s8'

export default function LandingPage() {
  const api = useApi()
  const { isAuthenticated, isSubscriber } = useSession()
  const hero = useSubscribeCta('hero')
  const pricing = useSubscribeCta('pricing')
  const final = useSubscribeCta('final')
  const heroRef = useReveal<HTMLElement>()

  useEffect(() => {
    void api.track('landing_viewed')
  }, [api])

  return (
    <div className="bg-bg">
      <Nav isAuthenticated={isAuthenticated} isSubscriber={isSubscriber} />

      {/* Hero — dark band with the Floating Lines WebGL background */}
      <div className="relative overflow-hidden bg-[#17150f]">
        <FloatingLines
          className="pointer-events-auto absolute inset-0 z-0"
          linesGradient={['#1b6b33', '#7be986']}
          interactive
          parallax
          mixBlendMode="screen"
        />

        {/* Dark overlay to deepen the background so the hero text reads clearly */}
        <div
          className="pointer-events-none absolute inset-0 z-0"
          style={{ background: 'rgba(0, 0, 0, 0.1)' }}
          aria-hidden
        />

        <header
          ref={heroRef}
          className={cn(
            band,
            'pointer-events-none relative z-10 flex flex-col items-center gap-s5 pt-s8 pb-s7 md:pt-s9',
          )}
        >
          <Badge className="reveal pointer-events-auto bg-[#16281a] text-accent">
            <Sparkles size={14} aria-hidden />
            For people who write for a living
          </Badge>

          <h1 className="reveal reveal-delay-1 font-display max-w-[920px] text-center text-[clamp(2.75rem,7vw,82px)] leading-[1.02] font-bold text-[#fbfaf7]">
            The blank page, without the friction.
          </h1>

          <p className="reveal reveal-delay-2 max-w-[620px] text-center text-[17px] leading-[1.55] font-bold text-[#fbfaf7] md:text-[19px]">
            Papyrus is a fast, quiet writing workspace. Open a document and start —
            no setup, no plugins, no menus to learn. Your work saves itself and
            follows you everywhere.
          </p>

          <div className="reveal reveal-delay-3 pointer-events-auto flex flex-col items-center gap-s3 pt-s3 sm:flex-row">
            <Button size="lg" onClick={hero.onClick} disabled={hero.isPending}>
              {hero.isPending ? 'Opening checkout…' : hero.label}
            </Button>
            <ButtonLink
              variant="secondary"
              size="lg"
              to="#product"
              className="border border-[#3a352c] bg-transparent text-[#fbfaf7] hover:bg-[#221f1a]"
            >
              See how it works
            </ButtonLink>
          </div>

          {hero.error ? (
            <p role="alert" className="text-[13px] text-danger">
              We couldn't open checkout. Try again in a moment.
            </p>
          ) : (
            <p className="text-[13px] text-[#fbfaf7]">
              Cancel anytime. Test mode — no real charges.
            </p>
          )}

          <ul className="reveal reveal-delay-4 flex flex-col items-center gap-s4 pt-s6 sm:flex-row sm:gap-s7">
            {[
              { Icon: Zap, label: 'Opens instantly' },
              { Icon: CloudCheck, label: 'Saves as you type' },
              { Icon: Lock, label: 'Yours alone' },
            ].map(({ Icon, label }) => (
              <li key={label} className="flex items-center gap-s2">
                <Icon size={16} className="text-accent" aria-hidden />
                <span className="text-sm font-semibold text-[#fbfaf7]">{label}</span>
              </li>
            ))}
          </ul>
        </header>
      </div>

      <ProductShot />
      <Benefits />
      <TrustStrip />
      <Pricing cta={pricing} />
      <Faq />

      {/* Final CTA */}
      <FinalCta cta={final} />

      <Footer />
    </div>
  )
}

function Nav({
  isAuthenticated,
  isSubscriber,
}: {
  isAuthenticated: boolean
  isSubscriber: boolean
}) {
  return (
    <nav className={cn(band, 'flex items-center justify-between py-s5')}>
      <Brand size={24} />

      <div className="hidden items-center gap-s6 md:flex">
        <a
          href="#product"
          className="text-sm text-ink-muted transition-colors hover:text-ink"
        >
          Product
        </a>
        <a
          href="#pricing"
          className="text-sm text-ink-muted transition-colors hover:text-ink"
        >
          Pricing
        </a>
        <a
          href="#faq"
          className="text-sm text-ink-muted transition-colors hover:text-ink"
        >
          FAQ
        </a>
      </div>

      <div className="flex items-center gap-s3">
        {isAuthenticated ? (
          <ButtonLink to="/app" size="sm" className="px-s4 py-s2 text-sm">
            {isSubscriber ? 'Open Papyrus' : 'Your account'}
          </ButtonLink>
        ) : (
          <>
            <Link to="/login" className="text-sm font-semibold text-ink">
              Log in
            </Link>
            <ButtonLink to="/register" size="sm" className="px-s4 py-s2 text-sm">
              Start writing
            </ButtonLink>
          </>
        )}
      </div>
    </nav>
  )
}

/** The static app preview from the design — decorative, not a live editor. */
function ProductShot() {
  const docs = [
    { title: 'Q3 Positioning Memo', meta: '2m ago', active: true },
    { title: 'Onboarding teardown', meta: 'Yesterday' },
    { title: 'Notes — customer calls', meta: '3 days ago' },
    { title: 'Launch announcement', meta: 'Last week' },
  ]

  const ref = useReveal<HTMLElement>()

  return (
    <section
      ref={ref}
      id="product"
      className={cn(band, 'flex justify-center pt-s6 pb-s9')}
      aria-hidden
    >
      <div className="reveal w-full max-w-[1140px] overflow-hidden rounded-lg border border-border bg-surface shadow-[0_24px_60px_-12px_#17150f26] transition-[transform,box-shadow] duration-300 ease-out hover:-translate-y-1 hover:shadow-[0_32px_80px_-16px_#17150f38]">
        <div className="flex items-center gap-s2 bg-surface-sunken px-s4 py-s3">
          {[0, 1, 2].map((i) => (
            <span key={i} className="size-2.5 rounded-full bg-[#e0dbd0]" />
          ))}
        </div>

        <div className="flex">
          <aside className="hidden w-[250px] shrink-0 flex-col gap-s4 bg-surface-sunken p-s4 sm:flex">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold tracking-[0.8px] text-ink-faint">
                DOCUMENTS
              </span>
              <SquarePen size={16} className="text-ink-muted" />
            </div>
            <div className="flex flex-col gap-s1">
              {docs.map((doc) => (
                <div
                  key={doc.title}
                  className={cn(
                    'flex flex-col gap-0.5 rounded-sm px-s3 py-s2',
                    doc.active && 'bg-surface',
                  )}
                >
                  <span
                    className={cn(
                      'text-[13px]',
                      doc.active
                        ? 'font-semibold text-ink'
                        : 'font-medium text-ink-muted',
                    )}
                  >
                    {doc.title}
                  </span>
                  <span className="text-[11px] text-ink-faint">{doc.meta}</span>
                </div>
              ))}
            </div>
          </aside>

          <div className="flex min-w-0 flex-1 flex-col bg-surface">
            <div className="flex items-center justify-between border-b border-border px-s5 py-s3">
              <div className="flex gap-s4 text-ink-muted">
                {[Bold, Italic, Heading, List, LinkIcon].map((Icon, i) => (
                  <Icon key={i} size={15} />
                ))}
              </div>
              <div className="flex items-center gap-s2">
                <Check size={13} className="text-success" />
                <span className="text-xs text-ink-muted">Saved</span>
              </div>
            </div>

            <div className="flex justify-center px-s6 py-s7">
              <div className="flex w-full max-w-[600px] flex-col gap-s4">
                <h3 className="font-display text-[clamp(1.5rem,3vw,38px)] leading-[1.15] font-bold text-ink">
                  Q3 Positioning Memo
                </h3>
                {[
                  'We keep describing what the product does. Nobody outside this building cares what it does — they care what it lets them stop worrying about.',
                  'So the shift for Q3: lead with the worry we remove, not the feature that removes it. Every headline gets rewritten against that test.',
                  "Three places this shows up first — the pricing page, the onboarding email, and the sales deck. I'd start with pricing, because it's where hesitation is most expensive.",
                ].map((p) => (
                  <p key={p} className="text-[15px] leading-[1.7] text-ink-muted">
                    {p}
                  </p>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

function Benefits() {
  const cards = [
    {
      Icon: Gauge,
      title: 'Opens in under a second',
      body: 'No splash screen, no workspace picker, no sync spinner. Click the document and the cursor is already blinking.',
    },
    {
      Icon: CloudCheck,
      title: 'Never lose a sentence',
      body: 'Every keystroke is saved to your account within a second. Close the tab mid-word and pick it up from any browser.',
    },
    {
      Icon: ShieldCheck,
      title: 'Your words stay yours',
      body: "Documents live on your account, not in your browser cache. No training on your drafts, no sharing you didn't ask for.",
    },
  ]

  const ref = useReveal<HTMLElement>()

  return (
    <section ref={ref} className={cn(band, 'flex flex-col gap-s7 py-s9')}>
      <div className="reveal flex max-w-[640px] flex-col gap-s3">
        <span className="text-xs font-bold tracking-[1px] text-accent-ink">
          WHY PAPYRUS
        </span>
        <h2 className="font-display text-[clamp(2rem,4vw,46px)] leading-[1.1] font-bold text-ink">
          Everything else gets out of the way.
        </h2>
      </div>

      <div className="grid gap-s6 md:grid-cols-3">
        {cards.map(({ Icon, title, body }, i) => (
          <article
            key={title}
            className={cn(
              'reveal flex flex-col gap-s3 rounded-lg border border-border bg-surface p-s5',
              'transition-[transform,border-color,box-shadow] duration-300 ease-out',
              'hover:-translate-y-1 hover:border-accent-ink/40 hover:shadow-[0_16px_40px_-16px_#17150f24]',
              i === 0 && 'reveal-delay-1',
              i === 1 && 'reveal-delay-2',
              i === 2 && 'reveal-delay-3',
            )}
          >
            <span className="flex size-10 items-center justify-center rounded-md bg-accent-soft">
              <Icon size={20} className="text-accent-ink" aria-hidden />
            </span>
            <h3 className="text-lg font-semibold text-ink">{title}</h3>
            <p className="text-[15px] leading-[1.6] text-ink-muted">{body}</p>
          </article>
        ))}
      </div>
    </section>
  )
}

/**
 * Social proof placeholder, as specified in the brief. The quote and metrics
 * are invented content for the mock — they are not real customer data, and are
 * labelled as a placeholder in the attribution so nobody ships them as fact.
 */
function TrustStrip() {
  const stats = [
    { value: '4,200+', label: 'writers on Papyrus' },
    { value: '1.2M', label: 'documents saved' },
    { value: '99.9%', label: 'uptime last quarter' },
  ]

  const ref = useReveal<HTMLElement>()

  return (
    <section ref={ref} className="bg-[#17150f] py-s9">
      <div className={cn(band, 'flex flex-col items-center gap-s6')}>
        <blockquote className="reveal font-display max-w-[860px] text-center text-[clamp(1.5rem,3.5vw,36px)] leading-[1.3] font-semibold text-[#fbfaf7]">
          “I stopped thinking about the tool by the second day. That's the
          highest compliment I can pay a writing app.”
        </blockquote>

        <div className="reveal reveal-delay-1 flex items-center gap-s3">
          <span className="size-9 rounded-full bg-[#3a352c]" aria-hidden />
          <div className="flex flex-col gap-0.5">
            <span className="text-sm font-semibold text-[#fbfaf7]">
              Placeholder Name
            </span>
            <span className="text-[13px] text-[#a29b8f]">
              Placeholder role, Placeholder Co.
            </span>
          </div>
        </div>

        <dl className="reveal reveal-delay-2 flex flex-col items-center gap-s6 pt-s5 sm:flex-row sm:gap-s9">
          {stats.map(({ value, label }) => (
            <div key={label} className="flex flex-col items-center gap-s1">
              <dt className="font-display text-[34px] font-bold text-[#fbfaf7]">
                {value}
              </dt>
              <dd className="text-[13px] text-[#a29b8f]">{label}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}

function Pricing({ cta }: { cta: ReturnType<typeof useSubscribeCta> }) {
  const proFeatures = [
    'Unlimited documents',
    'Rich text editor with autosave',
    'Rename, organize, and delete',
    'Access from any browser',
    'Manage billing in one click',
    'Cancel anytime',
  ]

  const ref = useReveal<HTMLElement>()

  return (
    <section
      ref={ref}
      id="pricing"
      className={cn(band, 'flex flex-col items-center gap-s7 py-s9')}
    >
      <div className="reveal flex max-w-[620px] flex-col items-center gap-s3 text-center">
        <span className="text-xs font-bold tracking-[1px] text-accent-ink">
          PRICING
        </span>
        <h2 className="font-display text-[clamp(2rem,4vw,46px)] leading-[1.1] font-bold text-ink">
          One plan. All of it.
        </h2>
        <p className="text-base leading-[1.6] text-ink-muted">
          Start free with one document and see how it writes. Unlimited
          documents need a subscription.
        </p>
      </div>

      <div className="flex w-full flex-col items-stretch justify-center gap-s5 lg:flex-row">
        {/* Free */}
        <article className="reveal reveal-delay-1 flex w-full flex-col gap-s5 rounded-lg border border-border bg-surface p-s6 lg:max-w-[380px]">
          <h3 className="text-[15px] font-bold text-ink">Free account</h3>
          <p className="text-sm leading-[1.6] text-ink-muted">
            Try the real editor with one document before you pay.
          </p>
          <p className="flex items-end gap-s2">
            <span className="font-display text-[52px] leading-none font-bold text-ink">
              $0
            </span>
            <span className="text-[15px] text-ink-muted">forever</span>
          </p>
          <ul className="flex flex-col gap-s3">
            {[
              { label: 'Account and login', included: true },
              { label: 'One document, full editor', included: true },
              { label: 'Autosave to the cloud', included: true },
              { label: 'Unlimited documents', included: false },
            ].map(({ label, included }) => (
              <li key={label} className="flex items-center gap-s3 text-sm">
                {included ? (
                  <Check size={16} className="shrink-0 text-success" aria-hidden />
                ) : (
                  <X size={16} className="shrink-0 text-ink-faint" aria-hidden />
                )}
                <span className={included ? 'text-ink' : 'text-ink-faint'}>
                  {label}
                </span>
              </li>
            ))}
          </ul>
          <ButtonLink
            to="/register"
            variant="secondary"
            fullWidth
            className="mt-auto text-[15px]"
          >
            Create free account
          </ButtonLink>
        </article>

        {/* Pro */}
        <article className="reveal reveal-delay-2 flex w-full flex-col gap-s5 rounded-lg border-2 border-accent-ink bg-surface p-s6 shadow-[0_12px_36px_-8px_#1b6b3324] transition-[transform,box-shadow] duration-300 ease-out hover:-translate-y-1 hover:shadow-[0_20px_50px_-10px_#1b6b3340] lg:max-w-[420px]">
          <div className="flex items-center justify-between gap-s3">
            <h3 className="text-[15px] font-bold text-ink">Papyrus Pro</h3>
            <Badge className="bg-accent-soft text-accent-ink">
              Everything unlocked
            </Badge>
          </div>
          <p className="text-sm leading-[1.6] text-ink-muted">
            The full writing workspace, billed monthly.
          </p>
          <p className="flex items-end gap-s2">
            <span className="font-display text-[52px] leading-none font-bold text-ink">
              $12
            </span>
            <span className="text-[15px] text-ink-muted">per month</span>
          </p>
          <ul className="flex flex-col gap-s3">
            {proFeatures.map((label) => (
              <li key={label} className="flex items-center gap-s3 text-sm text-ink">
                <Check size={16} className="shrink-0 text-success" aria-hidden />
                {label}
              </li>
            ))}
          </ul>
          <Button
            size="lg"
            fullWidth
            className="mt-auto"
            onClick={cta.onClick}
            disabled={cta.isPending}
          >
            {cta.isPending ? 'Opening checkout…' : 'Subscribe with Stripe'}
          </Button>
          <p className="text-center text-xs text-ink-faint">
            Stripe test mode — use card 4242 4242 4242 4242.
          </p>
        </article>
      </div>
    </section>
  )
}

/*
 * Answers for items 2–4 are not authored in the design file (only the first is
 * expanded there). They are written here to match the product's actual
 * behaviour rather than shipping empty accordion rows.
 */
const FAQ_ITEMS = [
  {
    q: "What happens if I don't subscribe?",
    a: 'Your account still works — free accounts include one document with the full editor and autosave. The allowance is checked on the server for every request, so more documents stay locked until a subscription is active.',
  },
  {
    q: 'Where are my documents stored?',
    a: "In your Papyrus account on our servers, not in your browser. Log in from any machine and your documents are there; clearing your browser data doesn't touch them.",
  },
  {
    q: 'What if my payment goes through but nothing unlocks?',
    a: "Access is granted when Stripe's confirmation reaches our server, which is usually a second or two after checkout. If it takes longer, the confirmation screen checks your subscription directly with Stripe and unlocks it. Nothing is lost either way.",
  },
  {
    q: 'Can I cancel?',
    a: 'Any time, from Manage billing. You keep access until the end of the period you already paid for, and your documents stay in your account.',
  },
]

function Faq() {
  const [open, setOpen] = useState(0)
  const ref = useReveal<HTMLElement>()

  return (
    <section ref={ref} id="faq" className="bg-surface-sunken py-s9">
      <div className={cn(band, 'flex flex-col gap-s7 lg:flex-row lg:gap-s9')}>
        <div className="reveal flex flex-col gap-s3 lg:w-[380px] lg:shrink-0">
          <span className="text-xs font-bold tracking-[1px] text-accent-ink">
            FAQ
          </span>
          <h2 className="font-display text-[clamp(1.75rem,4vw,44px)] leading-[1.1] font-bold text-ink">
            Questions before you subscribe
          </h2>
          <p className="text-[15px] leading-[1.6] text-ink-muted">
            Anything else, write to support@papyrus.app and a human answers.
          </p>
        </div>

        <div className="reveal reveal-delay-1 flex flex-1 flex-col gap-s3">
          {FAQ_ITEMS.map((item, index) => {
            const isOpen = open === index
            return (
              <div
                key={item.q}
                className="rounded-md border border-border bg-surface"
              >
                <h3>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpen(isOpen ? -1 : index)}
                    className="flex w-full items-center justify-between gap-s4 p-s5 text-left"
                  >
                    <span className="text-base font-semibold text-ink">
                      {item.q}
                    </span>
                    <ChevronDown
                      size={18}
                      aria-hidden
                      className={cn(
                        'shrink-0 text-ink-muted transition-transform duration-300',
                        isOpen && 'rotate-180',
                      )}
                    />
                  </button>
                </h3>
                {/* grid-rows 0fr→1fr animates the answer's auto height smoothly. */}
                <div
                  className={cn(
                    'grid transition-[grid-template-rows] duration-300 ease-out',
                    isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]',
                  )}
                >
                  <div className="overflow-hidden">
                    <p className="px-s5 pb-s5 text-[15px] leading-[1.65] text-ink-muted">
                      {item.a}
                    </p>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}

function FinalCta({ cta }: { cta: ReturnType<typeof useSubscribeCta> }) {
  const ref = useReveal<HTMLElement>()
  return (
    <section ref={ref} className={cn(band, 'flex flex-col items-center gap-s5 py-s9')}>
      <h2 className="reveal font-display max-w-[760px] text-center text-[clamp(2rem,5vw,56px)] leading-[1.08] font-bold text-ink">
        Your next draft is waiting.
      </h2>
      <p className="reveal reveal-delay-1 max-w-[520px] text-center text-[17px] leading-[1.6] text-ink-muted">
        Subscribe, and you're in the editor before you finish your coffee.
      </p>
      <Button
        size="lg"
        className="reveal reveal-delay-2 px-s7"
        onClick={cta.onClick}
        disabled={cta.isPending}
      >
        {cta.isPending ? 'Opening checkout…' : cta.label}
      </Button>
    </section>
  )
}

function Footer() {
  return (
    <footer className="bg-[#17150f]">
      <div
        className={cn(
          band,
          'flex flex-col items-center justify-between gap-s4 py-s6 md:flex-row',
        )}
      >
        <span className="inline-flex items-center gap-s2">
          <Feather size={18} className="text-[#fbfaf7]" aria-hidden />
          <span className="font-display text-xl font-bold text-[#fbfaf7]">
            Papyrus
          </span>
        </span>

        <div className="flex flex-wrap justify-center gap-s6">
          {['Pricing', 'Privacy', 'Terms', 'Support'].map((label) => (
            <a
              key={label}
              href={label === 'Pricing' ? '#pricing' : '#'}
              className="text-[13px] text-[#a29b8f] transition-colors hover:text-[#fbfaf7]"
            >
              {label}
            </a>
          ))}
        </div>

        <span className="text-[13px] text-[#7a7469]">© 2026 Papyrus</span>
      </div>
    </footer>
  )
}
