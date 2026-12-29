// variations.js: takes the attack out of the logs, puts a changed one in, and runs the
// rules again. Shows which changes get past the first version, the current one, or both.
(function (root) {
  const BAD = "203.0.113.44";
  const USER = "n.grady@redriver.example";
  const at = (text) => new Date(`2026-10-${text}Z`);
  const later = (date, seconds) => new Date(date.getTime() + seconds * 1000);

  // The same week with the attacker's rows removed.
  function withoutAttack(tables) {
    return {
      ...tables,
      SigninLogs: tables.SigninLogs.filter((r) => r.IPAddress !== BAD),
      OfficeActivity: tables.OfficeActivity.filter((r) => r.ClientIP !== BAD),
      DnsEvents: tables.DnsEvents.filter((r) => !r.Name.endsWith("sync-cdn.example"))
    };
  }

  function spray(clean, original, seconds, addressOf) {
    const accounts = original.SigninLogs.filter((r) => r.IPAddress === BAD && r.ResultType !== "0").map((r) => r.UserPrincipalName);
    const rows = accounts.map((name, i) => ({ TimeGenerated: later(at("15T01:00:00"), i * seconds), UserPrincipalName: name, IPAddress: addressOf(i), AppDisplayName: "Mail", ResultType: "50126", AuthenticationRequirement: "singleFactorAuthentication" }));
    return { ...clean, SigninLogs: [...clean.SigninLogs, ...rows] };
  }
  const cloud = (clean, rows) => ({ ...clean, OfficeActivity: [...clean.OfficeActivity, ...rows.map((r) => ({ TimeGenerated: at("15T23:27:40"), UserId: USER, ClientIP: BAD, OfficeObjectId: "Inbox", Parameters: "", ...r }))] });
  const files = (clean, count, seconds, ip) => cloud(clean, [...Array(count)].map((_, i) => ({ TimeGenerated: later(at("15T01:00:00"), i * seconds), Operation: "FileDownloaded", ClientIP: ip, OfficeObjectId: `Contract ${i + 1}.pdf` })));
  const letters = (i, size) => [...Array(size)].map((_, k) => "abcdefghijklmnopqrstuvwxyz234567"[(i * 7 + k * 11 + ((i * k) % 13)) % 32]).join("");
  const lookups = (clean, count, size, type, domainOf) => ({ ...clean, DnsEvents: [...clean.DnsEvents, ...[...Array(count)].map((_, i) => ({ TimeGenerated: later(at("16T10:12:00"), i * 7), ClientIP: "192.0.2.34", Name: `${String(i).padStart(4, "0")}${letters(i, size - 4)}.t.${domainOf(i)}`, QueryType: type, ResultCode: 0 }))] });

  const VARIATIONS = [
    { step: "Password spray", change: "One address, one try every 5 minutes", rules: ["spray", "scatter"], first: true, now: true, note: "Twelve tries an hour is still over both limits.", make: (c, o) => spray(c, o, 300, () => BAD) },
    { step: "Password spray", change: "One address, one try every 20 minutes", rules: ["spray", "scatter"], first: false, now: true, note: "The first rule looked at one hour at a time. The new one looks at a day.", make: (c, o) => spray(c, o, 1200, () => BAD) },
    { step: "Password spray", change: "A different address for every try", rules: ["spray", "scatter"], first: false, now: true, note: "Caught by the new rule for unfamiliar addresses.", make: (c, o) => spray(c, o, 80, (i) => `198.51.100.${100 + i}`) },
    { step: "Password spray", change: "Different addresses, three tries a day", rules: ["spray", "scatter"], first: false, now: false, note: "Too slow for a daily window. Requiring a second factor is the real answer.", make: (c, o) => spray(c, o, 28800, (i) => `198.51.100.${100 + i}`) },
    { step: "Mail forwarding", change: "Redirect the mail, not forward it", rules: ["forward"], first: true, now: true, note: "The first rule caught it but left the recipient blank.", make: (c) => cloud(c, [{ Operation: "New-InboxRule", Parameters: "RedirectTo=archive@mailbox.example" }]) },
    { step: "Mail forwarding", change: "Send it to a lookalike, evilredriver.example", rules: ["forward"], first: false, now: true, note: "The first rule tested how the address ended and forgot the @.", make: (c) => cloud(c, [{ Operation: "New-InboxRule", Parameters: "ForwardTo=archive@evilredriver.example" }]) },
    { step: "Mail forwarding", change: "Use the mailbox setting, not an inbox rule", rules: ["forward"], first: false, now: true, note: "A different operation, Set-Mailbox, does the same job.", make: (c) => cloud(c, [{ Operation: "Set-Mailbox", Parameters: "ForwardingSmtpAddress=smtp:archive@mailbox.example" }]) },
    { step: "Mail forwarding", change: "No rule at all. Read the mail in a browser", rules: ["forward"], first: false, now: false, note: "Nothing is forwarded, so there is nothing for this rule to find.", make: (c) => cloud(c, [{ Operation: "MailItemsAccessed" }]) },
    { step: "Bulk download", change: "Ten files an hour for three hours", rules: ["download"], first: false, now: true, note: "Counting by day closes this gap.", make: (c) => files(c, 30, 360, BAD) },
    { step: "Bulk download", change: "From n.grady’s own office PC", rules: ["download"], first: false, now: false, note: "The address is known, so it looks like her. Endpoint logs are needed here.", make: (c) => files(c, 31, 17, "192.0.2.10") },
    { step: "Planted file", change: "A .url file, not a .lnk", rules: ["shortcut"], first: false, now: true, note: "The rule now covers the file types that run when opened.", make: (c) => cloud(c, [{ Operation: "FileUploaded", OfficeObjectId: "Shared/Price list Q4.pdf.url" }]) },
    { step: "Planted file", change: "The shortcut inside a .zip", rules: ["shortcut"], first: false, now: false, note: "The log shows the zip, not what is in it. The endpoint rules are the next chance.", make: (c) => cloud(c, [{ Operation: "FileUploaded", OfficeObjectId: "Shared/Price list Q4.zip" }]) },
    { step: "DNS tunnel", change: "Ordinary A records, not TXT", rules: ["tunnel"], first: false, now: true, note: "Long names are now enough without TXT.", make: (c) => lookups(c, 130, 52, "A", () => "sync-cdn.example") },
    { step: "DNS tunnel", change: "Shorter names, 30 characters", rules: ["tunnel"], first: false, now: true, note: "Listing the antivirus service by name allowed a lower limit.", make: (c) => lookups(c, 240, 30, "A", () => "sync-cdn.example") },
    { step: "DNS tunnel", change: "Spread over 13 domains", rules: ["tunnel"], first: false, now: false, note: "Ten names per domain stays under the limit. Counting per PC would find it, with more noise.", make: (c) => lookups(c, 130, 52, "TXT", (i) => `sync-cdn${i % 13}.example`) }
  ];

  function test(Kql, RULES, tables, variation) {
    const clean = withoutAttack(tables);
    const changed = variation.make(clean, tables);
    const fires = (version) => RULES.filter((r) => variation.rules.includes(r.id) && r[version]).some((r) => Kql.execute(r[version], changed).rows.length > 0);
    return { first: fires("first"), now: fires("query"), tables: changed };
  }

  const api = { VARIATIONS, withoutAttack, test };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Variations = api;
})(typeof self !== "undefined" ? self : this);
