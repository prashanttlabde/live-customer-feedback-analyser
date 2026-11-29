# ARCHITECTURE.md

Status: Phase A proposal. **No external doc has been checked yet**, so every platform/API claim below is marked NEEDS VERIFICATION and will be verified in the stage that uses it (per rule 5).

## 1. Stack and justification
| Layer | Choice | Why |
|---|---|---|
| Web | Next.js (App Router) + TypeScript strict + Tailwind | Brief's default; server components render approved-run snapshots fast |
| DB | Neon Postgres + Neon serverless driver + Drizzle ORM/drizzle-kit | Serverless-friendly on Vercel; typed schema; migrations; FTS via `tsvector` + GIN |
| Validation | Zod | Boundary validation for LLM JSON, imports, API inputs |
| LLM | Groq (free tier) via OpenAI-compatible API or official SDK (verify) behind `src/lib/llm/` | Provider-agnostic interface `generate({model, prompt, schema})` |
| Tests | Vitest, Playwright smoke | Per NFR-10 |
| Tooling | pnpm, GitHub Actions, Vercel | pnpm must be installed (not present on this machine) |
| Charts | Small SVG components or a lightweight lib (decide in Stage 11; verify with `npm view`) | Okabe-Ito palette, patterns, lazy-loaded |

Deviation: none proposed. Extra env var `DATABASE_URL_ADMIN` is added so the write role is never present in the Vercel environment.

## 2. System diagram
```mermaid
flowchart LR
  subgraph Admin[Admin: local, APP_MODE=admin]
    CLI[pipeline:* CLI / admin UI] --> LLMmod[llm module]
    CLI --> DBW[(Neon: write role)]
    CONN[Connectors + CSV/paste + doc ingest] --> CLI
  end
  LLMmod --> GROQ[Groq API]
  subgraph Viewer[Viewer: Vercel, APP_MODE=viewer]
    PAGES[Server-rendered pages + downloads] --> DBR[(Neon: read-only role)]
    ASK[/api/ask, /api/classify/] --> DBR
    ASK --> GROQ
    ASK -->|only writes| RL[(rate_limits)]
  end
  DBW --- DBR
```

## 3. Run-mode split
- **Viewer (Vercel, production):** `APP_MODE=viewer`, `DATABASE_URL` = read-only role. Pages, downloads, Ask, Classify, health. All mutating routes call `assertAdminMode()` which returns 403 in viewer mode. Admin UI routes (`/admin/*`) return 404/403 in viewer mode and are absent from nav.
- **Admin (local):** `APP_MODE=admin`, `DATABASE_URL_ADMIN` (write role), optional `ADMIN_TOKEN` on mutating routes. Pipeline never runs on Vercel.
- The guard lives in one server-side module (`src/lib/mode.ts`); every mutating route handler and server action must call it (enforced by a unit test that enumerates route files, plus the smoke test).

## 4. Pipeline design
Each step is a pure function in `src/pipeline/<step>.ts` with a CLI wrapper in `scripts/` and an admin API route/button calling the same function. All steps are idempotent, log structured JSON, and write progress to the DB so they resume.

`collect` → `import` → `clean` → (`open-code pilot`) → `classify` → `discover-themes` → `aggregate` → `synthesize` → `checks` → `approve`; isolated: `journey`.

- **clean:** PII scrub (regex for emails, phones incl. Indian formats, URLs with user handles, @handles, address-like patterns), normalise Unicode/whitespace, language tag (lightweight detection; verify library), dedupe hash (normalised text + source), drop < 5 words, set `voice`.
- **classify:** select items lacking a classification for the current `prompt_version`+`themes_version`; estimate (items × avg tokens, requests, minutes under env-configured limits read from Groq docs/account); require confirmation; worker pool bounded by `LLM_MAX_CONCURRENCY`, token-bucket by `LLM_MAX_REQUESTS_PER_MINUTE`; Zod validation; one repair retry; failures to `classification_failures`; on daily-quota exhaustion mark run `paused` with resume timestamp, exit cleanly; re-running continues.
- **aggregate:** deterministic SQL/TS: counts, Wilson intervals, cuts, stratified views, returners vs non-returners, InstaHelp toggle, company-voice exclusion; writes a snapshot row per (run, view) so public pages read precomputed JSON.
- **synthesize:** for each Q, code builds a "fact pack" (numbers + candidate verbatim quotes with item ids); the stronger model writes prose; post-validation rejects any number not in the fact pack and any quote not a substring.
- **Open-coding pilot:** ~100 customer items, prompt with no fixed themes, outputs free-text codes; admin reviews and the theme list is finalised as `themes.v1.json`. Discovery step later groups `unmet_need` + T16 (embedding-free: LLM labels single phrases; grouping by normalised keyword/cluster computed in code; admin merges).

