// Pulls Austin Police Department crime reports from the city's open data portal
// and groups them. The same code made data/austin-crime.json and runs in Node.
// Source: https://data.austintexas.gov/d/fdj4-gpfu (public domain)
(function (root) {
  const PORTAL = "https://data.austintexas.gov/resource/fdj4-gpfu.json";
  const CRIMES = {
    auto: { name: "Auto theft", where: "ucr_category='240'" },
    vehicle: { name: "Theft from a vehicle", where: "ucr_category='23F'" },
    burglary: { name: "Burglary", where: "ucr_category='220'" }
  };
  const PAGE = 25000;

  // Five 12 month windows. "last" is the final month, such as "2026-11".
  function windowsEnding(last) {
    const [year, month] = last.split("-").map(Number);
    const starts = [];
    for (let back = 5; back >= 0; back -= 1) starts.push(new Date(Date.UTC(year - back, month, 1)).toISOString().slice(0, 10));
    return starts;
  }

  // occ_time is a number with the zeros dropped: 5 is 00:05 and 1730 is 17:30.
  const hourOf = (time) => Math.floor(Number(time) / 100);

  function group(rows, starts) {
    const out = { total: Array(5).fill(0), cleared: Array(5).fill(0), noPlace: 0, midnight: 0, noon: 0, month: Array(60).fill(0), before: Array(168).fill(0), latest: Array(168).fill(0), places: {} };
    const first = new Date(`${starts[0]}T00:00:00Z`);
    const votes = {};
    rows.forEach((row) => {
      const day = row.occ_date.slice(0, 10);
      if (day < starts[0] || day >= starts[5]) return;
      let w = 4;
      while (day < starts[w]) w -= 1;
      const date = new Date(`${day}T00:00:00Z`);
      const monthIndex = (date.getUTCFullYear() - first.getUTCFullYear()) * 12 + date.getUTCMonth() - first.getUTCMonth();
      out.total[w] += 1;
      out.month[monthIndex] += 1;
      if (row.clearance_status && row.clearance_status !== "N") out.cleared[w] += 1;
      if (Number(row.occ_time) === 0) out.midnight += 1;
      if (Number(row.occ_time) === 1200) out.noon += 1;
      const slot = date.getUTCDay() * 24 + hourOf(row.occ_time);
      if (w === 4) out.latest[slot] += 1; else out.before[slot] += 1;
      const place = row.census_block_group;
      if (!/^\d{10}$/.test(place || "")) { out.noPlace += 1; return; }
      (out.places[place] ||= Array(5).fill(0))[w] += 1;
      const key = `${row.sector || "?"}|${row.council_district || "?"}`;
      const tally = votes[place] ||= {};
      tally[key] = (tally[key] || 0) + 1;
    });
    return { ...out, votes };
  }

  async function pull(crime, starts, get = fetch) {
    const rows = [];
    for (let offset = 0; ; offset += PAGE) {
      const query = new URLSearchParams({
        $select: "occ_date,occ_time,census_block_group,sector,council_district,clearance_status",
        $where: `${CRIMES[crime].where} and occ_date>='${starts[0]}' and occ_date<'${starts[5]}'`,
        $order: "incident_report_number", $limit: PAGE, $offset: offset
      });
      const reply = await get(`${PORTAL}?${query}`);
      if (!reply.ok) throw new Error(`The city portal answered ${reply.status}`);
      const page = await reply.json();
      rows.push(...page);
      if (page.length < PAGE) return rows;
    }
  }

  async function build(last, get) {
    const starts = windowsEnding(last);
    const crimes = {};
    const votes = {};
    for (const crime of Object.keys(CRIMES)) {
      const { votes: seen, ...grouped } = group(await pull(crime, starts, get), starts);
      crimes[crime] = grouped;
      Object.entries(seen).forEach(([place, tally]) => Object.entries(tally).forEach(([key, n]) => { const t = votes[place] ||= {}; t[key] = (t[key] || 0) + n; }));
    }
    const areas = {};
    Object.entries(votes).forEach(([place, tally]) => { areas[place] = Object.entries(tally).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0][0]; });
    return { pulled: new Date().toISOString().slice(0, 10), starts, crimes, areas };
  }

  const api = { CRIMES, windowsEnding, hourOf, group, pull, build };
  if (typeof module !== "undefined") module.exports = api; else root.AustinData = api;
})(typeof window === "undefined" ? globalThis : window);
