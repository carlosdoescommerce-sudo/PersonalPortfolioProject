// Runs the known-answer test behind Cyber Role Match and saves it for the page.
// node analysis/test_role_match.js
const fs = require("node:fs"), path = require("node:path");
const RoleMatch = require("../js/role-match.js");
const file = name => path.join(__dirname, "../data", name);
const nice = JSON.parse(fs.readFileSync(file("nice-2.2.0.json"), "utf8"));
const result = { rounds: 20, roles: nice.roles.length, eight: RoleMatch.hiddenTaskTest(nice, { take: 8, rounds: 20 }), four: RoleMatch.hiddenTaskTest(nice, { take: 4, rounds: 20 }) };
fs.writeFileSync(file("role-match-test.json"), JSON.stringify(result) + "\n");
console.log(result);
