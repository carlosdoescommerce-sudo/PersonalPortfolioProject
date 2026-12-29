// sigma.js: runs Sigma rules against events in the browser.
// Covers what the lab rules use: field lists, the modifiers contains, startswith, endswith,
// re and all, lists of blocks, and conditions with and, or, not, brackets, "1 of" and "all of".
(function (root) {
  const CATEGORY = { process_creation: 1, file_event: 11, dns_query: 22 };
  // Sigma's field names on the left, this log's on the right.
  const FIELDS = { EventID: "event", TaskContent: "command", OriginalFileName: "original", Image: "image", ParentImage: "parentImage", CommandLine: "command", TargetFilename: "target", QueryName: "query", User: "user" };

  function testValue(actual, wanted, kind) {
    if (actual === undefined || actual === null) return wanted === null;
    if (kind === "re") {
      const insensitive = wanted.startsWith("(?i)");
      return new RegExp(insensitive ? wanted.slice(4) : wanted, insensitive ? "i" : "").test(actual);
    }
    const a = String(actual).toLowerCase(); // Sigma ignores case unless told otherwise
    const b = String(wanted).toLowerCase();
    return { contains: a.includes(b), startswith: a.startsWith(b), endswith: a.endsWith(b), equals: a === b }[kind];
  }

  // Every field in a selection must match. Several values for one field mean "any", or "all" if asked.
  function selection(block, event) {
    if (Array.isArray(block)) return block.some((one) => selection(one, event)); // a list of blocks: any one will do
    return Object.entries(block).every(([key, value]) => {
      const [name, ...modifiers] = key.split("|");
      if (!FIELDS[name]) throw new Error(`The field ${name} is not in this log`);
      const kind = modifiers.find((m) => m !== "all") || "equals";
      if (!["contains", "startswith", "endswith", "re", "equals"].includes(kind)) throw new Error(`The modifier ${kind} is not supported here`);
      const wanted = Array.isArray(value) ? value : [value];
      const check = (one) => testValue(event[FIELDS[name]], one, kind);
      return modifiers.includes("all") ? wanted.every(check) : wanted.some(check);
    });
  }

  function condition(text, results) {
    const tokens = text.match(/\(|\)|[^\s()]+/g) || [];
    let at = 0;
    const many = (all) => {
      at += 2; // the quantity and "of"
      const pattern = tokens[at]; at += 1;
      const names = Object.keys(results).filter((n) => pattern === "them" || new RegExp(`^${pattern.replace(/\*/g, ".*")}$`).test(n));
      if (!names.length) throw new Error(`Nothing is named ${pattern}`);
      return all ? names.every((n) => results[n]) : names.some((n) => results[n]);
    };
    function single() {
      const token = tokens[at];
      if (token === "not") { at += 1; return !single(); }
      if (token === "(") { at += 1; const inside = either(); if (tokens[at] !== ")") throw new Error("A bracket is not closed"); at += 1; return inside; }
      if (tokens[at + 1] === "of") return many(token === "all");
      if (!(token in results)) throw new Error(`The condition names ${token}, which does not exist`);
      at += 1;
      return results[token];
    }
    function both() { let left = single(); while (tokens[at] === "and") { at += 1; const right = single(); left = left && right; } return left; }
    function either() { let left = both(); while (tokens[at] === "or") { at += 1; const right = both(); left = left || right; } return left; }
    const answer = either();
    if (at < tokens.length) throw new Error(`Did not expect ${tokens[at]} here`);
    return answer;
  }

  function run(rule, events) {
    const { category, service } = rule.logsource;
    if (!CATEGORY[category] && service !== "security") throw new Error("This log has nothing for that rule");
    const belongs = (event) => (service === "security" ? event.event >= 4000 : event.event === CATEGORY[category]);
    const { condition: text, ...blocks } = rule.detection;
    return events.filter((event) => belongs(event)
      && condition(text, Object.fromEntries(Object.entries(blocks).map(([name, block]) => [name, selection(block, event)]))));
  }

  const api = { run, condition, selection };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Sigma = api;
})(typeof self !== "undefined" ? self : this);
