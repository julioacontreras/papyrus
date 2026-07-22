# 02 — App & Auth Screens

Source of truth: `docs/screens.pen` (Pencil). Product name in copy: **Papyrus**.
All values below are read verbatim from the design file. Variable names (`$name`) refer to the document's design tokens.

---

## 0. Tokens used by these screens

### Spacing / radius (numbers)
| Token | Value |
|---|---|
| `$s-1` | 4 |
| `$s-2` | 8 |
| `$s-3` | 12 |
| `$s-4` | 16 |
| `$s-5` | 24 |
| `$s-6` | 32 |
| `$s-7` | 48 |
| `$s-8` | 64 |
| `$s-9` | 96 |
| `$radius-sm` | 6 |
| `$radius-md` | 10 |
| `$radius-lg` | 16 |

### Colors (light / dark)
| Token | Light | Dark |
|---|---|---|
| `$bg` | `#FBFAF7` | `#131210` |
| `$surface` | `#FFFFFF` | `#1C1A17` |
| `$surface-sunken` | `#F3F1EB` | `#211E1A` |
| `$border` | `#E4DFD4` | `#302C26` |
| `$ink` | `#17150F` | `#F5F3EE` |
| `$ink-muted` | `#6B655A` | `#A29B8F` |
| `$ink-faint` | `#9A9386` | `#7A7469` |
| `$ink-inverse` | `#FBFAF7` (static) | — |
| `$accent` | `#7BE986` (static) | — |
| `$accent-ink` | `#1B6B33` | `#7BE986` |
| `$accent-soft` | `#E9FBEC` | `#16281A` |
| `$on-accent` | `#0C2411` (static) | — |
| `$success` | `#2F7A55` (static) | — |
| `$danger` | `#B4342A` (static) | — |
| `$danger-soft` | `#FBEDEB` | `#331715` |
| `$warning-soft` | `#FDF3E2` | `#332A18` |

### Fonts
`$font-body` = **Inter**, `$font-display` = **Inter**.

---

## 1. Reusable component kit

### `Button / Primary` (`VF2gT`)
- Frame: `layout: horizontal` (default), `alignItems: center`, `justifyContent: center`, `gap: $s-2` (8)
- Padding: `[$s-3, $s-5]` → **12 vertical / 24 horizontal**
- Corner radius: `$radius-md` (10)
- Fill: `$accent`; no stroke
- Height: `fit_content` (no fixed height) → 12 + line + 12
- Label (`jgAgf`): default content **"Subscribe"**, `fontFamily: $font-body`, `fontSize: 15`, `fontWeight: 600`, `fill: $on-accent`

**Observed instance overrides (the only "states" present in the file — there are no hover/disabled variants defined):**
| Usage | Padding | Font size | Width | Label |
|---|---|---|---|---|
| 02 Register submit (`TZTNz`) | `[$s-4, $s-6]` = 16 / 32 | 16 | `fill_container` | "Create account" |
| 03 Login submit (`Ltc2O`) | `[$s-4, $s-6]` = 16 / 32 | 16 | `fill_container` | "Log in" |
| 05 Empty CTA (`D8AS6`) | `[$s-4, $s-6]` = 16 / 32 | fit | 15 | "Create your first document" |
| 06 Gate CTA (`F0Wz8`) | `[$s-4, $s-6]` = 16 / 32 | fit | 15 | "Subscribe — $12/month" |
| Base component | `[$s-3, $s-5]` = 12 / 24 | 15 | fit | "Subscribe" |

- **Disabled/locked treatment** (06 Locked sidebar "New" button, `B5qa1a`): same styling with `opacity: 0.4`.
- **Small/compact variant** (sidebar "New" button): padding `[$s-1, $s-3]` = 4 / 12, radius `$radius-sm` (6), fill `$accent`, gap `$s-2`, label 12/600 `$on-accent`, plus 13×13 `lucide/plus` icon in `$on-accent`.

