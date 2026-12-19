# SD Boots website

**#1 Boots Reseller in NZ.** This repo holds the website. Stock is managed from a Google Sheet; the site rebuilds itself whenever the sheet changes.

```
Google Sheet (stock) ──► Apps Script ──deploy hook──► Cloudflare Pages builds from GitHub ──► website
        ▲                                                         │
        └────── marked SOLD ◄── /api/stripe-webhook ◄── Stripe ◄──┘ (customer pays)
```

## Day to day: adding and removing pairs

| I want to…                 | Do this in the Google Sheet (`Stock` tab)                                                                                     |
|----------------------------|--------------------------------------------------------------------------------------------------------------------------------|
| **Add a pair**             | Fill a new row: Brand, Model, Surface, Size (US), Condition, Price. ID, Status, and Date fill in by themselves.                  |
| **Add photos**             | Click the row → menu **SD Boots → Open photo folder**, then drop photos in (phone: Google Drive app → *SD Boots Photos* → the ID folder). First photo by name = cover. |
| **Mark sold (sold by DM)** | Set Status to **Sold**. Pairs sold through the website are marked Sold automatically and logged in `Orders`.               |
| **Hide a pair for now**    | Set Status to **Hidden**.                                                                                                       |
| **Change a price**         | Just edit it.                                                                                                                   |

Changes go live in about **5 minutes** on their own, or straight away with **SD Boots → Update website now**.

Column guide: Surface = `FG`, `SG`, `AG` or combos like `FG/AG`. Condition = a number out of 10 (e.g. `8.5`). Photos can also be any image links, one per line.

## Editing the site's words
- Tagline, email, About page text: `src/config.mjs`
- Homepage photos: put images in `assets/img/home/` (the first one, by name, is the big hero photo)
- Logo: `assets/img/logo.png`
- Styling: `assets/styles.css`

## How it's built
- `src/build.mjs` turns the sheet into static pages in `dist/` (Home, Shop, About, one page per boot, sitemap).
- `functions/api/checkout.js` starts a Stripe Checkout (price + availability are checked server-side).
- `functions/api/stripe-webhook.js` verifies Stripe's signature and marks the pair sold in the sheet.
- `apps-script/Code.gs` lives inside the Google Sheet (Extensions → Apps Script).

### Cloudflare Pages settings
- Build command: `npm run build`, output directory: `dist`
- Environment variables (Production):

| Name | Value |
|---|---|
| `SHEET_API_URL` | Apps Script Web app URL (ends in `/exec`) |
| `SHEET_API_SECRET` | From the sheet: SD Boots → Show website connection details |
| `STRIPE_SECRET_KEY` | Stripe → Developers → API keys (secret) |
| `STRIPE_WEBHOOK_SECRET` | Stripe → Webhooks → endpoint `https://<site>/api/stripe-webhook`, event `checkout.session.completed` |
| `SHIPPING_FEE_NZD` | e.g. `10` |
| `SITE_URL` | e.g. `https://sd-boots.pages.dev` (change when you get a domain) |

### Custom domain later
Cloudflare Pages → your project → Custom domains → add it. Then update `SITE_URL`, and submit `https://yourdomain/sitemap.xml` in Google Search Console.

### Run locally
`npm install && npm run build`. Without sheet settings it uses `data/sample.csv`.
