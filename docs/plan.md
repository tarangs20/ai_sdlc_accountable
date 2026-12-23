# Implementation Plan: Accountable MVP Alignment

This plan brings the existing draft implementation into full alignment with `docs/intent.md`, `docs/spec.md`, and the selected **Mockup 2 (Split Command)** layout direction.

---

## Files that change

### Backend (`backend/`)
- `backend/schemas.py` — Add `FUNNEL_STAGES` (`New`, `Qualified`, `Proposal`, `Negotiation`, `Won`), keeping `ALL_STAGES` for deal stage validation.
- `backend/services.py` — Update `get_dashboard` to build the 5-stage funnel from `FUNNEL_STAGES` (excluding `Lost` from the funnel while keeping all deals queryable in `/api/deals`), and update `list_deals` so sorting by `close_date` places `NULL` values last (`nulls_last`) so late open deals appear ahead of undated deals on ascending sort.
- `backend/seed.py` — Expand sample activities from 12 to 20+ entries across `note`, `call`, `email`, and `stage_change` with overdue and upcoming follow-ups to match `docs/spec.md` §7.

### Frontend (`frontend/`)
- `frontend/src/api.ts` — Add optional `occurred_at?: string` to `updateActivity` so editing "when it happened" matches `PATCH /api/activities/{id}` in `docs/spec.md` §5.
- `frontend/src/format.ts` — Add `FUNNEL_STAGES` (5 stages, excluding `Lost`), update `STAGE_COLORS.Won` to `#047A5B` (darkened Sea Green with white text), and confirm accessible darkened text token mappings.
- `frontend/src/index.css` — Replace left-sidebar shell styling with the Mockup 2 floating top pill navigation bar (`.topbar`, `.brand-cluster`, `.pill-nav`), add Dashboard split-hero and 3-column charts/follow-ups layout styles (`.hero-grid`, `.mini-stat`, `.charts-split`), add Pipeline white board wrapper and probability progress bar styles (`.board-wrap`, `.lane`, `.prob-track`, `.prob-fill`), ensure the 4-column Pipeline board and 3-column Dashboard row fit cleanly at `1024px` without horizontal overflow (changing `minmax(260px, 1fr)` to `minmax(0, 1fr)` with tightened lane padding/gaps where needed), and align `Won` badge (`#047A5B` bg, white text) and muted/darkened brand color tokens (`#486B78`, `#9E6B00`, `#C24B27`, `#048A67`) with zero outlines/borders on cards and panels.
- `frontend/src/components/Layout.tsx` — Replace the left sidebar with a rounded white top header card containing the Accountable brand cluster and floating pill navigation (`Dashboard`, `Pipeline`, `Deals`, `Contacts`, `Organizations`) with a single active pill.
- `frontend/src/pages/DashboardPage.tsx` — Rebuild in the Split Command layout: 2×2 KPI cards on the left paired with a Recharts 5-stage tapering trapezoid sales funnel (`New`, `Qualified`, `Proposal`, `Negotiation`, `Won`) on the right; a 3-column row with the monthly Revenue Won line chart, monthly Deals Won bar chart, and Follow-ups queue (Overdue/Upcoming with immediate mark-done); and the Recent Activity list below (including activity type badges for `note`, `call`, `email`, and `stage_change`).
- `frontend/src/pages/PipelinePage.tsx` — Wrap columns in the rounded white board container with board-level Open Value and Expected Revenue totals, switch column headers to colored stage pills, add a probability progress bar on every deal card, keep late-deal highlights and `Won`/`Lost` quick actions, attach `useDroppable` to the entire column (`.lane`) rather than only the cards list so a card can be dropped anywhere in a column, and refine drop handling for empty columns and intra-column reordering.
- `frontend/src/pages/DealDetailPage.tsx` — Show `Mark won` when `stage !== 'Won'` and `Mark lost` when `stage !== 'Lost'` so deals can be marked Won or Lost from any stage (matching `docs/intent.md` and `docs/spec.md` §6.4), and pass `contacts` into `ActivityTimeline` so the pre-selected `main_contact_id` is visible and editable.
- `frontend/src/pages/DealsPage.tsx` — Configure the `close_date` column with `sortUndefined: 'last'` (mapping `null` to `undefined`) so undated deals stay at the bottom when sorting by close date in either direction.
- `frontend/src/components/ActivityTimeline.tsx` — Surface an explicit, editable Contact link selector on the "Log activity" form (pre-selecting the deal's `main_contact_id` when opened from a deal) so users can see and control dual-timeline logging, add `occurred_at` ("when it happened") inputs to both the create and edit forms so it matches `docs/intent.md` and `docs/spec.md` §5, and require confirmation via `ConfirmDeleteModal` before deleting an individual activity.

### Tests (`backend/tests/`, `frontend/src/test/`, `e2e/`)
- `backend/tests/test_api.py` — Update the funnel assertion from 6 stages to 5 (excluding `Lost`) and add unit/API tests for missing edge cases (listed in **Proof**).
- `frontend/src/test/setup.ts` — Add a lightweight `ResizeObserver` stub so Recharts `ResponsiveContainer` renders cleanly in Vitest/JSDOM.
- `frontend/src/test/format.test.tsx` — Expand helper/modal tests for `FUNNEL_STAGES`, `Won` color, `formatDate`, `localTodayIso`, and `DealFormModal` probability-override / auto `close_date` rules.
- `frontend/src/test/components.test.tsx` *(new)* — Unit tests for `Layout` pill navigation, `ActivityTimeline`, `DashboardPage`, `PipelinePage`, `ContactsPage`, and `DealDetailPage` with mocked API responses.
- `e2e/crm.spec.ts` — Expand Playwright tests to cover drag-and-drop across and within columns, sorting, editing, cascade-delete counts, dual-linked timelines, late-deal display, Won/Lost transitions from any stage, Dashboard recalculations, and reload persistence with zero console/page errors.

### Documentation (`docs/`)
- `docs/STATUS.md` — Update after implementation and verification pass to record completed changes and final test counts.

### Existing files verified as already compliant (no changes planned)
- `backend/db.py`, `backend/main.py`, `backend/tests/conftest.py` — SQLAlchemy Core schema (no raw SQL), foreign-key cascades, date-only `YYYY-MM-DD` columns, REST routes, CORS, and isolated test DB fixture already match `docs/spec.md`.
- `frontend/index.html`, `frontend/src/App.tsx`, `frontend/src/main.tsx`, `frontend/src/components/Modal.tsx`, `frontend/src/components/ConfirmDeleteModal.tsx`, `frontend/src/components/OrganizationFormModal.tsx`, `frontend/src/components/ContactFormModal.tsx`, `frontend/src/components/DealFormModal.tsx`, `frontend/src/pages/OrganizationsPage.tsx`, `frontend/src/pages/OrganizationDetailPage.tsx`, `frontend/src/pages/ContactsPage.tsx`, `frontend/src/pages/ContactDetailPage.tsx` — Already implement required CRUD, `@tanstack/react-table` sorting/search, status filter, local font bundling via `@fontsource`, inline SVG favicon (no external URLs), and delete-impact modals.
- `package.json`, `frontend/package.json`, `scripts/dev.mjs`, `scripts/test.mjs`, `e2e/playwright.config.ts` — Cross-platform root scripts and isolated E2E configuration are already in place (verified during Phase 4).

---

## Order of work

### Phase 1 — Backend & seed data alignment
1. Add `FUNNEL_STAGES` to `backend/schemas.py`, switch `get_dashboard` in `backend/services.py` to return the 5-stage funnel (`New`, `Qualified`, `Proposal`, `Negotiation`, `Won`), excluding `Lost`, and sort `NULL` `close_date` values last in `list_deals`.
2. Expand `backend/seed.py` to 20+ realistic activities (`note`, `call`, `email`, `stage_change`) covering overdue and upcoming follow-ups while keeping 7 organizations, 14 contacts, and 17 deals (with historical won/lost deals and 3 late open deals).
3. Update and expand `backend/tests/test_api.py` and run `uv run pytest`.

### Phase 2 — Design tokens & Split Command shell
1. Add `FUNNEL_STAGES` and update `STAGE_COLORS.Won` to `#047A5B` in `frontend/src/format.ts`.
2. Update `frontend/src/index.css` with Mockup 2 layout primitives (floating top pill nav, split hero, 3-column charts/follow-ups row, pipeline board wrapper, probability progress bars) and tightened brand color tokens (light mode only, no outlines/borders, no top-edge borders).
3. Refactor `frontend/src/components/Layout.tsx` from the left sidebar to the floating top pill navigation header.

### Phase 3 — Dashboard, Pipeline & Detail page updates
1. Rebuild `frontend/src/pages/DashboardPage.tsx` to match Mockup 2: split hero (2×2 KPI cards + Recharts 5-stage tapering trapezoid funnel), 3-column row (Revenue Won line chart, Deals Won bar chart, Follow-ups queue with mark-done), and Recent Activity feed.
2. Update `frontend/src/pages/PipelinePage.tsx` to match Mockup 2 (white board wrapper with Open/Expected totals, stage-pill column headers, probability progress bar on each card, reliable drop targets across empty/populated columns and intra-column reordering, `+ Add` per column, late-deal highlights, and `Won`/`Lost` quick actions).
3. Update `frontend/src/pages/DealDetailPage.tsx` so `Mark won` / `Mark lost` quick actions work from any stage (e.g., `Lost` → `Won` and `Won` → `Lost`) and pass `contacts` into `ActivityTimeline`.
4. Update `frontend/src/api.ts` and `frontend/src/components/ActivityTimeline.tsx` to display a pre-selected Contact selector when logging from a Deal (making dual-timeline linkage explicit), support creating/editing `occurred_at` ("when it happened"), and prompt with `ConfirmDeleteModal` before deleting an individual activity.
5. Update `frontend/src/pages/DealsPage.tsx` so `NULL` `close_date` values sort last via TanStack Table `sortUndefined: 'last'`.
6. Add the `ResizeObserver` stub in `frontend/src/test/setup.ts`, add/expand Vitest unit tests in `frontend/src/test/`, then run frontend tests and `tsc -b && vite build`.

### Phase 4 — End-to-end verification, visual QA & status update
1. Expand `e2e/crm.spec.ts` to cover all user workflows, drag-and-drop persistence (both cross-column and within-column), sorting, editing, cascade deletes, dual-linked timelines, and Dashboard recalculations.
2. Run `npm test` (full `pytest` + `vitest` + Playwright Chrome suite against isolated test databases).
3. Start the app with `npm run dev`, visually inspect every screen (`Dashboard`, `Pipeline`, `Deals`, `Contacts`, `Organizations`, and detail pages) in Google Chrome at both `1440×900` and `1024px` laptop width against `docs/mockups/mockup-2-split-command.html` and `.agents/skills/brand/SKILL.md`, confirm zero console/page errors and zero external network/font requests, and confirm `npm run seed` cleanly resets the local database.
4. Update `docs/STATUS.md` with the completed alignment work and verified test counts.

---

## Risks

- **Recharts 5-stage funnel rendering & visual fidelity**: Recharts' `FunnelChart` can produce awkward label clipping, collapsed slices for zero-value stages, or inconsistent tapering relative to the Mockup 2 SVG trapezoid. *Mitigation*: Enforce a minimum visual width/height for zero-value stages, use explicit contrast rules (`#073B4C` ink on Sea Green/Marigold/Coral; `#FFFFFF` on Cerulean/Won `#047A5B`), verify tooltip styling, and inspect the rendered chart in Chrome.
- **`@dnd-kit` drag-and-drop edge cases in Playwright & real mouse usage**: Using `closestCorners` can miss drops into empty columns or jitter during intra-column reordering, and Playwright pointer drags must clear the `PointerSensor` 5px activation constraint while avoiding button click propagation (`Won`/`Lost`/link). Also, the current `useDroppable` covers only `.pipeline-col-cards` rather than the entire `.lane`. *Mitigation*: Attach `useDroppable` to the full column, test both cross-column drops (including into an empty column and onto column header padding) and intra-column up/down reordering with page reloads, and tune collision detection (e.g., `pointerWithin` / `closestCenter` fallback) if drops misfire.
- **1024px laptop viewport overflow**: `docs/spec.md` §3 targets desktop/laptop viewports `>= 1024px`, but the current `.pipeline-board` uses `repeat(4, minmax(260px, 1fr))` (`>= 1088px` before container padding), which overflows horizontally at `1024px`. *Mitigation*: Use `minmax(0, 1fr)` with tighter horizontal padding/gaps below `1200px` and visually verify at `1024px` in Chrome.
- **Offline font bundling & zero external requests**: Mockup 2 HTML references Google Fonts CDN, which violates the offline constraint if copied into the app. *Mitigation*: Keep fonts loaded solely through `@fontsource/*` imports already configured in `frontend/src/index.css`; verify no external font/CDN network calls occur during browser testing.
- **Local timezone date boundaries**: Computing overdue follow-ups, late deals, and automatic `Won`/`Lost` close dates in UTC instead of local calendar date (`YYYY-MM-DD`) shifts statuses near midnight. *Mitigation*: Keep backend comparisons on `date.today()` / SQLAlchemy `Date` columns and frontend comparisons on `localTodayIso()`, and cover boundary cases (`yesterday`, `today`, `tomorrow`) in tests.
- **Cascade deletion & double-counting dual-linked activities**: Deleting a contact deletes activities linked to it even if also linked to a deal; deleting an organization must count each affected activity once even when linked to both a deleted contact and a deleted deal. *Mitigation*: Retain `distinct(activities.c.id)` in `get_organization_delete_impact` and verify exact counts in both `pytest` and E2E tests.
- **Un-debounced table search race conditions**: Organizations, Contacts, and Deals pages trigger `api.list*` on every keystroke; slower prior responses could briefly overwrite newer search results. *Mitigation*: Guard or cancel stale requests if flicker appears during testing (or keep debounce minimal so Playwright typing tests remain crisp).
- **Existing local database file retains old seed data**: `init_db` only auto-seeds an empty database, so a developer's existing `accountable.db` will still hold the previous 12 activities until reset. *Mitigation*: Run `npm run seed` after updating `backend/seed.py` and note it in `docs/STATUS.md`.
- **Windows cross-platform script execution**: `scripts/test.mjs` invokes `npm.cmd`/`npx.cmd` via `shell: isWindows` while `uv` runs directly. *Mitigation*: Keep all root commands using Node/uv with no bash syntax, and verify `npm test` and `npm run seed` succeed on Windows PowerShell.
- **Recharts `ResponsiveContainer` warnings in tests/desktop viewports**: Zero-width containers in JSDOM or narrow panes can emit console warnings/errors. *Mitigation*: Give chart wrappers explicit pixel heights, add a `ResizeObserver` stub in `frontend/src/test/setup.ts`, and enforce zero console errors in Playwright.

---

## Proof

### Backend unit & API tests (`pytest` — `backend/tests/test_api.py`)
1. **Health & Dashboard aggregation**: Returns `200 ok`; KPI totals (`open_pipeline_value`, `expected_revenue`, `won_deals_count`, `won_deals_value`, `overdue_follow_ups_count`) match underlying rows; `monthly_won` spans 6 months and includes only `Won` deals (not `Lost`); `funnel` contains exactly 5 stages `["New", "Qualified", "Proposal", "Negotiation", "Won"]` with `Lost` excluded; follow-ups split strictly into `overdue` (`< today`) and `upcoming` (`>= today`) and exclude `follow_up_done=True`.
2. **Seed data invariants**: Fresh DB auto-seeds 6–8 organizations, 14–16 contacts across all 3 statuses, 15–18 deals across all 6 stages (including historical won/lost deals and at least 2–3 late open deals), and 20+ activities (with both overdue and upcoming follow-ups). Re-running `init_db` on a non-empty DB preserves user edits.
3. **Organizations CRUD, search/sort & cascade delete**: Create, list with `?search=`, `?sort=`, `?dir=`, edit, detail includes linked contacts/deals, delete-impact counts exact contacts/deals/distinct activities (no double-count on dual-linked activity), and delete cascades cleanly.
4. **Contacts CRUD, status filter & unlink-on-delete**: Defaults to `lead`; `?status=` filters accurately; `?search=` and `?sort=` work; delete-impact reports exact `deals_unlinked` and `activities`; delete removes dual-linked activities while keeping deals intact with `main_contact_id = NULL`.
5. **Deals business rules & sorting**: Default stage probabilities (`10/25/50/75/100/0`); manual probability override persists while stage is unchanged; changing stage via both `PATCH /api/deals/{id}` and `POST /api/deals/{id}/move` resets probability to the new stage default and logs `"Moved from <Old> to <New>"` with `contact_id = main_contact_id`; moving to `Won`/`Lost` sets `close_date` to today and keeps it editable afterward; `Lost` deals remain in `GET /api/deals`; sorting by `close_date` (both `asc` and `desc`) places `NULL` close dates last.
6. **Pipeline ordering**: Creating a deal in a stage appends it to the end of that column; moving a deal within the same column persists exact `position` order without altering probability or logging a stage change; moving across columns reindexes both source and target columns.
7. **Activities CRUD, `occurred_at` & validation**: Rejects orphan create/update with neither `contact_id` nor `deal_id` (`422`); supports editing `description`, `type`, `occurred_at`, `follow_up_date`, toggling `follow_up_done`, and deleting; returns `404` on unknown IDs including `delete-impact` endpoints; rejects empty required names, negative deal value, and probability outside `0–100` (`422`).

### Frontend unit tests (`vitest` — `frontend/src/test/`)
1. **Formatting & constants (`format.test.tsx`)**: `formatCurrency` formats USD without decimals; `FUNNEL_STAGES` equals the 5 non-Lost stages; `STAGE_COLORS.Won` equals `#047A5B`; `isDealLate` flags only open deals with `close_date < localTodayIso()`; `formatDate` avoids UTC midnight off-by-one shifts; `localTodayIso` returns local `YYYY-MM-DD`.
2. **`DealFormModal` (`format.test.tsx`)**: Defaults probability to the initial stage (`defaultStage` included); updates probability when stage changes; preserves manually edited probability while stage stays unchanged; auto-sets `close_date` to today when switching to `Won` or `Lost` while remaining editable.
3. **`ConfirmDeleteModal` (`format.test.tsx`)**: Renders exact cascade-impact message and fires confirm/cancel callbacks.
4. **`Layout` (`components.test.tsx`)**: Renders floating top pill navigation with all 5 sections (`Dashboard`, `Pipeline`, `Deals`, `Contacts`, `Organizations`) and marks exactly one route active at a time.
5. **`ActivityTimeline` (`components.test.tsx`)**: Pre-selects a deal's `main_contact_id` in the log form, exposes `occurred_at` ("when it happened") on create and edit forms, allows editing manual activities, prompts with `ConfirmDeleteModal` before deleting a manual activity (cancelling leaves it intact; confirming deletes it), hides edit/delete on `stage_change` entries, and toggles follow-up done state.
6. **`DashboardPage` (`components.test.tsx`)**: Renders KPI figures, 5-stage funnel without `Lost`, Overdue vs Upcoming follow-up sections, Recent Activity with type badges, and updates state immediately when marking a follow-up done.
7. **`PipelinePage` (`components.test.tsx`)**: Renders board and per-column Open Value and Expected Revenue totals, probability progress bars, late-deal styling, and updates cards and totals immediately on `Won`/`Lost` quick action.
8. **`DealDetailPage` & `ContactsPage` (`components.test.tsx`)**: `DealDetailPage` exposes `Mark won` when `Lost` and `Mark lost` when `Won` (any stage); `ContactsPage` status filter buttons trigger filtered fetches.

### End-to-end browser tests (`@playwright/test` — `e2e/crm.spec.ts`)
Runs in installed Google Chrome against an isolated SQLite DB via `npm test` (asserting `consoleErrors` and `pageErrors` are empty throughout):
1. **Dashboard**: Lands on `/` with sample data, Split Command layout, KPI cards, Revenue Won line chart, Deals Won bar chart, 5-stage funnel (`New`..`Won`, confirming `Lost` is absent from funnel), Recent Activity, and Overdue/Upcoming follow-ups. Marks an overdue follow-up done, confirms count decrements, and verifies persistence after reload.
2. **Organizations**: Creates an organization, searches, sorts by column heading, edits fields, reloads to confirm persistence, opens detail page showing linked contacts/deals, clicks delete, verifies confirmation dialog shows exact linked counts (`contacts`, `deals`, `activities`), confirms cascade delete, and verifies linked records are removed.
3. **Contacts**: Creates a contact (default `lead`), filters by status (`All`, `Lead`, `Qualified`, `Customer`), searches, sorts, edits, opens detail page, logs a follow-up activity (confirms newest-first timeline and Dashboard appearance), and deletes a linked contact after verifying the confirmation dialog reports exact unlinked deal and deleted activity counts while the deal itself survives with no main contact.
4. **Deals**: Creates a deal, searches, sorts, edits probability manually and confirms it persists while stage stays unchanged, verifies a seeded late open deal stands out with a `Late` badge, transitions a deal to `Won` and verifies `close_date` defaults to today, probability resets to `100%`, and `"Moved from ... to Won"` appears newest-first in the timeline and Dashboard Recent Activity; verifies switching a closed deal (`Won` ↔ `Lost`) works from its detail page and closed deals remain viewable in the Deals table.
5. **Pipeline**: Verifies board and column Open Value / Expected Revenue totals match displayed cards; adds a new deal straight into a column at that stage; **drags a card across columns** and verifies stage, default probability, immediate total recalculation, stage-change timeline entry, and persistence after reload; **drags a card within the same column** (up and down) and verifies exact position persists after reload; marks cards `Won` and `Lost` via card quick actions and verifies immediate board removal, recalculated totals, Dashboard reflection, and visibility in the Deals table.
6. **Dual-linked activity timeline**: Logs an activity from a Deal that has a `main_contact_id` (pre-selected), confirms it appears newest-first on both the Deal timeline and the Contact timeline, edits the activity (including `occurred_at`), cancels an activity delete confirmation to verify it stays, then confirms delete and verifies removal from both timelines.
7. **Reset, offline & visual smoke check (manual gate)**: Run `npm run seed` to confirm sample data resets cleanly, launch via `npm run dev`, verify zero external font/CDN network requests, inspect every screen in Chrome by eye at `1440×900` and `1024px` width against Mockup 2 and `.agents/skills/brand/SKILL.md` (offline fonts, borderless cards, colors, no horizontal overflow, zero console errors).
