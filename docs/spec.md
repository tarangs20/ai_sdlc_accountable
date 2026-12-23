# Specification: the Accountable MVP

## Concerns

1. **Offline Requirement vs. Google Fonts CDN**: `docs/intent.md` requires Accountable to work with no internet connection, while `.agents/skills/brand/SKILL.md` specifies `Instrument Sans`, `Instrument Serif`, and `JetBrains Mono` from Google Fonts. Loading fonts solely from a CDN will fall back to system fonts offline. **Mitigation**: Bundle the three font families locally in `frontend/` (e.g., via `@fontsource` packages or local `.woff2` assets) so brand typography renders identically offline.
2. **Five Funnel Stages Mapped to Brand Colors**: The sales funnel displays five stages (`New`, `Qualified`, `Proposal`, `Negotiation`, `Won`; `Lost` is excluded from the funnel). **Color mapping**: Use `Sea Green` (`#06D6A0`), `Marigold` (`#FFC145`), `Coral` (`#F78C6B`), and `Cerulean` (`#118AB2`) for the four open stages in order, and a darkened `Sea Green` (`#047A5B` with white text) for `Won`. `Raspberry` (`#EF476F`) is reserved for overdue follow-ups, late deals, the `Lost` badge in tables/detail pages, and destructive actions.
3. **Local Date Handling for Overdue Deals, Follow-ups, and Auto Close Dates**: "Overdue" follow-ups (`< today`), "Upcoming" follow-ups (`>= today`), late open deals (`close_date < today`), and automatic `close_date = today` on `Won`/`Lost` transitions all depend on the user's local calendar date. Storing `close_date` and `follow_up_date` as date-only values (`YYYY-MM-DD`) rather than UTC timestamps prevents midnight timezone shifts.
4. **Pipeline Card Position Persistence**: Cards dropped anywhere in a column—including reordered within the same column—must retain their exact order after refresh. This requires a persisted `position` column on `deals` and atomic reorder updates on drop.
5. **Cascade Deletion vs. Dual-Linked Activities**: An activity can link to both a contact and a deal. Under the agreed rules, deleting an organization cascade-deletes its contacts, deals, and all their activities; deleting a contact deletes its linked activities (even if also linked to a deal) and unlinks `main_contact_id` on deals; deleting a deal deletes its linked activities. Deletion confirmation dialogs must query exact affected counts from the backend before confirming.
6. **Cross-Platform Root Scripts (`Mac`, `Linux`, `Windows`)**: `npm run dev`, `npm test`, and `npm run seed` must run identically across all three OSes without bash-only syntax or OS-specific virtualenv paths. Use cross-platform Node scripts and `uv run` in the root `package.json`.

---

## 1. Overview & Scope

Accountable MVP is a single-user, local-first sales CRM running on the user's own computer. It manages **Organizations**, **Contacts** (leads, qualified contacts, and customers), **Deals**, **Activities/Follow-ups**, a **Pipeline** board, and a **Dashboard**.

### Out of Scope for MVP
- Authentication, user accounts, or multi-user permissions
- Dark mode or mobile/phone layouts (light mode, desktop/laptop viewports only)
- AI features, email/calendar/phone integrations, or external sync
- Currencies other than US dollars (`$`)
- Custom reports beyond the Dashboard, tags, custom fields, customizable pipeline stages, or CSV/data import and export

---

## 2. Architecture & Tech Stack

Aligned with `docs/TECH_STACK.md`:

- **Frontend (`frontend/`)**: React + TypeScript + Vite, inside an npm workspace.
  - **Tables**: `@tanstack/react-table` for sorting and searching.
  - **Charts**: `recharts` for the Dashboard line chart, bar chart, and sales funnel visualization.
  - **Drag & Drop**: `@dnd-kit/core` and `@dnd-kit/sortable` for the Pipeline board.
  - **Icons**: `lucide-react` for crisp, minimal UI icons.
