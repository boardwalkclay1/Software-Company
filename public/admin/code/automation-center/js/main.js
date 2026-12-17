/* ============================================
   BOARDWALK AUTOMATION CENTER
   MAIN DASHBOARD CONTROLLER
============================================ */

class BoardwalkAutomation {
    constructor() {
        this.api = "http://127.0.0.1:8765";
        this.activeProject = "overview";
        this.connected = false;
        this.completed = 0;
        this.activity = [];

        this.projects = [
            {
                id: "jukebox",
                name: "Boardwalk Jukebox",
                icon: "♫",
                description: "Search music, manage iTunes purchase tasks, and track your song library.",
                tasks: [
                    { id: "jukebox.search", name: "Search for Song", input: "Song or artist" },
                    { id: "jukebox.pending", name: "View Pending Purchases", input: null },
                    { id: "jukebox.history", name: "Purchase History", input: null },
                    { id: "jukebox.export", name: "Export Purchase Log", input: null }
                ]
            },
            {
                id: "radio",
                name: "Skate Radio",
                icon: "◉",
                description: "Station monitoring, music organization, and radio operations.",
                tasks: [
                    { id: "radio.status", name: "Check Station Status", input: null }
                ]
            },
            {
                id: "chainsaw",
                name: "Chainsaw Clay",
                icon: "♣",
                description: "Tree-service reports, equipment records, and job administration.",
                tasks: [
                    { id: "chainsaw.reports", name: "View Reports", input: null }
                ]
            },
            {
                id: "woodworks",
                name: "Boardwalk Wood Works",
                icon: "◆",
                description: "Furniture certificates, serial numbers, and ownership records.",
                tasks: [
                    { id: "woodworks.certificates", name: "View Certificates", input: null }
                ]
            },
            {
                id: "laundry",
                name: "Laundry Bubbles",
                icon: "◌",
                description: "Marketplace operations, activity reports, and service monitoring.",
                tasks: [
                    { id: "laundry.status", name: "Check Marketplace Status", input: null }
                ]
            }
        ];

        this.init();
    }

    init() {
        this.bindEvents();
        this.renderProjects();
        this.populateTasks();
        this.updateStats();
        this.updateClock();
        this.checkConnection();

        setInterval(() => this.updateClock(), 30000);
    }

    element(id) {
        return document.getElementById(id);
    }

    bindEvents() {
        document.querySelectorAll("[data-project]").forEach(button => {
            button.addEventListener("click", () => {
                this.selectProject(button.dataset.project);
            });
        });

        this.element("taskSelect").addEventListener("change", () => {
            this.updateTaskInput();
        });

        this.element("runTask").addEventListener("click", () => {
            this.runTask();
        });

        this.element("refreshButton").addEventListener("click", () => {
            this.checkConnection();
            this.renderProjects();
        });

        this.element("clearActivity").addEventListener("click", () => {
            this.activity = [];
            this.renderActivity();
        });
    }

    selectProject(id) {
        this.activeProject = id;

        document.querySelectorAll("[data-project]").forEach(button => {
            button.classList.toggle(
                "active",
                button.dataset.project === id
            );
        });

        const project = this.projects.find(item => item.id === id);

        this.element("pageTitle").textContent = project
            ? project.name
            : "Dashboard Overview";

        this.element("moduleHeading").textContent = project
            ? project.name
            : "Your Projects";

        this.element("moduleDescription").textContent = project
            ? project.description
            : "Choose a project to see its automation tasks.";

        this.renderProjects();
        this.populateTasks();
    }

    renderProjects() {
        const grid = this.element("moduleGrid");
        grid.replaceChildren();

        const visible = this.activeProject === "overview"
            ? this.projects
            : this.projects.filter(item => item.id === this.activeProject);

        visible.forEach(project => {
            const card = document.createElement("article");
            card.className = "module-card";

            const icon = document.createElement("div");
            icon.className = "module-icon";
            icon.textContent = project.icon;

            const title = document.createElement("h3");
            title.textContent = project.name;

            const description = document.createElement("p");
            description.textContent = project.description;

            const button = document.createElement("button");
            button.type = "button";
            button.className = "btn secondary";
            button.textContent = "Open Module";

            button.addEventListener("click", () => {
                this.selectProject(project.id);
            });

            card.append(icon, title, description, button);
            grid.appendChild(card);
        });
    }

