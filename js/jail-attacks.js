// jail-attacks.js: the statistics behind the New York City jail project.
// Every function takes plain numbers, so the tests can run it without a page.
(function (root) {
  const Stats = root.Stats || (typeof require === "function" ? require("./stats.js") : null);
  const DAY = 86400000;

  // Day numbers on which each month starts, plus the end of the last month.
  function monthStarts(from, to) {
    const first = Date.parse(`${from}T00:00:00Z`);
    const end = (Date.parse(`${to}T00:00:00Z`) - first) / DAY + 1;
    const start = new Date(first);
    const out = [];
    for (let i = 0; ; i += 1) {
      const day = (Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1) - first) / DAY;
      if (day >= end) return [...out, end];
      out.push(day);
    }
  }

  // Two reports from one jail within an hour count as one attack.
  function separate(data) {
    return Object.fromEntries(Object.entries(data.attacks).map(([jail, days]) => {
      const repeat = new Set(data.sameHour[jail] || []);
      return [jail, days.filter((_, i) => !repeat.has(i))];
    }));
  }

  const perMonth = (days, starts) => {
    const out = Array(starts.length - 1).fill(0);
    days.forEach((day) => { let m = 0; while (starts[m + 1] <= day) m += 1; out[m] += 1; });
    return out;
  };

  // People held each month. Arrivals minus releases gives the shape. The city's published
  // yearly averages set the level, and the gap between the two is spread evenly over time.
  function population(admitted, discharged, published, firstMonth) {
    let held = 0;
    const shape = admitted.map((n, i) => { const change = n - discharged[i]; held += change; return held - change / 2; });
    const [year, month] = firstMonth;
    const fiscal = admitted.map((_, i) => year + Math.floor((month - 1 + i) / 12) + ((month - 1 + i) % 12 >= 6 ? 1 : 0));
    const years = Object.keys(published).map(Number);
    const members = years.map((y) => fiscal.map((f, i) => (f === y ? i : -1)).filter((i) => i >= 0));
    const middle = members.map((list) => list.reduce((a, b) => a + b, 0) / list.length);
    let out = shape;
    for (let round = 0; round < 60; round += 1) {
      const gap = years.map((y, k) => published[y] - members[k].reduce((s, i) => s + out[i], 0) / members[k].length);
      const last = out;
      out = last.map((value, i) => {
        if (i <= middle[0]) return value + gap[0];
        const k = middle.findIndex((m) => m >= i);
        if (k === -1) return value + gap.at(-1);
        return value + gap[k - 1] + ((gap[k] - gap[k - 1]) * (i - middle[k - 1])) / (middle[k] - middle[k - 1]);
      });
    }
    return out;
  }

  // Where did the rate change? Tries every way to cut the months into steps and keeps the
  // best fit, with a charge for each step so small wobbles do not count.
  function split(counts, people, charge, shortest = 4) {
    const n = counts.length;
    const sumC = [0];
    const sumP = [0];
    counts.forEach((c, i) => { sumC.push(sumC[i] + c); sumP.push(sumP[i] + people[i]); });
    const cost = (a, b) => { const c = sumC[b] - sumC[a]; return c ? -c * Math.log(c / (sumP[b] - sumP[a])) : 0; };
    const best = [0, ...Array(n).fill(Infinity)];
    const from = Array(n + 1).fill(0);
    for (let end = shortest; end <= n; end += 1) {
      for (let start = 0; start <= end - shortest; start += 1) {
        const total = best[start] + cost(start, end) + charge;
        if (total < best[end]) { best[end] = total; from[end] = start; }
      }
    }
    const steps = [];
    for (let end = n; end; end = from[end]) steps.unshift({ start: from[end], end });
    return steps.map((s) => { const count = sumC[s.end] - sumC[s.start]; return { ...s, count, rate: (count / (sumP[s.end] - sumP[s.start])) * 1000 }; });
  }
  function rateSteps(counts, people) {
    const charge = 2 * Math.log(counts.length);
    const first = split(counts, people, charge);
    // Months vary more than pure luck, so the charge is raised by how much more.
    let extra = 0;
    first.forEach((s) => { for (let i = s.start; i < s.end; i += 1) { const e = (s.rate / 1000) * people[i]; extra += (counts[i] - e) ** 2 / e; } });
    const spread = Math.max(1, extra / (counts.length - first.length));
    return { spread, steps: split(counts, people, charge * spread) };
  }

  // Pairs of attacks in the same jail that are 1, 2, 3 … days apart.
  function gaps(days, longest) {
    const list = [...days].sort((a, b) => a - b);
    const out = Array(longest + 1).fill(0);
    for (let i = 0; i < list.length; i += 1) for (let j = i + 1; j < list.length && list[j] - list[i] <= longest; j += 1) out[list[j] - list[i]] += 1;
    return out;
  }
  const add = (a, b) => a.map((n, i) => n + b[i]);

  // Which days may an attack be moved to when shuffling?
  function rooms(kind, days, starts) {
    const end = starts.at(-1);
    if (kind === "any") { const low = Math.min(...days); const high = Math.max(...days) + 1; return () => [low, high]; }
    if (kind === "month") return (day) => { let m = 0; while (starts[m + 1] <= day) m += 1; return [starts[m], starts[m + 1]]; };
    return (day) => { const low = Math.floor(day / 14) * 14; return [low, Math.min(end, low + 14)]; };
  }

  // Is an attack followed by more attacks than it should be? Move every attack to a random
  // day in its own month (or fortnight, or anywhere), many times, and compare.
  function followTest(jails, kind, starts, { times = 999, longest = 28, seed = 2026 } = {}) {
    const random = Stats.seeded(seed);
    const real = jails.map((days) => gaps(days, longest)).reduce(add);
    const homes = jails.map((days) => { const room = rooms(kind, days, starts); return days.map(room); });
    const byGap = Array.from({ length: longest + 1 }, () => []);
    const weeks = [];
    const week = (g) => g.slice(1, 8).reduce((a, b) => a + b, 0);
    for (let t = 0; t < times; t += 1) {
      const made = homes.map((list) => gaps(list.map(([low, high]) => low + Math.floor(random() * (high - low))), longest)).reduce(add);
      made.forEach((n, g) => byGap[g].push(n));
      weeks.push(week(made));
    }
    const sum = (list) => { const s = [...list].sort((a, b) => a - b); return { mean: s.reduce((a, b) => a + b, 0) / s.length, low: s[Math.floor(times * 0.025)], high: s[Math.ceil(times * 0.975) - 1] }; };
    const seen = week(real);
    return { real, byGap: byGap.map(sum), week: { seen, ...sum(weeks), p: (weeks.filter((n) => n >= seen).length + 1) / (times + 1) }, attacks: jails.reduce((s, d) => s + d.length, 0) };
  }

  // Attacks in each jail, each week.
  const weekly = (days, weeks) => { const out = Array(weeks).fill(0); days.forEach((d) => { const w = Math.floor(d / 7); if (w < weeks) out[w] += 1; }); return out; };

  // Each week, name the two jails with the most attacks lately, then see how many of that
  // week's attacks they held. "miss" is the usual error per jail (root mean square).
  function forecast(table, window, from, to) {
    let caught = 0;
    let best = 0;
    let total = 0;
    let error = 0;
    for (let w = from; w < to; w += 1) {
      const guess = table.map((row, i) => [row.slice(w - window, w).reduce((a, b) => a + b, 0) / window, i]);
      const real = table.map((row) => row[w]);
      guess.forEach(([g, i]) => { error += (g - real[i]) ** 2; });
      total += real.reduce((a, b) => a + b, 0);
      [...guess].sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, 2).forEach(([, i]) => { caught += real[i]; });
      [...real].sort((a, b) => b - a).slice(0, 2).forEach((n) => { best += n; });
    }
    return { share: caught / total, best: best / total, miss: Math.sqrt(error / ((to - from) * table.length)), total };
  }

  const api = { monthStarts, separate, perMonth, population, split, rateSteps, gaps, followTest, weekly, forecast };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.JailAttacks = api;
})(typeof self !== "undefined" ? self : this);
