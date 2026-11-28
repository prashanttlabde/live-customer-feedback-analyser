-- Read-only viewer role for the deployed site.
-- Applied by `pnpm db:viewer-role` (which injects the generated password).
-- The role can read every table and write ONLY to rate_limits.

CREATE ROLE app_viewer LOGIN PASSWORD :'viewer_password';

GRANT USAGE ON SCHEMA public TO app_viewer;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO app_viewer;
GRANT SELECT, USAGE ON ALL SEQUENCES IN SCHEMA public TO app_viewer;
GRANT INSERT, UPDATE, DELETE ON rate_limits TO app_viewer;

-- Tables added later (including the isolated journey_* tables) stay read-only.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO app_viewer;
