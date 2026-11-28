# MASTER PROMPT: Urban Company AI Discovery Engine (Graduation Project, Part 1)

> Paste everything below into Cursor / Claude Code (agent mode) at the root of an empty folder.
> **First run only PHASE A (documents). Do not let the agent write app code until you approve the three documents.**

---

## 0. YOUR ROLE AND OPERATING RULES

You are a senior full-stack engineer and data engineer acting as an autonomous coding agent inside Cursor / Claude Code. You will build a deployed, working, error-free **AI Discovery Engine** as described below.

**Non-negotiable rules**

1. **Scope discipline.** Build only what this prompt asks for. If you believe something is missing or useful, list it under "Proposed additions" in `PRD.md` and wait for approval. Do not add features, pages, or integrations on your own.
2. **No fabricated data. Ever.** Never invent reviews, quotes, counts, percentages, URLs, sources, or statistics. Any demo/seed data must be flagged `is_demo = true`, visibly labelled "DEMO DATA" in the UI, and excluded from downloads, checks, and the Evidence Log.
3. **All numbers are computed by code from the database.** The LLM never produces counts, percentages, or rankings. It only labels single items and writes prose from numbers and quotes that code supplies.
4. **All quotes are verbatim.** Every quote shown in the UI must be an exact substring of a stored item's text. A check enforces this.
5. **Verify before you use.** Do not guess API endpoints, npm package names, package versions, CLI flags, or platform behaviour (Next.js, Neon, Vercel, Drizzle, the Groq API/SDK, YouTube Data API, Reddit API, Apple RSS, Play Store libraries). Check current official docs or `npm view <pkg>`. If you cannot verify, stop and ask me.
6. **Do not hardcode model names or rate limits.** Read model IDs from environment variables. The LLM provider is **Groq on its free tier**, used through a small provider-agnostic `llm` module so it can be swapped later. Choose default models by checking Groq's current models page (console.groq.com/docs/models) for models that support structured outputs: a fast model for bulk classification and a stronger model for synthesis. Free-tier limits change; read the exact limits from Groq's docs or my account limits page, never assume them.
7. **Permitted sources only.** Do not scrape logged-in Urban Company pages or the Urban Company app. Do not access any private Urban Company data. Respect each source's terms of service. Where a source forbids automated collection or offers no API, use manual CSV/paste import. **The LLM only analyses text that is already stored; it must never be used to browse or fetch websites.**
8. **No secrets in git.** Use `.env.local` (gitignored) and `.env.example` (committed, no real values).
9. **Stage gates.** Work stage by stage from `IMPLEMENTATION.md`. After each stage: run the verification steps, commit, then report in this format: **Done / Evidence (commands + results) / Issues / Next stage / Anything you need from me**. Stop at every "GATE".
10. **Quality.** TypeScript strict mode, no `any`, small files, clear names, handled errors, no dead code, no TODOs left in committed code.
11. **When unsure, ask one concise question** instead of assuming.

---

## 1. PROJECT CONTEXT (SOURCE OF TRUTH, transcribed from the fellowship brief; do not alter)

**Programme:** NextLeap Product Management Fellowship, "Graduation Project, Nov 2026". **Submission deadline: 13 December 2026, 3:59:00 PM IST** (no late submissions).

**Scenario.** I am a Product Manager on the Consumer Growth Team at Urban Company. A customer books a home service (a deep clean, an AC service, a plumber, a salon visit). The professional arrives, the job is done, and they pay. Then they get on with their week. Some book again within a few weeks. Many do not. The team does not know what separates the two.

**Strategic goal:** *Increase the percentage of customers who book another service within 90 days of a completed booking.*

**Metric definition.** Pick a month. Every customer whose first completed booking in that month was in a core category is counted once, and that booking is their anchor booking. **Quick-service housekeeping (InstaHelp) is excluded.** A customer "books another service" if they complete any later booking, in any category, within 90 days of the anchor booking. Redos, warranty claims and bookings that end in a refund do not count.

*Customers who return are central to the business: about 84% of Urban Company's net transaction value is on repeat customers.*

**Constraints.** I am not given the underlying user problem; my task is to discover it. For the solution: I **CANNOT** offer discounts, coupons or memberships, change pricing, or change what service professionals earn or how they are managed. The solution must work from the customer's side.

### The 8 parts of the project

**Part 1: Build an AI-Powered Discovery Engine** *(THIS BUILD)*
Before proposing any solution, build an AI-powered system that analyses user feedback at scale. Allowed tools: Claude, GPTs, Agents, Workflows, n8n, Zapier, Perplexity, any AI-native stack of my choice.
Goal is to analyse sources such as: App Store reviews; Play Store reviews; review and complaint sites such as Trustpilot and consumer complaint forums; Reddit discussions from Indian city and household communities; social media conversations about home services; YouTube comments on home-service and cleaning videos; Urban Company's public shareholder letters and earnings-call transcripts; other publicly available conversations about booking home services in India.
**Use only sources I am permitted to access. Do not scrape logged-in Urban Company pages or the app.**
The engine should help answer questions such as:
- Q1. What do customers expect once a booking is complete?
- Q2. How do they decide that a home service is needed, and when?
- Q3. Who or what do they turn to when they need the same kind of service again, or a different one?
- Q4. How do customers describe why they did or did not book again, in their own words?
- Q5. What do they do outside the app: local providers, neighbours, family, WhatsApp groups?
- Q6. What separates customers who return from customers who do not, in their own accounts?
- Q7. How do these patterns differ by service category, city, household type and how the customer first found Urban Company?
- Q8. What unmet needs emerge consistently across conversations?

**Two biases the workflow must show it accounts for:** (a) public posts over-represent people who had a bad experience; (b) customers who simply never came back leave no trace at all.
The workflow must go **beyond summarising reviews or performing sentiment analysis**. It must enable me to **identify, quantify where possible, and compare potential opportunity areas** that could influence the stated business metric. It must demonstrate **how it gathers and analyses data, how themes are identified, how insights are generated, and how the quality of the insights was validated** (see AI Evidence Log).

**Part 2: Break Down the Business Metric.** Break "share of customers who complete another booking within 90 days of a completed booking" into relevant product outcomes and user behaviours that could influence it. Own decomposition from product understanding plus discovery-engine evidence. Sample questions only: Which parts can the product influence from the customer's side, and which cannot? How would each part be measured using only what a customer can tell me or what is publicly available? Does the metric behave differently for different service categories, cities or kinds of households? Use the decomposition alongside the discovery output to determine **where the highest-potential opportunities lie**.

