# Carlos Gomez | Portfolio

[Live site](https://carlosdoescommerce-sudo.github.io/PersonalPortfolioProject/) · [![Tests](https://github.com/carlosdoescommerce-sudo/PersonalPortfolioProject/actions/workflows/test.yml/badge.svg)](https://github.com/carlosdoescommerce-sudo/PersonalPortfolioProject/actions/workflows/test.yml)

Intelligence, corrections and cybersecurity projects that run in the browser. Each one has its data, a written finding and a short page on how it's built.

## Security: the Red River case

One fictional break-in, followed through three kinds of evidence.

| Project | What it does |
| --- | --- |
| [Sign-in Log Triage](https://carlosdoescommerce-sudo.github.io/PersonalPortfolioProject/signin-triage.html) | Two alert rules and a sweep of every threshold. Shows why counting failures per account cannot find a password spray. |
| [DNS Packet Lab](https://carlosdoescommerce-sudo.github.io/PersonalPortfolioProject/dns-packet-lab.html) | Parses a raw `.pcap` in JavaScript, finds a DNS tunnel and rebuilds the stolen file. |
| [Detection Lab](https://carlosdoescommerce-sudo.github.io/PersonalPortfolioProject/detection-lab.html) | A KQL subset with its own tokenizer, parser and evaluator, plus six tested detection rules. |

## Intelligence

| Project | What it does |
| --- | --- |
| [Contact Pattern Analysis](https://carlosdoescommerce-sudo.github.io/PersonalPortfolioProject/contact-analysis.html) | Jail call records: permutation test, Holm correction and betweenness centrality. |
| [Jail Incident Rates](https://carlosdoescommerce-sudo.github.io/PersonalPortfolioProject/incident-rates.html) | Exact Poisson tests and empirical Bayes rates for small counts. |
| [Dallas Ransomware Brief](https://carlosdoescommerce-sudo.github.io/PersonalPortfolioProject/dallas-ransomware-brief.html) | Open source brief from 13 public sources, mapped to ATT&CK, with a STIX 2.1 bundle. |
| [Competing Hypotheses](https://carlosdoescommerce-sudo.github.io/PersonalPortfolioProject/competing-hypotheses.html) | A structured analysis tool with leave-one-out and Monte Carlo checks. |

## Run it

```
git clone https://github.com/carlosdoescommerce-sudo/PersonalPortfolioProject
cd PersonalPortfolioProject
node --test                      # 32 tests, nothing to install
python3 -m http.server 8000      # then open http://localhost:8000
```

The independent checks use Python:

```
pip install -r requirements.txt
python analysis/verify_signins.py
python analysis/verify_dns.py
python analysis/verify_incidents.py
python analysis/verify_contacts.py
```

## Layout

- `*.html`: the pages. `notes/` holds one "How it's built" page per project.
- `js/`: `pcap.js`, `kql.js` and `stats.js` are standalone and tested. The rest run the pages.
- `analysis/`: Python that builds the data and checks the results separately.
- `tests/`: automated tests, run by GitHub on every change.
- `data/`: call log, incident reports, sign-in log, packet capture and STIX bundle.

No JavaScript libraries are used. All case data is fictional or public. Nothing here comes from any agency's systems, and nothing here is an official product of any agency.
