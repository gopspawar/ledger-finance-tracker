// ============================================================
// Ledger — auth.js
// Handles signup, login, and redirecting an already-logged-in user.
// ============================================================

function switchTab(tab) {
  document.getElementById("tabLogin").classList.toggle("active", tab === "login");
  document.getElementById("tabSignup").classList.toggle("active", tab === "signup");
  document.getElementById("loginForm").classList.toggle("hidden", tab !== "login");
  document.getElementById("signupForm").classList.toggle("hidden", tab !== "signup");
}

function setMsg(id, text, type) {
  const el = document.getElementById(id);
  el.textContent = text;
  el.className = "auth-msg " + (type || "");
}

async function handleSignup() {
  const client = getSupabaseClient();
  if (!client) return;

  const fullName = document.getElementById("signupName").value.trim();
  const email = document.getElementById("signupEmail").value.trim();
  const password = document.getElementById("signupPassword").value;

  if (!fullName || !email || password.length < 6) {
    setMsg("signupMsg", "Fill every field — password needs 6+ characters.", "error");
    return;
  }

  setMsg("signupMsg", "Creating your ledger…", "");

  const { data, error } = await client.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName } }
  });

  if (error) {
    setMsg("signupMsg", error.message, "error");
    return;
  }

  // Seed default categories for the new user (only works once a session exists,
  // e.g. if email confirmation is disabled in Supabase Auth settings)
  if (data.user) {
    try {
      await client.rpc("seed_default_categories", { uid: data.user.id });
    } catch (e) { /* non-fatal */ }
  }

  if (data.session) {
    window.location.href = "app.html";
  } else {
    setMsg("signupMsg", "Account created — check your email to confirm, then log in.", "success");
  }
}

async function handleLogin() {
  const client = getSupabaseClient();
  if (!client) return;

  const email = document.getElementById("loginEmail").value.trim();
  const password = document.getElementById("loginPassword").value;

  if (!email || !password) {
    setMsg("loginMsg", "Enter your email and password.", "error");
    return;
  }

  setMsg("loginMsg", "Opening your ledger…", "");

  const { data, error } = await client.auth.signInWithPassword({ email, password });

  if (error) {
    setMsg("loginMsg", error.message, "error");
    return;
  }

  window.location.href = "app.html";
}

async function redirectIfLoggedIn() {
  const client = getSupabaseClient();
  if (!client) return;
  const { data: { session } } = await client.auth.getSession();
  if (session) window.location.href = "app.html";
}

document.addEventListener("DOMContentLoaded", redirectIfLoggedIn);
