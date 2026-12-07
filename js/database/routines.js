/* ============================================================
   routines.js — Supabase data access for routines & links
   Exposes: window.routinesDb
   ============================================================ */

(function () {
  /**
   * List all routines (alphabetical).
   */
  async function listRoutines() {
    const { data, error } = await gtSupabase
      .from("routines")
      .select("id, name, created_at")
      .order("name", { ascending: true });
    if (error) throw error;
    return data;
  }

  /**
   * Create a routine (single insert, no RPC).
   * @returns {Promise<string>} new routine id
   */
  async function createRoutine(name) {
    const { data, error } = await gtSupabase
      .from("routines")
      .insert({ name })
      .select("id")
      .single();
    if (error) throw error;
    return data.id;
  }

  /**
   * Get a routine's exercises in order, joining exercise fields.
   * Includes soft-deleted exercises (they remain linked).
   * @returns {Promise<Array<{
   *   routine_exercise_id, exercise_id, sort_order,
   *   name, muscle_group, target_weight, is_deleted
   * }>>}
   */
  async function getRoutineExercises(routineId) {
    const { data, error } = await gtSupabase
      .from("routine_exercises")
      .select(`
        id,
        exercise_id,
        sort_order,
        exercises:exercise_id ( name, muscle_group, target_weight, is_deleted )
      `)
      .eq("routine_id", routineId)
      .order("sort_order", { ascending: true });
    if (error) throw error;

    return (data || []).map((row) => ({
      routine_exercise_id: row.id,
      exercise_id: row.exercise_id,
      sort_order: row.sort_order,
      name: row.exercises ? row.exercises.name : "(unknown)",
      muscle_group: row.exercises ? row.exercises.muscle_group : "",
      target_weight: row.exercises ? row.exercises.target_weight : null,
      is_deleted: row.exercises ? row.exercises.is_deleted : false
    }));
  }

  /**
   * Add an existing exercise to a routine (RPC, atomic sort_order).
   */
  async function addExerciseToRoutine(routineId, exerciseId) {
    const { error } = await gtSupabase.rpc("add_exercise_to_routine", {
      p_routine_id: routineId,
      p_exercise_id: exerciseId
    });
    if (error) throw error;
  }

  /**
   * Remove an exercise link from a routine (single delete).
   * The exercise itself stays in the library.
   */
  async function removeExerciseFromRoutine(routineExerciseId) {
    const { error } = await gtSupabase
      .from("routine_exercises")
      .delete()
      .eq("id", routineExerciseId);
    if (error) throw error;
  }

  window.routinesDb = {
    listRoutines,
    createRoutine,
    getRoutineExercises,
    addExerciseToRoutine,
    removeExerciseFromRoutine
  };
})();