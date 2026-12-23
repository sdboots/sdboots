// Builds the whole SD Boots site into ./dist
import fs from "node:fs/promises";
import path from "node:path";
import { site, about, SURFACES } from "./config.mjs";
import { loadInventory } from "./inventory.mjs";
import { processBootImages, processHomeImages } from "./images.mjs";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const OUT = path.join(ROOT, "dist");

const esc = (s = "") => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = (n) => `$${Number(n).toLocaleString("en-NZ", { minimumFractionDigits: n % 1 ? 2 : 0 })}`;
const sizeNum = (s) => (typeof s === "number" ? s : parseFloat(s) || 999);
const PLACEHOLDER = "/img/placeholder.svg";
const V = Date.now().toString(36); // cache-buster: each build loads fresh CSS/JS

let LOGO = null;

const IG_ICON = `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M12 2.2c3.2 0 3.6 0 4.8.1 1.2.1 1.8.2 2.2.4.6.2 1 .5 1.4.9.4.4.7.8.9 1.4.2.4.4 1.1.4 2.2.1 1.3.1 1.6.1 4.8s0 3.6-.1 4.8c-.1 1.2-.2 1.8-.4 2.2-.2.6-.5 1-.9 1.4-.4.4-.8.7-1.4.9-.4.2-1.1.4-2.2.4-1.3.1-1.6.1-4.8.1s-3.6 0-4.8-.1c-1.2-.1-1.8-.2-2.2-.4-.6-.2-1-.5-1.4-.9-.4-.4-.7-.8-.9-1.4-.2-.4-.4-1.1-.4-2.2C2.2 15.6 2.2 15.2 2.2 12s0-3.6.1-4.8c.1-1.2.2-1.8.4-2.2.2-.6.5-1 .9-1.4.4-.4.8-.7 1.4-.9.4-.2 1.1-.4 2.2-.4C8.4 2.2 8.8 2.2 12 2.2zm0 1.8c-3.1 0-3.5 0-4.7.1-1.1.1-1.7.2-2.1.4-.5.2-.9.4-1.3.8-.4.4-.6.8-.8 1.3-.2.4-.3 1-.4 2.1C2.6 8.9 2.6 9.3 2.6 12s0 3.1.1 4.3c.1 1.1.2 1.7.4 2.1.2.5.4.9.8 1.3.4.4.8.6 1.3.8.4.2 1 .3 2.1.4 1.2.1 1.6.1 4.7.1s3.5 0 4.7-.1c1.1-.1 1.7-.2 2.1-.4.5-.2.9-.4 1.3-.8.4-.4.6-.8.8-1.3.2-.4.3-1 .4-2.1.1-1.2.1-1.6.1-4.3s0-3.1-.1-4.3c-.1-1.1-.2-1.7-.4-2.1-.2-.5-.4-.9-.8-1.3-.4-.4-.8-.6-1.3-.8-.4-.2-1-.3-2.1-.4C15.5 4 15.1 4 12 4zm0 3.1a4.9 4.9 0 110 9.8 4.9 4.9 0 010-9.8zm0 8.1a3.2 3.2 0 100-6.4 3.2 3.2 0 000 6.4zm5.1-8.3a1.1 1.1 0 11-2.3 0 1.1 1.1 0 012.3 0z"/></svg>`;

