/* ============================================================
   modal.js — modal open/close (with body scroll lock)
   Exposes: window.openModal({ title, body, onMount, actions })
            window.closeModal()
   ============================================================ */

(function () {
  let backdrop = null;

  function closeModal() {
    if (!backdrop) return;
    backdrop.remove();
    backdrop = null;
    document.body.classList.remove("modal-open");
    document.removeEventListener("keydown", onKey);
  }

  function onKey(e) {
    if (e.key === "Escape") closeModal();
  }

  /**
   * @param {Object} opts
   * @param {string} opts.title
   * @param {HTMLElement|string} opts.body
   * @param {Array<{label:string, variant?:string, onClick?:Function, keepOpen?:boolean}>} [opts.actions]
   * @param {Function} [opts.onMount] - called with the modal element after insertion
   */
  function openModal(opts) {
    closeModal();

    backdrop = document.createElement("div");
    backdrop.className = "modal-backdrop";

    const modal = document.createElement("div");
    modal.className = "modal";

    const title = document.createElement("h2");
    title.className = "modal-title";
    title.textContent = opts.title || "";

    const bodyWrap = document.createElement("div");
    bodyWrap.className = "modal-body";
    if (typeof opts.body === "string") bodyWrap.innerHTML = opts.body;
    else if (opts.body instanceof HTMLElement) bodyWrap.appendChild(opts.body);

    const footer = document.createElement("div");
    footer.className = "modal-actions";

    (opts.actions || []).forEach((action) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn " + (action.variant || "btn-ghost");
      btn.textContent = action.label;
      btn.addEventListener("click", async () => {
        // No handler = plain close button (e.g. Cancel / Close).
        if (typeof action.onClick !== "function") {
          closeModal();
          return;
        }
        const result = await action.onClick();
        if (result !== false && !action.keepOpen) closeModal();
      });
      footer.appendChild(btn);
    });

    modal.appendChild(title);
    modal.appendChild(bodyWrap);
    if (footer.children.length) modal.appendChild(footer);
    backdrop.appendChild(modal);
    document.body.appendChild(backdrop);

    document.body.classList.add("modal-open");

    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) closeModal();
    });
    document.addEventListener("keydown", onKey);

    if (opts.onMount) opts.onMount(modal);
    return modal;
  }

  window.openModal = openModal;
  window.closeModal = closeModal;
})();