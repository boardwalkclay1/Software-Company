import json
import secrets
import subprocess
import sys
import threading
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

MANAGER = Path(__file__).resolve().parent
CENTER = MANAGER.parent.parent
MAIN = MANAGER / "main.py"

HOST = "127.0.0.1"
PORT = 8765
TOKEN = secrets.token_urlsafe(32)
RUN_LOCK = threading.Lock()


class DashboardHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(
            *args,
            directory=str(CENTER),
            **kwargs
        )

    def send_json(self, status, data):
        body = json.dumps(data).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = urlsplit(self.path).path

        if path == "/api/backend/session":
            if self.headers.get("Host") not in (
                f"{HOST}:{PORT}",
                f"localhost:{PORT}"
            ):
                return self.send_error(403)

            return self.send_json(200, {"token": TOKEN})

        if path.startswith("/api/"):
            return self.send_json(404, {"error": "Unknown API"})

        return super().do_GET()

    def do_POST(self):
        if urlsplit(self.path).path != "/api/backend/run":
            return self.send_json(404, {"error": "Unknown API"})

        origin = self.headers.get("Origin", "")
        allowed = (
            f"http://{HOST}:{PORT}",
            f"http://localhost:{PORT}"
        )

        if (
            origin not in allowed
            or self.headers.get("X-Automation-Token") != TOKEN
            or self.headers.get("Content-Type", "").split(";")[0]
               != "application/json"
        ):
            return self.send_json(403, {"error": "Forbidden"})

        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 8192:
                return self.send_json(400, {"error": "Invalid size"})

            data = json.loads(
                self.rfile.read(length).decode("utf-8")
            )

            config = data.get("config", "")
            apply = data.get("apply", False)

            if not isinstance(config, str):
                raise ValueError("Invalid config path")

            if not isinstance(apply, bool):
                raise ValueError("Invalid apply option")

            if not config.strip():
                raise ValueError("Enter a project config path")

            config_path = Path(config).expanduser().resolve()

            if (
                config_path.name != "backend.config.json"
                or not config_path.is_file()
            ):
                raise ValueError("Valid backend.config.json required")

            if apply and data.get("confirm") != "APPLY":
                raise ValueError("Apply confirmation required")

            command = [
                sys.executable,
                str(MAIN),
                "--config",
                str(config_path)
            ]

            if apply:
                command.append("--apply")

            if not RUN_LOCK.acquire(blocking=False):
                return self.send_json(
                    409, {"error": "Manager already running"}
                )

            try:
                result = subprocess.run(
                    command,
                    cwd=str(config_path.parent),
                    capture_output=True,
                    text=True,
                    timeout=120,
                    shell=False
                )
            finally:
                RUN_LOCK.release()

            return self.send_json(200, {
                "success": result.returncode == 0,
                "output": result.stdout + result.stderr,
                "exit_code": result.returncode
            })

        except subprocess.TimeoutExpired:
            return self.send_json(
                408, {"error": "Operation timed out"}
            )
        except (ValueError, OSError, json.JSONDecodeError) as error:
            return self.send_json(400, {"error": str(error)})


if __name__ == "__main__":
    address = f"http://{HOST}:{PORT}"

    server = ThreadingHTTPServer(
        (HOST, PORT),
        DashboardHandler
    )

    print(f"Automation Center: {address}")
    print("Press Ctrl+C to stop.")

    threading.Timer(
        1.0,
        lambda: webbrowser.open(address)
    ).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