### `Button / Secondary` (`onaR5`)
- Frame: `alignItems: center`, `justifyContent: center`, `gap: $s-2` (8)
- Padding: `[$s-3, $s-5]` → **12 / 24**
- Corner radius: `$radius-md` (10)
- Fill: `$surface`; **stroke `$border`, strokeWidth 1**
- Label (`YTu4z`): default content **"Log in"**, `$font-body`, `fontSize: 15`, `fontWeight: 600`, `fill: $ink`

**Observed instance overrides:**
| Usage | Padding | Font size | Label |
|---|---|---|---|
| 06 Gate secondary (`T2ftS`) | `[$s-4, $s-6]` = 16 / 32 | 15 | "Back to home" |
| 08 Dialog Cancel (`bTON1`) | `[$s-3, $s-5]` = 12 / 24 | 14 | "Cancel" |

- **Destructive variant** (08 Confirm Delete, `hOcpz`): same geometry as Cancel — padding `[$s-3, $s-5]`, radius `$radius-md` — but fill `#ff675cff` (literal hex, not a token), no stroke, label 14/600 in `$ink-inverse`.

### `Field` (`gEPTP`)
- Root frame: `layout: vertical`, `gap: $s-2` (8), `width: 360` (overridden to `fill_container` in every screen instance)
- **Field Label** (`PhY3C`): content "Email", `$font-body`, `fontSize: 13`, `fontWeight: 600`, `fill: $ink`
- **Input** (`ThhcS`): frame, `alignItems: center`, `width: fill_container`, padding `[$s-3, $s-4]` → **12 vertical / 16 horizontal**, radius `$radius-md` (10), fill `$surface`, stroke `$border` @ 1
  - **Value / placeholder** (`B54XE`): content "you@company.com", `$font-body`, `fontSize: 15`, `fontWeight: normal`, `fill: $ink-faint`
- **Hint** (`vFCBO`): content "At least 8 characters.", `$font-body`, `fontSize: 12`, `fontWeight: normal`, `fill: $ink-muted`, `textGrowth: fixed-width`, `width: fill_container`

**States present in the file:** only the resting/empty state. The hint is toggled per instance via `enabled: false` (see per-screen notes). No focus, error, or filled-input styling exists in the design — the only "value" style is the faint placeholder. Password inputs reuse the same Value node with masked content.

---

## 2. Shared app chrome (screens 04, 05, 06, 08)

All four app screens are `width: 1440`, `fill: $bg`, `layout: vertical`, `clip: true`, with an inner `Body` frame of `height: 828`, `width: fill_container`, `layout: horizontal`.

### Topbar (`QrBWD` / `eGMoB` / `Y17qa` / `QeA2R`)
- `width: fill_container`, `justifyContent: space_between`, `alignItems: center`
- Padding `[$s-4, $s-5]` → **16 vertical / 24 horizontal**; bottom stroke only: `strokeWidth: {bottom: 1}`, `stroke: $border`; fill `$surface`
- Effective header height ≈ **62px content + 1px border** (16 + 30 avatar + 16)
- **Brand** (`gap: $s-2`, alignItems center): 20×20 `lucide/feather` icon in `$accent-ink`; wordmark **"Papyrus"**, `$font-display`, 21 / 700, `letterSpacing: -0.46`, `fill: $ink`
- **Account cluster** (`gap: $s-4` = 16, alignItems center):
  - **Plan badge** — padding `[$s-1, $s-3]` = 4 / 12, `cornerRadius: 100`, `gap: $s-2`
    - Subscriber (04, 05, 08): fill `$accent-soft`, 14×14 `lucide/badge-check` in `$accent-ink`, label **"Pro — active"**, 12 / 600, `$accent-ink`
    - Non-subscriber (06): fill `$surface-sunken`, 14×14 `lucide/user` in `$ink-muted`, label **"Free account"**, 12 / 600, `$ink-muted`
  - **"Manage billing"** — 13 / normal, `$ink-muted`. *(Disabled — `enabled: false` — on 06 Locked.)*
  - **"Log out"** — 13 / normal, `$ink-muted`
  - **Avatar** — 30×30, `cornerRadius: 100`, fill `$surface-sunken`, initials **"JA"**, 12 / 600, `$ink-muted`

