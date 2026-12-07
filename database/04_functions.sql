-- =============================================================
-- Gym Progress Tracker — 04_functions.sql
-- RPC functions for atomic multi-step writes.
-- Run AFTER 02_constraints_and_indexes.sql.
-- Call from JS via supabase.rpc('name', { args }).
-- =============================================================

-- -------------------------------------------------------------
-- start_workout(p_routine_id)
-- Creates a workout and a workout_exercises row for EVERY
-- exercise in the routine, atomically. Refuses to start if an
-- unfinished workout already exists. Returns the new workout id.
-- -------------------------------------------------------------
create or replace function public.start_workout(p_routine_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
    v_workout_id uuid;
    v_exists     boolean;
    v_ex_count   integer;
begin
    -- Only one active (unfinished) workout at a time.
    select exists (
        select 1 from public.workouts where completed_at is null
    ) into v_exists;

    if v_exists then
        raise exception 'An unfinished workout already exists. Finish or discard it first.'
            using errcode = 'P0001';
    end if;

    -- Routine must exist and have at least one exercise.
    select count(*) into v_ex_count
    from public.routine_exercises
    where routine_id = p_routine_id;

    if v_ex_count = 0 then
        raise exception 'Routine has no exercises.'
            using errcode = 'P0001';
    end if;

    insert into public.workouts (routine_id)
    values (p_routine_id)
    returning id into v_workout_id;

    insert into public.workout_exercises (workout_id, exercise_id, sort_order)
    select v_workout_id, re.exercise_id, re.sort_order
    from public.routine_exercises re
    where re.routine_id = p_routine_id
    order by re.sort_order;

    return v_workout_id;
end;
$$;

-- -------------------------------------------------------------
-- finish_workout(p_workout_id)
-- Marks a workout complete. Idempotent-safe: refuses if already
-- finished.
-- -------------------------------------------------------------
create or replace function public.finish_workout(p_workout_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
    v_completed timestamptz;
begin
    select completed_at into v_completed
    from public.workouts
    where id = p_workout_id;

    if not found then
        raise exception 'Workout not found.'
            using errcode = 'P0001';
    end if;

    if v_completed is not null then
        raise exception 'Workout is already finished.'
            using errcode = 'P0001';
    end if;

    update public.workouts
    set completed_at = now()
    where id = p_workout_id;
end;
$$;

-- -------------------------------------------------------------
-- create_exercise(p_name, p_muscle_group, p_target_weight, p_routine_id)
-- Inserts an exercise and, if a routine is given, links it in
-- the same transaction with the next sort_order. Returns the new
-- exercise id.
-- -------------------------------------------------------------
create or replace function public.create_exercise(
    p_name          text,
    p_muscle_group  text,
    p_target_weight numeric default null,
    p_routine_id    uuid    default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
    v_exercise_id uuid;
    v_next_sort   integer;
begin
    insert into public.exercises (name, muscle_group, target_weight)
    values (p_name, p_muscle_group, p_target_weight)
    returning id into v_exercise_id;

    if p_routine_id is not null then
        select coalesce(max(sort_order), 0) + 1
        into v_next_sort
        from public.routine_exercises
        where routine_id = p_routine_id;

        insert into public.routine_exercises (routine_id, exercise_id, sort_order)
        values (p_routine_id, v_exercise_id, v_next_sort);
    end if;

    return v_exercise_id;
end;
$$;

-- -------------------------------------------------------------
-- add_exercise_to_routine(p_routine_id, p_exercise_id)
-- Appends an existing exercise to a routine with the next
-- sort_order. Raises a clean error if it's already there.
-- -------------------------------------------------------------
create or replace function public.add_exercise_to_routine(
    p_routine_id  uuid,
    p_exercise_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
    v_next_sort integer;
begin
    -- Reject duplicates with a readable message.
    if exists (
        select 1 from public.routine_exercises
        where routine_id = p_routine_id
          and exercise_id = p_exercise_id
    ) then
        raise exception 'Exercise is already in this routine.'
            using errcode = 'P0001';
    end if;

    select coalesce(max(sort_order), 0) + 1
    into v_next_sort
    from public.routine_exercises
    where routine_id = p_routine_id;

    insert into public.routine_exercises (routine_id, exercise_id, sort_order)
    values (p_routine_id, p_exercise_id, v_next_sort);
end;
$$;