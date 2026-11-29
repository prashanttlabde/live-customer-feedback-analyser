# UC Discovery Engine

AI-powered discovery engine for the NextLeap PM Fellowship graduation project (Part 1). Analyses public customer conversations about home services in India to find opportunities that could raise the share of customers who book again within 90 days.

Independent student project. Not affiliated with Urban Company. Uses only public data.

> Stub. Status: Phase A (planning documents only, no application code yet).
> Setup, modes, commands, env reference, local admin runs and redeploy steps are completed in Stage 15.

## Landing page copy (optional env)
`NEXT_PUBLIC_LANDING_HEADING`, `NEXT_PUBLIC_LANDING_SUBTITLE` and `NEXT_PUBLIC_CTA_LABEL` set the landing heading, subtitle and button label. Defaults: "What brings customers back to Urban Company?", "An AI discovery engine on public customer conversations about home services in India", "Discover the results".

## Routes
`/` landing (one call to action) · `/overview` (stats, top opportunities, Ask | Classify composer, Run pipeline card) · `/data` explorer · `/downloads` files · other workspace pages as listed in the sidebar.

## Smoke tests
`pnpm build && pnpm e2e` runs the Playwright tests in `e2e/` against the production build in viewer mode (uses your installed Chrome).

See `PRD.md`, `ARCHITECTURE.md`, `IMPLEMENTATION.md`, `CLAUDE.md`.
