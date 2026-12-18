# GitStory

**Every commit has a story.**

GitStory turns a GitHub repository into an interactive history: chapters built from real commits, a timeline you can filter, a branch graph drawn from actual parent links, contributor journeys, code evolution, releases, rule-based health signals, and a presentation mode. Paste a repository URL and it reads the history straight from GitHub. No account is needed for public repositories.

Nothing is invented. When GitStory infers something (a chapter's theme, whether a commit is a bug fix), it says so. When it couldn't fetch everything, it tells you what's missing.

## What's in it

| Page | What it shows |
| --- | --- |
| Home | Repository input, demo, recent repositories, a live git-history preview |
| Overview | Metadata, analysis coverage, commit activity, languages, contributor activity |
| Story | Chronological chapters, quiet periods, milestones (inferred ones are labelled) |
| Timeline | Every analyzed commit by day; filter by author, branch, dates, path and kind of change |
| Branch graph | Zoomable commit DAG from real parent SHAs, with merges, tags, branch heads and search |
| Contributors | Profiles, activity calendars, timelines, frequent files, side-by-side comparison |
| Code evolution | Change heatmap, file explorer, most-changed files, per-file history with diffs |
| Releases | Interactive release timeline, notes, time and commits between releases |
| Health | Seven transparent checks, each with its rule, evidence and limitations |
| Present | Fullscreen story slides with keyboard navigation |
| Compare | Two repositories over the same date range, with data limitations listed |
| Saved | Favorites, offline reports, history |
| Settings | Theme, analysis limits, GitHub connection, local data management |

Exports: PDF story report, CSV (commits, contributors, monthly activity) and JSON.

## Quick start

```bash
npm install
cp .env.example .env.local   # optional; everything works without it
npm run dev                  # http://localhost:3000
```

Open **Explore demo** to see every feature on a clearly labelled, fictional dataset without touching the GitHub API.

Node 20.9 or newer is required.

## Configuration

All variables are optional. See [`.env.example`](./.env.example) for details.

| Variable | Purpose |
| --- | --- |
| `GITHUB_PUBLIC_TOKEN` | Server token for anonymous public analysis. Without it, GitHub allows ~60 requests/hour per server IP, which covers roughly one small repository. |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | GitHub App credentials. Enable optional sign-in for private repositories. |
| `SESSION_SECRET` | 32+ characters. Encrypts the session cookie. Sign-in stays off without it. |
| `APP_URL` | Public origin. Required in production when sign-in is on. |
| `API_RATE_LIMIT_PER_MINUTE` | Per-IP limit on GitStory's own API routes (default 600). |

### Setting up private repository access

1. Create a **GitHub App** at <https://github.com/settings/apps/new>.
2. Repository permissions: **Contents: Read-only** and **Metadata: Read-only**. Leave everything else at *No access*. No webhooks.
3. Callback URL: `https://your-domain/api/auth/callback` (or `http://localhost:3000/api/auth/callback` locally).
4. Turn on *Expire user authorization tokens*.
5. Copy the Client ID, generate a client secret, and set `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `SESSION_SECRET` and `APP_URL`.
6. Users connect from **Settings → Connect GitHub**, then install the App on the repositories they want to share.

A GitHub App is used instead of an OAuth App because its tokens are limited to the permissions above and the repositories the user picks. GitStory can't write to anything.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm run typecheck` | TypeScript |
| `npm run lint` | ESLint (Next.js and React Compiler rules) |
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | End-to-end tests (Playwright) against a production build. Run `npm run build` first. They use the demo, so no GitHub access is needed. |
| `npm run check` | Typecheck, lint, unit tests and build in one go |

## Deploying

GitStory is a standard Next.js app with no database, so it runs anywhere Next.js does (Vercel, a Node server, a container).

- Set `GITHUB_PUBLIC_TOKEN` so visitors share a 5,000/hour budget instead of 60.
- If you enable sign-in, set `APP_URL` and serve over HTTPS (the session cookie is `Secure` in production).
- The response cache and rate limiter live in memory per server instance. On serverless platforms each instance has its own, which is fine for correctness but means less cache sharing. See [ARCHITECTURE.md](./ARCHITECTURE.md).

## Privacy and security

- Public analysis needs no login. Sign-in is optional and read-only.
- The GitHub token never reaches the browser. It lives in an AES-256-GCM encrypted, `HttpOnly`, `SameSite=Lax` cookie and is only used server-side.
- Private responses are never stored in the shared server cache, are sent `Cache-Control: private, no-store`, and are only kept in your browser if you opt in.
- Signing out deletes private data cached in the browser. Disconnecting also revokes the grant on GitHub.
- The server only talks to `api.github.com` and `github.com`, builds every URL from validated parts, and refuses redirects.
- Commit messages and release notes are rendered as sanitized text or sanitized Markdown, and a strict Content Security Policy is applied.

## Known limitations

These are honest limits, not bugs waiting for a fix:

- **History depth.** GitStory fetches up to 1,000 default-branch commits by default (adjustable to 10,000 in Settings). Older history loads on demand, and every page says when results are partial.
- **Line statistics.** Exact additions and deletions per commit come from GitHub's GraphQL API, which requires a token. Without one, they're only available for the recent commits whose file details were fetched (40 by default).
- **File history and renames.** Per-file history uses GitHub's `commits?path=` and doesn't follow renames past the rename itself. Each file view loads up to 300 commits.
- **Tags.** A tag's date is known only if the tagged commit is in the analyzed history. Release dates come from GitHub releases.
- **Contributors.** GitHub's contributor list stops at 500 entries and merges by account. Authors without a GitHub account are grouped by name.
- **Rate limits.** Without a token or sign-in, GitHub allows about 60 requests per hour per server IP. A medium repository needs 50 to 150 requests on first analysis. Cached reports and ETag revalidation make repeat visits nearly free.
- **Per-instance cache.** The server cache and rate limiter are in memory, not shared between instances.
- **PDF export.** jsPDF's built-in fonts cover Latin-1 only. Other characters are replaced in the PDF; the CSV and JSON exports keep them.
- **Health signals** describe activity and configuration only. They don't measure code quality, security or reliability.
- **Commit counts** describe participation, not productivity or skill.

## Docs

- [ARCHITECTURE.md](./ARCHITECTURE.md): how the pieces fit together
- [ROADMAP.md](./ROADMAP.md): what's done and what's next
- [PROGRESS.md](./PROGRESS.md): build log by phase

## License

MIT
