# Admin UI — Responsive, Accessibility & Test Coverage Plan

**Agent:** D (responsive / a11y / coverage)  
**Branch:** `phase-31-ui-a4-admin-ui-tests`  
**Base SHA:** `6e4d2d8dea3acdd959b124e4a0f6b6d361daa850`  
**Mode:** Planning only — no production component edits; no invented tests against missing APIs/UI.

---

## 1. Baseline audit (this SHA)

### 1.1 Composition

| Piece | Path | Role today |
| --- | --- | --- |
| Page composer | `src/components/pages/AdminPage.tsx` | `useAdminWorkspace` + provider; wires shell, compact `AdminHeroBar`, command palette, section views |
| Shell | `src/components/shells/AdminShell.tsx` | Top bar: brand, section nav, user chip, logout; `<main id="admin-main-content">` |
| Hero / toolbar | `src/components/admin/layout/AdminHeroBar.tsx` | Compact toolbar (greeting, section chip, search, Refresh, ⌘K) |
| Nav keys | `src/components/admin/navConfig.tsx` | 11 `AdminSection` pills |
| Section titles | `src/components/admin/sectionMeta.tsx` | Titles/icons for hero chip |
| Dashboard | `src/components/admin/views/DashboardView.tsx` | Slicers + KPI/charts/insights; em-dash when data missing |
| Workspace | `src/components/admin/hooks/useAdminWorkspace.ts` | Load, `isLoading`, toasts on failure, ⌘/Ctrl+K palette |
| Comparison | `src/components/shells/StudentShell.tsx` | Sidebar collapse + mobile drawer + `aria-current="page"` (not used by Admin today) |

### 1.2 Section navigation (current)

- **&lt; md:** `<select aria-label="Workspace sections">` with `sr-only` “Workspace section”.
- **≥ md:** `role="tablist"` + `role="tab"` + `aria-selected` (not `aria-current`).
- Active section drives which view mounts in `AdminPage` (no URL routes).
- Pill overflow: horizontal scroll on the track — high risk at 1024 and dense nav counts.

### 1.3 Sidebar / drawer (current vs expected)

**On this base, Admin has no sidebar expand/collapse and no mobile drawer.**  
Those patterns exist only on `StudentShell` (`useStudentNavCollapsed`, `aria-expanded` on open-menu, overlay, focusable close).

Treat sidebar/drawer coverage as **post–Agents A–C** acceptance tests. Until those land, do **not** add Playwright/RTL assertions for Admin drawer/sidebar controls.

### 1.4 Search label per section (current)

`AdminHeroBar` (compact + full) hardcodes:

- `placeholder="Search students…"`
- `aria-label="Search students"`

`sectionMeta` / `navConfig` do **not** define per-section search copy. Expect Agents A–C (or a follow-on) to wire section-aware labels; tests below mark this as **gap → re-audit**.

### 1.5 Refresh, command palette, logout (current)

| Action | Behavior | A11y notes |
| --- | --- | --- |
| Refresh | Hero button → `loadAdminData`; disabled while `isLoading`; Enter in search also refreshes | Compact: label becomes `…` while loading (weak for SR) |
| Command palette | Button “⌘K”; `Ctrl/Meta+K` toggles; skipped if focus in input/textarea/select when opening | Dialog has `title` / `description` (sr-only via `CommandDialog`) |
| Logout | Shell button `aria-label="Log out"` → `clearAuth` + `onLogout` | Visible “Log out” text present |

Palette actions today: jump to each `adminNavItems` section; “Refresh Data”; “Check Database Health”.

### 1.6 Dashboard states (current)

| State | Reality on base | Test approach |
| --- | --- | --- |
| Loading | Global `isLoading`; Refresh disabled / “…”; **no** dashboard skeleton/busy region | Assert Refresh disabled + optional `aria-busy` if A–C add it |
| Populated | Overview/metrics/KPIs/charts/insights render with numbers | Mock fulfilled admin fetch helpers |
| Empty | Insights: “No breakdown yet.”; MiniStat/KPI show `—` when null; waitlist can be 0 with copy “Waitlist clear…” | Assert empty copy + em-dashes without requiring new APIs |
| Error | Partial failures → toast; catch-all toast; UI still renders with fallbacks | Assert toast / residual `—` — **not** a dedicated error panel (unless A–C add one) |

No admin UI unit/e2e tests exist on this base (`*.test.ts` coverage is practice/lib only).

---

## 2. Test plan (after A–C integrate)

Do not implement against APIs/UI that do not exist yet. Prefer RTL + mocked workspace context for shell/hero/dashboard chrome; Playwright smoke only when auth + API fixtures exist.

### 2.1 Navigation & chrome

