"use strict";
// Draws the posting checker. The rules live in readiness.js.
const { ROLES, check, whatIf, routes } = Readiness;
const PEOPLE = {
  reserve: { school: "bachelor", field: "unsure", full: 0, part: 3, certificate: "planned" },
  veteran: { school: "none", field: "yes", full: 6, part: 0, certificate: "no" },
  student: { school: "associate", field: "yes", full: 1, part: 0, certificate: "no" }
};
const FIELDS = ["school", "field", "full", "part", "certificate"];
const SCHOOLING = { none: "No degree", one: "One year of college", associate: "Associate degree", three: "Three years of college", bachelor: "Bachelor’s degree", master: "Master’s degree" };
const years = (n) => `${n} ${n === 1 ? "year" : "years"}`;
const person = () => Object.fromEntries(FIELDS.map((f) => [f, ["full", "part"].includes(f) ? Number(byId(f).value) : byId(f).value]));

function describe(role, r) {
  if (r.verdict === "meets") return ["Meets the minimum on paper", `Nothing in the posting’s education and experience rules is missing. HR still makes the decision.`];
  if (r.verdict === "ask") return ["Depends on HR’s answer", `Read carefully, this person is ${years(r.careful.short)} short. If HR accepts everything on the list of questions, they meet it.`];
  const both = r.careful.short === r.generous.short;
  return [both ? `Short by ${years(r.careful.short)}` : `Short by ${r.generous.short} to ${years(r.careful.short)}`,
    both ? "Both readings agree, so a phone call won’t change it. More experience or school would." : "Even the generous reading falls short. HR’s answers decide by how much."];
}
function plan(role, p, r, best) {
  const list = [["Week 1", `Save the current ${role.name} posting. Mark every line you can prove and every line you can’t.`]];
  list.push(["Weeks 2 to 4", r.questions.length ? `Ask HR: “${r.questions[0]}” Write down the answer, who gave it and the date.` : "Collect proof for each line: transcripts, evaluations, dates and a supervisor who can confirm them."]);
  list.push(["Months 2 and 3", r.verdict === "meets" ? "Write one work sample from public or fictional data: one finding, the evidence and one limit." : `Start on the change that closes the most: ${best.label.charAt(0).toLowerCase() + best.label.slice(1)}. Then write one work sample from public or fictional data.`]);
  return list;
}
function draw() {
  const p = person(), role = ROLES[byId("role").value], r = check(role, p);
  byId("full-value").textContent = years(p.full); byId("part-value").textContent = years(p.part);
  const [title, detail] = describe(role, r);
  byId("verdict").textContent = title; byId("verdict-detail").textContent = detail;
  const row = (label, reading) => {
    const tr = make("tr"); tr.append(Object.assign(make("th", label), { scope: "row" }));
    [years(reading.school), years(reading.work), years(reading.have), reading.short ? years(reading.short) : "None"].forEach((t) => tr.append(make("td", t)));
    return tr;
  };
  byId("readings").replaceChildren(row("Careful", r.careful), row("Generous", r.generous));
  byId("questions").replaceChildren(...(r.questions.length ? r.questions : ["No open questions. Read the live posting before applying."]).map((q) => make("li", q)));
  const changes = whatIf(role, p).sort((a, b) => b.saved - a.saved);
  byId("changes").replaceChildren(...changes.map((c) => {
    const tr = make("tr"); tr.append(Object.assign(make("th", c.label), { scope: "row" }), make("td", c.saved ? `Saves ${years(c.saved)}` : "Changes nothing"), make("td", c.then ? `${years(c.then)} short` : "Meets it"));
    return tr;
  }));
  byId("routes").replaceChildren(...routes(role, p).map((w) => {
    const tr = make("tr"); const label = w.add.length ? w.add.join(" and ") : "nothing but work";
    tr.append(Object.assign(make("th", label.charAt(0).toUpperCase() + label.slice(1)), { scope: "row" }), make("td", w.work ? `${years(w.work)} more` : "None"));
    return tr;
  }));
  byId("compare").replaceChildren(...Object.values(ROLES).map((other) => {
    const o = check(other, p), tr = make("tr");
    if (other === role) tr.className = "is-selected";
    tr.append(Object.assign(make("th", other.name), { scope: "row" }), make("td", years(other.experience)), make("td", describe(other, o)[0]));
    return tr;
  }));
  const steps = plan(role, p, r, changes[0]);
  byId("plan").replaceChildren(...steps.map(([t, d]) => { const li = make("li"); li.append(make("strong", t), make("span", d)); return li; }));
  byId("posting").href = role.url; byId("posting").textContent = `Read the ${role.name} description`;
  byId("worksheet").onclick = () => {
    const text = [`${role.name}, ${role.employer} (class code ${role.code})`, role.url, `Rules checked ${role.checked}`, "", `School: ${SCHOOLING[p.school]}`, `Full-time analysis work: ${years(p.full)}`, `Part-time or Reserve: ${years(p.part)}`, "",
      `Result: ${title}. ${detail}`, "", "Ask HR:", ...r.questions.map((q) => "- " + q), "", "First 90 days:", ...steps.map(([t, d]) => `${t}: ${d}`), "", "This is a planning aid. It is not a decision about eligibility."].join("\n");
    const a = make("a"); a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" })); a.download = "posting-worksheet.txt"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
}
function load(name) { Object.entries(PEOPLE[name]).forEach(([k, v]) => { byId(k).value = v; }); draw(); }
FIELDS.concat("role").forEach((f) => byId(f).addEventListener("input", draw));
document.querySelectorAll("[data-person]").forEach((b) => b.addEventListener("click", () => load(b.dataset.person)));
load("reserve");
