import re
from pathlib import Path


def validate_project(root: Path, config: dict):
    issues = []

    worker = (root / config["worker"]).resolve()
    modules_dir = (
        root / config.get("modules", "src/modules")
    ).resolve()

    if not worker.is_relative_to(root):
        issues.append("ERROR: Worker outside project")
    elif not worker.is_file():
        issues.append("ERROR: Worker file missing")
    else:
        issues.append("OK: Worker found")

    seen = set()

    for route in config.get("routes", []):
        endpoint = route["path"]
        method = route.get("method", "GET").upper()
        module = route["module"]

        key = (method, endpoint)

        if key in seen:
            issues.append(
                f"ERROR: Duplicate route {method} {endpoint}"
            )

        seen.add(key)

        if (
            not re.fullmatch(r"[A-Za-z0-9_-]+\.js", module)
            or not endpoint.startswith("/")
        ):
            issues.append(
                f"ERROR: Invalid route definition: {endpoint}"
            )
            continue

        file = (modules_dir / module).resolve()

        if not file.is_relative_to(modules_dir):
            issues.append("ERROR: Unsafe module path")
        elif not file.is_file():
            issues.append(
                f"ERROR: Missing module {module}"
            )
        else:
            issues.append(f"OK: Module found {module}")

    return issues
