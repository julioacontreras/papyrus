# 01 Landing — Implementation Spec

Source: `docs/screens.pen`, node `x7d83` — "01 Landing", 1440 × 4523.

Root frame: `layout: vertical`, `width: 1440`, `fill: bg`, `clip: true`, no gap (sections own their padding).
Fonts: `font-display` = Inter, `font-body` = Inter. Font weights below are as authored (`normal` = 400).

## Design tokens used

Colors: `bg` `surface` `surface-sunken` `ink` `ink-muted` `ink-faint` `ink-inverse` `border` `accent` `accent-ink` `accent-soft` `on-accent` `success`
Radii: `radius-sm` 6, `radius-md` 10, `radius-lg` 16
Spacing: `s-1` 4, `s-2` 8, `s-3` 12, `s-4` 16, `s-5` 24, `s-6` 32, `s-7` 48, `s-8` 64, `s-9` 96

Two sections use hard-coded dark values instead of variables (Trust Strip, Footer): background `#17150F`, primary text `#FBFAF7`, secondary text `#A29B8F`, faint text `#7A7469`, avatar `#3A352C`.

---

## 1. Nav (`ncieX`)

Horizontal, `justifyContent: space_between`, `alignItems: center`, padding `[s-5, s-8]` (24 / 64), full width.

**Brand** (horizontal, gap `s-2`, center)
- Icon: lucide `feather`, 22×22, fill `accent-ink`
- "Papyrus" — 24 / 700 / letterSpacing -0.53 / `ink` / font-display

**Links** (horizontal, gap `s-6`, center) — all 14 / normal / `ink-muted`
- "Product"
- "Pricing"
- "FAQ"

**Actions** (horizontal, gap `s-3`, center)
- "Log in" — 14 / 600 / `ink`
- Primary button (instance of `Button / Primary`): label "Start writing" — 14 / 600 / `on-accent`; fill `accent`, radius `radius-md`, padding `[s-2, s-4]`

---

## 2. Hero (`P5skY`)

Vertical, `alignItems: center`, gap `s-5`, padding `[s-9, s-8, s-7, s-8]` (96 / 64 / 48 / 64), full width.

**Eyebrow pill** — horizontal, gap `s-2`, center, fill `accent-soft`, cornerRadius 100, padding `[s-1, s-3]`
- Icon: lucide `sparkles`, 14×14, `accent-ink`
- "For people who write for a living" — 13 / 600 / `accent-ink`

**Headline** (width 920, centered, fixed-width)
> The blank page, without the friction.

82 / 700 / letterSpacing -1.8 / lineHeight 1.02 / `ink` / font-display

**Subhead** (width 620, centered, fixed-width)
> Papyrus is a fast, quiet writing workspace. Open a document and start — no setup, no plugins, no menus to learn. Your work saves itself and follows you everywhere.

19 / normal / lineHeight 1.55 / `ink-muted`

**Hero CTA row** — horizontal, gap `s-3`, center, padding-top `s-3`
- Primary: "Subscribe — $12/month" — 16 / 600 / `on-accent`; fill `accent`, radius `radius-md`, padding `[s-4, s-6]`
- Secondary: "See how it works" — 16 / 600 / `ink`; fill `surface`, stroke `border` 1px, radius `radius-md`, padding `[s-4, s-6]`

**CTA note**
> Cancel anytime. Test mode — no real charges.

13 / normal / `ink-faint`

**Benefit bullets** — horizontal, gap `s-7`, padding-top `s-6`. Each: horizontal, gap `s-2`, center; icon 16×16 `accent-ink`; label 14 / 600 / `ink`.
| Icon (lucide) | Label |
|---|---|
| `zap` | Opens instantly |
| `cloud-check` | Saves as you type |
| `lock` | Yours alone |

---

## 3. Product Shot (`K2Bz2x`)

Wrapper: horizontal, `justifyContent: center`, padding `[s-6, s-8, s-9, s-8]`, full width.

