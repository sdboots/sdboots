// Homepage "Just landed" slider: arrow buttons scroll one card at a time.
(() => {
  const track = document.getElementById("landed");
  if (!track) return;
  const arrows = [...document.querySelectorAll(".arrow[aria-controls=landed]")];
  const step = () => {
    const card = track.querySelector(".card");
    return card ? card.getBoundingClientRect().width + parseFloat(getComputedStyle(track).columnGap || 16) : track.clientWidth;
  };
  const update = () => {
    const max = track.scrollWidth - track.clientWidth - 2;
    arrows.forEach((b) => {
      b.disabled = b.dataset.dir < 0 ? track.scrollLeft <= 2 : track.scrollLeft >= max;
      b.hidden = max <= 0; // everything already fits: no arrows needed
    });
  };
  arrows.forEach((b) => b.addEventListener("click", () => track.scrollBy({ left: step() * Number(b.dataset.dir), behavior: "smooth" })));
  track.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") { e.preventDefault(); track.scrollBy({ left: step(), behavior: "smooth" }); }
    if (e.key === "ArrowLeft") { e.preventDefault(); track.scrollBy({ left: -step(), behavior: "smooth" }); }
  });
  track.addEventListener("scroll", update, { passive: true });
  addEventListener("resize", update);
  update();
})();
