"use strict";

// Checks a person's education and experience against published job requirements.
// It never gives one score. It works out two readings of the same rules:
//   careful:  counts only what the posting plainly allows
//   generous: counts everything HR could reasonably accept
// The gap between the two is the list of questions to ask.
(function (root) {
  const ROLES = {
    associate: {
      name: "Crime Intelligence Analyst Associate", employer: "City of Austin", code: "12222", checked: "2026-12-29", revised: "February 26, 2025",
      url: "https://services.austintexas.gov/hr/jobdesc/jobrptdesc.cfm?codeid=2790",
      degree: 4, field: true, experience: 0, experienceForDegree: 4, masters: 0, certificate: 0
    },
    analyst: {
      name: "Crime Intelligence Analyst", employer: "City of Austin", code: "12221", checked: "2026-12-29", revised: "February 26, 2025",
      url: "https://services.austintexas.gov/hr/jobdesc/jobrptdesc.cfm?codeid=2789",
      degree: 4, field: true, experience: 2, experienceForDegree: 4, masters: 2, certificate: 1
    },
    senior: {
      name: "Crime Intelligence Analyst Senior", employer: "City of Austin", code: "12223", checked: "2026-12-29", revised: "February 26, 2025",
      url: "https://services.austintexas.gov/hr/jobdesc/jobrptdesc.cfm?codeid=2791",
      degree: 4, field: true, experience: 4, experienceForDegree: 4, masters: 2, certificate: 1
    }
  };
  const SCHOOL = { none: 0, one: 1, associate: 2, three: 3, bachelor: 4, master: 4 };

  // Years of qualifying work the person needs, after the substitutions that are allowed.
  function needed(role, person, generous) {
    const relatedMaster = person.school === "master" && (person.field === "yes" || (generous && person.field === "unsure"));
    const fieldOk = !role.field || person.field === "yes" || (generous && person.field === "unsure");
    const finished = person.school === "bachelor" || person.school === "master";
    // Without a finished degree in a listed field, work can stand in for school, up to the limit.
    let school;
    // A finished degree in another field counts like three years of college in the generous reading.
    // It used to count for nothing, so finishing a degree could look worse than stopping early.
    // analysis/readiness_proofs.py found that and proves it can't happen now.
    if (finished) school = fieldOk ? 0 : role.degree - (generous ? SCHOOL.three : 0);
    else school = role.degree - (generous ? SCHOOL[person.school] : 0);
    school = Math.min(school, role.degree);
    const possible = school <= role.experienceForDegree;
    const fromMasters = relatedMaster ? role.masters : 0;
    const fromCertificate = person.certificate === "yes" ? role.certificate : 0;
    // The posting lists both substitutes but doesn't say whether they add up.
    const credit = generous ? fromMasters + fromCertificate : Math.max(fromMasters, fromCertificate);
    const work = Math.max(0, role.experience - credit);
    return { school, work, total: possible ? school + work : Infinity, credit: Math.min(credit, role.experience) };
  }

  function read(role, person, generous) {
    const need = needed(role, person, generous);
    const have = Number(person.full || 0) + (generous ? Number(person.part || 0) : 0);
    return { ...need, have, short: Math.max(0, Math.round((need.total - have) * 10) / 10) };
  }

  function check(role, person) {
    const careful = read(role, person, false), generous = read(role, person, true);
    const verdict = careful.short === 0 ? "meets" : generous.short === 0 ? "ask" : "short";
    return { careful, generous, verdict, questions: questions(role, person, careful, generous) };
  }

  function questions(role, person, careful, generous) {
    const out = [];
    const finished = person.school === "bachelor" || person.school === "master";
    if (person.field === "unsure" && finished) out.push("Does my major count as a field with an emphasis on research or analysis?");
    if (person.field === "no" && finished) out.push("Can my work experience stand in for the listed fields of study?");
    if (!finished && SCHOOL[person.school] > 0) out.push("Does college credit without a bachelor’s degree reduce the years of experience I need?");
    if (Number(person.part) > 0 && careful.short > 0) out.push("How do you count part-time or Reserve service? Do drill weekends count by the month or by the day?");
    if (person.certificate === "planned" && role.certificate) out.push("Which certificates count? IACA offers both LEAF and CLEA, and the posting names only the association.");
    if (person.certificate === "yes" && person.school === "master" && role.masters && role.certificate) out.push("Do a master’s degree and a certificate add up, or does only one count?");
    if (Number(person.full) + Number(person.part) > 0) out.push("Does my work count as research, crime analysis, intelligence analysis or interpreting law enforcement data?");
    return out;
  }

  // What one change at a time would do to the careful reading.
  function whatIf(role, person) {
    const now = check(role, person).careful.short;
    const changes = [
      ["One more year of full-time analysis work", { full: Number(person.full || 0) + 1 }],
      ["Finish a bachelor’s degree in a listed field", { school: "bachelor", field: "yes" }, person.school !== "master" && !(person.school === "bachelor" && person.field === "yes")],
      ["Earn an IACA or IALEIA certificate that counts", { certificate: "yes" }, person.certificate !== "yes"],
      ["Finish a master’s degree in a listed field", { school: "master", field: "yes" }, !(person.school === "master" && person.field === "yes")]
    ];
    return changes.filter(([, , applies]) => applies !== false).map(([label, change]) => {
      const then = check(role, { ...person, ...change }).careful.short;
      return { label, now, then, saved: Math.round((now - then) * 10) / 10 };
    });
  }

  // Every combination of credentials, and the full-time work still needed after it (careful reading).
  // A combination is dropped if a smaller one gets the person just as far.
  function routes(role, person) {
    const steps = [
      { id: "degree", label: person.field === "unsure" && ["bachelor", "master"].includes(person.school) ? "HR’s word that your degree counts" : "a bachelor’s degree in a listed field", change: { school: "bachelor", field: "yes" }, open: !(["bachelor", "master"].includes(person.school) && person.field === "yes") },
      { id: "master", label: "a master’s degree in a listed field", change: { school: "master", field: "yes" }, open: !(person.school === "master" && person.field === "yes") },
      { id: "certificate", label: "a certificate that counts", change: { certificate: "yes" }, open: person.certificate !== "yes" }
    ].filter((s) => s.open);
    const all = [];
    for (let mask = 0; mask < 2 ** steps.length; mask += 1) {
      const add = steps.filter((_, i) => mask & (1 << i));
      if (add.some((s) => s.id === "degree") && add.some((s) => s.id === "master")) continue; // the master’s covers it here
      all.push({ add: add.map((s) => s.label), ids: add.map((s) => s.id), work: check(role, Object.assign({}, person, ...add.map((s) => s.change))).careful.short });
    }
    return all.filter((r) => !all.some((o) => o !== r && o.ids.length < r.ids.length && o.ids.every((x) => r.ids.includes(x)) && o.work <= r.work))
      .sort((a, b) => a.work - b.work || a.ids.length - b.ids.length);
  }

  const api = { ROLES, SCHOOL, check, whatIf, routes };
  if (typeof module !== "undefined") module.exports = api; else root.Readiness = api;
})(typeof window !== "undefined" ? window : globalThis);
