// sigma-variations.js: changes how the shortcut and script behave, then runs the first
// versions of the Sigma rules and the current ones against the changed log.
(function (root) {
  const HOST = "RR-WS34";
  // The first versions of the rules, kept to show what changed.
  const FIRST = {
    powershell: { logsource: { category: "process_creation" }, detection: {
      parent: { "ParentImage|endswith": "\\explorer.exe" }, shell: { "Image|endswith": ["\\powershell.exe", "\\pwsh.exe"] },
      hidden: { "CommandLine|contains": ["-WindowStyle Hidden", "-w hidden"] }, encoded: { "CommandLine|contains": ["-EncodedCommand", "-enc "] },
      condition: "parent and shell and hidden and encoded" } },
    file: { logsource: { category: "file_event" }, detection: { selection: { "TargetFilename|re": "(?i)\\.(pdf|docx|xlsx|pptx|txt)\\.lnk$" }, condition: "selection" } },
    task: { logsource: { category: "process_creation" }, detection: {
      tool: { "Image|endswith": "\\schtasks.exe", "CommandLine|contains|all": ["/Create", "\\AppData\\"] }, script: { "CommandLine|contains": [".ps1", ".vbs", ".js"] }, condition: "tool and script" } }
  };
  const NOW = { powershell: ["hidden-encoded-powershell"], file: ["double-extension-shortcut"], task: ["task-from-user-folder", "task-registered-user-script"] };

  const isOpened = (e) => e.host === HOST && e.event === 1 && /explorer\.exe$/.test(e.parentImage || "") && /powershell\.exe$/.test(e.image);
  const change = (events, test, fields) => events.map((e) => (test(e) ? { ...e, ...fields(e) } : e));
  const encodedPart = (e) => e.command.split(" ").pop();

  const VARIATIONS = [
    { step: "Opened file", change: "Short options: -w hidden -enc", on: "powershell", first: true, now: true, note: "Both versions know these.", make: (l) => change(l, isOpened, (e) => ({ command: `powershell.exe -w hidden -enc ${encodedPart(e)}` })) },
    { step: "Opened file", change: "Shorter still: -w 1 -e", on: "powershell", first: false, now: true, note: "PowerShell accepts any clear shortening, and 1 means hidden. The rule now matches the pattern, not the exact words.", make: (l) => change(l, isOpened, (e) => ({ command: `powershell.exe -w 1 -e ${encodedPart(e)}` })) },
    { step: "Opened file", change: "Hidden, but not encoded", on: "powershell", first: false, now: true, note: "Either sign is now enough when it starts from the desktop.", make: (l) => change(l, isOpened, () => ({ command: "powershell.exe -WindowStyle Hidden -File C:\\Users\\n.grady\\AppData\\Roaming\\RedRiver\\sync.ps1" })) },
    { step: "Opened file", change: "PowerShell copied and renamed updater.exe", on: "powershell", first: false, now: true, note: "The rule also reads the name built into the program, which a rename does not change.", make: (l) => change(l, isOpened, () => ({ image: "C:\\Users\\n.grady\\AppData\\Local\\updater.exe" })) },
    { step: "Opened file", change: "An ordinary program, no PowerShell", on: "powershell", first: false, now: false, note: "These rules watch PowerShell. Stacking still helps: a program seen on one PC in eight stands out.", make: (l) => change(l, isOpened, () => ({ image: "C:\\Users\\n.grady\\AppData\\Local\\viewer.exe", original: "viewer.exe", command: "viewer.exe" })) },
    { step: "Planted file", change: "Ends in .pdf.url", on: "file", first: false, now: true, note: "The rule now covers every common file type that runs when opened.", make: (l) => change(l, (e) => /\.lnk$/.test(e.target || ""), (e) => ({ target: e.target.replace(/\.lnk$/, ".url") })) },
    { step: "Planted file", change: "Plain name, Price list Q4.lnk", on: "file", first: false, now: false, note: "Nothing is disguised, so this rule has nothing to match. The cloud rule in the Detection Lab still sees the upload.", make: (l) => change(l, (e) => /\.lnk$/.test(e.target || ""), (e) => ({ target: e.target.replace(".pdf.lnk", ".lnk") })) },
    { step: "Scheduled task", change: "Made from PowerShell, no schtasks.exe", on: "task", first: false, now: true, note: "Windows records the new task itself as event 4698. A second rule now reads that.", make: (l) => l.filter((e) => !(e.host === HOST && /schtasks\.exe \/Create/.test(e.command || ""))) }
  ];

  function test(Sigma, rules, log, variation) {
    const changed = variation.make(log);
    const current = rules.filter((r) => NOW[variation.on].includes(r.name));
    return { first: Sigma.run(FIRST[variation.on], changed).length > 0, now: current.some((r) => Sigma.run(r.rule, changed).length > 0) };
  }

  const api = { VARIATIONS, FIRST, test };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.SigmaVariations = api;
})(typeof self !== "undefined" ? self : this);
