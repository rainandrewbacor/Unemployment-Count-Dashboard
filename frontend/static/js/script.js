/* Dashboard: read the filters, call the /api endpoints, draw the KPIs and charts. */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const COLOR = { main: "#4f46e5", rolling: "#e69f00", gray: "#6b7280", Male: "#0072b2", Female: "#d55e00", "Both Sexes": "#4f46e5" };
const $ = (id) => document.getElementById(id);
const charts = {};

const num = (v, d = 1) => (v == null ? "–" : v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }));
const pct = (v) => (v == null ? "–" : (v > 0 ? "+" : "") + num(v, 2) + "%");
const label = (ym) => `${MONTHS[+ym.slice(5) - 1]} ${ym.slice(0, 4)}`;   // "2026-09" -> "Sep 2026"

async function get(path, params = {}) {
  const url = new URL("/api" + path, location.origin);
  for (const [k, v] of Object.entries(params)) if (v != null && v !== "") url.searchParams.set(k, v);
  const res = await fetch(url);
  if (res.status === 401) location.href = "/login";            // session ended
  const body = await res.json();
  if (!res.ok) throw new Error(body.error || "Request failed");
  return body;
}

function fill(select, options) {                                // options: [[value, text], ...]
  select.replaceChildren(...options.map(([v, t]) => new Option(t, v)));
}

function draw(id, config) {
  charts[id]?.destroy();
  config.options = { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: "bottom" } }, ...config.options };
  charts[id] = new Chart($(id), config);
}

const yAxis = { title: { display: true, text: "Thousand persons" } };
const line = (name, data, color, extra = {}) => ({ label: name, data, borderColor: color, backgroundColor: color, borderWidth: 2, tension: 0.25, pointRadius: 0, ...extra });

// ---------------------------------------------------------------- one function per dashboard section
function showKpis(k) {
  $("kpiLatest").textContent = num(k.latest.value);
  $("kpiLatestSub").textContent = label(k.latest.date);
  $("kpiAvg").textContent = num(k.avg12_mean);
  for (const [id, v] of [["kpiMom", k.mom_prcnt_chng], ["kpiYoy", k.yoy_prcnt_chng]]) {
    $(id).textContent = pct(v);
    $(id).className = "kpi-value " + (v > 0 ? "up" : v < 0 ? "down" : "");   // more unemployed = red
  }
  $("kpiPeak").textContent = num(k.max.value);
  $("kpiPeakSub").textContent = label(k.max.date);
}

function showTrend(t, smooth) {
  const sets = [line("Monthly value", t.values, COLOR.main)];
  if (smooth > 1) sets.push(line(`${smooth}-month average`, t.rolling, COLOR.rolling, { borderWidth: 3 }));
  if (t.trend) sets.push(line("Linear trend", t.trend, COLOR.gray, { borderDash: [6, 4], borderWidth: 1.5 }));
  $("trendNote").textContent = t.trend ? `Trend: ${t.trend_slope_per_month > 0 ? "+" : ""}${num(t.trend_slope_per_month, 2)} thousand per month` : "";
  draw("lineChart", { type: "line", data: { labels: t.dates.map(label), datasets: sets }, options: { scales: { y: yAxis } } });
}

function showAge(a) {
  draw("ageChart", {
    type: "bar",
    data: { labels: a.groups, datasets: [{ label: a.sex, data: a.values, backgroundColor: COLOR[a.sex] }] },
    options: { indexAxis: "y", plugins: { legend: { display: false } }, scales: { x: yAxis } },
  });
}

function showSex(s) {
  draw("sexChart", {
    type: "line",
    data: { labels: s.dates.map(label), datasets: ["Male", "Female"].map((x) => line(x, s.series[x], COLOR[x])) },
    options: { scales: { y: yAxis } },
  });
}

function showSeason(s) {
  const ok = !!s.seasonal_index;
  $("seasonNote").textContent = ok ? `Complete years: ${s.index_years_used.join(", ")}` : "Not enough complete years.";
  if (!ok) return charts.seasonalChart?.destroy();
  draw("seasonalChart", {
    data: {
      labels: s.months,
      datasets: [
        { type: "bar", label: "Seasonal index", data: s.seasonal_index, backgroundColor: COLOR.main },
        line("Average (100)", s.months.map(() => 100), COLOR.gray, { type: "line", borderDash: [6, 4] }),
      ],
    },
    options: { scales: { y: { title: { display: true, text: "Index (year average = 100)" }, min: Math.floor(Math.min(...s.seasonal_index) / 5) * 5 - 5 } } },
  });
}

function showAnnual(a) {
  draw("annualChart", {
    type: "bar",
    data: { labels: a.years, datasets: ["Both Sexes", "Male", "Female"].map((x) => ({ label: x, data: a.series[x], backgroundColor: COLOR[x] })) },
    options: { scales: { y: { ...yAxis, beginAtZero: true } } },
  });
}

// ---------------------------------------------------------------- refresh on every filter change
async function refresh() {
  const sex = $("sex").value, age_group = $("age").value, start = $("dateFrom").value, end = $("dateTo").value, smooth = $("smoothing").value;
  const [year, month] = $("month").value.split("-");
  $("errorBox").hidden = start <= end;
  $("errorBox").textContent = "“From” must not be after “To”.";
  if (start > end) return;

  $("downloadBtn").href = "/api/export.csv?" + new URLSearchParams({ sex, age_group, start, end });

  const jobs = [
    get("/kpis", { sex, age_group, start, end }).then(showKpis),
    get("/timeseries", { sex, age_group, start, end, smooth }).then((t) => showTrend(t, +smooth)),
    get("/age-breakdown", { sex, year, month }).then(showAge),
    get("/sex-comparison", { age_group, start, end }).then(showSex),
    get("/seasonality", { sex, age_group }).then(showSeason),
    get("/annual-average", { age_group }).then(showAnnual),
  ];
  const failed = (await Promise.allSettled(jobs)).find((r) => r.status === "rejected");
  if (failed) { $("errorBox").textContent = failed.reason.message; $("errorBox").hidden = false; }
}

async function init() {
  const meta = await get("/main");
  const months = [];
  let [y, m] = meta.date_min.split("-").map(Number);
  while (`${y}-${String(m).padStart(2, "0")}` <= meta.date_max) {
    months.push(`${y}-${String(m).padStart(2, "0")}`);
    if (++m > 12) { m = 1; y++; }
  }
  const options = months.map((m) => [m, label(m)]);

  fill($("sex"), meta.sexes.map((s) => [s, s]));
  fill($("age"), meta.age_group.map((a) => [a, a === "Total" ? "All ages" : a]));
  fill($("dateFrom"), options);
  fill($("dateTo"), options);
  fill($("month"), [...options].reverse());                       // newest first
  $("dateTo").value = meta.date_max;

  document.querySelectorAll("select").forEach((s) => s.addEventListener("change", refresh));
  refresh();
}

init();

function updateSubtitles(filters) {
  const sexText = filters.sex === "Both Sexes" ? "both sexes" : filters.sex.toLowerCase();
  const ageText = filters.ageGroup === "Total" ? "all ages" : filters.ageGroup;

  document.getElementById("ageSubtitle").textContent =
    `Unemployed persons in ${filters.monthLabel} · ${sexText}`;

  document.getElementById("sexSubtitle").textContent =
    `Unemployed persons per month · ${ageText}`;
}
