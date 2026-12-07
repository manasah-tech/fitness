/* ============================================================
   progress.js — Progress page
   Muscle group overview + exercise-level detail.
   ============================================================ */

(function () {
  const pageEl = document.getElementById("page-progress");
  let initialized = false;

  async function init() {
    if (initialized && !window.isPageStale("progress")) return;
    initialized = true;
    window.clearPageStale("progress");
    pageEl.innerHTML = loadingHtml();
    try {
      await render();
    } catch (err) {
      pageEl.innerHTML = errorHtml("Failed to load progress.");
      toast.error(err.message || "Failed to load progress.");
    }
  }

  async function refresh() { initialized = false; return init(); }

  async function render() {
    const allExercises = await exercisesDb.listExercises();
    const sessionHistory = await workoutsDb.getExerciseSessionHistory(allExercises);

    const summaries = allExercises.map((ex) =>
      progressCalc.exerciseSummary({
        exerciseId: ex.id,
        name: ex.name,
        muscleGroup: ex.muscle_group,
        targetWeight: ex.target_weight,
        sessions: sessionHistory[ex.id] || []
      })
    );

    const groups = progressCalc.groupByMuscle(summaries);

    pageEl.innerHTML = `
      <div class="page-header">
        <h1 class="page-title">Progress</h1>
      </div>

      <section class="section">
        <div class="section-header"><h2 class="section-title">Muscle Groups</h2></div>
        <div id="progress-groups"></div>
      </section>

      <section class="section">
        <div class="section-header"><h2 class="section-title">Exercises</h2></div>
        <div id="progress-exercises"></div>
      </section>
    `;

    renderGroups(groups);
    renderExercises(groups);
  }

  function renderGroups(groups) {
    const wrap = document.getElementById("progress-groups");
    const anyExercises = groups.some((g) => g.count > 0);
    if (!anyExercises) {
      wrap.innerHTML = `<div class="empty"><i class="fa-solid fa-chart-line"></i><p>No exercises yet.</p></div>`;
      return;
    }

    wrap.innerHTML = groups.map((g) => {
      if (!g.count) return "";
      const imp = g.avgImprovement;
      const tgt = g.avgTarget;
      const impClamped = imp == null ? null : Math.max(0, Math.min(100, imp));
      const impColor = progressCalc.progressColor(impClamped);
      const tgtColor = progressCalc.progressColor(tgt);

      return `
        <div class="pg-group">
          <div class="pg-group-head">
            <span class="pg-group-name">${g.muscleGroup}</span>
            <span class="pg-group-count">${g.count} exercise${g.count === 1 ? "" : "s"}</span>
          </div>
          <div class="pg-group-bars">
            <div class="pg-bar-line">
              <span class="pg-bar-label">Improvement</span>
              <div class="progress" style="--bar-color:${impColor}">
                <div class="progress-fill" style="--p:${impClamped == null ? 0 : impClamped}%"></div>
              </div>
              <span class="pg-bar-value" style="color:${impColor}">
                ${imp == null ? "—" : formatPct(imp)}
              </span>
            </div>
            <div class="pg-bar-line">
              <span class="pg-bar-label">Target</span>
              <div class="progress" style="--bar-color:${tgtColor}">
                <div class="progress-fill" style="--p:${tgt == null ? 0 : tgt}%"></div>
              </div>
              <span class="pg-bar-value" style="color:${tgtColor}">
                ${tgt == null ? "—" : formatPct(tgt)}
              </span>
            </div>
          </div>
        </div>`;
    }).join("");
  }

  function renderExercises(groups) {
    const wrap = document.getElementById("progress-exercises");
    const withExercises = groups.filter((g) => g.count > 0);
    if (!withExercises.length) {
      wrap.innerHTML = `<div class="empty"><i class="fa-solid fa-dumbbell"></i><p>No exercises yet.</p></div>`;
      return;
    }

    wrap.innerHTML = withExercises.map((g) => `
      <div class="pe-group">
        <h3 class="pe-group-title">${g.muscleGroup}</h3>
        <div class="pe-list">
          ${g.exercises.map(renderExerciseRow).join("")}
        </div>
      </div>`).join("");
  }

  function renderExerciseRow(s) {
    const hasHistory = s.hasHistory && s.improvementPct != null;
    const imp = s.improvementPct;
    const impClamped = hasHistory ? Math.max(0, Math.min(100, imp)) : null;
    const impColor = progressCalc.progressColor(impClamped);

    const baseline = s.baseline;
    const latest = s.latest;

    const baselineText = baseline
      ? `${formatNumber(baseline.weight)} kg × ${baseline.reps}`
      : "—";
    const latestText = latest
      ? `${formatNumber(latest.weight)} kg × ${latest.reps}`
      : "—";

    let impText;
    if (!hasHistory) impText = `<span class="pe-muted">Insufficient history</span>`;
    else impText = `<span style="color:${impColor}">${formatPct(imp)}</span>`;

    let targetHtml = "";
    if (s.targetWeight != null) {
      if (s.targetPct != null) {
        const exceeded = s.targetExceeded;
        targetHtml = `
          <div class="pe-target">
            <span class="pe-target-label">Target</span>
            <span class="pe-target-weight">${formatNumber(s.targetWeight)} kg</span>
            <div class="progress pe-target-bar" style="--bar-color:${progressCalc.progressColor(s.targetPct)}">
              <div class="progress-fill" style="--p:${s.targetPct}%"></div>
            </div>
            <span class="pe-target-pct" style="color:${progressCalc.progressColor(s.targetPct)}">
              ${s.targetPct.toFixed(1)}%${exceeded ? " ★" : ""}
            </span>
          </div>`;
      } else {
        targetHtml = `
          <div class="pe-target">
            <span class="pe-target-label">Target</span>
            <span class="pe-target-weight">${formatNumber(s.targetWeight)} kg</span>
            <span class="pe-muted">Insufficient history</span>
          </div>`;
      }
    } else {
      targetHtml = `
        <div class="pe-target">
          <span class="pe-target-label">Target</span>
          <span class="pe-muted">No target set</span>
        </div>`;
    }

    return `
      <div class="pe-row">
        <div class="pe-row-top">
          <span class="pe-name">${escapeHtml(s.name)}</span>
          <span class="pe-improvement">${impText}</span>
        </div>
        <div class="pe-detail">
          <div class="pe-metric"><span class="pe-metric-label">Baseline</span><span>${baselineText}</span></div>
          <div class="pe-metric"><span class="pe-metric-label">Current</span><span>${latestText}</span></div>
        </div>
        ${targetHtml}
      </div>`;
  }

  // ---------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------
  function loadingHtml() {
    return `<div class="empty"><i class="fa-solid fa-spinner fa-spin"></i><p>Loading…</p></div>`;
  }
  function errorHtml(msg) {
    return `<div class="empty"><i class="fa-solid fa-triangle-exclamation"></i><p>${escapeHtml(msg)}</p></div>`;
  }
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function formatNumber(n) {
    return Number(n).toLocaleString(undefined, { maximumFractionDigits: 1 });
  }
  function formatPct(n) {
    const sign = n > 0 ? "+" : "";
    return `${sign}${Number(n).toFixed(1)}%`;
  }

  window.progressPage = { init, refresh };
})();