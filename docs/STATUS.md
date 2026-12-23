The Accountable MVP is implemented and all test suites pass.

## How to Run

From the repository root:

- **Start the app**: `npm run dev` (starts FastAPI on `http://127.0.0.1:8000` and Vite on `http://localhost:5173`; on Windows PowerShell if `npm.ps1` is blocked by execution policy, use `npm.cmd run dev`)
- **Reset sample data**: `npm run seed`
- **Run all tests**: `npm test` (runs `pytest`, `vitest`, and Playwright E2E tests against isolated test databases)

## Completed

- Clarified and recorded MVP requirements and design decisions in `docs/intent.md`.
- Authored the MVP requirements, Mermaid ERD, and technical/visual design specification in `docs/spec.md`.
- Built the FastAPI + SQLAlchemy Core + SQLite backend (`backend/db.py`, `backend/schemas.py`, `backend/services.py`, `backend/main.py`, `backend/seed.py`) with automatic seeding (`7` orgs, `14` contacts, `17` deals, `22` activities including overdue/upcoming follow-ups), 5-stage sales funnel (`New`, `Qualified`, `Proposal`, `Negotiation`, `Won`; `Lost` excluded), `NULL`-last `close_date` sorting, stage probability defaults, automatic `Won`/`Lost` close dates, automatic stage-change timeline entries, pipeline card position persistence, and cascade-delete impact checks.
- Built the React + TypeScript + Vite frontend (`frontend/`) following the Accountable brand guidelines and **Mockup 2 (Split Command)** layout (light mode `#F0F4F5` surface, `#FFFFFF` borderless rounded cards, floating top pill navigation bar, locally bundled `Instrument Sans`, `Instrument Serif`, and `JetBrains Mono` fonts, and Midnight/Sea Green/Marigold/Coral/Cerulean/Raspberry palette with `#047A5B` white-text `Won` stage) across all five sections: Dashboard (2×2 KPIs + Recharts 5-stage tapering funnel + monthly Revenue Won line chart + monthly Deals Won bar chart + Overdue/Upcoming follow-ups + Recent activity with type badges), Pipeline (white board wrapper, full-column drop targets, stage pills, probability bars, late-deal highlights, `Won`/`Lost` quick actions), Deals (`NULL`-last close-date sorting, `Mark won`/`Mark lost` from any stage), Contacts (status filter), and Organizations. Activity timelines support explicit pre-selected Contact linking from Deals, editable `occurred_at` ("when it happened"), and confirm-before-delete for individual activities.
- Added and verified backend (`backend/tests/test_api.py`), frontend (`frontend/src/test/format.test.tsx`, `frontend/src/test/components.test.tsx`), and Playwright Chrome E2E (`e2e/crm.spec.ts`) test suites: **8 pytest passed**, **13 vitest passed**, **`tsc -b && vite build` passed**, and **1 Playwright E2E passed (11.4s)** with zero console errors, zero page errors, zero external requests, and zero horizontal overflow at `1440×900` and `1024×768`.
- Created three HTML/PNG mockups in `docs/mockups/` following `docs/spec.md` and the brand skill. Selected **Mockup 2 (Split Command)** as the layout direction and authored `docs/plan.md`. All planned code and test changes are implemented.
- Known follow-up: on Windows, `playwright.config.ts` `webServer` teardown can leave the CLI waiting after printing the passing test result; manual visual inspection of every screen by eye in Chrome is also recommended before final sign-off.