| ID | Case | Base today | Post A–C |
| --- | --- | --- | --- |
| N1 | Selecting each of 11 sections mounts the matching view | Pill/select | Sidebar link or equivalent |
| N2 | Active section indicated to AT | `aria-selected` on tabs | Prefer `aria-current="page"` if sidebar links (match StudentShell) |
| N3 | Mobile section switching | `<select>` &lt; md | Drawer nav + close on navigate |
| N4 | Sidebar expand/collapse (desktop) | **N/A** | Toggle persists; `aria-label` Show/Hide; collapsed `aria-hidden` or removed from a11y tree |
| N5 | Mobile drawer open/close | **N/A** | Open control `aria-expanded`; overlay dismiss; Escape closes; focus return |
| N6 | Pill/sidebar overflow at narrow laptop | Scroll track | Re-check after nav redesign |

### 2.2 Active section + search label

| ID | Case | Notes |
| --- | --- | --- |
| S1 | Hero/section chip shows `sectionMeta[section].title` | Already true for visible chip ≥ sm |
| S2 | Search `aria-label` / placeholder match active section | **Fails on base** (always “Search students”); gate on A–C fix |
| S3 | Search Enter triggers refresh | Keep regression |
| S4 | Changing section does not leave stale search semantics | If search value is shared state, document whether clear-on-nav is required |

### 2.3 Refresh, palette, logout

| ID | Case | Notes |
| --- | --- | --- |
| A1 | Refresh calls load; disabled while loading | Mock `loadAdminData` |
| A2 | ⌘K / Ctrl+K opens palette; second toggle closes | Skip when focus in text field (current guard) |
| A3 | Palette button opens same dialog | Add accessible name if button becomes icon-only |
| A4 | Palette Navigation items call `setSection` and close | One smoke per group is enough |
| A5 | Palette “Refresh Data” / “Check Database Health” | Mock handlers; no live DB required |
| A6 | Logout clears auth and invokes `onLogout` | Spy `clearAuth` / prop |

### 2.4 Dashboard populated / loading / empty / error

| ID | Case | Fixture |
| --- | --- | --- |
| D1 | Populated KPIs + charts + insights rows | Mock overview/metrics/monthlyKpis/roleSplit/activity |
| D2 | Loading: Refresh disabled; no crash | `isLoading: true` |
| D3 | Empty insights copy | `roleSplitInsights` empty arrays |
| D4 | Null overview → `—` in snapshot/KPI tiles | `overview: null`, `metrics: null` |
| D5 | Partial/critical load failure surfaces toast | Mock `Promise.allSettled` reject path in hook test (not UI invention) |
| D6 | Slicer summary updates when filters change | Existing slicer logic; reuse unit helpers if present |
| D7 | Waitlist tiles: text + colour (not colour-only) | Labels “WL pending/approved/rejected” already present |

### 2.5 Suggested stub file list (add only after UI contracts stabilize)

Do **not** create failing suites on this base. After A–C merge, add:

```
src/components/shells/AdminShell.test.tsx          # nav select/tabs or sidebar/drawer; logout; landmarks
src/components/admin/layout/AdminHeroBar.test.tsx  # section title; search label; refresh; open command
src/components/admin/views/DashboardView.test.tsx  # populated / empty / em-dash; slicer summary smoke
src/components/admin/hooks/useAdminWorkspace.test.ts  # ⌘K; load toast paths (optional)
qa-artifacts/admin-ui/playwright/admin-shell.smoke.spec.ts  # viewport matrix + auth fixture (optional)
```

Optional visual checklist (manual): `qa-artifacts/admin-ui/VIEWPORT_MATRIX.md` filled during smoke.

---

## 3. Accessibility checklist

Use against current base now; re-run after A–C.

### Landmarks & structure

- [x] Admin top chrome: `<nav aria-label="Admin">`
- [x] Main: `<main id="admin-main-content" tabIndex={-1}>`
- [ ] Skip link to `#admin-main-content` (missing on Admin; Student also lacks — note only)
- [ ] If sidebar lands: `<aside>` / `<nav aria-label="Primary">` like StudentShell
- [x] Compact hero: `<header>`
- [x] Command dialog: titled + described (sr-only header)

### Active / expanded state

- [x] Desktop pills: `aria-selected` on tabs
- [ ] Prefer documenting whether tabs need `aria-controls` / tabpanels (currently views are not tabpanels)
- [ ] Post A–C sidebar: `aria-current="page"` on active item
- [ ] Post A–C drawer: open button `aria-expanded`; close control named
- [x] StudentShell reference: hide/show menu labels + `aria-expanded` on mobile open

### Icon buttons & names

