#!/usr/bin/env python3

"""
BOARDWALK AUTOMATION CENTER
GITHUB REPOSITORY LAUNCHER

Windows desktop utility

- Discover local Git repositories
- Select one, multiple, or all repositories
- Open each repository in Git Bash
- Open GitHub repository pages in Microsoft Edge
- Open local repository folders
- Save favorite selections
- Remember launcher preferences
- No external Python packages required
"""

import json
import os
import re
import subprocess
import sys
import tkinter as tk

from pathlib import Path
from tkinter import ttk, messagebox


HOME = Path.home()

DEFAULT_REPOS = (
    HOME / "OneDrive" / "Documents" / "GitHub"
)

CONFIG_DIR = HOME / ".boardwalk-automation"
CONFIG_FILE = CONFIG_DIR / "repo-launcher.json"


def find_git_bash():
    candidates = [
        Path(os.environ.get("ProgramFiles", "C:/Program Files"))
        / "Git" / "git-bash.exe",

        Path(os.environ.get(
            "ProgramFiles(x86)",
            "C:/Program Files (x86)"
        )) / "Git" / "git-bash.exe",

        Path(os.environ.get("LOCALAPPDATA", ""))
        / "Programs" / "Git" / "git-bash.exe"
    ]

    for candidate in candidates:
        if candidate.is_file():
            return candidate

    return None


def find_edge():
    candidates = [
        Path(os.environ.get("ProgramFiles", "C:/Program Files"))
        / "Microsoft" / "Edge" / "Application" / "msedge.exe",

        Path(os.environ.get(
            "ProgramFiles(x86)",
            "C:/Program Files (x86)"
        )) / "Microsoft" / "Edge" / "Application" / "msedge.exe"
    ]

    for candidate in candidates:
        if candidate.is_file():
            return candidate

    return None


def load_config():
    defaults = {
        "repos_directory": str(DEFAULT_REPOS),
        "favorites": [],
        "open_bash": True,
        "open_github": True,
        "open_folder": False
    }

    if CONFIG_FILE.exists():
        try:
            saved = json.loads(
                CONFIG_FILE.read_text(encoding="utf-8")
            )

            if isinstance(saved, dict):
                defaults.update(saved)
        except (OSError, ValueError):
            pass

    return defaults


def save_config(config):
    CONFIG_DIR.mkdir(parents=True, exist_ok=True)

    CONFIG_FILE.write_text(
        json.dumps(config, indent=2),
        encoding="utf-8"
    )


def get_github_url(repo):
    try:
        result = subprocess.run(
            ["git", "-C", str(repo), "remote", "get-url", "origin"],
            capture_output=True,
            text=True,
            timeout=10,
            check=False
        )

        if result.returncode != 0:
            return None

        remote = result.stdout.strip()

        patterns = [
            r"^https://github\.com/([^/]+)/([^/]+?)(?:\.git)?/?$",
            r"^git@github\.com:([^/]+)/([^/]+?)(?:\.git)?$",
            r"^ssh://git@github\.com/([^/]+)/([^/]+?)(?:\.git)?/?$"
        ]

        for pattern in patterns:
            match = re.match(pattern, remote)

            if match:
                owner, name = match.groups()
                return f"https://github.com/{owner}/{name}"

    except (OSError, subprocess.TimeoutExpired):
        pass

    return None


def discover_repositories(root):
    root = Path(root).expanduser()

    if not root.is_dir():
        return []

    repositories = []

    for folder in sorted(
        root.iterdir(),
        key=lambda item: item.name.lower()
    ):
        if not folder.is_dir():
            continue

        git_marker = folder / ".git"

        if git_marker.exists():
            repositories.append(folder)

    return repositories


def launch_repo(repo, bash, github, folder):
    errors = []

    if bash:
        executable = find_git_bash()

        if executable:
            try:
                subprocess.Popen([
                    str(executable),
                    f"--cd={repo}"
                ])
            except OSError as exc:
                errors.append(f"Git Bash: {exc}")
        else:
            errors.append("Git Bash executable not found")

    if github:
        url = get_github_url(repo)

        if url:
            edge = find_edge()

            try:
                if edge:
                    subprocess.Popen([
                        str(edge),
                        url
                    ])
                else:
                    import webbrowser
                    webbrowser.open(url)
            except OSError as exc:
                errors.append(f"Browser: {exc}")
        else:
            errors.append(
                "No supported GitHub origin remote found"
            )

    if folder:
        try:
            os.startfile(str(repo))
        except OSError as exc:
            errors.append(f"Explorer: {exc}")

    return errors


