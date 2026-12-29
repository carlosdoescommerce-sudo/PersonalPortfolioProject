// Small helpers shared by the sign-in, incident and hypotheses projects.
const byId = (id) => document.getElementById(id);

function make(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined && text !== null) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function svgNode(name, attrs = {}, text) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", name);
  Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value));
  if (text !== undefined) node.textContent = text;
  return node;
}

function readCsv(text) {
  const lines = text.trim().split("\n");
  const names = lines[0].split(",");
  return lines.slice(1).map((line) => {
    const cells = line.split(",");
    return Object.fromEntries(names.map((name, i) => [name, cells[i]]));
  });
}

const chartTip = byId("chart-tip");
function hideChartTip() { if (chartTip) chartTip.hidden = true; }
function addTip(node, lines) {
  const show = (event) => {
    const text = typeof lines === "function" ? lines() : lines;
    chartTip.replaceChildren(...text.map((line, i) => make(i ? "span" : "strong", line)));
    chartTip.hidden = false;
    const box = chartTip.getBoundingClientRect();
    chartTip.style.left = `${Math.max(8, Math.min(event.clientX + 14, window.innerWidth - box.width - 8))}px`;
    const top = event.clientY - box.height - 12;
    chartTip.style.top = `${top < 8 ? event.clientY + 16 : top}px`;
  };
  node.addEventListener("pointerenter", show);
  node.addEventListener("pointermove", show);
  node.addEventListener("pointerleave", hideChartTip);
}
window.addEventListener("scroll", hideChartTip, { passive: true });

function onWidthChange(draw) {
  let last = window.innerWidth;
  window.addEventListener("resize", () => {
    if (window.innerWidth === last) return;
    last = window.innerWidth;
    draw();
  });
}
