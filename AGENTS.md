# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

- `docs/spec.md`: read this first — the whole product as it stands today
- `docs/TECH_STACK.md`: the stack
- `docs/STANDARDS.md`: coding guidelines
- `docs/STATUS.md`: what's done so far
- `docs/REVIEW.md`: review policy
- `docs/changes/<branch name>/`: each change has its own folder with its `intent.md` and `plan.md`. Read only the current change's folder, never other change folders.

Update `docs/STATUS.md` when you finish a piece of work
Follow `docs/IMPROVE.md` at Deploy, after the review fixes and before the merge.

## Testing and checks

Run `npm run check` from the project root before calling any work finished, and fix failures until it passes. It runs Prettier, ESLint, Ruff format, Ruff check, TypeScript type checking, gitleaks (configured in `.gitleaks.toml` to allow the git-ignored `.env`), and then `npm test`.

Use `npm run check:quick` while working to run the same checks without the end-to-end and speed tests. Use `npm run format` to fix frontend and backend formatting.

`npm test` runs the type check, the backend unit tests (pytest), the frontend unit tests (Vitest) and the end-to-end tests (Playwright), ends with a summary, and exits with an error if any of them failed. It takes about two minutes on 10 cores, and uses its own temporary databases. It picks the number of end-to-end workers from the machine's cores and memory. `ACCOUNTABLE_TEST_WORKERS=2 npm test` sets it by hand.

Pytest and Playwright refuse to start on their own, because `npm test` is what sets up those databases.
