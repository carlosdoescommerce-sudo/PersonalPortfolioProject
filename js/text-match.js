"use strict";

// A small text search engine with three ways of scoring, so the choice can be tested.
// Used by Cyber Role Match and the knowledge base search.
(function (root) {
  const STOP = new Set(("a an and any are as at be by can for from has have if in into is it its may more of on or other such that the their them these this those to using use used used via was were which will with within without " +
    "ability skill knowledge perform performing based including include includes related appropriate required requirements ensure provide support make ensuring providing").split(" "));

  // A light stemmer: enough to match "analyze", "analyzes", "analysis" and "analyst".
  function stem(word) {
    if (/^analy[sz]/.test(word)) return "analy";
    if (/^(brief|report|assess|evaluat|investigat|collect|monitor|prepar|document|communicat|coordinat|identif)/.test(word)) return word.match(/^(brief|report|assess|evaluat|investigat|collect|monitor|prepar|document|communicat|coordinat|identif)/)[1];
    return word.replace(/(ations|ation|ments|ment|ingly|ings|ing|ities|ity|ies|ied|ers|er|ed|es|s)$/, m => (word.length - m.length >= 4 ? "" : m)).replace(/y$/, "");
  }
  const tokens = text => (text.toLowerCase().match(/[a-z][a-z-]+/g) || []).flatMap(w => w.split("-")).filter(w => w.length > 2 && !STOP.has(w)).map(stem);
  const count = list => list.reduce((m, t) => m.set(t, (m.get(t) || 0) + 1), new Map());

  function buildIndex(docs) {
    // A document can be text, or word counts prepared earlier.
    const bags = docs.map(d => typeof d === "string" ? count(tokens(d)) : new Map(Object.entries(d))), n = docs.length, df = new Map();
    for (const bag of bags) for (const t of bag.keys()) df.set(t, (df.get(t) || 0) + 1);
    // Words that appear in every role say nothing about which role it is.
    const idf = t => Math.log((n + 1) / ((df.get(t) || 0) + 1)) + 1;
    const lengths = bags.map(b => [...b.values()].reduce((a, c) => a + c, 0));
    const mean = lengths.reduce((a, c) => a + c, 0) / n;
    const vectors = bags.map(bag => {
      const v = new Map([...bag].map(([t, c]) => [t, (1 + Math.log(c)) * idf(t)]));
      const size = Math.hypot(...v.values()) || 1;
      return new Map([...v].map(([t, x]) => [t, x / size]));
    });
    return { bags, df, idf, lengths, mean, vectors, n };
  }

  const METHODS = {
    // Plain count of shared words.
    overlap: (index, query) => index.bags.map(bag => [...query.keys()].filter(t => bag.has(t)).length),
    // Cosine similarity of TF-IDF weights: rare words count more, long lists don't win by size.
    tfidf: (index, query) => {
      const q = new Map([...query].map(([t, c]) => [t, (1 + Math.log(c)) * index.idf(t)])), size = Math.hypot(...q.values()) || 1;
      return index.vectors.map(v => [...q].reduce((s, [t, x]) => s + (v.get(t) || 0) * x / size, 0));
    },
    // BM25, the usual search engine formula.
    bm25: (index, query, k = 1.2, b = .75) => index.bags.map((bag, i) => [...query.keys()].reduce((s, t) => {
      const f = bag.get(t) || 0, df = index.df.get(t) || 0;
      return s + Math.log(1 + (index.n - df + .5) / (df + .5)) * f * (k + 1) / (f + k * (1 - b + b * index.lengths[i] / index.mean));
    }, 0))
  };

  function rank(index, text, method = "tfidf") {
    const scores = METHODS[method](index, count(tokens(text)));
    return scores.map((score, i) => ({ i, score })).sort((a, b) => b.score - a.score || a.i - b.i);
  }

  const seeded = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  const api = { tokens, stem, count, buildIndex, METHODS, rank, seeded };
  if (typeof module !== "undefined") module.exports = api; else root.TextMatch = api;
})(typeof window !== "undefined" ? window : globalThis);
