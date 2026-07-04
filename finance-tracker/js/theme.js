// ============================================================
// Ledger — dark/light theme toggle
// ============================================================

function applyStoredTheme() {
  const saved = localStorage.getItem("ledger_theme") || "dark";
  document.body.setAttribute("data-theme", saved);
  return saved;
}

function setTheme(theme) {
  document.body.setAttribute("data-theme", theme);
  localStorage.setItem("ledger_theme", theme);
  document.querySelectorAll(".theme-toggle button").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.theme === theme);
  });
}

document.addEventListener("DOMContentLoaded", applyStoredTheme);
