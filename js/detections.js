// Detection rules for the lab. Each rule lists what it should find, so it can be tested.
// "first" is the original version of a rule, kept so js/variations.js can show what changed.
(function (root) {
  const RULES = [
    {
      id: "spray", name: "Password spray from one address", technique: "T1110.003", tactic: "Credential access",
      why: "Counts different accounts per address over a day, and compares failures with successes. A busy office has a few failures and many successes. A spray is the other way around.",
      expect: ["203.0.113.44"], key: "IPAddress",
      query: `SigninLogs
| summarize Failed = dcountif(UserPrincipalName, ResultType == "50126"),
    Worked = dcountif(UserPrincipalName, ResultType == "0"),
    FirstSeen = min(TimeGenerated), LastSeen = max(TimeGenerated)
    by IPAddress, Day = bin(TimeGenerated, 1d)
| where Failed >= 5 and Failed > Worked
| project IPAddress, Failed, Worked, FirstSeen, LastSeen`,
      first: `SigninLogs
| where ResultType == "50126"
| summarize Accounts = dcount(UserPrincipalName) by IPAddress, Hour = bin(TimeGenerated, 1h)
| where Accounts >= 5`
    },
    {
      id: "scatter", name: "Password spray from many new addresses", technique: "T1110.003", tactic: "Credential access",
      why: "Ignores which address a failure came from and asks only whether it is outside the office and new. Spreading a spray over 19 addresses hides it from the rule above. It does not hide it here.",
      expect: ["2026-10-15"], key: "Day",
      query: `let Known = SigninLogs
| where ResultType == "0" and TimeGenerated < datetime(2026-10-15 20:00)
| distinct IPAddress;
SigninLogs
| where ResultType == "50126" and IPAddress !startswith "192.0.2."
| where IPAddress !in (Known | project IPAddress)
| summarize Accounts = dcount(UserPrincipalName), Addresses = dcount(IPAddress),
    FirstSeen = min(TimeGenerated), LastSeen = max(TimeGenerated) by Date = bin(TimeGenerated, 1d)
| where Accounts >= 5
| project Day = extract("^([0-9-]+)", 1, tostring(Date)), Accounts, Addresses, FirstSeen, LastSeen`
    },
    {
      id: "sprayhit", name: "Sign-in that worked from a spraying address", technique: "T1078", tactic: "Initial access",
      why: "Joins the spray to its successes. This is the alert that says an account is lost.",
      expect: ["n.grady@redriver.example"], key: "UserPrincipalName",
      query: `let Sprayers = SigninLogs
| summarize Failed = dcountif(UserPrincipalName, ResultType == "50126"),
    Worked = dcountif(UserPrincipalName, ResultType == "0") by IPAddress, bin(TimeGenerated, 1d)
| where Failed >= 5 and Failed > Worked
| distinct IPAddress;
SigninLogs
| where ResultType == "0"
| join kind=inner (Sprayers | project IPAddress) on IPAddress
| summarize Successes = count(), FirstSeen = min(TimeGenerated), Apps = make_set(AppDisplayName)
    by UserPrincipalName, IPAddress, AuthenticationRequirement`
    },
    {
      id: "forward", name: "Mail forwarded outside the company", technique: "T1114.003", tactic: "Collection",
      why: "Covers inbox rules and the mailbox setting that does the same job. The @ in the last test matters: without it, an address at evilredriver.example would pass as one of ours.",
      expect: ["n.grady@redriver.example"], key: "UserId",
      query: `OfficeActivity
| where Operation in ("New-InboxRule", "Set-InboxRule", "Set-Mailbox")
| extend Recipient = extract(@"(?:ForwardTo|ForwardAsAttachmentTo|RedirectTo|ForwardingSmtpAddress)=([^;]+)", 1, Parameters)
| where isnotempty(Recipient) and Recipient !endswith "@redriver.example"
| extend HidesMail = Parameters contains "DeleteMessage=True"
| project TimeGenerated, UserId, ClientIP, Recipient, HidesMail`,
      first: `OfficeActivity
| where Operation in ("New-InboxRule", "Set-InboxRule")
| where Parameters contains "ForwardTo" or Parameters contains "RedirectTo"
| extend Recipient = extract("ForwardTo=([^;]+)", 1, Parameters)
| where Recipient !endswith "redriver.example"`
    },
    {
      id: "download", name: "Bulk download from an address new to the user", technique: "T1530", tactic: "Collection",
      why: "Volume alone would also flag r.simms, who pulls 24 statements at the office. Requiring an address the user has never signed in from before removes that false alarm. Counting by day stops anyone from staying under an hourly limit.",
      expect: ["n.grady@redriver.example"], key: "UserId",
      query: `let Known = SigninLogs
| where ResultType == "0" and TimeGenerated < datetime(2026-10-15 20:00)
| distinct UserPrincipalName, IPAddress
| extend Pair = strcat(UserPrincipalName, "|", IPAddress);
OfficeActivity
| where Operation == "FileDownloaded"
| summarize Files = dcount(OfficeObjectId), FirstSeen = min(TimeGenerated), LastSeen = max(TimeGenerated)
    by UserId, ClientIP, bin(TimeGenerated, 1d)
| where Files >= 15
| extend Pair = strcat(UserId, "|", ClientIP)
| join kind=leftanti (Known | project Pair) on Pair
| project UserId, ClientIP, Files, FirstSeen, LastSeen`,
      first: `let Known = SigninLogs
| where ResultType == "0" and TimeGenerated < datetime(2026-10-15 20:00)
| distinct UserPrincipalName, IPAddress
| extend Pair = strcat(UserPrincipalName, "|", IPAddress);
OfficeActivity
| where Operation == "FileDownloaded"
| summarize Files = dcount(OfficeObjectId) by UserId, ClientIP, bin(TimeGenerated, 1h)
| where Files >= 15
| extend Pair = strcat(UserId, "|", ClientIP)
| join kind=leftanti (Known | project Pair) on Pair`
    },
    {
      id: "shortcut", name: "Runnable file uploaded to shared files", technique: "T1080", tactic: "Lateral movement",
      why: "People share documents. Shortcuts and scripts in a shared folder run on somebody else’s PC. A document name in front of the real ending is meant to fool the reader.",
      expect: ["n.grady@redriver.example"], key: "UserId",
      query: `OfficeActivity
| where Operation == "FileUploaded"
| where OfficeObjectId matches regex @"(?i)\\.(lnk|url|hta|js|vbs|scr|bat|cmd)$"
| extend Disguised = OfficeObjectId matches regex @"(?i)\\.(pdf|docx?|xlsx?|txt)\\s*\\.[a-z]+$"
| project TimeGenerated, UserId, ClientIP, OfficeObjectId, Disguised`,
      first: `OfficeActivity
| where Operation == "FileUploaded"
| where OfficeObjectId endswith ".lnk"`
    },
    {
      id: "tunnel", name: "Data leaving through DNS", technique: "T1071.004", tactic: "Command and control",
      why: "Looks for many names that never repeat and are either long or asked for as TXT records. The antivirus service does this honestly, so it is listed by name and not guessed at.",
      expect: ["n.grady@redriver.example"], key: "Owner",
      query: `DnsEvents
| extend Domain = extract("([^.]+\\\\.[^.]+)$", 1, Name), Label = extract("^([^.]+)", 1, Name)
| where Domain !in ("avshield.example")
| summarize Queries = count(), UniqueNames = dcount(Name), AvgLabel = avg(strlen(Label)),
    TxtQueries = countif(QueryType == "TXT") by ClientIP, Domain
| where UniqueNames >= 40 and (AvgLabel >= 25 or TxtQueries * 2 > Queries)
| join kind=inner (Assets | project ClientIP = IPAddress, HostName, Owner) on ClientIP
| project HostName, Owner, Domain, Queries, UniqueNames, AvgLabel`,
      first: `DnsEvents
| extend Domain = extract("([^.]+\\\\.[^.]+)$", 1, Name), Label = extract("^([^.]+)", 1, Name)
| summarize Queries = count(), UniqueNames = dcount(Name), AvgLabel = avg(strlen(Label)),
    TxtQueries = countif(QueryType == "TXT") by ClientIP, Domain
| where UniqueNames >= 40 and AvgLabel >= 40 and TxtQueries * 2 > Queries`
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

  // Hunting queries: questions to explore with, not alerts. They use the harder parts of the language.
  const HUNTS = [
    {
      id: "story", name: "One user’s whole story",
      why: "Puts three logs on one timeline. union stacks the tables, withsource says which log each row came from, and the lookup adds the owner of each address in the office.",
      query: `let Who = "n.grady@redriver.example";
let Asks = DnsEvents
| join kind=inner (Assets | where Owner == Who) on $left.ClientIP == $right.IPAddress
| summarize Lookups = count(), arg_min(TimeGenerated, Name) by bin(TimeGenerated, 1h)
| where Lookups > 40
| project TimeGenerated, What = strcat(Lookups, " lookups in an hour, starting with ", Name), From = "office PC";
union withsource = Log
    (SigninLogs | where UserPrincipalName == Who and TimeGenerated > datetime(2026-10-15 22:00)
    | project TimeGenerated, What = strcat("Sign-in, result ", ResultType, ", ", AppDisplayName), From = IPAddress),
    (OfficeActivity | where UserId == Who and TimeGenerated > datetime(2026-10-15 22:00)
    | summarize Items = make_set(OfficeObjectId), TimeGenerated = min(TimeGenerated) by Operation, ClientIP
    | project TimeGenerated, What = strcat(Operation, " x", array_length(Items)), From = ClientIP),
    Asks
| order by TimeGenerated asc
| project TimeGenerated, What, From`
    },
    {
      id: "rhythm", name: "Lookups with a machine’s rhythm",
      why: "People browse in bursts. Programs repeat. This sorts each computer’s lookups by site, uses prev() to measure the gap to the one before, and compares the spread of the gaps with their average. A low number means a steady beat. The steadiest one here is a printer, so rhythm is a reason to look and not proof.",
      query: `DnsEvents
| extend Domain = extract(@"([^.]+\.[^.]+)$", 1, Name)
| order by ClientIP asc, Domain asc, TimeGenerated asc
| extend Gap = iff(prev(ClientIP) == ClientIP and prev(Domain) == Domain, (TimeGenerated - prev(TimeGenerated)) / 1s, real(null))
| where isnotnull(Gap)
| summarize Lookups = count(), AverageGap = avg(Gap), Spread = stdev(Gap) by ClientIP, Domain
| where Lookups >= 20
| extend Unevenness = round(Spread / AverageGap, 2)
| top 10 by Unevenness asc`
    },
    {
      id: "newplace", name: "First sign-in from a new place",
      why: "arg_min keeps the earliest successful sign-in for each person and address, with every other column. Pairs first seen after the cut-off are new. Sorting by the kind of sign-in puts the ones without MFA on top, and the stolen account is the first row.",
      query: `let CutOff = datetime(2026-10-15 20:00);
SigninLogs
| where ResultType == "0"
| summarize Times = count(), arg_min(TimeGenerated, *) by UserPrincipalName, IPAddress
| where TimeGenerated >= CutOff
| extend NoMfa = AuthenticationRequirement == "singleFactorAuthentication"
| project UserPrincipalName, IPAddress, TimeGenerated, Times, AppDisplayName, NoMfa
| order by NoMfa desc, TimeGenerated asc`
    },
    {
      id: "baseline", name: "Failures per hour against normal",
      why: "make-series fills in the quiet hours with zeros. The query then compares each hour with that address’s own average, so a sudden jump stands out even when the total is small.",
      query: `SigninLogs
| make-series Failed = countif(ResultType != "0") default = 0 on TimeGenerated
    from datetime(2026-10-12) to datetime(2026-10-17) step 1h by IPAddress
| mv-expand TimeGenerated to typeof(datetime), Failed to typeof(long)
| summarize Hours = count(), Average = avg(Failed), Worst = max(Failed), arg_max(Failed, TimeGenerated) by IPAddress
| where Worst >= 5
| project IPAddress, WorstHour = TimeGenerated, Worst, Average, TimesNormal = round(Worst / Average, 1)
| order by Worst desc`
    }
  ];

  // Compares what a rule found with what it should have found.
  function check(rule, table) {
    const found = [...new Set(table.rows.map((r) => r[rule.key]))];
    const hits = found.filter((f) => rule.expect.includes(f)).length;
    return { found, hits, extra: found.length - hits, missed: rule.expect.length - hits, pass: hits === rule.expect.length && found.length === hits };
  }
  const api = { RULES, HUNTS, check };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Detections = api;
})(typeof self !== "undefined" ? self : this);