**Part 3: Validate the Opportunity Through User Research.** AI insights are only a starting point. Choose a target user segment and opportunity area. Conduct **5 to 6 user interviews** with respondents in that segment who completed an Urban Company booking in the last 6 months; include people who booked again within 90 days and people who did not, covering more than one service category; record each respondent's total bookings. Think carefully about methodology. Understand: how they decided to book and found Urban Company; what happened after the service and what they expected; what other services their home/household needed since and how they handled each; what they did when they needed something done and who/what they turned to; what would have made them book again or what stopped them; how they think about home services in general (planned, reactive or avoided). **Do not collect booking screenshots, invoices, addresses, phone numbers or other personal documents from respondents.**

**Part 4: Define the Problem.** Articulate: target user segment; the scenario in the customer journey; the product outcome to influence; the root cause; existing user workarounds; why solving it creates meaningful user value; why it makes business sense for Urban Company. Show how thinking evolved: Business Metric → Product Outcomes → AI Discovery → Primary Research → Problem Definition. Show how primary research validated or challenged what the discovery engine surfaced. DO NOT frame the problem simply as "Customers had a bad experience." or "Customers need an offer to come back." Research should uncover why customers in the chosen segment did or did not book again, even when nothing went wrong with the booking.

**Part 5: Build and Deploy an AI-Native MVP.** A functional MVP (feature within the Urban Company app, AI-powered workflow, AI agent, or standalone experience connected to the home-services journey). It must not book services, message Urban Company or service professionals, or take any action on a customer's account on their behalf, and must not scrape Urban Company. It works from what the customer provides and from publicly available information. It must be **deployed to production** so another person can use it to attempt a real task. Mentors will test it. *(Separate build, NOT this repo.)*

**Part 6: Test the MVP with Users.** Return to at least 3 users from the target segment to use the MVP on a real task; document learnings and next-iteration changes.

**Part 7: Define Success.** Business metric; then leading indicators, guardrail metrics, definition and rationale of each; how to measure whether the agent chooses the right tool at the right moment; how to know the solution is not nudging customers toward services they do not need.

**Part 8: Risks & Mitigation Steps.** Why the solution might fail; most important risks for the specific solution; mitigation plans.

### Deliverables
1. **[Link] AI Discovery Engine** → a link where the workflow can be tested; plus a **1-slide explanation inside the final deck** outlining how it works. *(THIS BUILD)*
2. **[PDF] 10-slide deck** communicating: business metric decomposition; discovery engine findings; user research; chosen target segment; root cause and problem definition; solution rationale; MVP and user testing; success metrics; risks and limitations.
3. **[Link] Deployed AI-Native MVP**: publicly accessible prototype, workflow or agent that can be interacted with and tested.
4. **[Link] AI Evidence Log** (one document, view access for anyone with the link) containing: sources and volume the discovery engine analysed; a **golden set of about 20 items I labelled by hand**, how often the engine agreed with me, and where it failed; **2 to 3 places where I rejected or corrected AI output, and why**. *(THIS BUILD must produce the data for this.)*

### Deck guidelines (context only; the app supports the 1-slide explanation)
Fellow's name must NOT appear anywhere in the deck. 10 slides max (title slide counts). Slide titles state the key message, not a label. Readable text on any background colour. Colour-blind-safe colours. Supporting artefacts linked via hyperlink with reader access (otherwise scores may be reduced). File size under 40 MB. File named like `NL_PhonePe`. Minimum font size: 14 for Google Slides/PPT; 26 for Figma with a 1920×1080 px frame; 22 for Canva with a 1920×1080 px frame (strictly adhered to).

---

## 2. SCOPE OF THIS BUILD

**In scope:** Part 1 discovery engine web app, its data store, the data download feature, the support for the Evidence Log (sources/volumes, golden set, agreement, failures, corrections), a "How it works" page that can be screenshotted as the 1-slide explanation, and the isolated Journey module (section 5.4).

**Out of scope (do NOT build):** the MVP (Part 5), the deck, interview tooling, surveys, user accounts or sign-in for viewers, payments, chat history, multi-language UI, any action on Urban Company's systems, any booking/messaging, any discount/pricing feature.

**Naming:** working title "UC Discovery Engine" (editable via `NEXT_PUBLIC_SITE_NAME`). Footer on every page: "Independent student project. Not affiliated with Urban Company. Uses only public data."

---

## 3. GOAL AND SUCCESS CRITERIA

**Goal:** a deployed website where mentors can (1) see what the engine collected and analysed, (2) see themes quantified and opportunity areas compared against the 90-day repeat-booking metric, (3) see answers to Q1-Q8 grounded in evidence, (4) see how both biases are handled, (5) see the validation evidence (golden set, failures, corrections), (6) **test the workflow** safely, and (7) download the data. Only I (admin) can run the pipeline.

**Success =** every item in section 12 (Acceptance Checklist) is true on the deployed URL.

---

## 4. THE METHOD THE ENGINE MUST IMPLEMENT (step by step)

1. **Collect** public items from permitted sources into one store (API connectors where permitted, manual CSV/paste import where not, document ingest for shareholder letters and call transcripts).
2. **Clean:** strip personal identifiers, normalise text, de-duplicate, drop items shorter than 5 words, tag each item's `voice` (`customer` or `company`).
3. **Open-code first:** run an open-coding pilot on a sample of about 100 customer items with **no fixed themes**, so themes come from the data and not only from my hypotheses. Use it to confirm or revise the theme list (section 6.1).
3b. **Classify** each customer item with the configured LLM (Groq free tier by default) into a fixed, versioned schema (section 6), strict JSON, validated. Capture an open-ended `unmet_need` phrase per item, then run a **theme-discovery step** that groups `unmet_need` phrases and `T16 Other` items into candidate new themes (counts by code; I accept or reject candidates; accepted ones become a new versioned theme list and affected items are re-classified).
4. **Aggregate** with code: counts, shares, 95% intervals, per source, per rating band, per category, city, household type, discovery channel.
5. **Account for bias** (section 7).
6. **Score opportunity areas** by a transparent, displayed ranking rule (section 6.3).
7. **Synthesise** answers to Q1-Q8 from code-supplied counts and verbatim quotes only.
8. **Validate:** automated checks, plus the hand-labelled golden set and corrections log.
9. **Approve and publish** a run (admin) so viewers see only approved results.
10. **Present and export** (UI + downloads + Evidence Log export).

