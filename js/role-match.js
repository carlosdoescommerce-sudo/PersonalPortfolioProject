"use strict";

// Finds the cybersecurity work roles whose published tasks and skills read most like
// a list of duties, and tests how far that answer can be trusted.
(function (root) {
  const { tokens, count, buildIndex, METHODS, rank, seeded } = typeof module !== "undefined" ? require("./text-match.js") : root.TextMatch;

  const roleText = (data, role, hidden = new Set()) => [role[1], role[2], ...role[3].filter(id => !hidden.has(id)).map(id => data.tasks[id] || data.skills[id])].join(" . ");
  const indexRoles = data => buildIndex(data.roles.map(r => roleText(data, r)));

  // Which published statements best explain a match.
  function evidence(data, role, duties, limit = 6) {
    const ids = role[3], index = buildIndex(ids.map(id => data.tasks[id] || data.skills[id])), out = [];
    duties.forEach(duty => {
      const best = rank(index, duty)[0];
      if (best && best.score >= .2) out.push({ duty, id: ids[best.i], text: data.tasks[ids[best.i]] || data.skills[ids[best.i]], score: best.score });
    });
    return out.sort((a, b) => b.score - a.score).slice(0, limit);
  }

  // Known-answer test. Hide some of a role's own tasks, rebuild the index without them,
  // then ask which role they came from.
  function hiddenTaskTest(data, { take = 8, rounds = 20, seed = 41 } = {}) {
    const random = seeded(seed), result = Object.fromEntries(Object.keys(METHODS).map(m => [m, { first: 0, top3: 0, trials: 0 }]));
    for (let r = 0; r < rounds; r++) data.roles.forEach((role, at) => {
      const own = role[3].filter(id => id[0] === "T").sort();
      const picked = own.map(id => [random(), id]).sort((a, b) => a[0] - b[0]).slice(0, take).map(x => x[1]), hidden = new Set(picked);
      const index = buildIndex(data.roles.map((x, j) => roleText(data, x, j === at ? hidden : undefined)));
      const text = picked.map(id => data.tasks[id]).join(" . ");
      for (const m of Object.keys(METHODS)) {
        const place = rank(index, text, m).findIndex(x => x.i === at);
        result[m].trials++; if (place === 0) result[m].first++; if (place < 3) result[m].top3++;
      }
    });
    return result;
  }

  // Would the same roles come out on top with a slightly different list of duties?
  function stability(index, duties, { rounds = 1000, seed = 17, method = "tfidf" } = {}) {
    const random = seeded(seed), top3 = Array(index.n).fill(0), first = Array(index.n).fill(0);
    for (let r = 0; r < rounds; r++) {
      const list = duties.map(() => duties[Math.floor(random() * duties.length)]);
      const order = rank(index, list.join(" . "), method);
      first[order[0].i]++; order.slice(0, 3).forEach(x => top3[x.i]++);
    }
    return { first: first.map(x => x / rounds), top3: top3.map(x => x / rounds) };
  }

  const api = { indexRoles, rank, evidence, hiddenTaskTest, stability };
  if (typeof module !== "undefined") module.exports = api; else root.RoleMatch = api;
})(typeof window !== "undefined" ? window : globalThis);
