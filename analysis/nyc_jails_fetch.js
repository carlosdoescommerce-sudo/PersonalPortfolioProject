// Rebuilds data/nyc-jails.json from the New York City Open Data service.
// Run with Node 18 or newer: node analysis/nyc_jails_fetch.js > data/nyc-jails.json
// It keeps counts only. No row about a person is requested or saved.
const HOST = "https://data.cityofnewyork.us/resource/";
const FROM = "2018-01-01";
const TO = "2026-12-01";
const DAY = 86400000;
const JAILS_WITH_FIGHTS = ["RNDC", "GRVC", "OBCC", "AMKC", "EMTC"];

async function ask(id, query) {
  const reply = await fetch(`${HOST}${id}.json?${new URLSearchParams(query)}`);
  if (!reply.ok) throw new Error(`${id} answered ${reply.status}`);
  return reply.json();
}

async function monthly(id, field) {
  const rows = await ask(id, { $select: `date_trunc_ym(${field}) as m,count(*) as n`, $where: `${field}>='${FROM}' and ${field}<'${TO}'`, $group: "m", $order: "m", $limit: 500 });
  return rows.map((row) => Number(row.n));
}

async function build() {
  const start = Date.parse(`${FROM}T00:00:00Z`);
  const time = (text) => Date.parse(`${text.slice(0, 19)}Z`);
  const between = (field) => `${field}>='${FROM}' and ${field}<'${TO}'`;
  const rows = await ask("gakf-suji", { $select: "facility,reported_dt", $where: between("reported_dt"), $order: "reported_dt,incident_id", $limit: 5000 });
  const attacks = {};
  const sameHour = {};
  const last = {};
  const hours = Array.from({ length: 7 }, () => Array(24).fill(0));
  rows.forEach((row) => {
    const t = time(row.reported_dt);
    const jail = row.facility;
    const list = attacks[jail] ??= [];
    // Two reports from one jail within an hour are treated as the same event.
    if (list.length && t - last[jail] <= 3600000) (sameHour[jail] ??= []).push(list.length);
    list.push(Math.floor((t - start) / DAY));
    last[jail] = t;
    hours[new Date(t).getUTCDay()][new Date(t).getUTCHours()] += 1;
  });
  const fightsByWeek = {};
  for (const jail of JAILS_WITH_FIGHTS) {
    const days = await ask("k548-32d3", { $select: "date_trunc_ymd(incident_dt) as d,count(*) as n", $where: `facility='${jail}' and ${between("incident_dt")}`, $group: "d", $order: "d", $limit: 5000 });
    const weeks = Array(465).fill(0);
    days.forEach((row) => { const w = Math.floor((time(row.d) - start) / (7 * DAY)); if (w < 465) weeks[w] += Number(row.n); });
    fightsByWeek[jail] = weeks;
  }
  const sorted = (o) => Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]));
  return { from: FROM, to: "2026-11-30", attacks: sorted(attacks), sameHour: sorted(sameHour), hours,
    fights: await monthly("k548-32d3", "incident_dt"), assaultsOnStaff: await monthly("erra-pzy8", "reported_dt"),
    admitted: await monthly("6teu-xtgp", "admitted_dt"), discharged: await monthly("94ri-3ium", "discharged_dt"), fightsByWeek };
}

if (typeof module !== "undefined" && require.main === module) build().then((data) => console.log(JSON.stringify(data)));
