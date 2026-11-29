# PRD: UC Discovery Engine (Part 1 of the NextLeap PM Fellowship Graduation Project)

Working title "UC Discovery Engine" (`NEXT_PUBLIC_SITE_NAME`). Footer on every page: "Independent student project. Not affiliated with Urban Company. Uses only public data."

## 1. Problem and context

**Programme.** NextLeap PM Fellowship, Graduation Project, Nov 2026. Submission deadline **13 Dec 2026, 3:59:00 PM IST**, no late submissions.

**Scenario.** The author is a PM on Urban Company's Consumer Growth Team. A customer books a home service (deep clean, AC service, plumber, salon). The professional arrives, the job is done, they pay. Some book again within weeks; many do not. The team does not know what separates the two.

**Strategic goal.** Increase the percentage of customers who book another service within 90 days of a completed booking.

**Metric definition.** Pick a month. Every customer whose first completed booking in that month was in a core category is counted once; that booking is their anchor booking. Quick-service housekeeping (InstaHelp) is excluded. A customer "books another service" if they complete any later booking, in any category, within 90 days of the anchor. Redos, warranty claims and bookings ending in a refund do not count. About 84% of Urban Company's net transaction value is from repeat customers.

**Constraints.** The user problem is not given; it must be discovered. The solution **cannot** offer discounts, coupons or memberships, change pricing, or change what service professionals earn or how they are managed. It must work from the customer's side.

**This build = Part 1 only:** an AI-powered Discovery Engine that analyses public feedback at scale, quantifies and compares opportunity areas against the metric, shows how the data was gathered, themed, validated, and produces the data behind the AI Evidence Log. Parts 2-8 (metric decomposition, interviews, problem definition, MVP, MVP testing, success metrics, risks) and the deck are out of scope for this repo; the engine feeds them.

## 2. Goals
1. Show what was collected and analysed (sources, volumes).
2. Show themes quantified (n, 95% Wilson intervals) and opportunity areas ranked against the 90-day repeat metric by a printed rule.
3. Answer Q1-Q8 grounded in stored evidence with verbatim quotes.
4. Make both biases visible and handled.
5. Show validation evidence: golden set, agreement, failures, corrections.
6. Let mentors **test the workflow** (Classify box; Ask box).
7. Let anyone download the data (approved run, no PII, no demo data, source-ToS respecting).
8. Only the admin can run the pipeline.

**Success** = every item of the Acceptance Checklist (section 12 below) is true on the deployed URL.

## 3. Non-goals (do NOT build)
The MVP (Part 5), the deck, interview tooling, surveys, user accounts/sign-in for viewers, payments, chat history, multi-language UI, any action on Urban Company's systems, any booking/messaging, any discount/pricing feature, the metric tree itself (FR-33).

## 4. Users
- **Admin** (the author): runs the pipeline locally, imports data, labels the golden set, sets controllability / link-to-metric, approves runs.
- **Viewers / mentors:** read approved results, download data, use Ask and Classify. No login.

## 5. User stories
- As a mentor, I open the URL and see sources analysed, volumes, and how themes were derived.
- As a mentor, I paste a public review into Classify and see the structured result and fired theme codes; nothing is saved.
- As a mentor, I ask a free-text question and get an answer only from stored data with cited item ids, or an honest "insufficient evidence".
- As a mentor, I see opportunity areas ranked with the formula printed and out-of-bounds themes listed separately.
- As a mentor, I compare returners vs non-returners (Q6).
- As a mentor, I see how the 20-item golden set agreed with the engine and where it failed.
- As a mentor, I download CSV/JSON with a data dictionary and run stamp.
- As admin, I import CSVs/documents/connectors, see an estimate before any LLM run, resume across days after quota exhaustion, label blind, approve only when blocking checks pass.
- As admin, I segregate items by customer-journey step (Journey module) without disturbing the main pipeline.

## 6. The eight questions
Q1 What do customers expect once a booking is complete? Q2 How do they decide a home service is needed, and when? Q3 Who/what do they turn to when they need the same or a different service again? Q4 How do they describe, in their own words, why they did or did not book again? Q5 What do they do outside the app (local providers, neighbours, family, WhatsApp)? Q6 What separates returners from non-returners, in their own accounts? Q7 How do patterns differ by category, city, household type, discovery channel? Q8 What unmet needs emerge consistently?

