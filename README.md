# Carlos Gomez | Portfolio

[Live site](https://carlosdoescommerce-sudo.github.io/PersonalPortfolioProject/) · [Resume (PDF)](files/carlos-gomez-resume.pdf) · [![Tests](https://github.com/carlosdoescommerce-sudo/PersonalPortfolioProject/actions/workflows/test.yml/badge.svg)](https://github.com/carlosdoescommerce-sudo/PersonalPortfolioProject/actions/workflows/test.yml)

Intelligence, corrections and cybersecurity projects that run in the browser. Each one has its data, a written finding and a short page on how it's built.

## Intelligence

| Project | What it does | Data |
| --- | --- | --- |
| [Austin Auto Theft](https://carlosdoescommerce-sudo.github.io/PersonalPortfolioProject/austin-auto-theft.html) | 26 rolling forecasts, Gi* hot spots with false discovery control, and a gradient boosted model that only ties a fading average | 25,136 real reports, City of Austin |
| [Jail Attack Patterns](https://carlosdoescommerce-sudo.github.io/PersonalPortfolioProject/jail-attacks.html) | Does one stabbing lead to another? Permutation tests, change points and a self-exciting model checked on planted data | 2,495 real incidents, New York City |
| [Jail Records in SQL](https://carlosdoescommerce-sudo.github.io/PersonalPortfolioProject/jail-records-sql.html) | SQLite audit against 28 CFR Part 23, record linkage with two surname matching, and a PostgreSQL schema that enforces the rule | Fictional |
| [Contact Pattern Analysis](https://carlosdoescommerce-sudo.github.io/PersonalPortfolioProject/contact-analysis.html) | Permutation tests on call timing, then a real wiretap network in a graph database | Fictional |
| [Jail Incident Rates](https://carlosdoescommerce-sudo.github.io/PersonalPortfolioProject/incident-rates.html) | Exact Poisson tests, power, and a Bayesian staffing forecast | Fictional |
| [Dallas Ransomware Brief](https://carlosdoescommerce-sudo.github.io/PersonalPortfolioProject/dallas-ransomware-brief.html) | Open source brief mapped to ATT&CK, with survival analysis of 110 ransomware groups and a STIX 2.1 bundle | 14 public sources |
| [Competing Hypotheses](https://carlosdoescommerce-sudo.github.io/PersonalPortfolioProject/competing-hypotheses.html) | A structured analysis tool with shared sources, Bayes' rule and what to check first | Yours, or the example |
| [Corrections Intelligence Workbench](https://carlosdoescommerce-sudo.github.io/PersonalPortfolioProject/workbench/index.html) | Capstone. Rate sources, trace reports to their origin, write a checked brief, and keep a sealed log of every action | Four fictional cases, 36 records |
| [Army Intelligence Modernization](https://carlosdoescommerce-sudo.github.io/PersonalPortfolioProject/army-intelligence-modernization.html) | Open source brief on new Army analyst tools, checked against federal contract records | 9 rated public sources |

## Security: real attack recordings

[Real Attack Test](https://carlosdoescommerce-sudo.github.io/PersonalPortfolioProject/real-attack-test.html): 65 Sigma rules, written on one public collection of recorded attacks and tested on two others, next to the public SigmaHQ rules. The plan and the rules were committed before each test. Everything needed to repeat it is in `analysis/real_attacks/`.

## Security: the Red River case

One fictional break-in, followed through four kinds of evidence. Start with the [incident report](https://carlosdoescommerce-sudo.github.io/PersonalPortfolioProject/red-river-report.html) ([PDF](files/red-river-incident-report.pdf)).

| Part | Project | What it does |
| --- | --- | --- |
| 1 | [Sign-in Log Triage](https://carlosdoescommerce-sudo.github.io/PersonalPortfolioProject/signin-triage.html) | Two alert rules, every threshold, and 12 recorded password sprays from six services |
| 2 | [DNS Packet Lab](https://carlosdoescommerce-sudo.github.io/PersonalPortfolioProject/dns-packet-lab.html) | Parses a raw `.pcap`, rebuilds the stolen file, and tests two rules on four real iodine tunnels. Suricata rules included |
| 3 | [Detection Lab](https://carlosdoescommerce-sudo.github.io/PersonalPortfolioProject/detection-lab.html) | A KQL engine with its own parser. Reads 98.6% of the public Sentinel rules and matches DuckDB on 5,000 random queries |
| 4 | [Endpoint Lab](https://carlosdoescommerce-sudo.github.io/PersonalPortfolioProject/endpoint-lab.html) | Process trees, decoded commands, stacking, six Sigma rules and a rarity model from seven real computers |

The report maps each gap to NIST CSF 2.0 and SP 800-53, and `tests/report.test.js` checks its times and counts against the raw logs.

## Security: this website

[Website Security Review](https://carlosdoescommerce-sudo.github.io/PersonalPortfolioProject/site-security-review.html): threats, findings and fixes for this site. `analysis/check_site.py` opens every page in a real browser, checks accessibility, and makes 126 attempts to run code through web addresses, saved data, opened files and text boxes.

## Class projects, taken further

| Project | What it does | Data |
| --- | --- | --- |
| [LE Intel Readiness](https://carlosdoescommerce-sudo.github.io/PersonalPortfolioProject/le-intel-readiness.html) | Reads analyst job rules two ways and turns the difference into questions for HR. Checked with the Z3 solver | Three City of Austin job descriptions |
| [Cyber Role Match](https://carlosdoescommerce-sudo.github.io/PersonalPortfolioProject/role-match.html) | Compares duties with cybersecurity work roles. Seven methods, 840 known answers and 22 outside job descriptions | NICE Framework 2.2.0, NIST |
| [5K Knowledge Base](https://carlosdoescommerce-sudo.github.io/PersonalPortfolioProject/knowledge-base-case-study.html) | Audits a 32 page site as a knowledge graph, with SHACL rules and graded search | My own site |

## Run it

```
git clone https://github.com/carlosdoescommerce-sudo/PersonalPortfolioProject
cd PersonalPortfolioProject
node --test                      # 188 tests, nothing to install
python3 -m http.server 8000      # then open http://localhost:8000
```

The independent checks use Python and standard scientific libraries:

```
pip install -r requirements.txt
python analysis/verify_austin.py      # PySAL
python analysis/verify_sql.py         # Python's own SQLite
python analysis/verify_jail_attacks.py  # NumPy
python analysis/verify_incidents.py   # SciPy
python analysis/verify_contacts.py    # NetworkX
python analysis/verify_signins.py
python analysis/verify_dns.py         # Scapy
python analysis/verify_sigma.py       # pySigma
python analysis/verify_role_match.py  # scikit-learn
python analysis/audit_knowledge_base.py  # NetworkX
```

A second set compares the work with outside tools and proves what can be proved. GitHub runs these too:

```
pip install -r requirements-extra.txt
python analysis/kql_vs_duckdb.py        # 5,000 random queries, my engine against DuckDB
node analysis/check_kql.js              # Microsoft's own KQL parser
python analysis/readiness_proofs.py     # Z3
python analysis/red_river_flow.py       # Z3 and Attack Flow
python analysis/kb_graph.py             # RDF, SPARQL and SHACL
python analysis/records/test_schema.py  # PostgreSQL 16
python analysis/make_sbom.py            # CycloneDX parts list
```

The longer studies (`austin_forecast.py`, `jail_hawkes.py`, `incident_bayes.py`, `records/linkage.py`, `caviar_network.py`, `leak_sites.py`, `role_match_methods.py` and the scripts in `real_attacks/`) each name what they need at the top. Their results are saved in `data/`, and the tests check that the pages quote them correctly.

## Layout

- `*.html`: the pages. `notes/` holds the "How it's built" pages.
- `workbench/`: the capstone. `career-guide/`: an earlier class project, kept up to date.
- `js/`: `geo-stats.js`, `jail-attacks.js`, `stats.js`, `kql.js`, `sigma.js`, `endpoint.js`, `pcap.js`, `text-match.js`, `kb-search.js` and `readiness.js` are standalone and tested. The rest run the pages.
- `analysis/`: Python that builds the data and checks the results separately.
- `detections/sigma/`: the Sigma rules for the Red River case. `detections/real-attacks/`: both versions of the rules for the Real Attack Test.
- `tests/`: automated tests, run by GitHub on every change.
- `data/`: every dataset used on the site.
- `files/`: PDFs. `previews/`: link preview pictures. `fonts/`: Manrope and IBM Plex Mono (open licenses).
- `vendor/sqljs/`: SQLite compiled for the browser (MIT license), the only outside library.

Austin crime reports are public domain data from the [City of Austin Open Data Portal](https://data.austintexas.gov/d/fdj4-gpfu). New York City jail figures come from [NYC Open Data](https://data.cityofnewyork.us/Public-Safety/Inmate-Incidents-Slashing-and-Stabbing/gakf-suji). The attack recordings are credited on the project page and are not copied here. All other case data is fictional.

This is a personal project. The views are my own and do not represent my employer, the U.S. Army or the Department of Defense. Nothing here comes from any agency's internal systems, and nothing here is an official product of any agency.
