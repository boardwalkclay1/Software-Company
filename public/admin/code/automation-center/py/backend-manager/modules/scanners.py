from pathlib import Path


def scan_project(root: Path):
    extensions = {
        ".html": "HTML files",
        ".js": "JavaScript files",
        ".py": "Python files",
        ".sql": "SQL files",
        ".json": "JSON files",
        ".css": "CSS files"
    }

    counts = {label: 0 for label in extensions.values()}

    ignored = {
        "node_modules",
        ".git",
        ".wrangler",
        "__pycache__",
        "dist"
    }

    for path in root.rglob("*"):
        if not path.is_file():
            continue

        if any(part in ignored for part in path.parts):
            continue

        label = extensions.get(path.suffix.lower())

        if label:
            counts[label] += 1

    return counts