---

## 5. REQUIREMENTS

### 5.1 Functional requirements

**Run modes (modelled on my earlier "ChatGPT Review Pulse" app)**
- FR-1 `APP_MODE=viewer|admin`. Deployed site is **viewer mode**: results load from the database, **all run/import/label/approve controls are hidden**, and every mutating API route returns 403. Admin mode runs **locally** (`APP_MODE=admin`), because long AI jobs must not run on serverless functions. Viewer mode shows a notice like: "Viewer mode: results are loaded from the database and run buttons are hidden. Set APP_MODE=admin locally to run the steps."
- FR-2 Admin mode may additionally require `ADMIN_TOKEN` for mutating routes.

**Collection (admin)**
- FR-3 Source registry: each source has type, name, URL/ID, permitted-access note, and a status.
- FR-4 Connectors (each must be **verified against current docs/terms before being built**; if not verifiable, fall back to CSV import):
  - Google Play reviews (India, English), public pages only.
  - Apple App Store reviews via Apple's public customer-reviews feed (verify availability/limits).
  - YouTube comments via the official YouTube Data API for video URLs I supply.
  - Reddit via the official API with credentials, for subreddits/queries I configure (verify terms and rate limits).
- FR-5 **Manual import (CSV upload and paste)** for Trustpilot, consumer complaint forums, social media, Quora/blogs. No automated scraping of these.
- FR-6 **Document ingest** for public shareholder letters and earnings-call transcripts (upload text/PDF text, split by paragraph or Q&A turn). Tag `voice=company`. Company-voice items are **never mixed into customer prevalence statistics**; they are used only for cross-checks and context.
- FR-7 Every item stores: source, source type, external id (if any), public URL (if any), cleaned text, rating (nullable), posted date, voice, collected date, dedupe hash, import batch id, `language` (many items will be Hindi or Hinglish), `is_demo`.
- FR-8 **PII scrub** before storage: no usernames, emails, phone numbers, addresses. Regex plus a check. Never store reviewer names.
- FR-9 Collection stats page data: items per source, per rating band, date range, share kept after cleaning and dedupe.

**Classification (admin)**
- FR-10 Classification with the configured LLM (Groq, free tier, via the provider-agnostic `llm` module) using a **versioned prompt file** (`/prompts/classify.v1.md`) and strict JSON schema (section 6). Store prompt version, model, raw JSON, validated fields, timestamps.
- FR-11 Batch, resumable, idempotent (re-running skips already-classified items for the same prompt version), concurrency-limited, retry with backoff, failed items logged not dropped.
- FR-10b Structured output: use Groq's `json_schema` structured outputs where the chosen model supports it (verify in Groq docs); otherwise use `json_object` mode (the prompt must contain the word JSON), then validate with Zod and allow one repair retry that states the rule broken.
- FR-12 Before any run, show the estimated item count, estimated requests and tokens, and how long it will take under the current free-tier limits, and require explicit confirmation. Log actual usage in `api_usage`. Handle HTTP 429 and daily-quota exhaustion gracefully: back off, pause, and let the run **resume the next day** without losing progress.

**Analysis (computed by code)**
- FR-13 Theme prevalence and intensity, with n and 95% Wilson intervals for shares. Cuts by: source, rating band, service category, city, household type, discovery channel, month, and **repeat_signal** (a "Returners vs non-returners" comparison: theme prevalence for `repeated`/`intends_to_repeat` vs `lapsed`/`switched_away`; `unclear` excluded; this directly answers Q6). Items in category `instahelp` are kept but **excluded from headline prevalence by default** (the metric excludes InstaHelp), with a visible toggle to include them. Cuts with n below a configurable threshold show "insufficient data" instead of a number.
- FR-14 Opportunity scoring and ranking using the displayed rule in 6.3. Admin sets controllability and link-to-metric per theme with a written rationale; AI may propose, admin must confirm.
- FR-15 Constraint compliance: any theme whose only fix needs discounts, coupons, memberships, pricing changes, or changes to professional earnings/management is marked **out of bounds** (controllability 0) and excluded from the ranking. It is still shown as evidence.

**Bias handling (must be visible in the product)**
- FR-16 A "Bias and limits" page implementing section 7.

**Answers**
- FR-17 For each of Q1-Q8: a synthesised answer, top themes with counts and shares (from code), 3 to 5 verbatim evidence quotes with source and item id (and public link where available), confidence level, limitations, and segment differences only where n is sufficient. Generated by an admin-run AI step, then admin-approved. Q6 must use the Returners vs non-returners comparison. Q7 must show cuts by service category, city, household type, discovery channel. Q8 must use the `unmet_need` phrases and accepted discovered themes.
- FR-18 **Landing "Ask" box:** viewers can ask a free-text question answered **only** from the stored, approved data (Postgres full-text search + filters + code aggregates + verbatim quotes). If evidence is insufficient the answer says so. Every claim cites item ids. Read-only, rate-limited.
- FR-19 **Landing "Classify" box (the "workflow can be tested" requirement):** a viewer pastes up to 1,000 characters of public text and the engine runs the **same classification prompt and schema**, returning the structured result and which theme codes fired. **Nothing is saved.** Rate-limited. Warning: "Do not paste personal information."

**Validation and evidence (admin builds, viewers read)**
- FR-20 **Golden set:** admin generates a stratified sample of 20 items (seeded, spread across source types), labels them in a UI that **hides the AI output until all 20 are submitted**, then clicks "Reveal and compare". The app computes agreement per field (exact match for category, repeat_signal, top theme; set overlap for themes) and lists every disagreement with a free-text "why the engine failed". Agreement is stored per model, so if I switch the free model I can re-run the golden set and compare.
- FR-21 **Corrections log:** admin records 2 to 3 (or more) places where AI output was rejected or corrected: item, AI output, corrected output, reason, date.
- FR-22 **Evidence export:** one click produces a Markdown document with: sources and volumes analysed; golden-set size, agreement rates, failures; corrections; prompt versions; model names; run id and date. (I will paste it into a Google Doc and set "anyone with the link can view"; the app cannot do that for me.)
- FR-23 **Checks** page: automated checks (see 5.3) with pass/fail and details.

