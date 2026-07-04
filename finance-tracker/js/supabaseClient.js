// ============================================================
// Ledger — Supabase client bootstrap
// Requires: https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2 (loaded in HTML)
// Requires: config.js (loaded before this file)
// ============================================================

let supabaseClient = null;

function getSupabaseClient() {
  if (supabaseClient) return supabaseClient;

  if (
    !SUPABASE_CONFIG.url ||
    SUPABASE_CONFIG.url === "YOUR_SUPABASE_PROJECT_URL" ||
    !SUPABASE_CONFIG.anonKey ||
    SUPABASE_CONFIG.anonKey === "YOUR_SUPABASE_ANON_KEY"
  ) {
    showConfigWarning();
    return null;
  }

  supabaseClient = window.supabase.createClient(
    SUPABASE_CONFIG.url,
    SUPABASE_CONFIG.anonKey
  );
  return supabaseClient;
}

function showConfigWarning() {
  const banner = document.createElement("div");
  banner.className = "config-warning";
  banner.innerHTML = `
    <strong>Setup needed:</strong> open <code>js/config.js</code> and paste your
    Supabase Project URL + anon key. See <code>README.md</code> for the full setup steps.
  `;
  document.body.prepend(banner);
}
