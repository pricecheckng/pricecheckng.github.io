// These two values are public by design and safe to publish on GitHub.
// Never put a secret key or service_role key in this file.
export const SUPABASE_URL = "https://lbkpdepqymfjgmoouafv.supabase.co";
export const SUPABASE_KEY = "sb_publishable_Ie4cYhH6WAuWzjG4Vb1qrA_O78ovUqJ";
// Cloudflare Turnstile "are you human" check for email sign-in. Public by design (the secret key lives only in Supabase).
// Leave empty until the Turnstile switch is turned on in Supabase, otherwise the site works exactly as before.
export const TURNSTILE_SITE_KEY = "0x4AAAAAAGYIidwoCfug5t59";