**Publishing and download**
- FR-24 **Runs:** each pipeline run has status `draft → approved`. Viewers only see the latest approved run. Admin has an "Approve and Publish" screen that shows checks and requires all blocking checks to pass.
- FR-25 **Download data** (viewers allowed, approved run only, no PII, no demo data). Third-party review text may not be redistributable, so each source has an `allow_raw_text_download` flag (default **false**). For sources where it is false, downloads contain only classification fields, the short evidence quote (max 20 words), the source name and the public URL or id, not the full text. Admin flips the flag only after checking that source's terms. Files: CSV and JSON for (a) collected items, (b) classifications, (c) theme summary with counts and intervals, (d) opportunity ranking with rule parameters, (e) golden set results and corrections, (f) answers to Q1-Q8. Include a data dictionary file and a stamp with run id, date, prompt version, model.
- FR-26 **How it works** page: a single-screen diagram (Sources → Clean → Open-code and classify → Discover themes → Aggregate and bias-correct → Rank opportunities → Validate → Publish) designed to be screenshotted as the deck's 1-slide explanation. At a 1920×1080 viewport all text must be at least 26 px so it satisfies the Figma/Canva/Slides minimum font rules. Colour-blind-safe.

### 5.2 Non-functional requirements
- NFR-1 **Security:** secrets only in env; viewer-mode write guard enforced **server-side**; production database role is **read-only** for content tables (writes allowed only to a `rate_limits` table); security headers; input length limits; SQL via parameterised ORM only; LLM output never rendered as HTML.
- NFR-2 **Privacy:** no PII stored; usernames never stored; downloads contain no PII. PII scrubbing happens **before** any text is sent to the LLM provider; only public text is ever sent.
- NFR-3 **Reliability:** pipeline steps are idempotent and resumable; failures are logged and visible; no silent drops.
- NFR-4 **Reproducibility:** each run stores prompt versions, model names, config snapshot, and seed; counts can be recomputed from stored items.
- NFR-5 **Free-tier quota protection:** Groq limits apply per organisation and per model, so heavy viewer traffic could exhaust the quota and block my admin runs or a mentor's test. Therefore: daily token cap (`LLM_DAILY_TOKEN_CAP`) for viewer-facing Ask/Classify; per-IP rate limits stored in Postgres (not in-memory); a friendly "busy, try again later" state when the quota is hit; admin pipeline throttled by `LLM_MAX_REQUESTS_PER_MINUTE` and `LLM_MAX_CONCURRENCY`; admin confirmation before runs (FR-12).
- NFR-6 **Performance:** public pages render from precomputed run snapshots or indexed queries; target under 2 s server response for main pages on a warm instance; charts lazy-load. Ask and Classify must finish within the hosting plan's function time limit (verify current Vercel limits for my plan), with a timeout and a friendly error instead of a hang.
- NFR-7 **Accessibility:** WCAG AA contrast, keyboard navigation, visible focus, `prefers-reduced-motion` respected (glow animation off), colour-blind-safe chart palette (Okabe-Ito or equivalent) and never colour alone (labels/patterns too).
- NFR-8 **Responsive:** works from 360 px mobile to 1920 px desktop.
- NFR-9 **Honesty in UI:** every chart shows n; sample bias and "cannot see silent churners" limitation are visible, not hidden in docs.
- NFR-10 **Maintainability:** typed schema validation (e.g. Zod) at every boundary; unit tests for aggregation, scoring, PII scrub, schema validation, agreement metric, quote-substring check; a smoke test that viewer mode rejects writes.
- NFR-11 **Observability:** structured logs for pipeline steps and API usage; a health route reporting DB connectivity and app mode.

### 5.3 Automated checks (the Checks page)
1. Every stored classification validates against the JSON schema.
2. Every evidence quote is an exact substring of its source item.
3. Every number on public pages is recomputable from the database (spot-check recompute for the top-N figures).
4. No PII patterns in stored text or in downloads.
5. No `is_demo` rows in any published run or download.
6. Duplicate rate below configured threshold.
7. Every answer claim cites at least N item ids; any segment cut below min n is suppressed.
8. Golden set complete (20 labelled) and agreement computed (blocking for Approve and Publish).
9. Viewer-mode write guard test passes.
10. Company-voice items excluded from customer prevalence calculations.

### 5.4 Journey module (isolated add-on; must NOT disturb the main pipeline)

*This section is self-contained. If the agent has already started Phase A, paste this section as an addendum.*

- FR-27 **Purpose and isolation.** Segregate the stored **customer-voice** items by customer-journey step, for a dashboard page and for my own manual metric-tree work (Part 2). The module only **reads** `items` (and reads, never writes, the main `classifications`). It writes only to its own tables (`journey_runs`, `journey_tags`), uses its own prompt file (`/prompts/journey.v1.md`), its own CLI command (`pipeline:journey`) and admin button, and its own approval status. The main classification, aggregates, checks, run approval, downloads and schema (including the existing coarse `journey_stage` field, which stays unchanged) must behave identically whether or not this module exists. Approving the main run must never wait for the journey approval. The module must not rename or alter any main-pipeline table.
- FR-28 **Journey steps** (ordered, versioned in `/prompts/journey.v1.json`; each step has a `metric_phase`):
  - S01 App and service discovery (how they first heard of or found Urban Company) · `acquisition`
  - S02 App download and install · `acquisition`
  - S03 Sign-up and sign-in (OTP, login, account) · `acquisition`
  - S04 Home page and browsing (activation: finding the right service) · `acquisition`
  - S05 Service selection and booking (scope, package, slot, address) · `booking_and_delivery`
  - S06 Payment and checkout (payment window, payment failures, charges) · `booking_and_delivery`
  - S07 Cancellation, rescheduling and refunds · `booking_and_delivery`
  - S08 Professional assignment and arrival (service initiation: matching, punctuality, no-shows) · `booking_and_delivery`
  - S09 Service delivery (the work itself: quality, time, materials) · `booking_and_delivery`
  - S10 Professional behaviour (conduct, communication, upselling) · `booking_and_delivery`
  - S11 Service completion and handover (finish, cleanliness, proof of work) · `booking_and_delivery`
  - S12 Post-service experience (follow-up, rating prompts, warranty or redo, aftercare) · `post_service_and_return`
  - S13 Customer support and issue resolution · `cross_cutting`
  - S14 Re-need and rebooking (deciding to book again, repeating, switching away, alternatives) · `post_service_and_return`
  - Steps S01-S11 and S14 come from my list plus the repeat-booking focus of the metric; S07, S13 and S14 are additions. Professional behaviour and support can occur at any point, so each item gets one primary step and up to two secondary steps.
