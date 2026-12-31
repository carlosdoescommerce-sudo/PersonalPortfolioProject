// attack-paths.js: every way the customer list could leave Red River, as one logic statement.
// Each route needs all of its steps. Each fix takes away one or more steps.
(function (root) {
  const FIXES = [
    { id: "mfa", name: "A second sign-in step for everyone", note: "A code or a prompt on a phone." },
    { id: "key", name: "Sign-in that can’t be phished", note: "Passkeys or security keys. Also counts as a second step." },
    { id: "spray", name: "Block an address after it fails on five accounts", note: "Here it would have acted 11 minutes and 39 seconds before the password worked." },
    { id: "device", name: "Downloads only on company computers", note: "The mailbox would still open. The files would not." },
    { id: "files", name: "No shortcuts or scripts in shared folders", note: "" },
    { id: "apps", name: "Only approved scripts run on PCs", note: "" },
    { id: "dns", name: "All lookups through one server that blocks new domains", note: "" },
    { id: "web", name: "Web filter that blocks new sites", note: "" }
  ];
  // The steps an attacker could take, and which fixes stop each one. "seen" marks what happened in this case.
  const STEPS = {
    guess: { name: "Guess a password", seen: true, stops: ["mfa", "key", "spray"] },
    fakepage: { name: "Copy a live sign-in with a fake page", seen: false, stops: ["key"] },
    download: { name: "Download from the cloud", seen: true, stops: ["device"] },
    plant: { name: "Plant a file in a shared folder", seen: true, stops: ["files"] },
    mail: { name: "Send a harmful file by mail", seen: false, stops: [] },
    run: { name: "Run a script on a PC", seen: true, stops: ["apps"] },
    dnsout: { name: "Send the list out in DNS lookups", seen: true, stops: ["dns"] },
    webout: { name: "Send the list out to a website", seen: false, stops: ["web"] }
  };
  const ROUTES = (() => {
    const out = [];
    const ways = ["guess", "fakepage"];
    ways.forEach((w) => out.push([w, "download"]));
    const intoPc = [...ways.map((w) => [w, "plant", "run"]), ["mail", "run"]];
    intoPc.forEach((p) => ["dnsout", "webout"].forEach((o) => out.push([...p, o])));
    return out.map((steps) => ({ steps, seen: steps.every((s) => STEPS[s].seen) }));
  })();

  const stopped = (step, fixes) => STEPS[step].stops.some((f) => fixes.has(f));
  const open = (fixes, routes = ROUTES) => { const on = new Set(fixes); return routes.filter((r) => !r.steps.some((s) => stopped(s, on))); };

  // Every smallest set of fixes that closes all the given routes. "Smallest" means that
  // taking any one fix away opens a route again.
  function smallestSets(routes = ROUTES) {
    const ids = FIXES.map((f) => f.id);
    const closed = [];
    for (let mask = 0; mask < 2 ** ids.length; mask += 1) {
      const set = ids.filter((_, i) => mask & (1 << i));
      if (!open(set, routes).length) closed.push(set);
    }
    return closed.filter((s) => !closed.some((t) => t.length < s.length && t.every((x) => s.includes(x)))).sort((a, b) => a.length - b.length || a.join().localeCompare(b.join()));
  }
  const api = { FIXES, STEPS, ROUTES, open, smallestSets };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.AttackPaths = api;
})(typeof self !== "undefined" ? self : this);
