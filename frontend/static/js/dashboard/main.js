/* Wires the filter controls to the API and the chart renderers. */
(() => {
  const $ = (id) => document.getElementById(id);
  const state = { meta: null };

  const params = () => ({
    sex: $("f-sex").value, age_group: $("f-age").value,
    start: $("f-start").value, end: $("f-end").value,
    smooth: $("f-smooth").value,
  });

  function showError(msg) { const e = $("error"); e.textContent = msg || ""; e.hidden = !msg; }

  async function refresh() {
    const p = params();
    showError("");
    const csv = $("btn-csv");
    const badRange = p.start && p.end && p.start > p.end;
    csv.classList.toggle("is-disabled", !!badRange);            // no download while the range is invalid
    if (badRange) return showError("“From” must not be after “To”.");
    csv.href = Api.csvUrl({ sex: p.sex, age_group: p.age_group, start: p.start, end: p.end });
    const [year, month] = ($("f-age-month").value || "-").split("-");
    try {
      // independent requests run in parallel
      const [kpis, ts, age, sexCmp, season, annual] = await Promise.all([
        Api.get("kpis", { sex: p.sex, age_group: p.age_group, start: p.start, end: p.end }),
        Api.get("timeseries", p),
        Api.get("age-breakdown", { sex: p.sex, year, month }),
        Api.get("sex-comparison", { age_group: p.age_group, start: p.start, end: p.end }),
        Api.get("seasonality", { sex: p.sex, age_group: p.age_group }),
        Api.get("annual-average", { age_group: p.age_group }),
      ]);
      Charts.renderKpis(kpis);
      Charts.renderTrend(ts, +p.smooth);
      Charts.renderAge(age);
      Charts.renderSex(sexCmp);
      Charts.renderHeatmap(season);
      Charts.renderAnnual(annual);
    } catch (err) {
      showError(err.message);
    }
  }

  function fillSelect(el, items, selected) {
    el.innerHTML = items.map((x) => `<option ${x === selected ? "selected" : ""}>${x}</option>`).join("");
  }


  // Consistent month picker: avoids browser-specific native month-picker popups.
  function setupMonthPickers(min, max) {
    const monthNames = ["January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December"];
    const toIndex = (value) => { const [y, m] = value.split("-").map(Number); return y * 12 + m - 1; };
    const fromIndex = (index) => `${Math.floor(index / 12)}-${String(index % 12 + 1).padStart(2, "0")}`;

    document.querySelectorAll("[data-month-picker]").forEach((root) => {
      const input = root.querySelector(".month-value");
      const trigger = root.querySelector(".month-trigger");
      const popover = root.querySelector(".month-popover");
      input.min = min; input.max = max;
      let viewYear = Number((input.value || max).slice(0, 4));

      const close = () => { popover.hidden = true; trigger.classList.remove("open"); };
      const render = () => {
        const selected = input.value;
        const minIndex = toIndex(min), maxIndex = toIndex(max);
        const cells = monthNames.map((name, i) => {
          const value = `${viewYear}-${String(i + 1).padStart(2, "0")}`;
          const disabled = toIndex(value) < minIndex || toIndex(value) > maxIndex;
          return `<button type="button" class="month-option${value === selected ? " selected" : ""}" data-value="${value}" ${disabled ? "disabled" : ""}>${name.slice(0, 3)}</button>`;
        }).join("");
        popover.innerHTML = `<div class="month-picker-head"><button type="button" class="year-step" data-step="-1">‹</button><strong>${viewYear}</strong><button type="button" class="year-step" data-step="1">›</button></div><div class="month-options">${cells}</div>`;
      };
      const syncLabel = () => {
        if (!input.value) { trigger.textContent = "Choose month"; return; }
        const [year, month] = input.value.split("-").map(Number);
        trigger.textContent = `${monthNames[month - 1]} ${year}`;
      };
      trigger.addEventListener("click", () => {
        const opening = popover.hidden;
        document.querySelectorAll(".month-popover").forEach((el) => { el.hidden = true; el.parentElement.querySelector(".month-trigger").classList.remove("open"); });
        if (opening) {
          viewYear = Number((input.value || max).slice(0, 4));
          render(); popover.hidden = false; trigger.classList.add("open");
        }
      });
      popover.addEventListener("click", (event) => {
        const step = event.target.closest("[data-step]");
        if (step) { viewYear += Number(step.dataset.step); render(); return; }
        const choice = event.target.closest("[data-value]");
        if (choice && !choice.disabled) {
          input.value = choice.dataset.value;
          syncLabel(); close();
          input.dispatchEvent(new Event("change", { bubbles: true }));
        }
      });
      document.addEventListener("click", (event) => { if (!event.composedPath().includes(root)) close(); });
      trigger.addEventListener("keydown", (event) => { if (event.key === "Escape") close(); });
      syncLabel();
    });
  }

  function resetFilters() {
    const m = state.meta;
    $("f-sex").value = "Both Sexes"; $("f-age").value = "Total";
    $("f-start").value = m.date_min; $("f-end").value = m.date_max;
    $("f-age-month").value = m.date_max; $("f-smooth").value = "3";
  }

  async function init() {
    try {
      const m = state.meta = await Api.get("main");
      fillSelect($("f-sex"), m.sexes, "Both Sexes");
      fillSelect($("f-age"), m.age_group, "Total");
      for (const id of ["f-start", "f-end", "f-age-month"]) { $(id).min = m.date_min; $(id).max = m.date_max; }
      resetFilters();
      setupMonthPickers(m.date_min, m.date_max);

      $("subtitle").textContent = `Unemployed persons by sex and age group · ${Charts.monthLabel(m.date_min)} – ${Charts.monthLabel(m.date_max)} · unit: thousand persons`;
      const q = m.quality || {};
      const checks = q.checks || [];
      const badge = $("quality-badge");
      badge.textContent = !q.available ? "Data checks unavailable" : q.passed ? "Data checks passed" : "Data checks need attention";
      badge.classList.add(q.available && q.passed ? "ok" : "warn");
      if (checks.length) badge.title = checks.map((c) => `${c.status}: ${c.check}`).join("\n");
      $("footnote").textContent = checks.length
        ? `${checks.filter((c) => c.status === "PASS").length} of ${checks.length} data-quality checks passed · values in ${m.unit}`
        : `Values in ${m.unit}`;

      for (const id of ["f-sex", "f-age", "f-start", "f-end", "f-smooth", "f-age-month"])
        $(id).addEventListener("change", refresh);
      $("btn-reset").addEventListener("click", () => { resetFilters(); refresh(); });
      await refresh();
    } catch (err) {
      showError("Could not load the dashboard: " + err.message);
    }
  }
  init();
})();
