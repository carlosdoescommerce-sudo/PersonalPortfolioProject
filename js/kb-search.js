"use strict";

// Search for the 5K knowledge base, plus the questions used to test it.
(function (root) {
  const { tokens, count, buildIndex, METHODS, seeded } = typeof module !== "undefined" ? require("./text-match.js") : root.TextMatch;

  // Thirty questions written before any search was tried, each with the page or pages that answer it.
  const QUESTIONS = [
    ["How do I run farther without getting tired?", [0]],
    ["Should my heel or midfoot hit the ground first?", [2]],
    ["How do I work out my mile pace?", [3]],
    ["How slow should an easy day be?", [4]],
    ["How long should my weekend long run be?", [6]],
    ["How many days off do I need each week?", [7]],
    ["Which days should I do hard workouts?", [5, 9, 8]],
    ["What does a full week of 5K training look like?", [5, 9]],
    ["What is a tempo run?", [13]],
    ["How long do I rest between 400 meter repeats?", [12]],
    ["Why run up hills?", [10]],
    ["What core exercises help runners?", [14]],
    ["Do planks help with running?", [14]],
    ["Which stretches loosen tight hips?", [16]],
    ["How often should runners lift weights?", [17]],
    ["Are squats and lunges good for running?", [17]],
    ["What causes shin splints?", [18]],
    ["My knee hurts after running", [18]],
    ["What should I do right after a run?", [20]],
    ["How many hours of sleep does a runner need?", [21]],
    ["Does poor sleep make me slower?", [21]],
    ["What should I eat before a run?", [25, 22]],
    ["Protein after a workout", [25]],
    ["How much water should I drink?", [23]],
    ["Electrolytes in hot weather", [23]],
    ["Why are carbohydrates important?", [22]],
    ["What should I eat the morning of the race?", [29, 25]],
    ["How fast should I start the race?", [28]],
    ["When should I start my final kick?", [26]],
    ["What gear should I lay out the night before the race?", [29]]
  ];

  const WAYS = {
    title: "Page titles only",
    tfidf: "Full text, TF-IDF",
    bm25: "Full text, BM25",
    both: "BM25 plus a title bonus",
    plain: "The same, without question words"
  };
  const ASKING = new Set("how what when where why who which does did do should would could can need much many get right my me your you and not".split(" "));

  function prepare(pages) {
    return { full: buildIndex(pages.map(p => p.terms)), title: buildIndex(pages.map(p => p.title)) };
  }
  // The home page and the reference list mention everything, so they are left out of results.
  function search(ready, pages, text, way = "plain") {
    const words = way === "plain" ? text.toLowerCase().split(/[^a-z0-9-]+/).filter(w => !ASKING.has(w)).join(" ") : text;
    const q = count(tokens(words));
    const titles = METHODS.overlap(ready.title, q);
    const scores = way === "title" ? titles : way === "tfidf" ? METHODS.tfidf(ready.full, q)
      : METHODS.bm25(ready.full, q).map((s, i) => way === "both" || way === "plain" ? s * (1 + .5 * titles[i]) : s);
    return scores.map((score, i) => ({ i, score })).filter(x => x.score > 0 && pages[x.i].section !== "home" && pages[x.i].section !== "references")
      .sort((a, b) => b.score - a.score || a.i - b.i);
  }
  function evaluate(ready, pages) {
    return Object.keys(WAYS).map(way => {
      const places = QUESTIONS.map(([q, answers]) => search(ready, pages, q, way).findIndex(x => answers.includes(x.i)) + 1);
      return { way, first: places.filter(p => p === 1).length, top3: places.filter(p => p >= 1 && p <= 3).length,
        mrr: places.reduce((s, p) => s + (p ? 1 / p : 0), 0) / places.length, places };
    });
  }

  const api = { QUESTIONS, WAYS, prepare, search, evaluate, seeded };
  if (typeof module !== "undefined") module.exports = api; else root.KbSearch = api;
})(typeof window !== "undefined" ? window : globalThis);
