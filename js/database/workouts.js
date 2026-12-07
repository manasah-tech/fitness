/* ============================================================
   workouts.js — Supabase data access for workouts
   Exposes: window.workoutsDb
   ============================================================ */

(function () {
  // ---------------------------------------------------------
  // Active workout
  // ---------------------------------------------------------

  async function getActiveWorkout() {
    const { data, error } = await gtSupabase
      .from("workouts")
      .select(`
        id,
        routine_id,
        started_at,
        routines:routine_id ( name )
      `)
      .is("completed_at", null)
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) throw error;
    if (!data) return null;

    return {
      id: data.id,
      routine_id: data.routine_id,
      routine_name: data.routines ? data.routines.name : "(unknown)",
      started_at: data.started_at
    };
  }

  async function startWorkout(routineId) {
    const { data, error } = await gtSupabase.rpc("start_workout", {
      p_routine_id: routineId
    });
    if (error) throw error;
    return data;
  }

  async function finishWorkout(workoutId) {
    const { error } = await gtSupabase.rpc("finish_workout", {
      p_workout_id: workoutId
    });
    if (error) throw error;
  }

  // ---------------------------------------------------------
  // Workout exercises + sets
  // ---------------------------------------------------------

  async function getWorkoutExercises(workoutId) {
    const { data, error } = await gtSupabase
      .from("workout_exercises")
      .select(`
        id,
        exercise_id,
        sort_order,
        exercises:exercise_id ( name, muscle_group ),
        workout_sets ( id, weight, reps, created_at )
      `)
      .eq("workout_id", workoutId)
      .order("sort_order", { ascending: true });

    if (error) throw error;

    return (data || []).map((row) => ({
      workout_exercise_id: row.id,
      exercise_id: row.exercise_id,
      sort_order: row.sort_order,
      name: row.exercises ? row.exercises.name : "(unknown)",
      muscle_group: row.exercises ? row.exercises.muscle_group : "",
      sets: (row.workout_sets || []).slice().sort((a, b) =>
        new Date(a.created_at) - new Date(b.created_at)
      )
    }));
  }

  async function addSet(workoutExerciseId, weight, reps) {
    const { data, error } = await gtSupabase
      .from("workout_sets")
      .insert({
        workout_exercise_id: workoutExerciseId,
        weight,
        reps
      })
      .select("id, weight, reps, created_at")
      .single();
    if (error) throw error;
    return data;
  }

  async function getPreviousSets(exerciseId, excludeWorkoutId = null) {
    const { data, error } = await gtSupabase.rpc("get_previous_sets", {
      p_exercise_id: exerciseId,
      p_exclude_workout: excludeWorkoutId
    });
    if (error) throw error;
    return data || [];
  }

  // ---------------------------------------------------------
  // History + summaries
  // ---------------------------------------------------------

  async function getWorkoutHistory(opts = {}) {
    const { limit = 20, offset = 0 } = opts;

    const { data, error } = await gtSupabase
      .from("workouts")
      .select(`
        id,
        routine_id,
        started_at,
        completed_at,
        routines:routine_id ( name )
      `)
      .not("completed_at", "is", null)
      .order("completed_at", { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) throw error;

    const ids = (data || []).map((w) => w.id);
    const statsById = await loadWorkoutStats(ids);

    const rows = (data || []).map((w) => {
      const s = statsById[w.id] || { exercise_count: 0, set_count: 0, total_volume: 0 };
      return {
        id: w.id,
        routine_id: w.routine_id,
        routine_name: w.routines ? w.routines.name : "(unknown)",
        started_at: w.started_at,
        completed_at: w.completed_at,
        exercise_count: s.exercise_count,
        set_count: s.set_count,
        total_volume: s.total_volume
      };
    });

    return { rows, hasMore: (data || []).length === limit };
  }

  async function loadWorkoutStats(workoutIds) {
    const result = {};
    if (!workoutIds.length) return result;
    workoutIds.forEach((id) => { result[id] = { exercise_count: 0, set_count: 0, total_volume: 0 }; });

    const { data: wes, error: weErr } = await gtSupabase
      .from("workout_exercises")
      .select("id, workout_id")
      .in("workout_id", workoutIds);
    if (weErr) throw weErr;

    const weToWorkout = {};
    (wes || []).forEach((we) => {
      weToWorkout[we.id] = we.workout_id;
      result[we.workout_id].exercise_count += 1;
    });

    const weIds = Object.keys(weToWorkout);
    if (!weIds.length) return result;

    const { data: sets, error: setErr } = await gtSupabase
      .from("workout_sets")
      .select("workout_exercise_id, weight, reps")
      .in("workout_exercise_id", weIds);
    if (setErr) throw setErr;

    (sets || []).forEach((s) => {
      const wid = weToWorkout[s.workout_exercise_id];
      if (!wid) return;
      result[wid].set_count += 1;
      result[wid].total_volume += Number(s.weight) * Number(s.reps);
    });

    return result;
  }

  async function getLatestWorkoutSummary() {
    const { rows } = await getWorkoutHistory({ limit: 1, offset: 0 });
    return rows.length ? rows[0] : null;
  }

  // ---------------------------------------------------------
  // Exercise session history (for progress calculations)
  // ---------------------------------------------------------

  /**
   * For each exercise (active, non-deleted), return its completed
   * sessions in chronological order. Each session is the array of
   * sets from one completed workout that included the exercise.
   *
   * @param {Array<{id,name,muscle_group,target_weight}>} exercises
   * @returns {Promise<Object>} map: exerciseId -> Array<Array<{weight,reps}>>
   */
  async function getExerciseSessionHistory(exercises) {
    const result = {};
    if (!exercises || !exercises.length) return result;
    exercises.forEach((ex) => { result[ex.id] = []; });

    const exerciseIds = exercises.map((ex) => ex.id);

    // Completed workout_exercises rows for these exercises.
    const { data: wes, error: weErr } = await gtSupabase
      .from("workout_exercises")
      .select(`
        id,
        exercise_id,
        workout_id,
        workouts:workout_id ( completed_at )
      `)
      .in("exercise_id", exerciseIds);
    if (weErr) throw weErr;

    // Keep only those whose workout is completed.
    const validWe = (wes || []).filter((we) => we.workouts && we.workouts.completed_at);
    if (!validWe.length) return result;

    const weIds = validWe.map((we) => we.id);
    const weById = {};
    validWe.forEach((we) => { weById[we.id] = we; });

    // Load sets for those workout_exercises.
    const { data: sets, error: setErr } = await gtSupabase
      .from("workout_sets")
      .select("workout_exercise_id, weight, reps, created_at")
      .in("workout_exercise_id", weIds);
    if (setErr) throw setErr;

    // Group sets by workout_exercise_id.
    const setsByWe = {};
    (sets || []).forEach((s) => {
      (setsByWe[s.workout_exercise_id] = setsByWe[s.workout_exercise_id] || []).push(s);
    });

    // Build per-exercise sessions: [{ completed_at, sets: [...] }]
    const sessionsByExercise = {};
    validWe.forEach((we) => {
      const exSets = (setsByWe[we.id] || []).slice().sort(
        (a, b) => new Date(a.created_at) - new Date(b.created_at)
      );
      if (!exSets.length) return; // skip exercises with zero sets in that workout
      const arr = sessionsByExercise[we.exercise_id] || (sessionsByExercise[we.exercise_id] = []);
      arr.push({ completed_at: we.workouts.completed_at, sets: exSets });
    });

    // Sort sessions chronologically, drop the completed_at wrapper.
    Object.keys(sessionsByExercise).forEach((exId) => {
      result[exId] = sessionsByExercise[exId]
        .sort((a, b) => new Date(a.completed_at) - new Date(b.completed_at))
        .map((s) => s.sets);
    });

    return result;
  }

  window.workoutsDb = {
    getActiveWorkout,
    startWorkout,
    finishWorkout,
    getWorkoutExercises,
    addSet,
    getPreviousSets,
    getWorkoutHistory,
    getLatestWorkoutSummary,
    getExerciseSessionHistory
  };
})();