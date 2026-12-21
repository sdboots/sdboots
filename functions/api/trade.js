// POST /api/trade: a trade / sell / quote request from the Trade page.
// Checks the form, then hands it (with photos) to the Google Sheet script,
// which saves the photos to Drive, adds a row to "Trade-ins" and emails SD Boots.

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

const clean = (v, max) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);

export async function onRequestPost({ request, env }) {
  if (!env.SHEET_API_URL || !env.SHEET_API_SECRET) return json({ error: "Trade requests aren't switched on yet." }, 503);
  if (Number(request.headers.get("content-length") || 0) > 30 * 1024 * 1024) return json({ error: "Those photos are too big." }, 413);

  let b;
  try { b = await request.json(); } catch { return json({ error: "Couldn't read the form." }, 400); }
  if (b.website) return json({ ok: true, ref: "TR-0" }); // spam bot filled the hidden field

  const t = {
    request: ["Trade", "Sell", "Quote"].includes(b.request) ? b.request : "",
    wanted: clean(b.wanted, 200),
    boot: clean(b.boot, 100),
    surface: clean(b.surface, 20),
    size: clean(b.size, 8),
    condition: clean(b.condition, 60),
    notes: String(b.notes ?? "").trim().slice(0, 800),
    name: clean(b.name, 80),
    location: clean(b.location, 80),
    instagram: clean(b.instagram, 60).replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/[/?].*$/, "").replace(/^@*/, ""),
    phone: clean(b.phone, 20),
    email: clean(b.email, 120),
  };
  if (t.instagram) t.instagram = "@" + t.instagram;
  if (!t.request || !t.boot || !t.surface || !t.size || !t.condition || !t.name || !t.location)
    return json({ error: "Please fill in all the required fields." }, 400);
  if (!t.instagram && !t.phone && !t.email) return json({ error: "Add at least one way to contact you." }, 400);
  if (t.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t.email)) return json({ error: "That email doesn't look right." }, 400);

  const photos = (Array.isArray(b.photos) ? b.photos : []).slice(0, 8)
    .filter((p) => p && typeof p.data === "string" && /^image\//.test(p.type || "") && p.data.length < 9_000_000)
    .map((p) => ({ name: clean(p.name, 80) || "photo.jpg", type: p.type, data: p.data }));
  if (!photos.length) return json({ error: "Please add at least one photo." }, 400);

  const ref = "TR-" + new Date().toISOString().slice(2, 10).replace(/-/g, "") + "-" + Math.random().toString(36).slice(2, 6).toUpperCase();

  try {
    const res = await fetch(env.SHEET_API_URL, {
      method: "POST",
      redirect: "follow",
      body: JSON.stringify({ secret: env.SHEET_API_SECRET, action: "trade", trade: { ...t, ref }, photos }),
    });
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || "sheet error");
  } catch (e) {
    console.error("Trade submit failed", e.message);
    return json({ error: "Sorry, we couldn't send that just now." }, 502);
  }
  return json({ ok: true, ref });
}
