-- =============================================================
-- Gym Progress Tracker — 06_previous_sets.sql
-- Read helper for previous-performance reference.
-- Run AFTER 04_functions.sql.
--
-- Returns all sets for a given exercise from the MOST RECENT
-- COMPLETED workout that included that exercise, excluding the
-- supplied "current" workout. Per-exercise, independent of any
-- global "last workout" notion.
--
-- Returns columns: weight, reps, created_at (ordered by created_at asc)
-- =============================================================

create or replace function public.get_previous_sets(
    p_exercise_id     uuid,
    p_exclude_workout uuid default null
)
returns table (
    weight     numeric,
    reps       integer,
    created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
    with last_we as (
        select we.id
        from public.workout_exercises we
        join public.workouts w on w.id = we.workout_id
        where we.exercise_id = p_exercise_id
          and w.completed_at is not null
          and (p_exclude_workout is null or we.workout_id <> p_exclude_workout)
        order by w.completed_at desc, w.id desc
        limit 1
    )
    select ws.weight, ws.reps, ws.created_at
    from public.workout_sets ws
    join last_we on last_we.id = ws.workout_exercise_id
    order by ws.created_at asc;
$$;

grant execute on function public.get_previous_sets(uuid, uuid) to authenticated;