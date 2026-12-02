/* All rendering code. Each render* function takes API data and draws; no fetching here. */
const Charts = (() => {
  const instances = {};
  // design tokens are scoped to .dash (not :root) so they never leak into the rest of the site
  const root = document.querySelector(".dash") || document.documentElement;
  const css = (name) => getComputedStyle(root).getPropertyValue(name).trim();

  // values are "thousand persons"
  const fmt = (v) => v == null ? "–" :
    v.toLocaleString(undefined, { maximumFractionDigits: v < 100 ? 1 : 0 }) + "K";
  const fmtPct = (v) => v == null ? "–" : (v > 0 ? "+" : "") + v.toFixed(1) + "%";
  const monthLabel = (ym) => {                       // "2026-09" -> "Sep 2026"
    const [y, m] = ym.split("-");
    return new Date(+y, +m - 1, 1).toLocaleString("en", { month: "short", year: "numeric" });
  };
  const shortAge = (a) => a === "65 Years Old and Over" ? "65+" : a.replace(" Years Old", "").replace(" - ", "–");

  function baseOptions() {
    const grid = css("--grid"), tick = css("--text-2");
    Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
    Chart.defaults.color = tick;
    return {
      responsive: true, maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: { position: "bottom", labels: { usePointStyle: true, boxWidth: 8, color: tick } },
        tooltip: { backgroundColor: css("--text"), titleColor: css("--bg"), bodyColor: css("--bg"), padding: 10 },
      },
      scales: {
        x: { grid: { display: false }, border: { color: grid }, ticks: { color: tick, maxRotation: 0, autoSkipPadding: 24 } },
        y: { grid: { color: grid }, border: { display: false }, ticks: { color: tick, callback: (v) => fmt(v) }, beginAtZero: true },
      },
    };
  }

  function draw(id, config) {
    if (instances[id]) instances[id].destroy();
    instances[id] = new Chart(document.getElementById(id), config);
  }

  // ---------------------------------------------------------------- KPIs
  function renderKpis(k) {
    const delta = (label, pct) => {
      if (pct == null) return `<div class="delta">${label}: –</div>`;
      const cls = pct > 0 ? "up" : pct < 0 ? "down" : "";
      const arrow = pct > 0 ? "▲" : pct < 0 ? "▼" : "■";
      return `<div class="delta ${cls}">${arrow} ${fmtPct(pct)} ${label}</div>`;
    };
    const card = (label, value, extra) =>
      `<div class="kpi"><div class="label">${label}</div><div class="value">${value}</div>${extra}</div>`;
    document.getElementById("kpis").innerHTML = [
      card(`Latest (${monthLabel(k.latest.date)})`, fmt(k.latest.value), delta("vs prev. month", k.mom_prcnt_chng) + delta("vs last year", k.yoy_prcnt_chng)),
      card("12-month average", fmt(k.avg12_mean), `<div class="delta">last 12 months</div>`),
      card("Peak in range", fmt(k.max.value), `<div class="delta">${monthLabel(k.max.date)}</div>`),
      card("Lowest in range", fmt(k.min.value), `<div class="delta">${monthLabel(k.min.date)}</div>`),
    ].join("");
  }

  // ---------------------------------------------------------------- Trend
  function renderTrend(d, smooth) {
    const s1 = css("--series-1"), ink = css("--text-2"), surface = css("--surface");
    const anomalies = d.anomalies || [];                 // optional: only if the API provides them
    const anomalyDates = new Set(anomalies.map((a) => a.date));
    const datasets = [{
      label: `${d.sex} · ${d.age_group}`, data: d.values, borderColor: s1, backgroundColor: s1,
      borderWidth: 2, tension: 0,
      pointRadius: d.dates.map((x) => anomalyDates.has(x) ? 6 : 0),        // flagged months get a marker
      pointBackgroundColor: s1, pointBorderColor: surface, pointBorderWidth: 2, pointHoverRadius: 6,
    }];
    if (smooth > 1) datasets.push({
      label: `${smooth}-month average`, data: d.rolling, borderColor: ink, backgroundColor: ink,
      borderWidth: 2, pointRadius: 0, tension: 0,
    });
    datasets.push({
      label: "Linear trend", data: d.trend, borderColor: css("--text-3"), backgroundColor: css("--text-3"),
      borderWidth: 1.5, borderDash: [6, 5], pointRadius: 0,
    });

    const opts = baseOptions();
    opts.plugins.tooltip.callbacks = {
      title: (items) => monthLabel(d.dates[items[0].dataIndex]),
      label: (c) => `${c.dataset.label}: ${fmt(c.parsed.y)}`,
      afterBody: (items) => anomalyDates.has(d.dates[items[0].dataIndex]) ? ["⚑ Unusual YoY change (|z| ≥ 2)"] : [],
    };
    opts.scales.x.ticks.callback = function (v) { return monthLabel(d.dates[v]); };
    draw("c-trend", { type: "line", data: { labels: d.dates, datasets }, options: opts });

    const slope = d.trend_slope_per_month;
    document.getElementById("trend-note").textContent = slope == null ? "" :
      `Trend: ${slope > 0 ? "+" : ""}${slope.toFixed(1)}K per month` + (anomalies.length ? ` · ${anomalies.length} flagged month(s) ⚑` : "");
  }

  // ---------------------------------------------------------------- Age
  function renderAge(d) {
    const opts = baseOptions();
    opts.indexAxis = "y";
    opts.interaction = { mode: "nearest", intersect: true };
    opts.plugins.legend.display = false;                 // single series: title names it
    delete opts.scales.y.beginAtZero;
    opts.scales = {
      x: { grid: { color: css("--grid") }, border: { display: false }, beginAtZero: true, ticks: { callback: (v) => fmt(v) } },
      y: { grid: { display: false }, border: { color: css("--grid") } },
    };
    opts.plugins.tooltip.callbacks = {
      title: (i) => `${d.groups[i[0].dataIndex]} (${monthLabel(d.period)})`,
      label: (c) => `${fmt(c.parsed.x)} · ${d.share_prcnt[c.dataIndex].toFixed(1)}% of total`,
    };
    draw("c-age", {
      type: "bar",
      data: { labels: d.groups.map(shortAge), datasets: [{ label: d.sex, data: d.values,
        backgroundColor: css("--series-1"), borderRadius: 4, maxBarThickness: 26 }] },
      options: opts,
    });
  }

  // ---------------------------------------------------------------- Male vs Female
  function renderSex(d) {
    const colors = { Male: css("--series-1"), Female: css("--series-2") };
    const opts = baseOptions();
    opts.scales.x.ticks.callback = function (v) { return monthLabel(d.dates[v]); };
    opts.plugins.tooltip.callbacks = {
      title: (items) => monthLabel(d.dates[items[0].dataIndex]),
      label: (c) => `${c.dataset.label}: ${fmt(c.parsed.y)}`,
      afterBody: (items) => [`Male share: ${d.male_prcnt[items[0].dataIndex].toFixed(1)}%`],
    };
    draw("c-sex", {
      type: "line",
      data: { labels: d.dates, datasets: Object.entries(d.series).map(([k, v]) => ({
        label: k, data: v, borderColor: colors[k], backgroundColor: colors[k],
        borderWidth: 2, pointRadius: 0, pointHoverRadius: 5, tension: 0 })) },
      options: opts,
    });
  }

  // ---------------------------------------------------------------- Annual
  function renderAnnual(d) {
    const colors = { Male: css("--series-1"), Female: css("--series-2") };
    const opts = baseOptions();
    opts.plugins.tooltip.callbacks = { label: (c) => `${c.dataset.label}: ${fmt(c.parsed.y)}` };
    draw("c-annual", {
      type: "bar",
      data: { labels: d.years, datasets: ["Male", "Female"].map((k) => ({
        label: k, data: d.series[k], backgroundColor: colors[k], borderRadius: 4,
        borderColor: css("--surface"), borderWidth: 2, maxBarThickness: 36 })) },
      options: opts,
    });
  }

  // ---------------------------------------------------------------- Heatmap
  function renderHeatmap(d) {
    const el = document.getElementById("heatmap"), tip = document.getElementById("tip");
    const flat = d.matrix.flat().filter((v) => v != null);
    const lo = Math.min(...flat), hi = Math.max(...flat);
    el.style.gridTemplateColumns = `44px repeat(${d.years.length}, minmax(0,1fr))`;
    let html = `<div></div>` + d.years.map((y) => `<div class="h">${y}</div>`).join("");
    d.months.forEach((m, i) => {
      html += `<div class="r">${m}</div>`;
      d.years.forEach((y, j) => {
        const v = d.matrix[i][j];
        if (v == null) { html += `<div class="c na">–</div>`; return; }
        const t = hi === lo ? 0.5 : (v - lo) / (hi - lo);
        const pct = Math.round(8 + t * 82);                     // single-hue ramp, light -> dark
        const txt = t > 0.55 ? "#fff" : "var(--text)";
        html += `<div class="c" style="background:color-mix(in srgb, var(--series-1) ${pct}%, var(--surface));color:${txt}"
                  data-tip="${m} ${y}: ${fmt(v)}">${Math.round(v).toLocaleString()}</div>`;
      });
    });
    el.innerHTML = html;
    el.onmousemove = (e) => {
      const t = e.target.dataset && e.target.dataset.tip;
      tip.hidden = !t;
      if (t) { tip.textContent = t; tip.style.left = e.clientX + 12 + "px"; tip.style.top = e.clientY + 12 + "px"; }
    };
    el.onmouseleave = () => { tip.hidden = true; };
  }

  return { renderKpis, renderTrend, renderAge, renderSex, renderAnnual, renderHeatmap, fmt, monthLabel };
})();