### Sidebar (`IVrEJ` / `FrkLg` / `qrOuG` / `p7jJr`)
- **Width: 290**, `height: fill_container`, `layout: vertical`, `gap: $s-4` (16), `padding: $s-4` (16)
- Fill `$surface-sunken`; right stroke only: `strokeWidth: {right: 1}`, `stroke: $border`
- **Sidebar header** (`justifyContent: space_between`, alignItems center): title **"DOCUMENTS"**, 12 / 700, `letterSpacing: 0.8`, `fill: $ink-faint` + compact "New" button (see Button/Primary compact variant above; icon `lucide/plus` 13×13, label **"New"**)
- **Search** (`fwT9R` etc.): padding `[$s-2, $s-3]` = 8 / 12, radius `$radius-sm` (6), fill `$surface`, stroke `$border` @ 1, `gap: $s-2`; 14×14 `lucide/search` in `$ink-faint`; placeholder **"Search documents"**, 13 / normal, `$ink-faint`
- **Doc list** (`layout: vertical`, `gap: $s-1` = 4). Each row: padding `$s-3` (12), radius `$radius-sm` (6), `gap: $s-3`, alignItems center
  - Selected row: fill `$surface`, stroke `$border` @ 1; title 14 / **600** in `$ink`; trailing `lucide/ellipsis` 15×15 in `$ink-muted`
  - Unselected row: fill `#00000000`, stroke `#00000000` @ 1; title 14 / **500** in `$ink-muted`; ellipsis in `$ink-faint`
  - Row text stack: `layout: vertical`, `gap: 2`; meta line 11 / normal, `$ink-faint`

### Editor bar (`kZuIn` / `U4ynL` / `X5raT` / `NL2hi`)
- `width: fill_container`, `justifyContent: space_between`, alignItems center
- Padding `[$s-3, $s-5]` → **12 / 24**; bottom stroke `{bottom: 1}` in `$border`
- **Toolbar** (`gap: $s-4` = 16): eleven 16×16 `lucide` icons in `$ink-muted`, in order —
  `bold`, `italic`, `strikethrough`, `heading-1`, `heading-2`, `list`, `list-ordered`, `quote`, `link`, `undo`, `redo`
  *(On 05 Empty and 06 Locked the whole toolbar has `opacity: 0.35`.)*
- **Bar right** (`gap: $s-4`): save state (14×14 `lucide/check` in `$success`, gap `$s-2`, label **"Saved just now"** 12 / normal `$ink-muted`), `lucide/pencil` 15×15 `$ink-muted`, `lucide/trash-2` 15×15 `$ink-muted`
  *(All three are `enabled: false` on 05 Empty and 06 Locked.)*

### Editor pane
`layout: vertical`, `height: fill_container`, `width: fill_container`, `fill: $surface`.

---

## 3. `Z1T9a` — 02 Register

### Copy (verbatim)
| Element | String |
|---|---|
| Wordmark | `Papyrus` |
| Title | `Create your account` |
| Subtitle | `Free to register. You'll choose a plan on the next step.` |
| Email field label | `Email` |
| Email placeholder | `you@company.com` |
| Email hint | *(hidden — `enabled: false`; underlying text is `At least 8 characters.`)* |
| Password field label | `Password` |
| Password placeholder | `••••••••••` |
| Password hint | `At least 8 characters.` |
| Submit button | `Create account` |
| Alt text | `Already have an account?` |
| Alt link | `Log in` |
| Legal | `By creating an account you agree to the Terms and Privacy Policy.` |
| Step 1 | `1` / `Register` |
| Step 2 | `2` / `Subscribe` |
| Step 3 | `3` / `Write` |

