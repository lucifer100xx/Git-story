# Progress log

Each phase was checked with typecheck, lint, unit tests and, from phase 4 on, browser screenshots of the demo and a production build.

## Phase 1: Foundation
- Next.js 16 App Router, TypeScript, Tailwind v4 with CSS-first theme tokens.
- Editorial palette (#F8F7F4 / #242424 / terracotta #C56D45 / forest #527A65), Newsreader serif headings, Geist sans body.
- Collapsible sidebar (state in localStorage), mobile navigation sheet, skip link, theme menu.
- Hand-written shadcn-style primitives on Radix (the shadcn registry wasn't reachable from the build environment).

## Phase 2: GitHub data layer
- `/api/github/[op]` with 13 fixed operations, Zod schemas and URL origin assertion.
- Public scope: LRU cache with ETag revalidation and stale fallback; private scope: no shared cache, token-keyed dedup.
- Per-IP rate limiting; classified errors with reset times.
- Tests: input parsing (30 cases incl. SSH, credentials, ports, foreign hosts), cache, limiter.

## Phase 3: Analysis engine
- Client analyzer with staged progress, cancellation and coverage notes.
- Commit categorization (structure, conventional prefix, paths, keywords) with an *inferred* flag.
- Story engine: gap and release segmentation, chapter merging and titling, recorded vs inferred milestones.
- Graph layout from parent SHAs; release journey; health rules; comparison windows.
- Seeded, clearly labelled demo dataset.

## Phase 4: Visual experience
- Overview, story, timeline (window virtualization, filters, path history from GitHub), branch graph (React Flow, clustering, search, fullscreen, incremental loading), contributors (calendar, compare), code evolution (treemap, explorer, patches), releases (keyboard timeline), health, presentation mode, compare.
- Chart palette validated for color-vision deficiency in both themes; every chart has a table view.
- Fixed along the way: hydration mismatches (demo anchored to the UTC day; single-string SVG titles), duplicate `h1` on repository pages, treemap label contrast, release timeline label collisions, a 13-of-12-months bug in the consistency check.

## Phase 5: Accounts and privacy
- GitHub App sign-in with sealed `HttpOnly` cookies, constant-time state check, token refresh, safe return paths, origin-checked logout and disconnect with grant revocation.
- Private data deleted from the browser on sign-out; private caching opt-in.

## Phase 6: Local data and export
- IndexedDB reports (pinning, eviction), favorites, history; settings with clamped limits.
- Service worker for offline viewing of cached reports.
- PDF report (jsPDF), CSV with formula-injection protection, JSON.

## Phase 7: Quality and docs
- `npm run check`: typecheck, ESLint (including React Compiler purity and effect rules), unit tests, production build.
- Vitest: 63 unit tests, including the analyzer's fetch flow with a stubbed API.
- Playwright: 25 tests across desktop and mobile, including API hardening checks.
- README, ARCHITECTURE, ROADMAP, `.env.example`.

## Verified against real data
Smoke test on 2026-12-18 against this project's own public repository through a production build: full analysis in about 5 seconds, every repository page rendered without console errors.

It surfaced a real edge case: GitHub reported `main` as the default branch while the only branch was a feature branch. GitStory used to call that repository empty. The analyzer now falls back to an existing branch (preferring main, master, trunk, develop) and states the substitution in the coverage notes. Covered by `src/lib/analyzer/run.test.ts`.

It also turned up "1 authors"-style plurals on small repositories, now fixed across views.

Broader real-repository testing was limited by the build environment's network policy (anonymous GitHub quota only), so large-repository behavior is covered by unit tests on the analysis engine rather than live runs.
