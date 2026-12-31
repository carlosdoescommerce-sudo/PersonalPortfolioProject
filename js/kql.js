// kql.js: a query engine for much of Kusto Query Language (KQL).
// Text -> tokens -> syntax tree -> rows. No eval() and no libraries.
(function (root) {
  class KqlError extends Error {
    constructor(message, at) { super(message); this.name = "KqlError"; this.at = at; }
  }
  const UNITS = { ms: 1, millisecond: 1, milliseconds: 1, s: 1e3, sec: 1e3, second: 1e3, seconds: 1e3, m: 6e4, min: 6e4, minute: 6e4, minutes: 6e4, h: 36e5, hr: 36e5, hrs: 36e5, hour: 36e5, hours: 36e5, d: 864e5, day: 864e5, days: 864e5 };
  class Span { constructor(ms) { this.ms = ms; } }
  const HYPHENS = ["project-away", "project-rename", "project-keep", "project-reorder", "mv-expand", "mv-apply", "make-series", "parse-where", "parse-kv", "top-nested", "top-hitters", "sample-distinct", "graph-match", "make-graph"];

  // ---------- 1. Tokenizer ----------
  function tokenize(text) {
    const tokens = [];
    let i = 0;
    const escapes = { n: "\n", t: "\t", r: "\r", 0: "\0", a: "\x07", b: "\b", f: "\f", v: "\v" };
    const clean = (raw) => raw.replace(/\\(u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|.)/g, (_, c) => (c.length > 1 ? String.fromCharCode(parseInt(c.slice(1), 16)) : c in escapes ? escapes[c] : c));
    const toDate = (raw, at) => {
      if (raw === "null") return null;
      const ms = Date.parse(/[T: ]\d/.test(raw) ? raw.replace(" ", "T").replace(/Z?$/, "Z") : raw);
      if (Number.isNaN(ms)) throw new KqlError(`"${raw}" is not a date`, at);
      return new Date(ms);
    };
    while (i < text.length) {
      const rest = text.slice(i);
      let m;
      if ((m = /^[\s\u00a0\ufeff\u200b]+/.exec(rest)) || (m = /^\/\/[^\n]*/.exec(rest))) { i += m[0].length; continue; }
      // @"..." keeps backslashes as they are, which is handy for patterns. h"..." hides the text from logs.
      if ((m = /^[hH]?@"((?:[^"\n]|"")*)"/.exec(rest))) tokens.push({ kind: "string", value: m[1].replace(/""/g, '"'), at: i });
      else if ((m = /^[hH]?@'((?:[^'\n]|'')*)'/.exec(rest))) tokens.push({ kind: "string", value: m[1].replace(/''/g, "'"), at: i });
      else if ((m = /^[hH]?```([\s\S]*?)```/.exec(rest))) tokens.push({ kind: "string", value: m[1], at: i });
      else if ((m = /^[hH]?"((?:[^"\\\n]|\\.)*)"/.exec(rest)) || (m = /^[hH]?'((?:[^'\\\n]|\\.)*)'/.exec(rest))) tokens.push({ kind: "string", value: clean(m[1]), at: i });
      else if ((m = /^datetime\s*\(\s*["']?([^)"']*?)["']?\s*\)/.exec(rest))) tokens.push({ kind: "date", value: toDate(m[1].trim(), i), at: i });
      else if ((m = /^(?:time|timespan)\s*\(\s*(\d+(?:\.\d+)?)\s*([a-z]+)\s*\)/.exec(rest)) && UNITS[m[2]]) tokens.push({ kind: "span", value: Number(m[1]) * UNITS[m[2]], at: i });
      else if ((m = /^(?:int|long|real|double|decimal|bool|guid|string)\s*\(\s*(null|true|false|-?\d+(?:\.\d+)?)\s*\)/.exec(rest))) tokens.push({ kind: "literal", value: JSON.parse(m[1]), at: i });
      else if ((m = /^0[xX][0-9a-fA-F]+/.exec(rest))) tokens.push({ kind: "number", value: parseInt(m[0], 16), at: i });
      else if ((m = /^(\d+(?:\.\d+)?)\s?(milliseconds?|seconds?|minutes?|hours?|days?|ms|sec|min|hrs?|s|m|h|d)\b/.exec(rest)) && !/^\d+\s(m|h|d|s)\b/.test(rest)) tokens.push({ kind: "span", value: Number(m[1]) * UNITS[m[2]], at: i });
      else if ((m = /^\d+(?:\.(?!\.)\d*)?(?:[eE][+-]?\d+)?/.exec(rest))) tokens.push({ kind: "number", value: Number(m[0]), real: /[.eE]/.test(m[0]), at: i });
      else if ((m = /^!?in~/.exec(rest))) tokens.push({ kind: "word", value: m[0], at: i });
      else if ((m = /^![a-z_]+\b|^\$?[A-Za-z_][A-Za-z0-9_]*(?:-[a-z]+)?/.exec(rest))) {
        let word = m[0];
        if (word.includes("-") && !HYPHENS.includes(word)) word = word.split("-")[0];
        tokens.push({ kind: "word", value: word, at: i });
        i += word.length;
        continue;
      } else if ((m = /^(==|!=|=~|!~|<=|>=|<>|=>|\.\.|[|()[\]{},=<>+\-*/%;.:?])/.exec(rest))) tokens.push({ kind: "symbol", value: m[0] === "<>" ? "!=" : m[0], at: i });
      else throw new KqlError(`I don't understand "${text[i]}"`, i);
      i += m[0].length;
    }
    tokens.push({ kind: "end", value: "end of query", at: text.length });
    return tokens;
  }

  // ---------- 2. Parser (recursive descent) ----------
  const TEXT_OPS = ["contains", "contains_cs", "startswith", "startswith_cs", "endswith", "endswith_cs", "has", "has_cs", "hasprefix", "hasprefix_cs", "hassuffix", "hassuffix_cs", "matches"];
  const LIST_OPS = ["has_any", "has_all"];
  const AGGREGATES = ["count", "countif", "dcount", "dcountif", "count_distinct", "sum", "sumif", "avg", "avgif", "min", "minif", "max", "maxif", "make_set", "makeset", "make_set_if", "make_list", "makelist", "make_list_if", "arg_max", "arg_min", "argmax", "argmin", "take_any", "any", "take_anyif", "anyif", "stdev", "stdevif", "variance", "percentile", "make_bag"];
  const JOINS = { inner: "inner", innerunique: "innerunique", leftouter: "leftouter", rightouter: "rightouter", fullouter: "fullouter", leftanti: "leftanti", anti: "leftanti", leftantisemi: "leftanti", leftsemi: "leftsemi", rightanti: "rightanti", rightantisemi: "rightanti", rightsemi: "rightsemi" };
  const TAKES_QUERY = ["toscalar", "materialize", "view"];

  function parse(text) {
    const tokens = tokenize(text);
    let pos = 0;
    const peek = (offset = 0) => tokens[Math.min(pos + offset, tokens.length - 1)];
    const isSymbol = (v, offset = 0) => peek(offset).kind === "symbol" && peek(offset).value === v;
    const isWord = (v, offset = 0) => peek(offset).kind === "word" && peek(offset).value === v;
    const fail = (wanted) => { throw new KqlError(`Expected ${wanted} but found "${peek().value}"`, peek().at); };
    const symbol = (v) => { if (!isSymbol(v)) fail(`"${v}"`); pos += 1; };
    const takeSymbol = (v) => { if (isSymbol(v)) { pos += 1; return true; } return false; };
    const takeWord = (v) => { if (isWord(v)) { pos += 1; return true; } return false; };
    const word = (wanted = "a name") => { if (peek().kind !== "word") fail(wanted); pos += 1; return tokens[pos - 1].value; };
    const string = () => { if (peek().kind !== "string") fail("text in quotes"); pos += 1; return tokens[pos - 1].value; };
    const number = () => { if (peek().kind !== "number") fail("a number"); pos += 1; return tokens[pos - 1].value; };
    const list = (read) => { const out = [read()]; while (takeSymbol(",")) out.push(read()); return out; };
    // A column can be written Name or ["Name with spaces"].
    const column = () => { if (takeSymbol("[")) { const name = string(); symbol("]"); return name; } return word("a column"); };
    // Settings such as kind=inner or hint.strategy=shuffle, written before the main part of an operator.
    function settings() {
      const found = {};
      while (peek().kind === "word") {
        let ahead = 1;
        while (isSymbol(".", ahead) && peek(ahead + 1).kind === "word") ahead += 2;
        if (!isSymbol("=", ahead) || !["kind", "isfuzzy", "withsource", "hint", "flags", "bagexpansion", "with_itemindex"].includes(peek().value)) break;
        const name = peek().value;
        pos += ahead + 1;
        found[name] = peek().value;
        pos += 1;
        takeSymbol(",");
      }
      return found;
    }
    const type = () => { if (takeWord("typeof")) { symbol("("); const t = word(); symbol(")"); return t; } return word("a type"); };

    function json() {
      // dynamic(...) holds plain JSON, with single quotes allowed too.
      if (takeSymbol("[")) { const out = []; while (!isSymbol("]")) { out.push(json()); if (!takeSymbol(",")) break; } symbol("]"); return out; }
      if (takeSymbol("{")) { const out = {}; while (!isSymbol("}")) { const key = peek().kind === "string" ? string() : word(); symbol(":"); out[key] = json(); if (!takeSymbol(",")) break; } symbol("}"); return out; }
      if (takeSymbol("-")) return -json();
      const t = peek();
      if (["string", "number", "date", "literal"].includes(t.kind)) { pos += 1; return t.value; }
      if (t.kind === "word" && ["true", "false", "null"].includes(t.value)) { pos += 1; return JSON.parse(t.value); }
      return fail("a value");
    }
    function primary() {
      const t = peek();
      let node;
      if (["string", "number", "date", "literal"].includes(t.kind)) {
        pos += 1;
        let value = t.value;
        while (t.kind === "string" && peek().kind === "string") { value += peek().value; pos += 1; } // "a" "b" is one text
        node = { op: "value", value, real: t.real };
      } else if (t.kind === "span") { pos += 1; node = { op: "value", value: new Span(t.value) }; }
      else if (takeSymbol("-")) return { op: "negate", of: primary() };
      else if (takeSymbol("+")) return primary();
      else if (takeSymbol("(")) { node = startsQuery() ? { op: "query", query: pipeline() } : or(); symbol(")"); }
      else if (isSymbol("[") && peek(1).kind === "string") node = { op: "column", name: column(), at: t.at };
      else if (takeSymbol("*")) return { op: "star" };
      else if (t.kind !== "word") fail("a value or column");
      else {
        pos += 1;
        if (t.value === "true" || t.value === "false" || t.value === "null") return { op: "value", value: JSON.parse(t.value) };
        if (!isSymbol("(")) node = { op: "column", name: t.value, at: t.at };
        else {
          pos += 1;
          if (t.value === "dynamic") { const value = json(); symbol(")"); node = { op: "value", value }; }
          else if (TAKES_QUERY.includes(t.value)) { const query = pipeline(); symbol(")"); node = { op: "query", query, scalar: t.value === "toscalar" }; }
          else {
            const args = [];
            while (!isSymbol(")")) {
              if (peek().kind === "word" && isSymbol("=", 1)) { const name = word(); pos += 1; args.push({ op: "named", name, value: or() }); }
              else if (peek().kind === "word" && isSymbol("|", 1)) args.push({ op: "query", query: pipeline() });
              else if (isWord("typeof")) args.push({ op: "value", value: type() });
              else args.push(or());
              if (!takeSymbol(",")) break;
            }
            symbol(")");
            node = { op: "call", name: t.value, args, at: t.at };
          }
        }
      }
      // Reaching inside a value: Details.user, Items[0], Bag["key"]
      for (;;) {
        if (isSymbol(".") && (peek(1).kind === "word" || isSymbol("[", 1))) {
          pos += 1;
          if (isSymbol("[")) continue;
          const name = word();
          node = isSymbol("(") ? (pos -= 1, primary()) : { op: "path", of: node, key: { op: "value", value: name } };
        } else if (isSymbol("[")) { pos += 1; const key = or(); symbol("]"); node = { op: "path", of: node, key }; } else return node;
      }
    }
    const startsQuery = () => (peek().kind === "word" && (isSymbol("|", 1) || isWord("union") || isWord("datatable") || isWord("range") || isWord("print"))) || (isSymbol("(") && peek(1).kind === "word" && isSymbol("|", 2));
    function chain(next, symbols) {
      return () => {
        let left = next();
        while (peek().kind === "symbol" && symbols.includes(peek().value)) { const op = peek().value; pos += 1; left = { op, left, right: next() }; }
        return left;
      };
    }
    const product = chain(primary, ["*", "/", "%"]);
    const sum = chain(product, ["+", "-"]);
    function members() {
      // The right side of in, has_any and has_all: values, a list, or the first column of a query.
      if (!takeSymbol("(")) return { items: [primary()], query: null };
      const query = startsQuery() ? pipeline() : null;
      const items = query ? null : isSymbol(")") ? [] : list(() => (startsQuery() ? { op: "query", query: pipeline() } : or()));
      symbol(")");
      return { items, query };
    }
    function comparison() {
      const left = sum();
      const t = peek();
      if (t.kind === "symbol" && ["==", "!=", "=~", "!~", "<", ">", "<=", ">="].includes(t.value)) { pos += 1; return { op: t.value, left, right: sum() }; }
      if (t.kind !== "word") return left;
      const not = t.value[0] === "!";
      const name = t.value.replace("!", "");
      if (name === "in" || name === "in~") { pos += 1; return { op: "in", not, loose: name === "in~", left, ...members() }; }
      if (LIST_OPS.includes(name)) { pos += 1; return { op: "hasmany", every: name === "has_all", not, left, ...members() }; }
      if (name === "between") { pos += 1; symbol("("); const low = sum(); symbol(".."); const high = sum(); symbol(")"); return { op: "between", not, left, low, high }; }
      if (TEXT_OPS.includes(name)) {
        pos += 1;
        if (name === "matches" && !takeWord("regex")) fail('"regex"');
        return { op: "text", how: name.replace("_cs", ""), exact: name.endsWith("_cs"), not, left, right: sum() };
      }
      return left;
    }
    function and() { let left = comparison(); while (takeWord("and")) left = { op: "and", left, right: comparison() }; return left; }
    function or() { let left = and(); while (takeWord("or")) left = { op: "or", left, right: and() }; return left; }

    function nameFor(value) {
      if (value.op === "column") return value.name;
      if (value.op === "path") { const base = nameFor(value.of); return value.key.op === "value" && base ? `${base}_${value.key.value}` : "Column1"; }
      if (value.op !== "call") return "Column1";
      const first = value.args[0] ? nameFor(value.args[0]) : "";
      if (["bin", "tostring", "toint", "tolong", "todatetime", "tolower", "toupper", "take_any", "any"].includes(value.name)) return first === "Column1" ? `${value.name}_` : first;
      return `${value.name.replace(/^makeset/, "set").replace(/^make_(set|list)/, "$1")}_${first === "Column1" ? "" : first}`;
    }
    function named() {
      if (peek().kind === "word" && isSymbol("=", 1)) { const name = word(); pos += 1; return { name, value: or() }; }
      if (isSymbol("[") && peek(1).kind === "string" && isSymbol("]", 2) && isSymbol("=", 3)) { const name = column(); pos += 1; return { name, value: or() }; }
      if (isSymbol("(")) { // (a, b) = arg_max(...)
        let ahead = 1;
        while (peek(ahead).kind === "word" && isSymbol(",", ahead + 1)) ahead += 2;
        if (peek(ahead).kind === "word" && isSymbol(")", ahead + 1) && isSymbol("=", ahead + 2)) { pos += 1; const names = list(() => word()); symbol(")"); symbol("="); return { name: names[0], names, value: or() }; }
      }
      const value = or();
      return { name: nameFor(value), value, plain: true };
    }
    const patternColumn = () => { let name = isSymbol("*") ? "" : column(); while (takeSymbol("*")) name += "*"; if (peek().kind === "word" && name.endsWith("*") && peek(-1).at + 1 === peek().at) name += word(); return name || fail("a column"); };
    const order = () => { const value = or(); const up = takeWord("asc") ? true : (takeWord("desc"), false); if (takeWord("nulls")) { const where = word(); return { value, up, nulls: where }; } return { value, up }; };

    function step() {
      const at = peek().at;
      const name = word("an operator such as where or summarize");
      switch (name) {
        case "where": case "filter": settings(); return { name: "where", test: or() };
        case "extend": case "project": return { name, columns: name === "project" && ["|", ")", ";"].some((v) => isSymbol(v)) ? [] : list(named) };
        case "project-away": case "project-keep": return { name, columns: list(patternColumn) };
        case "project-reorder": return { name, columns: list(() => { const c = patternColumn(); takeWord("asc") || takeWord("desc"); return c; }) };
        case "project-rename": return { name, columns: list(() => { const to = column(); symbol("="); return [to, column()]; }) };
        case "distinct": return { name, columns: takeSymbol("*") ? "*" : list(named) };
        case "count": case "getschema": return { name };
        case "take": case "limit": case "sample": return { name: "take", n: peek().kind === "word" ? { op: "column", name: word() } : number() };
        case "summarize": {
          settings();
          const aggregates = isWord("by") ? [] : list(named);
          return { name, aggregates, by: takeWord("by") ? list(named) : [] };
        }
        case "order": case "sort": settings(); if (!takeWord("by")) fail('"by"'); return { name: "order", keys: list(order) };
        case "top": { const n = peek().kind === "word" ? { op: "column", name: word() } : number(); if (!takeWord("by")) fail('"by"'); return { name, n, keys: list(order) }; }
        case "join": case "lookup": {
          const kind = settings().kind || (name === "lookup" ? "leftouter" : "innerunique");
          if (!JOINS[kind]) throw new KqlError(`Join kind "${kind}" is not supported here`, at);
          const right = source();
          if (!takeWord("on")) fail('"on"');
          const conditions = list(or).flatMap(function split(c) { return c.op === "and" ? [...split(c.left), ...split(c.right)] : [c]; });
          const on = conditions.map((left) => {
            if (left.op === "column") return [left.name, left.name];
            const side = (n) => (n.op === "path" && n.of.op === "column" && ["$left", "$right"].includes(n.of.name) ? [n.of.name, n.key.value] : null);
            const pairs = left.op === "==" ? [side(left.left), side(left.right)] : [];
            if (!pairs[0] || !pairs[1]) throw new KqlError("Join on a column, or on $left.a == $right.b", at);
            return pairs[0][0] === "$left" ? [pairs[0][1], pairs[1][1]] : [pairs[1][1], pairs[0][1]];
          });
          return { name: "join", kind: JOINS[kind], lookup: name === "lookup", right, on };
        }
        case "union": { const s = settings(); return { name, inner: s.kind === "inner", label: s.withsource, tables: list(source) }; }
        case "mv-expand": case "mvexpand": {
          const s = settings();
          const columns = list(() => { const c = named(); return { ...c, type: takeWord("to") ? type() : null }; });
          const limit = takeWord("limit") ? number() : null;
          return { name: "mv-expand", columns, limit, index: s.with_itemindex };
        }
        case "mv-apply": {
          settings();
          const columns = list(() => { const c = named(); return { ...c, type: takeWord("to") ? type() : null }; });
          if (takeWord("limit")) number();
          if (!takeWord("on")) fail('"on"');
          symbol("("); const steps = [step()]; while (takeSymbol("|")) steps.push(step()); symbol(")");
          return { name, columns, steps };
        }
        case "parse": case "parse-where": {
          const kind = settings().kind || "simple";
          const from = or();
          if (!takeWord("with")) fail('"with"');
          const parts = [];
          while (!isSymbol("|") && !isSymbol(")") && !isSymbol(";") && peek().kind !== "end") {
            if (takeSymbol("*")) parts.push({ skip: true });
            else if (peek().kind === "string") parts.push({ text: string() });
            else { const n = column(); parts.push({ name: n, type: takeSymbol(":") ? word() : "string" }); }
          }
          return { name: "parse", kind, only: name === "parse-where", from, parts };
        }
        case "serialize": return { name, columns: ["|", ")", ";"].some((v) => isSymbol(v)) || peek().kind === "end" ? [] : list(named) };
        case "as": settings(); return { name, label: word() };
        case "render": while (!isSymbol("|") && !isSymbol(")") && !isSymbol(";") && peek().kind !== "end") pos += 1; return { name };
        case "invoke": case "evaluate": { settings(); const call = primary(); return { name, call, at }; }
        case "make-series": {
          settings();
          const aggregates = list(() => { const a = named(); if (takeWord("default")) { symbol("="); a.fallback = primary(); } return a; });
          if (!takeWord("on")) fail('"on"');
          const axis = or();
          let from = null; let to = null;
          if (takeWord("from")) from = sum();
          if (takeWord("to")) to = sum();
          if (takeWord("in")) { word(); symbol("("); from = or(); symbol(","); to = or(); symbol(","); const size = or(); symbol(")"); return { name, aggregates, axis, from, to, size, by: takeWord("by") ? list(named) : [] }; }
          if (!takeWord("step")) fail('"step"');
          const size = sum();
          return { name, aggregates, axis, from, to, size, by: takeWord("by") ? list(named) : [] };
        }
        default: throw new KqlError(`The operator "${name}" is not supported here`, at);
      }
    }

    // Where rows come from: a table, a query in brackets, a function, or rows typed into the query.
    function source() {
      const at = peek().at;
      if (takeSymbol("(")) { const q = pipeline(); symbol(")"); return q; }
      if (isWord("union")) return pipeline();
      const name = word("a table name");
      if (name === "datatable" && isSymbol("(")) {
        pos += 1;
        const columns = isSymbol(")") ? [] : list(() => { const n = column(); symbol(":"); return [n, word()]; });
        symbol(")"); symbol("[");
        const values = [];
        while (!isSymbol("]")) { values.push(or()); if (!takeSymbol(",")) break; }
        symbol("]");
        return { typed: { columns, values }, at, steps: [] };
      }
      if (name === "externaldata" && isSymbol("(")) {
        pos += 1; const columns = list(() => { const n = column(); symbol(":"); return [n, word()]; }); symbol(")"); symbol("["); list(or); symbol("]");
        if (takeWord("with")) { symbol("("); while (!takeSymbol(")")) pos += 1; }
        return { outside: columns, at, steps: [] };
      }
      if (name === "materialize" || name === "view") { symbol("("); if (name === "view" && takeSymbol(")")) { symbol("{"); const q = body(); symbol("}"); return q; } const q = pipeline(); symbol(")"); return q; }
      if (["workspace", "app", "cluster", "database", "table"].includes(name) && isSymbol("(")) { pos += 1; const label = or(); symbol(")"); if (takeSymbol(".")) return source(); return { table: String(label.value), at, steps: [] }; }
      if (isSymbol("(")) { pos -= 1; return { call: primary(), at, steps: [] }; }
      if (takeSymbol("*")) return { table: `${name}*`, at, steps: [] };
      return { table: name, at, steps: [] };
    }
    function pipeline() {
      const at = peek().at;
      let start;
      if (isWord("union") || (isWord("range") && peek(1).kind === "word") || (isWord("print") && !isSymbol("|", 1))) {
        const name = word();
        if (name === "union") { pos -= 1; start = { table: null, at, steps: [step()] }; }
        else if (name === "print") start = { typed: { print: list(named) }, at, steps: [] };
        else { const n = word(); if (!takeWord("from")) fail('"from"'); const from = sum(); if (!takeWord("to")) fail('"to"'); const to = sum(); if (!takeWord("step")) fail('"step"'); start = { typed: { range: [n, from, to, sum()] }, at, steps: [] }; }
      } else start = source();
      const steps = [...start.steps];
      while (takeSymbol("|")) steps.push(step());
      return start.steps.length && start.table !== null ? { inner: start, at, steps: steps.slice(start.steps.length) } : { ...start, at, steps };
    }
    // Statements: any number of lets, then the query itself.
    function letList() {
      const lets = [];
      while (isWord("let") || isWord("set") || isWord("declare")) {
        if (!takeWord("let")) { while (!isSymbol(";")) { if (peek().kind === "end") fail('";"'); pos += 1; } pos += 1; continue; }
        const name = word();
        symbol("=");
        if (takeWord("view")) pos += 0;
        const isFunction = isSymbol("(") && (isSymbol(")", 1) ? isSymbol("{", 2) : peek(1).kind === "word" && isSymbol(":", 2));
        if (isFunction) {
          symbol("(");
          const params = [];
          while (!isSymbol(")")) {
            const p = { name: word() }; symbol(":");
            if (takeSymbol("(")) { while (!takeSymbol(")")) pos += 1; p.table = true; } else word();
            if (takeSymbol("=")) p.value = or();
            params.push(p);
            if (!takeSymbol(",")) break;
          }
          symbol(")"); symbol("{");
          lets.push({ name, params, body: body() });
          symbol("}");
        } else if (isWord("materialize") || isWord("externaldata") || isWord("datatable") || isWord("union") || isWord("range") || startsQuery() || (isSymbol("(") && isWord("union", 1)) || queryAhead()) lets.push({ name, query: pipeline() });
        else lets.push({ name, value: or() });
        while (takeSymbol(";")) pos += 0;
      }
      return lets;
    }
    // Is the next statement a query? Look for a pipe before the semicolon, outside any brackets.
    function queryAhead() {
      let depth = 0;
      for (let k = 0; pos + k < tokens.length; k += 1) {
        const t = peek(k);
        if (t.kind === "end") return false;
        if (t.kind !== "symbol") continue;
        if ("([{".includes(t.value)) depth += 1;
        else if (")]}".includes(t.value)) { depth -= 1; if (depth < 0) return false; } else if (depth === 0 && t.value === ";") return false;
        else if (depth === 0 && t.value === "|") return true;
      }
      return false;
    }
    function body() {
      const lets = letList();
      const out = queryAhead() || isWord("union") || isWord("datatable") || (peek().kind === "word" && (isSymbol("}", 1) || (isSymbol(";", 1) && isSymbol("}", 2)))) ? { lets, query: pipeline() } : { lets, value: or() };
      takeSymbol(";");
      return out;
    }
    const lets = letList();
    if (peek().kind === "end") fail("a query after the let statements");
    const query = pipeline();
    while (takeSymbol(";")) pos += 0;
    if (peek().kind !== "end") fail('"|" or the end of the query');
    return { lets, query };
  }

  // ---------- 3. Evaluator ----------
  const plain = (v) => (v instanceof Date ? v.getTime() : v instanceof Span ? v.ms : v);
  const nothing = (v) => v === null || v === undefined;
  const textOf = (v) => (nothing(v) ? "" : v instanceof Date ? v.toISOString() : v instanceof Span ? spanText(v) : typeof v === "object" ? JSON.stringify(v) : String(v));
  const spanText = (v) => { const s = Math.round(v.ms / 1000); return `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; };
  function bin(value, size) {
    if (nothing(value)) return null;
    const step = plain(size);
    const floor = Math.floor(plain(value) / step) * step;
    return value instanceof Date ? new Date(floor) : value instanceof Span ? new Span(floor) : floor;
  }
  // Kusto writes "ignore case" as (?i) at the front. JavaScript uses a flag.
  const patterns = new Map();
  function pattern(text) {
    if (!patterns.has(text)) {
      const flags = /^\(\?([ims]+)\)/.exec(text);
      const rest = flags ? text.slice(flags[0].length) : text;
      patterns.set(text, new RegExp(rest.replace(/\(\?P</g, "(?<"), flags ? [...new Set(flags[1])].join("") : ""));
    }
    return patterns.get(text);
  }
  const numberOf = (v) => { if (nothing(v) || v === "") return null; const n = Number(plain(v)); return Number.isNaN(n) ? null : n; };
  const whole = (v) => { const n = typeof v === "string" ? parseFloat(v) : numberOf(v); return n === null || Number.isNaN(n) ? null : Math.trunc(n); };
  const toJson = (v) => { if (typeof v !== "string") return v ?? null; try { return JSON.parse(v); } catch (e) { return v; } };
  const dateOf = (v) => { if (v instanceof Date) return v; if (nothing(v) || v === "") return null; const d = new Date(typeof v === "number" ? v : /[zZ]|[+-]\d\d:?\d\d$/.test(v) || !/[T ]\d/.test(v) ? v : `${v.replace(" ", "T")}Z`); return Number.isNaN(d.getTime()) ? null : d; };
  const floorTo = (unit) => (v, n = 0) => {
    const d = dateOf(v); if (!d) return null;
    const [y, m, day] = [d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()];
    return new Date({ day: Date.UTC(y, m, day + n), week: Date.UTC(y, m, day - d.getUTCDay() + 7 * n), month: Date.UTC(y, m + n, 1), year: Date.UTC(y + n, 0, 1) }[unit]);
  };
  const endOf = (unit) => (v, n = 0) => { const d = floorTo(unit)(v, n + 1); return d && new Date(d.getTime() - 1); };
  const address = (text) => { const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?:\/(\d{1,2}))?$/.exec(textOf(text)); if (!m || m.slice(1, 5).some((x) => x > 255)) return null; return { value: m.slice(1, 5).reduce((s, x) => s * 256 + Number(x), 0), bits: m[5] === undefined ? 32 : Number(m[5]) }; };
  const inRange = (ip, range) => { const a = address(ip); const b = address(range); if (!a || !b) return null; const size = 2 ** (32 - Math.min(a.bits, b.bits)); return Math.floor(a.value / size) === Math.floor(b.value / size); };
  const PRIVATE = ["10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16"];
  const PARTS = { day: 864e5, hour: 36e5, minute: 6e4, second: 1e3, millisecond: 1, week: 6048e5 };
  const flat = (list) => list.flatMap((v) => (Array.isArray(v) ? flat(v) : [v]));
  const FUNCTIONS = {
    bin, floor: bin, strlen: (v) => textOf(v).length, tolower: (v) => textOf(v).toLowerCase(), toupper: (v) => textOf(v).toUpperCase(), tostring: textOf, tohex: (v) => Number(v).toString(16),
    toint: whole, tolong: whole, todouble: numberOf, toreal: numberOf, todecimal: numberOf, tobool: (v) => (nothing(v) || v === "" ? null : /^(true|1)$/i.test(textOf(v))), todatetime: dateOf, totimespan: (v) => (v instanceof Span ? v : null),
    parse_json: toJson, todynamic: toJson, toobject: toJson, dynamic: toJson,
    strcat: (...a) => a.map(textOf).join(""), strcat_delim: (by, ...a) => a.map(textOf).join(textOf(by)), strcat_array: (a, by) => (a || []).map(textOf).join(textOf(by)), strrep: (v, n) => textOf(v).repeat(n), reverse: (v) => [...textOf(v)].reverse().join(""),
    isempty: (v) => textOf(v) === "", isnotempty: (v) => textOf(v) !== "", isnull: nothing, isnotnull: (v) => !nothing(v), not: (v) => !v,
    round: (v, d = 0) => (nothing(v) ? null : Math.round(v * 10 ** d) / 10 ** d), abs: (v) => (v instanceof Span ? new Span(Math.abs(v.ms)) : Math.abs(v)), ceiling: Math.ceil, sqrt: Math.sqrt, exp: Math.exp, log: Math.log, log10: Math.log10, log2: Math.log2, pow: Math.pow, sign: Math.sign,
    min_of: (...a) => a.reduce((x, y) => (compare(y, x) < 0 ? y : x)), max_of: (...a) => a.reduce((x, y) => (compare(y, x) > 0 ? y : x)),
    array_length: (v) => (Array.isArray(v) ? v.length : null), array_concat: (...a) => a.flatMap((x) => x || []), array_slice: (a, s, e) => (a || []).slice(s, e === -1 ? undefined : e + 1), array_index_of: (a, v) => (a || []).findIndex((x) => plain(x) === plain(v)),
    array_sort_asc: (a) => [...(a || [])].sort(compare), array_sort_desc: (a) => [...(a || [])].sort((x, y) => compare(y, x)), pack_array: (...a) => a, set_has_element: (a, v) => (a || []).some((x) => plain(x) === plain(v)),
    set_union: (...a) => [...new Set(a.flat())], set_intersect: (a, b) => [...new Set(a || [])].filter((x) => (b || []).includes(x)), set_difference: (a, b) => [...new Set(a || [])].filter((x) => !(b || []).includes(x)),
    pack: (...a) => Object.fromEntries(a.flatMap((_, i) => (i % 2 ? [] : [[textOf(a[i]), a[i + 1] ?? null]]))), bag_keys: (b) => (b && typeof b === "object" ? Object.keys(b) : null), bag_merge: (...a) => Object.assign({}, ...a.reverse()),
    split: (v, by, i) => (i === undefined ? textOf(v).split(by) : [textOf(v).split(by)[i] || ""]), substring: (v, s, n) => textOf(v).substr(s, n), indexof: (v, w) => textOf(v).indexOf(textOf(w)),
    extract: (text, group, v) => { const m = pattern(text).exec(textOf(v)); return m ? m[group] || "" : ""; },
    extract_all: (text, v) => { const p = pattern(text); return [...textOf(v).matchAll(new RegExp(p.source, `${p.flags.replace("g", "")}g`))].map((m) => (m.length <= 2 ? m[1] ?? m[0] : m.slice(1))); },
    replace_string: (v, a, b) => textOf(v).split(a).join(b), replace_regex: (v, p, b) => textOf(v).replace(new RegExp(pattern(p).source, `${pattern(p).flags}g`), textOf(b).replace(/\\(\d)/g, "$$$1")), replace: (p, b, v) => FUNCTIONS.replace_regex(v, p, b),
    trim: (p, v) => textOf(v).replace(new RegExp(`^(?:${pattern(p).source})`), "").replace(new RegExp(`(?:${pattern(p).source})$`), ""), trim_start: (p, v) => textOf(v).replace(new RegExp(`^(?:${pattern(p).source})`), ""), trim_end: (p, v) => textOf(v).replace(new RegExp(`(?:${pattern(p).source})$`), ""),
    countof: (v, w, kind) => (kind === "regex" ? [...textOf(v).matchAll(new RegExp(pattern(w).source, "g"))].length : textOf(v).split(w).length - 1),
    hourofday: (v) => dateOf(v)?.getUTCHours() ?? null, dayofweek: (v) => { const d = dateOf(v); return d ? new Span(d.getUTCDay() * 864e5) : null; }, dayofmonth: (v) => dateOf(v)?.getUTCDate() ?? null, monthofyear: (v) => { const d = dateOf(v); return d ? d.getUTCMonth() + 1 : null; }, getmonth: (v) => FUNCTIONS.monthofyear(v), getyear: (v) => dateOf(v)?.getUTCFullYear() ?? null,
    startofday: floorTo("day"), startofweek: floorTo("week"), startofmonth: floorTo("month"), startofyear: floorTo("year"), endofday: endOf("day"), endofweek: endOf("week"), endofmonth: endOf("month"),
    datetime_diff: (part, a, b) => { const [x, y] = [dateOf(a), dateOf(b)]; if (!x || !y) return null; if (part === "month") return (x.getUTCFullYear() - y.getUTCFullYear()) * 12 + x.getUTCMonth() - y.getUTCMonth(); if (part === "year") return x.getUTCFullYear() - y.getUTCFullYear(); return Math.floor(x / PARTS[part]) - Math.floor(y / PARTS[part]); },
    datetime_add: (part, n, v) => { const d = dateOf(v); if (!d) return null; if (part === "month") return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds())); return new Date(d.getTime() + n * PARTS[part]); },
    format_datetime: (v, f) => { const d = dateOf(v); if (!d) return ""; const two = (n) => String(n).padStart(2, "0"); return f.replace(/yyyy|MM|dd|HH|mm|ss/g, (k) => ({ yyyy: d.getUTCFullYear(), MM: two(d.getUTCMonth() + 1), dd: two(d.getUTCDate()), HH: two(d.getUTCHours()), mm: two(d.getUTCMinutes()), ss: two(d.getUTCSeconds()) }[k])); },
    make_datetime: (y, m, d, h = 0, mi = 0, s = 0) => new Date(Date.UTC(y, m - 1, d, h, mi, s)),
    ipv4_is_private: (v) => (address(v) ? PRIVATE.some((r) => inRange(v, r)) : null), ipv4_is_in_range: inRange, ipv4_is_match: inRange, ipv4_is_in_any_range: (v, ...r) => (address(v) ? flat(r).some((x) => inRange(v, x)) : null), ipv4_compare: (a, b) => { const [x, y] = [address(a), address(b)]; return x && y ? Math.sign(x.value - y.value) : null; }, parse_ipv4: (v) => address(v)?.value ?? null,
    parse_url: (v) => { try { const u = new URL(textOf(v)); return { Scheme: u.protocol.slice(0, -1), Host: u.hostname, Port: u.port, Path: u.pathname, Username: u.username, Password: u.password, "Query Parameters": Object.fromEntries(u.searchParams), Fragment: u.hash.slice(1) }; } catch (e) { return { Scheme: "", Host: "", Port: "", Path: "", "Query Parameters": {}, Fragment: "" }; } },
    url_decode: (v) => { try { return decodeURIComponent(textOf(v)); } catch (e) { return textOf(v); } }, url_encode: (v) => encodeURIComponent(textOf(v)),
    base64_decode_tostring: (v) => { try { return new TextDecoder().decode(Uint8Array.from(atob(textOf(v)), (c) => c.charCodeAt(0))); } catch (e) { return ""; } }, base64_encode_tostring: (v) => btoa(String.fromCharCode(...new TextEncoder().encode(textOf(v)))),
    gettype: (v) => (nothing(v) ? "null" : v instanceof Date ? "datetime" : v instanceof Span ? "timespan" : Array.isArray(v) ? "array" : typeof v === "object" ? "dictionary" : typeof v === "number" ? (Number.isInteger(v) ? "long" : "real") : typeof v === "boolean" ? "bool" : "string")
  };
  Object.assign(FUNCTIONS, { bag_pack: FUNCTIONS.pack, pack_dictionary: FUNCTIONS.pack, isnan: Number.isNaN, base64_decodestring: FUNCTIONS.base64_decode_tostring, extractjson: (p, v) => { const j = toJson(v); return p.replace(/^\$\.?/, "").split(/[.[\]"']+/).filter(Boolean).reduce((o, k) => (nothing(o) ? null : o[k] ?? null), j); } });
  // Older spellings that many public rules still use.
  Object.assign(FUNCTIONS, { notempty: FUNCTIONS.isnotempty, parsejson: toJson, arraylength: FUNCTIONS.array_length, parseurl: FUNCTIONS.parse_url, string_size: (v) => new TextEncoder().encode(textOf(v)).length,
    parse_urlquery: (v) => ({ "Query Parameters": Object.fromEntries(new URLSearchParams(textOf(v))) }), indexof_regex: (v, p) => textOf(v).search(pattern(p)),
    range: (a, b, by = 1) => { const out = []; for (let x = plain(a); x <= plain(b) && out.length < 1e5; x += plain(by)) out.push(a instanceof Date ? new Date(x).toISOString() : x); return out; },
    datetime_part: (part, v) => { const d = dateOf(v); return d ? { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), hour: d.getUTCHours(), minute: d.getUTCMinutes(), second: d.getUTCSeconds() }[part.toLowerCase()] ?? null : null; } });
  const escaped = (v) => v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // "has" looks for whole words: the text on both sides must not be a letter or number.
  const hasTerm = (text, term, front = true, back = true) => term === "" || new RegExp(`${front ? "(?<![\\p{L}\\p{N}])" : ""}${escaped(term)}${back ? "(?![\\p{L}\\p{N}])" : ""}`, "u").test(text);

  function reach(value, key) {
    const v = typeof value === "string" && /^\s*[[{]/.test(value) ? toJson(value) : value;
    if (nothing(v) || typeof v !== "object" || v instanceof Date) return null;
    if (Array.isArray(v)) return v[key < 0 ? v.length + key : key] ?? null;
    return Object.prototype.hasOwnProperty.call(v, key) ? v[key] : null;
  }
  // The values on the right of in (...), with lists and one-column queries opened up.
  function members(node, row, scope) {
    if (node.query) return firstColumn(run(node.query, scope));
    return node.items.flatMap((i) => {
      if (i.op === "query") return firstColumn(run(i.query, scope));
      if (i.op === "column" && !Object.prototype.hasOwnProperty.call(row, i.name) && (scope.views.has(i.name) || scope.tables[i.name])) return firstColumn(run({ table: i.name, steps: [] }, scope));
      if (i.op === "call" && scope.functions.has(i.name)) { const r = callFunction(i, row, scope); return r && r.rows ? firstColumn(r) : r; }
      const v = evaluate(i, row, scope);
      return Array.isArray(v) ? v : [v];
    });
  }
  function callFunction(node, row, scope) {
    const f = scope.functions.get(node.name);
    const inner = { ...scope, values: new Map(scope.values), views: new Map(scope.views), functions: new Map(scope.functions) };
    f.params.forEach((p, i) => {
      const given = node.args.find((a) => a.op === "named" && a.name === p.name)?.value || (node.args[i]?.op === "named" ? null : node.args[i]) || p.value;
      if (!given) throw new KqlError(`${node.name}() needs a value for ${p.name}`, node.at);
      if (p.table) inner.views.set(p.name, run(given.op === "query" ? given.query : { table: given.name, steps: [] }, scope));
      else inner.values.set(p.name, evaluate(given, row, scope));
    });
    define(f.body.lets, inner);
    return f.body.query ? run(f.body.query, inner) : evaluate(f.body.value, row, inner);
  }

  function evaluate(node, row, scope) {
    const go = (n) => evaluate(n, row, scope);
    switch (node.op) {
      case "value": return node.value;
      case "named": return go(node.value);
      case "negate": { const v = go(node.of); return v instanceof Span ? new Span(-v.ms) : -v; }
      case "path": return reach(go(node.of), go(node.key));
      case "query": { const t = run(node.query, scope); const v = t.rows.length ? t.rows[0][t.columns[0]] : null; return node.scalar ? v : firstColumn(t); }
      case "column":
        if (Object.prototype.hasOwnProperty.call(row, node.name)) return row[node.name];
        if (scope.values.has(node.name)) return scope.values.get(node.name);
        throw new KqlError(`There is no column named "${node.name}". Columns here: ${Object.keys(row).join(", ")}`, node.at);
      case "call": {
        const { name, args } = node;
        if (AGGREGATES.includes(name)) throw new KqlError(`${name}() only works inside summarize`, node.at);
        if (scope.functions.has(name)) { const r = callFunction(node, row, scope); return r && r.rows && r.columns ? firstColumn(r) : r; }
        if (name === "iff" || name === "iif") return go(args[0]) ? go(args[1]) : go(args[2]);
        if (name === "case") { for (let i = 0; i + 1 < args.length; i += 2) if (go(args[i])) return go(args[i + 1]); return go(args[args.length - 1]); }
        if (name === "coalesce") { for (const a of args) { const v = go(a); if (!nothing(v) && v !== "") return v; } return null; }
        if (name === "now") return new Date(scope.now.getTime() + (args[0] ? plain(go(args[0])) : 0));
        if (name === "ago") return new Date(scope.now.getTime() - plain(go(args[0])));
        if (name === "column_ifexists" || name === "columnifexists") { const c = go(args[0]); return Object.prototype.hasOwnProperty.call(row, c) ? row[c] : go(args[1]); }
        if (name === "pack_all") return { ...row };
        if (WINDOW.includes(name)) return fromWindow(node, row, scope);
        if (!Object.prototype.hasOwnProperty.call(FUNCTIONS, name)) throw new KqlError(`The function ${name}() is not supported here`, node.at);
        return FUNCTIONS[name](...args.map(go));
      }
      case "and": return Boolean(go(node.left)) && Boolean(go(node.right));
      case "or": return Boolean(go(node.left)) || Boolean(go(node.right));
      case "in": {
        const left = go(node.left);
        const key = node.loose ? (v) => textOf(v).toLowerCase() : plain;
        const want = key(left);
        return members(node, row, scope).some((v) => key(v) === want) !== node.not;
      }
      case "hasmany": {
        const text = textOf(go(node.left)).toLowerCase();
        const terms = members(node, row, scope).map((v) => textOf(v).toLowerCase());
        return (node.every ? terms.every((t) => hasTerm(text, t)) : terms.some((t) => hasTerm(text, t))) !== node.not;
      }
      case "between": { const v = plain(go(node.left)); const low = go(node.low); const high = go(node.high); if (nothing(v)) return false; const top = high instanceof Span && low instanceof Date ? low.getTime() + high.ms : plain(high); return (v >= plain(low) && v <= top) !== node.not; }
      case "text": {
        const a = textOf(go(node.left)); const b = textOf(go(node.right));
        const x = node.exact ? a : a.toLowerCase(); const y = node.exact ? b : b.toLowerCase();
        const hit = { contains: () => x.includes(y), startswith: () => x.startsWith(y), endswith: () => x.endsWith(y), has: () => hasTerm(x, y), hasprefix: () => hasTerm(x, y, true, false), hassuffix: () => hasTerm(x, y, false, true), matches: () => pattern(b).test(a) }[node.how]();
        return hit !== node.not;
      }
      case "star": throw new KqlError("* only works inside arg_max, arg_min and count", node.at);
      default: break;
    }
    const left = go(node.left);
    const right = go(node.right);
    const a = plain(left);
    const b = plain(right);
    if (nothing(a) && nothing(b)) return null; // Kusto: comparing two empty values gives an empty answer, not true
    switch (node.op) {
      case "==": return a === b;
      case "!=": return a !== b;
      case "=~": return textOf(left).toLowerCase() === textOf(right).toLowerCase();
      case "!~": return textOf(left).toLowerCase() !== textOf(right).toLowerCase();
      default: break;
    }
    if (nothing(a) || nothing(b)) return ["<", ">", "<=", ">="].includes(node.op) ? false : null;
    switch (node.op) {
      case "<": return a < b;
      case ">": return a > b;
      case "<=": return a <= b;
      case ">=": return a >= b;
      case "*": return left instanceof Span || right instanceof Span ? new Span(a * b) : a * b;
      // Two whole numbers divide to a whole number in Kusto. 7 / 2 is 3.
      case "/": return left instanceof Span && right instanceof Span ? a / b : left instanceof Span ? new Span(a / b) : b === 0 ? null : Number.isInteger(a) && Number.isInteger(b) && !isReal(node) ? Math.trunc(a / b) : a / b;
      case "%": return b === 0 ? null : ((a % b) + Math.abs(b)) % Math.abs(b);
      case "+": return left instanceof Date || right instanceof Date ? new Date(a + b) : left instanceof Span ? new Span(a + b) : a + b;
      case "-": return left instanceof Date && right instanceof Date ? new Span(a - b) : left instanceof Date ? new Date(a - b) : left instanceof Span ? new Span(a - b) : a - b;
      default: throw new KqlError(`Unknown operation ${node.op}`);
    }
  }

  // Functions that look at the rows around this one, for sorted rows.
  const WINDOW = ["prev", "next", "row_number", "row_cumsum"];
  function fromWindow(node, row, scope) {
    const { rows, i } = scope.window || {};
    if (!rows) throw new KqlError(`${node.name}() works inside extend, after sorting the rows`, node.at);
    if (node.name === "row_number") return i + (node.args[0] ? evaluate(node.args[0], row, scope) : 1);
    if (node.name === "row_cumsum") { let total = 0; for (let k = 0; k <= i; k += 1) total += plain(evaluate(node.args[0], rows[k], scope)) || 0; return total; }
    const step = node.args[1] ? evaluate(node.args[1], row, scope) : 1;
    const other = rows[node.name === "prev" ? i - step : i + step];
    return other ? evaluate(node.args[0], other, { ...scope, window: null }) : node.args[2] ? evaluate(node.args[2], row, scope) : null;
  }

  // JavaScript has one kind of number, so 2.0 looks like 2. Kusto divides them differently.
  const REAL = ["todouble", "toreal", "todecimal", "avg", "avgif", "stdev", "stdevif", "variance", "sqrt", "log", "log2", "log10", "exp", "pow"];
  const isReal = (n) => Boolean(n && (n.real || (n.op === "call" && REAL.includes(n.name)) || (n.op === "negate" && isReal(n.of)) || (["+", "-", "*", "/"].includes(n.op) && (isReal(n.left) || isReal(n.right)))));

  const firstColumn = (table) => table.rows.map((r) => r[table.columns[0]]);
  const compare = (a, b) => { const x = plain(a); const y = plain(b); return x < y ? -1 : x > y ? 1 : 0; };
  const rowKey = (values) => JSON.stringify(values.map((v) => (v instanceof Date ? ["d", v.getTime()] : v instanceof Span ? ["s", v.ms] : v ?? null)));

  function aggregate(node, rows, scope) {
    if (node.op !== "call") {
      if (node.left) return evaluate({ ...node, left: { op: "value", value: aggregate(node.left, rows, scope), real: isReal(node.left) }, right: { op: "value", value: aggregate(node.right, rows, scope), real: isReal(node.right) } }, {}, scope);
      if (node.op === "value") return node.value;
      if (node.op === "path") return reach(aggregate(node.of, rows, scope), node.key.value);
      if (node.op === "column" && scope.values.has(node.name)) return scope.values.get(node.name);
      throw new KqlError("summarize needs a function such as count() or dcount()", node.at);
    }
    if (!AGGREGATES.includes(node.name)) return evaluate({ ...node, args: node.args.map((a) => ({ op: "value", value: aggregate(a, rows, scope) })) }, {}, scope);
    const conditional = /if$/.test(node.name);
    const name = { makeset: "make_set", makelist: "make_list", any: "take_any", make_set_if: "make_set", make_list_if: "make_list", take_anyif: "take_any", anyif: "take_any" }[node.name] || (conditional ? node.name.slice(0, -2) : node.name);
    const used = conditional ? rows.filter((r) => evaluate(node.args[name === "count" ? 0 : 1], r, scope)) : rows;
    if (name === "count") return used.length;
    const values = () => used.map((r) => evaluate(node.args[0], r, scope)).filter((v) => !nothing(v));
    const wrap = (n, list) => (list[0] instanceof Date ? new Date(n) : list[0] instanceof Span ? new Span(n) : n);
    const v = values();
    const limit = !conditional && node.args[1] ? evaluate(node.args[1], {}, scope) : Infinity;
    const average = (list) => list.reduce((s, x) => s + plain(x), 0) / list.length;
    switch (name) {
      case "dcount": case "count_distinct": return new Set(v.map((x) => rowKey([x]))).size;
      case "sum": return wrap(v.reduce((s, x) => s + plain(x), 0), v);
      case "avg": return v.length ? wrap(average(v), v) : null;
      case "min": return v.length ? v.reduce((a, b) => (compare(b, a) < 0 ? b : a)) : null;
      case "max": return v.length ? v.reduce((a, b) => (compare(b, a) > 0 ? b : a)) : null;
      case "take_any": return v.length ? v[0] : null;
      case "variance": case "stdev": { if (v.length < 2) return 0; const m = average(v); const s = v.reduce((t, x) => t + (plain(x) - m) ** 2, 0) / (v.length - 1); return name === "stdev" ? Math.sqrt(s) : s; }
      case "percentile": { const s = [...v].sort(compare); return s.length ? s[Math.max(0, Math.ceil((limit / 100) * s.length) - 1)] : null; }
      case "make_list": return v.map(simple).slice(0, limit);
      case "make_bag": return Object.assign({}, ...v);
      default: { const seen = new Map(); flat(v).forEach((x) => { if (!nothing(x)) seen.set(rowKey([x]), simple(x)); }); return [...seen.values()].slice(0, limit); }
    }
  }
  const simple = (v) => (v instanceof Date ? v.toISOString() : v instanceof Span ? spanText(v) : v);

  // One aggregate can make several columns: arg_max(Time, *) returns the whole newest row.
  function aggregateColumns(item, rows, columns, scope, keys) {
    const { value } = item;
    if (value.op === "call" && /^arg_?(max|min)$/.test(value.name)) {
      const sign = value.name.endsWith("max") ? 1 : -1;
      let best = null; let top = null;
      rows.forEach((r) => { const v = evaluate(value.args[0], r, scope); if (!nothing(v) && (nothing(top) || compare(v, top) * sign > 0)) { best = r; top = v; } });
      const first = value.args[0].op === "column" ? value.args[0].name : "Column1";
      const rest = value.args.slice(1).flatMap((a) => (a.op === "star" ? columns.filter((c) => c !== first && !keys.includes(c)).map((c) => [c, { op: "column", name: c }]) : [[a.op === "column" ? a.name : "Column2", a]]));
      const names = [item.plain ? first : item.name, ...rest.map((x, i) => (item.names && item.names[i + 1]) || x[0])];
      return names.map((n, i) => [n, i === 0 ? top : best ? evaluate(rest[i - 1][1], best, scope) : null]);
    }
    if (value.op === "call" && ["take_any", "any"].includes(value.name) && value.args.some((a) => a.op === "star")) return columns.filter((c) => !keys.includes(c)).map((c) => [c, rows[0] ? rows[0][c] : null]);
    return [[item.name, aggregate(value, rows, scope)]];
  }
  // Column names must not repeat: count_, count_1, count_2
  function uniqueNames(items) {
    const seen = new Set();
    return items.map((c, i) => { let n = c.name; if (c.plain) { for (let k = 1; seen.has(n); k += 1) n = `${c.name}${n === "Column1" ? i + 1 : k}`; } seen.add(n); return { ...c, name: n }; });
  }
  const matching = (columns, wanted) => { const p = new RegExp(`^${wanted.split("*").map(escaped).join(".*")}$`); return columns.filter((c) => p.test(c)); };
  const TYPED = { int: whole, long: whole, real: numberOf, double: numberOf, bool: FUNCTIONS.tobool, datetime: dateOf, dynamic: toJson, string: textOf };

  function apply(step, table, scope) {
    const { columns, rows } = table;
    const amount = (n) => (typeof n === "number" ? n : evaluate(n, {}, scope));
    switch (step.name) {
      case "where": return { columns, rows: rows.filter((r) => evaluate(step.test, r, scope)) };
      case "extend": case "serialize": {
        const items = uniqueNames(step.columns);
        const done = [];
        rows.forEach((r, i) => { const next = { ...r }; const here = { ...scope, window: { rows, i } }; items.forEach((c) => { next[c.name] = evaluate(c.value, next, here); }); done.push(next); });
        return { columns: [...new Set([...columns, ...items.map((c) => c.name)])], rows: done };
      }
      case "project": { const items = uniqueNames(step.columns); return { columns: items.map((c) => c.name), rows: rows.map((r) => Object.fromEntries(items.map((c) => [c.name, evaluate(c.value, r, scope)]))) }; }
      case "project-away": case "project-keep": {
        const named = new Set(step.columns.flatMap((c) => matching(columns, c)));
        const keep = columns.filter((c) => named.has(c) === (step.name === "project-keep"));
        return { columns: keep, rows: rows.map((r) => Object.fromEntries(keep.map((c) => [c, r[c]]))) };
      }
      case "project-reorder": { const first = [...new Set(step.columns.flatMap((c) => matching(columns, c)))]; return { columns: [...first, ...columns.filter((c) => !first.includes(c))], rows }; }
      case "project-rename": { const to = new Map(step.columns.map(([a, b]) => [b, a])); return { columns: columns.map((c) => to.get(c) || c), rows: rows.map((r) => Object.fromEntries(columns.map((c) => [to.get(c) || c, r[c]]))) }; }
      case "take": return { columns, rows: rows.slice(0, amount(step.n)) };
      case "count": return { columns: ["Count"], rows: [{ Count: rows.length }] };
      case "getschema": return { columns: ["ColumnName", "ColumnOrdinal"], rows: columns.map((c, i) => ({ ColumnName: c, ColumnOrdinal: i })) };
      case "render": return table;
      case "as": scope.views.set(step.label, table); return table;
      case "distinct": {
        const items = step.columns === "*" ? columns.map((c) => ({ name: c, value: { op: "column", name: c } })) : uniqueNames(step.columns);
        const seen = new Set();
        const out = rows.map((r) => Object.fromEntries(items.map((c) => [c.name, evaluate(c.value, r, scope)]))).filter((r) => { const k = rowKey(items.map((c) => r[c.name])); return !seen.has(k) && seen.add(k); });
        return { columns: items.map((c) => c.name), rows: out };
      }
      case "summarize": {
        const by = uniqueNames(step.by);
        const items = uniqueNames([...by.map((b) => ({ ...b, plain: false })), ...step.aggregates]).slice(by.length);
        const groups = new Map();
        rows.forEach((r) => {
          const keys = by.map((b) => evaluate(b.value, r, scope));
          const k = rowKey(keys);
          if (!groups.has(k)) groups.set(k, { keys, rows: [] });
          groups.get(k).rows.push(r);
        });
        if (!by.length && !groups.size) groups.set("", { keys: [], rows: [] });
        const keyNames = by.map((b) => b.name);
        const names = [...keyNames, ...items.flatMap((a) => aggregateColumns(a, [], columns, scope, keyNames).map((x) => x[0]))];
        return { columns: [...new Set(names)], rows: [...groups.values()].map((g) => Object.fromEntries([...by.map((b, i) => [b.name, g.keys[i]]), ...items.flatMap((a) => aggregateColumns(a, g.rows, columns, scope, keyNames))])) };
      }
      case "order":
      case "top": {
        const sorted = rows.map((r) => ({ r, k: step.keys.map((key) => evaluate(key.value, r, scope)) }))
          .sort((a, b) => {
            for (let i = 0; i < step.keys.length; i += 1) {
              const { up, nulls } = step.keys[i];
              const [x, y] = [nothing(a.k[i]), nothing(b.k[i])];
              if (x || y) { if (x && y) continue; const first = nulls ? nulls === "first" : up; return x === first ? -1 : 1; } // empty values come first going up, last going down
              const c = compare(a.k[i], b.k[i]);
              if (c) return up ? c : -c;
            }
            return 0;
          }).map((x) => x.r);
        return { columns, rows: step.name === "top" ? sorted.slice(0, amount(step.n)) : sorted };
      }
      case "join": return join(step, table, scope);
      case "union": {
        const others = step.tables.map((q) => ({ name: q.table || "", ...run(q, scope) }));
        const all = scope.union === table ? others : [{ name: "", ...table }, ...others];
        const cols = step.inner ? all[0].columns.filter((c) => all.every((t) => t.columns.includes(c))) : [...new Set(all.flatMap((t) => t.columns))];
        return { columns: step.label ? [step.label, ...cols] : cols, rows: all.flatMap((t) => t.rows.map((r) => ({ ...(step.label ? { [step.label]: t.name } : {}), ...Object.fromEntries(cols.map((c) => [c, c in r ? r[c] : null])) }))) };
      }
      case "mv-expand": {
        const out = [];
        rows.forEach((r) => {
          const lists = step.columns.map((c) => { const v = toJson(evaluate(c.value, r, scope)); return Array.isArray(v) ? v : v && typeof v === "object" && !(v instanceof Date) ? Object.entries(v).map(([k, x]) => ({ [k]: x })) : [v]; });
          const size = Math.min(step.limit ?? Infinity, Math.max(1, ...lists.map((l) => l.length)));
          if (step.columns.length === 1 && !lists[0].length) { out.push({ ...r, [step.columns[0].name]: null }); return; }
          for (let i = 0; i < size; i += 1) out.push({ ...r, ...Object.fromEntries(step.columns.map((c, j) => [c.name, c.type && TYPED[c.type] ? TYPED[c.type](lists[j][i]) : lists[j][i] ?? null])), ...(step.index ? { [step.index]: i } : {}) });
        });
        return { columns: [...new Set([...columns, ...step.columns.map((c) => c.name), ...(step.index ? [step.index] : [])])], rows: out };
      }
      case "mv-apply": {
        let names = null;
        const out = rows.flatMap((r) => {
          const inner = step.steps.reduce((t, s) => apply(s, t, scope), apply({ name: "mv-expand", columns: step.columns, limit: null }, { columns, rows: [r] }, scope));
          names = [...new Set([...columns, ...inner.columns])];
          return inner.rows.map((x) => ({ ...r, ...x }));
        });
        return { columns: names || columns, rows: out };
      }
      case "parse": {
        const names = step.parts.filter((p) => p.name);
        const text = step.parts.map((p, i) => (p.skip ? "[\\s\\S]*?" : p.text !== undefined ? (step.kind === "regex" ? p.text : escaped(p.text)) : `(${["int", "long"].includes(p.type) ? "[-+]?\\d+" : i === step.parts.length - 1 ? "[\\s\\S]*" : "[\\s\\S]*?"})`)).join("");
        const reader = new RegExp(`^${text}${step.parts.at(-1)?.skip ? "" : "$"}`);
        const out = rows.map((r) => { const m = reader.exec(textOf(evaluate(step.from, r, scope))); return { ok: Boolean(m), row: { ...r, ...Object.fromEntries(names.map((p, i) => [p.name, m ? (TYPED[p.type] || textOf)(m[i + 1]) : p.type === "string" ? "" : null])) } }; });
        return { columns: [...new Set([...columns, ...names.map((p) => p.name)])], rows: out.filter((x) => x.ok || !step.only).map((x) => x.row) };
      }
      case "invoke": { const inner = { ...scope, views: new Map(scope.views).set("#it", table) }; return callFunction({ ...step.call, args: [{ op: "query", query: { table: "#it", steps: [] } }, ...step.call.args] }, {}, inner); }
      case "make-series": return series(step, table, scope);
      default: throw new KqlError(`${step.name} is read but can't be run here`, step.at);
    }
  }

  function series(step, table, scope) {
    const size = evaluate(step.size, {}, scope);
    const times = table.rows.map((r) => evaluate(step.axis, r, scope));
    const from = step.from ? evaluate(step.from, {}, scope) : bin(times.reduce((a, b) => (compare(b, a) < 0 ? b : a)), size);
    const to = step.to ? plain(evaluate(step.to, {}, scope)) : plain(times.reduce((a, b) => (compare(b, a) > 0 ? b : a))) + 1;
    const slots = []; for (let t = plain(from); t < to; t += plain(size)) slots.push(t);
    const axis = nameOfColumn(step.axis);
    const groups = apply({ name: "summarize", by: step.by, aggregates: [{ name: "#rows", value: { op: "call", name: "count", args: [] } }] }, table, scope);
    const out = groups.rows.map((g) => {
      const mine = table.rows.filter((r) => step.by.every((b) => rowKey([evaluate(b.value, r, scope)]) === rowKey([g[b.name]])));
      const cells = slots.map((s) => mine.filter((r) => { const t = plain(evaluate(step.axis, r, scope)); return t >= s && t < s + plain(size); }));
      return { ...Object.fromEntries(step.by.map((b) => [b.name, g[b.name]])), ...Object.fromEntries(step.aggregates.map((a) => [a.name, cells.map((c) => (c.length ? aggregate(a.value, c, scope) : a.fallback ? evaluate(a.fallback, {}, scope) : 0))])), [axis]: slots.map((s) => (from instanceof Date ? new Date(s).toISOString() : s)) };
    });
    return { columns: [...step.by.map((b) => b.name), ...step.aggregates.map((a) => a.name), axis], rows: out };
  }
  const nameOfColumn = (n) => (n.op === "column" ? n.name : "Column1");

  function join(step, table, scope) {
    const { columns, rows } = table;
    const right = run(step.right, scope);
    const need = (list, c) => { if (list.length && !list.includes(c)) throw new KqlError(`There is no column named "${c}" to join on`); };
    step.on.forEach(([l, r]) => { need(columns, l); need(right.columns, r); });
    const key = (r, side) => { const v = step.on.map((p) => r[p[side]]); return v.some(nothing) ? null : rowKey(v); };
    const index = (list, side) => { const m = new Map(); list.forEach((r) => { const k = key(r, side); if (k === null) return; if (!m.has(k)) m.set(k, []); m.get(k).push(r); }); return m; };
    const byRight = index(right.rows, 1);
    const { kind } = step;
    if (kind === "leftanti") return { columns, rows: rows.filter((r) => !byRight.has(key(r, 0))) };
    if (kind === "leftsemi") return { columns, rows: rows.filter((r) => byRight.has(key(r, 0))) };
    const byLeft = index(rows, 0);
    if (kind === "rightanti") return { columns: right.columns, rows: right.rows.filter((r) => !byLeft.has(key(r, 1))) };
    if (kind === "rightsemi") return { columns: right.columns, rows: right.rows.filter((r) => byLeft.has(key(r, 1))) };
    let leftRows = rows;
    if (kind === "innerunique") { const seen = new Set(); leftRows = rows.filter((r) => { const k = key(r, 0); return k !== null && !seen.has(k) && seen.add(k); }); }
    const shown = step.lookup ? right.columns.filter((c) => !step.on.some((p) => p[1] === c)) : right.columns;
    const taken = new Set(columns);
    const renamed = shown.map((c) => { let n = c; for (let k = 1; taken.has(n); k += 1) n = `${c}${k}`; taken.add(n); return [c, n]; });
    const blankLeft = Object.fromEntries(columns.map((c) => [c, null]));
    const glue = (l, m) => ({ ...l, ...Object.fromEntries(renamed.map(([from, to]) => [to, from in m ? m[from] : null])) });
    const out = [];
    leftRows.forEach((l) => { const matches = byRight.get(key(l, 0)) || (["leftouter", "fullouter"].includes(kind) ? [{}] : []); matches.forEach((m) => out.push(glue(l, m))); });
    if (kind === "rightouter" || kind === "fullouter") right.rows.filter((r) => !byLeft.has(key(r, 1))).forEach((r) => out.push(glue(blankLeft, r)));
    return { columns: [...columns, ...renamed.map((x) => x[1])], rows: out };
  }

  function typedRows(t, scope) {
    if (t.print) return apply({ name: "project", columns: t.print.map((c, i) => (c.plain ? { ...c, name: `print_${i}` } : c)) }, { columns: [], rows: [{}] }, scope);
    if (t.range) {
      const [name, from, to, size] = t.range.map((x, i) => (i ? evaluate(x, {}, scope) : x));
      const rows = [];
      for (let v = plain(from); v <= plain(to) && rows.length < 1e5; v += plain(size)) rows.push({ [name]: from instanceof Date ? new Date(v) : from instanceof Span ? new Span(v) : v });
      return { columns: [name], rows };
    }
    const names = t.columns.map((c) => c[0]);
    const values = t.values.map((v) => evaluate(v, {}, scope));
    const rows = [];
    for (let i = 0; i + names.length <= values.length && names.length; i += names.length) rows.push(Object.fromEntries(t.columns.map(([n, kind], j) => [n, kind === "string" || nothing(values[i + j]) ? values[i + j] ?? "" : (TYPED[kind] || ((v) => v))(values[i + j])])));
    return { columns: names, rows };
  }
  function start(query, scope) {
    if (query.inner) return run(query.inner, scope);
    if (query.typed) return typedRows(query.typed, scope);
    if (query.outside) throw new KqlError("externaldata reads a web address, which this page never does", query.at);
    if (query.table === null) return (scope.union = { columns: [], rows: [] });
    if (query.call) {
      if (!scope.functions.has(query.call.name)) throw new KqlError(`There is no function named "${query.call.name}"`, query.at);
      return callFunction(query.call, {}, scope);
    }
    if (query.table.endsWith("*")) { const names = matching(Object.keys(scope.tables), query.table); return apply({ name: "union", tables: names.map((n) => ({ table: n, steps: [] })) }, (scope.union = { columns: [], rows: [] }), scope); }
    const found = scope.views.get(query.table) || scope.tables[query.table];
    if (!found) throw new KqlError(`There is no table named "${query.table}". Tables: ${Object.keys(scope.tables).join(", ")}`, query.at);
    return Array.isArray(found) ? { columns: Object.keys(found[0] || {}), rows: found } : found;
  }
  const run = (query, scope) => query.steps.reduce((table, step) => apply(step, table, scope), start(query, scope));

  function define(lets, scope) {
    lets.forEach((l) => {
      if (l.body) scope.functions.set(l.name, l);
      else if (l.query) scope.views.set(l.name, run(l.query, scope));
      else if (l.value.op === "query" && !l.value.scalar) scope.views.set(l.name, run(l.value.query, scope));
      else if (l.value.op === "column" && (scope.tables[l.value.name] || scope.views.has(l.value.name))) scope.views.set(l.name, run({ table: l.value.name, steps: [] }, scope));
      else { const v = evaluate(l.value, {}, scope); if (v && v.rows && v.columns) scope.views.set(l.name, v); else scope.values.set(l.name, v); }
    });
  }
  function execute(text, tables, { now = new Date() } = {}) {
    const { lets, query } = parse(text);
    const scope = { tables, values: new Map(), views: new Map(), functions: new Map(), now };
    define(lets, scope);
    return run(query, scope);
  }

  // Which functions in a query can this engine not run? Reading a query is not the same as running it.
  const SPECIAL = ["iff", "iif", "case", "coalesce", "now", "ago", "column_ifexists", "columnifexists", "pack_all"];
  function unsupported(text) {
    const { lets, query } = parse(text);
    const own = new Set(); const missing = new Set();
    (function walk(node) {
      if (!node || typeof node !== "object" || node instanceof Date || node instanceof Span) return;
      if (node.body && node.params) own.add(node.name);
      if (node.op === "call" && ![...AGGREGATES, ...SPECIAL, ...WINDOW].includes(node.name) && !Object.prototype.hasOwnProperty.call(FUNCTIONS, node.name)) missing.add(node.name);
      if (node.name === "evaluate" && node.call) missing.add(`evaluate ${node.call.name}`);
      if (node.outside) missing.add("externaldata");
      Object.values(node).forEach(walk);
    }([lets, query]));
    return [...missing].filter((m) => !own.has(m));
  }

  function format(value) {
    if (nothing(value)) return "";
    if (value instanceof Date) return value.toISOString().slice(0, 19).replace("T", " ");
    if (value instanceof Span) return spanText(value);
    if (Array.isArray(value)) return value.length > 6 ? `${value.slice(0, 6).map(format).join(", ")} and ${value.length - 6} more` : value.map(format).join(", ");
    if (typeof value === "object") return JSON.stringify(value);
    if (typeof value === "number") return Number.isInteger(value) ? String(value) : value.toFixed(2);
    return String(value);
  }

  const api = { tokenize, parse, execute, unsupported, format, KqlError, Span };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Kql = api;
})(typeof self !== "undefined" ? self : this);
