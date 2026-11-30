# IMPLEMENTATION.md

Stage-by-stage plan. Report after every stage as: **Done / Evidence (commands + results) / Issues / Next stage / Anything you need from me**. Stop at every GATE. Commands assume repo root and pnpm; package names/versions are verified with `npm view <pkg>` before install (rule 5).

**Timeline note.** Deadline 13 Dec 2026, 3:59 PM IST; today is 29 Nov (14 days). Critical path = Stages 0-11, 13, 14, 15. Stage 14b (Journey) stays last by design. Data collection (admin-side, human) should start during Stages 1-4.

Source/platform facts are NEEDS VERIFICATION until the stage that uses them (see ARCHITECTURE.md section 10).

---

## Stage 0: Pre-flight (human + agent)
- **Objective:** toolchain and accounts ready.
- **Tasks:** agent checks Node LTS, pnpm, git; installs pnpm if approved (`corepack enable` or `npm i -g pnpm`, verified first). Human creates: GitHub repo (private, neutral name), Neon project with write role `app_admin` and read-only `app_viewer`, Vercel account linked to GitHub, free Groq API key, free YouTube Data API key (Google Cloud, no billing). Agent reads Groq models/limits docs and lists candidate models for `LLM_MODEL_CLASSIFY` / `LLM_MODEL_SYNTH`.
- **Files touched:** none (human fills `.env.local` later).
- **Commands:** `node -v && pnpm -v && git --version`; `npm view pnpm version`.
- **Verification:** versions printed; checklist of accounts ticked by human.
- **Rollback:** n/a.
- **Commit message:** none.
- **GATE:** human confirms accounts and puts keys in `.env.local` themselves (never in chat or git).

## Stage 1: Repo and scaffold
- **Objective:** buildable Next.js strict TS + Tailwind app, docs committed, pushed.
- **Tasks:** first commit of Phase A docs (+ decide whether to commit `MASTER_PROMPT_UC_Discovery_Engine.md`); `pnpm create next-app` (verified flags); enable `strict`; scripts `lint`, `format`, `typecheck`, `test`; folders `/src`, `/prompts`, `/scripts`, `/docs`; `.gitignore` (incl. `.env*.local`), `.env.example`; push to GitHub.
- **Files touched:** `package.json`, `tsconfig.json`, `src/**`, `.gitignore`, config files.
- **Commands:** `pnpm lint && pnpm typecheck && pnpm build`; `git push -u origin main`.
- **Verification:** all three pass; repo visible on GitHub; no secrets tracked (`git ls-files | grep -i env`).
- **Rollback:** delete scaffold commit, `git reset --hard <docs commit>`.
- **Commit message:** `chore: scaffold Next.js app with strict TypeScript and tooling`
- **GATE:** none.

## Stage 2: Design system, app shell, landing (landing redesigned in the 2026-11-29 UI change: one call to action to /overview; the Ask | Classify composer now lives on /overview; /downloads added)
- **Objective:** visual shell with correct empty/loading/error states.
- **Tasks:** tokens (surfaces, text, accent, Okabe-Ito palette); glow background with reduced-motion handling; sidebar layout with mode badge from `APP_MODE`; all routes as static placeholders; landing (heading, pill input, Ask | Classify toggle, Q1-Q8 rows 3 at a time with dismissible first, Download pill, footer disclaimer); `/how-it-works` skeleton.
- **Files touched:** `src/app/**`, `src/components/**`, `src/styles/tokens.css`, `tailwind` config.
- **Commands:** `pnpm dev`; `pnpm build`.
- **Verification:** visual check at 360 px and 1920 px; keyboard-only navigation; contrast check (AA); `prefers-reduced-motion` stops glow pulse; no emoji.
- **Rollback:** revert commit.
- **Commit message:** `feat(ui): design tokens, app shell, landing page and route placeholders`
- **GATE:** none (visual review welcome).

