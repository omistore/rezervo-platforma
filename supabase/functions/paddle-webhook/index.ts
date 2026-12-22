// Paddle e thërret këtë pas çdo pagese të suksesshme (edhe rinovimet mujore).
// Secrets: PADDLE_WEBHOOK_SECRET, PADDLE_PRICE_ID. Vendose me:  supabase functions deploy paddle-webhook --no-verify-jwt
// (--no-verify-jwt sepse Paddle s'ka çelës të Supabase; vërtetësia kontrollohet me nënshkrimin më poshtë.)
Deno.serve(async (req) => {
  const env = (k: string) => Deno.env.get(k)!;
  const raw = await req.text();
  const sig = req.headers.get("paddle-signature") ?? "";
  const parts = sig.split(";").map((p) => p.split("="));
  const ts = parts.find((p) => p[0] === "ts")?.[1];
  const hashes = parts.filter((p) => p[0] === "h1").map((p) => p[1]);
  if (!ts || Math.abs(Date.now() / 1000 - Number(ts)) > 300) return new Response("bad signature", { status: 401 });

  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(env("PADDLE_WEBHOOK_SECRET")), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(ts + ":" + raw));
  const hex = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
  if (!hashes.includes(hex)) return new Response("bad signature", { status: 401 });

  const event = JSON.parse(raw);
  const data = event.data;
  const paidForUs = data?.items?.some((i: { price?: { id?: string } }) => i.price?.id === env("PADDLE_PRICE_ID"));
  const slug = data?.custom_data?.slug;
  if (event.event_type !== "transaction.completed" || !paidForUs || !slug) return new Response("ignored");

  const service = env("SUPABASE_SERVICE_ROLE_KEY");
  const r = await fetch(env("SUPABASE_URL") + "/rest/v1/rpc/extend_subscription", {
    method: "POST",
    headers: { apikey: service, Authorization: "Bearer " + service, "Content-Type": "application/json" },
    body: JSON.stringify({ p_slug: slug, p_txn: data.id }),
  });
  // Nëse dështon, Paddle e provon prapë.
  return new Response(r.ok ? "ok" : "error", { status: r.ok ? 200 : 500 });
});
