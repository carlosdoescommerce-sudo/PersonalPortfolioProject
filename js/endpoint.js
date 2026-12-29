// endpoint.js: process trees, command decoding and stacking for the endpoint lab.
(function (root) {
  const baseName = (path) => String(path || "").split("\\").pop();

  // Windows PowerShell expects -EncodedCommand as base64 of UTF-16, two bytes per character.
  function decodeCommand(command) {
    const found = /-e(?:nc|ncodedcommand)?\s+([A-Za-z0-9+/=]{16,})/i.exec(command || "");
    if (!found) return null;
    let bytes;
    try { bytes = Uint8Array.from(atob(found[1]), (c) => c.charCodeAt(0)); } catch { return null; }
    if (bytes.length % 2) return null;
    let text = "";
    for (let i = 0; i < bytes.length; i += 2) text += String.fromCharCode(bytes[i] | (bytes[i + 1] << 8));
    return text;
  }

  // Link each process to its parent. The GUID is unique. A process number is reused,
  // so linking by number finds the most recent process that had it, or worse, the wrong one.
  function tree(events, host, by = "guid") {
    const nodes = events.filter((e) => e.host === host && e.event === 1).map((e) => ({ event: e, children: [], related: [] }));
    const byGuid = new Map(nodes.map((n) => [n.event.guid, n]));
    const firstWithPid = new Map();
    nodes.forEach((n) => { if (!firstWithPid.has(n.event.pid)) firstWithPid.set(n.event.pid, n); });
    const roots = [];
    nodes.forEach((n) => {
      const parent = by === "guid" ? byGuid.get(n.event.parentGuid) : firstWithPid.get(n.event.parentPid);
      if (parent && parent !== n) parent.children.push(n); else roots.push(n);
    });
    events.filter((e) => e.host === host && e.guid && e.event !== 1).forEach((e) => byGuid.get(e.guid)?.related.push(e));
    return roots;
  }

  // Stacking: how many PCs does each parent and child pair appear on? The rare ones come first.
  function stack(events) {
    const pairs = new Map();
    events.filter((e) => e.event === 1 && e.parentImage).forEach((e) => {
      const key = `${baseName(e.parentImage)}|${baseName(e.image)}`;
      if (!pairs.has(key)) pairs.set(key, { parent: baseName(e.parentImage), child: baseName(e.image), hosts: new Set(), count: 0, first: e });
      const pair = pairs.get(key);
      pair.hosts.add(e.host);
      pair.count += 1;
    });
    return [...pairs.values()].sort((a, b) => a.hosts.size - b.hosts.size || a.count - b.count);
  }

  const api = { baseName, decodeCommand, tree, stack };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Endpoint = api;
})(typeof self !== "undefined" ? self : this);
