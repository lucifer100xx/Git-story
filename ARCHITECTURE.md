# Architecture

GitStory is a single Next.js (App Router) application with no database. The browser does the analysis. The server is a thin, locked-down gateway to GitHub that also holds the optional sign-in session.

```
Browser                                           Server (Next.js route handlers)          GitHub
──────────────────────────────────────────────   ──────────────────────────────────────   ──────────────
RepoProvider ─ analyzeRepository() ─ apiGet() ──▶ /api/github/[op]                         api.github.com
  │   progress, cancel (AbortController)            ├─ op allowlist + Zod validation  ───▶  REST / GraphQL
  │                                                 ├─ per-IP rate limit                     (fixed endpoints,
  ├─ derive()   (memoized, pure)                    ├─ scope: public | private               redirect: error)
  ├─ story / health / graph / files / releases      ├─ public: LRU + ETag + in-flight dedup
  │                                                 └─ private: no shared cache
  └─ IndexedDB  (reports, favorites, history)     /api/auth/*  GitHub App user tokens ───▶  github.com OAuth
                                                    └─ AES-256-GCM sealed HttpOnly cookie
```

## Why the client orchestrates

A full analysis is 10 to 150 GitHub requests. Running it in the browser means:

- progress and cancellation are natural (one `AbortController` per analysis, passed down to every request);
- no long-running server functions, so it works on serverless hosts with short timeouts;
- the finished report lives in the user's IndexedDB and opens offline.

The server never sees the assembled report, only individual, validated reads.

## Server: `/api/github/[op]`

`src/app/api/github/[op]/route.ts` and `src/lib/github/*`.

- **Fixed operations.** `ops.ts` defines a closed set: `repo`, `languages`, `contributors`, `branches`, `tags`, `releases`, `commits`, `commit-count`, `commit`, `tree`, `history` (a fixed GraphQL query), `user-repos`, `rate-limit`. Each has a Zod schema. Unknown ops return 404, invalid input 400. There is no generic proxy.
- **URL construction.** `buildApiUrl` assembles paths from validated, `encodeURIComponent`-ed segments and asserts the result's origin is `https://api.github.com`. Requests use `redirect: "error"`, so a redirect can never carry the token elsewhere (SSRF guard).
- **Scopes.**
  - *Public*: anonymous visitors. Uses `GITHUB_PUBLIC_TOKEN` if set. Every op first confirms `repo.private === false` (`ensureVisible`), so a misconfigured server token can't leak private data. Responses go into a shared in-memory LRU cache (`cache.ts`) keyed by URL, revalidated with ETags (`304` responses don't count against GitHub's limit), with in-flight de-duplication.
  - *Private*: a signed-in user's token. Nothing goes in the shared cache. De-duplication is keyed by a hash of the token, so two users never share a response. Responses are `Cache-Control: private, no-store` with `Vary: Cookie`.
- **Errors** are classified (`upstream.ts`) into `rate_limited`, `not_found`, `empty_repository`, `unauthorized`, `forbidden`, `unavailable`, with a reset time when GitHub provides one. The UI explains each in plain language.
- **Rate limiting.** `rate-limit.ts`: fixed one-minute window per client IP (`API_RATE_LIMIT_PER_MINUTE`).

Both the cache and the limiter are per process. That's deliberate (no infrastructure to run), and a known limitation on multi-instance deployments.

## Auth: `/api/auth/*`

`src/lib/server/session.ts`, `oauth.ts`, `origin.ts`.

- GitHub **App** user-to-server tokens: the App's permissions (Contents and Metadata, read-only) cap what any token can do, and users pick which repositories to grant.
- `login` stores `{state, returnTo}` in a short-lived sealed cookie and redirects to GitHub. `callback` checks state with a constant-time compare, exchanges the code, and stores `{accessToken, refreshToken, expiry, user}` in the sealed `gs_session` cookie (AES-256-GCM, key derived from `SESSION_SECRET`, `HttpOnly`, `SameSite=Lax`, `Secure` in production).
- `getAccessToken()` refreshes expired tokens transparently.
- `returnTo` goes through `safeReturnTo` (same-origin relative paths only). `logout` and `disconnect` are POST-only and reject cross-origin `Origin` headers. `disconnect` also revokes the grant via `DELETE /applications/{client_id}/grant`.
- `GET /api/auth/session` returns `{authEnabled, serverToken, user}`. It never returns a token.

