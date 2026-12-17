import argparse
import json
import sys
from pathlib import Path

from modules.scanner import scan_project
from modules.router import generate_routes
from modules.database import check_database
from modules.validator import validate_project


CONFIG_NAME = "backend.config.json"


def find_config(start_dir):
    """Find a project config in the current directory or its parents."""
    current = Path(start_dir).resolve()

    for directory in (current, *current.parents):
        candidate = directory / CONFIG_NAME

        if candidate.is_file():
            return candidate

    return None


def load_config(config_path):
    """Read and validate the project configuration."""
    try:
        with config_path.open("r", encoding="utf-8") as file:
            config = json.load(file)

    except (OSError, json.JSONDecodeError) as error:
        raise ValueError(
            f"Cannot read configuration: {error}"
        ) from error

    if not isinstance(config, dict):
        raise ValueError("Configuration must be a JSON object")

    for field in ("project", "worker"):
        if not isinstance(config.get(field), str) or not config[field\]:
            raise ValueError(f"Missing required field: {field}")

    return config


def resolve_project_root(config, config_path):
    """Resolve project_root relative to the config file."""
    configured_root = config.get("project_root", ".")

    root = Path(configured_root).expanduser()

    if not root.is_absolute():
        root = config_path.parent / root

    root = root.resolve()

    if not root.is_dir():
        raise ValueError(f"Project directory not found: {root}")

    return root


def print_issues(issues):
    """Display validation and database results."""
    for issue in issues:
        print(f"  {issue}")


def main():
    parser = argparse.ArgumentParser(
        description="Automation Center - Python Backend Manager"
    )

    parser.add_argument(
        "--config",
        help="Path to a specific backend.config.json"
    )

    parser.add_argument(
        "--apply",
        action="store_true",
        help="Generate route wiring after validation"
    )

    args = parser.parse_args()

    try:
        if args.config:
            config_path = Path(args.config).expanduser().resolve()
        else:
            config_path = find_config(Path.cwd())

        if config_path is None:
            raise ValueError(
                "No backend.config.json found in the current "
                "directory or its parent directories. "
                "Use --config to select a project manually."
            )

        if not config_path.is_file():
            raise ValueError(
                f"Configuration file not found: {config_path}"
            )

        config = load_config(config_path)
        root = resolve_project_root(config, config_path)

        print("\n" + "=" * 55)
        print("AUTOMATION CENTER - BACKEND MANAGER")
        print("=" * 55)
        print(f"Project: {config['project']}")
        print(f"Location: {root}")
        print(f"Configuration: {config_path}")
        print("=" * 55)

        print("\n[1/4] Scanning project...")
        scan = scan_project(root)

        for name, count in scan.items():
            print(f"  {name}: {count}")

        print("\n[2/4] Checking database...")
        database_issues = check_database(root, config)
        print_issues(database_issues)

        print("\n[3/4] Validating backend...")
        validation_issues = validate_project(root, config)
        print_issues(validation_issues)

        all_issues = database_issues + validation_issues

        errors = [
            issue for issue in all_issues
            if issue.startswith("ERROR:")
        ]

        print("\n[4/4] Route generation...")

        if errors:
            print("  BLOCKED: Fix validation errors first.")

        elif args.apply:
            output = generate_routes(root, config)
            print(f"  Generated: {output}")

        else:
            print("  PREVIEW: No files modified.")
            print("  Use --apply to generate routes.")

        print("\n" + "=" * 55)

        if errors:
            print(f"FAILED: {len(errors)} error(s) detected.")
            return 1

        print("COMPLETED SUCCESSFULLY")
        return 0

    except (ValueError, OSError, KeyError, TypeError) as error:
        print(f"\nERROR: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