## Stage 3: Database, mode guard, first deploy
- **Objective:** schema, guard, roles, deployed shell.
- **Tasks:** Drizzle schema for all main tables (ARCHITECTURE section 5) and generated `tsvector`; migrations run with admin role; seed script writing `is_demo=true` rows only; `src/lib/mode.ts` guard used by every mutating route; `/api/health` (DB connectivity + mode); SQL to create `app_viewer` with SELECT + write on `rate_limits` only; Vercel project, env vars (viewer, read-only URL); deploy shell.
- **Files touched:** `src/db/**`, `drizzle/**`, `scripts/seed.ts`, `src/lib/mode.ts`, `src/app/api/**`, `docs/db-roles.sql`.
- **Commands:** `pnpm drizzle-kit generate && pnpm drizzle-kit migrate`; `pnpm seed`; `curl -i -X POST $URL/api/admin/collect` (expect 403); `psql` as viewer: `INSERT INTO items ...` (expect permission denied); `INSERT INTO rate_limits ...` (expect success).
- **Verification:** viewer-mode POST returns 403; read-only role cannot write content tables; health shows DB connected on Vercel; demo rows labelled "DEMO DATA".
- **Rollback:** drizzle down/drop tables on dev branch; redeploy previous Vercel build.
- **Commit message:** `feat(db): schema, mode guard, health route and read-only role`
- **GATE:** human confirms Vercel URL loads and health shows DB connected.

## Stage 4: Ingestion (market scope added 2026-11-30: drizzle/0003_market_scope.sql, src/lib/market.ts, pnpm db:backfill-market; blocking check 11 added to Stage 9)
- **Objective:** items collected, scrubbed, deduped, with stats.
- **Tasks:** source registry CRUD (admin); verify each connector's docs/ToS (Play via `google-play-scraper` newest-first, Apple RSS newest-first, YouTube `order=time`; Reddit is manual paste/CSV only), build only verified ones, else CSV; CSV upload and paste import with column mapping; document ingest (text/PDF text; split by paragraph/Q&A) tagged `voice=company`; PII scrub module; dedupe; cleaning (normalise, language tag, drop < 5 words); collection stats; admin UI and CLI (`pipeline:collect`, `pipeline:import`, `pipeline:clean`).
- **Files touched:** `src/pipeline/{collect,import,clean}.ts`, `src/lib/pii.ts`, `src/connectors/**`, `scripts/**`, admin pages, tests.
- **Commands:** `pnpm test`; `pnpm pipeline:import -- --file sample.csv --source <id>`; `pnpm pipeline:clean`.
- **Verification:** unit tests for scrub and dedupe pass; import a small CSV the human supplies; stats equal row counts; connector verification notes written into ARCHITECTURE section 10 (status VERIFIED with doc link).
- **Rollback:** delete by `import_batch_id`.
- **Commit message:** `feat(ingest): connectors, CSV/paste/doc import, PII scrub, dedupe and stats`
- **GATE:** none (human supplies CSV).

## Stage 5: Open-coding pilot and classification pipeline
- **Objective:** data-derived themes, then robust classification.
- **Tasks (a):** `llm` module (provider-agnostic) with Groq adapter (verify SDK/endpoint, structured-output support, limits); open-coding pilot of ~100 customer items with no fixed themes; propose theme list; write `/prompts/themes.v1.json`. **GATE: human approves `themes.v1`.**
- **Tasks (b):** `/prompts/classify.v1.md` with exact enums and JSON-only rules; Zod schema; batching, concurrency, retry/backoff, token bucket, resumability across days, 429 and daily-quota pause/resume, estimate-and-confirm, `api_usage` logging, failures table; `pipeline:classify`.
- **Files touched:** `src/lib/llm/**`, `src/pipeline/{opencode,classify}.ts`, `src/schemas/classification.ts`, `/prompts/**`, tests.
- **Commands:** `pnpm pipeline:opencode`; `pnpm pipeline:classify -- --limit 20`; rerun; simulated 429 test (`pnpm test llm`).
- **Verification:** 20-item sample 100% schema-valid or logged failures; re-run skips completed items; simulated 429 pauses and resumes cleanly; Hindi/Hinglish sample classified in place.
- **Rollback:** delete classifications by prompt version.
- **Commit message:** `feat(classify): open-coding pilot, versioned prompt and resumable classification pipeline`
- **GATES:** approve `themes.v1`; approve estimated requests/time before first real run.

## Stage 6: Theme discovery, aggregation, bias module, scoring
- **Objective:** all numbers computed by code.
- **Tasks:** theme-discovery step (group `unmet_need` + T16, counts by code, admin accept/reject, versioned themes and re-classification of affected items); aggregation (counts, shares, Wilson 95%, cuts, min-n suppression, stratified views, company-voice exclusion, InstaHelp toggle, returners vs non-returners); `reference_facts` and optional labelled re-weighted view; scoring with printed rule; admin config for controllability/link-to-metric with rationale and AI-proposal; out-of-bounds handling; `pipeline:aggregate`.
- **Files touched:** `src/analysis/**`, `src/pipeline/{discover,aggregate}.ts`, tests with fixtures.
- **Commands:** `pnpm test analysis`; `pnpm pipeline:aggregate`.
- **Verification:** hand-computed fixture tests pass; recomputing from DB gives identical numbers; rule string matches the printed one.
- **Rollback:** drop aggregate snapshots for the run.
- **Commit message:** `feat(analysis): aggregation, Wilson intervals, bias views and opportunity scoring`
- **GATE:** none.

