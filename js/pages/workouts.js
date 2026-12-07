/* ============================================================
   workouts.js — Workouts page
   Idle mode + active mode (set recording, prev performance).
   ============================================================ */

(function () {
  const pageEl = document.getElementById("page-workouts");
  let initialized = false;
  let activeWorkout = null;
  let historyOffset = 0;
  const HISTORY_PAGE = 20;

  let activeExercises = [];
  let draftSetFor = {};
  let previousCache = {};

  async function init() {
    if (initialized && !window.isPageStale("workouts")) return;
    initialized = true;
    window.clearPageStale("workouts");
    pageEl.innerHTML = loadingHtml();
    try {
      activeWorkout = await workoutsDb.getActiveWorkout();
    } catch (err) {
      pageEl.innerHTML = errorHtml("Failed to load workout state.");
      toast.error(err.message || "Failed to load workout state.");
      return;
    }
    if (activeWorkout) await renderActive();
    else await renderIdle();
  }

  async function refresh() { initialized = false; return init(); }

  // =========================================================
  // IDLE MODE
  // =========================================================
  async function renderIdle() {
    pageEl.innerHTML = `
      <div class="page-header">
        <h1 class="page-title">Workouts</h1>
        <button class="btn btn-primary" id="start-workout-btn">
          <i class="fa-solid fa-play"></i> Start Workout
        </button>
      </div>

      <section class="section">
        <div class="section-header"><h2 class="section-title">Latest Workout</h2></div>
        <div id="latest-summary"></div>
      </section>

      <section class="section">
        <div class="section-header"><h2 class="section-title">History</h2></div>
        <div id="history-wrap"></div>
        <div id="history-more-wrap" class="history-more-wrap" hidden>
          <button class="btn btn-ghost btn-sm" id="history-more-btn">Show more</button>
        </div>
      </section>
    `;
    document.getElementById("start-workout-btn")
      .addEventListener("click", openStartWorkoutModal);
    await Promise.all([loadLatestSummary(), loadHistory(true)]);
  }

  async function loadLatestSummary() {
    const wrap = document.getElementById("latest-summary");
    try {
      const latest = await workoutsDb.getLatestWorkoutSummary();
      if (!latest) {
        wrap.innerHTML = `<div class="empty"><i class="fa-solid fa-clock-rotate-left"></i><p>No workouts yet.</p></div>`;
        return;
      }
      wrap.innerHTML = summaryCardHtml(latest);
    } catch (err) {
      wrap.innerHTML = errorHtml("Failed to load latest workout.");
      toast.error(err.message || "Failed to load latest workout.");
    }
  }

  function summaryCardHtml(w) {
    return `
      <div class="summary-card">
        <div class="summary-top">
          <span class="summary-routine">${escapeHtml(w.routine_name)}</span>
          <span class="summary-date">${formatDate(w.completed_at)}</span>
        </div>
        <div class="summary-stats">
          <div class="stat"><span class="stat-value">${w.exercise_count}</span><span class="stat-label">Exercises</span></div>
          <div class="stat"><span class="stat-value">${w.set_count}</span><span class="stat-label">Sets</span></div>
          <div class="stat"><span class="stat-value">${formatNumber(w.total_volume)}</span><span class="stat-label">Volume (kg)</span></div>
        </div>
      </div>`;
  }

  async function loadHistory(reset) {
    const wrap = document.getElementById("history-wrap");
    if (reset) {
      historyOffset = 0;
      wrap.innerHTML = `<div class="empty"><i class="fa-solid fa-spinner fa-spin"></i><p>Loading…</p></div>`;
    }
    let result;
    try {
      result = await workoutsDb.getWorkoutHistory({ limit: HISTORY_PAGE, offset: historyOffset });
    } catch (err) {
      if (reset) wrap.innerHTML = errorHtml("Failed to load history.");
      toast.error(err.message || "Failed to load history.");
      return;
    }
    if (reset) wrap.innerHTML = "";
    if (reset && !result.rows.length) {
      wrap.innerHTML = `<div class="empty"><i class="fa-solid fa-clock-rotate-left"></i><p>No completed workouts yet.</p></div>`;
      document.getElementById("history-more-wrap").hidden = true;
      return;
    }
    const listEl = getOrCreateHistoryList(wrap);
    result.rows.forEach((w) => listEl.appendChild(historyRowEl(w)));
    historyOffset += result.rows.length;
    document.getElementById("history-more-wrap").hidden = !result.hasMore;
    const moreBtn = document.getElementById("history-more-btn");
    moreBtn.onclick = async () => {
      setButtonLoading(moreBtn, true);
      await loadHistory(false);
      setButtonLoading(moreBtn, false);
    };
  }

  function getOrCreateHistoryList(wrap) {
    let list = wrap.querySelector(".history-list");
    if (!list) {
      list = document.createElement("div");
      list.className = "history-list";
      wrap.appendChild(list);
    }
    return list;
  }

  function historyRowEl(w) {
    const el = document.createElement("div");
    el.className = "history-row";
    el.innerHTML = `
      <div class="history-main">
        <span class="history-routine">${escapeHtml(w.routine_name)}</span>
        <span class="history-date">${formatDate(w.completed_at)}</span>
      </div>
      <div class="history-stats">
        <span class="badge">${w.exercise_count} ex</span>
        <span class="badge">${w.set_count} sets</span>
        <span class="badge">${formatNumber(w.total_volume)} kg</span>
      </div>`;
    return el;
  }

  async function openStartWorkoutModal() {
    const body = document.createElement("div");
    body.className = "form-stack";
    body.innerHTML = `<div class="empty"><i class="fa-solid fa-spinner fa-spin"></i><p>Loading routines…</p></div>`;
    let submitBtn;

    openModal({
      title: "Start Workout",
      body,
      actions: [
        { label: "Cancel", variant: "btn-ghost" },
        {
          label: "Start",
          variant: "btn-primary",
          onClick: async () => {
            const sel = body.querySelector('[name="routineId"]');
            const routineId = sel ? sel.value : "";
            if (!routineId) { toast.error("Choose a routine."); return false; }
            setButtonLoading(submitBtn, true);
            try {
              await workoutsDb.startWorkout(routineId);
              toast.success("Workout started.");
              window.markStale(["dashboard", "progress"]);
              await refresh();
              return true;
            } catch (err) {
              toast.error(err.message || "Failed to start workout.");
              return false;
            } finally {
              setButtonLoading(submitBtn, false);
            }
          }
        }
      ],
      onMount: (modal) => { submitBtn = modal.querySelector(".modal-actions .btn-primary"); }
    });

    try {
      const routines = await routinesDb.listRoutines();
      if (!routines.length) {
        body.innerHTML = `<div class="empty"><i class="fa-solid fa-list-check"></i><p>No routines yet. Create one in the Routines page first.</p></div>`;
        submitBtn.disabled = true;
        return;
      }
      body.innerHTML = `
        <label class="field">
          <span class="field-label">Routine *</span>
          <select class="select" name="routineId" required>
            <option value="">Select a routine…</option>
            ${routines.map((r) => `<option value="${r.id}">${escapeHtml(r.name)}</option>`).join("")}
          </select>
        </label>`;
    } catch (err) {
      body.innerHTML = errorHtml("Failed to load routines.");
      toast.error(err.message || "Failed to load routines.");
      submitBtn.disabled = true;
    }
  }

  // =========================================================
  // ACTIVE MODE
  // =========================================================
  async function renderActive() {
    pageEl.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">${escapeHtml(activeWorkout.routine_name)}</h1>
          <span class="active-started">Started ${formatDate(activeWorkout.started_at)}</span>
        </div>
        <button class="btn btn-primary" id="finish-workout-btn">
          <i class="fa-solid fa-flag-checkered"></i> Finish
        </button>
      </div>
      <div id="active-exercises" class="active-list">
        <div class="empty"><i class="fa-solid fa-spinner fa-spin"></i><p>Loading exercises…</p></div>
      </div>
    `;
    document.getElementById("finish-workout-btn")
      .addEventListener("click", confirmFinishWorkout);

    draftSetFor = {};
    previousCache = {};

    try {
      activeExercises = await workoutsDb.getWorkoutExercises(activeWorkout.id);
    } catch (err) {
      document.getElementById("active-exercises").innerHTML = errorHtml("Failed to load exercises.");
      toast.error(err.message || "Failed to load exercises.");
      return;
    }

    activeExercises.forEach((ex) => {
      if (!ex.sets.length) draftSetFor[ex.workout_exercise_id] = { weight: "", reps: "" };
    });

    await Promise.all(activeExercises.map((ex) => loadPrevious(ex.exercise_id)));

    renderActiveList();
  }

  async function loadPrevious(exerciseId) {
    try {
      previousCache[exerciseId] = await workoutsDb.getPreviousSets(exerciseId, activeWorkout.id);
    } catch (err) {
      previousCache[exerciseId] = [];
    }
  }

  function renderActiveList() {
    const wrap = document.getElementById("active-exercises");
    if (!activeExercises.length) {
      wrap.innerHTML = `<div class="empty"><p>This routine had no exercises.</p></div>`;
      return;
    }
    wrap.innerHTML = activeExercises.map(exerciseCardHtml).join("");
    bindActiveEvents();
  }

  function exerciseCardHtml(ex) {
    const weId = ex.workout_exercise_id;
    const prev = previousCache[ex.exercise_id] || [];
    const hasDraft = !!draftSetFor[weId];

    const setsHtml = ex.sets.map((s, i) => `
      <div class="set-row set-row--confirmed">
        <span class="set-index">${i + 1}</span>
        <span class="set-values">${formatNumber(s.weight)} kg × ${s.reps}</span>
        <i class="fa-solid fa-check set-confirmed-icon"></i>
      </div>`).join("");

    const draftHtml = hasDraft ? `
      <div class="set-row set-row--draft">
        <span class="set-index">${ex.sets.length + 1}</span>
        <input class="input set-input" type="number" step="0.5" min="0"
               placeholder="kg" data-role="weight" data-we="${weId}"
               value="${draftSetFor[weId].weight}" />
        <input class="input set-input" type="number" step="1" min="0"
               placeholder="reps" data-role="reps" data-we="${weId}"
               value="${draftSetFor[weId].reps}" />
        <button class="btn btn-primary btn-sm" data-confirm="${weId}">Confirm</button>
      </div>` : "";

    const addSetHtml = (!hasDraft && ex.sets.length > 0) ? `
      <button class="btn btn-ghost btn-sm add-set-btn" data-addset="${weId}">
        <i class="fa-solid fa-plus"></i> Add Set
      </button>` : "";

    const prevHtml = `
      <div class="prev-block">
        <span class="prev-label">Previous</span>
        ${prev.length
          ? `<span class="prev-values">${prev.map((p) => `${formatNumber(p.weight)}×${p.reps}`).join(", ")}</span>`
          : `<span class="prev-none">No previous data</span>`}
      </div>`;

    return `
      <div class="exercise-card" data-ex="${weId}">
        <div class="exercise-card-head">
          <div>
            <div class="exercise-card-name">${escapeHtml(ex.name)}</div>
            <span class="badge">${escapeHtml(ex.muscle_group)}</span>
          </div>
        </div>
        ${prevHtml}
        <div class="sets-block">
          ${setsHtml}
          ${draftHtml}
        </div>
        ${addSetHtml}
      </div>`;
  }

  function bindActiveEvents() {
    pageEl.querySelectorAll('.set-input').forEach((input) => {
      input.addEventListener("input", () => {
        const weId = input.dataset.we;
        const role = input.dataset.role;
        if (!draftSetFor[weId]) draftSetFor[weId] = { weight: "", reps: "" };
        draftSetFor[weId][role] = input.value;
      });
    });

    pageEl.querySelectorAll("[data-confirm]").forEach((btn) => {
      btn.addEventListener("click", () => confirmSet(btn.dataset.confirm, btn));
    });

    pageEl.querySelectorAll("[data-addset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const weId = btn.dataset.addset;
        draftSetFor[weId] = { weight: "", reps: "" };
        renderActiveList();
      });
    });
  }

  async function confirmSet(weId, btn) {
    const draft = draftSetFor[weId] || { weight: "", reps: "" };
    const weight = Number(draft.weight);
    const reps = Number(draft.reps);

    if (draft.weight === "" || !Number.isFinite(weight) || weight <= 0) {
      toast.error("Weight must be a positive number.");
      return;
    }
    if (draft.reps === "" || !Number.isInteger(reps) || reps <= 0) {
      toast.error("Reps must be a positive whole number.");
      return;
    }

    setButtonLoading(btn, true);
    try {
      const saved = await workoutsDb.addSet(weId, weight, reps);
      const ex = activeExercises.find((e) => e.workout_exercise_id === weId);
      if (ex) ex.sets.push(saved);
      delete draftSetFor[weId];
      toast.success("Set recorded.");
      renderActiveList();
    } catch (err) {
      toast.error(err.message || "Failed to record set.");
      setButtonLoading(btn, false);
    }
  }

  function confirmFinishWorkout() {
    const totalSets = activeExercises.reduce((n, ex) => n + ex.sets.length, 0);
    let finishBtn;

    openModal({
      title: "Finish Workout",
      body: `<p class="confirm-text">Finish <strong>${escapeHtml(activeWorkout.routine_name)}</strong> with
             <strong>${totalSets}</strong> recorded set${totalSets === 1 ? "" : "s"}?<br>
             Exercises without sets are kept in the record.</p>`,
      actions: [
        { label: "Cancel", variant: "btn-ghost" },
        {
          label: "Finish",
          variant: "btn-primary",
          onClick: async () => {
            setButtonLoading(finishBtn, true);
            try {
              await workoutsDb.finishWorkout(activeWorkout.id);
              toast.success("Workout finished.");
              window.markStale(["dashboard", "progress", "workouts"]);
              activeWorkout = null;
              activeExercises = [];
              draftSetFor = {};
              previousCache = {};
              await refresh();
              return true;
            } catch (err) {
              toast.error(err.message || "Failed to finish workout.");
              return false;
            } finally {
              setButtonLoading(finishBtn, false);
            }
          }
        }
      ],
      onMount: (modal) => {
        finishBtn = modal.querySelector(".modal-actions .btn-primary");
      }
    });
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
  function formatDate(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  }

  window.workoutsPage = { init, refresh };
})();