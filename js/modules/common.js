/* ============================================================
   common.js — shared helpers
   ============================================================ */

/**
 * Toggle a button's loading state.
 * Saves the original label so it can be restored.
 * @param {HTMLButtonElement} btn
 * @param {boolean} loading
 */
function setButtonLoading(btn, loading) {
  if (!btn) return;
  if (loading) {
    if (btn.dataset.loading === "1") return; // already loading
    btn.dataset.loading = "1";
    btn.dataset.originalHtml = btn.innerHTML;
    btn.disabled = true;
    btn.classList.add("is-loading");
    // preserve width so layout doesn't jump
    btn.style.minWidth = btn.offsetWidth + "px";
  } else {
    if (btn.dataset.loading !== "1") return;
    btn.dataset.loading = "0";
    btn.innerHTML = btn.dataset.originalHtml || "";
    btn.disabled = false;
    btn.classList.remove("is-loading");
    btn.style.minWidth = "";
    delete btn.dataset.originalHtml;
  }
}

window.setButtonLoading = setButtonLoading;