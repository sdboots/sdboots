// Shop filters: size, surface, brand, sort, show sold. Filters are kept in the URL so they can be shared.
(() => {
  const grid = document.getElementById("grid");
  const cards = [...grid.children];
  const chips = [...document.querySelectorAll(".filters .chip")];
  const brand = document.getElementById("brand");
  const sort = document.getElementById("sort");
  const showSold = document.getElementById("showSold");
  const count = document.querySelector(".count");
  const none = document.getElementById("none");
  const toggle = document.querySelector(".filter-toggle");
  const panel = document.getElementById("filters");
  const fcount = document.querySelector(".fcount");

  const params = new URLSearchParams(location.search);
  const read = (k) => (params.get(k) || "").split(",").filter(Boolean);
  const state = { size: new Set(read("size")), surface: new Set(read("surface").map((s) => s.toUpperCase())) };
  brand.value = params.get("brand") || "";
  sort.value = params.get("sort") || "new";
  showSold.checked = params.get("sold") === "1";

  function apply() {
    chips.forEach((c) => c.setAttribute("aria-pressed", state[c.dataset.filter].has(c.dataset.value)));
    let shown = 0;
    for (const c of cards) {
      const ok =
        (showSold.checked || c.dataset.status !== "sold") &&
        (!state.size.size || state.size.has(c.dataset.size)) &&
        (!state.surface.size || c.dataset.surface.split(" ").some((s) => state.surface.has(s))) &&
        (!brand.value || c.dataset.brand === brand.value);
      c.hidden = !ok;
      if (ok) shown++;
    }
    const key = { new: (c) => +c.dataset.order, low: (c) => +c.dataset.price, high: (c) => -c.dataset.price, size: (c) => parseFloat(c.dataset.size) || 99 }[sort.value];
    cards.slice().sort((a, b) => (a.dataset.status === "sold") - (b.dataset.status === "sold") || key(a) - key(b)).forEach((c) => grid.appendChild(c));
    count.textContent = `${shown} pair${shown === 1 ? "" : "s"}`;
    none.hidden = shown > 0;
    const active = state.size.size + state.surface.size + (brand.value ? 1 : 0);
    fcount.textContent = active ? `(${active})` : "";

    const p = new URLSearchParams();
    if (state.size.size) p.set("size", [...state.size].join(","));
    if (state.surface.size) p.set("surface", [...state.surface].join(","));
    if (brand.value) p.set("brand", brand.value);
    if (sort.value !== "new") p.set("sort", sort.value);
    if (showSold.checked) p.set("sold", "1");
    history.replaceState(null, "", p.toString() ? `?${p}` : location.pathname);
  }

  chips.forEach((c) => c.addEventListener("click", () => {
    const set = state[c.dataset.filter];
    set.has(c.dataset.value) ? set.delete(c.dataset.value) : set.add(c.dataset.value);
    apply();
  }));
  [brand, sort, showSold].forEach((el) => el.addEventListener("change", apply));
  document.getElementById("clear").addEventListener("click", () => {
    state.size.clear(); state.surface.clear(); brand.value = ""; sort.value = "new"; showSold.checked = false; apply();
  });
  toggle.addEventListener("click", () => {
    const open = panel.classList.toggle("open");
    toggle.setAttribute("aria-expanded", open);
  });
  apply();
})();