**App Window** (`TYxcQ`) — 1140 × 640, vertical, fill `surface`, stroke `border` 1px, radius `radius-lg`, `clip: true`, outer shadow: offset (0, 24), blur 60, spread −12, color `#17150F26`.

**Window chrome** — horizontal, fill `surface-sunken`, padding `[s-3, s-4]`, gap `s-2`, three 10×10 ellipses `#E0DBD0`.

**Window body** — horizontal, height fill.

**Sidebar** — width 250, vertical, fill `surface-sunken`, padding `s-4`, gap `s-4`
- Header row (space_between): "DOCUMENTS" — 12 / 700 / letterSpacing 0.8 / `ink-faint`; icon lucide `square-pen` 16×16 `ink-muted`
- Doc list (vertical, gap `s-1`). Each item: vertical, gap 2, radius `radius-sm`, padding `[s-2, s-3]`. Title 13, meta 11 / normal / `ink-faint`.

| Title | Meta | State |
|---|---|---|
| Q3 Positioning Memo | 2m ago | active — fill `surface`, title 600 / `ink` |
| Onboarding teardown | Yesterday | fill transparent, title 500 / `ink-muted` |
| Notes — customer calls | 3 days ago | fill transparent, title 500 / `ink-muted` |
| Launch announcement | Last week | fill transparent, title 500 / `ink-muted` |

**Editor pane** — vertical, fill `surface`, fills remaining width
- Editor bar: space_between, padding `[s-3, s-5]`, bottom border `border` 1px
  - Toolbar (gap `s-4`): lucide `bold`, `italic`, `heading`, `list`, `link` — 15×15, `ink-muted`
  - Save state (gap `s-2`): lucide `check` 13×13 `success` + "Saved" 12 / normal / `ink-muted`
- Sheet: centered, padding `[s-7, s-6]`; text column width 600, vertical, gap `s-4`
  - Heading "Q3 Positioning Memo" — 38 / 700 / letterSpacing -0.84 / lineHeight 1.15 / `ink` / font-display
  - Paragraphs — 15 / normal / lineHeight 1.7 / `ink-muted`:
    1. "We keep describing what the product does. Nobody outside this building cares what it does — they care what it lets them stop worrying about."
    2. "So the shift for Q3: lead with the worry we remove, not the feature that removes it. Every headline gets rewritten against that test."
    3. "Three places this shows up first — the pricing page, the onboarding email, and the sales deck. I'd start with pricing, because it's where hesitation is most expensive."

---

## 4. Benefits (`L2lekN`)

Vertical, gap `s-7`, padding `[s-9, s-8]`, full width.

**Header** (width 640, vertical, gap `s-3`, left-aligned)
- "WHY PAPYRUS" — 12 / 700 / letterSpacing 1 / `accent-ink`
- "Everything else gets out of the way." — 46 / 700 / letterSpacing -1.01 / lineHeight 1.1 / `ink` / font-display

**Grid** — horizontal, gap `s-6`, 3 equal columns (each `fill_container`).

Card style: vertical, gap `s-3`, padding `s-5`, fill `surface`, stroke `border` 1px, radius `radius-lg`.
Icon badge: 40×40, fill `accent-soft`, radius `radius-md`, centered; icon 20×20 `accent-ink`.
Title 18 / 600 / `ink`. Body 15 / normal / lineHeight 1.6 / `ink-muted`.

1. Icon `gauge` — **Opens in under a second**
   > No splash screen, no workspace picker, no sync spinner. Click the document and the cursor is already blinking.
2. Icon `cloud-check` — **Never lose a sentence**
   > Every keystroke is saved to your account within a second. Close the tab mid-word and pick it up from any browser.
3. Icon `shield-check` — **Your words stay yours**
   > Documents live on your account, not in your browser cache. No training on your drafts, no sharing you didn't ask for.

---

## 5. Trust Strip — dark quote / social proof (`ONpn1`)

Vertical, `alignItems: center`, gap `s-6`, padding `[s-9, s-8]`, full width, fill `#17150F` (literal, not a variable).

