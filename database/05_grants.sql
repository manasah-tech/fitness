-- =============================================================
-- Gym Progress Tracker — 05_grants.sql
-- Role privileges for PostgREST access.
-- Run AFTER 01 and 02 (tables + RLS must exist first).
--
-- Why this exists:
-- Tables created via the SQL editor as a superuser do not
-- always inherit Supabase's default grants. Without these,
-- PostgREST returns 42501 insufficient_privilege even when
-- RLS policies are correct (RLS filters rows; GRANTs decide
-- table access — both are required).
--
-- RLS still restricts rows to authenticated users; these
-- grants only open table-level access.
-- =============================================================

-- Allow the API roles to see the public schema.
grant usage on schema public to anon, authenticated;

-- Authenticated users: full row-level access (RLS filters rows).
grant select, insert, update, delete
  on all tables in schema public
  to authenticated;

-- Anonymous: read-only at table level; RLS denies all rows
-- (no anon policy exists), so this is effectively inert but
-- matches Supabase's default posture.
grant select on all tables in schema public to anon;