## Client analyzer

`src/lib/analyzer/run.ts`. `analyzeRepository(owner, repo, options, signal, onProgress)`:

1. `repo` metadata (fails fast on not-found, private, empty).
2. In parallel: languages, contributors, branches, tags, releases, total commit count (from the `Link` header with `per_page=1`). Failures here become *coverage notes*, not errors.
3. Default-branch commits, newest first, up to `maxCommits`.
4. Line statistics via the GraphQL `history` op when a token is available.
5. Unique commits of up to `branchLimit` other branches (heads not already reachable from the default branch).
6. File lists for the `fileDetailCount` most recent non-merge commits (concurrency 4).
7. Coverage summary: what was fetched, what's missing and why.

`loadMoreHistory` and `loadBranchInto` extend a report later.

The result is an `Analysis` (`src/lib/types.ts`): raw, normalized data only, with `ANALYSIS_VERSION` for cache invalidation. Everything else is derived.

## Derivation (pure functions)

`src/lib/analysis/*`. All deterministic and unit-tested.

- `derive.ts`: enriches commits (category, PR number, default-branch flag), buckets by month and day, author stats. Memoized per `Analysis` object in a `WeakMap`.
- `categorize.ts`: commit kinds from, in order of trust, structure (merge, revert), Conventional Commit prefixes, changed file paths, then keywords. Keyword matches are marked *inferred* and shown with an asterisk or badge.
- `story.ts`: chapters. Splits at inactivity gaps (threshold `clamp(8 × median gap, 30d, 120d)`) and at releases, recursively splits oversized segments at their largest gap, merges tiny ones, caps at 14 chapters. Titles come from releases, dominant kinds of work and frequently changed areas. Milestones are either *recorded* (first commit, releases, merges) or *inferred*, and labelled as such.
- `graph.ts`: topological order, git-log-style lane assignment, and clustering of linear runs. Edges come only from real parent SHAs. Parents outside the loaded history render as dashed stubs, never as invented edges.
- `health.ts`: seven checks, each returning status, value, explanation, rule, limitation and evidence.
- `files.ts`, `releases.ts`, `compare.ts`: file stats and tree, release journey (commits between tags via DAG reachability), and same-window comparison.

## UI

- `src/app`: thin route files. Repository routes live under `/r/[owner]/[repo]/…`; their layout validates params and wraps them in `RepoProvider`.
- `src/components/views/*`: one view per repository page. `src/components/pages/*`: compare, saved, settings.
- Charts (Recharts) and the graph (React Flow) are loaded with `next/dynamic`, so they don't weigh on first paint. Every chart has a table view.
- Theme tokens live in `globals.css` (Tailwind v4 `@theme`), with separately chosen light and dark palettes. Series colors were checked for color-vision deficiency separation.
- `useNow()` and `useHydrated()` (`src/lib/hooks.ts`) keep render pure and SSR-safe.

## Local data

`src/lib/storage/db.ts` (IndexedDB via `idb`) and `settings.ts` (localStorage, Zod-validated).

- Public reports are cached automatically (25 unpinned max, plus any you pin). Private reports only if the user opts in. The demo is never stored.
- Sign-out and disconnect delete private reports and history.
- `public/sw.js` caches build assets and page shells (never `/api/`), so a cached report opens offline.

## Demo

`src/lib/demo/demo-data.ts` generates a fictional repository (`_demo/aurora-notes`, an impossible GitHub owner) from a seeded PRNG. It's flagged `scope: "demo"`, has no GitHub links, shows a banner on every page, and is anchored to the start of the UTC day so server and client render identically.

## Testing

- Vitest unit tests for validation, categorization, the story engine, graph layout, health rules, the cache and the rate limiter.
- Playwright end-to-end tests against a production build: demo flows, keyboard navigation, settings persistence, mobile navigation, and API hardening (unknown ops, malformed names, open redirects, cross-site logout, security headers).
