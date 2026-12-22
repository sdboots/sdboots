// Loads stock from the Google Sheet (published as CSV) and tidies each row.
import fs from "node:fs/promises";

export function parseCSV(text) {
  const rows = [];
  let row = [], field = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') q = false;
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += c;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((v) => v.trim() !== ""));
}

const key = (h) => h.toLowerCase().replace(/[^a-z]/g, "");
const COLS = {
  id: ["id", "code", "sku"],
  status: ["status"],
  brand: ["brand"],
  model: ["model", "name", "boot"],
  surface: ["surface", "type", "studs"],
  size: ["sizeus", "size", "us"],
  condition: ["condition", "conditionout", "rating"],
  newused: ["newused", "newor", "state"],
  price: ["price", "pricenzd", "priceinzd"],
  description: ["description", "notes", "details"],
  photos: ["photos", "photo", "images", "photolinks"],
  date: ["dateadded", "date", "added"],
};

// Dates come from the sheet as dd/mm/yyyy (NZ style); older rows may be yyyy-mm-dd.
export function parseDate(s) {
  const m = String(s || "").trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (m) { const y = m[3].length === 2 ? 2000 + +m[3] : +m[3]; return Date.UTC(y, +m[2] - 1, +m[1]); }
  return Date.parse(s) || 0;
}

export const slugify = (s) =>
  s.toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-").replace(/-+/g, "-");

export async function loadInventory() {
  const { SHEET_API_URL, SHEET_API_SECRET } = process.env;
  // Preferred: read live from the Apps Script web app (no publish-to-web delay).
  const url = SHEET_API_URL && SHEET_API_SECRET
    ? `${SHEET_API_URL}?action=csv&secret=${encodeURIComponent(SHEET_API_SECRET)}`
    : process.env.SHEET_CSV_URL;
  let text;
  if (url) {
    const res = await fetch(url, { redirect: "follow" });
    if (!res.ok) throw new Error(`Could not read the Google Sheet (${res.status}). Is it published as CSV?`);
    text = await res.text();
    console.log("✓ Read stock from Google Sheet");
  } else {
    text = await fs.readFile(new URL("../data/sample.csv", import.meta.url), "utf8");
    console.log("! SHEET_CSV_URL not set: using data/sample.csv");
  }
  const [header, ...rows] = parseCSV(text);
  const idx = {};
  header.forEach((h, i) => {
    const k = key(h);
    for (const [name, aliases] of Object.entries(COLS)) {
      if (idx[name] === undefined && aliases.some((a) => k === a || k.startsWith(a))) idx[name] = i;
    }
  });
  const get = (r, n) => (idx[n] === undefined ? "" : (r[idx[n]] || "").trim());

  const seen = new Set();
  const boots = [];
  rows.forEach((r, i) => {
    const model = get(r, "model");
    if (!model) return;
    const id = (get(r, "id") || `SD${String(i + 1).padStart(3, "0")}`).toUpperCase().replace(/\s+/g, "");
    if (seen.has(id)) { console.warn(`! Duplicate ID ${id}, skipped a row`); return; }
    seen.add(id);

    const statusRaw = get(r, "status").toLowerCase();
    const status = statusRaw.startsWith("sold") ? "sold" : statusRaw.startsWith("hid") || statusRaw.startsWith("draft") ? "hidden" : "available";
    if (status === "hidden") return;

    const brand = get(r, "brand");
    const surfaces = [...new Set(
      get(r, "surface").toUpperCase().split(/[^A-Z]+/).filter((s) => ["FG", "SG", "AG"].includes(s))
    )];
    const sizeRaw = get(r, "size").replace(/^US\s*/i, "").replace(/\s*US$/i, "");
    const size = sizeRaw ? Number(sizeRaw) || sizeRaw : "";
    const condRaw = get(r, "condition").replace(/\s*\/\s*10\s*$/, "");
    const cond = /^\d+(\.\d+)?$/.test(condRaw) ? condRaw : "";
    const price = Number(get(r, "price").replace(/[^0-9.]/g, "")) || 0;
    const nu = get(r, "newused").toLowerCase();
    const title = [brand, model].filter(Boolean).join(" ").replace(new RegExp(`^${brand}\\s+${brand}\\b`, "i"), brand);
    const photos = get(r, "photos").split(/[\s,]+/).map((s) => s.trim()).filter((s) => /^https?:\/\//.test(s));

    boots.push({
      id, status, brand, model, title, surfaces, size,
      condition: cond, isNew: nu.startsWith("new") || nu.startsWith("bnib") || nu.startsWith("brand"),
      price, description: get(r, "description"), photoUrls: photos,
      date: get(r, "date"), order: i,
      slug: `${slugify(title)}-us${String(size).replace(".", "-")}-${id.toLowerCase()}`,
    });
  });
  // Newest first: by date if given, else lower rows = newer
  boots.sort((a, b) => parseDate(b.date) - parseDate(a.date) || b.order - a.order);
  return boots;
}
