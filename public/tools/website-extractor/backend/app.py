import os
import re
import io
import time
import uuid
import socket
import zipfile
import ipaddress
import hashlib

from urllib.parse import urljoin, urlsplit, urlunsplit, unquote
from flask import Flask, request, jsonify, send_file
from flask_cors import CORS
from bs4 import BeautifulSoup
import requests

app = Flask(__name__)

CORS(app, resources={
    r"/api/website-extractor/*": {
        "origins": os.environ.get(
            "SITE_VAULT_FRONTEND_ORIGIN",
            "http://localhost:5500"
        )
    }
})

API_PREFIX = "/api/website-extractor"

ALLOWED_HOSTS = {
    host.strip().lower()
    for host in os.environ.get(
        "SITE_VAULT_ALLOWED_HOSTS", ""
    ).split(",")
    if host.strip()
}

MAX_FILES = 60
MAX_ITEM_BYTES = 2_000_000
MAX_TOTAL_BYTES = 15_000_000
PROJECT_TTL = 1800

projects = {}


def validate_url(raw, root_host=None):
    parsed = urlsplit(raw)

    if (
        parsed.scheme != "https"
        or not parsed.hostname
        or parsed.username
        or parsed.password
        or parsed.port not in (None, 443)
    ):
        raise ValueError("Only standard HTTPS URLs are allowed.")

    host = parsed.hostname.lower().rstrip(".")

    if host not in ALLOWED_HOSTS:
        raise ValueError(
            "Domain not approved. Add your owned domain "
            "to SITE_VAULT_ALLOWED_HOSTS."
        )

    if root_host and host != root_host:
        raise ValueError("External domains are not included.")

    addresses = socket.getaddrinfo(
        host, 443, type=socket.SOCK_STREAM
    )

    for address in addresses:
        ip = ipaddress.ip_address(address[4][0])

        if not ip.is_global:
            raise ValueError(
                "Private or reserved network targets are blocked."
            )

    return urlunsplit((
        "https",
        host,
        parsed.path or "/",
        parsed.query,
        ""
    ))


def file_type(content_type, path):
    path = path.lower()
    content_type = content_type.lower()

    if "html" in content_type or path.endswith((".html", ".htm")):
        return "html"

    if "css" in content_type or path.endswith(".css"):
        return "css"

    if "javascript" in content_type or path.endswith((".js", ".mjs")):
        return "js"

    if content_type.startswith("image/"):
        return "image"

    if content_type.startswith("font/") or path.endswith(
        (".woff", ".woff2", ".ttf", ".otf")
    ):
        return "font"

    return "other"


def safe_filename(url, kind):
    parsed = urlsplit(url)
    path = unquote(parsed.path)

    segments = [
        segment
        for segment in path.split("/")
        if segment not in ("", ".", "..")
    ]

    segments = [
        re.sub(r"[^a-zA-Z0-9._-]", "_", segment)[:90]
        for segment in segments
    ]

    name = segments[-1] if segments else "index.html"

    if "." not in name:
        extensions = {
            "html": ".html",
            "css": ".css",
            "js": ".js",
            "image": ".png",
            "font": ".woff2",
            "other": ".bin"
        }

        name += extensions.get(kind, ".bin")

    if parsed.query:
        stem, ext = os.path.splitext(name)
        digest = hashlib.sha256(
            url.encode("utf-8")
        ).hexdigest()[:8]
        name = f"{stem}-{digest}{ext}"

    folder = {
        "html": "",
        "css": "css/",
        "js": "js/",
        "image": "assets/images/",
        "font": "assets/fonts/",
        "other": "assets/other/"
    }[kind]

    return folder + name


def fetch_resource(session, url):
    response = session.get(
        url,
        timeout=(4, 8),
        allow_redirects=False,
        stream=True,
        headers={
            "User-Agent": "GoTimeSiteVault/1.0"
        }
    )

    if response.status_code != 200:
        raise ValueError(
            f"HTTP {response.status_code}. Redirects are not followed."
        )

    content_type = response.headers.get(
        "content-type", ""
    ).split(";")[0].lower()

    supported = (
        content_type.startswith("text/")
        or content_type.startswith("image/")
        or content_type.startswith("font/")
        or content_type in (
            "application/javascript",
            "application/x-javascript",
            "application/json"
        )
    )

    if not supported:
        raise ValueError("Unsupported content type.")

    data = bytearray()

    for chunk in response.iter_content(65536):
        data.extend(chunk)

        if len(data) > MAX_ITEM_BYTES:
            raise ValueError("File exceeds size limit.")

    return bytes(data), content_type


