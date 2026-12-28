// Watch-along: send a rating, show the club's score. Plain JS, no framework.
(function () {
  const voterKey = "bfc-voter";
  let voter = localStorage.getItem(voterKey);
  if (!voter) {
    voter = (crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join(""));
    localStorage.setItem(voterKey, voter);
  }

  // ── Club scores ──
  const boxes = [...document.querySelectorAll("[data-club-score]")];
  const byDirector = {};
  boxes.forEach((b) => (byDirector[b.dataset.director] = b.dataset.api));
  Object.entries(byDirector).forEach(([director, api]) => {
    fetch(`${api}/scores?director=${encodeURIComponent(director)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        boxes.filter((b) => b.dataset.director === director).forEach((b) => {
          const f = data.films.find((x) => x.film === b.dataset.film);
          if (!f) return;
          const total = Math.round((f.a + f.e + f.r) * 10) / 10;
          b.querySelector("[data-total]").textContent = `${total} / 15`;
          b.querySelector("[data-a]").textContent = `A ${f.a}`;
          b.querySelector("[data-e]").textContent = `E ${f.e}`;
          b.querySelector("[data-r]").textContent = `R ${f.r}`;
          b.querySelector("[data-count]").textContent = `from ${f.count} rating${f.count === 1 ? "" : "s"}`;
          b.hidden = false;
        });
      })
      .catch(() => {});
  });

  // ── The form ──
  document.querySelectorAll("[data-watch-along]").forEach((form) => {
    const status = form.querySelector(".wa-status");
    const email = form.querySelector('[name="email"]');
    const dispatch = form.querySelector('[name="dispatch"]');
    const btn = form.querySelector(".wa-btn");
    email.addEventListener("input", () => {
      dispatch.disabled = !email.value.trim();
      if (dispatch.disabled) dispatch.checked = false;
    });
    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const fd = new FormData(form);
      const pick = (k) => Number(fd.get(k));
      if (![pick("a"), pick("e"), pick("r")].every((n) => n >= 1 && n <= 5)) {
        status.textContent = "Pick a score from 1 to 5 for each of the three.";
        return;
      }
      const token = fd.get("cf-turnstile-response");
      if (!token) { status.textContent = "One moment: the bot check is still loading."; return; }
      btn.disabled = true;
      status.textContent = "Sending…";
      try {
        const r = await fetch(`${form.dataset.api}/rate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            director: form.dataset.director, film: fd.get("film"),
            a: pick("a"), e: pick("e"), r: pick("r"),
            comment: fd.get("comment") || "", email: fd.get("email") || "",
            dispatch: !!fd.get("dispatch"), voter, token,
          }),
        });
        const out = await r.json().catch(() => ({}));
        if (r.ok) {
          status.textContent = out.dispatch
            ? "Got it, thank you. Kit will email you to confirm the Dispatch."
            : "Got it, thank you. Rate it again any time to change your score.";
          form.classList.add("wa-done");
        } else {
          status.textContent = out.error || "That didn't go through. Please try again.";
        }
      } catch {
        status.textContent = "That didn't go through. Please try again.";
      } finally {
        btn.disabled = false;
        if (window.turnstile) window.turnstile.reset();
      }
    });
  });
})();
