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
    csv.toggleAttribute("aria-disabled", !!badRange);            // no download while the range is invalid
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