- [x] Logout: named
- [ ] Compact ⌘K: visible text only — OK; if icon-only later, require `aria-label="Open command palette"`
- [ ] Compact Refresh while loading shows `…` — improve to “Refreshing” / `aria-busy`
- [x] Decorative icons in shell/hero: mostly `aria-hidden`
- [ ] KPI cards as `role="button"`: need accessible name beyond unlabeled value (label text is visible — OK if announced)

### Keyboard

- [x] Pill tabs: native buttons
- [x] Select: native
- [x] ⌘/Ctrl+K palette; Escape closes dialog (Radix)
- [x] Interactive KPI / insight cards: Enter/Space
- [ ] Post A–C: drawer focus trap + restore focus to menu button
- [ ] Tab order: brand → nav → user → hero search → refresh → content at 390 and 1440

### Focus visibility

- [ ] Spot-check `focus-visible` rings on Admin pills (custom classes; verify contrast on primary active state)
- [x] KpiStatCard interactive: `focus-visible:ring-2`
- [ ] Ensure mobile select and drawer controls meet 3:1 focus indicator

### Contrast

- [ ] Active pill: primary bg + primary-foreground
- [ ] Muted meta text on slate/cream (`text-[10px]` / `text-slate-500`) at WCAG AA for UI text where required
- [ ] Waitlist amber/emerald/red numeric tiles on white — verify AA for text colours used

### Colour-only status

- [x] `StatusBadge` includes text (`approved` / event type)
- [x] Dashboard WL tiles include text labels + colour accent
- [ ] Chart series: confirm tooltips/legends remain text-accessible (recharts) after A–C polish

---

## 4. Viewport matrix

Manual or Playwright `page.setViewportSize` smoke after A–C. Pass = no horizontal page clip of primary actions; nav usable; hero search + Refresh reachable; dashboard grid readable.

| Viewport | Intent | Focus checks |
| --- | --- | --- |
| **1440×900** | Desktop wide | Full pill/sidebar; dashboard 12-col; hero chip + search |
| **1280×720** | Laptop | Pill scroll or collapsed sidebar; KPI 6-col wrap |
| **1024×768** | Tablet landscape / `lg` edge | StudentShell sidebar breakpoint is `lg`; Admin pills still `md+` — watch mismatch if Admin adopts Student breakpoints |
| **768×1024** | Tablet portrait | Admin uses **select** (&lt; md = 768); confirm touch target ≥ 44px (`min-h-11` on select today) |
| **390×844** | Mobile | Select nav; stacked hero; logout still reachable; drawer if A–C add it |

### Per-viewport smoke script (manual)

1. Log in as admin (or storybook/harness if added).  
2. Cycle Dashboard → Students → Access → back.  
3. Open command palette (button + shortcut).  
4. Trigger Refresh; confirm disabled while loading.  
5. Log out.  
6. Dashboard: note populated vs `—` vs empty insights.  
7. Post A–C: toggle sidebar; open/close drawer; Escape; overlay click.

---

## 5. Re-audit after Agents A–C land

| Area | Why re-audit |
| --- | --- |
| Shell layout | Pill/select may become sidebar + drawer; landmarks/`aria-*` change |
| Breakpoints | Student uses `lg` for drawer; Admin uses `md` for pills — align tests to final tokens |
| Search copy | Per-section labels likely land with hero work |
| Active state | Switch assertions from `aria-selected` to `aria-current` if links replace tabs |
| Loading/error UI | Skeletons / inline errors may replace toast-only failures |
| Command palette entry | Icon-only or moved into sidebar footer |
| New sections | IA docs mention more areas; update `navConfig` length expectations |
| Focus management | Drawer focus trap must be verified |
| Dashboard polish | Chart/KPI density changes may break viewport expectations |
| Auth role | `super_admin` SPA collapse called out in ops docs — confirm AdminPage still mounts |

**Integration risks**

1. **False-fail tests** if written now against sidebar/drawer or per-section search.  
2. **Breakpoint drift** between Admin and StudentShell (`md` vs `lg`).  
3. **Tab vs navigation semantics** (`role="tablist"` without panels vs real links).  
4. **Toast-only errors** hard to assert in e2e without sonner hooks.  
5. **Shared `search` state** across sections may confuse “search label per section” tests.  
6. **No URL deep-links** — Playwright must drive section via UI, not routes.  
7. **Partial `Promise.allSettled` success** can look “empty” without being an error state.

---

## 6. Confirmation (Agent D)

- Audited Admin flows on base `6e4d2d8dea3acdd959b124e4a0f6b6d361daa850` only.  
- **Did not edit** production components under `src/`.  
- This file is the sole planning artifact for responsive/a11y/coverage on this branch.  
- Implementation of tests waits until Agents A–C integrate (and contracts above stabilize).
