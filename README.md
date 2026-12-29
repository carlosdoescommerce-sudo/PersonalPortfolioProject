# Carlos Gomez | Portfolio

[Live site](https://carlosdoescommerce-sudo.github.io/PersonalPortfolioProject/) · [Resume (PDF)](files/carlos-gomez-resume.pdf) · [![Tests](https://github.com/carlosdoescommerce-sudo/PersonalPortfolioProject/actions/workflows/test.yml/badge.svg)](https://github.com/carlosdoescommerce-sudo/PersonalPortfolioProject/actions/workflows/test.yml)

Intelligence, corrections and cybersecurity projects that run in the browser. Each one has its data, a written finding and a short page on how it's built.

## Intelligence

| Project | What it does | Data |
| --- | --- | --- |
| [Austin Auto Theft](https://carlosdoescommerce-sudo.github.io/PersonalPortfolioProject/austin-auto-theft.html) | Crime map, hot spots (Getis-Ord Gi*), and a backtest of four ways to choose where to look next | 25,136 real reports, City of Austin |
| [Jail Records in SQL](https://carlosdoescommerce-sudo.github.io/PersonalPortfolioProject/jail-records-sql.html) | Ten SQL questions, ending with an audit against 28 CFR Part 23 | Fictional |
| [Contact Pattern Analysis](https://carlosdoescommerce-sudo.github.io/PersonalPortfolioProject/contact-analysis.html) | Jail call records: permutation test, Holm correction, betweenness, exports for link chart tools | Fictional |
| [Jail Incident Rates](https://carlosdoescommerce-sudo.github.io/PersonalPortfolioProject/incident-rates.html) | Exact Poisson tests, empirical Bayes rates, control chart and power | Fictional |
| [Dallas Ransomware Brief](https://carlosdoescommerce-sudo.github.io/PersonalPortfolioProject/dallas-ransomware-brief.html) | Open source brief mapped to ATT&CK, with a STIX 2.1 bundle | 13 public sources |
| [Competing Hypotheses](https://carlosdoescommerce-sudo.github.io/PersonalPortfolioProject/competing-hypotheses.html) | A structured analysis tool, checked with Bayes' rule and Monte Carlo trials | Yours, or the example |

## Security: the Red River case

One fictional break-in, followed through four kinds of evidence. Start with the [incident report](https://carlosdoescommerce-sudo.github.io/PersonalPortfolioProject/red-river-report.html) ([PDF](files/red-river-incident-report.pdf)).

| Part | Project | What it does |
| --- | --- | --- |
| 1 | [Sign-in Log Triage](https://carlosdoescommerce-sudo.github.io/PersonalPortfolioProject/signin-triage.html) | Two alert rules, every threshold, and how early each would have warned |
| 2 | [DNS Packet Lab](https://carlosdoescommerce-sudo.github.io/PersonalPortfolioProject/dns-packet-lab.html) | Parses a raw `.pcap`, finds a DNS tunnel and rebuilds the stolen file |
| 3 | [Detection Lab](https://carlosdoescommerce-sudo.github.io/PersonalPortfolioProject/detection-lab.html) | A KQL subset with its own parser, plus seven tested rules |
| 4 | [Endpoint Lab](https://carlosdoescommerce-sudo.github.io/PersonalPortfolioProject/endpoint-lab.html) | Process trees, decoded commands, stacking and five Sigma rules |

## Run it

```
git clone https://github.com/carlosdoescommerce-sudo/PersonalPortfolioProject
cd PersonalPortfolioProject
node --test                      # 61 tests, nothing to install
python3 -m http.server 8000      # then open http://localhost:8000
```

The independent checks use Python and standard scientific libraries:

```
pip install -r requirements.txt
python analysis/verify_austin.py      # PySAL
python analysis/verify_sql.py         # Python's own SQLite
python analysis/verify_incidents.py   # SciPy
python analysis/verify_contacts.py    # NetworkX
python analysis/verify_signins.py
python analysis/verify_dns.py         # Scapy
python analysis/verify_sigma.py       # pySigma
```

## Layout

- `*.html`: the pages. `notes/` holds the "How it's built" pages.
- `js/`: `geo-stats.js`, `stats.js`, `kql.js`, `sigma.js`, `endpoint.js` and `pcap.js` are standalone and tested. The rest run the pages.
- `analysis/`: Python that builds the data and checks the results separately.
- `detections/sigma/`: the Sigma rules.
- `tests/`: automated tests, run by GitHub on every change.
- `data/`: every dataset used on the site.
- `files/`: PDFs.
- `vendor/sqljs/`: SQLite compiled for the browser (MIT license), the only outside library.

Austin crime reports are public domain data from the [City of Austin Open Data Portal](https://data.austintexas.gov/d/fdj4-gpfu). All other case data is fictional. Nothing here comes from any agency's internal systems, and nothing here is an official product of any agency.