## 7. Method (summary)
Collect → Clean (PII scrub, normalise, dedupe, drop < 5 words, tag voice) → Open-code pilot (~100 items, no fixed themes) → Classify (fixed versioned schema, strict JSON) → Theme discovery (unmet_need + T16 grouping; admin accepts/rejects; versioned re-classification) → Aggregate (code) → Bias accounting → Opportunity scoring → Synthesise Q1-Q8 (code-supplied numbers and quotes) → Validate (checks, golden set, corrections) → Approve and Publish → Present and export.

## 8. Functional requirements
Numbering follows the brief. Wording is condensed; the brief remains the authority.

**Run modes**
- FR-1 `APP_MODE=viewer|admin`. Viewer: results from DB, all run/import/label/approve controls hidden, every mutating API route returns 403, with the notice "Viewer mode: results are loaded from the database and run buttons are hidden. Set APP_MODE=admin locally to run the steps." Admin runs locally only.
- FR-2 Admin mode may require `ADMIN_TOKEN` for mutating routes.

**Collection (admin)**
- FR-3 Source registry (type, name, URL/ID, permitted-access note, status).
- FR-4 Connectors, each verified against current docs/terms before build, else CSV fallback: Google Play (India, English, public pages), Apple App Store public customer-reviews feed, YouTube Data API for supplied video URLs (newest first). **Reddit: manual paste/CSV only** (no free official API path; decision 2026-11-29, supersedes the brief's Reddit connector).
- FR-5 Manual import (CSV upload, paste) for Trustpilot, complaint forums, social media, Quora/blogs. No automated scraping.
- FR-6 Document ingest for public shareholder letters and earnings-call transcripts (text/PDF text, split by paragraph or Q&A turn), `voice=company`, never in customer prevalence.
- FR-7 Item fields: source, source type, external id, public URL, cleaned text, rating (nullable), posted date, voice, collected date, dedupe hash, import batch id, language, `is_demo`.
- FR-8 PII scrub before storage (no usernames, emails, phones, addresses; never store reviewer names): regex plus a check.
- FR-9 Collection stats: items per source, per rating band, date range, share kept after clean/dedupe.

**Classification (admin)**
- FR-10 Classify with configured LLM using `/prompts/classify.v1.md` and the strict schema (section 10 of this doc). Store prompt version, model, raw JSON, validated fields, timestamps.
- FR-10b Use Groq `json_schema` structured outputs where the chosen model supports it (verify); else `json_object` mode (prompt contains "JSON"), validate with Zod, one repair retry stating the broken rule.
- FR-11 Batch, resumable, idempotent (skip items already classified for same prompt version), concurrency-limited, retry with backoff, failures logged not dropped.
- FR-12 Before any run show estimated item count, requests, tokens and duration under current free-tier limits; require explicit confirmation. Log actual usage in `api_usage`. Handle 429 and daily-quota exhaustion: back off, pause, resume next day without losing progress. *(The brief's FR-12 text is partly cut off; this reconstruction is flagged in Open Questions.)*

**Analysis (code)**
- FR-13 Theme prevalence and intensity with n and 95% Wilson intervals; cuts by source, rating band, category, city, household type, discovery channel, month, and repeat_signal (Returners = `repeated`+`intends_to_repeat` vs Non-returners = `lapsed`+`switched_away`; `unclear` excluded). InstaHelp kept but excluded from headline prevalence by default with a visible include toggle. Cuts below configurable min n show "insufficient data".
- FR-14 Opportunity scoring/ranking by the displayed rule (section 11). Admin sets controllability and link-to-metric per theme with written rationale; AI may propose, admin confirms.
- FR-15 Out-of-bounds themes (only fix needs discounts/coupons/membership/pricing/professional earnings or management) get controllability 0, excluded from ranking, still shown as evidence.

**Bias**
- FR-16 "Bias and limits" page (section 12 of this doc).

**Answers**
- FR-17 For each of Q1-Q8: synthesised answer, top themes with counts and shares (code), 3-5 verbatim quotes with source and item id (and public link), confidence, limitations, segment differences only where n suffices. Admin-run AI step, then admin-approved. Q6 uses Returners vs non-returners; Q7 shows category, city, household, discovery cuts; Q8 uses `unmet_need` phrases and accepted discovered themes.
- FR-18 Landing **Ask** box: free-text question answered only from approved stored data (Postgres FTS + filters + code aggregates + verbatim quotes). Insufficient evidence is stated. Every claim cites item ids. Read-only, rate-limited.
- FR-19 Landing **Classify** box: up to 1,000 characters; same prompt and schema; shows structured result and fired theme codes; nothing saved; rate-limited; warning "Do not paste personal information."

**Validation and evidence**
- FR-20 Golden set: seeded stratified sample of 20 across source types; labelled in a UI that **hides AI output until all 20 are submitted**; "Reveal and compare" computes per-field agreement (exact: category, repeat_signal, top theme; set overlap: themes), lists every disagreement with a free-text "why the engine failed". Stored per model so re-runs compare models.
- FR-21 Corrections log: item, AI output, corrected output, reason, date (2-3+ entries).
- FR-22 Evidence export: one-click Markdown with sources/volumes, golden-set size/agreement/failures, corrections, prompt versions, model names, run id and date.
- FR-23 Checks page (section 9).

**Publishing and download**
- FR-24 Runs `draft → approved`; viewers see only the latest approved run; Approve screen shows checks and requires all blocking checks to pass.
- FR-25 Downloads (viewers, approved only, no PII, no demo). Per-source `allow_raw_text_download` (default false): when false, files carry only classification fields, evidence quote (max 20 words), source name, public URL and id, not full text. Files (CSV+JSON): (a) items, (b) classifications, (c) theme summary with counts/intervals, (d) opportunity ranking with rule parameters, (e) golden set results and corrections, (f) Q1-Q8 answers. Plus data dictionary and stamp (run id, date, prompt version, model).
- FR-26 How it works page: single-screen diagram Sources → Clean → Open-code and classify → Discover themes → Aggregate and bias-correct → Rank opportunities → Validate → Publish; all text ≥ 26 px at 1920×1080; colour-blind-safe.

**Journey module (isolated)**
- FR-27 Reads `items` (and reads, never writes, `classifications`); writes only `journey_runs`, `journey_tags`; own prompt `/prompts/journey.v1.md`, own CLI `pipeline:journey`, own admin button, own approval. Main pipeline, checks, approval, downloads and schema (including coarse `journey_stage`) unchanged with or without it. Main approval never waits on journey approval.
- FR-28 Steps (versioned in `/prompts/journey.v1.json`, each with `metric_phase`): S01 App and service discovery (acquisition) · S02 App download and install (acquisition) · S03 Sign-up and sign-in (acquisition) · S04 Home page and browsing (acquisition) · S05 Service selection and booking (booking_and_delivery) · S06 Payment and checkout (b&d) · S07 Cancellation, rescheduling and refunds (b&d) · S08 Professional assignment and arrival (b&d) · S09 Service delivery (b&d) · S10 Professional behaviour (b&d) · S11 Service completion and handover (b&d) · S12 Post-service experience: follow-up, rating prompts, warranty/redo, aftercare (post_service_and_return) · S13 Customer support and issue resolution (cross_cutting) · S14 Re-need and rebooking (post_service_and_return). One primary step and up to two secondary per item. *(S12's label is garbled in the brief; reconstruction flagged in Open Questions.)*
- FR-29 Per-item JSON: `primary_step` (S01-S14|unassigned), `secondary_steps` (≤2), `experience` (pain|neutral|delight|mixed), `user_stage_hint`, `sentiment` (-2..2), `evidence_quote` (verbatim ≤20 words), `evidence_quote_en`, `confidence` 1-5, `reasoning`. Unassigned excluded from step counts but shown as a count. Runs only after main classification; resumable across days; FR-12 estimate-and-confirm; admin can limit scope (source, rating band).
- FR-30 `/journey`: (1) ordered step strip with n, share with 95% interval, pain/neutral/delight split, mean sentiment, metric phase (labelled); (2) click-through panel with top themes (read-only join), quotes, source and rating breakdowns; (3) Step × Source and Step × Rating tables; (4) Step × Theme heatmap and Step × repeat_signal; (5) metric-lens toggle (all vs `post_service_and_return`); (6) filters (source, rating band, category, city, household, date range, `user_stage_hint`); (7) n on every chart, min-n suppression; (8) permanent banner: "Counts show what people write about, not where customers drop off. Public posts over-represent bad experiences, and silent non-returners are invisible."
- FR-31 Journey downloads (same rules as FR-25): tags, step summary, Step × Source, × Rating, × Theme, × repeat_signal, dictionary, stamp.
- FR-32 Journey checks: separate list, non-blocking for main approval: schema validity, quote substring, step counts recompute, no PII, no demo rows, unassigned rate. Optional ~20-item hand-labelled agreement.
- FR-33 Metric tree not built here.

## 8b. Market scope (India only; added 2026-11-30)
- FR-34 `items` gains `market` (IN, AE, SA, AU, SG, US, GB, other, unknown), `market_method` (`source` or `heuristic`) and `in_scope_india`. Connectors store the storefront country (Play and App Store); manual imports take the admin-set batch market (`--market`, or the import form) and otherwise the source label. If the source states no market the text is scanned for non-India currency or place words (SR, SAR, AED, USD, SGD, GBP, Dubai, Riyadh, ...).
- FR-35 `in_scope_india = true` only when the market is IN, or the market is unknown and no non-India signal is found. A market stated by the source always wins. Non-India items stay in the database but are excluded from classification, aggregates, opportunity scores, Ask, downloads, the Journey module and the golden-set sampler.
- FR-36 The Data page and the Evidence export show collected, kept (India) and excluded (non-India) per source.
- FR-37 Blocking check 11, "No non-India items in published results", inspects the answers, the analysis population, both item downloads and the golden set.

## 8c. Golden-set failure notes and correction candidates (added 2026-11-30)
- FR-38 The reveal screen groups mismatches by item: one note box per item, listing every mismatched field (category, repeat_signal, top_theme, themes_overlap), the review text, and the engine's stored reasoning and evidence quote beside the admin's labels.
- FR-39 Auto-draft: one LLM call per mismatched item (provider-agnostic `llm` module, prompt `golden-note.v1`) returns strict JSON `{failure_type, note}` (failure types: focused_on_wrong_part, ambiguous_text, taxonomy_gap, over_inference, language_or_tone, human_label_likely_wrong, unclear). Any quoted phrase in the note must be a verbatim substring of the review (max 20 words); one retry, then an explicit "unclear" draft.
- FR-40 Drafts pre-fill editable note boxes labelled "AI-drafted". Nothing is accepted silently: the admin clicks Accept per item or Accept all. Stored: note, failure_type, drafted_by, status (pending, accepted, edited), model, prompt version.
- FR-41 Notes are optional: golden-set completion and Approve and Publish depend only on all 20 items being labelled and agreement being computed.
- FR-42 Suggested corrections: the three most instructive mismatches (over-inference and wrong focus first; likely-wrong human labels are never suggested), each with its drafted reason. The admin clicks Confirm to move one into the corrections log.
- FR-43 The Evidence export reports agreement, failure notes, confirmed corrections, accepted-unchanged vs edited counts, and states that notes and reasons were drafted with AI assistance (model, prompt) and reviewed by the admin.

## 9. Automated checks (Checks page)
1. Every classification validates against schema. 2. Every evidence quote is an exact substring of its item. 3. Top-N public numbers recompute from DB. 4. No PII patterns in stored text or downloads. 5. No `is_demo` rows in published run or downloads. 6. Duplicate rate below threshold. 7. Every answer claim cites ≥ N item ids; cuts below min n suppressed. 8. Golden set complete (20 labelled), agreement computed (**blocking**). 9. Viewer-mode write guard passes. 10. Company-voice excluded from customer prevalence. 11. No non-India items in published results (blocking). Journey checks listed separately (FR-32).

## 10. Classification schema and themes
Theme codes (`/prompts/themes.v1.json`): T01 Service outcome and quality · T02 Professional conduct, punctuality, cancellation · T03 Support and resolution access · T04 Pricing or add-on surprise (**evidence only**) · T05 Need recognition and timing · T06 Awareness of other UC services · T07 Same-professional continuity · T08 Leakage (direct contact, local provider, neighbours, WhatsApp) · T09 Rebooking friction · T10 Post-service follow-up and aftercare · T11 Trust, safety, privacy *(label partly cut off in the brief)* · T12 Alternatives and competitors *(brief's label for T12 is cut off; code inferred from "alternatives and competitors")* · T13 Household and family decision dynamics · T14 Naturally low frequency · T15 Loyalty drivers · T16 Other. The open-coding pilot may revise this list (versioned as `themes.v1`, then later versions).

Per-item JSON fields and enums exactly as in the brief, section 6.2 (category, journey_stage, repeat_signal, themes ≤3, post_service_expectation, need_trigger, alternatives_used, reason_in_own_words, unmet_need, rebooking_was_redo_or_refund, nothing_went_wrong_but_no_rebook, is_demand_side_post, city, household_type, discovery_channel, sentiment, evidence_quote, evidence_quote_en, reasoning, confidence). Prompt rules: no rebooking mention → `repeat_signal=unclear`; unstated → `unknown`/`null`; lower confidence rather than guess; Hindi/Hinglish classified in place, quotes in original script; redo/warranty/refund rebooking is not a repeat (`rebooking_was_redo_or_refund=true`, never `repeated`).

## 11. Opportunity ranking rule (printed on Insights and Opportunities)
Prevalence = share of customer-voice items with the theme (per source and rating band; headline uses stratified view). Intensity = mean |sentiment| of items with the theme (shown separately, not multiplied). Controllability (admin 0-3; 0 = forbidden lever). Link to metric (admin 1-3). **Score = prevalence × controllability × link_to_metric**; ties by intensity, then name. Controllability 0 excluded from ranking and listed separately. Weights stored in DB with rationale; rule string printed.

## 12. Bias handling
**Bias A (bad experiences over-represented):** deliberately collect positive/neutral sources; report every theme per source and rating band; show rating mix beside headlines; separate prevalence from intensity; `reference_facts` table (with citation, never hardcoded) enabling an optional re-weighted view only if a reference distribution exists; shares as 95% ranges with n.
**Bias B (silent non-returners):** surface `nothing_went_wrong_but_no_rebook` and `is_demand_side_post`; permanent banner "Public data cannot see silent non-returners. Primary research (Part 3) is required to test these findings."; output is hypotheses, not proof; company-voice cross-check panel kept separate from customer counts.

## 13. Non-functional requirements
NFR-1 Security (secrets in env; server-side viewer write guard; read-only prod DB role except `rate_limits`; security headers; input length limits; parameterised ORM only; LLM output never rendered as HTML). NFR-2 Privacy (no PII stored; scrub before LLM; no PII in downloads). NFR-3 Reliability (idempotent resumable steps; visible failures). NFR-4 Reproducibility (run stores prompt versions, models, config snapshot, seed). NFR-5 Free-tier quota protection (`LLM_DAILY_TOKEN_CAP`, Postgres per-IP limits, "busy" state, `LLM_MAX_REQUESTS_PER_MINUTE`, `LLM_MAX_CONCURRENCY`, confirmation). NFR-6 Performance (< 2 s warm; snapshots/indexed queries; lazy charts; Ask/Classify within hosting time limit, with timeout). NFR-7 Accessibility (WCAG AA, keyboard, focus, reduced motion, Okabe-Ito, never colour alone). NFR-8 Responsive 360-1920 px. NFR-9 Honesty in UI (n on every chart; bias banners visible). NFR-10 Maintainability (Zod at boundaries; unit tests for aggregation, scoring, PII scrub, schema validation, agreement, quote check; viewer-write smoke test). NFR-11 Observability (structured logs, health route with DB and mode).

## 14. UI summary
**UI change request (applied 2026-11-29; supersedes the earlier landing design).** Landing `/`: `#0b0b0d`, fixed centred radial blue glow (`radial-gradient(ellipse at 50% 55%, rgba(40,80,220,0.35), transparent 62%)`), small brand top-left, a large light-weight heading (env `NEXT_PUBLIC_LANDING_HEADING`, default "What brings customers back to Urban Company?"), one subtitle line (`NEXT_PUBLIC_LANDING_SUBTITLE`), and ONE pill call to action at the centre (label `NEXT_PUBLIC_CTA_LABEL`, default "Discover the results", at least 64 px tall, 22-24 px text) linking to `/overview`. No input, toggle, question rows or Download button on the landing page. Every dashboard page has a fixed, full-viewport centred glow (slightly weaker, `rgba(40,80,220,0.24)`) behind semi-opaque, blurred cards and sidebar. `/overview` top to bottom: title with Synced/Draft, source and date-range chips; stat cards (Items analysed with % of collected, Sources covered, Top opportunity); "Top 3 opportunity areas" table (prevalence bar, share by rating band, score); the search composer (pill input with "+" and send, Ask | Classify toggle, Q1-Q8 rows three at a time with "More", answer card with themes counted by code, verbatim quotes with source chips and item ids, confidence and limitations); and below it the "Run pipeline" card (admin: step chips and buttons; viewer: the notice only). `/data` is a read-only explorer (collection stats plus a filterable, paginated table of analysed items; full text only for sources with raw-text download enabled). `/downloads` lists every file with the data dictionary and run stamp. Inner pages: left sidebar (brand, mode badge, WORKSPACE nav, engine-health card; a drawer on mobile), header (title, Synced/Draft chip, source chips, date range). Pages: Overview, Insights, Opportunities, Answers (badge 8), Bias and limits, Journey, Evidence, Data, Download data, Checks, How it works; admin adds Run, Import, Golden set, Approve and Publish. Tokens: surfaces `#0b0b0d/#141418/#1f1f21`, text `#e8e8ea`, muted `#9a9aa0`, accent `#4f6df5`, Okabe-Ito chart palette, 16-24 px radii, 1px ~8% white borders, Inter or Plus Jakarta Sans (300 for hero). Loading/empty/error states everywhere. No emoji.

## 15. Acceptance criteria (verbatim intent from the brief)
- [ ] Public URL loads incognito; no run/import/approve controls; mutating calls return 403.
- [ ] Landing matches UI guide.
- [ ] Sources and volumes shown; manual-import sources labelled; no logged-in UC data.
- [ ] Themes from open-coding pilot plus theme discovery; fixed versioned schema; n and 95% intervals; cuts (suppressed at small n); Hindi/Hinglish handled.
- [ ] Volume stated honestly (target ~1,000 customer-voice items across ≥ 5 source types, subject to free-tier limits; if lower, say so and why).
- [ ] Opportunities ranked with printed rule; out-of-bounds themes excluded but visible.
- [ ] Q1-Q8 evidence-backed with quotes, confidence, limitations; Q6 returners vs non-returners; Q8 unmet needs and discovered themes.
- [ ] Downloads respect `allow_raw_text_download`.
- [ ] Both biases visible; silent-churner banner present.
- [ ] Company-voice excluded from customer prevalence.
- [ ] Golden set (20) with agreement and failures; 2-3 corrections; Evidence export.
- [ ] Classify and Ask boxes work for anyone (rate-limited; nothing saved by Classify).
- [ ] Downloads for items, classifications, themes, ranking, evidence, answers + dictionary; no PII; no demo.
- [ ] All checks pass; viewers see the approved run.
- [ ] How it works usable as the deck slide (≥ 26 px at 1920×1080).
- [ ] Journey page complete; downloads work; main pipeline unchanged without it.
- [ ] No secrets in git; production DB role read-only for content tables.
- [ ] README explains local admin runs and redeploys.

## 16. Risks and mitigations
| Risk | Mitigation |
|---|---|
| Deadline 13 Dec 2026 is about 14 days away from 29 Nov; 17 stages is a lot | Prioritise the critical path (Stages 0-11, 13-15); Journey (14b) is deferred by design; agree cut-lines at Gate A |
| Groq free-tier quota exhausted by mentors | Daily token cap, per-IP limits in Postgres, "busy" state, admin throttling, resume next day |
| Source ToS forbids automated collection (Play, YouTube quota) | Verify per source; fall back to CSV import; `allow_raw_text_download` default false |
| LLM mislabels Hindi/Hinglish or hallucinates quotes | Verbatim substring check, golden set, corrections log, confidence field |
| Too few items for stable cuts | Min-n suppression; state volume honestly |
| Read-only role misconfigured | Test that the role cannot write content tables; viewer write guard test |
| PII leaks | Scrub before storage and before LLM; check on stored text and downloads |
| Free-model deprecation | Models via env vars; provider-agnostic module; golden set stored per model |

## 17. Assumptions
Node 24 LTS-compatible tooling and pnpm are available (pnpm not installed yet); admin runs locally; Vercel Hobby plan; Neon free plan; ≥ 1 week of data collection time is available; the author hand-labels 20 items themselves.

## 18. Open questions
See the Gate A summary in chat; the authoritative list is mirrored in `ARCHITECTURE.md` section 14.

## 19. Proposed additions
*(none)*
