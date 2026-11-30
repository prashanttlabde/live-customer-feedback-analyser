# Acceptance checklist (walked 2026-11-30 on the live URL)

Live URL: https://live-customer-feedback-analyser-6zn.vercel.app (approved run `c11ec8ef`, journey run `93cd22dd`).
Status: **met** / **met with a stated limit** / **open (needs the author)**.

| # | Requirement | Status | Evidence |
|---|---|---|---|
| 1 | Public URL loads in a fresh browser session; no run/import/approve controls; mutating calls return 403 | met | 12 pages load (HTTP 200) with 0 admin controls; `POST /api/admin/*` returns 403; axe finds no WCAG A/AA violations on any page |
| 2 | Landing matches the UI guide (as revised on 2026-11-29) | met | One call to action to `/overview`; glow; composer with Ask, Classify and Q1-Q8 rows now on `/overview` |
| 3 | Sources and volumes shown; manual-import sources labelled; no logged-in Urban Company data | met | `/evidence` table: access method and verbatim yes/no per source; summarised sources labelled |
| 4 | Themes from an open-coding pilot and theme discovery; fixed versioned schema; n and 95% intervals; cuts suppressed at small n; Hindi/Hinglish handled | met with a stated limit | Pilot of 113 items produced `themes.v1`; 82 unmet-need phrases grouped into candidates, none accepted as a new theme (needs re-classification the quota did not allow); no accept/reject screen was built, the decision is recorded as an analyst decision in the Evidence Log |
| 5 | Volume stated honestly (target about 1,000 customer items across 5+ source types) | met with a stated limit | 2,294 collected, 2,194 in scope for India, **262 analysed** (target missed: free-tier model quota and the India-only filter). Analysed items come from 7 sources (4 verbatim types: App Store, Play Store, YouTube, Trustpilot; 3 summarised) |
| 6 | Opportunities identified, quantified and compared with the printed rule; out-of-bounds themes excluded but visible | met | `/opportunities`; T04 pricing listed as out of bounds. Controllability and link values are analyst proposals, labelled for author review |
| 7 | Q1-Q8 answered with verbatim quotes, confidence and limitations; Q6 uses returners vs non-returners; Q8 uses unmet needs and discovered themes | met with a stated limit | All 8 answers have 5 verbatim quotes. Q6 is suppressed ("insufficient data": 10 returners, minimum 15). Q8 uses unmet-need phrases; no discovered themes were accepted |
| 8 | Downloads respect `allow_raw_text_download` | met | `items.csv`: 2,194 rows, 0 with full text, every quote at most 20 words |
| 9 | Both biases visibly addressed; silent-churner banner | met | `/bias-and-limits` |
| 10 | Company-voice items kept out of customer prevalence | met | Blocking check 10 passes; company items excluded in code |
| 11 | Golden set of 20 with agreement and failures; 2-3 corrections with reasons; Evidence export | **open (author)** | 20 labelled; agreement category 60%, repeat signal 55%, top theme 70%, theme set 45%; 19 failure notes accepted. The corrections log holds 13 entries and two notes are placeholders: trim to 2-3 and rewrite at `/admin/golden-set` |
| 12 | Anyone can test Classify (nothing saved) and Ask (grounded, cited) | met | Both called on production: Ask returned a cited answer with verbatim quotes, Classify a structured result; rate limits tested |
| 13 | Downloads for items, classifications, themes, ranking, evidence, answers with dictionary; no PII; no demo data | met | All files return 200; scans found no emails or phone numbers and no demo rows |
| 14 | All automated checks pass; viewers see the approved run | met | 11 blocking checks pass; status chip shows "Synced" |
| 15 | How it works usable as the deck slide (text at least 26 px at 1920x1080) | met | 8-step diagram at 26 px |
| 16 | Journey page with 14 steps, intervals, splits, heatmap, returners, metric lens, banner; downloads work; main pipeline unchanged without it | met | 222 items tagged (20b model), 6 journey checks pass, tests show the main code never imports the module |
| 17 | No secrets in git; production database role read-only for content tables | met | `.env.local` ignored; role test passes |
| 18 | README explains local admin runs and redeploys | met | `README.md` |

Known limits to state in the deck: 262 analysed items is below the 1,000 target; classifier ran on `gpt-oss-120b`, answer prose, journey tags and note drafts on `gpt-oss-20b`; 1,256 YouTube comments have no stated market (kept in scope when no non-India signal was found); summarised sources are paraphrases, not verbatim text.
