-- =============================================================
-- Gym Progress Tracker — 01_create_tables.sql
-- Creates the seven tables. Run this FIRST.
-- Foreign keys, indexes, and functions live in 02 and 04.
-- =============================================================

-- -------------------------------------------------------------
-- 1. exercises
-- Exercise library. Exercises are independent entities;
-- routines reference them. Soft delete via is_deleted.
-- -------------------------------------------------------------
create table if not exists public.exercises (
    id            uuid primary key default gen_random_uuid(),
    name          text        not null,
    muscle_group  text        not null,
    target_weight numeric(6, 2) null,
    is_deleted    boolean     not null default false,
    created_at    timestamptz not null default now(),

    constraint exercises_muscle_group_check
        check (muscle_group in (
            'Chest',
            'Back',
            'Shoulders',
            'Biceps',
            'Triceps',
            'Forearms',
            'Legs',
            'Core'
        )),

    constraint exercises_target_weight_positive
        check (target_weight is null or target_weight > 0)
);

-- -------------------------------------------------------------
-- 2. routines
-- Workout routines (Push Day, Pull Day, Legs, ...).
-- -------------------------------------------------------------
create table if not exists public.routines (
    id         uuid primary key default gen_random_uuid(),
    name       text        not null,
    created_at timestamptz not null default now()
);

-- -------------------------------------------------------------
-- 3. routine_exercises
-- Links routines to exercises (many-to-many) with an order.
-- -------------------------------------------------------------
create table if not exists public.routine_exercises (
    id          uuid primary key default gen_random_uuid(),
    routine_id  uuid    not null,
    exercise_id uuid    not null,
    sort_order  integer not null
);

-- -------------------------------------------------------------
-- 4. workouts
-- Workout sessions. A null completed_at = unfinished session.
-- -------------------------------------------------------------
create table if not exists public.workouts (
    id           uuid primary key default gen_random_uuid(),
    routine_id   uuid        not null,
    started_at   timestamptz not null default now(),
    completed_at timestamptz null
);

-- -------------------------------------------------------------
-- 5. workout_exercises
-- Exercises belonging to a specific workout session.
-- Created for EVERY routine exercise when a workout starts,
-- even if the exercise receives zero sets.
-- -------------------------------------------------------------
create table if not exists public.workout_exercises (
    id          uuid primary key default gen_random_uuid(),
    workout_id  uuid    not null,
    exercise_id uuid    not null,
    sort_order  integer not null
);

-- -------------------------------------------------------------
-- 6. workout_sets
-- Individual confirmed sets. One row per confirmed set.
-- -------------------------------------------------------------
create table if not exists public.workout_sets (
    id                  uuid primary key default gen_random_uuid(),
    workout_exercise_id uuid        not null,
    weight              numeric(6, 2) not null,
    reps                integer     not null,
    created_at          timestamptz not null default now(),

    constraint workout_sets_weight_positive
        check (weight > 0),

    constraint workout_sets_reps_positive
        check (reps > 0)
);

-- -------------------------------------------------------------
-- 7. body_weight_entries
-- Independent body weight history. Not tied to workouts.
-- -------------------------------------------------------------
create table if not exists public.body_weight_entries (
    id          uuid primary key default gen_random_uuid(),
    weight      numeric(6, 2) not null,
    recorded_at timestamptz   not null default now(),

    constraint body_weight_entries_weight_positive
        check (weight > 0)
);