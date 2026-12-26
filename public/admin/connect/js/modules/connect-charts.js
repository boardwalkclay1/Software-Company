// GO TIME CONNECT - SIMPLE CSS BAR CHARTS

function clear(containerId) {
  const container = document.getElementById(containerId);
  container.replaceChildren();
  return container;
}

function renderBars(containerId, items, labelKey, valueKey) {
  const container = clear(containerId);

  if (!items.length) {
    container.textContent = "No chart data available.";
    return;
  }

  const max = Math.max(
    1,
    ...items.map(item => Number(item[valueKey] || 0))
  );

  const chart = document.createElement("div");
  chart.className = "connect-bar-chart";

  items.forEach(item => {
    const row = document.createElement("div");
    row.className = "connect-bar-row";

    const label = document.createElement("span");
    label.className = "connect-bar-label";
    label.textContent = String(item[labelKey] || "");

    const track = document.createElement("div");
    track.className = "connect-bar-track";

    const fill = document.createElement("div");
    fill.className = "connect-bar-fill";
    fill.style.width =
      `${Math.max(0, Number(item[valueKey] || 0)) / max * 100}%`;

    const value = document.createElement("strong");
    value.className = "connect-bar-value";
    value.textContent = String(item[valueKey] ?? 0);

    track.append(fill);
    row.append(label, track, value);
    chart.append(row);
  });

  container.append(chart);
}

export const ConnectCharts = {
  daily(rows) {
    renderBars("dailyActivityChart", rows, "day", "events");
  },

  features(rows) {
    renderBars("featureUsageChart", rows, "event_type", "total");
  }
};
