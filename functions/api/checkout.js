// POST /api/checkout  { id }  →  { url }  (Stripe Checkout page)
// Price and availability come from the server side, never from the browser.

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

async function liveStatus(env, id) {
  // Ask the Google Sheet directly (instant), so a pair sold a minute ago can't be bought twice.
  if (!env.SHEET_API_URL || !env.SHEET_API_SECRET) return null;
  try {
    const res = await fetch(env.SHEET_API_URL, {
      method: "POST",
      body: JSON.stringify({ secret: env.SHEET_API_SECRET, action: "status", id }),
      redirect: "follow",
    });
    const data = await res.json();
    return data && data.ok ? data : null;
  } catch { return null; }
}

export async function onRequestPost({ request, env }) {
  if (!env.STRIPE_SECRET_KEY) return json({ error: "Online checkout isn't switched on yet." }, 503);

  let id;
  try { ({ id } = await request.json()); } catch {}
  if (!id || !/^[A-Za-z0-9_-]{1,32}$/.test(id)) return json({ error: "Unknown item." }, 400);
  id = id.toUpperCase();

  const origin = new URL(request.url).origin;
  const inv = await (await fetch(`${origin}/inventory.json`, { cf: { cacheTtl: 0 } })).json();
  const boot = inv.find((b) => b.id === id);
  if (!boot) return json({ error: "That pair isn't listed any more." }, 404);

  const live = await liveStatus(env, id);
  const status = live?.status || boot.status;
  const price = live?.price || boot.price;
  if (status !== "available") return json({ error: "Sorry, this pair has just sold." }, 409);
  if (!(price > 0)) return json({ error: "This pair doesn't have a price yet." }, 400);

  const fee = Math.round(Number(env.SHIPPING_FEE_NZD || 10) * 100);
  const f = new URLSearchParams({
    mode: "payment",
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": "nzd",
    "line_items[0][price_data][unit_amount]": String(Math.round(price * 100)),
    "line_items[0][price_data][product_data][name]": `${boot.title} (US ${boot.size}${boot.surfaces.length ? " " + boot.surfaces.join("/") : ""})`,
    "line_items[0][price_data][product_data][metadata][boot_id]": id,
    "shipping_address_collection[allowed_countries][0]": "NZ",
    "shipping_options[0][shipping_rate_data][display_name]": "NZ tracked courier",
    "shipping_options[0][shipping_rate_data][type]": "fixed_amount",
    "shipping_options[0][shipping_rate_data][fixed_amount][amount]": String(fee),
    "shipping_options[0][shipping_rate_data][fixed_amount][currency]": "nzd",
    "shipping_options[1][shipping_rate_data][display_name]": "Free pickup in Auckland (we'll message you)",
    "shipping_options[1][shipping_rate_data][type]": "fixed_amount",
    "shipping_options[1][shipping_rate_data][fixed_amount][amount]": "0",
    "shipping_options[1][shipping_rate_data][fixed_amount][currency]": "nzd",
    "phone_number_collection[enabled]": "true",
    "custom_fields[0][key]": "instagram",
    "custom_fields[0][label][type]": "custom",
    "custom_fields[0][label][custom]": "Instagram username (optional)",
    "custom_fields[0][type]": "text",
    "custom_fields[0][optional]": "true",
    "custom_fields[0][text][maximum_length]": "40",
    "metadata[boot_id]": id,
    "payment_intent_data[metadata][boot_id]": id,
    success_url: `${origin}/thanks/?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}${boot.url}`,
    expires_at: String(Math.floor(Date.now() / 1000) + 30 * 60),
  });
  if (boot.image) f.set("line_items[0][price_data][product_data][images][0]", origin + boot.image);

  const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: f,
  });
  const session = await res.json();
  if (!res.ok) {
    console.error("Stripe error", session?.error?.message);
    return json({ error: "Couldn't start checkout." }, 502);
  }
  return json({ url: session.url });
}