- **Backend (`backend/`)**: Python 3.12 + FastAPI managed by `uv` (`pyproject.toml` and `uv.lock` at repo root).
  - **Persistence**: Local SQLite database accessed strictly via **SQLAlchemy Core** (no raw SQL strings). Automatically creates tables and seeds sample data when the database file is new/empty.
- **Root Commands (`package.json`)**:
  - `npm run dev`: Starts FastAPI backend and Vite frontend together.
  - `npm test`: Runs backend tests (`pytest`), frontend unit tests (`vitest`), and browser end-to-end tests (`@playwright/test` against Chrome) using an isolated test database so user data is never modified.
  - `npm run seed`: Resets the local database to the initial sample dataset.

---

## 3. Visual & Brand Design

Follows `.agents/skills/brand/SKILL.md`:

- **Theme**: Light mode only.
  - Page background: `#F0F4F5`
  - Panels and cards: `#FFFFFF`, rounded corners (`12px` / `16px`), **no outlines or borders**.
  - Avoid single-edge borders on panels, single-line borders at the top of the page, and gradient fills. Use subtle elevation/spacing on `#F0F4F5` to separate white cards.
- **Typography** (bundled locally for offline use):
  - Headings & body: `Instrument Sans`
  - Accent (optional subtle subtitle/tagline): `Instrument Serif`
  - Numbers, currency, probabilities, dates, and IDs: `JetBrains Mono` (`tabular-nums`)
- **Color Palette**:
  - Ink on light backgrounds: Midnight `#073B4C` (muted secondary text: `#486B78`)
  - Primary: Sea Green `#06D6A0` (Midnight text on fills; darkened `#048A67` for small text on white)
  - Secondary: Marigold `#FFC145` (Midnight text on fills; darkened `#9E6B00` for small text on white)
  - Tertiary: Coral `#F78C6B` (Midnight text on fills; darkened `#C24B27` for small text on white)
  - Information: Cerulean `#118AB2` (white text on fills)
  - Highlight / Alert (late deals, overdue follow-ups, Lost stage, destructive actions): Raspberry `#EF476F` (white text on fills)
- **Tone & Formatting**:
  - Plain business English, short labels, no jargon, no exclamation marks.
  - All money values formatted in USD (e.g., `$24,500`).
- **Layout (Chosen Direction: Mockup 2 — Split Command)**:
  - Reference: `docs/mockups/mockup-2-split-command.html` (`.png`).
  - Desktop/laptop layout (`>= 1024px`) with a floating top pill navigation bar (`Dashboard`, `Pipeline`, `Deals`, `Contacts`, `Organizations`) inside a rounded white header card (no top border).
  - Dashboard uses a split hero combining KPI summary cards on the left with a vertically stacked, tapering trapezoid **5-stage sales funnel** (`New`, `Qualified`, `Proposal`, `Negotiation`, `Won`) on the right, followed by a 3-column row for monthly Revenue Won line chart, monthly Deals Won bar chart, and Follow-ups queue (plus Recent Activity).
  - Pipeline uses a full-width rounded white board containing four open-stage columns (`New`, `Qualified`, `Proposal`, `Negotiation`), stage pills, probability progress bars on each card, board and column Value/Expected totals, late-deal highlights, and `Won`/`Lost` quick actions.

---

## 4. Data Model & Business Rules

### 4.1 Entity-Relationship Diagram

```mermaid
erDiagram
    organizations ||--o{ contacts : "has (cascade delete)"
    organizations ||--o{ deals : "has (cascade delete)"
    contacts |o--o{ deals : "main contact (set null)"
    contacts |o--o{ activities : "linked (cascade delete)"
    deals |o--o{ activities : "linked (cascade delete)"

    organizations {
        int id PK
        string name
        string website
        string industry
        text notes
        datetime created_at
        datetime updated_at
    }

    contacts {
        int id PK
        string name
        string email
        string phone
        string job_title
        int organization_id FK
        string status "lead | qualified | customer"
        datetime created_at
        datetime updated_at
    }

    deals {
        int id PK
        string name
        int organization_id FK
        int main_contact_id FK
        string stage "New | Qualified | Proposal | Negotiation | Won | Lost"
        float value
        int probability
        date close_date
        int position
        datetime created_at
        datetime updated_at
    }

    activities {
        int id PK
        string type "note | call | email | stage_change"
        int contact_id FK
        int deal_id FK
        text description
        datetime occurred_at
        date follow_up_date
        boolean follow_up_done
        datetime created_at
        datetime updated_at
    }
```