## 5. Data model (Drizzle; main pipeline)
All tables have `id` (uuid/bigserial) and `created_at` unless stated.
- `sources`: type, name, url_or_id, access_method, access_note, status, `allow_raw_text_download` bool default false.
- `import_batches`: source_id, method (api|csv|paste|doc), file_name, row_count, kept_count, notes.
- `items`: market, market_method, in_scope_india (India scope filter; indexed), source_id, batch_id, external_id, public_url, text, rating smallint null, posted_at, voice (customer|company), collected_at, dedupe_hash unique, language, is_demo, `tsv` generated tsvector. Indexes: unique(dedupe_hash), (source_id), (voice, is_demo), (posted_at), GIN(tsv).
- `themes`: version, code, label, description, status (active|candidate|rejected), is_out_of_bounds bool.
- `classifications`: item_id, run_id, prompt_version, themes_version, model, raw_json jsonb, validated columns for each schema field (category, journey_stage, repeat_signal, themes text[], alternatives_used text[], sentiment, confidence, evidence_quote, …), classified_at. Unique(item_id, prompt_version, themes_version, model). Indexes on category, repeat_signal, city, household_type, discovery_channel, GIN(themes).
- `classification_failures`: item_id, prompt_version, error, attempts, last_attempt_at.
- `opportunity_config`: theme_code, controllability 0-3, link_to_metric 1-3, rationale, confirmed_by_admin bool, ai_proposed jsonb.
- `runs`: status (draft|approved|paused), config_snapshot jsonb, seed, prompt_versions jsonb, models jsonb, themes_version, created_at, approved_at. Latest approved selected by `approved_at desc`.
- `aggregates`: run_id, view_key, filters jsonb, payload jsonb, n.
- `answers`: run_id, question_no, answer_json (text, fact_pack, quotes, confidence, limitations), status (draft|approved).
- `golden_notes`: seed, item_id, failure_type, note, ai_draft, drafted_by (ai or admin), status (pending, accepted, edited), model, prompt_version, updated_at; unique per (seed, item).
- `golden_set`: seed, item_id, admin_labels jsonb, submitted_at. `golden_results`: model, prompt_version, field, agreement, per-item diffs jsonb, failure_notes.
- `corrections`: item_id, ai_output jsonb, corrected_output jsonb, reason, corrected_at.
- `checks`: run_id, check_key, blocking bool, status, details jsonb, ran_at.
- `reference_facts`: key, value, citation, url.
- `api_usage`: ts, purpose (classify|synth|journey|ask|classify_sandbox), model, requests, prompt_tokens, completion_tokens, status.
- `rate_limits`: key (e.g. `ask:<ip-hash>:<hour>` or `daily_tokens:<date>`), count/tokens, window_start. **Only table the viewer role may write.** IPs stored hashed with a server secret salt.

## 5b. Market scope
`src/lib/market.ts` resolves the market at import (`resolveMarket`): source or batch market first, then a text heuristic. `scripts/backfill-market.ts` assigned markets to items collected earlier (reviewer countries recovered from the original CSVs, then source labels, then the heuristic). Every analysis path filters `in_scope_india`; check 11 enforces it before publishing.

## 6. Journey module isolation
- Own migration file `drizzle/journey_*.sql`; tables `journey_runs` (status draft|approved, prompt version, model, scope filter, config, created/approved) and `journey_tags` (item_id, journey_run_id, primary_step, secondary_steps text[], experience, user_stage_hint, sentiment, evidence_quote, evidence_quote_en, confidence, reasoning). No FKs from main tables into journey tables; journey tables hold FKs to `items` only.
- Code lives under `src/journey/` and `src/app/journey/`; it imports from main code only read helpers (`items`, `classifications` selects). Main code imports nothing from `src/journey/` except the nav entry guarded by a "journey table exists and has an approved run" check; page shows an empty state otherwise.
- Own prompt `/prompts/journey.v1.md`, steps `/prompts/journey.v1.json`, CLI `pipeline:journey`, own approval, own checks list (non-blocking).
- **Grants:** migration ends with `GRANT SELECT ON journey_runs, journey_tags TO <readonly_role>`; the read-only role gets no writes. Admin role writes only these tables from journey code (enforced by a lint/test that greps `src/journey` for writes to other tables).
- Isolation test: in a test DB with journey tables dropped, main pages, checks, downloads and approval still pass.

