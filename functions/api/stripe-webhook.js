// POST /api/stripe-webhook: Stripe calls this when someone pays.
// It marks the pair as Sold in the Google Sheet, which then rebuilds the website.

async function verify(payload, header, secret) {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=")).map(([k, ...v]) => [k, v.join("=")]));
  const sigs = header.split(",").filter((p) => p.startsWith("v1=")).map((p) => p.slice(3));
  const t = Number(parts.t);
  if (!t || Math.abs(Date.now() / 1000 - t) > 300) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${t}.${payload}`));
  const hex = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return sigs.some((s) => s.length === hex.length && [...s].reduce((d, c, i) => d | (c.charCodeAt(0) ^ hex.charCodeAt(i)), 0) === 0);
}

export async function onRequestPost({ request, env }) {
  const payload = await request.text();
  if (!(await verify(payload, request.headers.get("stripe-signature"), env.STRIPE_WEBHOOK_SECRET))) {
    return new Response("Bad signature", { status: 400 });
  }
  const event = JSON.parse(payload);
  if (event.type !== "checkout.session.completed" && event.type !== "checkout.session.async_payment_succeeded") {
    return new Response("ignored");
  }
  const s = event.data.object;
  if (s.payment_status !== "paid") return new Response("not paid yet");

  const id = s.metadata?.boot_id;
  if (id && env.SHEET_API_URL && env.SHEET_API_SECRET) {
    const res = await fetch(env.SHEET_API_URL, {
      method: "POST",
      redirect: "follow",
      body: JSON.stringify({
        secret: env.SHEET_API_SECRET,
        action: "markSold",
        id,
        order: {
          session: s.id,
          amount: (s.amount_total || 0) / 100,
          email: s.customer_details?.email || "",
          name: s.customer_details?.name || "",
          phone: s.customer_details?.phone || "",
          instagram: (() => {
            const v = (s.custom_fields || []).find((f) => f.key === "instagram")?.text?.value || "";
            return v ? "@" + v.trim().replace(/^@+/, "").replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/\/.*$/, "") : "";
          })(),
          delivery: s.shipping_cost?.amount_total ? "Courier" : "Pickup",
          address: (() => {
            const a = (s.collected_information?.shipping_details || s.shipping_details)?.address || {};
            return [a.line1, a.line2, a.city, a.postal_code].filter(Boolean).join(", ");
          })(),
        },
      }),
    });
    if (!res.ok) return new Response("Sheet update failed", { status: 500 }); // Stripe will retry
  }
  return new Response("ok");
}
