// Boot page: photo gallery + Buy now (Stripe Checkout)
(() => {
  const main = document.getElementById("pmain");
  const thumbs = [...document.querySelectorAll(".pthumbs button")];
  thumbs.forEach((t) => t.addEventListener("click", () => {
    main.scrollTo({ left: main.clientWidth * +t.dataset.i, behavior: "smooth" });
  }));
  if (main && thumbs.length) {
    main.addEventListener("scroll", () => {
      const i = Math.round(main.scrollLeft / main.clientWidth);
      thumbs.forEach((t, n) => t.setAttribute("aria-current", n === i));
    }, { passive: true });
  }

  const buy = document.getElementById("buy");
  if (!buy) return;
  const err = document.getElementById("buyErr");
  buy.addEventListener("click", async () => {
    const label = buy.textContent;
    buy.disabled = true; buy.textContent = "Opening secure checkout…"; err.hidden = true;
    try {
      const res = await fetch("/api/checkout", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: buy.dataset.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) throw new Error(data.error || "Checkout isn't available right now.");
      location.href = data.url;
    } catch (e) {
      err.textContent = e.message + " You can also DM us on Instagram to buy this pair.";
      err.hidden = false; buy.disabled = false; buy.textContent = label;
    }
  });
})();