**Quote** (width 860, centered, fixed-width) — 36 / 600 / letterSpacing -0.7 / lineHeight 1.3 / `#FBFAF7` / font-display
> “I stopped thinking about the tool by the second day. That's the highest compliment I can pay a writing app.”

(Note: curly double quotes are part of the string; the apostrophe in "That's" is a straight `'`.)

**Attribution** — horizontal, gap `s-3`, center
- Avatar: 36×36 ellipse, fill `#3A352C` (no image)
- Vertical stack, gap 2:
  - "Placeholder Name" — 14 / 600 / `#FBFAF7`
  - "Placeholder role, Placeholder Co." — 13 / normal / `#A29B8F`

**Stats** — horizontal, gap `s-9`, center, padding-top `s-5`. Each: vertical, gap `s-1`, centered. Value 34 / 700 / letterSpacing -0.75 / `#FBFAF7` / font-display; label 13 / normal / `#A29B8F`.

| Value | Label |
|---|---|
| 4,200+ | writers on Papyrus |
| 1.2M | documents saved |
| 99.9% | uptime last quarter |

---

## 6. Pricing (`gSy7G`)

Vertical, `alignItems: center`, gap `s-7`, padding `[s-9, s-8]`, full width.

**Header** (width 620, vertical, gap `s-3`, centered)
- "PRICING" — 12 / 700 / letterSpacing 1 / `accent-ink`
- "One plan. All of it." — 46 / 700 / letterSpacing -1.01 / lineHeight 1.1 / `ink` / font-display, centered
- "Create an account for free to look around. Writing and saving documents needs a subscription." — 16 / normal / lineHeight 1.6 / `ink-muted`, centered

**Plan cards** — horizontal, gap `s-5`, 2 cards (fixed widths, not equal).

### Card A — "Plan / Free" (width 380)
Vertical, gap `s-5`, padding `s-6`, fill `surface`, stroke `border` 1px, radius `radius-lg`, no shadow.

- Plan name: **Free account** — 15 / 700 / `ink`
- Description: "Register and see the workspace before you pay." — 14 / normal / lineHeight 1.6 / `ink-muted`
- Price row (horizontal, gap `s-2`, `alignItems: end`): "$0" — 52 / 700 / letterSpacing -1.14 / `ink` / font-display; "forever" — 15 / normal / `ink-muted`
- Features (vertical, gap `s-3`; each row horizontal, gap `s-3`, icon 16×16, label 14 / normal):

| Icon | Label | Colors |
|---|---|---|
| `check` | Account and login | icon `success`, text `ink` |
| `check` | Browse the workspace | icon `success`, text `ink` |
| `x` | Create documents | icon + text `ink-faint` |
| `x` | Edit and save | icon + text `ink-faint` |

- CTA (secondary, full width): "Create free account" — 15 / 600 / `ink`; fill `surface`, stroke `border` 1px, radius `radius-md`, padding `[s-3, s-5]`

### Card B — "Plan / Pro" (width 420, highlighted)
Vertical, gap `s-5`, padding `s-6`, fill `surface`, stroke `accent-ink` **2px**, radius `radius-lg`, outer shadow: offset (0, 12), blur 36, spread −8, color `#1B6B3324`.

- Head row (space_between): plan name **Papyrus Pro** — 15 / 700 / `ink`; badge pill "Everything unlocked" — 12 / 700 / `accent-ink`, fill `accent-soft`, cornerRadius 100, padding `[s-1, s-3]`
- Description: "The full writing workspace, billed monthly." — 14 / normal / lineHeight 1.6 / `ink-muted`
- Price row (`alignItems: end`, gap `s-2`): "$12" — 52 / 700 / letterSpacing -1.14 / `ink` / font-display; "per month" — 15 / normal / `ink-muted`
- Features (vertical, gap `s-3`) — all `check` icons in `success`, labels 14 / normal / `ink`:
  1. Unlimited documents
  2. Rich text editor with autosave
  3. Rename, organize, and delete
  4. Access from any browser
  5. Manage billing in one click
  6. Cancel anytime
