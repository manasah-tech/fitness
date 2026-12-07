/* ============================================================
   dashboard.js — Dashboard page
   ============================================================ */

(function () {
  const pageEl = document.getElementById("page-dashboard");
  let initialized = false;

  async function init() {
    if (initialized && !window.isPageStale("dashboard")) return;
    initialized = true;
    window.clearPageStale("dashboard");
    pageEl.innerHTML = loadingHtml();
    try {
      await render();
    } catch (err) {
      pageEl.innerHTML = errorHtml("Failed to load dashboard.");
      toast.error(err.message || "Failed to load dashboard.");
    }
  }

  async function refresh() { initialized = false; return init(); }

  async function render() {
    const [active, latest, latestWeight, weightSeries, allExercises] = await Promise.all([
      workoutsDb.getActiveWorkout(),
      workoutsDb.getLatestWorkoutSummary(),
      bodyWeightDb.getLatest(),
      bodyWeightDb.getChartSeries(14),
      exercisesDb.listExercises()
    ]);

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
        <h1 class="page-title">Dashboard</h1>
        <button class="btn btn-primary" id="dash-workout-btn">
          <i class="fa-solid ${active ? "fa-arrow-right" : "fa-play"}"></i>
          ${active ? "Continue Workout" : "Start Workout"}
        </button>
      </div>

      <div class="dash-grid">
        <section class="dash-card dash-latest">
          <h2 class="card-title">Latest Workout</h2>
          <div id="dash-latest"></div>
        </section>

        <section class="dash-card dash-weight">
          <div class="dash-card-head">
            <h2 class="card-title">Body Weight</h2>
            <button class="btn btn-ghost btn-sm" id="dash-add-weight">
              <i class="fa-solid fa-plus"></i> Add
            </button>
          </div>
          <div id="dash-weight"></div>
        </section>

        <section class="dash-card dash-muscles">
          <h2 class="card-title">Muscle Group Progress</h2>
          <div id="dash-muscles"></div>
        </section>
      </div>
    `;

    document.getElementById("dash-workout-btn").addEventListener("click", () => {
      navigateTo("workouts");
    });
    document.getElementById("dash-add-weight")
      .addEventListener("click", openAddWeightModal);

    renderLatest(latest);
    renderWeight(latestWeight, weightSeries);
    renderMuscles(groups);
  }

  // ---------- Latest workout ----------
  function renderLatest(w) {
    const wrap = document.getElementById("dash-latest");
    if (!w) {
      wrap.innerHTML = `<div class="empty"><i class="fa-solid fa-clock-rotate-left"></i><p>No workouts yet.</p></div>`;
      return;
    }
    wrap.innerHTML = `
      <div class="dash-latest-routine">${escapeHtml(w.routine_name)}</div>
      <div class="dash-latest-date">${formatDate(w.completed_at)}</div>
      <div class="dash-stats">
        <div class="stat"><span class="stat-value">${w.exercise_count}</span><span class="stat-label">Exercises</span></div>
        <div class="stat"><span class="stat-value">${w.set_count}</span><span class="stat-label">Sets</span></div>
        <div class="stat"><span class="stat-value">${formatNumber(w.total_volume)}</span><span class="stat-label">Volume</span></div>
      </div>`;
  }

  // ---------- Body weight ----------
  function renderWeight(latest, series) {
    const wrap = document.getElementById("dash-weight");
    if (!latest) {
      wrap.innerHTML = `<div class="empty"><i class="fa-solid fa-weight-scale"></i><p>No entries yet.</p></div>`;
      return;
    }
    const prev = series.length >= 2 ? series[series.length - 2] : null;
    let deltaHtml = "";
    if (prev) {
      const delta = Number(latest.weight) - Number(prev.weight);
      const cls = delta > 0 ? "delta-up" : delta < 0 ? "delta-down" : "delta-flat";
      const sign = delta > 0 ? "+" : "";
      deltaHtml = `<span class="weight-delta ${cls}">${sign}${formatNumber(delta)} kg</span>`;
    }
    wrap.innerHTML = `
      <div class="weight-top">
        <span class="weight-value">${formatNumber(latest.weight)} <small>kg</small></span>
        ${deltaHtml}
      </div>
      <div class="weight-date">${formatDate(latest.recorded_at)}</div>
      ${lineChartSvg(series)}
    `;
  }

  function lineChartSvg(series) {
    if (!series || series.length < 2) {
      return `<div class="chart-empty">Not enough data for a chart.</div>`;
    }
    const W = 300, H = 80, pad = 6;
    const values = series.map((e) => Number(e.weight));
    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = max - min || 1;
    const stepX = (W - pad * 2) / (series.length - 1);

    const points = values.map((v, i) => {
      const x = pad + i * stepX;
      const y = H - pad - ((v - min) / range) * (H - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });

    return `
      <svg class="line-chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Body weight trend">
        <polyline points="${points.join(" ")}" fill="none"
                  stroke="var(--accent)" stroke-width="2"
                  stroke-linejoin="round" stroke-linecap="round" />
      </svg>`;
  }

  function openAddWeightModal() {
    const form = document.createElement("form");
    form.className = "form-stack";
    form.innerHTML = `
      <label class="field">
        <span class="field-label">Weight (kg) *</span>
        <input class="input" name="weight" type="number" step="0.1" min="0" required />
      </label>
    `;
    let submitBtn;

    openModal({
      title: "Add Body Weight",
      body: form,
      actions: [
        { label: "Cancel", variant: "btn-ghost" },
        {
          label: "Add",
          variant: "btn-primary",
          onClick: async () => {
            const raw = form.querySelector('[name="weight"]').value.trim();
            const weight = Number(raw);
            if (raw === "" || !Number.isFinite(weight) || weight <= 0) {
              toast.error("Weight must be a positive number.");
              return false;
            }
            setButtonLoading(submitBtn, true);
            try {
              await bodyWeightDb.addEntry(weight);
              toast.success("Body weight added.");
              await refresh();
              return true;
            } catch (err) {
              toast.error(err.message || "Failed to add weight.");
              return false;
            } finally {
              setButtonLoading(submitBtn, false);
            }
          }
        }
      ],
      onMount: (modal) => { submitBtn = modal.querySelector(".modal-actions .btn-primary"); }
    });
  }

  // ---------- Muscle group progress ----------
  function renderMuscles(groups) {
    const wrap = document.getElementById("dash-muscles");
    const withData = groups.filter((g) => g.count > 0);
    if (!withData.length) {
      wrap.innerHTML = `<div class="empty"><i class="fa-solid fa-chart-line"></i><p>No exercises yet.</p></div>`;
      return;
    }
    wrap.innerHTML = groups.map((g) => {
      if (!g.count) return "";
      const imp = g.avgImprovement;
      const tgt = g.avgTarget;
      const impPct = imp == null ? null : Math.max(0, Math.min(100, imp));
      const impColor = progressCalc.progressColor(impPct);
      const tgtColor = progressCalc.progressColor(tgt);
      return `
        <div class="muscle-row">
          <div class="muscle-name">${g.muscleGroup}</div>
          <div class="muscle-bars">
            <div class="muscle-bar-line">
              <span class="muscle-bar-label">Improvement</span>
              <div class="progress" style="--bar-color:${impColor}">
                <div class="progress-fill" style="--p:${impPct == null ? 0 : impPct}%"></div>
              </div>
              <span class="muscle-bar-value">${imp == null ? "—" : formatPct(imp)}</span>
            </div>
            <div class="muscle-bar-line">
              <span class="muscle-bar-label">Target</span>
              <div class="progress" style="--bar-color:${tgtColor}">
                <div class="progress-fill" style="--p:${tgt == null ? 0 : tgt}%"></div>
              </div>
              <span class="muscle-bar-value">${tgt == null ? "—" : formatPct(tgt)}</span>
            </div>
          </div>
        </div>`;
    }).join("");
  }

  // ---------- Helpers ----------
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
  function formatDate(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  }

  window.dashboardPage = { init, refresh };
})();