let lineChart;

async function loadData() {
  try {
    const res = await fetch("mock-data.json");
    if (!res.ok) throw new Error("Status " + res.status);
    return await res.json();
  } catch (err) {
    console.error(err);
    return [];
  }
}

function drawLineChart(data) {
  if (lineChart) lineChart.destroy();

  lineChart = new Chart(document.getElementById("lineChart"), {
    type: "line",
    data: {
      labels: data.map(d => d.date),
      datasets: [{
        label: "Usage",
        data: data.map(d => d.value),
        borderColor: "#4f46e5",
        tension: 0.4,
        pointRadius: 0,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
    },
  });
}

async function init() {
  const data = await loadData();
  drawLineChart(data);
}

init();