## 7. API and route list
Pages: `/` (single call to action), `/overview` (stat cards, top opportunities, Ask | Classify composer, Run pipeline card), `/insights`, `/opportunities`, `/answers`, `/bias-and-limits`, `/evidence`, `/data` (read-only explorer), `/downloads` (all files, dictionary, stamp), `/checks`, `/journey`, `/how-it-works`; admin only: `/admin/run`, `/admin/import`, `/admin/golden-set`, `/admin/approve`. The composer calls the existing `/api/ask` and `/api/classify`; `/api/ask` also returns a code-computed `confidence` field.
API (viewer-safe): `POST /api/ask`, `POST /api/classify` (read-only DB plus `rate_limits` write; these are "POST but not mutating content"), `GET /api/downloads/[file]`, `GET /api/health`.
API (admin only, guarded): `POST /api/admin/{collect,import,clean,classify,discover,aggregate,synthesize,checks,approve,journey,golden,corrections,config}`.
Note: `/api/ask` and `/api/classify` are POST but allowed in viewer mode; the guard distinguishes "content-mutating" routes (403) from these two explicit allow-listed routes.

## 8. Security model
- Secrets only in env (`.env.local` locally; Vercel env for production). `.env.example` committed with no values.
- Two Postgres roles: `app_admin` (all privileges on content tables, local only) and `app_viewer` (`SELECT` on all tables; `INSERT, UPDATE, DELETE` on `rate_limits` only; no DDL). Drizzle migrations run with the admin role. Test: as `app_viewer`, `INSERT INTO items` fails.
- Viewer-mode guard server-side; ADMIN_TOKEN (constant-time compare) on admin mutations; admin routes also bound to localhost use.
- Security headers (CSP, X-Content-Type-Options, Referrer-Policy, frame-ancestors) in `next.config`; input length limits via Zod (Classify ≤ 1,000 chars; Ask ≤ configurable); parameterised queries only; LLM output rendered as text, never HTML.
- PII scrubbed before storage and before any LLM call; Classify/Ask inputs also scrubbed before sending.
- Rate limiting keyed on hashed IP in Postgres; daily token cap row; friendly 429/"busy" state.

## 9. Environment variables
As listed in the brief (all in `.env.example`): `APP_MODE`, `DATABASE_URL`, `ADMIN_TOKEN`, `LLM_PROVIDER`, `GROQ_API_KEY`, `LLM_MODEL_CLASSIFY`, `LLM_MODEL_SYNTH`, `LLM_MAX_REQUESTS_PER_MINUTE`, `LLM_MAX_CONCURRENCY`, `YOUTUBE_API_KEY`, `LLM_DAILY_TOKEN_CAP`, `RATE_LIMIT_ASK_PER_HOUR`, `RATE_LIMIT_CLASSIFY_PER_HOUR`, `MIN_N_FOR_CUTS`, `NEXT_PUBLIC_SITE_NAME`. Additions: `DATABASE_URL_ADMIN` (write role, local only), plus possibly threshold vars (dup-rate, min citations) proposed in Stage 9. No model names or limits hardcoded.

## 10. Source Access Matrix
Nothing below is verified yet. Method and status are my initial proposal; each gets VERIFIED only after I read the cited doc/terms in Stage 4 (Stage 0 for keys).