### Layout
- Screen frame `Z1T9a`: `width: 1440`, `fill: $bg`, `layout: vertical`, `alignItems: center`, `gap: $s-7` (48), padding `[$s-8, 0, $s-9, 0]` → **64 top / 0 sides / 96 bottom**, `clip: true`
- **Auth card** (`eRN3A`): **width 460**, `layout: vertical`, `gap: $s-5` (24), `padding: $s-7` (48), radius `$radius-lg` (16), fill `$surface`, stroke `$border` @ 1
- Header block: `layout: vertical`, `gap: $s-2` (8)
- Fields block (`dQeaR`): `layout: vertical`, `gap: $s-4` (16); each Field instance `width: fill_container`
- Submit: `width: fill_container`, padding `[$s-4, $s-6]` = 16 / 32
- Alt action row: horizontal, `gap: $s-2`, `justifyContent: center`, `width: fill_container`
- **Next Steps** strip (`P58UAS`): `width: 460`, horizontal, `gap: $s-3` (12), `justifyContent: center`, alignItems center. Each step = `gap: $s-2` + 22×22 numbered circle (`cornerRadius: 100`)

### Type & color
| Element | Font / size / weight | Extra | Fill |
|---|---|---|---|
| Wordmark | `$font-display` 24 / 700 | `letterSpacing: -0.53` | `$ink` |
| Brand mark icon | `lucide/feather` 22×22 | — | `$accent-ink` |
| Title | `$font-display` 40 / 700 | `letterSpacing: -0.88`, `lineHeight: 1.1` | `$ink` |
| Subtitle | `$font-body` 15 / normal | `lineHeight: 1.6` | `$ink-muted` |
| Field label | `$font-body` 13 / 600 | — | `$ink` |
| Input value | `$font-body` 15 / normal | — | `$ink-faint` |
| Hint | `$font-body` 12 / normal | — | `$ink-muted` |
| Submit label | `$font-body` 16 / 600 | — | `$on-accent` |
| Alt text | `$font-body` 14 / normal | — | `$ink-muted` |
| Alt link | `$font-body` 14 / 600 | — | `$accent-ink` |
| Legal | `$font-body` 12 / normal | `lineHeight: 1.6`, `textAlign: center` | `$ink-faint` |
| Step number (active) | `$font-body` 11 / 700 | circle fill `$accent` | `$on-accent` |
| Step number (inactive) | `$font-body` 11 / 700 | circle fill `$border` | `$ink-muted` |
| Step label (active) | `$font-body` 13 / 600 | — | `$ink` |
| Step label (inactive) | `$font-body` 13 / normal | — | `$ink-faint` |

---

## 4. `XgBAe` — 03 Login

### Copy (verbatim)
| Element | String |
|---|---|
| Wordmark | `Papyrus` |
| Title | `Welcome back` |
| Subtitle | `Log in to get back to your documents.` |
| Email field label | `Email` |
| Email placeholder | `you@company.com` |
| Email hint | *(hidden — `enabled: false`; text `At least 8 characters.`)* |
| Password field label | `Password` |
| Password placeholder | `••••••••••` |
| Password hint | *(hidden — `enabled: false`; text `At least 8 characters.`)* |
| Submit button | `Log in` |
| Alt text | `New to Papyrus?` |
| Alt link | `Create an account` |
| Legal | *(hidden — `enabled: false`; text `By creating an account you agree to the Terms and Privacy Policy.`)* |
| Step strip | *(entire "Next Steps" strip hidden — `enabled: false`)* |

### Layout
Identical to 02 Register: screen `width: 1440`, `alignItems: center`, `gap: $s-7`, padding `[64, 0, 96, 0]`; auth card `ghfDy` **width 460**, `gap: $s-5`, `padding: $s-7`, radius `$radius-lg`, fill `$surface`, stroke `$border` @ 1. Fields block `gap: $s-4`; submit `width: fill_container`, padding `[$s-4, $s-6]`.

### Type & color
Same table as 02 Register. Notably: Title `$font-display` 40 / 700, `letterSpacing: -0.88`, `lineHeight: 1.1`, `$ink`; Subtitle 15 / normal, `lineHeight: 1.6`, `$ink-muted`; Submit label 16 / 600 `$on-accent`; Alt link 14 / 600 `$accent-ink`.

---

## 5. `ivjl1` — 04 App / Editor

