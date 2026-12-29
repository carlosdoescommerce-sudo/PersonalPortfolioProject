// spray-sim.js: replays the password spray at other speeds and from more addresses,
// hidden in the same week of real looking sign-ins, and asks which rules notice.
(function (root) {
  const MINUTE = 60000;
  const ATTACKER = "203.0.113.44";

  function replay(signins, addresses, gapSeconds) {
    const attack = signins.filter((s) => s.source_ip === ATTACKER);
    const start = attack[0].at;
    const accounts = [...new Set(attack.map((s) => s.account))];
    const tries = accounts.map((account, i) => ({ account, at: start + i * gapSeconds * 1000, source_ip: `spray-${i % addresses}`, attack: true }));
    const others = signins.filter((s) => s.source_ip !== ATTACKER);
    const known = new Set(others.filter((s) => s.result === "Success" && s.at < start).map((s) => s.source_ip));
    const failures = [...others.filter((s) => s.result === "Wrong password"), ...tries].sort((a, b) => a.at - b.at);

    // Most different accounts inside a sliding window, counting only windows the attack takes part in.
    const most = (rows, minutes) => rows.reduce((best, first) => {
      const inside = rows.filter((r) => r.at >= first.at && r.at <= first.at + minutes * MINUTE);
      return inside.some((r) => r.attack) ? Math.max(best, new Set(inside.map((r) => r.account)).size) : best;
    }, 0);
    const byAccount = Math.max(...accounts.map((account) => {
      const rows = failures.filter((f) => f.account === account);
      return Math.max(...rows.filter((r) => r.attack).map((r) => rows.filter((x) => Math.abs(x.at - r.at) <= 15 * MINUTE).length));
    }));
    const byAddress = Math.max(...[...Array(addresses)].map((_, k) => most(tries.filter((t) => t.source_ip === `spray-${k}`), 60)));
    const outside = failures.filter((f) => f.attack || (!known.has(f.source_ip) && !f.source_ip.startsWith("192.0.2.")));
    return { account: byAccount >= 10, address: byAddress >= 5, unfamiliar: most(outside, 1440) >= 5 };
  }

  const ADDRESSES = [1, 2, 4, 8, 19];
  const GAPS = [[20, "20 sec"], [80, "80 sec"], [300, "5 min"], [1200, "20 min"], [3600, "1 hour"], [86400, "1 day"]];
  const grid = (signins) => ADDRESSES.map((n) => GAPS.map(([gap]) => replay(signins, n, gap)));

  const api = { replay, grid, ADDRESSES, GAPS };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.SpraySim = api;
})(typeof self !== "undefined" ? self : this);
