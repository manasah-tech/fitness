-- =============================================================
-- Gym Progress Tracker — 02_constraints_and_indexes.sql
-- Foreign keys, unique constraints, and indexes.
-- Run AFTER 01_create_tables.sql.
--
-- Deletion policy: every FK is ON DELETE RESTRICT.
-- Nothing cascades. Soft delete (exercises.is_deleted) is the
-- only delete path the app performs. This preserves all
-- historical workout data.
-- =============================================================

-- -------------------------------------------------------------
-- FOREIGN KEYS
-- -------------------------------------------------------------

-- routine_exercises
alter table public.routine_exercises
    add constraint routine_exercises_routine_id_fkey
        foreign key (routine_id)
        references public.routines (id)
        on delete restrict;

alter table public.routine_exercises
    add constraint routine_exercises_exercise_id_fkey
        foreign key (exercise_id)
        references public.exercises (id)
        on delete restrict;

-- workouts
alter table public.workouts
    add constraint workouts_routine_id_fkey
        foreign key (routine_id)
        references public.routines (id)
        on delete restrict;

-- workout_exercises
alter table public.workout_exercises
    add constraint workout_exercises_workout_id_fkey
        foreign key (workout_id)
        references public.workouts (id)
        on delete restrict;

alter table public.workout_exercises
    add constraint workout_exercises_exercise_id_fkey
        foreign key (exercise_id)
        references public.exercises (id)
        on delete restrict;

-- workout_sets
alter table public.workout_sets
    add constraint workout_sets_workout_exercise_id_fkey
        foreign key (workout_exercise_id)
        references public.workout_exercises (id)
        on delete restrict;

-- -------------------------------------------------------------
-- UNIQUE CONSTRAINTS
-- -------------------------------------------------------------

-- An exercise may appear at most once within a routine.
alter table public.routine_exercises
    add constraint routine_exercises_routine_exercise_unique
        unique (routine_id, exercise_id);

-- -------------------------------------------------------------
-- INDEXES
-- -------------------------------------------------------------

-- Read routine exercises in order.
create index if not exists routine_exercises_routine_sort_idx
    on public.routine_exercises (routine_id, sort_order);

-- Support the exercise_id FK (reverse lookup: which routines use an exercise).
create index if not exists routine_exercises_exercise_idx
    on public.routine_exercises (exercise_id);

-- Read a workout's exercises in order.
create index if not exists workout_exercises_workout_sort_idx
    on public.workout_exercises (workout_id, sort_order);

-- Support the exercise_id FK on workout_exercises.
create index if not exists workout_exercises_exercise_idx
    on public.workout_exercises (exercise_id);

-- Read a workout_exercise's sets.
create index if not exists workout_sets_workout_exercise_idx
    on public.workout_sets (workout_exercise_id);

-- Find the unfinished workout (completed_at is null) quickly.
create index if not exists workouts_completed_at_idx
    on public.workouts (completed_at);

-- Support the routine_id FK on workouts.
create index if not exists workouts_routine_id_idx
    on public.workouts (routine_id);

-- Active (non-deleted) exercises by muscle group.
create index if not exists exercises_active_muscle_group_idx
    on public.exercises (muscle_group)
    where is_deleted = false;

-- Body weight history, newest first.
create index if not exists body_weight_entries_recorded_at_idx
    on public.body_weight_entries (recorded_at desc);

-- -------------------------------------------------------------
-- ROW LEVEL SECURITY
-- Auth is enabled; only authenticated users may access data.
-- (Single-user app: any authenticated user is trusted.)
-- -------------------------------------------------------------

alter table public.exercises          enable row level security;
alter table public.routines           enable row level security;
alter table public.routine_exercises  enable row level security;
alter table public.workouts           enable row level security;
alter table public.workout_exercises  enable row level security;
alter table public.workout_sets       enable row level security;
alter table public.body_weight_entries enable row level security;

-- Permissive policies: any authenticated user may read/write.
do $$
declare
    t text;
begin
    foreach t in array array[
        'exercises','routines','routine_exercises','workouts',
        'workout_exercises','workout_sets','body_weight_entries'
    ]
    loop
        execute format(
            'create policy %I on public.%I for all to authenticated using (true) with check (true);',
            t || '_authenticated_all', t
        );
    end loop;
end $$;

-- Also append the workout_exercises uniqueness safety net:
alter table public.workout_exercises
    add constraint workout_exercises_workout_exercise_unique
        unique (workout_id, exercise_id);