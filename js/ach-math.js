// ach-math.js: the probability behind Competing Hypotheses.
// Each item of evidence is good or worthless. A good item points at the explanations it fits.
// A worthless one says nothing. Items from the same source are good or worthless together.
(function (root) {
  const GOOD = { 3: 0.4 / 0.45, 2: 0.25 / 0.45, 1: 0.1 / 0.45 }; // chance the item is good, by trust
  const SAYS = { C: 0.95, N: 0.5, I: 0.05 }; // chance of seeing a good item if the explanation is true

  // Groups of items that stand or fall together. An item with no shared source is its own group.
  function groups(evidence) {
    const shared = {};
    const out = [];
    evidence.forEach((e, i) => {
      if (!e.source) return out.push({ items: [i] });
      if (!shared[e.source]) out.push(shared[e.source] = { items: [] });
      shared[e.source].items.push(i);
    });
    return out.map((g) => ({ ...g, good: g.items.reduce((s, i) => s + GOOD[evidence[i].trust], 0) / g.items.length }));
  }
  const spread = (raw) => { const total = raw.reduce((a, b) => a + b, 0); return raw.map((v) => v / total); };

  // For each explanation: the weight if the group is good, and if it is worthless.
  function parts(group, evidence, count) {
    const good = Array.from({ length: count }, (_, h) => group.good * group.items.reduce((p, i) => p * SAYS[evidence[i].marks[h]], 1));
    return { good, bad: Array(count).fill((1 - group.good) * 0.5 ** group.items.length) };
  }
  function posterior(evidence, count) {
    const logs = Array(count).fill(0);
    groups(evidence).forEach((g) => { const { good, bad } = parts(g, evidence, count); logs.forEach((_, h) => { logs[h] += Math.log(good[h] + bad[h]); }); });
    const top = Math.max(...logs);
    return spread(logs.map((v) => Math.exp(v - top)));
  }
  // Uncertainty in bits. 0 means one explanation is certain.
  const entropy = (p) => p.reduce((s, v) => s - (v > 0 ? v * Math.log2(v) : 0), 0);

  // If you could find out whether one source was good, how much would that settle, and could it change the answer?
  function checkFirst(evidence, count) {
    const now = posterior(evidence, count);
    const lead = now.indexOf(Math.max(...now));
    const all = groups(evidence);
    return all.map((g) => {
      const rest = Array(count).fill(1);
      all.filter((o) => o !== g).forEach((o) => { const p = parts(o, evidence, count); rest.forEach((_, h) => { rest[h] *= p.good[h] + p.bad[h]; }); });
      const { good, bad } = parts(g, evidence, count);
      const worlds = [good, bad].map((w) => w.map((v, h) => v * rest[h]));
      const size = worlds.map((w) => w.reduce((a, b) => a + b, 0));
      const chance = size.map((s) => s / (size[0] + size[1]));
      const after = worlds.map(spread);
      return { items: g.items, good: chance[0], gain: Math.max(0, entropy(now) - chance[0] * entropy(after[0]) - chance[1] * entropy(after[1])),
        flips: after.reduce((s, p, k) => s + (p.indexOf(Math.max(...p)) === lead ? 0 : chance[k]), 0), ifGood: after[0], ifBad: after[1] };
    }).sort((a, b) => b.gain - a.gain);
  }
  const api = { posterior, entropy, checkFirst, groups };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.AchMath = api;
})(typeof self !== "undefined" ? self : this);
