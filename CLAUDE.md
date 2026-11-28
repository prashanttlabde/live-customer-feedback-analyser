# CLAUDE.md: operating rules for UC Discovery Engine

Source of truth: `MASTER_PROMPT_UC_Discovery_Engine.md` (project brief), `PRD.md`, `ARCHITECTURE.md`, `IMPLEMENTATION.md`. Work stage by stage from `IMPLEMENTATION.md`.

## Non-negotiable rules
1. **Scope discipline.** Build only what the PRD asks. Ideas go under "Proposed additions" in `PRD.md`; wait for approval.
2. **No fabricated data.** Never invent reviews, quotes, counts, percentages, URLs, sources or stats. Demo data: `is_demo = true`, labelled "DEMO DATA" in UI, excluded from downloads, checks and the Evidence Log.
3. **Numbers come from code and the database.** The LLM never produces counts, percentages or rankings. It labels single items and writes prose from numbers and quotes that code supplies.
4. **Quotes are verbatim** exact substrings of stored item text. A check enforces it.
5. **Verify before you use.** Never guess API endpoints, package names/versions, CLI flags or platform behaviour. Check current official docs or `npm view <pkg>`. If unverifiable, stop and ask.
6. **No hardcoded model names or rate limits.** Models come from env vars. Provider is Groq free tier behind the provider-agnostic `llm` module. Read limits from Groq docs / account page.
7. **Permitted sources only.** No logged-in or private Urban Company data. Respect each source's ToS; otherwise manual CSV/paste import. The LLM analyses stored text only; it never browses or fetches.
8. **No secrets in git.** `.env.local` is gitignored; `.env.example` has no real values.
9. **Stage gates.** After each stage: run verification, commit, report. Stop at every GATE.
10. **Quality.** TypeScript strict, no `any`, small files, handled errors, no dead code, no TODOs in committed code.
11. **When unsure, ask one concise question.**

## Run-mode rules
- `APP_MODE=viewer` (deployed): read-only; run/import/label/approve controls hidden; every mutating route returns 403, enforced **server-side**. Production DB role is read-only for content tables (writes only to `rate_limits`).
- `APP_MODE=admin` (local only): pipeline and admin UI, write DB role, optional `ADMIN_TOKEN`. Pipeline never runs on Vercel.
- PII is scrubbed before storage and before any text goes to the LLM.
- The Journey module is isolated: it reads `items` and `classifications`, writes only `journey_*` tables, has its own prompt, CLI, approval. Main pipeline must behave identically without it.

## Report after each stage (exact format)
**Done / Evidence (commands + results) / Issues / Next stage / Anything you need from me**

Do not pass the secrets through chat. Never commit `.env.local`.