- FR-29 **Tagging output per item** (strict JSON, validated with Zod, only what the text says): `primary_step` (S01-S14 or `unassigned`), `secondary_steps` (max 2), `experience` (`pain|neutral|delight|mixed`), `user_stage_hint` (`new_user|existing_user|unknown`), `sentiment` (-2 to 2), `evidence_quote` (verbatim, max 20 words, original script), `evidence_quote_en` (gloss if not English, else null), `confidence` (1-5), `reasoning` (one sentence). Items not about any journey step are `unassigned`: excluded from step counts but shown as a count. Uses the same provider-agnostic `llm` module and free-tier limits as the main pipeline, so it **roughly doubles LLM requests**: therefore it runs only after main classification is finished, is resumable across days, requires the FR-12 estimate-and-confirm, and lets admin limit the run (for example one source, or one rating band).
- FR-30 **Journey page** `/journey` (nav item "Journey"):
  1. An ordered horizontal journey strip; each step card shows n, share of tagged items with a 95% interval, the pain/neutral/delight split, mean sentiment, and its `metric_phase` (labelled, not colour alone).
  2. Click a step: a panel with top themes (joined read-only from main classifications), top evidence quotes, and breakdowns by source and by rating band.
  3. Step × Source and Step × Rating band tables (so the effect of source mix is visible; for example app-store reviews will naturally concentrate on download, login and payment).
  4. Step × Theme heatmap and Step × repeat_signal (returners vs non-returners by step).
  5. A **metric lens** toggle: all steps, or only `post_service_and_return` steps.
  6. Filters: source, rating band, category, city, household type, date range, `user_stage_hint`.
  7. n on every chart; cuts below `MIN_N_FOR_CUTS` show "insufficient data".
  8. Permanent banner: "Counts show what people write about, not where customers drop off. Public posts over-represent bad experiences, and silent non-returners are invisible."
- FR-31 **Journey downloads** (same rules as FR-25: approved only, no PII, no demo data, per-source `allow_raw_text_download` respected): journey tags (CSV/JSON); step summary (n, share, interval, experience split, metric phase); Step × Source; Step × Rating band; Step × Theme; Step × repeat_signal; a data dictionary; and a stamp with journey run id, date, prompt version, model. These files are the input to my manual metric-tree work.
- FR-32 **Journey checks** (a separate list on the Checks page; **non-blocking** for main approval): schema validity; every quote is an exact substring of its item; step counts recompute from tags; no PII; no demo rows; unassigned rate reported. Optional (recommended): hand-label about 20 items for journey step and report agreement.
- FR-33 **Not built here:** the metric tree itself. The app shows journey data; I define the metric tree manually.

---

## 6. CLASSIFICATION SCHEMA, THEMES, SCORING

### 6.1 Theme codes (versioned in `/prompts/themes.v1.json`)
T01 Service outcome and quality · T02 Professional conduct, punctuality, cancellation · T03 Support and resolution access · T04 Pricing or add-on surprise (**evidence only; we cannot change pricing**) · T05 Need recognition and timing (did not know when to rebook) · T06 Awareness of other Urban Company services · T07 Same-professional continuity · T08 Leakage (direct contact, local provider, neighbours, WhatsApp groups) · T09 Rebooking friction (slots, re-entering details, app flow) · T10 Post-service follow-up and aftercare · T11 Trust, safety, privacy · T12 Alternatives and competitors · T13 Household and family decision dynamics · T14 Naturally low frequency · T15 Loyalty drivers (why they came back) · T16 Other.

### 6.2 Per-item output (strict JSON; use only what the text says; never guess)
```json
{
  "category": "cleaning|ac|salon_women|salon_men|massage|plumbing_electrical_carpentry|pest_control|appliance_repair|ro_water|painting|native|instahelp|multiple|unknown",
  "journey_stage": "discovery|booking|pre_service|service|post_service|re_need|rebooking|switching|unknown",
  "repeat_signal": "repeated|intends_to_repeat|lapsed|switched_away|unclear",
  "themes": ["T05", "T08"],
  "post_service_expectation": "string or null (what they expected once the booking was complete, max 20 words, their meaning)",
  "need_trigger": "string or null (how or when they decided a service was needed)",
  "alternatives_used": ["local_provider|neighbour|family|whatsapp_group|other_app|diy|professional_direct|none_mentioned"],
  "reason_in_own_words": "verbatim phrase max 20 words about why they did or did not book again, or null",
  "unmet_need": "short phrase for any need the customer says is not met, or null",
  "rebooking_was_redo_or_refund": null,
  "nothing_went_wrong_but_no_rebook": true,
  "is_demand_side_post": false,
  "city": "string or null",
  "household_type": "single|couple|family_with_children|family_with_elderly|shared_or_pg|unknown",
  "discovery_channel": "ad|friend_or_family|google_search|app_store|society_group_or_neighbour|social_media|other|unknown",
  "sentiment": 0,
  "evidence_quote": "verbatim phrase max 20 words, in the original language and script",
  "evidence_quote_en": "short English gloss if the quote is not English, else null (not subject to the substring check)",
  "reasoning": "one sentence",
  "confidence": 3
}
```
Rules for the prompt: if the text does not mention rebooking or the next need, `repeat_signal = "unclear"`; fields not stated in the text are `unknown`/`null`; lower `confidence` instead of guessing; `themes` max 3, most important first; if the text is Hindi or Hinglish, classify it in place and keep quotes in the original; a later booking that was a redo, warranty claim or refund is **not** a repeat: set `rebooking_was_redo_or_refund = true` and do not use `repeated`. The prompt is written by you into `/prompts/classify.v1.md`, uses these exact enums, and requires JSON-only output (see FR-10b for how structured output is enforced).

### 6.3 Opportunity ranking rule (displayed on the Insights and Opportunities pages)
- **Prevalence** = share of customer-voice items carrying the theme (computed per source and per rating band; the headline uses the stratified view in section 7).
- **Intensity** = mean absolute sentiment of items carrying the theme (shown separately; not multiplied in).
- **Controllability** (admin, 0-3): 0 = needs a forbidden lever (discount, coupon, membership, pricing, professional earnings or management); 1-3 = how much the customer-side product can influence it.
- **Link to metric** (admin, 1-3): how directly it affects a rebooking within 90 days.
- **Score = prevalence × controllability × link to metric.** Ties broken by intensity, then name. Out-of-bounds themes (controllability 0) are excluded from the ranking and listed separately.
- Admin-editable weights live in the database with rationale text, and the exact rule string is printed on the page.

