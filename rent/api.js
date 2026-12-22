// Lidhja me Supabase për Rent a Car: api(emri, argumentet) thërret funksionet nga migration_rent.sql.
(function () {
  const C = window.CONFIG || {};
  window.rentApi = async function (fn, args) {
    if (!C.SUPABASE_URL || !C.SUPABASE_KEY) throw new Error("Rent a Car nuk është lidhur ende me databazën.");
    let r;
    try {
      r = await fetch(C.SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/rpc/" + fn, {
        method: "POST",
        headers: { apikey: C.SUPABASE_KEY, Authorization: "Bearer " + C.SUPABASE_KEY, "Content-Type": "application/json" },
        body: JSON.stringify(args || {})
      });
    } catch (e) { throw new Error("Gabim në lidhje. Provo përsëri."); }
    const j = await r.json().catch(() => null);
    if (!r.ok) throw new Error((j && j.message) || "Gabim në lidhje.");
    if (j && j.error) throw new Error(j.error);
    return j;
  };
})();
