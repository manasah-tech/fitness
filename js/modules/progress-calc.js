/* ============================================================
   progress-calc.js — pure progress calculations
   Exposes: window.progressCalc
   No DOM, no Supabase. Inputs are plain data.
   ============================================================ */

(function () {
  const MUSCLE_GROUPS = [
    "Chest", "Back", "Shoulders", "Biceps",
    "Triceps", "Forearms", "Legs", "Core"
  ];

  const WEIGHT_WEIGHT = 0.90;
  const REP_WEIGHT = 0.10;

  // ---------------------------------------------------------
  // Set selection
  // ---------------------------------------------------------

  /**
   * Compare two sets: weight first, reps as tie-breaker.
   * Returns >0 if a is "better" than b.
   */
  function compareSets(a, b) {
    if (Number(a.weight) !== Number(b.weight)) {
      return Number(a.weight) - Number(b.weight);
    }
    return Number(a.reps) - Number(b.reps);
  }

  /** Best set in an array (by weight, then reps), or null. */
  function bestSet(sets) {
    if (!sets || !sets.length) return null;
    return sets.reduce((best, s) => (compareSets(s, best) > 0 ? s : best), sets[0]);
  }

  // ---------------------------------------------------------
  // Performance improvement
  // ---------------------------------------------------------

  /**
   * Performance improvement vs first-ever set.
   * @param {{weight,reps}} baseline
   * @param {{weight,reps}} current
   * @returns {number|null} percentage, or null if invalid
   */
  function improvementPct(baseline, current) {
    if (!baseline || !current) return null;
    const bw = Number(baseline.weight);
    const br = Number(baseline.reps);
    const cw = Number(current.weight);
    const cr = Number(current.reps);
    if (!(bw > 0) || !(br > 0)) return null;

    const weightChange = ((cw - bw) / bw) * 100;
    const repsChange = ((cr - br) / br) * 100;
    return weightChange * WEIGHT_WEIGHT + repsChange * REP_WEIGHT;
  }

  // ---------------------------------------------------------
  // Target completion
  // ---------------------------------------------------------

  /**
   * Target completion based on weight only.
   * Threshold starts at 50% of baseline weight.
   * @returns {{pct:number, exceeded:boolean}|null}
   */
  function targetCompletion(baseline, current, targetWeight) {
    if (!baseline || !current || targetWeight == null) return null;
    const bw = Number(baseline.weight);
    const cw = Number(current.weight);
    const tw = Number(targetWeight);
    if (!(bw > 0) || !(tw > 0)) return null;

    const start = bw * 0.5;
    const denom = tw - start;
    if (denom === 0) return null; // target equals threshold: undefined

    const raw = ((cw - start) / denom) * 100;
    const pct = Math.max(0, Math.min(100, raw));
    return { pct, exceeded: raw > 100 };
  }

  // ---------------------------------------------------------
  // Per-exercise summary
  // ---------------------------------------------------------

  /**
   * Build a per-exercise progress summary from ordered history.
   * @param {Object} args
   * @param {string} args.exerciseId
   * @param {string} args.name
   * @param {string} args.muscleGroup
   * @param {number|null} args.targetWeight
   * @param {Array<Array<{weight,reps}>>} args.sessions - chronological, each an array of sets from one completed workout
   * @returns {Object}
   */
  function exerciseSummary({ exerciseId, name, muscleGroup, targetWeight, sessions }) {
    const validSessions = (sessions || []).filter((s) => s && s.length);
    const baseline = validSessions.length ? bestSet(validSessions[0]) : null;
    const latest = validSessions.length ? bestSet(validSessions[validSessions.length - 1]) : null;

    const improvement = improvementPct(baseline, latest);
    const target = targetCompletion(baseline, latest, targetWeight);

    return {
      exerciseId,
      name,
      muscleGroup,
      targetWeight: targetWeight ?? null,
      baseline,
      latest,
      hasHistory: validSessions.length >= 2 && baseline != null && latest != null,
      improvementPct: improvement,
      targetPct: target ? target.pct : null,
      targetExceeded: target ? target.exceeded : false
    };
  }

  // ---------------------------------------------------------
  // Muscle group aggregation
  // ---------------------------------------------------------

  /**
   * Average of eligible improvement percentages (excludes nulls).
   * @returns {number|null}
   */
  function averageImprovement(summaries) {
    const vals = summaries.map((s) => s.improvementPct).filter((v) => v != null);
    if (!vals.length) return null;
    return vals.reduce((a, b) => a + b, 0) / vals.length;
  }

  /**
   * Average target completion % across exercises that have a target
   * AND sufficient history. Exercises without targets are excluded,
   * not counted as zero.
   * @returns {number|null}
   */
  function averageTargetCompletion(summaries) {
    const vals = summaries
      .filter((s) => s.targetWeight != null && s.targetPct != null)
      .map((s) => s.targetPct);
    if (!vals.length) return null;
    return vals.reduce((a, b) => a + b, 0) / vals.length;
  }

  /**
   * Group summaries by muscle group, in fixed order, with averages.
   * @param {Array<Object>} summaries - from exerciseSummary()
   * @returns {Array<{muscleGroup, exercises, avgImprovement, avgTarget, count}>}
   */
  function groupByMuscle(summaries) {
    return MUSCLE_GROUPS.map((group) => {
      const exercises = summaries.filter((s) => s.muscleGroup === group);
      return {
        muscleGroup: group,
        exercises,
        count: exercises.length,
        avgImprovement: averageImprovement(exercises),
        avgTarget: averageTargetCompletion(exercises)
      };
    });
  }

  // ---------------------------------------------------------
  // Color scale (red → green), shared by Dashboard & Progress
  // ---------------------------------------------------------

  /**
   * Map a percentage to a color token from the progress scale.
   * <20 red, <40 orange, <60 yellow, <80 light green, else green.
   */
  function progressColor(pct) {
    if (pct == null) return "var(--text-dim)";
    if (pct < 20) return "var(--prog-1)";
    if (pct < 40) return "var(--prog-2)";
    if (pct < 60) return "var(--prog-3)";
    if (pct < 80) return "var(--prog-4)";
    return "var(--prog-5)";
  }

  window.progressCalc = {
    MUSCLE_GROUPS,
    compareSets,
    bestSet,
    improvementPct,
    targetCompletion,
    exerciseSummary,
    averageImprovement,
    averageTargetCompletion,
    groupByMuscle,
    progressColor
  };
})();