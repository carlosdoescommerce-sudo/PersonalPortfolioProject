// kql.js: a small query engine for a subset of Kusto Query Language (KQL).
// Text -> tokens -> syntax tree -> rows. No eval() and no libraries.
(function (root) {
  class KqlError extends Error {
    constructor(message, at) { super(message); this.name = "KqlError"; this.at = at; }
  }
  const UNITS = { ms: 1, s: 1e3, m: 6e4, h: 36e5, d: 864e5 };
  class Span { constructor(ms) { this.ms = ms; } }

  // ---------- 1. Tokenizer ----------
  function tokenize(text) {
    const tokens = [];
    let i = 0;
    while (i < text.length) {
      const rest = text.slice(i);
      let m;
      if ((m = /^\s+/.exec(rest)) || (m = /^\/\/[^\n]*/.exec(rest))) { i += m[0].length; continue; }
      // @"..." keeps backslashes as they are, which is handy for patterns.
      if ((m = /^@"([^"\n]*)"/.exec(rest)) || (m = /^@'([^'\n]*)'/.exec(rest))) {
        tokens.push({ kind: "string", value: m[1], at: i });
      } else if ((m = /^"((?:[^"\\\n]|\\.)*)"/.exec(rest)) || (m = /^'((?:[^'\\\n]|\\.)*)'/.exec(rest))) {
        tokens.push({ kind: "string", value: m[1].replace(/\\(.)/g, (_, c) => ({ n: "\n", t: "\t" }[c] || c)), at: i });
      } else if ((m = /^datetime\(\s*["']?([^)"']*?)["']?\s*\)/.exec(rest))) {
        const raw = m[1].trim();
        const ms = Date.parse(/[T: ]\d/.test(raw) ? raw.replace(" ", "T").replace(/Z?$/, "Z") : raw);
        if (Number.isNaN(ms)) throw new KqlError(`"${raw}" is not a date`, i);
        tokens.push({ kind: "date", value: new Date(ms), at: i });
      } else if ((m = /^(\d+(?:\.\d+)?)(ms|s|m|h|d)\b/.exec(rest))) {
        tokens.push({ kind: "span", value: Number(m[1]) * UNITS[m[2]], at: i });
      } else if ((m = /^\d+(?:\.\d+)?/.exec(rest))) {
        tokens.push({ kind: "number", value: Number(m[0]), at: i });
      } else if ((m = /^![a-z]+\b|^[A-Za-z_][A-Za-z0-9_]*(?:-[a-z]+)?/.exec(rest))) {
        let word = m[0];
        if (word.includes("-") && !["project-away", "sort-by"].includes(word)) word = word.split("-")[0];
        tokens.push({ kind: "word", value: word, at: i });
        i += word.length;
        continue;
      } else if ((m = /^(==|!=|=~|!~|<=|>=|\.\.|[|()[\],=<>+\-*/%;.])/.exec(rest))) {
        tokens.push({ kind: "symbol", value: m[0], at: i });
      } else throw new KqlError(`I don't understand "${text[i]}"`, i);
      i += m[0].length;
    }
    tokens.push({ kind: "end", value: "end of query", at: text.length });
    return tokens;
  }

  // ---------- 2. Parser (recursive descent) ----------
  const TEXT_OPS = ["contains", "!contains", "startswith", "!startswith", "endswith", "!endswith", "has", "!has", "matches"];
  const AGGREGATES = ["count", "countif", "dcount", "dcountif", "sum", "avg", "min", "max", "make_set"];

  function parse(text) {
    const tokens = tokenize(text);
    let pos = 0;
    const peek = (offset = 0) => tokens[Math.min(pos + offset, tokens.length - 1)];
    const isSymbol = (v) => peek().kind === "symbol" && peek().value === v;
    const isWord = (v) => peek().kind === "word" && peek().value === v;
    const fail = (wanted) => { throw new KqlError(`Expected ${wanted} but found "${peek().value}"`, peek().at); };
    const symbol = (v) => { if (!isSymbol(v)) fail(`"${v}"`); pos += 1; };
    const takeSymbol = (v) => { if (isSymbol(v)) { pos += 1; return true; } return false; };
    const takeWord = (v) => { if (isWord(v)) { pos += 1; return true; } return false; };
    const word = (wanted = "a name") => { if (peek().kind !== "word") fail(wanted); pos += 1; return tokens[pos - 1].value; };
    const list = (read) => { const out = [read()]; while (takeSymbol(",")) out.push(read()); return out; };

    function primary() {
      const t = peek();
      if (["string", "number", "date"].includes(t.kind)) { pos += 1; return { op: "value", value: t.value }; }
      if (t.kind === "span") { pos += 1; return { op: "value", value: new Span(t.value) }; }
      if (takeSymbol("-")) return { op: "negate", of: primary() };
      if (takeSymbol("(")) { const inner = or(); symbol(")"); return inner; }
      if (t.kind !== "word") fail("a value or column");
      pos += 1;
      if (t.value === "true" || t.value === "false") return { op: "value", value: t.value === "true" };
      if (!isSymbol("(")) return { op: "column", name: t.value, at: t.at };
      pos += 1;
      const args = isSymbol(")") ? [] : list(or);
      symbol(")");
      return { op: "call", name: t.value, args, at: t.at };
    }
    function chain(next, symbols) {
      return () => {
        let left = next();
        while (peek().kind === "symbol" && symbols.includes(peek().value)) { const op = peek().value; pos += 1; left = { op, left, right: next() }; }
        return left;
      };
    }
    const product = chain(primary, ["*", "/", "%"]);
    const sum = chain(product, ["+", "-"]);
    function comparison() {
      const left = sum();
      const t = peek();
      if (t.kind === "symbol" && ["==", "!=", "=~", "!~", "<", ">", "<=", ">="].includes(t.value)) { pos += 1; return { op: t.value, left, right: sum() }; }
      if (t.kind !== "word") return left;
      if (t.value === "in" || t.value === "!in") {
        pos += 1; symbol("(");
        const query = peek().kind === "word" && peek(1).kind === "symbol" && peek(1).value === "|" ? pipeline() : null;
        const items = query ? null : list(or);
        symbol(")");
        return { op: "in", not: t.value === "!in", left, items, query };
      }
      if (t.value === "between" || t.value === "!between") {
        pos += 1; symbol("("); const low = sum(); symbol(".."); const high = sum(); symbol(")");
        return { op: "between", not: t.value === "!between", left, low, high };
      }
      if (TEXT_OPS.includes(t.value)) {
        pos += 1;
        if (t.value === "matches" && !takeWord("regex")) fail('"regex"');
        return { op: "text", how: t.value.replace("!", ""), not: t.value[0] === "!", left, right: sum() };
      }
      return left;
    }
    function and() { let left = comparison(); while (takeWord("and")) left = { op: "and", left, right: comparison() }; return left; }
    function or() { let left = and(); while (takeWord("or")) left = { op: "or", left, right: and() }; return left; }

    function named() {
      if (peek().kind === "word" && peek(1).kind === "symbol" && peek(1).value === "=") { const name = word(); pos += 1; return { name, value: or() }; }
      const value = or();
      if (value.op === "column") return { name: value.name, value };
      if (value.op !== "call") return { name: "Column1", value };
      const first = value.args[0] && value.args[0].op === "column" ? value.args[0].name : "";
      return { name: value.name === "bin" ? first : `${value.name}_${first}`, value };
    }

    function step() {
      const at = peek().at;
      const name = word("an operator such as where or summarize");
      if (name === "where" || name === "filter") return { name: "where", test: or() };
      if (name === "extend" || name === "project") return { name, columns: list(named) };
      if (name === "project-away") return { name, columns: list(() => word()) };
      if (name === "distinct") return { name, columns: list(() => word()) };
      if (name === "count") return { name };
      if (name === "take" || name === "limit") { if (peek().kind !== "number") fail("a number"); pos += 1; return { name: "take", n: tokens[pos - 1].value }; }
      if (name === "summarize") {
        const aggregates = isWord("by") ? [] : list(named);
        return { name, aggregates, by: takeWord("by") ? list(named) : [] };
      }
      const order = () => ({ value: or(), up: takeWord("asc") ? true : (takeWord("desc"), false) });
      if (name === "order" || name === "sort") { if (!takeWord("by")) fail('"by"'); return { name: "order", keys: list(order) }; }
      if (name === "top") {
        if (peek().kind !== "number") fail("a number");
        const n = peek().value; pos += 1;
        if (!takeWord("by")) fail('"by"');
        return { name, n, keys: list(order) };
      }
      if (name === "join") {
        let kind = "innerunique";
        if (takeWord("kind")) { symbol("="); kind = word(); }
        if (!["inner", "innerunique", "leftouter", "leftanti", "leftsemi"].includes(kind)) throw new KqlError(`Join kind "${kind}" is not supported here`, at);
        symbol("("); const right = pipeline(); symbol(")");
        if (!takeWord("on")) fail('"on"');
        return { name, kind, right, on: list(() => word()) };
      }
      throw new KqlError(`The operator "${name}" is not supported here`, at);
    }
    function pipeline() {
      const at = peek().at;
      const table = word("a table name");
      const steps = [];
      while (takeSymbol("|")) steps.push(step());
      return { table, at, steps };
    }
    const lets = [];
    while (isWord("let")) {
      pos += 1;
      const name = word();
      symbol("=");
      const isQuery = peek().kind === "word" && peek(1).kind === "symbol" && peek(1).value === "|";
      lets.push(isQuery ? { name, query: pipeline() } : { name, value: or() });
      symbol(";");
    }
    const query = pipeline();
    takeSymbol(";");
    if (peek().kind !== "end") fail('"|" or the end of the query');
    return { lets, query };
  }

  // ---------- 3. Evaluator ----------
  const plain = (v) => (v instanceof Date ? v.getTime() : v instanceof Span ? v.ms : v);
  const same = (a, b) => plain(a) === plain(b);
  const textOf = (v) => (v === null || v === undefined ? "" : v instanceof Date ? v.toISOString() : String(v));
  function bin(value, size) {
    const step = plain(size);
    const floor = Math.floor(plain(value) / step) * step;
    return value instanceof Date ? new Date(floor) : value instanceof Span ? new Span(floor) : floor;
  }
  // Kusto writes "ignore case" as (?i) at the front. JavaScript uses a flag.
  const pattern = (text) => (text.startsWith("(?i)") ? new RegExp(text.slice(4), "i") : new RegExp(text));
  const FUNCTIONS = {
    bin, strlen: (v) => textOf(v).length, tolower: (v) => textOf(v).toLowerCase(), toupper: (v) => textOf(v).toUpperCase(),
    tostring: textOf, toint: (v) => { const n = parseInt(v, 10); return Number.isNaN(n) ? null : n; },
    strcat: (...a) => a.map(textOf).join(""), iff: (t, a, b) => (t ? a : b), isempty: (v) => textOf(v) === "", isnotempty: (v) => textOf(v) !== "",
    round: (v, d = 0) => (v === null ? null : Math.round(v * 10 ** d) / 10 ** d), hourofday: (v) => v.getUTCHours(), not: (v) => !v,
    array_length: (v) => (Array.isArray(v) ? v.length : null),
    split: (v, by, i) => (i === undefined ? textOf(v).split(by) : [textOf(v).split(by)[i] || ""]),
    extract: (text, group, v) => { const m = pattern(text).exec(textOf(v)); return m ? m[group] || "" : ""; }
  };

  function evaluate(node, row, scope) {
    const go = (n) => evaluate(n, row, scope);
    switch (node.op) {
      case "value": return node.value;
      case "negate": return -go(node.of);
      case "column":
        if (Object.prototype.hasOwnProperty.call(row, node.name)) return row[node.name];
        if (scope.values.has(node.name)) return scope.values.get(node.name);
        throw new KqlError(`There is no column named "${node.name}". Columns here: ${Object.keys(row).join(", ")}`, node.at);
      case "call":
        if (AGGREGATES.includes(node.name)) throw new KqlError(`${node.name}() only works inside summarize`, node.at);
        if (!Object.prototype.hasOwnProperty.call(FUNCTIONS, node.name)) throw new KqlError(`The function ${node.name}() is not supported here`, node.at);
        return FUNCTIONS[node.name](...node.args.map(go));
      case "and": return Boolean(go(node.left)) && Boolean(go(node.right));
      case "or": return Boolean(go(node.left)) || Boolean(go(node.right));
      case "in": {
        const left = go(node.left);
        const found = node.query ? firstColumn(run(node.query, scope)).some((v) => same(v, left)) : node.items.some((i) => same(go(i), left));
        return found !== node.not;
      }
      case "between": { const v = plain(go(node.left)); return (v >= plain(go(node.low)) && v <= plain(go(node.high))) !== node.not; }
      case "text": {
        const a = textOf(go(node.left)); const b = textOf(go(node.right));
        const x = a.toLowerCase(); const y = b.toLowerCase();
        const hit = { contains: () => x.includes(y), startswith: () => x.startsWith(y), endswith: () => x.endsWith(y),
          has: () => x.split(/[^a-z0-9]+/).includes(y), matches: () => pattern(b).test(a) }[node.how]();
        return hit !== node.not;
      }
      default: break;
    }
    const left = go(node.left);
    const right = go(node.right);
    const a = plain(left);
    const b = plain(right);
    switch (node.op) {
      case "==": return a === b;
      case "!=": return a !== b;
      case "=~": return textOf(left).toLowerCase() === textOf(right).toLowerCase();
      case "!~": return textOf(left).toLowerCase() !== textOf(right).toLowerCase();
      case "<": return a < b;
      case ">": return a > b;
      case "<=": return a <= b;
      case ">=": return a >= b;
      case "*": return a * b;
      case "/": return left instanceof Span && right instanceof Span ? a / b : left instanceof Span ? new Span(a / b) : a / b;
      case "%": return a % b;
      case "+": return left instanceof Date || right instanceof Date ? new Date(a + b) : left instanceof Span ? new Span(a + b) : a + b;
      case "-": return left instanceof Date && right instanceof Date ? new Span(a - b) : left instanceof Date ? new Date(a - b) : left instanceof Span ? new Span(a - b) : a - b;
      default: throw new KqlError(`Unknown operation ${node.op}`);
    }
  }

  const firstColumn = (table) => table.rows.map((r) => r[table.columns[0]]);
  const compare = (a, b) => { const x = plain(a); const y = plain(b); return x < y ? -1 : x > y ? 1 : 0; };

  function aggregate(node, rows, scope) {
    if (node.op !== "call") {
      if (node.left) return evaluate({ ...node, left: { op: "value", value: aggregate(node.left, rows, scope) }, right: { op: "value", value: aggregate(node.right, rows, scope) } }, {}, scope);
      if (node.op === "value") return node.value;
      throw new KqlError("summarize needs a function such as count() or dcount()", node.at);
    }
    if (!AGGREGATES.includes(node.name)) return evaluate({ ...node, args: node.args.map((a) => ({ op: "value", value: aggregate(a, rows, scope) })) }, {}, scope);
    const values = () => rows.map((r) => evaluate(node.args[0], r, scope)).filter((v) => v !== null && v !== undefined);
    const wrap = (n, list) => (list[0] instanceof Date ? new Date(n) : list[0] instanceof Span ? new Span(n) : n);
    switch (node.name) {
      case "count": return rows.length;
      case "countif": return rows.filter((r) => evaluate(node.args[0], r, scope)).length;
      case "dcount": return new Set(values().map(plain)).size;
      case "dcountif": return new Set(rows.filter((r) => evaluate(node.args[1], r, scope)).map((r) => plain(evaluate(node.args[0], r, scope)))).size;
      case "sum": return values().reduce((s, v) => s + plain(v), 0);
      case "avg": { const v = values(); return v.length ? wrap(v.reduce((s, x) => s + plain(x), 0) / v.length, v) : null; }
      case "min": { const v = values(); return v.length ? v.reduce((a, b) => (compare(b, a) < 0 ? b : a)) : null; }
      case "max": { const v = values(); return v.length ? v.reduce((a, b) => (compare(b, a) > 0 ? b : a)) : null; }
      default: return [...new Set(values().map(textOf))];
    }
  }

  const rowKey = (values) => JSON.stringify(values.map((v) => (v instanceof Date ? ["d", v.getTime()] : v instanceof Span ? ["s", v.ms] : v)));

  function apply(step, table, scope) {
    const { columns, rows } = table;
    switch (step.name) {
      case "where": return { columns, rows: rows.filter((r) => evaluate(step.test, r, scope)) };
      case "extend": {
        const out = rows.map((r) => { const next = { ...r }; step.columns.forEach((c) => { next[c.name] = evaluate(c.value, next, scope); }); return next; });
        return { columns: [...new Set([...columns, ...step.columns.map((c) => c.name)])], rows: out };
      }
      case "project": return { columns: step.columns.map((c) => c.name), rows: rows.map((r) => Object.fromEntries(step.columns.map((c) => [c.name, evaluate(c.value, r, scope)]))) };
      case "project-away": { const keep = columns.filter((c) => !step.columns.includes(c)); return { columns: keep, rows: rows.map((r) => Object.fromEntries(keep.map((c) => [c, r[c]]))) }; }
      case "take": return { columns, rows: rows.slice(0, step.n) };
      case "count": return { columns: ["Count"], rows: [{ Count: rows.length }] };
      case "distinct": {
        const seen = new Set();
        const out = rows.map((r) => Object.fromEntries(step.columns.map((c) => [c, evaluate({ op: "column", name: c }, r, scope)])))
          .filter((r) => { const k = rowKey(Object.values(r)); return !seen.has(k) && seen.add(k); });
        return { columns: step.columns, rows: out };
      }
      case "summarize": {
        const groups = new Map();
        rows.forEach((r) => {
          const keys = step.by.map((b) => evaluate(b.value, r, scope));
          const k = rowKey(keys);
          if (!groups.has(k)) groups.set(k, { keys, rows: [] });
          groups.get(k).rows.push(r);
        });
        if (!step.by.length && !groups.size) groups.set("", { keys: [], rows: [] });
        const names = [...step.by, ...step.aggregates].map((c) => c.name);
        return { columns: names, rows: [...groups.values()].map((g) => Object.fromEntries([
          ...step.by.map((b, i) => [b.name, g.keys[i]]), ...step.aggregates.map((a) => [a.name, aggregate(a.value, g.rows, scope)])])) };
      }
      case "order":
      case "top": {
        const sorted = rows.map((r) => ({ r, k: step.keys.map((key) => evaluate(key.value, r, scope)) }))
          .sort((a, b) => { for (let i = 0; i < step.keys.length; i += 1) { const c = compare(a.k[i], b.k[i]); if (c) return step.keys[i].up ? c : -c; } return 0; })
          .map((x) => x.r);
        return { columns, rows: step.name === "top" ? sorted.slice(0, step.n) : sorted };
      }
      case "join": {
        const right = run(step.right, scope);
        const key = (r) => rowKey(step.on.map((c) => evaluate({ op: "column", name: c }, r, scope)));
        const index = new Map();
        right.rows.forEach((r) => { const k = key(r); if (!index.has(k)) index.set(k, []); index.get(k).push(r); });
        if (step.kind === "leftanti") return { columns, rows: rows.filter((r) => !index.has(key(r))) };
        if (step.kind === "leftsemi") return { columns, rows: rows.filter((r) => index.has(key(r))) };
        let leftRows = rows;
        if (step.kind === "innerunique") { const seen = new Set(); leftRows = rows.filter((r) => { const k = key(r); return !seen.has(k) && seen.add(k); }); }
        const renamed = right.columns.map((c) => [c, columns.includes(c) ? `${c}1` : c]);
        const out = [];
        leftRows.forEach((l) => {
          const matches = index.get(key(l)) || (step.kind === "leftouter" ? [{}] : []);
          matches.forEach((m) => out.push({ ...l, ...Object.fromEntries(renamed.map(([from, to]) => [to, from in m ? m[from] : null])) }));
        });
        return { columns: [...columns, ...renamed.map((x) => x[1])], rows: out };
      }
      default: throw new KqlError(`Unknown step ${step.name}`);
    }
  }

  function run(query, scope) {
    const source = scope.tables[query.table] || scope.views.get(query.table);
    if (!source) throw new KqlError(`There is no table named "${query.table}". Tables: ${Object.keys(scope.tables).join(", ")}`, query.at);
    const start = Array.isArray(source) ? { columns: Object.keys(source[0] || {}), rows: source } : source;
    return query.steps.reduce((table, step) => apply(step, table, scope), start);
  }

  function execute(text, tables) {
    const { lets, query } = parse(text);
    const scope = { tables, values: new Map(), views: new Map() };
    lets.forEach((l) => { if (l.query) scope.views.set(l.name, run(l.query, scope)); else scope.values.set(l.name, evaluate(l.value, {}, scope)); });
    return run(query, scope);
  }

  function format(value) {
    if (value === null || value === undefined) return "";
    if (value instanceof Date) return value.toISOString().slice(0, 19).replace("T", " ");
    if (value instanceof Span) { const s = Math.round(value.ms / 1000); return `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; }
    if (Array.isArray(value)) return value.length > 6 ? `${value.slice(0, 6).join(", ")} and ${value.length - 6} more` : value.join(", ");
    if (typeof value === "number") return Number.isInteger(value) ? String(value) : value.toFixed(2);
    return String(value);
  }

  const api = { tokenize, parse, execute, format, KqlError, Span };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Kql = api;
})(typeof self !== "undefined" ? self : this);