def collect_resources(html, page_url, root_host):
    soup = BeautifulSoup(html, "html.parser")
    urls = []

    for tag, attribute in (
        ("link", "href"),
        ("script", "src"),
        ("img", "src"),
        ("source", "src")
    ):
        for element in soup.find_all(tag):
            value = element.get(attribute)

            if not value or value.startswith(
                ("data:", "#", "javascript:")
            ):
                continue

            target = urljoin(page_url, value)

            try:
                target = validate_url(target, root_host)
                urls.append(target)
            except ValueError:
                continue

    return list(dict.fromkeys(urls))


def capture_website(options):
    start_url = validate_url(options["url"])
    root_host = urlsplit(start_url).hostname

    include = options.get("include", {})
    enabled = {
        "html": include.get("html", True),
        "css": include.get("css", True),
        "js": include.get("js", True),
        "image": include.get("images", True),
        "font": include.get("fonts", True),
        "other": False
    }

    project_name = re.sub(
        r"[^a-z0-9_-]+",
        "-",
        str(options.get("projectName", "website-project")).lower()
    ).strip("-")[:60] or "website-project"

    session = requests.Session()
    session.trust_env = False

    pending = [start_url]
    visited = set()
    collected = []
    archive_files = {}
    errors = []
    total_bytes = 0

    while pending and len(visited) < MAX_FILES:
        url = pending.pop(0)

        if url in visited:
            continue

        visited.add(url)

        try:
            validate_url(url, root_host)

            data, content_type = fetch_resource(session, url)

            kind = file_type(
                content_type,
                urlsplit(url).path
            )

            if kind == "html":
                links = collect_resources(
                    data, url, root_host
                )

                for link in links:
                    if link not in visited and link not in pending:
                        pending.append(link)

            if not enabled.get(kind, False):
                continue

            if total_bytes + len(data) > MAX_TOTAL_BYTES:
                raise ValueError("Project size limit reached.")

            path = safe_filename(url, kind)

            # Avoid overwriting files with identical names.
            if path in archive_files:
                digest = hashlib.sha256(
                    url.encode()
                ).hexdigest()[:8]

                stem, ext = os.path.splitext(path)
                path = f"{stem}-{digest}{ext}"

            archive_files[path] = data
            total_bytes += len(data)

            collected.append({
                "name": os.path.basename(path),
                "path": path,
                "type": kind,
                "size": len(data),
                "sourceUrl": url
            })

        except Exception as error:
            errors.append({
                "url": url,
                "error": str(error)
            })

    if not collected:
        raise ValueError(
            "No accessible files could be collected."
        )

    archive = io.BytesIO()

    with zipfile.ZipFile(
        archive, "w", zipfile.ZIP_DEFLATED
    ) as zip_file:

        for path, data in archive_files.items():
            zip_file.writestr(
                f"{project_name}/{path}", data
            )

        report = [
            "GO TIME WEBSITE EXTRACTOR",
            f"Project: {project_name}",
            f"Source: {start_url}",
            f"Files: {len(collected)}",
            "",
            "Failed resources:"
        ]

        report.extend(
            f"{entry['url']}: {entry['error']}"
            for entry in errors
        )

        zip_file.writestr(
            f"{project_name}/IMPORT-REPORT.txt",
            "\n".join(report)
        )

    archive.seek(0)

    return project_name, collected, archive.getvalue()


@app.post(f"{API_PREFIX}/capture")
def capture_endpoint():
    try:
        options = request.get_json(silent=True) or {}

        if options.get("authorized") is not True:
            return jsonify({
                "error": "Website ownership or permission is required."
            }), 400

        if not options.get("url"):
            return jsonify({
                "error": "A website URL is required."
            }), 400

        name, files, zip_data = capture_website(options)

        download_id = uuid.uuid4().hex

        now = time.time()

        for key, item in list(projects.items()):
            if now - item["created"] > PROJECT_TTL:
                del projects[key]

        projects[download_id] = {
            "created": now,
            "name": name,
            "data": zip_data
        }

        return jsonify({
            "projectName": name,
            "downloadId": download_id,
            "files": files
        })

    except Exception as error:
        return jsonify({
            "error": str(error)
        }), 400


@app.get(f"{API_PREFIX}/download/<download_id>")
def download_endpoint(download_id):
    project = projects.get(download_id)

    if not project:
        return jsonify({
            "error": "Project not found or expired."
        }), 404

    if time.time() - project["created"] > PROJECT_TTL:
        del projects[download_id]

        return jsonify({
            "error": "Project download expired."
        }), 410

    return send_file(
        io.BytesIO(project["data"]),
        mimetype="application/zip",
        as_attachment=True,
        download_name=f"{project['name']}.zip"
    )


if __name__ == "__main__":
    app.run(
        host="127.0.0.1",
        port=5050,
        debug=False
    )
