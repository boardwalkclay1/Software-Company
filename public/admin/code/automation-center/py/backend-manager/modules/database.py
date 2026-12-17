import json
from pathlib import Path


def check_database(root: Path, config: dict):
    issues = []

    binding = config.get("database")

    if not binding:
        return ["INFO: No D1 database configured"]

    wrangler = root / "wrangler.json"

    if not wrangler.exists():
        return [
            "INFO: No wrangler.json found. "
            "Check wrangler.jsonc or wrangler.toml manually."
        ]

    try:
        data = json.loads(
            wrangler.read_text(encoding="utf-8")
        )
    except json.JSONDecodeError:
        return ["ERROR: Invalid wrangler.json"]

    databases = data.get("d1_databases", [])

    bindings = [
        db.get("binding") for db in databases
    ]

    if binding not in bindings:
        issues.append(
            f"ERROR: Missing D1 binding: {binding}"
        )
    else:
        issues.append(
            f"OK: D1 binding found: {binding}"
        )

    return issues
