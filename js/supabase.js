/* ============================================================
   supabase.js — single Supabase client + auth helpers
   Exposes: window.gtSupabase (client), window.gtAuth
   ============================================================ */

const SUPABASE_URL = "https://ugjivejpysdnxkcjyrde.supabase.co";
const SUPABASE_KEY = "sb_publishable_gbnjk0W8xKGsthBuAeygiA_sAx0pald";

const gtSupabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const gtAuth = {
  async getSession() {
    const { data, error } = await gtSupabase.auth.getSession();
    if (error) throw error;
    return data.session;
  },

  async signIn(email, password) {
    const { data, error } = await gtSupabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return data.session;
  },

  async signOut() {
    const { error } = await gtSupabase.auth.signOut();
    if (error) throw error;
  },

  onAuthStateChange(callback) {
    return gtSupabase.auth.onAuthStateChange(callback);
  }
};

window.gtSupabase = gtSupabase;
window.gtAuth = gtAuth;