### Copy (verbatim)
| Element | String |
|---|---|
| Wordmark | `Papyrus` |
| Plan badge | `Pro — active` |
| Account links | `Manage billing`, `Log out` |
| Avatar initials | `JA` |
| Sidebar title | `DOCUMENTS` |
| Sidebar new button | `New` |
| Search placeholder | `Search documents` |
| Doc 1 (selected) | `Q3 Positioning Memo` / `Edited 2 minutes ago` |
| Doc 2 | `Onboarding teardown` / `Edited yesterday` |
| Doc 3 | `Notes — customer calls` / `Edited 3 days ago` |
| Doc 4 | `Launch announcement` / `Edited last week` |
| Doc 5 | `Pricing page rewrite` / `Edited last week` |
| Save status | `Saved just now` |
| Doc title (editor) | `Q3 Positioning Memo` |
| Doc meta (editor) | `Last edited 2 minutes ago` |
| Paragraph 1 | `We keep describing what the product does. Nobody outside this building cares what it does — they care what it lets them stop worrying about.` |
| Paragraph 2 | `So the shift for Q3: lead with the worry we remove, not the feature that removes it. Every headline gets rewritten against that test.` |
| Paragraph 3 | `Three places this shows up first — the pricing page, the onboarding email, and the sales deck. I'd start with pricing, because that's where hesitation is most expensive.` |
| Paragraph 4 | `The risk is sounding vague. Concrete beats clever: name the worry in the customer's own words, then show the exact moment it disappears.` |

### Layout
- Screen: 1440 wide, `layout: vertical`, `fill: $bg`, `clip: true`. Body height **828**.
- Topbar, sidebar (**290** wide), editor bar — see §2.
- **Sheet** (`P61uc3`): `height: fill_container`, `width: fill_container`, `justifyContent: center`, padding `[$s-8, $s-6]` → **64 vertical / 32 horizontal**
- **Text column** (`EicmZ`): **max width 680**, `layout: vertical`, `gap: $s-4` (16)

### Type & color
| Element | Font / size / weight | Extra | Fill |
|---|---|---|---|
| Wordmark | `$font-display` 21 / 700 | `letterSpacing: -0.46` | `$ink` |
| Plan badge label | `$font-body` 12 / 600 | — | `$accent-ink` |
| Account links | `$font-body` 13 / normal | — | `$ink-muted` |
| Avatar initials | `$font-body` 12 / 600 | — | `$ink-muted` |
| Sidebar title | `$font-body` 12 / 700 | `letterSpacing: 0.8` | `$ink-faint` |
| "New" label | `$font-body` 12 / 600 | — | `$on-accent` |
| Search placeholder | `$font-body` 13 / normal | — | `$ink-faint` |
| Doc title (selected) | `$font-body` 14 / 600 | — | `$ink` |
| Doc title (rest) | `$font-body` 14 / 500 | — | `$ink-muted` |
| Doc meta | `$font-body` 11 / normal | — | `$ink-faint` |
| Save status | `$font-body` 12 / normal | check icon `$success` | `$ink-muted` |
| Editor doc title | `$font-display` 44 / 700 | `letterSpacing: -0.97`, `lineHeight: 1.15` | `$ink` |
| Editor doc meta | `$font-body` 13 / normal | — | `$ink-faint` |
| Body paragraph | `$font-body` 16 / normal | `lineHeight: 1.75` | `$ink` |

### Radii / borders / icons
Radii: sidebar rows & search `$radius-sm` (6); plan badge & avatar `cornerRadius: 100`. Borders: 1px `$border` on topbar bottom, sidebar right, editor bar bottom, search, selected doc row.
Icons (all `lucide`): `feather` 20, `badge-check` 14, `plus` 13, `search` 14, `ellipsis` 15, toolbar set 16 (`bold`, `italic`, `strikethrough`, `heading-1`, `heading-2`, `list`, `list-ordered`, `quote`, `link`, `undo`, `redo`), `check` 14, `pencil` 15, `trash-2` 15.

---

## 6. `Nk6Ra` — 05 App / Empty state