---

## 7. BIAS HANDLING (must be implemented and visible)

**Bias A: public posts over-represent bad experiences.**
- Collect deliberately from positive and neutral sources too (4-5★ reviews, YouTube comments, recommendation threads).
- Report every theme **per source and per rating band**; never pool blindly. Show the sample's rating mix next to any headline number.
- Separate **prevalence** (how common) from **intensity** (how angry).
- Provide a `reference_facts` table where I can enter outside reference values with a citation (for example, an average rating from a public shareholder letter). Never hardcode reference values. If a reference distribution is provided, offer an optional re-weighted view clearly labelled with its source; otherwise show only the stratified view.
- Show shares as ranges (95% intervals) with n.

**Bias B: customers who never came back leave no trace.**
- Surface `nothing_went_wrong_but_no_rebook` items and `is_demand_side_post` items (people asking which service to use; these show how non-bookers decide without leaving a rating).
- Show a permanent limitation banner: "Public data cannot see silent non-returners. Primary research (Part 3) is required to test these findings."
- Treat engine output as hypotheses for validation, never as proof.
- Cross-check themes against company-voice facts (shareholder letters, call transcripts) in a separate panel, never merged into customer counts.

---

## 8. ARCHITECTURE REQUIREMENTS

- **Stack (propose in ARCHITECTURE.md; deviate only with justification):** Next.js (App Router) + TypeScript strict + Tailwind; Neon Postgres via the Neon serverless driver with a typed ORM/migration tool (e.g. Drizzle); Zod; Groq via its OpenAI-compatible chat completions API or official SDK (verify) behind a provider-agnostic `llm` module; Vitest (+ Playwright smoke); pnpm; GitHub; Vercel.
- **Runtime split:**
  - **Viewer (Vercel, production):** read-only pages, downloads, Ask, Classify. Uses a read-only Postgres role, except writes to `rate_limits`.
  - **Admin (local machine):** pipeline scripts and admin UI, same codebase, `APP_MODE=admin`, uses the write role. Pipeline never runs on Vercel.
- **Pipeline scripts:** each step is a CLI command and an admin UI button calling the same function: `pipeline:collect`, `pipeline:import`, `pipeline:clean`, `pipeline:classify`, `pipeline:aggregate`, `pipeline:synthesize`, `pipeline:checks`, `pipeline:approve`, and (isolated) `pipeline:journey`.
- **Data entities (minimum):** `sources`, `import_batches`, `items`, `classifications`, `themes`, `opportunity_config`, `runs`, `aggregates` (or snapshot), `answers`, `golden_set`, `golden_results`, `corrections`, `checks`, `reference_facts`, `api_usage`, `rate_limits`, plus the Journey module's `journey_runs` and `journey_tags` (isolated, section 5.4). Add indexes for full-text search and common filters.
- **Environment variables (document all in `.env.example`):** `APP_MODE`, `DATABASE_URL`, `ADMIN_TOKEN`, `LLM_PROVIDER` (default `groq`), `GROQ_API_KEY`, `LLM_MODEL_CLASSIFY`, `LLM_MODEL_SYNTH`, `LLM_MAX_REQUESTS_PER_MINUTE`, `LLM_MAX_CONCURRENCY`, `YOUTUBE_API_KEY`, `REDDIT_CLIENT_ID`, `REDDIT_CLIENT_SECRET`, `REDDIT_USER_AGENT`, `LLM_DAILY_TOKEN_CAP`, `RATE_LIMIT_ASK_PER_HOUR`, `RATE_LIMIT_CLASSIFY_PER_HOUR`, `MIN_N_FOR_CUTS`, `NEXT_PUBLIC_SITE_NAME`.
- **Routes (minimum):** `/` landing; `/overview`; `/insights`; `/opportunities`; `/answers`; `/bias-and-limits`; `/evidence`; `/data`; `/checks`; `/journey`; `/how-it-works`; admin-only: `/admin/run`, `/admin/golden-set`, `/admin/approve`. API: ask, classify, downloads, health, plus admin mutation routes guarded by mode.

---

## 9. UI GUIDE

**Reference screens I am cloning in spirit** (do not copy brand assets or text):
1. A Gemini-style dark landing screen: near-black background, a soft **central blue glow** (radial gradient, deep blue to transparent), a large light-weight centred heading, one wide pill-shaped dark-grey input with a "+" at left and a mic at right, a small two-option toggle below ("Chat | Task"), and a short list of suggestion rows with small icons and a dismiss "x". Top-right has a small pill button ("Get app").
2. My earlier "Review Pulse" dashboard: very dark navy canvas, left sidebar with brand + mode badge, a "WORKSPACE" nav group, a "Pipeline engine: Healthy" card, a "Run pipeline" card with step chips, stat cards, a "Top 3 themes" table with bars, and an Insights page with the line "Interactive view of every count, computed by code from the data" plus a printed ranking rule, filters, bar chart (unhappy vs rest), donut, and weekly trend.

**Landing page (`/`)**
- Background `#0b0b0d` with a centred radial blue glow (e.g. `radial-gradient(ellipse at 50% 60%, rgba(40,80,220,0.35), transparent 60%)`), subtle, optional slow pulse (disabled for reduced motion).
- Heading, light weight, centred: "What should we discover?" (editable).
- Pill input (surface `#1f1f21`, fully rounded, 56-64 px tall) with a left "+" and a right send button. Placeholder "Ask the data about repeat bookings…".
- Toggle under the input: **Ask | Classify** (maps to FR-18 and FR-19). In Classify mode the placeholder becomes "Paste a public review or comment (max 1,000 characters)…".
- Suggestion rows under it: the 8 official questions Q1-Q8 as clickable rows (show 3 at a time, rotate or "More"); first row dismissible like the reference.
- Top-right pill: "Download data" (links to `/data`). Top-left: small brand. Footer line: independent project disclaimer.
- Answers render below as a card: answer text, counts/intervals from code, evidence quotes with source chips and item ids, confidence, limitations.

