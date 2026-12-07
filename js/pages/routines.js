/* ============================================================
   routines.js — Routines page
   Exercises section (list, filter, add, edit, soft-delete)
   Routines section (list, create, open modal, add/remove)
   ============================================================ */

(function () {
  const pageEl = document.getElementById("page-routines");
  let allExercises = [];
  let allRoutines = [];
  let activeFilter = null;
  let initialized = false;

  async function init() {
    if (initialized && !window.isPageStale("routines")) return;
    initialized = true;
    window.clearPageStale("routines");
    renderShell();
    renderFilters();
    await Promise.all([reloadExercises(), reloadRoutines()]);
  }

  async function refresh() { initialized = false; return init(); }

  // ---------------------------------------------------------
  // Shell
  // ---------------------------------------------------------
  function renderShell() {
    pageEl.innerHTML = `
      <div class="page-header">
        <h1 class="page-title">Routines</h1>
      </div>

      <section class="section" id="routines-section">
        <div class="section-header">
          <h2 class="section-title">Routines</h2>
          <button class="btn btn-primary btn-sm" id="add-routine-btn">
            <i class="fa-solid fa-plus"></i> Add Routine
          </button>
        </div>
        <div id="routine-list-wrap"></div>
      </section>

      <section class="section" id="exercises-section">
        <div class="section-header">
          <h2 class="section-title">Exercises</h2>
          <button class="btn btn-primary btn-sm" id="add-exercise-btn">
            <i class="fa-solid fa-plus"></i> Add Exercise
          </button>
        </div>
        <div class="filter-row" id="exercise-filters"></div>
        <div id="exercise-list-wrap"></div>
      </section>
    `;
    document.getElementById("add-routine-btn")
      .addEventListener("click", openAddRoutineModal);
    document.getElementById("add-exercise-btn")
      .addEventListener("click", openAddExerciseModal);
  }

  // ---------------------------------------------------------
  // Exercises
  // ---------------------------------------------------------
  function renderFilters() {
    const wrap = document.getElementById("exercise-filters");
    const groups = ["All", ...exercisesDb.MUSCLE_GROUPS];
    wrap.innerHTML = groups.map((g) => {
      const value = g === "All" ? "" : g;
      const active = (activeFilter || "") === value ? " is-active" : "";
      return `<button class="chip${active}" data-group="${value}">${g}</button>`;
    }).join("");
    wrap.querySelectorAll(".chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        activeFilter = chip.dataset.group || null;
        renderFilters();
        renderList();
      });
    });
  }

  function renderList() {
    const wrap = document.getElementById("exercise-list-wrap");
    const items = activeFilter
      ? allExercises.filter((e) => e.muscle_group === activeFilter)
      : allExercises;

    if (!items.length) {
      wrap.innerHTML = `
        <div class="empty">
          <i class="fa-solid fa-dumbbell"></i>
          <p>${activeFilter ? "No exercises in this muscle group." : "No exercises yet. Add your first one."}</p>
        </div>`;
      return;
    }

    wrap.innerHTML = `<div class="exercise-list">${items.map((ex) => `
      <div class="exercise-item">
        <div class="exercise-item-main">
          <div class="exercise-name">${escapeHtml(ex.name)}</div>
          <div class="exercise-meta">
            <span class="badge">${escapeHtml(ex.muscle_group)}</span>
            ${ex.target_weight != null
              ? `<span class="exercise-target"><i class="fa-solid fa-bullseye"></i> ${formatWeight(ex.target_weight)} kg</span>`
              : ""}
          </div>
        </div>
        <div class="item-actions">
          <button class="icon-btn" data-action="edit" data-id="${ex.id}" title="Edit">
            <i class="fa-solid fa-pen"></i>
          </button>
          <button class="icon-btn icon-btn--danger" data-action="delete" data-id="${ex.id}" title="Delete">
            <i class="fa-solid fa-trash"></i>
          </button>
        </div>
      </div>`).join("")}</div>`;

    wrap.querySelectorAll("[data-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.id;
        const ex = allExercises.find((e) => e.id === id);
        if (!ex) return;
        if (btn.dataset.action === "edit") openEditExerciseModal(ex);
        else if (btn.dataset.action === "delete") confirmDeleteExercise(ex);
      });
    });
  }

  function exerciseFormHtml(ex = {}) {
    return `
      <label class="field">
        <span class="field-label">Name *</span>
        <input class="input" name="name" type="text" required maxlength="80"
               value="${ex.name ? escapeAttr(ex.name) : ""}" />
      </label>
      <label class="field">
        <span class="field-label">Muscle group *</span>
        <select class="select" name="muscleGroup" required>
          <option value="">Select…</option>
          ${exercisesDb.MUSCLE_GROUPS.map((g) =>
            `<option value="${g}"${ex.muscle_group === g ? " selected" : ""}>${g}</option>`
          ).join("")}
        </select>
      </label>
      <label class="field">
        <span class="field-label">Target weight (kg, optional)</span>
        <input class="input" name="targetWeight" type="number" step="0.5" min="0"
               placeholder="e.g. 80"
               value="${ex.target_weight != null ? ex.target_weight : ""}" />
      </label>
    `;
  }

  function readExerciseForm(form) {
    const name = form.querySelector('[name="name"]').value.trim();
    const muscleGroup = form.querySelector('[name="muscleGroup"]').value;
    const targetRaw = form.querySelector('[name="targetWeight"]').value.trim();

    if (!name || !muscleGroup) {
      toast.error("Name and muscle group are required.");
      return null;
    }
    const targetWeight = targetRaw === "" ? null : Number(targetRaw);
    if (targetWeight !== null && (!Number.isFinite(targetWeight) || targetWeight <= 0)) {
      toast.error("Target weight must be a positive number.");
      return null;
    }
    return { name, muscleGroup, targetWeight };
  }

  function openAddExerciseModal() {
    const form = document.createElement("form");
    form.className = "form-stack";
    form.innerHTML = exerciseFormHtml();
    let submitBtn;

    openModal({
      title: "Add Exercise",
      body: form,
      actions: [
        { label: "Cancel", variant: "btn-ghost" },
        {
          label: "Add",
          variant: "btn-primary",
          onClick: async () => {
            const fields = readExerciseForm(form);
            if (!fields) return false;
            setButtonLoading(submitBtn, true);
            try {
              await exercisesDb.createExercise(fields);
              toast.success("Exercise added.");
              window.markStale(["dashboard", "progress", "workouts"]);
              await reloadExercises();
              return true;
            } catch (err) {
              toast.error(err.message || "Failed to add exercise.");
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

  function openEditExerciseModal(ex) {
    const form = document.createElement("form");
    form.className = "form-stack";
    form.innerHTML = exerciseFormHtml(ex);
    let submitBtn;

    openModal({
      title: "Edit Exercise",
      body: form,
      actions: [
        { label: "Cancel", variant: "btn-ghost" },
        {
          label: "Save",
          variant: "btn-primary",
          onClick: async () => {
            const fields = readExerciseForm(form);
            if (!fields) return false;
            setButtonLoading(submitBtn, true);
            try {
              await exercisesDb.updateExercise(ex.id, fields);
              toast.success("Exercise updated.");
              window.markStale(["dashboard", "progress", "workouts"]);
              await reloadExercises();
              return true;
            } catch (err) {
              toast.error(err.message || "Failed to update exercise.");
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

  function confirmDeleteExercise(ex) {
    openModal({
      title: "Delete Exercise",
      body: `<p class="confirm-text">Delete <strong>${escapeHtml(ex.name)}</strong> from the library?<br>
             Past workouts and routine links are preserved; it will no longer appear in pickers.</p>`,
      actions: [
        { label: "Cancel", variant: "btn-ghost" },
        {
          label: "Delete",
          variant: "btn-danger",
          onClick: async () => {
            try {
              await exercisesDb.softDeleteExercise(ex.id);
              toast.success("Exercise deleted.");
              window.markStale(["dashboard", "progress", "workouts"]);
              await reloadExercises();
              return true;
            } catch (err) {
              toast.error(err.message || "Failed to delete exercise.");
              return false;
            }
          }
        }
      ]
    });
  }

  async function reloadExercises() {
    const wrap = document.getElementById("exercise-list-wrap");
    wrap.innerHTML = `<div class="empty"><i class="fa-solid fa-spinner fa-spin"></i><p>Loading…</p></div>`;
    try {
      allExercises = await exercisesDb.listExercises();
      renderList();
    } catch (err) {
      wrap.innerHTML = `<div class="empty"><i class="fa-solid fa-triangle-exclamation"></i><p>Failed to load exercises.</p></div>`;
      toast.error(err.message || "Failed to load exercises.");
    }
  }

  // ---------------------------------------------------------
  // Routines
  // ---------------------------------------------------------
  function renderRoutines() {
    const wrap = document.getElementById("routine-list-wrap");
    if (!allRoutines.length) {
      wrap.innerHTML = `
        <div class="empty">
          <i class="fa-solid fa-list-check"></i>
          <p>No routines yet. Create one to group exercises.</p>
        </div>`;
      return;
    }
    wrap.innerHTML = `<div class="routine-list">${allRoutines.map((r) => `
      <button class="routine-card" data-id="${r.id}">
        <span class="routine-name">${escapeHtml(r.name)}</span>
        <i class="fa-solid fa-chevron-right routine-chevron"></i>
      </button>`).join("")}</div>`;

    wrap.querySelectorAll(".routine-card").forEach((card) => {
      card.addEventListener("click", () => openRoutineModal(card.dataset.id));
    });
  }

  function openAddRoutineModal() {
    const form = document.createElement("form");
    form.className = "form-stack";
    form.innerHTML = `
      <label class="field">
        <span class="field-label">Routine name *</span>
        <input class="input" name="name" type="text" required maxlength="60"
               placeholder="e.g. Push Day" />
      </label>
    `;
    let submitBtn;

    openModal({
      title: "Add Routine",
      body: form,
      actions: [
        { label: "Cancel", variant: "btn-ghost" },
        {
          label: "Add",
          variant: "btn-primary",
          onClick: async () => {
            const name = form.querySelector('[name="name"]').value.trim();
            if (!name) { toast.error("Routine name is required."); return false; }
            setButtonLoading(submitBtn, true);
            try {
              await routinesDb.createRoutine(name);
              toast.success("Routine created.");
              window.markStale("workouts");
              await reloadRoutines();
              return true;
            } catch (err) {
              toast.error(err.message || "Failed to create routine.");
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

  async function openRoutineModal(routineId) {
    const routine = allRoutines.find((r) => r.id === routineId);
    if (!routine) return;

    const body = document.createElement("div");
    body.className = "routine-detail";
    body.innerHTML = `
      <div id="routine-exercises-wrap"></div>
      <div class="routine-add-row">
        <select class="select" id="routine-add-select"></select>
        <button class="btn btn-primary btn-sm" id="routine-add-confirm" type="button">
          <i class="fa-solid fa-plus"></i> Add
        </button>
      </div>
    `;

    openModal({
      title: routine.name,
      body,
      actions: [{ label: "Close", variant: "btn-ghost" }],
      onMount: () => {
        loadRoutineDetail(routineId);
      }
    });
  }

  async function loadRoutineDetail(routineId) {
    const wrap = document.getElementById("routine-exercises-wrap");
    const select = document.getElementById("routine-add-select");
    const addBtn = document.getElementById("routine-add-confirm");
    wrap.innerHTML = `<div class="empty"><i class="fa-solid fa-spinner fa-spin"></i><p>Loading…</p></div>`;

    let routineExercises = [];
    try {
      routineExercises = await routinesDb.getRoutineExercises(routineId);
    } catch (err) {
      wrap.innerHTML = `<div class="empty"><i class="fa-solid fa-triangle-exclamation"></i><p>Failed to load.</p></div>`;
      toast.error(err.message || "Failed to load routine.");
      return;
    }

    if (!routineExercises.length) {
      wrap.innerHTML = `<div class="empty"><p>No exercises in this routine yet.</p></div>`;
    } else {
      wrap.innerHTML = `<div class="routine-exercise-list">${routineExercises.map((re) => `
        <div class="routine-exercise-item">
          <div class="exercise-item-main">
            <div class="exercise-name">${escapeHtml(re.name)}
              ${re.is_deleted ? `<span class="badge badge--warn">Removed</span>` : ""}
            </div>
            <div class="exercise-meta"><span class="badge">${escapeHtml(re.muscle_group)}</span></div>
          </div>
          <button class="icon-btn icon-btn--danger" data-remove="${re.routine_exercise_id}" title="Remove">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>`).join("")}</div>`;

      wrap.querySelectorAll("[data-remove]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const id = btn.dataset.remove;
          btn.disabled = true;
          try {
            await routinesDb.removeExerciseFromRoutine(id);
            toast.success("Removed from routine.");
            window.markStale("workouts");
            await loadRoutineDetail(routineId);
          } catch (err) {
            toast.error(err.message || "Failed to remove.");
            btn.disabled = false;
          }
        });
      });
    }

    const inRoutine = new Set(routineExercises.map((re) => re.exercise_id));
    const candidates = allExercises.filter((e) => !inRoutine.has(e.id));

    if (!candidates.length) {
      select.innerHTML = `<option value="">No exercises available</option>`;
      select.disabled = true;
      addBtn.disabled = true;
      return;
    }

    select.disabled = false;
    addBtn.disabled = false;
    select.innerHTML = `<option value="">Select an exercise…</option>` +
      candidates.map((e) => `<option value="${e.id}">${escapeHtml(e.name)} — ${e.muscle_group}</option>`).join("");

    addBtn.onclick = async () => {
      const exerciseId = select.value;
      if (!exerciseId) { toast.error("Choose an exercise."); return; }
      setButtonLoading(addBtn, true);
      try {
        await routinesDb.addExerciseToRoutine(routineId, exerciseId);
        toast.success("Added to routine.");
        window.markStale("workouts");
        await loadRoutineDetail(routineId);
      } catch (err) {
        toast.error(err.message || "Failed to add.");
      } finally {
        setButtonLoading(addBtn, false);
      }
    };
  }

  async function reloadRoutines() {
    const wrap = document.getElementById("routine-list-wrap");
    wrap.innerHTML = `<div class="empty"><i class="fa-solid fa-spinner fa-spin"></i><p>Loading…</p></div>`;
    try {
      allRoutines = await routinesDb.listRoutines();
      renderRoutines();
    } catch (err) {
      wrap.innerHTML = `<div class="empty"><i class="fa-solid fa-triangle-exclamation"></i><p>Failed to load routines.</p></div>`;
      toast.error(err.message || "Failed to load routines.");
    }
  }

  // ---------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function escapeAttr(str) { return escapeHtml(str); }
  function formatWeight(n) {
    return Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 });
  }

  window.routinesPage = { init, refresh };
})();