### 4.2 Entities & Schema (SQLAlchemy Core / SQLite)

1. **`organizations`**
   - `id` (Integer PK, autoincrement)
   - `name` (String, required, non-empty)
   - `website` (String, nullable)
   - `industry` (String, nullable)
   - `notes` (Text, nullable)
   - `created_at`, `updated_at` (DateTime)

2. **`contacts`**
   - `id` (Integer PK, autoincrement)
   - `name` (String, required, non-empty)
   - `email` (String, nullable)
   - `phone` (String, nullable)
   - `job_title` (String, nullable)
   - `organization_id` (Integer FK -> `organizations.id`, `ON DELETE CASCADE`, nullable)
   - `status` (String enum: `lead` | `qualified` | `customer`, required, default `lead`)
   - `created_at`, `updated_at` (DateTime)

3. **`deals`**
   - `id` (Integer PK, autoincrement)
   - `name` (String, required, non-empty)
   - `organization_id` (Integer FK -> `organizations.id`, `ON DELETE CASCADE`, required)
   - `main_contact_id` (Integer FK -> `contacts.id`, `ON DELETE SET NULL`, nullable)
   - `stage` (String enum: `New` | `Qualified` | `Proposal` | `Negotiation` | `Won` | `Lost`, required, default `New`)
   - `value` (Integer or Numeric in USD, required, `>= 0`)
   - `probability` (Integer 0–100, required)
   - `close_date` (Date `YYYY-MM-DD`, nullable)
   - `position` (Integer, required, default `0` — ordering within `stage`)
   - `created_at`, `updated_at` (DateTime)

4. **`activities`**
   - `id` (Integer PK, autoincrement)
   - `type` (String enum: `note` | `call` | `email` | `stage_change`, required)
   - `contact_id` (Integer FK -> `contacts.id`, `ON DELETE CASCADE`, nullable)
   - `deal_id` (Integer FK -> `deals.id`, `ON DELETE CASCADE`, nullable)
   - `description` (Text, required, non-empty)
   - `occurred_at` (DateTime, required, defaults to now)
   - `follow_up_date` (Date `YYYY-MM-DD`, nullable)
   - `follow_up_done` (Boolean, required, default `false`)
   - `created_at`, `updated_at` (DateTime)
   - **Constraint**: At least one of `contact_id` or `deal_id` must be non-null.

### 4.2 Stage, Probability & Timeline Rules

- **Default Stage Probabilities**:
  - `New`: `10%`
  - `Qualified`: `25%`
  - `Proposal`: `50%`
  - `Negotiation`: `75%`
  - `Won`: `100%`
  - `Lost`: `0%`
- **Probability Override Behavior**:
  - Creating a deal defaults `probability` to its initial stage's default unless explicitly specified.
  - Editing a deal's `probability` manually preserves that value as long as `stage` does not change.
  - Changing a deal's `stage` (via edit form, pipeline drag-and-drop, or Won/Lost quick action) resets `probability` to the new stage's default.
- **Automatic Close Date**:
  - Moving a deal to `Won` or `Lost` automatically sets `close_date` to today's local date. It remains editable afterward.
- **Automatic Stage-Change Activity**:
  - Whenever a deal's `stage` changes, the backend automatically inserts an `activities` row with `type = "stage_change"`, `deal_id = deal.id`, `contact_id = deal.main_contact_id` (if set), `description = "Moved from <OldStage> to <NewStage>"`, and `occurred_at = now`.
- **Late Deal Indicator**:
  - A deal is **late** if `stage` is one of `New`, `Qualified`, `Proposal`, `Negotiation` AND `close_date` is set AND `close_date < today`.

### 4.3 Deletion & Cascade Rules

