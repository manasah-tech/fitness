-- =============================================================
-- Gym Progress Tracker — 03_seed_data.sql
-- Seed exercises. Run AFTER 02_constraints_and_indexes.sql.
-- All target weights start NULL; set them in-app.
-- =============================================================

insert into public.exercises (name, muscle_group, target_weight) values
    -- Chest
    ('Bench Press',              'Chest',     null),
    ('Seated Chest Press',       'Chest',     null),
    ('Incline Dumbbell Press',   'Chest',     null),
    ('Chest Fly',                'Chest',     null),

    -- Back
    ('Lat Pulldown',             'Back',      null),
    ('Seated Row',               'Back',      null),
    ('Weighted Hyperextensions', 'Back',      null),

    -- Shoulders
    ('Overhead Press',           'Shoulders', null),
    ('Lateral Raises',           'Shoulders', null),
    ('Reverse Fly',              'Shoulders', null),

    -- Biceps
    ('Bicep Curls',              'Biceps',    null),
    ('Preacher Curls',           'Biceps',    null),
    ('Hammer Curls',             'Biceps',    null),

    -- Triceps
    ('Overhead Tricep Extension','Triceps',   null),
    ('Tricep Pushdown',          'Triceps',   null),

    -- Forearms
    ('Forearm Extension',        'Forearms',  null),
    ('Reverse Barbell Curl',     'Forearms',  null),

    -- Legs
    ('Leg Press',                'Legs',      null),
    ('Leg Curl',                 'Legs',      null),
    ('Leg Extension',            'Legs',      null),
    ('Calf Raises',              'Legs',      null),

    -- Core
    ('Leg Raises',               'Core',      null),
    ('Russian Twist Machine',    'Core',      null),
    ('Ab Crunch Machine',        'Core',      null);