## Stage 7: Synthesis, Ask, Classify, rate limits
- **Objective:** Q1-Q8 answers and viewer-facing test boxes.
- **Tasks:** fact-pack builder and Q1-Q8 synthesis with post-validation (numbers and quotes); Ask endpoint (FTS + aggregates, cites item ids, refuses on thin evidence); Classify sandbox (nothing stored, scrub first, ≤ 1,000 chars); Postgres rate limiter and daily token cap in `rate_limits`; friendly busy/timeout states.
- **Files touched:** `src/pipeline/synthesize.ts`, `src/app/api/{ask,classify}/route.ts`, `src/lib/ratelimit.ts`, tests.
- **Commands:** `pnpm pipeline:synthesize`; `pnpm test`; N+1 curl loop against local viewer mode.
- **Verification:** quote-substring check passes; the N+1th request returns 429; Ask refuses an unsupported question; Classify stores nothing (row counts unchanged).
- **Rollback:** delete draft answers.
- **Commit message:** `feat(answers): Q1-Q8 synthesis, grounded Ask, Classify sandbox and rate limiting`
- **GATE:** none.

## Stage 8: Evidence module (extended 2026-11-30: golden_notes table, prompts/golden-note.v1.md, AI-drafted failure notes grouped by item with Accept and Accept all, suggested corrections with Confirm)
- **Objective:** golden set, corrections, export.
- **Tasks:** seeded stratified 20-item sampler; blind labelling UI that hides AI output until all 20 submitted; reveal-and-compare; agreement per field (exact + set overlap); failure notes; per-model storage; corrections log; Evidence Markdown export.
- **Files touched:** `src/evidence/**`, `src/app/admin/golden-set/**`, `src/app/evidence/**`, tests.
- **Commands:** `pnpm test evidence`.
- **Verification:** agreement metric tests; blindness verified (AI fields absent from payload until reveal); export contains sources/volumes, golden-set size/agreement/failures, corrections, prompt versions, models, run id/date.
- **Rollback:** delete golden rows for the seed.
- **Commit message:** `feat(evidence): blind golden set, agreement metrics, corrections and export`
- **GATE:** none.

## Stage 9: Checks and Approve and Publish
- **Objective:** enforce quality before publishing.
- **Tasks:** implement all 10 checks (section 9 of PRD); threshold env/config; run statuses; approve screen listing checks; blocking rule; viewers see latest approved run; `pipeline:checks`, `pipeline:approve`.
- **Files touched:** `src/checks/**`, `src/pipeline/{checks,approve}.ts`, `src/app/checks`, `src/app/admin/approve`.
- **Commands:** `pnpm pipeline:checks`; `pnpm test checks`.
- **Verification:** a failing blocking check prevents approval; demo data never appears in a published run; viewer guard check passes.
- **Rollback:** set run back to draft.
- **Commit message:** `feat(publish): automated checks and approve-and-publish gate`
- **GATE:** none.

## Stage 10: Downloads
- **Objective:** CSV/JSON exports.
- **Tasks:** endpoints for files (a)-(f); data dictionary; run stamp; per-source `allow_raw_text_download` handling (20-word quote only when false); PII and demo exclusion.
- **Files touched:** `src/app/api/downloads/**`, `src/lib/export/**`, `src/app/data`.
- **Commands:** `curl -o ... $URL/api/downloads/<file>`; `pnpm test export`.
- **Verification:** open each file; no PII; no demo rows; counts match UI; full text absent for sources with the flag false.
- **Rollback:** revert commit.
- **Commit message:** `feat(data): downloadable CSV/JSON with dictionary and run stamp`
- **GATE:** none.

## Stage 11: Wire UI to data (Overview, /data, /downloads, Insights, Opportunities, Answers, Bias and limits, Evidence and Checks are wired; Journey stays a placeholder until Stage 14b)
- **Objective:** all pages show real approved data.
- **Tasks:** Overview, Insights (filters, ranking-rule line, charts, returners vs non-returners), Opportunities, Answers, Bias and limits, Evidence, Data, Checks, How it works (1920×1080, text ≥ 26 px, colour-blind-safe); loading/empty/error states; n on every chart; banners.
- **Files touched:** `src/app/**`, `src/components/charts/**`.
- **Commands:** `pnpm build`; local viewer-mode run; a script recomputing top figures.
- **Verification:** every on-screen number equals a recomputed query; n shown on every chart; screenshot of How it works at 1920×1080 passes the font-size check.
- **Rollback:** revert commit.
- **Commit message:** `feat(ui): connect all pages to approved run data`
- **GATE:** none.

