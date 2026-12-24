# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

- `docs/intent.md`: what we're building
- `docs/TECH_STACK.md`: the stack
- `docs/STATUS.md`: what's done so far

## Testing

- Run all unit and end-to-end tests with `npm test` (on Windows PowerShell, use `npm.cmd test` if `npm.ps1` is blocked by execution policy).
- `npm test` runs `pytest` (backend), `vitest` (frontend), and Playwright E2E tests against isolated test databases and exits non-zero if any suite fails.

Update `docs/STATUS.md` when you finish a piece of work