function layout({ title, description = site.description, pathname, body, image, jsonld, active, scripts = "" }) {
  const canonical = site.url + pathname;
  const fullTitle = title ? `${title} | ${site.name}` : `${site.name}: Football Boots NZ`;
  const og = image ? (image.startsWith("http") ? image : site.url + image) : site.url + "/img/og.jpg";
  const nav = [["/", "Home"], ["/shop/", "Shop"], ["/trade/", "Trade"], ["/about/", "About"]]
    .map(([h, l]) => `<a href="${h}"${active === l ? ' aria-current="page"' : ""}>${l}</a>`).join("");
  return `<!doctype html>
<html lang="en-NZ">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${canonical}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${site.name}">
<meta property="og:title" content="${esc(fullTitle)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${og}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#0c0c0c">
<link rel="icon" href="${LOGO ? "/img/favicon.png" : "/img/favicon.svg"}">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Anton&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/styles.css?v=${V}">
${jsonld ? `<script type="application/ld+json">${JSON.stringify(jsonld)}</script>` : ""}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="site-header">
  <div class="wrap header-inner">
    <a class="brand" href="/" aria-label="${site.name} home">${LOGO ? `<img src="${LOGO}" alt="" width="72" height="36">` : ""}<span>SD BOOTS</span></a>
    <nav class="nav" aria-label="Main">${nav}</nav>
    <a class="ig" href="${site.instagram}" target="_blank" rel="noopener" aria-label="Instagram">${IG_ICON}</a>
  </div>
</header>
<main id="main">${body}</main>
<footer class="site-footer">
  <div class="wrap footer-inner">
    <div><strong class="foot-brand">SD BOOTS</strong><p>Football boots, New Zealand · ${site.soldCount} boots sold</p></div>
    <div><h4>Shop</h4><a href="/shop/">All boots</a>${Object.keys(SURFACES).map((s) => `<a href="/shop/?surface=${s}">${s} boots</a>`).join("")}</div>
    <div><h4>Contact</h4><a href="${site.instagram}" target="_blank" rel="noopener">${site.instagramHandle}</a><a href="mailto:${site.email}">${site.email}</a><a href="/trade/">Trade or sell your boots</a><a href="/about/">About us</a><a href="/terms/">Terms &amp; refunds</a></div>
  </div>
  <p class="wrap legal">© ${new Date().getFullYear()} ${site.name} · New Zealand · Secure payments by Stripe</p>
</footer>
${scripts}
</body>
</html>`;
}

const surfaceBadges = (b) => b.surfaces.map((s) => `<span class="badge s-${s}">${s}</span>`).join("");

function card(b) {
  const img = b.photos[0]?.thumb || PLACEHOLDER;
  return `<a class="card${b.status === "sold" ? " is-sold" : ""}" href="/boots/${b.slug}/"
  data-size="${esc(b.size)}" data-surface="${b.surfaces.join(" ")}" data-brand="${esc(b.brand.toLowerCase())}"
  data-price="${b.price}" data-order="${b.rank}" data-status="${b.status}">
  <div class="card-img"><img src="${img}" alt="${esc(b.title)}, US ${esc(b.size)}" loading="lazy" width="640" height="640">
    ${b.status === "sold" ? '<span class="sold-tag">SOLD</span>' : ""}<div class="badges">${surfaceBadges(b)}</div></div>
  <div class="card-body">
    <h3>${esc(b.title)}</h3>
    <p class="meta">US ${esc(b.size)}${b.condition ? ` · ${esc(b.condition)}/10` : ""}${b.isNew ? " · New" : ""}</p>
    <p class="price">${b.status === "sold" ? "Sold" : money(b.price)}</p>
  </div>
</a>`;
}