### Copy (verbatim)
| Element | String |
|---|---|
| Wordmark | `Papyrus` |
| Plan badge | `Pro — active` |
| Account links | `Manage billing`, `Log out` |
| Avatar initials | `JA` |
| Sidebar title | `DOCUMENTS` |
| Sidebar new button | `New` |
| Search placeholder | `Search documents` |
| **Sidebar empty note** | `Your documents will appear here.` |
| **Empty title** | `Nothing written yet` |
| **Empty body** | `Create your first document and it opens straight into the editor. It saves itself as you type.` |
| **Empty CTA** | `Create your first document` |
| Save status (hidden) | `Saved just now` — `enabled: false` |

### Layout
- Same chrome as 04. Sidebar 290 wide; doc list replaced by **Doc List Empty** (`lAl16`): `layout: vertical`, `gap: $s-2` (8), padding `[$s-5, $s-3]` → **24 vertical / 12 horizontal**, `width: fill_container`, `alignItems: center`; 20×20 `lucide/file-text` icon in `$ink-faint`, then centered note text.
- Editor toolbar dimmed: `opacity: 0.35`. Save state + rename + delete icons `enabled: false`.
- **Empty State** container (`pFdez`): `height: fill_container`, `width: fill_container`, `justifyContent: center`, `alignItems: center`, `padding: $s-8` (64)
- **Empty column** (`BGKpD`): **width 440**, `layout: vertical`, `gap: $s-4` (16), `alignItems: center`
- **Icon badge** (`Az1NY`): **60×60**, radius `$radius-lg` (16), fill `$accent-soft`, centered 26×26 `lucide/file-plus-2` in `$accent-ink`
- **CTA**: padding `[$s-4, $s-6]` = 16 / 32, radius `$radius-md` (10), fill `$accent`

### Type & color
| Element | Font / size / weight | Extra | Fill |
|---|---|---|---|
| Sidebar empty note | `$font-body` 12 / normal | `lineHeight: 1.5`, `textAlign: center` | `$ink-faint` |
| Empty title | `$font-display` 34 / 700 | `letterSpacing: -0.75`, `lineHeight: 1.15`, `textAlign: center` | `$ink` |
| Empty body | `$font-body` 15 / normal | `lineHeight: 1.6`, `textAlign: center` | `$ink-muted` |
| CTA label | `$font-body` 15 / 600 | — | `$on-accent` |

Chrome type/colors identical to §5.

---

## 7. `RFph2` — 06 App / Locked (non-subscriber gating)

### Copy (verbatim)
| Element | String |
|---|---|
| Wordmark | `Papyrus` |
| **Plan badge** | `Free account` |
| Account link | `Log out` (`Manage billing` present but `enabled: false`) |
| Avatar initials | `JA` |
| Sidebar title | `DOCUMENTS` |
| Sidebar new button | `New` (dimmed, `opacity: 0.4`) |
| Search placeholder | `Search documents` |
| Sidebar empty note | `Your documents will appear here.` |
| **Lock badge** | `Subscription required` |
| **Gate title** | `Documents are for subscribers` |
| **Gate body** | `Your account is active, but creating and editing documents needs a Papyrus Pro subscription. The server checks this on every request — nothing unlocks until Stripe confirms the payment.` |
| **Primary CTA** | `Subscribe — $12/month` |
| **Secondary CTA** | `Back to home` |
| **Gate note** | `Stripe test mode — card 4242 4242 4242 4242, any future expiry.` |
| Save status (hidden) | `Saved just now` — `enabled: false` |

### Layout
- Chrome as §2. Sidebar 290 wide with the same empty-list block as 05 (padding `[$s-5, $s-3]`, gap `$s-2`, `file-text` 20×20 `$ink-faint`).
- Toolbar `opacity: 0.35`; save state / rename / delete `enabled: false`.
- **Upgrade Gate** container (`B8Ys55`): `height/width: fill_container`, `justifyContent: center`, `alignItems: center`, `padding: $s-8` (64)
- **Gate card** (`K4uSc`): **width 520**, `layout: vertical`, `gap: $s-5` (24), `padding: $s-7` (48), radius `$radius-lg` (16), fill `$surface`, stroke `$border` @ 1
- **Lock badge** (`RWugM`): padding `[$s-1, $s-3]` = 4 / 12, `cornerRadius: 100`, `gap: $s-2`, fill `$warning-soft`, 14×14 `lucide/lock` icon in literal `#8A6A1F`
- **Gate actions** (`DvDrS`): horizontal, `gap: $s-3` (12), `width: fill_container`; both buttons padding `[$s-4, $s-6]` = 16 / 32, radius `$radius-md` (10)

