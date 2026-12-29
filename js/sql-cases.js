// Twelve questions for the jail database. Each one carries the answer it must return.
(function (root) {
  const CASES = [
    { id: "duplicates", title: "Repeated rows", skill: "Aggregates",
      ask: "The call log was exported twice. How many rows are repeats?",
      sql: `SELECT COUNT(*)                            AS rows_in_file,
       COUNT(DISTINCT call_id)              AS real_calls,
       COUNT(*) - COUNT(DISTINCT call_id)   AS repeats
FROM calls_raw;`,
      note: "Eleven. Counting them twice would inflate the number everyone is asking about, so the calls view keeps one copy of each.",
      expect: [[369, 358, 11]] },
    { id: "shared", title: "Numbers used across units", skill: "Joins and HAVING",
      ask: "Which outside numbers are called from more than one housing unit?",
      sql: `SELECT c.number, n.note,
       COUNT(*)                    AS calls,
       COUNT(DISTINCT c.booking)   AS pins,
       COUNT(DISTINCT p.unit)      AS units
FROM calls c
JOIN people  p USING (booking)
JOIN numbers n USING (number)
GROUP BY c.number
HAVING units > 1
ORDER BY calls DESC;`,
      note: "Two link all three units. One is a bail bond company, which is expected. The other has no registered owner.",
      expect: [["555-0125", "Bail bond company", 82, 6, 3], ["555-0163", "Family, listed by two cousins", 42, 2, 2], ["555-0142", "No registered owner", 29, 4, 3]] },
    { id: "pairs", title: "Calls that follow each other", skill: "Window functions",
      ask: "For 555-0142, when did a second PIN holder call within 10 minutes of the first one hanging up?",
      sql: `WITH ordered AS (
  SELECT c.*, p.name,
         LAG(p.name)  OVER w AS earlier_name,
         LAG(start)   OVER w AS earlier_start,
         LAG(minutes) OVER w AS earlier_minutes
  FROM calls c JOIN people p USING (booking)
  WHERE number = '555-0142'
  WINDOW w AS (ORDER BY start)
)
SELECT earlier_start, earlier_name, start, name,
       ROUND((JULIANDAY(start) - JULIANDAY(earlier_start)) * 1440
             - earlier_minutes, 1) AS gap_minutes
FROM ordered
WHERE name <> earlier_name AND gap_minutes <= 10
ORDER BY start;`,
      note: "Eleven pairs, the same count as Contact Pattern Analysis, which finds them with JavaScript.",
      expect: { rows: 11 } },
    { id: "away", title: "PINs used while away", skill: "Interval join",
      ask: "Was anyone’s PIN used while the movement log had that person outside the jail?",
      sql: `SELECT p.name, m.reason, m.left_at, m.returned_at,
       c.start AS call_start, c.phone, c.call_id
FROM movement m
JOIN calls  c ON c.booking = m.booking
             AND c.start < m.returned_at
             AND DATETIME(c.start, '+' || c.minutes || ' minutes') > m.left_at
JOIN people p ON p.booking = m.booking
ORDER BY c.start;`,
      note: "Twice. Grant Hollis was at the hospital both times, so somebody else in Unit B was using his PIN.",
      expect: { rows: 2, column: 6, values: ["C1085", "C1206"] } },
    { id: "steps", title: "Within three links", skill: "Recursive query",
      ask: "Starting from 555-0142, who and what is within three links?",
      sql: `WITH RECURSIVE
links(a, b) AS (
  SELECT DISTINCT number, booking FROM calls
  UNION
  SELECT DISTINCT booking, number FROM calls
),
reach(node, steps) AS (
  VALUES ('555-0142', 0)
  UNION
  SELECT links.b, steps + 1
  FROM reach JOIN links ON links.a = reach.node
  WHERE steps < 3
)
SELECT MIN(steps) AS steps, node,
       COALESCE(p.name, n.note) AS who
FROM reach
LEFT JOIN people  p ON p.booking = node
LEFT JOIN numbers n ON n.number  = node
GROUP BY node
ORDER BY steps, node;`,
      note: "Three links reach nearly everyone, mostly through the bail bond company. Being near a number means very little without the timing.",
      expect: { atLeast: 10 } },
    { id: "rates", title: "Rate by unit", skill: "CTE and arithmetic",
      ask: "Which unit has the highest rate of events, once its size is counted?",
      sql: `WITH counted AS (
  SELECT unit, COUNT(*) AS events
  FROM events GROUP BY unit
)
SELECT u.unit, u.people, c.events,
       ROUND(c.events * 1000.0 / (u.people * 84), 1) AS per_1000_a_day,
       RANK() OVER (ORDER BY c.events * 1.0 / u.people DESC) AS place
FROM units u JOIN counted c USING (unit)
ORDER BY place;`,
      note: "Unit E, at 6.3. Unit C writes the most reports and comes out near the average.",
      expect: { first: ["E", 34, 18, 6.3, 1] } },
    { id: "weekly", title: "Weekly trend", skill: "Moving average",
      ask: "Are events going up? Show each week with a four week average.",
      sql: `WITH weeks AS (
  SELECT CAST((JULIANDAY(DATE(time)) - JULIANDAY('2026-07-06')) / 7 AS INT) + 1 AS week,
         COUNT(*) AS events
  FROM events GROUP BY week
)
SELECT week, events,
       ROUND(AVG(events) OVER (ORDER BY week ROWS 3 PRECEDING), 1) AS four_week_average,
       events - LAG(events) OVER (ORDER BY week) AS change
FROM weeks ORDER BY week;`,
      note: "Not steadily. Events peaked at 12 in week 8 and were back to 8 by week 12. A report that stopped in August would have told a different story.",
      expect: { rows: 12 } },
    { id: "busy", title: "Busiest block in each unit", skill: "Rank within groups",
      ask: "What three hour block is the busiest in each unit?",
      sql: `WITH blocks AS (
  SELECT unit, CAST(STRFTIME('%H', time) AS INT) / 3 * 3 AS from_hour, COUNT(*) AS events
  FROM events GROUP BY unit, from_hour
), ranked AS (
  SELECT *, SUM(events) OVER (PARTITION BY unit) AS total,
         ROW_NUMBER() OVER (PARTITION BY unit ORDER BY events DESC, from_hour) AS place
  FROM blocks
)
SELECT unit, from_hour, from_hour + 3 AS to_hour, events, total,
       ROUND(100.0 * events / total) AS share
FROM ranked WHERE place = 1 ORDER BY unit;`,
      note: "Evenings, in Units C, D and E. Read the total before the share: Unit F’s 67% is two events out of three.",
      expect: { rows: 6 } },
    { id: "audit", title: "Audit the intelligence file", skill: "Rules as queries",
      ask: "Which intelligence entries would fail a review under 28 CFR Part 23, and why? Use October 5, 2026 as today.",
      sql: `WITH today(d) AS (VALUES ('2026-10-05')),
problems AS (
  SELECT entry_id, '23.20(a)' AS rule, 'No facts to support reasonable suspicion' AS problem
  FROM intel_entries WHERE facts IS NULL
  UNION ALL
  SELECT entry_id, '23.20(b)', 'Collected on beliefs, with no tie to a crime'
  FROM intel_entries WHERE topic IN ('Religious group', 'Political views') AND facts IS NULL
  UNION ALL
  SELECT entry_id, '23.20(g)', 'No sensitivity label'
  FROM intel_entries WHERE sensitivity IS NULL
  UNION ALL
  SELECT entry_id, '23.20(h)', 'Reviewed, but no reviewer or reason on file'
  FROM intel_entries WHERE last_review IS NOT NULL AND (reviewer IS NULL OR keep_reason IS NULL)
  UNION ALL
  SELECT entry_id, '23.20(h)', 'More than five years without a review'
  FROM intel_entries, today WHERE DATE(COALESCE(last_review, entered_on), '+5 years') < d
  UNION ALL
  SELECT entry_id, '23.20(e)', 'Shared with ' || recipient || ' without a need or right to know on file'
  FROM intel_shares WHERE need_to_know IS NULL OR right_to_know IS NULL
)
SELECT e.entry_id, e.subject, e.topic, p.rule, p.problem
FROM problems p JOIN intel_entries e USING (entry_id)
ORDER BY e.entry_id, p.rule;`,
      note: "Seven of twelve entries fail on ten points. Entry 3 matters most. Only a PIN ties Grant Hollis to this, and question 4 shows somebody else was using it.",
      expect: { rows: 10 } },
    { id: "trust", title: "Can the file be trusted?", skill: "Data quality checks",
      ask: "Before trusting any answer, does the data contradict itself anywhere?",
      sql: `SELECT 'PINs with no person' AS problem, COUNT(*) AS found
FROM calls_raw WHERE booking NOT IN (SELECT booking FROM people)
UNION ALL
SELECT 'Repeated calls that disagree', COUNT(*)
FROM (SELECT call_id FROM calls_raw GROUP BY call_id
      HAVING COUNT(DISTINCT start || minutes || booking || number) > 1)
UNION ALL
SELECT 'One PIN on two calls at once', COUNT(*)
FROM calls a JOIN calls b ON b.booking = a.booking AND b.call_id <> a.call_id
 AND b.start >= a.start AND b.start < DATETIME(a.start, '+' || a.minutes || ' minutes')
UNION ALL
SELECT 'One phone on two calls at once', COUNT(*)
FROM calls a JOIN calls b ON b.phone = a.phone AND b.call_id <> a.call_id
 AND b.start >= a.start AND b.start < DATETIME(a.start, '+' || a.minutes || ' minutes')
UNION ALL
SELECT 'Phone in a different unit than the caller', COUNT(*)
FROM calls JOIN people USING (booking) WHERE SUBSTR(phone, 1, 1) <> unit
UNION ALL
SELECT 'Returned before leaving', COUNT(*) FROM movement WHERE returned_at <= left_at
UNION ALL
SELECT 'Events placed in two units', COUNT(*)
FROM (SELECT event_id FROM reports GROUP BY event_id HAVING COUNT(DISTINCT unit) > 1)
UNION ALL
SELECT 'Shares of an entry that does not exist', COUNT(*)
FROM intel_shares WHERE entry_id NOT IN (SELECT entry_id FROM intel_entries);`,
      note: "Almost. Four times, one phone shows two calls at the same moment, which cannot be right. None of the eight calls is to 555-0142, so the finding stands, but the phone vendor should explain it.",
      expect: { rows: 8, column: 1, values: [0, 0, 0, 4, 0, 0, 0, 0] } },
    { id: "runs", title: "Days in a row", skill: "Gaps and islands",
      ask: "On how many days in a row was 555-0142 called?",
      sql: `WITH days AS (
  SELECT DISTINCT DATE(start) AS day
  FROM calls WHERE number = '555-0142'
), runs AS (
  -- Days in a row climb by one, and so does the row number.
  -- Subtract them and every day in the same run gets the same result.
  SELECT day, JULIANDAY(day) - ROW_NUMBER() OVER (ORDER BY day) AS run
  FROM days
)
SELECT MIN(day) AS from_day, MAX(day) AS to_day, COUNT(*) AS days_in_a_row
FROM runs GROUP BY run
ORDER BY days_in_a_row DESC, from_day;`,
      note: "Four at most, September 10 to 13. The calls come every two or three days, not daily, which is worth knowing before anyone plans to review recordings.",
      expect: { first: ["2026-09-10", "2026-09-13", 4], rows: 10 } },
    { id: "plan", title: "Make it faster", skill: "Indexes",
      ask: "How does SQLite find one person’s calls, and what does an index change?",
      sql: `DROP INDEX IF EXISTS calls_by_person;
EXPLAIN QUERY PLAN
SELECT start, number FROM calls_raw WHERE booking = 'NR-2618' ORDER BY start;

CREATE INDEX calls_by_person ON calls_raw (booking, start, number);
EXPLAIN QUERY PLAN
SELECT start, number FROM calls_raw WHERE booking = 'NR-2618' ORDER BY start;`,
      note: "Before: read every row, then sort. After: jump to that person’s calls, already in order. On 369 rows nobody would notice. On ten million they would.",
      expect: { plan: true } }
  ];

  // Compare a result with the known answer. sets is what sql.js returns.
  function matches(expect, sets) {
    const rows = sets.length ? sets[sets.length - 1].values : [];
    if (Array.isArray(expect)) return JSON.stringify(rows) === JSON.stringify(expect);
    if (expect.plan) return /SCAN/.test(JSON.stringify(sets[0].values)) && /COVERING INDEX calls_by_person/.test(JSON.stringify(sets[1].values));
    if (expect.first && JSON.stringify(rows[0]) !== JSON.stringify(expect.first)) return false;
    if (expect.rows !== undefined && rows.length !== expect.rows) return false;
    if (expect.atLeast && rows.length < expect.atLeast) return false;
    if (expect.values && JSON.stringify(rows.map((r) => r[expect.column])) !== JSON.stringify(expect.values)) return false;
    return true;
  }

  const api = { CASES, matches };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.SqlCases = api;
})(typeof self !== "undefined" ? self : this);
