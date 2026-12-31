"""List everything this site depends on in one machine-readable file: a software bill of materials.

If a flaw is announced in any of these tomorrow, a scanner can read data/sbom.cdx.json and say
whether this site has it. Format: CycloneDX 1.6. Every shipped file is listed with its SHA-256.

Run:  python3 analysis/make_sbom.py      Needs: cyclonedx-python-lib[json-validation]
"""
import hashlib
import json
import re
import uuid
from pathlib import Path

from cyclonedx.schema import SchemaVersion
from cyclonedx.validation.json import JsonStrictValidator

ROOT = Path(__file__).resolve().parent.parent
sha = lambda p: hashlib.sha256((ROOT / p).read_bytes()).hexdigest()
workflow = "\n".join(p.read_text() for p in sorted((ROOT / ".github/workflows").glob("*.yml")))
parts = []


def add(kind, name, version, purl, where, licence=None, files=()):
    c = {"type": kind, "bom-ref": purl, "name": name, "version": version, "purl": purl, "scope": "required" if where == "shipped" else "excluded", "properties": [{"name": "site:use", "value": where}]}
    if licence:
        c["licenses"] = [{"license": {"id": licence}}]
    if files:
        c["components"] = [{"type": "file", "bom-ref": f, "name": f, "hashes": [{"alg": "SHA-256", "content": sha(f)}]} for f in files]
    parts.append(c)


add("library", "sql.js", "1.17.0", "pkg:npm/sql.js@1.17.0", "shipped", "MIT", ["vendor/sqljs/sql-wasm.js", "vendor/sqljs/sql-wasm.wasm"])
add("data", "Manrope", "shipped as woff2", "pkg:github/sharanda/manrope", "shipped", "OFL-1.1", sorted(f"fonts/{p.name}" for p in (ROOT / "fonts").glob("manrope*.woff2")))
add("data", "IBM Plex Mono", "shipped as woff2", "pkg:github/IBM/plex", "shipped", "OFL-1.1", sorted(f"fonts/{p.name}" for p in (ROOT / "fonts").glob("plex*.woff2")))
for line in sorted({x for f in ("requirements.txt", "requirements-extra.txt") for x in (ROOT / f).read_text().split()}):
    name, version = re.sub(r"\[.*?\]", "", line).split("==")
    add("library", name, version, f"pkg:pypi/{name.lower()}@{version}", "checks only")
for name, version in sorted(set(re.findall(r"(?<=\s)((?:@[\w-]+/)?[a-z][\w.-]*)@(\d+\.\d+\.\d+)", workflow))):
    add("library", name, version, f"pkg:npm/{name.replace('@', '%40')}@{version}", "checks only")
for name, version in sorted(set(re.findall(r"pip install [^\n]*?([a-z][\w-]*)==(\d[\w.]*)", workflow))):
    add("library", name, version, f"pkg:pypi/{name}@{version}", "checks only")
for name, commit, tag in sorted(set(re.findall(r"uses: ([\w./-]+)@([0-9a-f]{40}) # v([\d.]+)", workflow))):
    add("application", name, tag, f"pkg:github/{name}@{commit}", "build step")

bom = {"$schema": "http://cyclonedx.org/schema/bom-1.6.schema.json", "bomFormat": "CycloneDX", "specVersion": "1.6", "serialNumber": f"urn:uuid:{uuid.uuid5(uuid.NAMESPACE_URL, json.dumps(parts, sort_keys=True))}", "version": 1,
       "metadata": {"component": {"type": "application", "bom-ref": "site", "name": "PersonalPortfolioProject", "version": "main"}}, "components": parts}
text = json.dumps(bom, indent=1) + "\n"
problem = JsonStrictValidator(SchemaVersion.V1_6).validate_str(text)
assert problem is None, problem
(ROOT / "data" / "sbom.cdx.json").write_text(text)
use = [p["properties"][0]["value"] for p in parts]
print(len(parts), "parts:", {u: use.count(u) for u in dict.fromkeys(use)}, "valid CycloneDX 1.6")