function homePage(boots, homeImgs) {
  const avail = boots.filter((b) => b.status === "available");
  const hero = homeImgs[0];
  const sizes = [...new Set(avail.map((b) => b.size))].sort((a, b) => sizeNum(a) - sizeNum(b));
  const gallery = homeImgs.slice(1, 7);
  const body = `
<section class="hero${hero ? "" : " no-img"}">
  ${hero ? `<div class="hero-media"><img class="hero-bg" src="${hero}" alt="Football boots on the pitch" fetchpriority="high"></div>` : ""}
  <div class="wrap hero-inner">
    <div class="hero-copy">
      ${LOGO && !hero ? `<img class="hero-logo" src="${LOGO}" alt="SD Boots logo" width="520" height="260">` : ""}
      <h1>SD BOOTS</h1>
      <p class="hero-tag">Boots for players, sorted by players.</p>
      <p class="hero-sub">Honestly graded, ready to play.</p>
      <div class="hero-cta"><a class="btn btn-lime" href="/shop/">Shop boots</a><a class="btn btn-ghost" href="${site.instagram}" target="_blank" rel="noopener">${IG_ICON} Follow us</a></div>
    </div>
  </div>
</section>

<section class="wrap section">
  <div class="sec-head"><h2>Just landed</h2>
    <div class="sec-tools"><a href="/shop/">View all →</a>
      ${avail.length > 1 ? `<div class="arrows"><button type="button" class="arrow" data-dir="-1" aria-label="Previous pairs" aria-controls="landed">‹</button><button type="button" class="arrow" data-dir="1" aria-label="Next pairs" aria-controls="landed">›</button></div>` : ""}
    </div>
  </div>
  ${avail.length ? `<div class="slider" id="landed" tabindex="0" aria-label="Newest pairs">${avail.slice(0, 6).map(card).join("")}</div>` : `<p class="empty">New drops coming soon. Follow us on Instagram so you don't miss them.</p>`}
</section>

<section class="cta-band">
  <div class="wrap cta-inner">
    <div><h2>Selling or trading?</h2><p>Got boots you've outgrown or don't wear? Trade them toward a pair from our stock, sell them to us, or just get a free quote.</p></div>
    <a class="btn btn-lime" href="/trade/">Trade, sell or get a quote</a>
  </div>
</section>

<section class="wrap section">
  <div class="sec-head"><h2>Shop by surface</h2></div>
  <div class="surfaces">
    ${Object.entries(SURFACES).map(([k, v]) => `<a class="surface s-${k}" href="/shop/?surface=${k}"><span class="surface-code">${k}</span><strong>${v.label}</strong><span>${v.blurb}</span><em>${avail.filter((b) => b.surfaces.includes(k)).length} pair${avail.filter((b) => b.surfaces.includes(k)).length === 1 ? "" : "s"} →</em></a>`).join("")}
  </div>
</section>

${sizes.length ? `<section class="wrap section">
  <div class="sec-head"><h2>Shop by size (US)</h2></div>
  <div class="size-row">${sizes.map((s) => `<a class="chip" href="/shop/?size=${encodeURIComponent(s)}">${esc(s)}</a>`).join("")}</div>
</section>` : ""}

${gallery.length ? `<section class="wrap section"><div class="gallery">${gallery.map((g) => `<img src="${g}" alt="Boots from SD Boots" loading="lazy">`).join("")}</div></section>` : ""}`;
  return layout({
    pathname: "/", body, image: hero, scripts: `<script src="/assets/home.js?v=${V}" defer></script>`,
    jsonld: { "@context": "https://schema.org", "@type": "Store", name: site.name, url: site.url, email: site.email, sameAs: [site.instagram], address: { "@type": "PostalAddress", addressCountry: "NZ" } },
    active: "Home",
  });
}

function shopPage(boots) {
  const avail = boots.filter((b) => b.status === "available");
  const sizes = [...new Set(boots.map((b) => b.size).filter((s) => s !== ""))].sort((a, b) => sizeNum(a) - sizeNum(b));
  const brands = [...new Set(boots.map((b) => b.brand).filter(Boolean))].sort();
  const body = `
<section class="wrap page-head">
  <h1>Shop</h1>
  <p>${avail.length} pair${avail.length === 1 ? "" : "s"} available. Filter by size and surface to find yours.</p>
</section>
<section class="wrap shop">
  <button class="btn btn-dark filter-toggle" type="button" aria-expanded="false" aria-controls="filters">Filters <span class="fcount"></span></button>
  <aside class="filters" id="filters">
    <div class="fgroup"><h3>Surface</h3><div class="chips">${Object.entries(SURFACES).map(([k, v]) => `<button type="button" class="chip" data-filter="surface" data-value="${k}" aria-pressed="false" title="${v.label}">${k}<small>${v.label}</small></button>`).join("")}</div></div>
    <div class="fgroup"><h3>Size (US)</h3><div class="chips sizes">${sizes.map((s) => `<button type="button" class="chip" data-filter="size" data-value="${esc(s)}" aria-pressed="false">${esc(s)}</button>`).join("")}</div></div>
    <div class="fgroup"><h3>Brand</h3><select id="brand"><option value="">All brands</option>${brands.map((b) => `<option value="${esc(b.toLowerCase())}">${esc(b)}</option>`).join("")}</select></div>
    <div class="fgroup"><h3>Sort</h3><select id="sort"><option value="new">Newest</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option><option value="size">Size</option></select></div>
    <label class="toggle"><input type="checkbox" id="showSold"> Show sold pairs</label>
    <button type="button" class="link" id="clear">Clear all</button>
  </aside>
  <div class="results">
    <p class="count" aria-live="polite"></p>
    <div class="grid" id="grid">${boots.map(card).join("")}</div>
    <p class="empty" id="none" hidden>No boots match those filters right now. Try another size, or <a href="https://ig.me/m/sd.bootsnz" target="_blank" rel="noopener">DM us</a> and we'll keep an eye out.</p>
  </div>
</section>`;
  return layout({ title: "Shop football boots", description: `Shop ${avail.length} football boots in NZ. Filter by US size and FG, SG or AG studs.`, pathname: "/shop/", body, active: "Shop", scripts: `<script src="/assets/shop.js?v=${V}" defer></script>` });
}

function bootPage(b, boots) {
  const photos = b.photos.length ? b.photos : [{ full: PLACEHOLDER, thumb: PLACEHOLDER }];
  const sold = b.status === "sold";
  const related = boots.filter((x) => x !== b && x.status === "available" && (x.size === b.size || x.surfaces.some((s) => b.surfaces.includes(s)))).slice(0, 4);
  const rows = [
    ["Size", `US ${esc(b.size)}`],
    ["Surface", b.surfaces.map((s) => `${s} (${SURFACES[s].label})`).join(", ") || "-"],
    b.condition && ["Condition", `${esc(b.condition)}/10`],
    ["New or used", b.isNew ? "New" : "Used"],
    ["Item code", b.id],
  ].filter(Boolean);
  const body = `
<nav class="wrap crumbs" aria-label="Breadcrumb"><a href="/shop/">Shop</a> / <span>${esc(b.title)}</span></nav>
<section class="wrap product">
  <div class="pgallery">
    <div class="pmain" id="pmain">${photos.map((p, i) => `<img src="${p.full}" alt="${esc(b.title)}, photo ${i + 1}" ${i ? 'loading="lazy"' : 'fetchpriority="high"'}>`).join("")}</div>
    ${photos.length > 1 ? `<div class="pthumbs">${photos.map((p, i) => `<button type="button" data-i="${i}" aria-label="Photo ${i + 1}"${i ? "" : ' aria-current="true"'}><img src="${p.thumb}" alt="" loading="lazy"></button>`).join("")}</div>` : ""}
  </div>
  ${b.description ? `<div class="pdescription"><h2>Description</h2><p>${esc(b.description).replace(/\n/g, "<br>")}</p></div>` : ""}
  <div class="pinfo">
    <div class="badges">${surfaceBadges(b)}${sold ? '<span class="badge sold">SOLD</span>' : '<span class="badge avail">Available</span>'}</div>
    <h1>${esc(b.title)}</h1>
    <p class="pprice">${sold ? "Sold" : money(b.price)}</p>
    <dl class="specs">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>
    ${sold ? `<p class="notice">This pair has been sold. <a href="/shop/?size=${encodeURIComponent(b.size)}">See other US ${esc(b.size)} boots →</a></p>`
      : `<button class="btn btn-lime btn-buy" id="buy" data-id="${b.id}">Buy now · ${money(b.price)}</button>
    <p class="buy-err" id="buyErr" role="alert" hidden></p>
    <a class="btn btn-ghost-dark" href="https://ig.me/m/sd.bootsnz" target="_blank" rel="noopener">${IG_ICON} Ask a question on Instagram</a>
    <ul class="perks"><li>🚚 NZ-wide tracked courier ${money(site.shippingFee)}</li><li>📍 Or free pickup in Auckland (choose at checkout)</li><li>🔒 Secure card, Apple Pay & Google Pay via Stripe</li><li>↩️ Refund questions? DM us or email. See <a href="/terms/">terms &amp; refunds</a></li></ul>`}
  </div>
</section>
${related.length ? `<section class="wrap section"><div class="sec-head"><h2>You might also like</h2></div><div class="grid">${related.map(card).join("")}</div></section>` : ""}`;
  const jsonld = {
    "@context": "https://schema.org", "@type": "Product", name: b.title, sku: b.id, brand: b.brand ? { "@type": "Brand", name: b.brand } : undefined,
    image: b.photos.map((p) => site.url + p.full), description: b.description || `${b.title}, US size ${b.size}, ${b.surfaces.join("/")}${b.condition ? `, condition ${b.condition}/10` : ""}.`,
    offers: { "@type": "Offer", url: `${site.url}/boots/${b.slug}/`, priceCurrency: "NZD", price: b.price, itemCondition: b.isNew ? "https://schema.org/NewCondition" : "https://schema.org/UsedCondition", availability: sold ? "https://schema.org/SoldOut" : "https://schema.org/InStock" },
  };
  return layout({
    title: `${b.title} US ${b.size}${b.surfaces.length ? " " + b.surfaces.join("/") : ""}`,
    description: `${sold ? "Sold: " : money(b.price) + " · "}${b.title}, US ${b.size}${b.condition ? `, condition ${b.condition}/10` : ""}. ${b.isNew ? "New" : "Used"} football boots from SD Boots NZ.`,
    pathname: `/boots/${b.slug}/`, body, image: b.photos[0]?.full, jsonld, active: "Shop",
    scripts: `<script src="/assets/boot.js?v=${V}" defer></script>`,
  });
}

function aboutPage(homeImgs) {
  const img = homeImgs[1] || homeImgs[0];
  const body = `
<section class="wrap page-head"><h1>About us</h1></section>
<section class="wrap about">
  <div class="about-text">
    <h2>${esc(about.heading)}</h2>
    ${about.paragraphs.map((p) => `<p>${p}</p>`).join("")}
    <p class="owners">Run by ${site.owners.map((o) => `<a href="${o.url}" target="_blank" rel="noopener">${o.handle}</a>`).join(" &amp; ")}</p>
  </div>
  ${img ? `<img class="about-img" src="${img}" alt="SD Boots" loading="lazy">` : `<div class="about-stat"><span>${site.soldCount}</span>boots sold</div>`}
</section>
<section class="wrap section"><div class="points">${about.points.map(([h, t]) => `<div class="point"><h3>${esc(h)}</h3><p>${esc(t)}</p></div>`).join("")}</div></section>
<section class="wrap section"><div class="sec-head"><h2>Which studs do I need?</h2></div>
  <div class="surfaces">${Object.entries(SURFACES).map(([k, v]) => `<a class="surface s-${k}" href="/shop/?surface=${k}"><span class="surface-code">${k}</span><strong>${v.label}</strong><span>${v.blurb}</span></a>`).join("")}</div>
</section>
<section class="cta-band"><div class="wrap cta-inner"><div><h2>Questions?</h2><p>DM us on Instagram or email <a href="mailto:${site.email}">${site.email}</a>.</p></div><a class="btn btn-lime" href="/shop/">Shop boots</a></div></section>`;
  return layout({ title: "About", description: `About ${site.name}: football boots in New Zealand. ${site.soldCount} boots sold.`, pathname: "/about/", body, active: "About" });
}

function tradePage(boots) {
  const avail = boots.filter((b) => b.status === "available");
  const opt = (v, l) => `<option value="${esc(v)}">${esc(l)}</option>`;
  const body = `
<section class="wrap page-head">
  <h1>Trade</h1>
  <p>Trade your boots toward a pair from our stock, sell them to us, or just find out what they're worth. Fill this in and we'll get back to you.</p>
</section>
<section class="wrap trade">
<form id="tradeForm" novalidate>
  <fieldset class="tcard">
    <legend><span class="step">1</span> What would you like to do?</legend>
    <div class="choice">
      <label class="opt"><input type="radio" name="request" value="Trade" required><span><strong>Trade</strong><small>Swap your pair toward one of ours</small></span></label>
      <label class="opt"><input type="radio" name="request" value="Sell"><span><strong>Sell</strong><small>We buy your pair</small></span></label>
      <label class="opt"><input type="radio" name="request" value="Quote"><span><strong>Quote</strong><small>Just tell me what they're worth</small></span></label>
    </div>
    <div class="field" id="wantedWrap" hidden>
      <label for="wanted">Which pair of ours are you interested in?</label>
      <select id="wanted" name="wanted">
        <option value="">Not sure yet</option>
        ${avail.map((b) => opt(`${b.id} · ${b.title} · US ${b.size} · $${b.price}`, `${b.title} (US ${b.size}${b.surfaces.length ? " " + b.surfaces.join("/") : ""}) · $${b.price}`)).join("")}
      </select>
    </div>
  </fieldset>

  <fieldset class="tcard">
    <legend><span class="step">2</span> Your boots</legend>
    <div class="grid2">
      <div class="field full"><label for="boot">Brand &amp; model <em>*</em></label><input id="boot" name="boot" maxlength="100" placeholder="e.g. Nike Mercurial Superfly 9 Elite" required></div>
      <div class="field"><label for="surface">Surface <em>*</em></label>
        <select id="surface" name="surface" required><option value="">Choose…</option>${["FG", "SG", "AG", "FG/AG", "SG/FG", "Not sure"].map((x) => opt(x, x)).join("")}</select></div>
      <div class="field"><label for="size">Size (US) <em>*</em></label><input id="size" name="size" inputmode="decimal" maxlength="6" placeholder="e.g. 9.5" required></div>
      <div class="field full"><label for="condition">Condition <em>*</em></label>
        <select id="condition" name="condition" required><option value="">Choose…</option>
          ${opt("Brand new (unworn, tags/box)", "Brand new: unworn, with tags or box")}
          ${[10, 9, 8, 7, 6, 5, 4, 3].map((n) => opt(`${n}/10`, `${n}/10${n === 10 ? " · like new" : n >= 8 ? " · light wear" : n >= 6 ? " · used, plenty of life" : " · well used"}`)).join("")}
        </select></div>
      <div class="field full"><label for="notes">Anything else? <span class="muted">(optional)</span></label><textarea id="notes" name="notes" rows="3" maxlength="800" placeholder="Box included? Any damage, stud wear, glue or tears? How long have you had them?"></textarea></div>
    </div>
  </fieldset>

  <fieldset class="tcard">
    <legend><span class="step">3</span> Photos <em>*</em></legend>
    <p class="muted">Add clear photos: both sides, soles/studs, insides, and any wear or damage. Up to 8.</p>
    <label class="drop" id="drop" for="photos">
      <input type="file" id="photos" accept="image/*" multiple>
      <span class="drop-icon" aria-hidden="true">📷</span>
      <strong class="drop-desk">Drag photos here or click to choose files</strong>
      <strong class="drop-mob">Tap to add photos from your camera roll or camera</strong>
    </label>
    <div class="thumbs" id="thumbs"></div>
  </fieldset>

  <fieldset class="tcard">
    <legend><span class="step">4</span> Your details</legend>
    <div class="grid2">
      <div class="field"><label for="name">Name <em>*</em></label><input id="name" name="name" maxlength="80" autocomplete="name" required></div>
      <div class="field"><label for="location">Location <em>*</em></label><input id="location" name="location" maxlength="80" placeholder="Suburb / city" autocomplete="address-level2" required></div>
    </div>
    <p class="muted contact-note">How should we contact you? <strong>Fill in at least one</strong> of these:</p>
    <div class="grid3">
      <div class="field"><label for="instagram">Instagram username</label><input id="instagram" name="instagram" maxlength="40" placeholder="@yourname" autocapitalize="off" autocorrect="off"></div>
      <div class="field"><label for="phone">Phone</label><input id="phone" name="phone" type="tel" maxlength="20" autocomplete="tel"></div>
      <div class="field"><label for="email">Email</label><input id="email" name="email" type="email" maxlength="120" autocomplete="email"></div>
    </div>
    <input class="hp" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
  </fieldset>

  <p class="form-err" id="formErr" role="alert" hidden></p>
  <button class="btn btn-lime btn-submit" type="submit" id="tradeSubmit">Send to SD Boots</button>
  <p class="muted small">We'll reply on Instagram, by text or by email, usually within a day or two. Your details are only used to get back to you about these boots.</p>
</form>
<div class="tcard done" id="tradeDone" hidden>
  <h2>Sent! 🙌</h2>
  <p>Thanks. We've got your boots and photos. Your reference is <strong id="tradeRef"></strong>.</p>
  <p>We'll be in touch soon. In the meantime, <a href="/shop/">have a look at what's in stock</a>.</p>
</div>
</section>`;
  return layout({ title: "Trade, sell or get a quote", description: "Trade your football boots toward a pair from SD Boots, sell them to us, or get a free quote. NZ-wide.", pathname: "/trade/", body, active: "Trade", scripts: `<script src="/assets/trade.js?v=${V}" defer></script>` });
}

function termsPage() {
  const ig = `<a href="${site.instagram}" target="_blank" rel="noopener">${site.instagramHandle}</a>`;
  const mail = `<a href="mailto:${site.email}">${site.email}</a>`;
  const sections = [
    ["Refunds and returns", `
      <p><strong>All refund and return enquiries must be made by messaging us on Instagram (${ig}) or emailing us at ${mail}.</strong></p>
      <p>Please include your name, the item code of the pair (e.g. SD012, shown on the boot's page and in your receipt) and the reason for your enquiry. Photos help if there's an issue with the boots. We'll reply as soon as we can and work out the next steps with you.</p>
      <p>Refunds are paid back to the card or payment method used at checkout.</p>`],
    ["Condition of boots", `
      <p>Most of our boots are pre-owned. Each pair is listed with real photos and a condition score out of 10 so you can see exactly what you're buying. Normal signs of wear shown in the photos or description are not a fault.</p>`],
    ["Orders and payment", `
      <p>Prices are in New Zealand dollars. Payments are processed securely by Stripe; we never see or store your card details. Each listing is a single pair, so an order is confirmed once payment goes through. If a pair sells to someone else just before you pay, you won't be charged.</p>`],
    ["Delivery and pickup", `
      <p>We offer NZ-wide tracked courier (fee shown at checkout) or free pickup in Auckland. For pickup, we'll message or email you to arrange a time. Courier orders are usually sent within a few working days and you'll get tracking once they're on the way.</p>`],
    ["Your rights", `
      <p>Nothing in these terms limits your rights under the New Zealand Consumer Guarantees Act 1993 or the Fair Trading Act 1986.</p>`],
    ["Contact", `
      <p>Instagram: ${ig}<br>Email: ${mail}</p>`],
  ];
  const body = `
<section class="wrap page-head"><h1>Terms &amp; refunds</h1><p>Last updated ${site.termsUpdated}</p></section>
<section class="wrap terms">
  ${sections.map(([h, t]) => `<h2>${h}</h2>${t}`).join("")}
</section>`;
  return layout({ title: "Terms & refunds", description: `${site.name} terms of sale and refunds. All refund enquiries via Instagram ${site.instagramHandle} or ${site.email}.`, pathname: "/terms/", body });
}

