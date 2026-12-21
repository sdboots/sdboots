// Trade page: photo picker (drag & drop / camera roll), validation, and submit.
(() => {
  const form = document.getElementById("tradeForm");
  const input = document.getElementById("photos");
  const drop = document.getElementById("drop");
  const thumbs = document.getElementById("thumbs");
  const err = document.getElementById("formErr");
  const submit = document.getElementById("tradeSubmit");
  const wantedWrap = document.getElementById("wantedWrap");
  const MAX = 8;
  const photos = []; // { name, type, data (base64), url }

  // Show "which pair" only for trades
  form.querySelectorAll('input[name="request"]').forEach((r) =>
    r.addEventListener("change", () => (wantedWrap.hidden = form.request.value !== "Trade"))
  );

  // Shrink photos in the browser so uploads are quick on mobile data
  function shrink(file) {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        const dataUrl = c.toDataURL("image/jpeg", 0.82);
        resolve({ name: file.name.replace(/\.\w+$/, "") + ".jpg", type: "image/jpeg", data: dataUrl.split(",")[1], url: dataUrl });
        URL.revokeObjectURL(url);
      };
      img.onerror = () => {
        // Some formats (e.g. HEIC on desktop) can't be drawn: send the original if it's small enough
        URL.revokeObjectURL(url);
        if (file.size > 6 * 1024 * 1024) return resolve(null);
        const fr = new FileReader();
        fr.onload = () => resolve({ name: file.name, type: file.type || "image/heic", data: String(fr.result).split(",")[1], url: null });
        fr.onerror = () => resolve(null);
        fr.readAsDataURL(file);
      };
      img.src = url;
    });
  }

  function render() {
    thumbs.innerHTML = "";
    photos.forEach((p, i) => {
      const d = document.createElement("div");
      d.className = "thumb";
      d.innerHTML = p.url ? `<img src="${p.url}" alt="Photo ${i + 1}">` : `<span>${p.name}</span>`;
      const x = document.createElement("button");
      x.type = "button"; x.setAttribute("aria-label", `Remove photo ${i + 1}`); x.textContent = "×";
      x.onclick = () => { photos.splice(i, 1); render(); };
      d.appendChild(x);
      thumbs.appendChild(d);
    });
    drop.classList.toggle("has", photos.length > 0);
  }

  async function add(files) {
    const list = [...files].filter((f) => f.type.startsWith("image/") || /\.(heic|heif)$/i.test(f.name));
    for (const f of list) {
      if (photos.length >= MAX) { showErr(`You can add up to ${MAX} photos.`); break; }
      const p = await shrink(f);
      if (p) photos.push(p); else showErr(`Couldn't add ${f.name}. Try a JPG or PNG.`);
      render();
    }
  }

  input.addEventListener("change", () => { add(input.files); input.value = ""; });
  ["dragenter", "dragover"].forEach((e) => drop.addEventListener(e, (ev) => { ev.preventDefault(); drop.classList.add("over"); }));
  ["dragleave", "drop"].forEach((e) => drop.addEventListener(e, (ev) => { ev.preventDefault(); drop.classList.remove("over"); }));
  drop.addEventListener("drop", (ev) => add(ev.dataTransfer.files));

  function showErr(msg, el) {
    err.textContent = msg; err.hidden = false;
    if (el) { el.focus(); el.scrollIntoView({ behavior: "smooth", block: "center" }); }
  }

  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    err.hidden = true;
    const f = form.elements;
    if (!form.request.value) return showErr("Choose whether you'd like to trade, sell or get a quote.", f.request[0]);
    for (const k of ["boot", "surface", "size", "condition"]) if (!f[k].value.trim()) return showErr("Please fill in all the boot details.", f[k]);
    if (!photos.length) return showErr("Please add at least one photo of your boots.", drop);
    for (const k of ["name", "location"]) if (!f[k].value.trim()) return showErr("Please add your name and location.", f[k]);
    const ig = f.instagram.value.trim(), ph = f.phone.value.trim(), em = f.email.value.trim();
    if (!ig && !ph && !em) return showErr("Add at least one way to contact you: Instagram, phone or email.", f.instagram);
    if (em && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) return showErr("That email doesn't look right.", f.email);
    if (ph && !/^[+\d][\d\s()-]{5,}$/.test(ph)) return showErr("That phone number doesn't look right.", f.phone);

    submit.disabled = true; submit.textContent = "Sending…";
    try {
      const res = await fetch("/api/trade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          request: form.request.value, wanted: f.wanted.value, boot: f.boot.value, surface: f.surface.value,
          size: f.size.value, condition: f.condition.value, notes: f.notes.value, name: f.name.value,
          location: f.location.value, instagram: ig, phone: ph, email: em, website: f.website.value,
          photos: photos.map(({ name, type, data }) => ({ name, type, data })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || "Something went wrong.");
      document.getElementById("tradeRef").textContent = data.ref;
      form.hidden = true;
      const done = document.getElementById("tradeDone");
      done.hidden = false;
      done.scrollIntoView({ behavior: "smooth", block: "center" });
    } catch (e) {
      showErr(e.message + " Please try again, or DM us on Instagram @sd.bootsnz.");
      submit.disabled = false; submit.textContent = "Send to SD Boots";
    }
  });
})();
