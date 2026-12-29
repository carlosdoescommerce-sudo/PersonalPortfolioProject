"""Open every page of the site in a real browser and try to break it.

For each page, on a desktop and a phone screen, this checks:
  1. no script errors, and nothing blocked by the page's own security policy
  2. no request to any other website
  3. no sideways scrolling
  4. accessibility rules (axe-core), in the light and dark themes
Then it tries to run code through web addresses, saved browser data, opened files
and text boxes. Any payload that runs is a failure.

Run: pip install playwright && playwright install chromium
     npm install --no-save axe-core@4.14.1
     python analysis/check_site.py
"""
import functools
import http.server
import json
import os
import sys
import tempfile
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
AXE = Path(os.environ.get("AXE_FILE", ROOT / "node_modules/axe-core/axe.min.js"))
PAGES = sorted(str(p.relative_to(ROOT)).replace("\\", "/") for d in ("", "notes", "workbench", "career-guide") for p in (ROOT / d).glob("*.html"))
VIEWS = [f"workbench/analysis.html?case={c}&view={v}" for c in ("payment", "handoff", "radio", "request") for v in ("links", "timeline", "origins", "theories", "findings")]
RULES = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]


class Quiet(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):  # 404.html uses the full address it has on GitHub Pages
        return super().translate_path(path.removeprefix("/PersonalPortfolioProject"))

    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT)))
threading.Thread(target=server.serve_forever, daemon=True).start()
BASE = f"http://127.0.0.1:{server.server_port}/"
problems, counts = [], {"loads": 0, "axe": 0, "probes": 0}


def fail(*parts):
    problems.append(" | ".join(str(p) for p in parts))


def watch(page, name):
    page.on("console", lambda m: fail(name, "console", m.text[:200]) if m.type == "error" else None)
    page.on("pageerror", lambda e: fail(name, "script error", str(e)[:200]))
    page.on("request", lambda r: fail(name, "outside request", r.url[:120]) if not r.url.startswith((BASE, "data:", "blob:")) and "data.austintexas.gov" not in r.url else None)
    # The Austin page asks the city for the newest count. Answer it here so the check works offline.
    page.route("https://data.austintexas.gov/**", lambda r: r.fulfill(json=[], headers={"Access-Control-Allow-Origin": "*"}))


def look(browser):
    for width, height, theme in ((1366, 850, "light"), (390, 844, "light"), (1366, 850, "dark")):
        context = browser.new_context(viewport={"width": width, "height": height}, reduced_motion="reduce")
        context.add_init_script(f"localStorage.setItem('portfolio-theme', '{theme}')")
        for name in PAGES + VIEWS:
            if theme == "dark" and name.startswith(("workbench", "career-guide")):
                continue
            page = context.new_page()
            watch(page, f"{name} {width} {theme}")
            page.goto(BASE + name)
            page.wait_for_load_state("networkidle")
            counts["loads"] += 1
            if page.evaluate("document.documentElement.scrollWidth > innerWidth + 1"):
                fail(name, width, "scrolls sideways")
            if AXE.exists():
                page.evaluate(AXE.read_text(encoding="utf8"))
                found = page.evaluate("rules => axe.run(document, {runOnly: rules}).then(r => r.violations.map(v => [v.id, v.nodes.length, v.nodes[0].target.join(' ')]))", RULES)
                counts["axe"] += 1
                for rule, number, where in found:
                    fail(name, width, theme, "accessibility", rule, number, where[:120])
            page.close()
        context.close()


# Each payload sets a flag if it ever runs.
PAYLOADS = ['<img src=x onerror="window.__hit=1">', '"><svg onload="window.__hit=1">', "<script>window.__hit=1</script>", "javascript:window.__hit=1", "'-(window.__hit=1)-'"]


