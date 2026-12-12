// Supabase connection. This file holds only placeholders, so it is safe to commit.
// The real values live in two places, under the same names:
//   - online: GitHub repo > Settings > Secrets and variables > Actions
//     (the deploy workflow writes them in here)
//   - locally: the file .env (gitignored), used by "node dev-server.js"
// Both values are public by design once the site is live: every visitor's browser
// receives them. The team password is what keeps the board private.
// NEVER use the service_role key or an sb_secret_... key.
window.BOARD_CONFIG = {
  supabaseUrl: "__SUPABASE_URL__",
  supabaseAnonKey: "__SUPABASE_PUBLISHABLE_KEY__"
};
