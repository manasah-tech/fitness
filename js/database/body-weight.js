/* ============================================================
   body-weight.js — Supabase data access for body weight entries
   Exposes: window.bodyWeightDb
   ============================================================ */

(function () {
  /**
   * Add a body weight entry. Single insert.
   * @returns {Promise<{id, weight, recorded_at}>}
   */
  async function addEntry(weight) {
    const { data, error } = await gtSupabase
      .from("body_weight_entries")
      .insert({ weight })
      .select("id, weight, recorded_at")
      .single();
    if (error) throw error;
    return data;
  }

  /**
   * Latest body weight entry, or null.
   */
  async function getLatest() {
    const { data, error } = await gtSupabase
      .from("body_weight_entries")
      .select("id, weight, recorded_at")
      .order("recorded_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    return data;
  }

  /**
   * Recent entries, newest first.
   * @param {number} [limit=30]
   */
  async function getRecentEntries(limit = 30) {
    const { data, error } = await gtSupabase
      .from("body_weight_entries")
      .select("id, weight, recorded_at")
      .order("recorded_at", { ascending: false })
      .limit(limit);
    if (error) throw error;
    return data || [];
  }

  /**
   * Chronological (oldest→newest) entries for charting.
   * @param {number} [limit=30]
   */
  async function getChartSeries(limit = 30) {
    const rows = await getRecentEntries(limit);
    return rows.slice().reverse();
  }

  window.bodyWeightDb = {
    addEntry,
    getLatest,
    getRecentEntries,
    getChartSeries
  };
})();