## Stage 12: Testing and hardening (done: security headers, axe accessibility tests in e2e/a11y.spec.ts, dependency audit clean via a pnpm override, CI workflow written at docs/ci.yml, to be moved to .github/workflows/ci.yml once the GitHub token has the workflow scope; e2e is run locally because it needs database credentials)
- **Objective:** green CI, secure headers.
- **Tasks:** unit tests complete; Playwright smoke in `e2e/` (landing has exactly one call to action to /overview; viewer rejects writes; Ask and Classify work on /overview with mocked responses; mobile drawer; /data and /downloads load). CI will need the database env vars as secrets; a11y pass; security headers; `pnpm audit`; GitHub Actions workflow (lint, typecheck, test, build).
- **Files touched:** `tests/**`, `.github/workflows/ci.yml`, `next.config.*`.
- **Commands:** `pnpm lint && pnpm typecheck && pnpm test && pnpm exec playwright test && pnpm build && pnpm audit`.
- **Verification:** all green locally and in CI.
- **Rollback:** revert commit.
- **Commit message:** `test: smoke tests, a11y pass, headers and CI`
- **GATE:** none.

## Stage 13: Production go-live
- **Objective:** public viewer deployment.
- **Tasks:** production env vars (`APP_MODE=viewer`, read-only `DATABASE_URL`, `GROQ_API_KEY`, caps); preview deploy then production; smoke test live URL; confirm no admin controls, write routes 403.
- **Files touched:** none (Vercel config), maybe `vercel.json` after verification.
- **Commands:** `vercel` / dashboard deploy; `curl -i -X POST $PROD/api/admin/import` (expect 403).
- **Verification:** live smoke passes.
- **Rollback:** Vercel instant rollback.
- **Commit message:** `chore(deploy): production configuration`
- **GATE:** human confirms the public link in an incognito window.

## Stage 14: Real run (admin, local) (done 2026-11-30: main run and journey run approved and published; see docs/ACCEPTANCE.md)
- **Objective:** real data, evidence, published.
- **Tasks:** human imports sources; agent guides collect → clean → classify → aggregate → synthesise → checks; human labels golden set (20), enters 2-3 corrections, sets controllability/link-to-metric with rationale; Evidence export; Approve and Publish.
- **Commands:** `pnpm pipeline:collect|import|clean|classify|aggregate|synthesize|checks|approve`.
- **Verification:** production shows the approved run; downloads work; volume stated honestly in the Evidence Log.
- **Rollback:** set run to draft (viewers then see the previous approved run or empty state).
- **Commit message:** `chore(run): record run config and prompt versions` (no data in git)
- **GATE:** none (human-driven).

## Stage 14b: Journey module (isolated)
- **Objective:** per-step segregation without touching main pipeline.
- **Tasks:** own migration with grants for `app_viewer`; `/prompts/journey.v1.md` + `journey.v1.json`; `pipeline:journey` with estimate-and-confirm and scope limits; tagging; `/journey` page; downloads; journey checks; separate approval; human reviews a sample and approves; deploy.
- **Commands:** `pnpm pipeline:journey -- --source <id> --rating 1-2`; `pnpm test journey-isolation`.
- **Verification:** with journey tables dropped in a test DB, every main page, check, download and approval still works; step counts recompute from tags.
- **Rollback:** drop `journey_*` tables; main unaffected.
- **Commit message:** `feat(journey): isolated journey-step tagging, page, downloads and checks`
- **GATE:** human confirms Journey page and downloads on the live URL.

## Stage 15: Final acceptance and handover (checklist walked in docs/ACCEPTANCE.md; release tag v1.0.0)
- **Objective:** sign-off.
- **Tasks:** walk PRD section 15 checklist on the live URL; complete README (setup, modes, commands, env, local admin run, redeploy) and `.env.example`; update docs to match what was built; tag release.
- **Commands:** `git tag v1.0.0 && git push --tags`.
- **Verification:** every checklist box true.
- **Rollback:** delete tag.
- **Commit message:** `docs: final README, env reference and release notes`
- **GATE:** human signs off.
