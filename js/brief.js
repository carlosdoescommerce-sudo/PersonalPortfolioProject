// Dallas Ransomware Brief: timeline filter and print button.
const chips = [...document.querySelectorAll("[data-kind-filter]")];
const events = [...document.querySelectorAll("#event-list > li")];

chips.forEach((chip) => {
  const kind = chip.dataset.kindFilter;
  const count = kind === "all" ? events.length : events.filter((event) => event.dataset.kind === kind).length;
  chip.textContent = `${chip.textContent} (${count})`;
  chip.addEventListener("click", () => {
    events.forEach((event) => { event.hidden = kind !== "all" && event.dataset.kind !== kind; });
    chips.forEach((other) => other.setAttribute("aria-pressed", String(other === chip)));
  });
});

document.querySelector("#print-brief").addEventListener("click", () => window.print());
