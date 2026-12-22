// Dërgon me SMS (Twilio) kodin për fjalëkalim të ri. Çelësat vendosen si "secrets" në Supabase, kurrë në skedarë:
//   TWILIO_SID, TWILIO_TOKEN, TWILIO_FROM
// SUPABASE_URL dhe SUPABASE_SERVICE_ROLE_KEY i vendos vetë Supabase.
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const done = () => new Response("{}", { headers: { ...cors, "Content-Type": "application/json" } });
  const env = (k: string) => Deno.env.get(k)!;
  const key = env("SUPABASE_SERVICE_ROLE_KEY");
  const { p_phone } = await req.json().catch(() => ({}));
  if (typeof p_phone !== "string") return done();

  // Kthen rresht vetëm nëse numri gjendet dhe SMS-i s'është dërguar ende për këtë kod.
  const r = await fetch(env("SUPABASE_URL") + "/rest/v1/rpc/claim_reset_sms", {
    method: "POST",
    headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify({ p_phone }),
  });
  const row = r.ok ? await r.json() : null;
  if (row?.to) {
    const sms = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${env("TWILIO_SID")}/Messages.json`, {
      method: "POST",
      headers: { Authorization: "Basic " + btoa(env("TWILIO_SID") + ":" + env("TWILIO_TOKEN")) },
      body: new URLSearchParams({ To: "+" + row.to, From: env("TWILIO_FROM"), Body: "Rezervo Online: " + row.code }),
    });
    if (!sms.ok) console.error("SMS dështoi", sms.status, await sms.text());
  }
  return done(); // përgjigja e njëjtë gjithmonë
});