function thanksPage() {
  const body = `<section class="wrap page-head center"><h1>Thank you! 🙌</h1>
<p>Your order is confirmed and a receipt is on its way to your email.</p>
<p>Any questions or refund enquiries: DM us on Instagram or email us (see our <a href="/terms/">terms &amp; refunds</a>).</p>
<p>If you chose <strong>pickup</strong>, we'll DM or email you to arrange a time. If you chose <strong>courier</strong>, we'll send tracking once it's shipped.</p>
<p><a class="btn btn-lime" href="/shop/">Keep shopping</a></p></section>`;
  return layout({ title: "Order confirmed", pathname: "/thanks/", body }).replace("<head>", '<head>\n<meta name="robots" content="noindex">');
}

function notFound() {
  return layout({ title: "Page not found", pathname: "/404", body: `<section class="wrap page-head center"><h1>Offside!</h1><p>That page doesn't exist, or the pair has moved on.</p><p><a class="btn btn-lime" href="/shop/">Back to the shop</a></p></section>` });
}

async function write(rel, content) {
  const file = path.join(OUT, rel);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, content);
}

async function exists(p) { try { await fs.access(p); return true; } catch { return false; } }

async function main() {
  const t0 = Date.now();
  await fs.rm(OUT, { recursive: true, force: true });
  await fs.mkdir(OUT, { recursive: true });
  await fs.cp(path.join(ROOT, "assets"), path.join(OUT, "assets"), { recursive: true, filter: (s) => !s.includes(`${path.sep}img`) });
  await fs.cp(path.join(ROOT, "static"), OUT, { recursive: true });

  // Logo: assets/img/logo.png (white logo, transparent background)
  if (await exists(path.join(ROOT, "assets/img/logo.png"))) {
    const sharp = (await import("sharp")).default;
    await sharp(path.join(ROOT, "assets/img/logo.png")).resize({ width: 520, withoutEnlargement: true }).png().toFile(path.join(OUT, "img/logo.png"));
    LOGO = "/img/logo.png";
  }

  const homeImgs = await processHomeImages(path.join(ROOT, "assets/img/home"), OUT);
  if (homeImgs[0] && !(await exists(path.join(ROOT, "static/img/og.jpg")))) {
    const sharp = (await import("sharp")).default;
    await sharp(path.join(OUT, homeImgs[0].slice(1))).resize(1200, 630, { fit: "cover" }).jpeg({ quality: 80 }).toFile(path.join(OUT, "img/og.jpg"));
  }

  const boots = await loadInventory();
  await processBootImages(boots, OUT);
  boots.forEach((b, i) => (b.rank = i));

  await write("index.html", homePage(boots, homeImgs));
  await write("shop/index.html", shopPage(boots));
  await write("about/index.html", aboutPage(homeImgs));
  await write("trade/index.html", tradePage(boots));
  await write("terms/index.html", termsPage());
  await write("thanks/index.html", thanksPage());
  await write("404.html", notFound());
  for (const b of boots) await write(`boots/${b.slug}/index.html`, bootPage(b, boots));

  // Used by the checkout function to look up price + availability (never trust the browser).
  await write("inventory.json", JSON.stringify(boots.map((b) => ({
    id: b.id, title: b.title, size: b.size, surfaces: b.surfaces, price: b.price, status: b.status,
    url: `/boots/${b.slug}/`, image: b.photos[0]?.full || null,
  }))));

  const urls = ["/", "/shop/", "/trade/", "/about/", "/terms/", ...boots.map((b) => `/boots/${b.slug}/`)];
  await write("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${site.url}${u}</loc></url>`).join("\n")}\n</urlset>\n`);
  await write("robots.txt", `User-agent: *\nDisallow: /thanks/\nDisallow: /api/\nSitemap: ${site.url}/sitemap.xml\n`);

  console.log(`✓ Built ${boots.length} boot pages (${boots.filter((b) => b.status === "available").length} available) in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}

main().catch((e) => { console.error("✗ Build failed:", e); process.exit(1); });
