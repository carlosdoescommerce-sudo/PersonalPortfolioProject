"use strict";
// Two live checks a reader can run on this page.
const say = (...nodes) => byId("live-result").replaceChildren(...nodes);

byId("list-requests").addEventListener("click", () => {
  const files = performance.getEntriesByType("resource").map((r) => new URL(r.name));
  const hosts = files.reduce((m, u) => m.set(u.host, (m.get(u.host) || 0) + 1), new Map());
  const list = make("ul", null, "brief-list");
  hosts.forEach((n, host) => list.append(make("li", `${host}: ${n} ${n === 1 ? "file" : "files"}${host === location.host ? " (this site)" : ""}`)));
  const others = [...hosts.keys()].filter((h) => h !== location.host).length;
  say(make("p", others ? `${others} other ${others === 1 ? "site was" : "sites were"} contacted. That can come from a browser extension.` : "Everything came from this site. No other company was told you were here."), list);
});

byId("try-script").addEventListener("click", () => {
  let ran = false;
  const blocked = [];
  const note = (e) => blocked.push(e.effectiveDirective);
  document.addEventListener("securitypolicyviolation", note);
  window.siteCheckRan = () => { ran = true; };
  // Trusted Types makes the first line throw. Older browsers get as far as the policy and stop there.
  const script = document.createElement("script");
  try { script.textContent = "window.siteCheckRan()"; document.body.append(script); } catch { /* refused */ }
  const box = document.createElement("div");
  try { box.innerHTML = "<img src='data:,' alt='' onerror='window.siteCheckRan()'>"; } catch { /* refused */ }
  const image = document.createElement("img");
  image.alt = "";
  try { image.setAttribute("onerror", "window.siteCheckRan()"); } catch { /* refused */ }
  image.src = "data:,";
  document.body.append(image);
  setTimeout(() => {
    script.remove(); image.remove(); delete window.siteCheckRan;
    document.removeEventListener("securitypolicyviolation", note);
    say(make("p", ran ? "The script ran. This browser may not support the policy." : "Blocked. None of the three attempts ran."),
      make("p", ran ? "" : `Your browser refused ${blocked.length} ${blocked.length === 1 ? "time" : "times"} and named the rule: ${[...new Set(blocked)].join(", ") || "script-src"}.`, "panel-note"));
  }, 400);
});
