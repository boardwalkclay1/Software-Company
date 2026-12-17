import os
import sys
import subprocess
from pathlib import Path

STARTUP = (
    Path(os.environ["APPDATA"])
    / "Microsoft"
    / "Windows"
    / "Start Menu"
    / "Programs"
    / "Startup"
)

LAUNCHER = Path(__file__).resolve().parent / "repo-launcher.py"

SHORTCUT = STARTUP / "Boardwalk Repository Launcher.vbs"


def install():
    if not LAUNCHER.exists():
        print("ERROR: repo-launcher.py not found.")
        return

    STARTUP.mkdir(parents=True, exist_ok=True)

    python_exe = Path(sys.executable)

    pythonw = python_exe.with_name("pythonw.exe")

    if pythonw.exists():
        python_exe = pythonw

    script = f'''
Set shell = CreateObject("WScript.Shell")
shell.Run """{python_exe}"" ""{LAUNCHER}""", 1, False
'''

    SHORTCUT.write_text(
        script.strip(),
        encoding="utf-8"
    )

    print("Boardwalk Repository Launcher installed!")
    print("It will open automatically when you sign into Windows.")
    print(f"Startup file: {SHORTCUT}")


def uninstall():
    if SHORTCUT.exists():
        SHORTCUT.unlink()
        print("Startup launcher removed.")
    else:
        print("Startup launcher was not installed.")


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "remove":
        uninstall()
    else:
        install()
