// Downloads each boot's photos (Google Drive links or any image URL),
// resizes them to fast-loading WebP, and caches them between builds.
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import sharp from "sharp";

const CACHE = path.resolve("node_modules/.cache/sd-images");

export function driveId(url) {
  const m = url.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:[^#]*&)?id=|thumbnail\?(?:[^#]*&)?id=)([\w-]{20,})/) ||
            url.match(/[?&]id=([\w-]{20,})/);
  return m && /google\.com/.test(url) ? m[1] : null;
}

function sourceUrl(url) {
  const id = driveId(url);
  return id ? `https://drive.google.com/thumbnail?id=${id}&sz=w2000` : url;
}

async function fetchBuffer(url) {
  const cacheFile = path.join(CACHE, crypto.createHash("sha1").update(url).digest("hex"));
  try { return await fs.readFile(cacheFile); } catch {}
  const res = await fetch(sourceUrl(url), { redirect: "follow", headers: { "User-Agent": "Mozilla/5.0 SD-Boots-builder" } });
  const type = res.headers.get("content-type") || "";
  if (!res.ok || !type.startsWith("image/")) throw new Error(`${res.status} ${type || "no type"}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await fs.mkdir(CACHE, { recursive: true });
  await fs.writeFile(cacheFile, buf);
  return buf;
}

export async function processBootImages(boots, outDir) {
  const dir = path.join(outDir, "img", "boots");
  await fs.mkdir(dir, { recursive: true });
  const jobs = [];
  for (const b of boots) {
    b.photos = [];
    b.photoUrls.forEach((url, n) => jobs.push({ b, url, n }));
  }
  let ok = 0, failed = 0;
  const run = async ({ b, url, n }) => {
    try {
      const buf = await fetchBuffer(url);
      const base = `${b.id.toLowerCase()}-${n + 1}`;
      const img = sharp(buf).rotate();
      await img.clone().resize({ width: 1400, withoutEnlargement: true }).webp({ quality: 80 }).toFile(path.join(dir, `${base}.webp`));
      await img.clone().resize({ width: 640, height: 640, fit: "cover" }).webp({ quality: 74 }).toFile(path.join(dir, `${base}-t.webp`));
      b.photos[n] = { full: `/img/boots/${base}.webp`, thumb: `/img/boots/${base}-t.webp` };
      ok++;
    } catch (e) {
      failed++;
      console.warn(`! Photo ${n + 1} for ${b.id} skipped (${e.message}). Is it shared "Anyone with the link"?`);
    }
  };
  const queue = [...jobs];
  await Promise.all(Array.from({ length: 6 }, async () => { while (queue.length) await run(queue.shift()); }));
  boots.forEach((b) => (b.photos = b.photos.filter(Boolean)));
  console.log(`✓ Photos: ${ok} ready${failed ? `, ${failed} skipped` : ""}`);
}

// Homepage / brand photos that live in assets/img/home (committed to GitHub).
export async function processHomeImages(srcDir, outDir) {
  const out = path.join(outDir, "img", "home");
  await fs.mkdir(out, { recursive: true });
  let files = [];
  try { files = (await fs.readdir(srcDir)).filter((f) => /\.(jpe?g|png|webp|heic|avif)$/i.test(f)).sort(); } catch {}
  const list = [];
  for (const f of files) {
    const name = path.parse(f).name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    try {
      await sharp(path.join(srcDir, f)).rotate().resize({ width: 1800, withoutEnlargement: true }).webp({ quality: 80 }).toFile(path.join(out, `${name}.webp`));
      list.push(`/img/home/${name}.webp`);
    } catch (e) { console.warn(`! Home photo ${f} skipped (${e.message})`); }
  }
  return list;
}
