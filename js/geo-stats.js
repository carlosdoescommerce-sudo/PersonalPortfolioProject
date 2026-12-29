// geo-stats.js: spatial statistics for the Austin auto theft project.
(function (root) {
  const Stats = typeof require !== "undefined" && typeof module !== "undefined" ? require("./stats.js") : root.Stats;

  // Chance of a standard normal value above z (Abramowitz and Stegun 26.2.17).
  function normalUpper(z) {
    if (z < 0) return 1 - normalUpper(-z);
    const t = 1 / (1 + 0.2316419 * z);
    const poly = t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
    return (Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI)) * poly;
  }

  // Getis-Ord Gi*: is this area, together with its neighbors, higher than the city overall?
  function giStar(values, neighbors) {
    const n = values.length;
    const mean = values.reduce((a, b) => a + b, 0) / n;
    const spread = Math.sqrt(values.reduce((s, v) => s + v * v, 0) / n - mean * mean);
    return values.map((value, i) => {
      const links = neighbors[i].length + 1;
      const local = neighbors[i].reduce((s, j) => s + values[j], value);
      return (local - mean * links) / (spread * Math.sqrt((n * links - links * links) / (n - 1)));
    });
  }

  // Benjamini-Hochberg: of the areas marked hot, expect at most this share to be false.
  function discoveries(pValues, rate = 0.05) {
    const order = pValues.map((p, i) => [p, i]).sort((a, b) => a[0] - b[0]);
    let keep = 0;
    order.forEach(([p], rank) => { if (p <= (rate * (rank + 1)) / pValues.length) keep = rank + 1; });
    return new Set(order.slice(0, keep).map(([, i]) => i));
  }

  // Global Moran's I with a permutation test. Weights are shared equally among neighbors.
  function moran(values, neighbors, rounds = 999, seed = 11) {
    const n = values.length;
    const mean = values.reduce((a, b) => a + b, 0) / n;
    const total = values.reduce((s, v) => s + (v - mean) ** 2, 0);
    const score = (list) => list.reduce((s, v, i) => s + (neighbors[i].length ? ((v - mean) * neighbors[i].reduce((t, j) => t + list[j] - mean, 0)) / neighbors[i].length : 0), 0) / total;
    const seen = score(values);
    const random = Stats.seeded(seed);
    const list = [...values];
    let atLeast = 0;
    for (let r = 0; r < rounds; r += 1) {
      for (let i = n - 1; i > 0; i -= 1) { const j = Math.floor(random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
      if (score(list) >= seen) atLeast += 1;
    }
    return { i: seen, p: (atLeast + 1) / (rounds + 1) };
  }

  // The areas with the highest scores. Ties go to the earlier area.
  function top(scores, count) {
    return scores.map((s, i) => [s, i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, count).map(([, i]) => i);
  }

  // How few areas hold a given share of the total?
  function areasHolding(values, share) {
    const total = values.reduce((a, b) => a + b, 0);
    let sum = 0;
    return [...values].sort((a, b) => b - a).findIndex((v) => { sum += v; return sum / total >= share - 1e-12; }) + 1;
  }

  // Pick areas with one score, then see how much of the real later crime fell in them.
  function backtest(scores, actual, sizes, count) {
    const picked = top(scores, count);
    const sum = (list) => list.reduce((a, b) => a + b, 0);
    const caught = sum(picked.map((i) => actual[i])) / sum(actual);
    const land = sum(picked.map((i) => sizes[i])) / sum(sizes);
    return { picked, caught, land, index: caught / land };
  }

  // Share of later crime caught as more areas are picked, from none to all of them.
  function captureCurve(scores, actual) {
    const total = actual.reduce((a, b) => a + b, 0);
    let sum = 0;
    return [0, ...top(scores, scores.length).map((i) => { sum += actual[i]; return sum / total; })];
  }

  // Is one list really better than another, or was it a lucky year? Redraws the year's
  // crimes many times from the pattern that was seen and compares the two lists each time.
  // Only four things matter about a crime: inside list A only, B only, both, or neither.
  function compareLists(listA, listB, actual, draws = 4000, seed = 21) {
    const inA = new Set(listA);
    const inB = new Set(listB);
    const total = actual.reduce((a, b) => a + b, 0);
    let onlyA = 0;
    let onlyB = 0;
    actual.forEach((n, i) => { if (inA.has(i) && !inB.has(i)) onlyA += n; if (inB.has(i) && !inA.has(i)) onlyB += n; });
    const random = Stats.seeded(seed);
    const gaps = [];
    for (let d = 0; d < draws; d += 1) {
      let gap = 0;
      for (let k = 0; k < total; k += 1) { const u = random() * total; if (u < onlyA) gap += 1; else if (u < onlyA + onlyB) gap -= 1; }
      gaps.push(gap / total);
    }
    gaps.sort((a, b) => a - b);
    return { gap: (onlyA - onlyB) / total, low: gaps[Math.floor(draws * 0.025)], high: gaps[Math.ceil(draws * 0.975) - 1] };
  }

  const api = { normalUpper, giStar, discoveries, moran, top, areasHolding, backtest, captureCurve, compareLists };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.GeoStats = api;
})(typeof self !== "undefined" ? self : this);
