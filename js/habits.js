// habits.js: how surprising is it that this program started that one?
// The counts come from seven ordinary Windows computers (analysis/real_attacks/rarity.py).
(function (root) {
  // C:\Program Files\App\app-1.2.3.exe -> app-#.exe, so versions and random numbers don't look new.
  function name(path) {
    const base = String(path || "").toLowerCase().split(/[\\/]/).pop();
    return base.replace(/\{?[0-9a-f]{8}-?[0-9a-f-]{8,}\}?/g, "#").replace(/\d+(\.\d+)*/g, "#") || "(none)";
  }
  // The kind of folder a program runs from.
  function place(path) {
    const p = String(path || "").toLowerCase();
    if (/\\windows\\(system32|syswow64|winsxs|servicing|microsoft\.net)\\/.test(p)) return "windows";
    if (/\\(temp|tmp)\\/.test(p)) return "temp";
    if (/^c:\\windows\\/.test(p)) return "windows";
    if (/\\(program files|programdata)/.test(p)) return "programs";
    return /\\users\\/.test(p) ? "user" : "other";
  }
  const key = (path) => `${name(path)}|${place(path)}`;

  function learn(data, strength = 2) {
    const names = data.names.map((n) => n.join("|"));
    const pair = new Map(); const parent = new Map(); const child = new Map();
    let total = 0;
    const add = (map, k, n) => map.set(k, (map.get(k) || 0) + n);
    data.pairs.forEach(([p, c, n]) => { add(pair, `${names[p]}>${names[c]}`, n); add(parent, names[p], n); add(child, names[c], n); total += n; });
    // Surprise in bits. Pairs never seen fall back on how common the child is anywhere.
    function surprise(parentPath, childPath) {
      const p = key(parentPath); const c = key(childPath);
      const common = ((child.get(c) || 0) + 0.5) / (total + 0.5 * (child.size + 1));
      return -Math.log2(((pair.get(`${p}>${c}`) || 0) + strength * common) / ((parent.get(p) || 0) + strength));
    }
    const seen = (parentPath, childPath) => pair.get(`${key(parentPath)}>${key(childPath)}`) || 0;
    return { surprise, seen, total, pairs: pair.size };
  }
  const api = { name, place, learn };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Habits = api;
})(typeof self !== "undefined" ? self : this);