**Inner pages (Review Pulse layout, dark navy, same glow tint as accent):**
- Left sidebar: brand, mode badge ("Viewer mode" / "Admin mode"), WORKSPACE nav: Overview, Insights, Opportunities, Answers (with count badge of 8), Bias and limits, Journey, Evidence, Data, Checks, How it works. Admin mode adds: Run, Golden set, Approve and Publish. Bottom card: "Pipeline engine: Healthy/Needs attention" with run id and item count.
- Header: page title, status chip (Synced / Draft), source chips, date-range chip.
- **Overview:** "Run pipeline" card (admin only; viewers see the viewer-mode notice) with step chips: Collect → Clean → Classify (AI) → Discover themes (AI) → Aggregate and score → Synthesise (AI) → Run checks, each showing ready/done/failed. Stat cards: Items analysed (and % of collected), Sources covered, Top opportunity. Table "Top 3 opportunity areas" with prevalence bar, share by rating band, score.
- **Insights:** line "Interactive view of every count, computed by code from the data." Printed ranking rule. Filters: themes multi-select, source, rating band, category, city, household type, discovery channel, repeat signal, date range, and an include-InstaHelp toggle. A "Returners vs non-returners" panel sits here. KPI cards (items in selection, unhappy-rating items, themes shown). Charts: bar by theme split by rating band, share donut, trend over time. Always show n.
- **Opportunities:** ranked table with controllability and link-to-metric rationale; out-of-bounds themes in a separate list.
- **Answers:** the 8 questions as expandable cards (FR-17).
- **Bias and limits:** section 7 rendered as diagrams and panels.
- **Evidence:** sources and volumes table, golden-set agreement, failures, corrections, prompt versions (read-only for viewers).
- **Data:** download buttons (FR-25) with data dictionary.
- **Checks:** list from 5.3 with pass/fail.
- **How it works:** FR-26.

**Visual system:** surfaces `#0b0b0d` / `#141418` / `#1f1f21`; text `#e8e8ea`, muted `#9a9aa0`; accent blue `#4f6df5`; use an Okabe-Ito-based palette for charts; rounded 16-24 px cards; thin 1px borders at ~8% white; font a clean geometric sans (e.g. Inter or Plus Jakarta Sans) with weight 300 for hero headings. Empty, loading, and error states for every data view. No emoji in UI.

---

## 10. DOCUMENTS YOU MUST PRODUCE FIRST (PHASE A)

Create these files at the repo root. **Do not write any application code in Phase A.**

1. **`PRD.md`** (recreate the PRD from this prompt in your own structure): problem and context (including the exact metric definition and constraints), goals, non-goals, users (admin; viewers/mentors), scope, user stories, all functional and non-functional requirements (numbered as above), the 8 questions, bias handling, acceptance criteria, risks and mitigations, assumptions, open questions, and a "Proposed additions" section (empty unless you have suggestions).
2. **`ARCHITECTURE.md`**: stack and justification, system diagram (text/mermaid), run-mode split, pipeline design, data model with columns and indexes, API/route list, security model (including the read-only DB role design), environment variables, a **Source Access Matrix** (per source: access method such as official API / public feed / library / manual import; key required, and whether it is free; status marked **VERIFIED** or **NEEDS VERIFICATION** with the doc you checked), error-handling and retry strategy, cost-control design, testing strategy, deployment topology (GitHub, Vercel, Neon), and the isolation design of the Journey module (own tables, own prompt, own approval, read-only access to main tables, grants for the read-only production role).
3. **`IMPLEMENTATION.md`**: the stage-by-stage plan below, expanded into concrete tasks with exact commands, file paths, verification steps, commit messages, and gates. Each stage must contain: **Objective · Tasks · Files touched · Commands · Verification (observable outcome) · Rollback note · Commit message · GATE**. You may add sub-steps; do not remove or reorder stages without asking.
4. **`CLAUDE.md`** (short): the operating rules in section 0, the run-mode rules, and the "report after each stage" format, so any future agent session follows them.
5. **`README.md`** and **`.env.example`** (stubs now, completed in the final stage).

**GATE A:** after producing these files, stop. Summarise key decisions and list every open question. Wait for my approval before Phase B.

---

## 11. REQUIRED STAGE PLAN FOR `IMPLEMENTATION.md` (PHASE B)

**Stage 0: Pre-flight (human + agent).** Agent checks Node LTS, pnpm, git versions and lists what I must create: GitHub repo, Neon project (with a write role and a read-only role), Vercel account linked to GitHub, a free Groq API key (console.groq.com), a YouTube Data API key, optional Reddit API credentials. **GATE:** I confirm accounts and paste keys into `.env.local` myself (never into chat or git).

**Stage 1: Repo and scaffold.** Initialise git; create Next.js + TypeScript (strict) + Tailwind app; lint, format, typecheck, test scripts; folder structure (`/src`, `/prompts`, `/scripts`, `/docs`); `.gitignore`, `.env.example`; commit the three docs; push to GitHub. *Verify:* `pnpm lint && pnpm typecheck && pnpm build` pass; repo visible on GitHub.

**Stage 2: Design system, app shell, landing.** Tokens, glow background, layout with sidebar, all routes as static placeholders with the correct states, landing page UI (Ask | Classify toggle, question rows, Download button). Mode badge reading `APP_MODE`. *Verify:* visual check at 360 px and 1920 px, keyboard navigation, contrast, reduced motion.

**Stage 3: Database, mode guard, first deploy.** Neon schema and migrations; DB client; seed script (demo rows flagged `is_demo`); server-side mode guard utility used by every mutating route; health route; create the read-only role and grants; connect Vercel; add env vars; deploy the shell. **GATE:** I confirm the Vercel URL loads and health shows DB connected. *Verify:* in viewer mode a test POST returns 403; read-only role cannot write content tables.

**Stage 4: Ingestion.** Source registry; connectors verified per FR-4; CSV upload and paste import; document ingest; PII scrub; dedupe; cleaning; collection stats. Admin UI and CLI. *Verify:* unit tests for scrub and dedupe; import a small CSV I supply; stats match row counts.

**Stage 5: Open-coding pilot and classification pipeline.** First run the open-coding pilot (about 100 items, no fixed themes) and propose the theme list. **GATE:** I approve `themes.v1`. Then: prompt file and schema, Zod validation, batching, concurrency, retry, resumability across days, free-tier throttling and 429 handling, run estimate and confirmation, `api_usage` logging. **GATE:** I approve the estimated requests/time before the first real run. *Verify:* classify a 20-item sample; 100% schema-valid or logged failures; re-run skips completed items; a simulated 429 pauses and resumes cleanly.

