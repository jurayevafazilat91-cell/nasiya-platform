# Redesign: "Integrate" dashboard look for the whole site

Date: 2026-12-21 · Status: awaiting owner approval · Reference: https://dribbble.com/shots/25284960-Integrate-Client-Dashboard-UI-Design-for-SaaS

## Intent

The owner wants Nasiya Platform to look and feel like the Phenomenon Studio "Integrate" dashboard,
as closely as our real features allow, with rich motion. Every existing page moves to the new look;
no business logic, permission or data rule changes.

Owner decisions (2026-12-21): violet accent replaces teal; dashboard widgets show **real data
only** (no sample numbers); animations use the **`motion`** library.

This overrides `nasiya-platform-master-prompt.md` §8.1 ("avoid excessive animation") at the owner's
request. Motion still switches off for users who ask the OS for reduced motion.

## Reference analysis

- **Dark panel on top of every page**: near-black navy (`#0B0D17`), 24px radius. Row 1: logo
  (violet rounded square + wordmark), centred pill navigation (active pill = lighter navy), round
  outlined icon buttons + avatar on the right. Below: large white page title (28–32px, bold), page
  actions on the right (violet "＋ New …" button, date chip), optional row of filter chips with
  coloured dots, or translucent stat cards with round icon badges.
- **Canvas**: light grey (`#EEF0F3`) page; white cards (16–20px radius, no border, faint shadow);
  card title 15px semibold + 12px grey subtitle; small outlined dropdown chip on the right.
- **KPI card**: title, grey "compared to…" caption, 36–40px bold number, small ±% pill.
- **Action tiles**: big square tiles (green "Check in", black "Check out") with icon + label.
- **Table**: grey rounded header row, 12px grey headings, avatar + name, soft status badges
  (violet New, amber Checked-in, green Confirmed, blue Checked-out, pink Cancelled), square
  outlined ↗ button per row (black when hovered/active).
- **Info tiles**: light grey boxes, 12px grey label over a bold value.
- **Charts**: rounded-top bars (one striped violet bar), overlapping bubbles (dark, violet, light violet).
- **Detail page**: breadcrumb under the title, status badge beside it, ‹ › to step between records.
- **Primary in-card CTA**: black, full width, "Label ↗".
- **Type**: Mulish-like rounded geometric sans.

## Goals / non-goals / anti-goals

Goals: one coherent design system (tokens + a small set of components) applied to every page:
home, all auth pages, store chooser, new store, store overview, staff list/detail, roles list/detail,
branches, loading, error, not-found. Motion throughout. Works at phone, tablet and desktop widths.

Non-goals: dark mode; new business features; search, mail and notification buttons (no feature
behind them yet; the owner was told); avatar images (initials instead).

Anti-goals: fabricated numbers anywhere (dashboard and marketing visuals alike); buttons that do
nothing; motion that blocks input or ignores reduced-motion; losing keyboard access, focus
visibility, labels or contrast; any change to authorization or validation.

## Constraints

- Next 16.5 App Router, React 19.3, Tailwind 4.3, next-intl (uz/ru, cookie locale), server
  components by default. Uzbek uses ʻ/ʼ (U+02BB/U+02BC); Russian needs Cyrillic.
- Store pages are permission-aware; the layout only hides links, each page re-checks.
- Message files must keep identical keys (unit test).
- New dependencies, pinned exactly like the rest: `motion@15.0.3`, `lucide-react@1.94.0`
  (icons; shadcn/ui, planned in DECISIONS, uses it too).
- Font: Mulish via `next/font/google`, subsets latin, latin-ext, cyrillic (checked in the
  installed font data).

## Approaches considered

**How the dark panel is split between layout and page** (the one structural choice):

1. **Chosen: layout renders the top bar, the page renders a hero that joins it.** The store layout
   owns the dark top bar (logo, nav, locale, account), rounded at the top; every page starts with
   `<PageHero>` (title, breadcrumb, badge, actions, chips), same colour, rounded at the bottom, so
   they read as one panel. The nav persists across navigations, so its active pill can slide.
2. Each page renders the whole panel: simplest mentally, but every page fetches nav permissions
   again and the nav remounts on each navigation, so nothing can slide between pages.
3. A parallel-route `@hero` slot: framework-native, but doubles the route files and adds
   `default.tsx` edge cases for little gain.

**Motion**: the owner chose `motion` over CSS-only. React 19.3 `<ViewTransition>` (no config
needed in this Next version) is used only for one shared-element morph (staff name in the list →
title on the staff page) and kept only if it behaves well in verification.

## Design

### Tokens (`app/globals.css` `@theme`)

- `--font-sans`: Mulish.
- `ink-950 #0B0D17` (panel), `ink-900 #141827` (cards on dark), `ink-800 #1E2234` (active pill,
  chips), `ink-700 #2B3047` (outlines on dark); `canvas #EEF0F3`; `muted #F5F6F8` (info tiles,
  table header, inputs).
- Brand violet replaces teal under the same names so existing classes keep working:
  `brand-50 #F4F1FF`, `100 #E9E3FF`, `200 #D3C8FF`, `300 #B5A3FF`, `400 #9A82FF`,
  `500 #7C5CFC`, `600 #6A48F0`, `700 #5936D6`, `800 #482BAE`.
