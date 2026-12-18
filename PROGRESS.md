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
- Playwright: 25 tests across desktop and mobile, including API hardening checks.
- README, ARCHITECTURE, ROADMAP, `.env.example`.

## Verified against real data
See the end of this file for the most recent smoke test.