- **Organization delete**: Cascade-deletes all linked Contacts, all linked Deals, and all Activities linked to those Contacts or Deals.
- **Contact delete**: Deletes all Activities linked to that Contact, and unlinks (`main_contact_id = NULL`) any Deals that referenced it (Deals remain intact).
- **Deal delete**: Deletes all Activities linked to that Deal.
- **Activity delete**: Deletes that activity record.
- **Confirmation Dialogs**: Before executing a delete, the UI asks for confirmation. For organizations, contacts, and deals, it fetches exact impact counts and displays them (e.g., *"Deleting this organization will also delete 3 contacts, 2 deals, and 7 activities."*). For individual activities, a simple confirmation dialog asks before deleting.

---

## 5. Backend API Design

JSON REST API under `/api`:

- **Dashboard**:
  - `GET /api/dashboard`: Returns KPI totals (open pipeline value, expected revenue, total won value/count), monthly won deals & revenue series, 5-stage funnel snapshot (`New`, `Qualified`, `Proposal`, `Negotiation`, `Won` — count & value per stage; `Lost` excluded), overdue & upcoming follow-ups (with contact/deal names), and recent activities (newest first).
- **Organizations**:
  - `GET /api/organizations` (supports `?search=`, `?sort=`, `?dir=`)
  - `POST /api/organizations`
  - `GET /api/organizations/{id}` (includes linked contacts and deals)
  - `PATCH /api/organizations/{id}`
  - `GET /api/organizations/{id}/delete-impact` -> `{ contacts, deals, activities }`
  - `DELETE /api/organizations/{id}`
- **Contacts**:
  - `GET /api/contacts` (supports `?search=`, `?status=`, `?sort=`, `?dir=`)
  - `POST /api/contacts`
  - `GET /api/contacts/{id}` (includes organization and newest-first activities)
  - `PATCH /api/contacts/{id}`
  - `GET /api/contacts/{id}/delete-impact` -> `{ deals_unlinked, activities }`
  - `DELETE /api/contacts/{id}`
- **Deals**:
  - `GET /api/deals` (supports `?search=`, `?stage=`, `?sort=`, `?dir=`; `close_date` sorts with `NULL` values last)
  - `POST /api/deals` (accepts optional `stage`, places new deal at end of column unless specified)
  - `GET /api/deals/{id}` (includes organization, main contact, and newest-first activities)
  - `PATCH /api/deals/{id}` (handles stage change side effects: probability reset, auto close date on Won/Lost, stage-change activity)
  - `POST /api/deals/{id}/move` (`{ stage, position }` — updates stage/position, reindexes column positions, applies stage-change side effects)
  - `GET /api/deals/{id}/delete-impact` -> `{ activities }`
  - `DELETE /api/deals/{id}`
- **Activities**:
  - `POST /api/activities` (validates `contact_id` or `deal_id` present)
  - `PATCH /api/activities/{id}` (edit description, type, `occurred_at`, `follow_up_date`, `follow_up_done`)
  - `DELETE /api/activities/{id}`

---

## 6. Functional Requirements by Section

1. **Dashboard** (`/`)
   - **KPI Cards**: Open Pipeline Value, Expected Revenue (`SUM(value * probability / 100)` for open deals), Deals Won (count & value), Overdue Follow-ups count.
   - **Line Chart**: Won Revenue month by month.
   - **Bar Chart**: Deals Won count month by month.
   - **Sales Funnel Visual**: Vertically stacked tapering trapezoid funnel showing a current snapshot of deal value (and deal count) across five stages (`New`, `Qualified`, `Proposal`, `Negotiation`, `Won`). `Lost` is excluded from the funnel and remains viewable in the Deals table.
   - **Follow-ups Panel**: Grouped into **Overdue** (`follow_up_date < today`, badged in Raspberry) and **Upcoming** (`follow_up_date >= today`). Each item shows the description, due date, linked contact/deal link, and a checkbox/button to mark it done immediately.
   - **Recent Activity Panel**: Latest activities and automatic stage changes, newest first.

