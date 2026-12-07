# Database Setup — Gym Progress Tracker

PostgreSQL schema and functions for the Gym Progress Tracker, hosted on Supabase.

## Run order

Execute these files **in order** in the Supabase SQL editor (or via `psql` against the project).

| # | File | What it does |
|---|------|--------------|
| 1 | `01_create_tables.sql` | Creates the seven tables, columns, PKs, defaults, and CHECK constraints (muscle group values, positive weights/reps). |
| 2 | `02_constraints_and_indexes.sql` | Foreign keys (`ON DELETE RESTRICT` everywhere), the `routine_exercises (routine_id, exercise_id)` unique constraint, the `workout_exercises (workout_id, exercise_id)` unique constraint, indexes, and Row Level Security enable + permissive policies for the `authenticated` role. |
| 3 | `03_seed_data.sql` | Seeds the 24-exercise library across the eight muscle groups. All target weights start `NULL`. |
| 4 | `04_functions.sql` | Write RPCs (atomic multi-step operations): `start_workout`, `finish_workout`, `create_exercise`, `add_exercise_to_routine`. |
| 5 | `05_grants.sql` | Role privileges for PostgREST: schema usage, table DML for `authenticated`, read-only for `anon`. Required because tables created via the SQL editor do not always inherit default grants. |
| 6 | `06_previous_sets.sql` | Read helper `get_previous_sets` for the per-exercise previous-performance reference. |

All files are idempotent-friendly: `create table if not exists`, `create or replace function`, and `create index if not exists` allow safe re-runs. Grants and policies may error if re-run verbatim (policy/constraint already exists); that is expected and harmless.

## Schema overview

| Table | Purpose |
|-------|---------|
| `exercises` | Exercise library. Soft delete via `is_deleted`. Optional `target_weight`. `muscle_group` constrained to the eight fixed values. |
| `routines` | Workout routines (Push Day, Pull Day, …). |
| `routine_exercises` | Links routines ↔ exercises with a `sort_order`. One exercise appears at most once per routine. |
| `workouts` | Workout sessions. `completed_at IS NULL` = unfinished/active. |
| `workout_exercises` | Exercises belonging to a specific workout. Created for **every** routine exercise at start, even with zero sets. |
| `workout_sets` | Individual confirmed sets (one row per set). |
| `body_weight_entries` | Independent body weight history. Not tied to workouts. |

## Deletion policy

**All foreign keys are `ON DELETE RESTRICT`.** Nothing cascades. The only "delete" the app performs is the soft delete of exercises (`is_deleted = true`), which:
- removes the exercise from the library and pickers,
- preserves `routine_exercises` and `workout_exercises` links,
- preserves all historical sets and workout records.

Hard deletes of routines, workouts, exercises, etc. are intentionally not supported.

## RPC functions

| Function | Kind | Notes |
|----------|------|-------|
| `start_workout(p_routine_id)` | write (atomic) | Refuses if an unfinished workout exists. Creates the workout + one `workout_exercises` row per routine exercise. Returns the workout id. |
| `finish_workout(p_workout_id)` | write | Sets `completed_at`. Errors if already finished or not found. |
| `create_exercise(p_name, p_muscle_group, p_target_weight, p_routine_id)` | write (atomic) | Inserts the exercise and, if `p_routine_id` is given, links it to the routine with the next `sort_order`. |
| `add_exercise_to_routine(p_routine_id, p_exercise_id)` | write (atomic) | Appends with next `sort_order`; raises a clean error if already in the routine. |
| `get_previous_sets(p_exercise_id, p_exclude_workout)` | read | Returns all sets for the exercise from the most recent **completed** workout containing it (excluding `p_exclude_workout`). Per-exercise, independent of any global "last workout." |

All functions are `security definer` with `search_path = public`.

Single-row writes (confirm set, update exercise, soft delete, remove-from-routine, add body weight) are done via the Supabase client directly — no RPC, since they are single statements.

## Security model

- **Auth:** Supabase Auth (email/password). Sign-up and password reset are not exposed in the app; the single user is created in the dashboard.
- **RLS:** Enabled on all seven tables. Permissive policies (`using (true) with check (true)`) for the `authenticated` role — appropriate for a single-user app where any authenticated session is trusted.
- **Grants:** `05_grants.sql` grants schema usage and table DML to `authenticated`, and read-only to `anon`. Without these, PostgREST returns `42501 insufficient_privilege` even when RLS policies are correct (RLS filters rows; grants decide table access).
- **Keys:** The client uses the Supabase publishable/anon key only. The `service_role` key must never be used in the browser.

## Notes

- Muscle groups are fixed (`Chest, Back, Shoulders, Biceps, Triceps, Forearms, Legs, Core`) and enforced by a CHECK constraint. There is no `muscle_groups` table by design.
- Progress statistics are **not stored**; they are computed in JavaScript from workout history (`js/modules/progress-calc.js`) so there is a single source of truth.
- `workout_exercises` rows are created at workout start for all routine exercises, so a finished workout always records which exercises were included, even if some received no sets.