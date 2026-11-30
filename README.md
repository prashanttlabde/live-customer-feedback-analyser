# UC Discovery Engine

AI-powered discovery engine for the NextLeap PM Fellowship graduation project (Part 1). It analyses public customer conversations about home services in India and ranks opportunity areas that could raise the share of customers who book again within 90 days.

Independent student project. Not affiliated with Urban Company. Uses only public data.

## How it is deployed
- **Viewer (production, Vercel):** `APP_MODE=viewer`. Reads the latest approved run from Neon with a read-only database role. Every run, import, label and approve control is hidden and every mutating API route returns 403. The only writes are rate-limit counters.
- **Admin (your machine):** `APP_MODE=admin`. Runs the pipeline and the admin pages with the write role. Long AI jobs never run on Vercel.

## Setup (local)
1. Node 24 and pnpm 12 (`npm install -g pnpm`).
2. `pnpm install`
3. Copy `.env.example` to `.env.local` and fill it in (see below). Never commit `.env.local`.
4. `pnpm db:migrate` (creates tables), then `pnpm db:viewer-role` (creates the read-only role and writes `DATABASE_URL`).
5. `APP_MODE=admin pnpm dev` and open http://localhost:3000/overview.

## Environment variables
| Variable | Where | Purpose |
|---|---|---|
| `APP_MODE` | both | `viewer` (default, safe) or `admin` |
| `DATABASE_URL` | both | read-only Postgres role (Neon) |
| `DATABASE_URL_ADMIN` | local only | write role; never set on Vercel |
| `ADMIN_TOKEN` | local, optional | extra token for admin mutations |
| `GROQ_API_KEY`, `LLM_PROVIDER` | both | Groq key (free tier); provider defaults to `groq` |
| `LLM_MODEL_CLASSIFY`, `LLM_MODEL_SYNTH` | local (`LLM_MODEL_CLASSIFY` also Vercel) | model ids, e.g. `openai/gpt-oss-120b` |
| `LLM_MAX_REQUESTS_PER_MINUTE`, `LLM_MAX_TOKENS_PER_MINUTE`, `LLM_MAX_CONCURRENCY`, `LLM_TOKENS_PER_DAY` | local | throttling to the free-tier limits on the Groq limits page |
| `LLM_DAILY_TOKEN_CAP` | Vercel | cap on viewer Ask/Classify tokens per day |
| `RATE_LIMIT_ASK_PER_HOUR`, `RATE_LIMIT_CLASSIFY_PER_HOUR` | Vercel | per-IP limits |
| `MIN_N_FOR_CUTS` | both | groups smaller than this show "insufficient data" |
| `IP_HASH_SALT` | Vercel, optional | salt for hashing IPs in rate limits |
| `YOUTUBE_API_KEY` | local | YouTube Data API (free key) |
| `NEXT_PUBLIC_SITE_NAME`, `NEXT_PUBLIC_LANDING_HEADING`, `NEXT_PUBLIC_LANDING_SUBTITLE`, `NEXT_PUBLIC_CTA_LABEL` | both | landing page copy |

## Start admin mode (whenever you need to run the pipeline)
```
cd "/Users/prashanttlabde/My files/PM/Graduation project"
export PATH="$HOME/.npm-global/bin:$PATH"   # once per terminal, or add it to ~/.zshrc
pnpm dev:admin                              # admin pages at http://localhost:3000/overview (Ctrl+C to stop); listens on this computer only
```
The pipeline commands below run in a terminal and do not need the web app. The admin pages (`/admin/golden-set`, `/admin/approve`, `/admin/import`) need `pnpm dev:admin`. The live Vercel site always stays in viewer mode.

## Pipeline commands (admin, local)
```
pnpm pipeline:source add|list          # source registry
pnpm pipeline:collect apple|play|youtube --source "<name>" ...
pnpm pipeline:import csv|paste|doc --source "<name>" --file path [--market IN|AE|SA|other]   # market defaults to the source label, then the text heuristic
pnpm pipeline:clean                    # re-scrub stored items
pnpm pipeline:opencode                 # open-coding pilot (no fixed themes)
pnpm pipeline:classify [--yes --wait]  # dry run shows the estimate; --yes starts; --wait resumes after quota resets
pnpm pipeline:aggregate                # counts, intervals, cuts, ranking snapshots
pnpm pipeline:synthesize               # Q1-Q8 drafts from code-supplied facts
pnpm pipeline:checks                   # run the automated checks
pnpm pipeline:approve                  # approve and publish if all blocking checks pass
pnpm pipeline:journey [--yes --wait --source "<name>" --band "1-2 stars" --limit N]  # isolated journey-step tagging (run after classify finishes); --approve publishes it separately
pnpm pipeline:evidence                 # writes docs/pilot/evidence-log.md
```
Golden set, corrections and approval also have admin pages (`/admin/golden-set`, `/admin/approve`).

## Market scope
Only India items are analysed. Each item stores `market`, `market_method` and `in_scope_india`; non-India items stay in the database but are excluded from classification, aggregates, rankings, downloads, Ask, Journey and the golden set. Counts (collected, kept, excluded) appear on the Data page and in the Evidence export.

## Data sources
Apple App Store public reviews feed, Google Play (public pages, newest first), YouTube Data API, and manual CSV/paste import for Trustpilot and others. Some imported files supplied paraphrased summaries; those sources are labelled "summarised" and kept out of the golden set. See `ARCHITECTURE.md` for the source access matrix and `docs/import-template.csv` for the CSV format.

## Redeploy
Pushing to `main` redeploys on Vercel. After changing an environment variable in Vercel, click Redeploy on the latest deployment. Database changes: run `pnpm db:generate` then `pnpm db:migrate` locally.

## Tests
`pnpm lint && pnpm typecheck && pnpm test && pnpm build`, then `pnpm e2e` (Playwright against the production build in viewer mode; uses installed Chrome and needs database credentials in `.env.local`).

## Documents
`PRD.md`, `ARCHITECTURE.md`, `IMPLEMENTATION.md`, `CLAUDE.md`.