2. **Organizations** (`/organizations`, `/organizations/:id`)
   - Searchable, sortable table (`Name`, `Industry`, `Website`, `Contacts`, `Deals`), Add button, row Edit & Delete actions.
   - Detail page: Organization details, linked Contacts table/list, linked Deals table/list.

3. **Contacts** (`/contacts`, `/contacts/:id`)
   - Searchable, sortable table (`Name`, `Status`, `Organization`, `Email`, `Phone`, `Job Title`) with a status filter (`All`, `Lead`, `Qualified`, `Customer`), Add button, row Edit & Delete actions.
   - Detail page: Contact details, link to Organization, "Log Activity" form, and newest-first timeline with Edit, confirm-before-Delete, and follow-up done toggle.

4. **Deals** (`/deals`, `/deals/:id`)
   - Searchable, sortable table (`Name`, `Organization`, `Stage`, `Value`, `Probability`, `Close Date`), Add button, row Edit & Delete actions. Late open deals display a clear Raspberry badge/highlight. Sorting by `Close Date` keeps deals with no close date (`NULL`) last so late deals float to the top.
   - Detail page: Deal details, Organization and Main Contact links, quick-action buttons to mark `Won` or `Lost` from any stage, "Log Activity" form (pre-selecting `main_contact_id` when present so the activity appears on both timelines), and newest-first timeline including automatic stage-change entries.

5. **Pipeline** (`/pipeline`)
   - Four columns for open stages: `New`, `Qualified`, `Proposal`, `Negotiation`.
   - Board header shows total Open Pipeline Value and Expected Revenue; each column header shows its own Value and Expected Revenue. Totals update immediately on card move or Won/Lost action.
   - Drag-and-drop cards between columns (changes stage, updates probability, logs stage change) and within a column (persists exact drop position across refreshes).
   - "+ Add Deal" button in each column header/footer to create a deal directly in that stage.
   - Card quick actions to mark `Won` or `Lost` from any column (removes card from open board, sets `close_date = today`, updates probability, logs stage change; deal remains in Deals table).
   - Late deals stand out visually on their pipeline card.

---

## 7. Sample Data & Seed Script

`npm run seed` (and initial DB creation) populates realistic sample data:
- 6–8 **Organizations** across varied industries (e.g., logistics, healthcare, manufacturing, retail, SaaS).
- 14–16 **Contacts** spanning `lead`, `qualified`, and `customer` statuses.
- 15–18 **Deals** across all 6 stages:
  - Historical `Won` and `Lost` deals spread across the past 5–6 months so the Dashboard line and bar charts show meaningful trends.
  - Open deals across `New`, `Qualified`, `Proposal`, `Negotiation` with future close dates.
  - At least 2–3 open deals with past close dates so late-deal indicators are visible immediately.
- 20+ **Activities** (`note`, `call`, `email`, and `stage_change`), including follow-ups due before today (overdue) and due today or later (upcoming).

---

## 8. Verification Plan

1. **Backend (`pytest`)**: Unit and FastAPI `TestClient` tests covering CRUD, validation, stage/probability/close-date rules, automatic stage-change activities, pipeline reordering, cascade delete + impact counts, and dashboard aggregations against a temporary SQLite DB.
2. **Frontend (`vitest`)**: Component and utility tests covering formatting, stage probability defaults, table sorting/filtering, and dashboard/pipeline state updates with mocked API responses.
3. **End-to-End (`@playwright/test`)**: Browser tests in Chrome starting the full app against an isolated test DB, exercising:
   - Dashboard load, charts, funnel, and marking a follow-up done
   - Organization/Contact/Deal create, search, sort, filter, edit, and cascade-delete confirmations
   - Pipeline drag-and-drop across and within columns (persisting across reload), adding a deal in a column, and marking a deal Won/Lost
   - Logging activities on a Deal/Contact and verifying newest-first timelines and Dashboard updates
   - Zero console errors and zero uncaught page errors
4. **Visual & Manual Check**: Start via `npm run dev`, inspect every screen in Chrome against the brand guidelines, and confirm `npm run seed` restores the initial state.