class RepoLauncher:
    def __init__(self, root):
        self.root = root
        self.config = load_config()
        self.repositories = []

        root.title("Boardwalk Repository Launcher")
        root.geometry("850x650")
        root.minsize(620, 480)
        root.configure(bg="#0b1522")

        self.repo_directory = tk.StringVar(
            value=self.config["repos_directory"]
        )

        self.open_bash = tk.BooleanVar(
            value=self.config["open_bash"]
        )

        self.open_github = tk.BooleanVar(
            value=self.config["open_github"]
        )

        self.open_folder = tk.BooleanVar(
            value=self.config["open_folder"]
        )

        self.build()
        self.refresh()

    def build(self):
        style = ttk.Style()
        style.theme_use("clam")

        style.configure(
            "Treeview",
            background="#132333",
            foreground="white",
            fieldbackground="#132333",
            rowheight=31
        )

        style.configure(
            "Treeview.Heading",
            background="#20394a",
            foreground="white"
        )

        header = tk.Frame(self.root, bg="#0b1522")
        header.pack(fill="x", padx=25, pady=(25, 10))

        tk.Label(
            header,
            text="BOARDWALK AUTOMATION",
            bg="#0b1522",
            fg="#b7ff68",
            font=("Segoe UI", 12, "bold")
        ).pack(anchor="w")

        tk.Label(
            header,
            text="Repository Launcher",
            bg="#0b1522",
            fg="white",
            font=("Segoe UI", 26, "bold")
        ).pack(anchor="w")

        tk.Label(
            header,
            text="Choose the repositories you want to open.",
            bg="#0b1522",
            fg="#a8b9c8",
            font=("Segoe UI", 11)
        ).pack(anchor="w", pady=(5, 0))

        directory_frame = tk.Frame(
            self.root,
            bg="#0b1522"
        )
        directory_frame.pack(
            fill="x",
            padx=25,
            pady=15
        )

        tk.Label(
            directory_frame,
            text="REPOSITORY DIRECTORY",
            bg="#0b1522",
            fg="#b7ff68",
            font=("Segoe UI", 10, "bold")
        ).pack(anchor="w")

        tk.Entry(
            directory_frame,
            textvariable=self.repo_directory,
            bg="#132333",
            fg="white",
            insertbackground="white",
            font=("Segoe UI", 11)
        ).pack(fill="x", pady=7)

        tk.Button(
            directory_frame,
            text="SCAN REPOSITORIES",
            command=self.refresh,
            bg="#b7ff68",
            fg="#08141d",
            font=("Segoe UI", 10, "bold"),
            relief="flat",
            padx=15,
            pady=8
        ).pack(anchor="w")

        list_frame = tk.Frame(
            self.root,
            bg="#0b1522"
        )
        list_frame.pack(
            fill="both",
            expand=True,
            padx=25,
            pady=10
        )

        self.tree = ttk.Treeview(
            list_frame,
            columns=("name", "github"),
            show="headings",
            selectmode="extended"
        )

        self.tree.heading("name", text="Repository")
        self.tree.heading("github", text="GitHub")

        self.tree.column("name", width=250)
        self.tree.column("github", width=470)

        scrollbar = ttk.Scrollbar(
            list_frame,
            orient="vertical",
            command=self.tree.yview
        )

        self.tree.configure(
            yscrollcommand=scrollbar.set
        )

        self.tree.pack(
            side="left",
            fill="both",
            expand=True
        )

        scrollbar.pack(
            side="right",
            fill="y"
        )

        options = tk.Frame(
            self.root,
            bg="#0b1522"
        )
        options.pack(
            fill="x",
            padx=25,
            pady=10
        )

        for label, variable in [
            ("Open Git Bash", self.open_bash),
            ("Open GitHub in Edge", self.open_github),
            ("Open Local Folder", self.open_folder)
        \]:
            tk.Checkbutton(
                options,
                text=label,
                variable=variable,
                bg="#0b1522",
                fg="white",
                selectcolor="#20394a",
                activebackground="#0b1522",
                activeforeground="#b7ff68",
                font=("Segoe UI", 10)
            ).pack(anchor="w")

        actions = tk.Frame(
            self.root,
            bg="#0b1522"
        )
        actions.pack(
            fill="x",
            padx=25,
            pady=15
        )

        buttons = [
            ("OPEN SELECTED", self.open_selected),
            ("OPEN ALL", self.open_all),
            ("SAVE FAVORITES", self.save_favorites),
            ("OPEN FAVORITES", self.open_favorites)
        ]

        for label, command in buttons:
            tk.Button(
                actions,
                text=label,
                command=command,
                bg="#20394a",
                fg="white",
                activebackground="#b7ff68",
                activeforeground="#08141d",
                relief="flat",
                font=("Segoe UI", 9, "bold"),
                padx=12,
                pady=10
            ).pack(
                side="left",
                padx=(0, 8)
            )

        self.status = tk.Label(
            self.root,
            text="Ready",
            bg="#0b1522",
            fg="#53dfff",
            font=("Segoe UI", 10)
        )
        self.status.pack(
            anchor="w",
            padx=25,
            pady=(0, 20)
        )

    def refresh(self):
        directory = Path(
            self.repo_directory.get()
        ).expanduser()

        self.repositories = discover_repositories(
            directory
        )

        for item in self.tree.get_children():
            self.tree.delete(item)

        for index, repo in enumerate(self.repositories):
            github = get_github_url(repo)

            self.tree.insert(
                "",
                "end",
                iid=str(index),
                values=(
                    repo.name,
                    github or "No GitHub remote"
                )
            )

        self.config["repos_directory"] = str(directory)
        self.save_preferences()

        self.status.config(
            text=f"{len(self.repositories)} repositories found"
        )

    def selected_repos(self):
        return [
            self.repositories[int(item)]
            for item in self.tree.selection()
        ]

    def open_repositories(self, repositories):
        if not repositories:
            messagebox.showinfo(
                "Boardwalk Automation",
                "Select at least one repository."
            )
            return

        if not any([
            self.open_bash.get(),
            self.open_github.get(),
            self.open_folder.get()
        ]):
            messagebox.showinfo(
                "Boardwalk Automation",
                "Choose at least one opening option."
            )
            return

        self.save_preferences()

        errors = []

        for repo in repositories:
            result = launch_repo(
                repo,
                self.open_bash.get(),
                self.open_github.get(),
                self.open_folder.get()
            )

            for error in result:
                errors.append(f"{repo.name}: {error}")

        self.status.config(
            text=f"Processed {len(repositories)} repositories"
        )

        if errors:
            messagebox.showwarning(
                "Some actions could not complete",
                "\n".join(errors[:12])
            )

    def open_selected(self):
        self.open_repositories(
            self.selected_repos()
        )

    def open_all(self):
        self.open_repositories(
            self.repositories
        )

    def save_favorites(self):
        selected = self.selected_repos()

        if not selected:
            messagebox.showinfo(
                "Favorites",