### Type & color
| Element | Font / size / weight | Extra | Fill |
|---|---|---|---|
| Plan badge label | `$font-body` 12 / 600 | badge fill `$surface-sunken`, `lucide/user` 14 | `$ink-muted` |
| Lock badge label | `$font-body` 12 / 600 | badge fill `$warning-soft` | `#8A6A1F` (literal) |
| Gate title | `$font-display` 36 / 700 | `letterSpacing: -0.79`, `lineHeight: 1.12` | `$ink` |
| Gate body | `$font-body` 15 / normal | `lineHeight: 1.65` | `$ink-muted` |
| Primary CTA label | `$font-body` 15 / 600 | fill `$accent` | `$on-accent` |
| Secondary CTA label | `$font-body` 15 / 600 | fill `$surface`, stroke `$border` 1 | `$ink` |
| Gate note | `$font-body` 12 / normal | — | `$ink-faint` |

---

## 8. `t13QgV` — 07 Confirming payment

### Copy (verbatim)
| Element | String |
|---|---|
| Wordmark | `Papyrus` |
| **Title** | `Confirming your payment` |
| **Body** | `Stripe has your payment. We're waiting for its confirmation to reach our server — access is granted there, never from this page. This usually takes a second or two.` |
| **Step 1** (done) | `Payment captured by Stripe` |
| **Step 2** (done) | `Checkout session completed` |
| **Step 3** (in progress) | `Waiting for webhook confirmation` |
| **Step 4** (pending) | `Subscription activated` |
| **20s fallback note** | `Taking longer than 20 seconds? We'll check your subscription directly with Stripe and unlock it. You can safely close this page — nothing is lost.` |

### Layout
- Screen `t13QgV`: `width: 1440`, `height: 900`, `fill: $bg`, `layout: vertical`, `justifyContent: center`, `alignItems: center`, `gap: $s-6` (32), `clip: true`
- **Brand** row above the card: `gap: $s-2`, 22×22 `lucide/feather` in `$accent-ink`, wordmark `$font-display` 24 / 700, `letterSpacing: -0.53`, `$ink`
- **Confirm card** (`qeNzG`): **width 560**, `layout: vertical`, `gap: $s-5` (24), `padding: $s-7` (48), radius `$radius-lg` (16), fill `$surface`, stroke `$border` @ 1, `alignItems: center`
- **Spinner** (`JXlv5`): 56×56 frame containing an ellipse 56×56 with `innerRadius: 0.78`, `startAngle: 60`, `sweepAngle: 280`, fill `$accent-ink` (i.e. a ~78% hollow, 280° arc ring)
- **Progress bar**: track (`V2lmK`) `height: 6`, `width: fill_container`, `cornerRadius: 100`, fill `$surface-sunken`; fill bar (`yS2LT`) `width: 190`, `height: 6`, `cornerRadius: 100`, fill `$accent-ink`
- **Webhook steps** (`otfmf`): `layout: vertical`, `gap: $s-3` (12), padding `[$s-2, 0, 0, 0]` (8 top), `width: fill_container`. Each row horizontal, `gap: $s-3` (12), `alignItems: center`, 16×16 icon + label
- **Fallback note** (`Z5QQ3K`): horizontal, `gap: $s-3` (12), `padding: $s-4` (16), radius `$radius-md` (10), fill `$surface-sunken`, `width: fill_container`; 16×16 `lucide/info` in `$ink-muted`

### Step states (icons + color)
| Step | Icon (lucide, 16×16) | Icon fill | Label fill |
|---|---|---|---|
| Payment captured by Stripe | `check` | `$success` | `$ink` |
| Checkout session completed | `check` | `$success` | `$ink` |
| Waiting for webhook confirmation | `loader` | `$accent-ink` | `$ink` |
| Subscription activated | `circle` | `$ink-faint` | `$ink-faint` |

