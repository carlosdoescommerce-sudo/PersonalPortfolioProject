// Every page has its security policy, working links and share details, and the stored library is the real one.
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const pages = ["", "notes", "workbench", "career-guide"].flatMap((folder) =>
  fs.readdirSync(path.join(root, folder)).filter((f) => f.endsWith(".html")).map((f) => path.posix.join(folder, f)));
const SITE = "https://carlosdoescommerce-sudo.github.io/PersonalPortfolioProject/";
const attributes = (html, name) => [...html.matchAll(new RegExp(`\\s${name}="([^"]*)"`, "g"))].map((m) => m[1].replace(/&amp;/g, "&"));

test("every page has a policy that only runs this site's scripts", () => {
  for (const page of pages) {
    const html = read(page);
    const policy = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/)?.[1];
    assert.ok(policy, `${page} has no policy`);
    assert.ok(html.indexOf("Content-Security-Policy") < html.search(/<script|<link rel="stylesheet"/), `${page} loads something before its policy`);
    const scripts = policy.split("; ").find((d) => d.startsWith("script-src "));
    assert.match(scripts, page === "jail-records-sql.html" ? /^script-src 'self' 'wasm-unsafe-eval'$/ : /^script-src 'self'$/, page);
    assert.match(policy, /^default-src 'none'; .*base-uri 'none'; form-action 'none'; require-trusted-types-for 'script'; trusted-types ('none'|casework)$/, page);
  }
});

test("no page has inline scripts, event attributes or files from another site", () => {
  for (const page of pages) {
    const html = read(page);
    assert.doesNotMatch(html, /<script(?![^>]*\ssrc=)/i, `${page} has an inline script`);
    assert.doesNotMatch(html, /<[a-z][^>]*\son[a-z]+=/i, `${page} has an event attribute`);
    for (const [, tag] of html.matchAll(/<((?:script|img|iframe|link rel="(?:stylesheet|preconnect|icon)")[^>]*)>/gi)) assert.doesNotMatch(tag, /(src|href)="(https?:)?\/\//, `${page}: ${tag}`);
  }
});

test("links to other sites can't reach back into this one", () => {
  for (const page of pages) for (const [link] of read(page).matchAll(/<a [^>]*target="_blank"[^>]*>/g)) assert.match(link, /rel="[^"]*noopener/, `${page}: ${link}`);
});

test("every link inside the site leads somewhere", () => {
  const ids = new Map(pages.map((page) => [page, new Set(attributes(read(page), "id"))]));
  for (const page of pages) {
    const html = read(page);
    for (const link of [...attributes(html, "href"), ...attributes(html, "src")]) {
      if (/^(https?:|mailto:|data:)/.test(link)) continue;
      const [address, hash] = link.replace(/^\/PersonalPortfolioProject\//, "").split("#"); // 404.html uses full paths
      const file = address ? path.posix.normalize(path.posix.join(path.posix.dirname(page), address.split("?")[0])) : page;
      assert.ok(fs.existsSync(path.join(root, file)), `${page} links to ${link}`);
      if (hash && ids.has(file)) assert.ok(ids.get(file).has(hash), `${page} links to a missing section, ${link}`);
    }
  }
});

test("every page can be shared with its own title, summary and picture", () => {
  const titles = new Set();
  for (const page of pages.filter((p) => p !== "404.html")) {
    const html = read(page);
    const get = (name) => html.match(new RegExp(`<meta property="og:${name}" content="([^"]*)">`))?.[1];
    assert.ok(get("title"), `${page} title`);
    assert.ok(get("description").length >= 40, `${page} description`);
    assert.equal(get("url"), SITE + (page === "index.html" ? "" : page.replace("index.html", "")), page);
    const picture = fs.readFileSync(path.join(root, get("image").replace(SITE, "")));
    let at = 2;
    while (![0xc0, 0xc2].includes(picture[at + 1])) at += 2 + picture.readUInt16BE(at + 2);
    assert.deepEqual([picture.readUInt16BE(at + 7), picture.readUInt16BE(at + 5)], [1200, 630], page);
    const title = html.match(/<title>([^<]*)<\/title>/)[1];
    assert.ok(!titles.has(title), `${page} repeats the title "${title}"`);
    titles.add(title);
  }
});

test("the stored SQLite library matches its recorded fingerprints", () => {
  for (const line of read("vendor/sqljs/SHA256SUMS").trim().split("\n")) {
    const [expected, file] = line.split(/\s+/);
    assert.equal(crypto.createHash("sha256").update(fs.readFileSync(path.join(root, "vendor/sqljs", file))).digest("hex"), expected, file);
  }
});

test("build steps are pinned to exact commits and versions", () => {
  const workflow = read(".github/workflows/test.yml");
  for (const [, version] of workflow.matchAll(/uses: [^@\s]+@(\S+)/g)) assert.match(version, /^[0-9a-f]{40}$/);
  assert.match(workflow, /permissions:\n {2}contents: read/);
  for (const line of read("requirements.txt").trim().split("\n")) assert.match(line, /^[\w.-]+==[\w.]+$/);
});

test("the project library lists every project and its build page", () => {
  const library = read("projects.html");
  for (const page of pages.filter((p) => p.startsWith("notes/"))) assert.ok(library.includes(`href="${page}"`), page);
  const shown = { intelligence: 9, security: 7, coursework: 3 };
  for (const [category, count] of Object.entries(shown)) assert.equal(library.split(`data-category="${category}"`).length - 1, count, category);
});
