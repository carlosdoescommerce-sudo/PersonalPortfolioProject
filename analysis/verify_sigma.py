"""Validate the Sigma rules with pySigma, then rebuild js/sigma-rules.js from them.

Needs: pip install pyyaml pysigma pysigma-backend-kusto
"""
import json
from pathlib import Path

import yaml
from sigma.backends.kusto import KustoBackend
from sigma.collection import SigmaCollection
from sigma.exceptions import SigmaTransformationError
from sigma.pipelines.azuremonitor import azure_monitor_pipeline
from sigma.pipelines.microsoftxdr import microsoft_xdr_pipeline
from sigma.validation import SigmaValidator
from sigma.validators.core import validators

ROOT = Path(__file__).resolve().parent.parent
ORDER = ["double-extension-shortcut", "any-encoded-powershell", "hidden-encoded-powershell", "task-from-user-folder", "task-registered-user-script", "powershell-dns-outside"]
# These two checks download MITRE data, so they are left out to keep this offline.
validator = SigmaValidator([v for k, v in validators.items() if "attack" not in k.lower() and "d3" not in k.lower()])
defender = KustoBackend(processing_pipeline=microsoft_xdr_pipeline())
sentinel = KustoBackend(processing_pipeline=azure_monitor_pipeline())

rules = []
for name in ORDER:
    text = (ROOT / "detections" / "sigma" / f"{name}.yml").read_text()
    collection = SigmaCollection.from_yaml(text)
    issues = validator.validate_rules(collection)
    assert not issues, (name, issues)
    try:
        # Windows security events live in Sentinel. The rest are Defender tables.
        backend = sentinel if "service: security" in text else defender
        kql = backend.convert(collection)[0].strip()
    except SigmaTransformationError:  # Defender has no standard table for this kind of event
        kql = ""
    rules.append({"name": name, "text": text, "rule": yaml.safe_load(text) | {"date": ""}, "kql": kql})
    print("valid:", name)
out = "// Built from detections/sigma by analysis/verify_sigma.py. Do not edit by hand.\n(function (root) {\n  const rules = " + json.dumps(rules, indent=2).replace("\n", "\n  ") + ";\n  if (typeof module !== \"undefined\" && module.exports) module.exports = rules; else root.SIGMA_RULES = rules;\n})(typeof self !== \"undefined\" ? self : this);\n"
(ROOT / "js" / "sigma-rules.js").write_text(out)
