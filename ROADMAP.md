# Roadmap

## Done

- [x] **Phase 1: Foundation.** Next.js App Router, TypeScript, Tailwind v4, design tokens, app shell, light and dark themes.
- [x] **Phase 2: GitHub data layer.** Op allowlist, validation, SSRF guard, public and private scopes, ETag cache, dedup, rate limiting, error classification.
- [x] **Phase 3: Analysis engine.** Client analyzer with progress and cancellation, categorization, story chapters, milestones, health checks, graph layout, release journey, comparison.
- [x] **Phase 4: Visual experience.** Overview, story, timeline (virtualized), branch graph, contributors, code evolution, releases, health, presentation mode, compare.
- [x] **Phase 5: Accounts and privacy.** GitHub App sign-in, sealed session cookie, token refresh, logout, revoke, private cache scoping.
- [x] **Phase 6: Local data and export.** IndexedDB reports, favorites, history, cache management, offline service worker, PDF, CSV and JSON export.
- [x] **Phase 7: Quality.** Unit and end-to-end tests, lint under React Compiler rules, production build, documentation.

## Next

- **Shared cache and limiter** (optional Redis or KV adapter) for multi-instance deployments, behind the same interfaces as the in-memory ones.
- **Rename-aware file history** by walking `previous_filename` across commit details.
- **Unicode PDF fonts.** Embed a subset font so non-Latin commit messages export cleanly.
- **Organization view.** Several repositories of one owner as a single story.
- **Incremental refresh.** Fetch only commits newer than the cached head instead of re-analyzing.
- **Pull request layer.** Review timelines from the PR API (needs a careful look at rate-limit cost).
- **Shareable public reports.** A server-rendered, read-only snapshot for public repositories only.

## Not planned

- Writing to repositories in any form.
- Scores that claim to measure code quality, security or developer productivity.