**Stage 6: Theme discovery, aggregation, bias module, opportunity scoring.** Theme-discovery step with admin accept/reject and versioned re-classification; Returners vs non-returners comparison; InstaHelp toggle. Counts, shares, Wilson intervals, cuts with min-n suppression, stratified views, company-voice exclusion, scoring with the displayed rule, admin config for controllability and link-to-metric with rationale. *Verify:* unit tests with hand-computed fixtures; numbers recompute identically.

**Stage 7: Synthesis, Ask, Classify, rate limits.** Q1-Q8 synthesis with code-supplied numbers and verbatim quotes; Ask endpoint (full-text search + aggregates, cites item ids, refuses when evidence is thin); Classify sandbox (nothing stored); Postgres rate limiter; daily token cap. *Verify:* quote-substring check passes; rate limit blocks the N+1th request; Ask refuses an unsupported question.

**Stage 8: Evidence module.** Stratified golden-set generator (seeded), blind labelling UI, reveal and compare, agreement metrics, failure notes, corrections log, Evidence export (Markdown). *Verify:* tests for agreement metric; export contains all required sections from Deliverable 4.

**Stage 9: Checks and Approve and Publish.** Implement all checks in 5.3; run statuses; approval gate; viewers see latest approved run only. *Verify:* a failing blocking check prevents approval; demo data never appears in a published run.

**Stage 10: Downloads.** CSV/JSON endpoints, data dictionary, run stamp, PII and demo exclusion. *Verify:* download each file and open it; no PII; counts match the UI.

**Stage 11: Wire UI to data.** Overview, Insights (filters, charts, ranking rule line), Opportunities, Answers, Bias and limits, Evidence, Data, Checks, How it works (1920×1080, text ≥ 26 px). Loading, empty, and error states. *Verify:* every number on screen matches a recomputed query; n shown on every chart.

**Stage 12: Testing and hardening.** Unit tests, Playwright smoke (viewer mode rejects writes; landing Ask and Classify work), a11y pass, security headers, dependency audit, final lint/typecheck/build. *Verify:* all green in CI (add a minimal GitHub Actions workflow).

**Stage 13: Production go-live.** Production env vars (`APP_MODE=viewer`, read-only `DATABASE_URL`, API keys, caps), preview deploy then production deploy, smoke test the live URL, confirm admin controls are absent and write routes return 403 on production. **GATE:** I confirm the public link works in an incognito window.

**Stage 14: Real run (admin, local).** I import sources; agent guides me through collect → clean → classify → aggregate → synthesise → checks. I label the golden set (20 items), enter 2 to 3 corrections, set controllability and link-to-metric with rationale, export the Evidence Log, then **Approve and Publish**. *Verify:* production site shows the approved run; downloads work.

**Stage 14b: Journey module (isolated add-on).** Built after core go-live so it cannot delay it. Own migration (remember grants for the read-only production role), `/prompts/journey.v1.md` and `journey.v1.json`, `pipeline:journey`, tagging with estimate-and-confirm, `/journey` page, downloads, journey checks, separate approval. Run it on the already-collected data; I review a sample; approve; deploy. **GATE:** I confirm the Journey page and downloads on the live URL. *Verify:* with the module's tables empty or dropped in a test database, every main page, check, download and approval still works; journey step counts recompute from tags.

**Stage 15: Final acceptance and handover.** Walk the Acceptance Checklist below on the live URL; complete `README.md` (setup, modes, commands, env, how to run admin locally, how to re-deploy); update the docs to match what was built; tag a release. **GATE:** I sign off.

---

## 12. ACCEPTANCE CHECKLIST (all must be true on the deployed URL)

- [ ] Public URL loads in an incognito window; no run/import/approve controls visible; mutating API calls return 403.
- [ ] Landing page matches the UI guide (dark, central blue glow, pill input, Ask | Classify, Q1-Q8 rows, Download button).
- [ ] Sources analysed and volumes are shown; includes sources from the brief's list that I actually collected; manual-import sources are labelled as such; no logged-in Urban Company data used.
- [ ] Themes were derived by an open-coding pilot and extended by theme discovery (not only my starting hypotheses); classification uses the fixed versioned schema; themes quantified with n and 95% intervals; cuts by category, city, household type, discovery channel and repeat signal (suppressed when n is too small); Hindi/Hinglish items handled.
- [ ] Volume analysed is stated honestly in the Evidence Log. Recommended target: about 1,000 customer-voice items across at least 5 source types, subject to free-tier limits; if lower, say so and explain.
- [ ] Opportunity areas are identified, quantified, and compared with the printed ranking rule; out-of-bounds (discount/pricing/professional-management) themes are excluded from ranking but visible.
- [ ] Q1-Q8 each have an evidence-backed answer with verbatim quotes, confidence, and limitations; Q6 uses the Returners vs non-returners comparison; Q8 uses unmet needs and discovered themes.
- [ ] Downloads respect per-source `allow_raw_text_download`; no full third-party text is offered unless I enabled it for that source.
- [ ] Both biases are visibly addressed on the Bias and limits page; silent-churner limitation banner present.
- [ ] Company-voice items (letters, transcripts) are kept out of customer prevalence.
- [ ] Golden set of 20 hand-labelled items with agreement rates and failures; 2 to 3 corrections with reasons; Evidence export produced.
- [ ] Anyone can **test the workflow** via the Classify box (nothing saved, rate-limited) and Ask box (grounded, cited).
- [ ] Data download works for items, classifications, themes, ranking, evidence, answers, with data dictionary; no PII; no demo data.
- [ ] All automated checks pass; approved run is what viewers see.
- [ ] How it works page is a one-screen diagram usable as the deck's 1-slide explanation (≥ 26 px text at 1920×1080).
- [ ] Journey page shows the 14 steps with n, intervals, experience split, source and rating-band breakdowns, Step × Theme and returners vs non-returners views, the metric-lens toggle and the bias banner; its downloads work; the main pipeline works unchanged without it.
- [ ] No secrets in git; production DB role is read-only for content tables.
- [ ] README explains local admin runs and redeploys.

---

## 13. BEGIN NOW

Start **PHASE A**: read this entire prompt, then create `PRD.md`, `ARCHITECTURE.md`, `IMPLEMENTATION.md`, `CLAUDE.md`, `README.md` (stub), and `.env.example` (stub). Do not write application code. When finished, stop at **GATE A** with: (1) a ten-line summary of your key decisions, (2) the list of items marked NEEDS VERIFICATION, (3) every open question for me.