### Type & color
| Element | Font / size / weight | Extra | Fill |
|---|---|---|---|
| Title | `$font-display` 34 / 700 | `letterSpacing: -0.75`, `lineHeight: 1.15`, `textAlign: center` | `$ink` |
| Body | `$font-body` 15 / normal | `lineHeight: 1.65`, `textAlign: center` | `$ink-muted` |
| Step label | `$font-body` 14 / normal | — | `$ink` / `$ink-faint` (pending) |
| Fallback note | `$font-body` 13 / normal | `lineHeight: 1.6` | `$ink-muted` |

---

## 9. `LVABs` — 08 Delete confirmation

Base layer is the full 04 Editor screen (identical chrome, sidebar, doc list, and document body copy — see §5), with a modal overlay on top.

### Copy (verbatim)
| Element | String |
|---|---|
| **Dialog title** | `Delete “Q3 Positioning Memo”?` — note the **curly quotes** `“ ”` around the document name |
| **Dialog body** | `This removes the document and its contents from your account. It can't be undone.` |
| **Cancel button** | `Cancel` |
| **Confirm button** | `Delete document` |

### Layout
- **Modal overlay** (`J9mE4`): `layoutPosition: absolute`, `x: 0, y: 0`, **1440 × 890**, fill `#17150FA6` (ink at ~65% alpha), `justifyContent: center`, `alignItems: center`
- **Dialog** (`Xwj4n`): **width 460**, `layout: vertical`, `gap: $s-5` (24), `padding: $s-6` (32), radius `$radius-lg` (16), fill `$surface`, **no stroke**
  - Shadow: outer, `offset {x: 0, y: 24}`, `blur: 60`, `spread: -12`, color `#17150F59`
- **Dialog header** (`sccbV`): horizontal, `gap: $s-4` (16), `width: fill_container`
  - **Icon badge** (`D778X`): **40×40**, radius `$radius-md` (10), fill `$danger-soft`, centered 19×19 `lucide/trash-2` in `$danger`
  - **Dialog text** stack: vertical, `gap: $s-2` (8)
- **Dialog actions** (`tAhlg`): horizontal, `gap: $s-3` (12), `justifyContent: end`, `width: fill_container`
  - Cancel: padding `[$s-3, $s-5]` = 12 / 24, radius `$radius-md`, fill `$surface`, stroke `$border` @ 1
  - Confirm Delete: padding `[$s-3, $s-5]` = 12 / 24, radius `$radius-md`, fill `#ff675cff` (literal hex — **not** `$danger`), no stroke

### Type & color
| Element | Font / size / weight | Extra | Fill |
|---|---|---|---|
| Dialog title | `$font-body` 19 / 700 | — | `$ink` |
| Dialog body | `$font-body` 14 / normal | `lineHeight: 1.6` | `$ink-muted` |
| Cancel label | `$font-body` 14 / 600 | — | `$ink` |
| Delete label | `$font-body` 14 / 600 | — | `$ink-inverse` |

---

## 10. Implementation notes / inconsistencies found

1. **`#ff675cff` on the destructive confirm button** (08) is a raw hex, while the trash icon on the same dialog uses `$danger` (`#B4342A`). Likely should be tokenized.
2. **`#8A6A1F`** on the "Subscription required" lock badge (06) is a raw hex with no matching token (`$warning-soft` exists only for the background).
3. `Field` hints are hidden via `enabled: false` rather than a variant — some hidden instances retain stale absolute `x`/`y` and `fill_container(360)` fallbacks.
4. There is **no focus, error, filled, hover, or disabled state** defined for `Field` or either Button component. Disabled is only ever expressed as `opacity: 0.35`–`0.4` or `enabled: false`.
5. Both `$font-body` and `$font-display` resolve to **Inter**; the display/body split is semantic only.
6. Screens 04/05/06/08 have no explicit frame height (body is `828`, topbar ≈ 63 → ~891); the 08 modal overlay is hardcoded to `890`.