- Status tones (soft background / strong text): green, amber, blue, pink, violet, grey.
- Radii: cards `rounded-2xl`, panel `rounded-3xl`, buttons/inputs `rounded-xl`, chips `rounded-full`.

### Shell

- Root layout: providers (`NextIntlClientProvider`, `MotionConfig reducedMotion="user"`), the
  Mulish font, a centred container (`max-w-[1360px]`, 8–16px page padding). The global
  `SiteHeader` leaves the root layout.
- `TopBar` (server): logo + wordmark, optional `nav` slot, locale switch (segmented UZ/RU with a
  sliding pill), then account: signed in → initials avatar, name (≥ md), round sign-out icon
  button with an accessible label, plus a "Dashboard" link outside the store; signed out →
  sign-in link + violet sign-up button.
- `StoreNav` (client): pill links on the dark bar; the active pill slides (`layoutId`). Below
  `lg` it becomes its own horizontally scrolling row under the logo row. Same permission
  filtering as today.
- `PageHero`: `title`, optional `breadcrumb` (links), `badge`, `actions`, `children` (chips /
  stat row). Entrance: title fades up with slight blur, then actions and chips in sequence.
- Page families: store layout = top bar + page hero; home, store chooser, new store and
  not-found render `TopBar` + `PageHero` themselves; auth layout = dark panel (top bar, tagline)
  with the white form card overlapping its lower edge.

### Components (`components/ui/`)

`Card` (+ header with title/subtitle/action) · `Badge` (tone, optional dot) · `Avatar` (initials,
colour picked deterministically from the name) · `KpiCard` (title, caption, animated number) ·
`InfoTile` · `ActionTile` (large green or black tile link) · `ArrowLink` (square ↗ button,
fills black and turns on hover) · `BarChart` (div bars, rounded tops, one striped bar style,
numbers on top, visually hidden summary) · `BubbleChart` (three overlapping circles with % and
label, summary text for screen readers) · `CountUp` · `Reveal`/`Stagger` (entrance wrappers) ·
`FilterChips` (links with `?status=`, active chip slides) · table styles (grey rounded header
row, row hover, horizontal scroll on small screens).

Forms (`components/form.tsx`, same API): inputs on `muted` background, violet focus ring;
custom black checkboxes (native input, styled); primary submit = black full-width "Label ↗"
with press feedback; compact submit = outlined; error/notice messages animate in.

### Pages

- **Home**: tall dark hero — headline, lead, violet CTA; floating, gently bobbing feature cards
  (schedule, roles, audit — today's three points, no numbers). Below, three white feature cards.
- **Auth pages** (sign-in, staff sign-in, sign-up, reset, change password): new layout only;
  each page keeps its content; links restyled.
- **Store chooser / new store**: hero + store cards with ↗ / form card.
- **Store overview** (hero: "Good morning, {name}!" by Asia/Tashkent time, today's date chip,
  violet "＋ Add staff" when allowed):
  - With `staff.manage`: action tiles (green "New staff member" → staff form, black "New
    branch" → branches form, the latter only with `store.settings`); KPI cards — active staff
    (caption: total / inactive), active branches (of total), roles (of which custom); bar chart
    "Staff by branch" (members per branch; members with no branch limit counted as "All
    branches"); table "Staff" (first 5: avatar, name, phone, roles, status badge, ↗); bubble
    chart "Roles" (top three roles by members, % of members).
  - Without it: info tiles (store address, your roles) and the current phase note.
- **Staff list**: hero with chips All / Active / Inactive (counts) and violet "＋ Add staff";
  table card; "New staff member" form card (`id="add"`).
- **Staff member**: hero with breadcrumb Staff › name, status badge, ‹ › to the previous/next
  manageable member; left: access form; right: profile card (avatar, info tiles: phone, status,
  roles, branches), password reset card, activate/deactivate card.
- **Roles list / role**: hero; table (name, System/Custom badge, permissions, members, ↗ for
  custom); create form card. Role page: breadcrumb, edit form card, delete card.
- **Branches**: hero with "＋ New branch"; branch cards (rename form, status badge,
  activate/deactivate); add form card.
- **Loading**: skeleton of hero + cards with shimmer. **Error**: card with retry.
  **Not found**: hero + link home.

### Motion (all under `reducedMotion="user"`; transforms off, opacity kept)

Page entrance (title fade-up + blur 4→0, 0.5s, ease-out `[0.22,1,0.36,1]`), staggered cards
(60ms), sliding nav / locale / chip pills (spring 400/32), numbers counting up on view (0.9s),
bars growing from the baseline with stagger, bubbles popping in with spring, slow moving
stripes on the striped bar, table rows sliding in, ↗ turning 45° on hover, buttons pressing to
0.97, form messages expanding in, floating hero cards on the home page, shimmer skeletons,
optional staff-name morph with `<ViewTransition>`.

### Copy

New uz/ru keys for greetings, dashboard titles, table headings, chips, breadcrumbs, prev/next
labels, account menu, home features and the auth tagline; Uzbek uses ʻ/ʼ.

## Verification

Typecheck, lint, unit tests (plus small tests for the greeting hour bucket and the role-share
percentages), then the running app in the browser: every page at desktop and phone width,
keyboard focus, and reduced motion.

## Left to the builder

Exact spacing values, icon choice per spot, chart sizing, and copy wording within the keys above.