- CTA (primary, full width): "Subscribe with Stripe" — 16 / 600 / `on-accent`; fill `accent`, radius `radius-md`, padding `[s-4, s-6]`
- Test note (centered, full width): "Stripe test mode — use card 4242 4242 4242 4242." — 12 / normal / `ink-faint`

---

## 7. FAQ (`N9YJ0X`)

Horizontal two-column, gap `s-9`, padding `[s-9, s-8]`, full width, fill `surface-sunken`.

**Left column** (width 380, vertical, gap `s-3`)
- "FAQ" — 12 / 700 / letterSpacing 1 / `accent-ink`
- "Questions before you subscribe" — 44 / 700 / letterSpacing -0.97 / lineHeight 1.1 / `ink` / font-display
- "Anything else, write to support@papyrus.app and a human answers." — 15 / normal / lineHeight 1.6 / `ink-muted`

**Right column** — vertical, gap `s-3`, fills remaining width.

Item style: vertical, gap `s-3`, padding `s-5`, fill `surface`, stroke `border` 1px, radius `radius-md`.
Question row: horizontal, `space_between`, `alignItems: center`, gap `s-4`. Question 16 / 600 / `ink`. Chevron 18×18 `ink-muted` (lucide).
Answer: 15 / normal / lineHeight **1.65** / `ink-muted`.

1. **What happens if I don't subscribe?** — chevron `chevron-up`, **expanded**
   > Your account still works — you can log in and look around. Creating, editing, and saving documents is checked on the server for every request, so those stay locked until a subscription is active.
2. **Where are my documents stored?** — chevron `chevron-down`, collapsed
3. **What if my payment goes through but nothing unlocks?** — chevron `chevron-down`, collapsed
4. **Can I cancel?** — chevron `chevron-down`, collapsed

> Items 2–4 contain no answer node in the design — only item 1 is authored in the expanded state. Answer copy for the remaining three must be supplied by the content owner.

---

## 8. Final CTA (`d5vjEr`)

Vertical, `alignItems: center`, gap `s-5`, padding `[s-9, s-8]`, full width, background inherits `bg`.

- Title (width 760, centered): "Your next draft is waiting." — 56 / 700 / letterSpacing -1.23 / lineHeight 1.08 / `ink` / font-display
- Sub (width 520, centered): "Subscribe, and you're in the editor before you finish your coffee." — 17 / normal / lineHeight 1.6 / `ink-muted`
- Primary button: "Subscribe — $12/month" — 16 / 600 / `on-accent`; fill `accent`, radius `radius-md`, padding `[s-4, s-7]`

---

## 9. Footer (`YDZ4i`)

Horizontal, `justifyContent: space_between`, `alignItems: center`, padding `[s-6, s-8]`, full width, fill `#17150F`.

**Brand** (gap `s-2`, center)
- lucide `feather` 18×18, fill `#FBFAF7`
- "Papyrus" — 20 / 700 / letterSpacing -0.44 / `#FBFAF7` / font-display

**Links** (gap `s-6`, center) — all 13 / normal / `#A29B8F`
- "Pricing"
- "Privacy"
- "Terms"
- "Support"

**Copyright** — "© 2026 Papyrus" — 13 / normal / `#7A7469`

---

## Implementation notes

- Max content width is not enforced by a wrapper — every section is 1440 wide with horizontal padding `s-8` (64), giving a 1312px content band. The Product Shot is the exception: a fixed 1140px window centered in the band.
- Nav CTA, hero primary CTA, Pro CTA, and Final CTA are all instances of the `Button / Primary` component (`VF2gT`); hero secondary and Free CTA use `Button / Secondary` (`onaR5`). Only label text, font size, and padding differ per instance.
- Dark sections hard-code their palette rather than binding variables, so they do not flip with the `mode` theme axis. If dark mode is in scope, map them to `ink` / `ink-muted` / `ink-faint` on an inverted surface.
- Em dashes (—) appear in several strings and are significant; keep them verbatim.
