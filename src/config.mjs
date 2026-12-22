// ─────────────────────────────────────────────────────────────
//  SD Boots: site settings. Edit the words here, push, done.
// ─────────────────────────────────────────────────────────────
export const site = {
  name: "SD Boots",
  soldCount: "300+",
  // Set SITE_URL in Cloudflare once you have a domain (e.g. https://sdboots.co.nz)
  url: (process.env.SITE_URL || "https://sdboots.co.nz").replace(/\/$/, ""),
  email: "sd.bootsnz@gmail.com",
  instagram: "https://www.instagram.com/sd.bootsnz/",
  instagramHandle: "@sd.bootsnz",
  owners: [
    { handle: "@dyls_w", url: "https://www.instagram.com/dyls_w/" },
    { handle: "@saveerraniga", url: "https://www.instagram.com/saveerraniga/" },
  ],
  termsUpdated: "21 December 2026", // change this when you edit the terms
  currency: "NZD",
  shippingFee: Number(process.env.SHIPPING_FEE_NZD || 10),
  description:
    "Pre-loved and new football boots in New Zealand. FG, SG and AG boots from Nike, adidas, Puma, Mizuno and more, honestly graded and ready to play.",
};

// About page copy. Plain paragraphs; keep it in your own voice.
export const about = {
  heading: "Boots for players, sorted by players.",
  // Plain text, except links written as <a href="...">...</a>
  paragraphs: [
    "SD Boots started at the start of 2024 with two footballers, a dream, and a love for football boots. We buy, assess, clean and resell football boots so players across New Zealand can own high quality boots without paying top-tier prices.",
    "Every pair is photographed as it is and given a fairly graded condition score out of 10. Whether that's an Elite, Pro, Academy, or Club model. All pairs are graded on wear, damages, and condition.",
    'We have sold over 300 pairs since starting our journey. Wanting to sell/trade a pair? We buy and trade too. Head over to our <a href="/trade/">Trade</a> page to make an enquiry.',
  ],
  points: [
    ["Honest grading", "Every pair gets a condition score out of 10 and real photos. No stock images."],
    ["NZ-wide delivery", "Tracked courier anywhere in NZ, or free pickup in Auckland."],
    ["Buy · Sell · Trade", "Looking to move a pair on? DM us on Instagram and we'll make an offer."],
  ],
};

export const SURFACES = {
  FG: { label: "Firm Ground", blurb: "Natural grass in normal conditions. The most common stud." },
  SG: { label: "Soft Ground", blurb: "Wet, muddy or long grass. Metal or mixed studs for extra grip." },
  AG: { label: "Artificial Grass", blurb: "Modern 3G/4G turf. Shorter, hollow studs that protect your joints." },
};
