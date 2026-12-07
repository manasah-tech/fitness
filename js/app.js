/* ============================================================
   app.js — entry point: auth gate + shell wiring
   ============================================================ */

(function () {
  const authView = document.getElementById("auth-view");
  const appShell = document.getElementById("app-shell");
  const loginForm = document.getElementById("login-form");
  const loginEmail = document.getElementById("login-email");
  const loginPassword = document.getElementById("login-password");
  const loginError = document.getElementById("login-error");
  const loginSubmit = document.getElementById("login-submit");
  const logoutBtn = document.getElementById("logout-btn");

  const PAGE_NAMES = ["dashboard", "workouts", "routines", "progress"];
  const DEFAULT_PAGE = "dashboard";
  const STORAGE_KEY = "gymTracker.activePage";

  function showAuth() { appShell.hidden = true; authView.hidden = false; }
  function showApp() { authView.hidden = true; appShell.hidden = false; }

  function setLoginError(msg) {
    if (!msg) { loginError.hidden = true; loginError.textContent = ""; return; }
    loginError.hidden = false;
    loginError.textContent = msg;
  }

  async function bootstrap() {
    try {
      const session = await gtAuth.getSession();
      if (session) { showApp(); restorePage(); }
      else { showAuth(); }
    } catch (e) { showAuth(); }
  }

  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    setLoginError("");
    const email = loginEmail.value.trim();
    const password = loginPassword.value;
    if (!email || !password) { setLoginError("Enter your email and password."); return; }
    setButtonLoading(loginSubmit, true);
    try {
      await gtAuth.signIn(email, password);
      loginPassword.value = "";
      showApp();
      activatePage(DEFAULT_PAGE, { persist: true });
    } catch (err) {
      setLoginError(err.message || "Sign in failed.");
    } finally {
      setButtonLoading(loginSubmit, false);
    }
  });

  logoutBtn.addEventListener("click", async () => {
    try { await gtAuth.signOut(); } catch (e) { /* ignore */ }
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* ignore */ }
    showAuth();
  });

  // Navigation
  const navItems = document.querySelectorAll(".nav-item[data-page]");
  const pages = document.querySelectorAll(".page[data-page]");

  // ---- Stale-page tracking ----
  const stalePages = new Set();
  window.markStale = function (name) {
    if (Array.isArray(name)) { name.forEach((n) => stalePages.add(n)); return; }
    stalePages.add(name);
  };
  window.isPageStale = (name) => stalePages.has(name);
  window.clearPageStale = (name) => stalePages.delete(name);

  const pageInitializers = {
    dashboard: () => window.dashboardPage && window.dashboardPage.init(),
    routines: () => window.routinesPage && window.routinesPage.init(),
    workouts: () => window.workoutsPage && window.workoutsPage.init(),
    progress: () => window.progressPage && window.progressPage.init()
  };

  function activatePage(name, opts = {}) {
    const { persist = true } = opts;
    if (!PAGE_NAMES.includes(name)) name = DEFAULT_PAGE;

    pages.forEach((p) => {
      const active = p.dataset.page === name;
      p.hidden = !active;
      p.classList.toggle("is-active", active);
    });
    navItems.forEach((n) => n.classList.toggle("is-active", n.dataset.page === name));

    const initFn = pageInitializers[name];
    if (initFn) initFn();

    if (persist) {
      try { localStorage.setItem(STORAGE_KEY, name); } catch (e) { /* ignore */ }
    }
  }

  function restorePage() {
    let saved = null;
    try { saved = localStorage.getItem(STORAGE_KEY); } catch (e) { /* ignore */ }
    const name = PAGE_NAMES.includes(saved) ? saved : DEFAULT_PAGE;
    activatePage(name, { persist: true });
  }

  navItems.forEach((item) => {
    item.addEventListener("click", () => activatePage(item.dataset.page));
  });

  // Exposed for cross-page navigation (e.g. Dashboard → Workouts)
  window.navigateTo = (name) => activatePage(name);

  // Register service worker (PWA installability)
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/service-worker.js").catch(() => { /* ignore */ });
    });
  }

  bootstrap();
})();