// Detection rules for the lab. Each rule lists what it should find, so it can be tested.
(function (root) {
  const RULES = [
    {
      id: "spray", name: "Password spray from one address", technique: "T1110.003", tactic: "Credential access",
      why: "Counts different accounts per address. A spray fails only once per account, so counting failures per account never sees it.",
      expect: ["203.0.113.44"], key: "IPAddress",
      query: `SigninLogs
| where ResultType == "50126"
| summarize Accounts = dcount(UserPrincipalName), FirstSeen = min(TimeGenerated),
    LastSeen = max(TimeGenerated) by IPAddress, Hour = bin(TimeGenerated, 1h)
| where Accounts >= 5
| project IPAddress, Accounts, FirstSeen, LastSeen, Duration = LastSeen - FirstSeen`
    },
    {
      id: "sprayhit", name: "Sign-in that worked from a spraying address", technique: "T1078", tactic: "Initial access",
      why: "Joins the spray to later successes. This is the alert that says an account is lost.",
      expect: ["n.grady@redriver.example"], key: "UserPrincipalName",
      query: `let Sprayers = SigninLogs
| where ResultType == "50126"
| summarize Accounts = dcount(UserPrincipalName) by IPAddress, bin(TimeGenerated, 1h)
| where Accounts >= 5
| distinct IPAddress;
SigninLogs
| where ResultType == "0"
| join kind=inner (Sprayers | project IPAddress) on IPAddress
| summarize Successes = count(), FirstSeen = min(TimeGenerated), Apps = make_set(AppDisplayName)
    by UserPrincipalName, IPAddress, AuthenticationRequirement`
    },
    {
      id: "forward", name: "Inbox rule that forwards mail outside", technique: "T1114.003", tactic: "Collection",
      why: "Forwarding rules outlive a password reset. The rule ignores p.lund, who only files newsletters into a folder.",
      expect: ["n.grady@redriver.example"], key: "UserId",
      query: `OfficeActivity
| where Operation in ("New-InboxRule", "Set-InboxRule")
| where Parameters contains "ForwardTo" or Parameters contains "RedirectTo"
| extend Recipient = extract("ForwardTo=([^;]+)", 1, Parameters)
| where Recipient !endswith "redriver.example"
| extend HidesMail = Parameters contains "DeleteMessage=True"
| project TimeGenerated, UserId, ClientIP, Recipient, HidesMail`
    },
    {
      id: "download", name: "Bulk download from an address new to the user", technique: "T1530", tactic: "Collection",
      why: "Volume alone would also flag r.simms, who pulls 24 statements at the office. Requiring an address the user has never signed in from before removes that false alarm.",
      expect: ["n.grady@redriver.example"], key: "UserId",
      query: `let Known = SigninLogs
| where ResultType == "0" and TimeGenerated < datetime(2026-10-15 20:00)
| distinct UserPrincipalName, IPAddress
| extend Pair = strcat(UserPrincipalName, "|", IPAddress);
OfficeActivity
| where Operation == "FileDownloaded"
| summarize Files = dcount(OfficeObjectId), FirstSeen = min(TimeGenerated), LastSeen = max(TimeGenerated)
    by UserId, ClientIP, bin(TimeGenerated, 1h)
| where Files >= 15
| extend Pair = strcat(UserId, "|", ClientIP)
| join kind=leftanti (Known | project Pair) on Pair
| project UserId, ClientIP, Files, FirstSeen, LastSeen`
    },
    {
      id: "shortcut", name: "Shortcut uploaded to shared files", technique: "T1080", tactic: "Lateral movement",
      why: "People share documents, not shortcuts. A .lnk with a document name in front of it is meant to be mistaken for one.",
      expect: ["n.grady@redriver.example"], key: "UserId",
      query: `OfficeActivity
| where Operation == "FileUploaded"
| where OfficeObjectId endswith ".lnk"
| extend Disguised = OfficeObjectId matches regex @"\\.(pdf|docx|xlsx)\\.lnk$"
| project TimeGenerated, UserId, ClientIP, OfficeObjectId, Disguised`
    },
    {
      id: "tunnel", name: "Data leaving through DNS", technique: "T1071.004", tactic: "Command and control",
      why: "Long, never repeated names asked as TXT records. The antivirus lookups are also long and unique, but they are A records.",
      expect: ["n.grady@redriver.example"], key: "Owner",
      query: `DnsEvents
| extend Domain = extract("([^.]+\\\\.[^.]+)$", 1, Name), Label = extract("^([^.]+)", 1, Name)
| summarize Queries = count(), UniqueNames = dcount(Name), AvgLabel = avg(strlen(Label)),
    TxtQueries = countif(QueryType == "TXT") by ClientIP, Domain
| where UniqueNames >= 40 and AvgLabel >= 40 and TxtQueries * 2 > Queries
| join kind=inner (Assets | project ClientIP = IPAddress, HostName, Owner) on ClientIP
| project HostName, Owner, Domain, Queries, UniqueNames, AvgLabel`
    },
    {
      id: "stale", name: "Service account with an expired password", technique: "", tactic: "Hygiene",
      why: "Not an attack. It clears steady noise out of the failure logs so real attacks are easier to see.",
      expect: ["svc-backup@redriver.example"], key: "UserPrincipalName",
      query: `SigninLogs
| where UserPrincipalName startswith "svc-"
| summarize Failures = countif(ResultType != "0"), Successes = countif(ResultType == "0"),
    Days = dcount(bin(TimeGenerated, 1d)) by UserPrincipalName, IPAddress
| where Successes == 0 and Days >= 5`
    }
  ];

  // Compares what a rule found with what it should have found.
  function check(rule, table) {
    const found = [...new Set(table.rows.map((r) => r[rule.key]))];
    const hits = found.filter((f) => rule.expect.includes(f)).length;
    return { found, hits, extra: found.length - hits, missed: rule.expect.length - hits, pass: hits === rule.expect.length && found.length === hits };
  }
  const api = { RULES, check };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Detections = api;
})(typeof self !== "undefined" ? self : this);
