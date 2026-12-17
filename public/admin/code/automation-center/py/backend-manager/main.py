import argparse
import json
from pathlib import Path

from modules.scanner import scan_project
from modules.router import generate_routes
from modules.database import check_database
from modules.validator import validate_project


def main():
    parser = argparse.ArgumentParser(
        description="Universal Backend Manager"
    )

    parser.add_argument(
        "--config",
        default="projects/backend.config.json"
    )

    parser.add_argument(
        "--apply",
        action="store_true",
        help="Generate route files"
    )

    args = parser.parse_args()

    config_path = Path(args.config).resolve()

    if not config_path.is_file():
        raise SystemExit(
            f"Configuration not found: {config_path}"
        )

    config = json.loads(
        config_path.read_text(encoding="utf-8")
    )

    root = Path(config["project_root"]).expanduser().resolve()

    if not root.is_dir():
        raise SystemExit(f"Project not found: {root}")

    print(f"\nBackend Manager: {config['project']}")
    print(f"Project directory: {root}\n")

    scan = scan_project(root)
    database = check_database(root, config)
    validation = validate_project(root, config)

    for issue in database + validation:
        print(issue)

    errors = [
        issue for issue in database + validation
        if issue.startswith("ERROR:")
    ]

    if args.apply and not errors:
        output = generate_routes(root, config)
        print(f"Generated: {output}")

    elif args.apply:
        print("Generation stopped due to errors.")

    else:
        print("Preview only. Use --apply to generate.")

    print("\nProject scan:")
    for name, count in scan.items():
        print(f"  {name}: {count}")


if __name__ == "__main__":
    main()