| Source | Proposed method | Key / free? | Status | What to check |
|---|---|---|---|---|
| Google Play reviews (IN, en) | `google-play-scraper` npm package, sort NEWEST, `country=in`, `lang=en`; CSV fallback | None / free | **VERIFIED live 2026-11-29** with google-play-scraper 10.1.4 (newest-first, paginated). Play ToS wording not read; user accepted the risk | Play ToS wording; `npm view google-play-scraper`; confirm `reviews()` sort option |
| Apple App Store reviews | Public RSS/JSON feed `https://itunes.apple.com/in/rss/customerreviews/page={n}/id={appId}/sortby=mostrecent/json` (≤ 50/page, ≤ 10 pages ≈ 500 newest per app) | None / free | **VERIFIED live 2026-11-29** (HTTP 200, 50 reviews/page, pages 1-10, page 11 returns 400; newest review dated the previous day). Apple ToS not read | Test live with a real app id; re-pull periodically to accumulate newer reviews |
| YouTube comments | Official Data API v3 `commentThreads.list`, `order=time` | Free Google Cloud API key; 10,000 units/day default, 1 unit per page | **VERIFIED live 2026-11-29** with a working key (about 1,260 comments collected) | Google ToS on storing comments not read |
| Reddit | **Manual paste/CSV only** (no free official API path; no scraping). Admin copies public posts/comments from chosen subreddits | None | Manual (decision 2026-11-29) | Reddit terms before enabling raw-text download |
| Trustpilot | Manual CSV/paste | None | Manual (by design) | Brief forbids automation; check redistribution before enabling raw download |
| Consumer complaint forums | Manual CSV/paste | None | Manual (by design) | Per-site terms |
| Social media (X, Facebook, Instagram, etc.) | Manual paste of public posts | None | Manual (by design) | Per-platform terms |
| Quora / blogs | Manual paste | None | Manual (by design) | Per-site terms |
| Shareholder letters, earnings-call transcripts | Document ingest (upload text/PDF text) | None | Manual (by design) | Source is public IR page; keep link; `voice=company` |
| Groq API (LLM) | OpenAI-compatible chat completions via `fetch`, `json_schema` strict output | Free key | **VERIFIED live 2026-11-29**: `openai/gpt-oss-120b` supports strict structured output; limits from response headers and docs: 1,000 requests/day, 8,000 tokens/minute, about 200,000 tokens/day | Limits can change; re-read the account limits page |
| Neon | `@neondatabase/serverless` + Drizzle (neon-http) | Free plan | **VERIFIED**: migrations applied, read-only role created and tested | Free-plan limits not checked |
| Vercel | Hobby deploy from GitHub | Free | **VERIFIED**: production live, env vars set, function default duration 300 s with fluid compute (Vercel docs) | Commercial-use clause not relevant to a student project |
| Drizzle | ORM + kit | n/a | NEEDS VERIFICATION | Neon-serverless adapter usage, generated tsvector columns, current versions |

Rule: the LLM only analyses stored text; it never browses.

## 11. Error handling and retry
Exponential backoff with jitter (max attempts configurable) on 429/5xx; honour `retry-after` headers; daily-quota detection pauses the run with a resume time; Zod failure → one repair retry naming the broken rule → else logged in `classification_failures` (never dropped); connector errors recorded on `import_batches`; all errors structured-logged; UI shows failed counts and a retry button (admin).

## 12. Cost control
Estimate-and-confirm before every LLM run (FR-12); fast model for bulk classification, stronger for synthesis; items truncated to a max length configurable; fact packs minimal; `api_usage` logging; viewer daily token cap and per-IP hourly limits. Caching Ask answers would need another viewer-writable table, so it is not designed in (possible addition if quota proves tight).

## 13. Testing strategy
Vitest: Wilson interval and aggregation with hand-computed fixtures; scoring rule and ties; PII scrub cases (Indian phone formats, emails, handles, addresses); dedupe; Zod schema valid/invalid; agreement metric; quote-substring; mode-guard enumeration. Playwright smoke: viewer rejects writes; Ask and Classify happy and refusal paths (LLM mocked in CI). CI: lint, typecheck, test, build via GitHub Actions. Isolation test for Journey (section 6). DB role test (read-only role cannot write content).

## 14. Deployment topology
GitHub repo (private recommended: fellow's name must not appear in the submission deck; repo name should be neutral) → Vercel (auto preview per branch, production from `main`, `APP_MODE=viewer`, read-only `DATABASE_URL`, `GROQ_API_KEY`, caps) → Neon (one project; branches optional; two roles). Admin runs `pnpm` scripts locally against Neon with the write role.

## 15. Open questions (mirrors Gate A list)
See chat summary; resolved answers will be recorded here after Gate A.
