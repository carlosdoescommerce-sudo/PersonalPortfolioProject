// stats.js: the statistics used by the incident, call record and hypotheses projects.
(function (root) {
  // Repeatable random numbers (mulberry32), so every visitor sees the same result.
  function seeded(seed) {
    let state = seed | 0;
    return () => {
      state = (state + 0x6d2b79f5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Log of the gamma function (Lanczos approximation).
  function logGamma(x) {
    const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
    let y = x;
    const t = x + 5.5 - (x + 0.5) * Math.log(x + 5.5);
    const sum = c.reduce((s, v) => { y += 1; return s + v / y; }, 1.000000000190015);
    return -t + Math.log((2.5066282746310005 * sum) / x);
  }
  const logChoose = (n, k) => logGamma(n + 1) - logGamma(k + 1) - logGamma(n - k + 1);

  // Chance of k or more successes in n tries.
  function binomialUpper(k, n, p) {
    let total = 0;
    for (let i = k; i <= n; i += 1) total += Math.exp(logChoose(n, i) + i * Math.log(p) + (n - i) * Math.log(1 - p));
    return Math.min(1, total);
  }

  // Two-sided exact test that two Poisson rates are equal. Given the total count,
  // the first count is binomial with p = its share of the exposure.
  function poissonRateTest(countA, exposureA, countB, exposureB) {
    const n = countA + countB;
    const p = exposureA / (exposureA + exposureB);
    if (!n) return 1;
    const prob = (i) => Math.exp(logChoose(n, i) + i * Math.log(p) + (n - i) * Math.log(1 - p));
    const seen = prob(countA);
    let total = 0;
    for (let i = 0; i <= n; i += 1) if (prob(i) <= seen * (1 + 1e-7)) total += prob(i);
    return Math.min(1, total);
  }

  const poisson = (k, mean) => (mean === 0 ? Number(k === 0) : Math.exp(k * Math.log(mean) - mean - logGamma(k + 1)));

  // Power: if unit A's rate really were this many times unit B's, how often would the
  // exact test notice? Adds up the chance of every pair of counts that gives a small p-value.
  function ratePower(baseRate, times, exposureA, exposureB, alpha) {
    const meanA = baseRate * times * exposureA;
    const meanB = baseRate * exposureB;
    const reach = (m) => Math.ceil(m + 6 * Math.sqrt(m) + 6);
    let power = 0;
    for (let a = 0; a <= reach(meanA); a += 1) {
      const chanceA = poisson(a, meanA);
      if (chanceA < 1e-9) continue;
      for (let b = 0; b <= reach(meanB); b += 1) {
        const chance = chanceA * poisson(b, meanB);
        if (chance > 1e-10 && poissonRateTest(a, exposureA, b, exposureB) < alpha) power += chance;
      }
    }
    return power;
  }

  // Holm's step-down correction for testing several things at once.
  function holm(pValues) {
    const order = pValues.map((p, i) => [p, i]).sort((a, b) => a[0] - b[0]);
    const out = [];
    let running = 0;
    order.forEach(([p, i], rank) => { running = Math.max(running, Math.min(1, p * (pValues.length - rank))); out[i] = running; });
    return out;
  }

  // Byar's approximation: 95% range for a count.
  function countRange(n) {
    if (n === 0) return [0, 3.7];
    return [n * (1 - 1 / (9 * n) - 1.96 / (3 * Math.sqrt(n))) ** 3,
      (n + 1) * (1 - 1 / (9 * (n + 1)) + 1.96 / (3 * Math.sqrt(n + 1))) ** 3];
  }

  // Empirical Bayes (gamma-Poisson) with a method-of-moments prior.
  // Each rate is pulled toward the overall rate, small units the most.
  function shrinkRates(counts, exposures) {
    const events = counts.reduce((a, b) => a + b, 0);
    const exposure = exposures.reduce((a, b) => a + b, 0);
    const overall = events / exposure;
    const spread = counts.reduce((s, c, i) => s + exposures[i] * (c / exposures[i] - overall) ** 2, 0) / exposure;
    const between = Math.max(0, spread - overall / (exposure / counts.length));
    if (!between) return { overall, between, rates: counts.map(() => overall) };
    const beta = overall / between;
    const alpha = overall * beta;
    return { overall, between, alpha, beta, rates: counts.map((c, i) => (c + alpha) / (exposures[i] + beta)) };
  }

  // Betweenness centrality (Brandes, 2001) for an unweighted graph:
  // how often a node sits on the shortest path between two others.
  function betweenness(neighbors) {
    const nodes = [...neighbors.keys()];
    const score = new Map(nodes.map((n) => [n, 0]));
    nodes.forEach((source) => {
      const stack = [];
      const before = new Map(nodes.map((n) => [n, []]));
      const paths = new Map(nodes.map((n) => [n, 0]));
      const distance = new Map([[source, 0]]);
      paths.set(source, 1);
      const queue = [source];
      while (queue.length) {
        const v = queue.shift();
        stack.push(v);
        neighbors.get(v).forEach((w) => {
          if (!distance.has(w)) { distance.set(w, distance.get(v) + 1); queue.push(w); }
          if (distance.get(w) === distance.get(v) + 1) { paths.set(w, paths.get(w) + paths.get(v)); before.get(w).push(v); }
        });
      }
      const share = new Map(nodes.map((n) => [n, 0]));
      while (stack.length) {
        const w = stack.pop();
        before.get(w).forEach((v) => share.set(v, share.get(v) + (paths.get(v) / paths.get(w)) * (1 + share.get(w))));
        if (w !== source) score.set(w, score.get(w) + share.get(w));
      }
    });
    const pairs = ((nodes.length - 1) * (nodes.length - 2)) || 1;
    nodes.forEach((n) => score.set(n, score.get(n) / pairs));
    return score;
  }

  const api = { seeded, logGamma, binomialUpper, poissonRateTest, ratePower, holm, countRange, shrinkRates, betweenness };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Stats = api;
})(typeof self !== "undefined" ? self : this);
