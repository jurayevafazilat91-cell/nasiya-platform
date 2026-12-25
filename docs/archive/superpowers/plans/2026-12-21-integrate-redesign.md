# Integrate Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restyle every page of Nasiya Platform into the "Integrate" dashboard look with motion, without changing business logic.

**Architecture:** Design tokens in `app/globals.css`; small presentational components in `components/ui.tsx`; motion in a few client components (`components/motion.tsx`, charts, nav). Store layout renders a dark `TopBar`; each page starts with a `PageHero` joined to it.

**Tech Stack:** Next 16.5, React 19.3, Tailwind 4.3, next-intl, `motion@15.0.3`, `lucide-react@1.94.0`, Mulish via `next/font/google`.

**Spec:** `docs/archive/superpowers/specs/2026-12-21-integrate-redesign-design.md`

## Global Constraints

- Real data only; no sample numbers anywhere.
- No change to services, permissions, validation or server actions.
- `MotionConfig reducedMotion="user"` wraps the app; CSS keyframe animations stop under `prefers-reduced-motion: reduce`.
- uz/ru message keys stay identical; Uzbek uses ʻ/ʼ, never ASCII `'` between letters.
- Brand violet keeps the `brand-*` names (`brand-500 #7C5CFC`).
- Exact dependency pins: `motion@15.0.3`, `lucide-react@1.94.0`.

## Review Focus

- Member without `staff.manage` opens the overview → sees info tiles, no crash (listStaff would throw).
- Store with zero branches / one role / no staff besides owner → charts render empty states, no divide-by-zero.
- Long Russian labels and long names → nav scrolls, table scrolls horizontally, nothing overflows the viewport at 375px.
- Keyboard user → every link/button in the dark panel has a visible focus ring.
- Reduced-motion user → numbers show final values immediately, no transforms.

---

### Task 1: Tokens, font, dependencies, motion provider

**Files:** Modify `package.json`, `app/globals.css`, `app/layout.tsx`. Create `components/motion.tsx`.

**Produces:** `MotionProvider`, `Reveal({delay?, className, children})`, `Stagger({className, children})` + `StaggerItem`, `CountUp({value})` (client, `components/motion.tsx`); Tailwind colours `ink-950/900/800/700`, `canvas`, `muted`, violet `brand-*`; utilities `.stripes`, `.shimmer`.

- [ ] Install exact pins; root layout: Mulish (latin, latin-ext, cyrillic) as `--font-sans`, `MotionProvider`, container `max-w-[1360px] p-2 sm:p-4`, SiteHeader removed.
- [ ] `npm run typecheck` passes.

### Task 2: Shell — TopBar, StoreNav, PageHero, UI kit, forms

**Files:** Create `components/top-bar.tsx`, `components/page-hero.tsx`, `components/ui.tsx` (Card, CardHeader, Badge, Avatar, InfoTile, ActionTile, ArrowLink, KpiCard), `components/locale-switch.tsx`. Modify `components/store-nav.tsx`, `app/app/[slug]/layout.tsx`, `components/form.tsx`. Delete `components/site-header.tsx`.

**Interfaces:** `TopBar({nav?: ReactNode, joined?: boolean})`; `PageHero({title, breadcrumb?: {href,label}[], badge?, actions?, children?, joined?: boolean})`; `Badge({tone: "violet"|"green"|"amber"|"blue"|"pink"|"gray", dot?, children})`; `Avatar({name, size?})`.

- [ ] Typecheck + lint pass.

### Task 3: Dashboard data helpers (TDD)

**Files:** Create `lib/dashboard.ts`, `tests/unit/dashboard.test.ts`.

**Produces:** `greetingKey(date: Date, timeZone = "Asia/Tashkent"): "morning"|"afternoon"|"evening"|"night"` (05–11, 12–16, 17–21, else night); `roleShares(roles: {label: string; members: number}[], top = 3): {label, members, percent}[]` (sorted desc, zero-member roles dropped, percent of the sum of all members rounded, `[]` when total 0); `initials(name: string): string` (first letters of first two words, upper-case, "?" when empty).

- [ ] Tests: `greetingKey(new Date("2026-12-21T03:00:00Z"))` → `"morning"` (08:00 Tashkent); `"2026-12-21T20:00:00Z"` → `"night"`; `roleShares([{label:"A",members:3},{label:"B",members:1},{label:"C",members:0}])` → `[{A,3,75},{B,1,25}]`; `roleShares([])` → `[]`; `initials("ali valiyev")` → `"AV"`, `initials("  ")` → `"?"`.
- [ ] Run fail → implement → `npx vitest run tests/unit/dashboard.test.ts` passes.

### Task 4: Charts

**Files:** Create `components/charts.tsx` (client): `BarChart({bars: {label, value}[], summary})`, `BubbleChart({items: {label, percent}[], summary})`. Callers render an empty state when there is no data.

### Task 5: Pages

**Files:** Modify every page listed in the spec (§Pages), `app/(auth)/layout.tsx`, loading/error/not-found, `messages/uz.json`, `messages/ru.json`.

- [ ] Overview uses `listStaff/listRoles/listBranches` only with `staff.manage`; branch tile only with `store.settings`.
- [ ] Staff list filters by `?status=active|inactive` server-side.
- [ ] Staff detail prev/next among `members.filter(m => m.canManage)`.
- [ ] `npm test`, typecheck, lint pass.

### Task 6: Browser verification

- [ ] Start dev server, walk every page at 1280px and 375px, check console, focus, reduced motion; screenshots.
