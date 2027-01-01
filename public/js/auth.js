/**
 * CraftStudio Authentication (Login / Sign Up / Logout)
 * Keeps per-user projects isolated on the backend via HttpOnly session cookie.
 */
(function () {
  const els = {
    controls: document.getElementById("auth-controls"),
    userMenu: document.getElementById("auth-user-menu"),
    userAvatar: document.getElementById("auth-user-avatar"),
    userInitials: document.getElementById("auth-user-initials"),
    userName: document.getElementById("auth-user-name"),
    btnOpenLogin: document.getElementById("btn-open-login"),
    btnOpenSignup: document.getElementById("btn-open-signup"),
    btnLogout: document.getElementById("btn-logout"),
    overlay: document.getElementById("auth-modal-overlay"),
    btnClose: document.getElementById("auth-modal-close"),
    title: document.getElementById("auth-modal-title"),
    subtitle: document.getElementById("auth-modal-subtitle"),
    tabLogin: document.getElementById("auth-tab-login"),
    tabSignup: document.getElementById("auth-tab-signup"),
    form: document.getElementById("auth-form"),
    fieldName: document.getElementById("auth-field-name"),
    inputName: document.getElementById("auth-input-name"),
    inputEmail: document.getElementById("auth-input-email"),
    inputPassword: document.getElementById("auth-input-password"),
    error: document.getElementById("auth-error"),
    submitBtn: document.getElementById("auth-submit-btn"),
  };

  let mode = "login"; // "login" | "signup"

  function getInitials(name) {
    if (!name) return "U";
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return parts[0].slice(0, 2).toUpperCase();
  }

  function showError(msg) {
    if (!els.error) return;
    els.error.textContent = msg || "";
    els.error.hidden = !msg;
  }

  function setMode(nextMode) {
    mode = nextMode === "signup" ? "signup" : "login";
    showError("");
    const isSignup = mode === "signup";
    els.tabLogin.classList.toggle("active", !isSignup);
    els.tabLogin.setAttribute("aria-selected", String(!isSignup));
    els.tabSignup.classList.toggle("active", isSignup);
    els.tabSignup.setAttribute("aria-selected", String(isSignup));
    els.fieldName.hidden = !isSignup;
    els.inputName.required = isSignup;
    els.inputPassword.setAttribute("autocomplete", isSignup ? "new-password" : "current-password");
    els.title.textContent = isSignup ? "Create your account" : "Welcome back";
    els.subtitle.textContent = isSignup
      ? "Sign up to save your designs privately"
      : "Log in to access your saved designs";
    els.submitBtn.textContent = isSignup ? "Sign up" : "Log in";
  }

  function openModal(nextMode) {
    setMode(nextMode || "login");
    els.overlay.hidden = false;
    els.overlay.setAttribute("aria-hidden", "false");
    setTimeout(() => {
      if (mode === "signup") els.inputName.focus();
      else els.inputEmail.focus();
    }, 30);
  }

  function closeModal() {
    els.overlay.hidden = true;
    els.overlay.setAttribute("aria-hidden", "true");
    showError("");
    els.form.reset();
  }

  function renderUser(user) {
    window.currentUser = user || null;
    if (user) {
      els.controls.hidden = true;
      els.userMenu.hidden = false;
      els.userInitials.textContent = getInitials(user.name);
      els.userName.textContent = user.name;
      els.userAvatar.title = `${user.name} (${user.email})`;
    } else {
      els.controls.hidden = false;
      els.userMenu.hidden = true;
    }
  }

  function notifyAuthChanged(user) {
    window.dispatchEvent(new CustomEvent("cs:auth-changed", { detail: { user } }));
    if (typeof window.refreshProjectList === "function") {
      window.refreshProjectList();
    } else if (typeof window.loadProjects === "function") {
      window.loadProjects();
    }
  }

  async function fetchMe() {
    try {
      const res = await fetch("/api/me", { credentials: "same-origin" });
      if (!res.ok) return;
      const data = await res.json();
      renderUser(data.authenticated ? data.user : null);
    } catch (err) {
      console.error("Failed to fetch /api/me", err);
    }
  }

  if (els.btnOpenLogin) els.btnOpenLogin.addEventListener("click", () => openModal("login"));
  if (els.btnOpenSignup) els.btnOpenSignup.addEventListener("click", () => openModal("signup"));
  if (els.btnClose) els.btnClose.addEventListener("click", closeModal);
  if (els.tabLogin) els.tabLogin.addEventListener("click", () => setMode("login"));
  if (els.tabSignup) els.tabSignup.addEventListener("click", () => setMode("signup"));

  if (els.overlay) {
    els.overlay.addEventListener("click", (e) => {
      if (e.target === els.overlay) closeModal();
    });
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && els.overlay && !els.overlay.hidden) {
      closeModal();
    }
  });

  if (els.form) {
    els.form.addEventListener("submit", async (e) => {
      e.preventDefault();
      showError("");

      const payload = {
        email: els.inputEmail.value.trim(),
        password: els.inputPassword.value,
      };
      if (mode === "signup") {
        payload.name = els.inputName.value.trim();
      }

      els.submitBtn.disabled = true;
      els.submitBtn.textContent = mode === "signup" ? "Creating account..." : "Logging in...";

      try {
        const endpoint = mode === "signup" ? "/api/auth/signup" : "/api/auth/login";
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          showError(data.error || "Authentication failed. Please try again.");
          return;
        }
        renderUser(data.user);
        closeModal();
        notifyAuthChanged(data.user);
        // Reload project list cleanly
        window.location.reload();
      } catch (err) {
        showError("Network error. Please try again.");
      } finally {
        els.submitBtn.disabled = false;
        els.submitBtn.textContent = mode === "signup" ? "Sign up" : "Log in";
      }
    });
  }

  if (els.btnLogout) {
    els.btnLogout.addEventListener("click", async () => {
      try {
        await fetch("/api/auth/logout", {
          method: "POST",
          credentials: "same-origin",
        });
      } catch (err) {
        console.error("Logout failed", err);
      }
      renderUser(null);
      notifyAuthChanged(null);
      window.location.reload();
    });
  }

  window.openAuthModal = openModal;
  fetchMe();
})();
