-- Migration 002: local username/password auth.
-- Adds passwordHash to users. Run ONCE against an existing D1 database:
--   npx wrangler d1 execute dialectic-db --remote --file=deploy/d1-migration-002-password.sql
-- (Fresh databases already get the column from d1-init.sql.)
ALTER TABLE users ADD COLUMN passwordHash TEXT;