def attack(browser):
    context = browser.new_context(viewport={"width": 1366, "height": 850})

    def ran(page, what):
        counts["probes"] += 1
        page.wait_for_timeout(60)
        if page.evaluate("window.__hit === 1"):
            fail("CODE RAN", what)

    for payload in PAYLOADS:
        # Web addresses
        for name, keys in (("workbench/index.html", ["case"]), ("workbench/library.html", ["who", "file", "case"]), ("workbench/reports.html", ["s", "with"]),
                           ("workbench/analysis.html", ["view", "ref", "sources"]), ("projects.html", ["skill"])):
            for key in keys:
                page = context.new_page()
                page.goto(BASE + name)
                page.evaluate("([k, v]) => { const u = new URL(location.href); u.searchParams.set(k, v); location.assign(u.href + '#' + encodeURIComponent(v)); }", [key, payload])
                page.wait_for_load_state("networkidle")
                ran(page, f"{name}?{key}= {payload}")
                page.close()
        # Saved browser data, as if another page had tampered with it
        bad = {"reviews": {"1": {"rel": payload, "cred": payload, "why": payload}}, "drafts": {"2": {"rel": "B", "cred": "2", "why": payload}},
               "findings": [{"kind": "judgment", "text": payload, "likelihood": payload, "conf": payload, "limit": payload, "sources": [1]}],
               "draft": {"kind": "judgment", "text": payload, "limit": payload, "sources": [2]}, "marks": {"1": [payload, "I", "C"]}, "theories": {"0": payload},
               "brief": {"bottom": payload, "alternative": payload, "gap": payload, "next": payload}, "log": [{"text": payload, "at": payload}], "notes": payload}
        for name in ("workbench/index.html", "workbench/reports.html", "workbench/analysis.html?view=findings", "workbench/analysis.html?view=theories", "workbench/brief.html"):
            page = context.new_page()
            page.goto(BASE + name)
            page.evaluate("v => { for (const c of ['payment', 'handoff', 'radio', 'request']) localStorage.setItem('workbench:v2:' + c, v); }", json.dumps(bad))
            page.reload()
            page.wait_for_load_state("networkidle")
            if page.locator("#check").count():
                page.click("#check")
            ran(page, f"{name} saved data {payload}")
            page.evaluate("localStorage.clear()")
            page.close()
        # Text boxes and search fields on every page that has them
        for name in ("competing-hypotheses.html", "detection-lab.html", "jail-records-sql.html", "role-match.html", "knowledge-base-case-study.html", "real-attack-test.html", "workbench/library.html", "workbench/reports.html", "workbench/brief.html"):
            page = context.new_page()
            page.goto(BASE + name)
            page.wait_for_load_state("networkidle")
            for box in page.locator("input[type=text]:visible, input[type=search]:visible, textarea:visible").all()[:6]:
                box.fill(payload)
            for button in ("#run", "#run-query", "#run-sql", "#check", "#copy"):
                if page.locator(button).count() and page.locator(button).first.is_visible():
                    page.locator(button).first.click()
            ran(page, f"{name} text boxes {payload}")
            page.close()
        # Files opened by the reader
        with tempfile.TemporaryDirectory() as folder:
            board = Path(folder) / f"board{PAYLOADS.index(payload)}.json"
            board.write_text(json.dumps({"question": payload, "hypotheses": [payload, "b"], "evidence": [{"text": payload, "trust": 2, "marks": ["C", "I"]}]}), encoding="utf8")
            page = context.new_page()
            page.goto(BASE + "competing-hypotheses.html")
            page.wait_for_load_state("networkidle")
            page.set_input_files("#import", str(board))
            ran(page, f"opened board {payload}")
            page.close()
    # A capture file that isn't one
    with tempfile.TemporaryDirectory() as folder:
        junk = Path(folder) / "junk.pcap"
        junk.write_bytes(b"\xd4\xc3\xb2\xa1" + bytes(range(256)) * 4)
        page = context.new_page()
        page.goto(BASE + "dns-packet-lab.html")
        page.wait_for_load_state("networkidle")
        if page.locator("input[type=file]").count():
            page.locator("input[type=file]").first.set_input_files(str(junk))
        ran(page, "broken capture file")
        page.close()
    context.close()


with sync_playwright() as p:
    try:
        browser = p.chromium.launch()
    except Exception:
        browser = p.chromium.launch(channel="chrome")
    if "--probe" not in sys.argv:
        look(browser)
    if "--look" not in sys.argv:
        attack(browser)
    browser.close()

if "--probe" not in sys.argv and not AXE.exists():
    fail("axe-core is not installed, so accessibility was not checked")
for line in dict.fromkeys(problems):
    print(line)
print(f"{len(PAGES)} pages, {counts['loads']} page loads, {counts['axe']} accessibility runs, {counts['probes']} attempts to run code, {len(set(problems))} problems")
sys.exit(bool(problems))