    getTasks() {
        if (this.activeProject === "overview") {
            return this.projects.flatMap(project => project.tasks);
        }

        const project = this.projects.find(
            item => item.id === this.activeProject
        );

        return project ? project.tasks : [];
    }

    populateTasks() {
        const select = this.element("taskSelect");
        select.replaceChildren();

        const placeholder = document.createElement("option");
        placeholder.value = "";
        placeholder.textContent = "Choose an automation task";
        select.appendChild(placeholder);

        this.getTasks().forEach(task => {
            const option = document.createElement("option");
            option.value = task.id;
            option.textContent = task.name;
            select.appendChild(option);
        });

        this.updateTaskInput();
    }

    updateTaskInput() {
        const id = this.element("taskSelect").value;
        const task = this.getTasks().find(item => item.id === id);
        const input = this.element("taskInput");

        input.value = "";
        input.disabled = !task || !task.input;
        input.placeholder = task?.input || "No input required";

        this.element("runTask").disabled = !task || !this.connected;
    }

    async checkConnection() {
        try {
            const response = await fetch(`${this.api}/health`, {
                method: "GET",
                cache: "no-store",
                signal: AbortSignal.timeout(4000)
            });

            if (!response.ok) throw new Error("Service unavailable");

            const data = await response.json();

            if (data.service !== "boardwalk-automation") {
                throw new Error("Unexpected local service");
            }

            this.connected = true;

        } catch {
            this.connected = false;
        }

        this.element("connectionStatus").textContent =
            this.connected ? "Local Python service online" : "Local Python service offline";

        this.element("serviceState").textContent =
            this.connected ? "Online" : "Offline";

        document.querySelector(".status-dot").classList.toggle(
            "online",
            this.connected
        );

        this.updateTaskInput();
    }

    async runTask() {
        const id = this.element("taskSelect").value;
        const task = this.getTasks().find(item => item.id === id);

        if (!task || !this.connected) return;

        const input = this.element("taskInput").value.trim();

        if (task.input && !input) {
            this.setMessage(`Enter ${task.input.toLowerCase()} first.`);
            return;
        }

        const button = this.element("runTask");
        button.disabled = true;
        this.setMessage(`Running ${task.name}...`);

        try {
            const response = await fetch(`${this.api}/tasks/run`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    task: task.id,
                    input
                })
            });

            const result = await response.json();

            if (!response.ok || !result.success) {
                throw new Error(result.error || "Task failed");
            }

            this.completed++;
            this.addActivity(task.name, "Completed");
            this.setMessage(`${task.name} completed successfully.`);

        } catch (error) {
            this.addActivity(task.name, "Failed");
            this.setMessage(error.message);
        } finally {
            this.updateStats();
            this.updateTaskInput();
        }
    }

    addActivity(name, status) {
        this.activity.unshift({
            name,
            status,
            time: new Date().toLocaleString()
        });

        this.activity = this.activity.slice(0, 50);
        this.renderActivity();
    }

    renderActivity() {
        const log = this.element("activityLog");
        log.replaceChildren();

        if (!this.activity.length) {
            const empty = document.createElement("p");
            empty.className = "empty";
            empty.textContent = "No activity recorded this session.";
            log.appendChild(empty);
            return;
        }

        this.activity.forEach(entry => {
            const row = document.createElement("div");
            row.className = "activity-entry";

            const info = document.createElement("div");

            const name = document.createElement("strong");
            name.textContent = entry.name;

            const time = document.createElement("span");
            time.textContent = entry.time;

            const status = document.createElement("span");
            status.textContent = entry.status;

            info.append(name, time);
            row.append(info, status);
            log.appendChild(row);
        });
    }

    updateStats() {
        this.element("projectCount").textContent = this.projects.length;

        this.element("taskCount").textContent =
            this.projects.reduce(
                (total, project) => total + project.tasks.length,
                0
            );

        this.element("completedCount").textContent = this.completed;
    }

    updateClock() {
        this.element("currentTime").textContent =
            new Date().toLocaleString();
    }

    setMessage(message) {
        this.element("taskMessage").textContent = message;
    }
}

document.addEventListener("DOMContentLoaded", () => {
    window.boardwalkAutomation = new BoardwalkAutomation();
});
