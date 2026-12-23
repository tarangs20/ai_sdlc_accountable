The Accountable MVP is implemented and all test suites pass.

## How to Run

From the repository root:

- **Start the app**: `npm run dev` (starts FastAPI on `http://127.0.0.1:8000` and Vite on `http://localhost:5173`; on Windows PowerShell if `npm.ps1` is blocked by execution policy, use `npm.cmd run dev`)
- **Reset sample data**: `npm run seed`
- **Run all tests**: `npm test` (runs `pytest`, `vitest`, and Playwright E2E tests against isolated test databases)

## Completed

- Clarified and recorded MVP requirements and design decisions in `docs/intent.md`.
- Authored the MVP requirements, Mermaid ERD, and technical/visual design specification in `docs/spec.md`.
- Built the FastAPI + SQLAlchemy Core + SQLite backend (`backend/db.py`, `backend/schemas.py`, `backend/services.py`, `backend/main.py`, `backend/seed.py`) with automatic seeding, stage probability defaults, automatic `Won`/`Lost` close dates, automatic stage-change timeline entries, pipeline card position persistence, and cascade-delete impact checks.
- Built the React + TypeScript + Vite frontend (`frontend/`) following the Accountable brand guidelines (light mode `#F0F4F5` surface, `#FFFFFF` borderless rounded cards, locally bundled `Instrument Sans`, `Instrument Serif`, and `JetBrains Mono` fonts, and Midnight/Sea Green/Marigold/Coral/Cerulean/Raspberry palette) across all five sections: Dashboard, Pipeline, Deals, Contacts, and Organizations.
- Added backend (`backend/tests/test_api.py`), frontend (`frontend/src/test/format.test.tsx`), and Playwright browser E2E (`e2e/crm.spec.ts`) test suites and verified all pass (`6` pytest, `4` vitest, `1` Playwright E2E with zero console/page errors).
- Created three HTML/PNG mockups in `docs/mockups/` following `docs/spec.md` and the brand skill. Selected **Mockup 2 (Split Command)** as the layout direction and updated `docs/intent.md`, `docs/spec.md`, and Mockup 2 to exclude `Lost` from the sales funnel (now a 5-stage vertically stacked tapering funnel: `New`, `Qualified`, `Proposal`, `Negotiation`, `Won`). Note: the existing `backend/` and `frontend/` draft code has not yet been updated to match these latest spec/mockup revisions.
