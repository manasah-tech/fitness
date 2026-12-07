/* ============================================================
   exercises.js — Supabase data access for exercises
   Exposes: window.exercisesDb
   ============================================================ */

(function () {
  const MUSCLE_GROUPS = [
    "Chest", "Back", "Shoulders", "Biceps",
    "Triceps", "Forearms", "Legs", "Core"
  ];

  const SELECT_COLS = "id, name, muscle_group, target_weight, is_deleted, created_at";

  // Sort by fixed muscle-group order, then name (A→Z) within a group.
  function compareExercises(a, b) {
    const ga = MUSCLE_GROUPS.indexOf(a.muscle_group);
    const gb = MUSCLE_GROUPS.indexOf(b.muscle_group);
    if (ga !== gb) return ga - gb;
    return a.name.localeCompare(b.name);
  }

  /**
   * List exercises. By default excludes soft-deleted rows.
   * Always returned sorted by muscle group (fixed order), then name.
   * @param {Object} [opts]
   * @param {boolean} [opts.includeDeleted=false]
   * @param {string}  [opts.muscleGroup] - filter by group
   */
  async function listExercises(opts = {}) {
    const { includeDeleted = false, muscleGroup = null } = opts;

    let query = gtSupabase
      .from("exercises")
      .select(SELECT_COLS);

    if (!includeDeleted) query = query.eq("is_deleted", false);
    if (muscleGroup) query = query.eq("muscle_group", muscleGroup);

    const { data, error } = await query;
    if (error) throw error;
    return (data || []).sort(compareExercises);
  }

  /**
   * Create an exercise (standalone). Uses the RPC so a future
   * optional routine link stays atomic.
   * @returns {Promise<string>} new exercise id
   */
  async function createExercise({ name, muscleGroup, targetWeight = null }) {
    const { data, error } = await gtSupabase.rpc("create_exercise", {
      p_name: name,
      p_muscle_group: muscleGroup,
      p_target_weight: targetWeight,
      p_routine_id: null
    });
    if (error) throw error;
    return data;
  }

  /**
   * Update an exercise in place.
   * @param {string} id
   * @param {{name:string, muscleGroup:string, targetWeight:number|null}} fields
   */
  async function updateExercise(id, { name, muscleGroup, targetWeight = null }) {
    const { error } = await gtSupabase
      .from("exercises")
      .update({
        name,
        muscle_group: muscleGroup,
        target_weight: targetWeight
      })
      .eq("id", id);
    if (error) throw error;
  }

  /**
   * Soft-delete an exercise. The row remains for history and
   * for routine links; it disappears from pickers and the
   * exercise library.
   */
  async function softDeleteExercise(id) {
    const { error } = await gtSupabase
      .from("exercises")
      .update({ is_deleted: true })
      .eq("id", id);
    if (error) throw error;
  }

  window.exercisesDb = {
    MUSCLE_GROUPS,
    listExercises,
    createExercise,
    updateExercise,
    softDeleteExercise
  };
})();