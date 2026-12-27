/*
 * GO-FI WORKSPACE
 * Main Application Controller
 *
 * Modules can register with GoFi.register(name, module).
 * This initial build uses IndexedDB directly.
 * Future modules will handle ZIP, editor, analysis,
 * branching, export and Wi-Fi transfer.
 */

const DB_NAME = "GoFiWorkspace";
const DB_VERSION = 1;

const $ = selector => document.querySelector(selector);

const GoFi = {
  db: null,
  modules: new Map(),

  state: {
    projectId: null,
    branchId: null,
    activeFile: "index.html",
    openTabs: [],
    mode: "browse",
    layout: "split",
    previewTimer: null
  },

  register(name, module) {
    if (!name || typeof module !== "object") {
      throw new Error("Invalid module registration");
    }
    this.modules.set(name, module);
    if (typeof module.init === "function") {
      module.init(this);
    }
  },

  async init() {
    this.db = await this.openDatabase();
    this.bindEvents();

    let projects = await this.getAll("projects");

    if (!projects.length) {
      await this.createProject("My First Website");
    } else {
      this.state.projectId = projects[0].id;
      const branches = await this.getBranches(this.state.projectId);
      this.state.branchId = branches[0]?.id || null;
    }

    await this.refreshProjectUI();
    this.setLayout("split");
    this.setMode("browse");
    this.setStatus("Ready");
  },

  openDatabase() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;

        if (!db.objectStoreNames.contains("projects")) {
          db.createObjectStore("projects", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("branches")) {
          db.createObjectStore("branches", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("files")) {
          const store = db.createObjectStore("files", { keyPath: "id" });
          store.createIndex("branchId", "branchId");
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  },

  store(name, mode = "readonly") {
    return this.db.transaction(name, mode).objectStore(name);
  },

  getAll(name) {
    return new Promise((resolve, reject) => {
      const request = this.store(name).getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  },

  get(name, id) {
    return new Promise((resolve, reject) => {
      const request = this.store(name).get(id);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  },

  put(name, record) {
    return new Promise((resolve, reject) => {
      const request = this.store(name, "readwrite").put(record);
      request.onsuccess = () => resolve(record);
      request.onerror = () => reject(request.error);
    });
  },

  async getBranches(projectId) {
    return (await this.getAll("branches"))
      .filter(branch => branch.projectId === projectId);
  },

  async getFiles(branchId = this.state.branchId) {
    return (await this.getAll("files"))
      .filter(file => file.branchId === branchId);
  },

  async createProject(name) {
    const projectId = crypto.randomUUID();
    const branchId = crypto.randomUUID();

    await this.put("projects", {
      id: projectId,
      name,
      createdAt: Date.now()
    });

    await this.put("branches", {
      id: branchId,
      projectId,
      name: "main",
      protected: true,
      createdAt: Date.now()
    });

    const starterFiles = {
      "index.html": `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>My Website</title>
  <link rel="stylesheet" href="./css/style.css">
</head>
<body>
  <main>
    <h1>Hello from Go-Fi!</h1>
    <p>Edit your website and see the results.</p>
    <button id="helloBtn">Click Me</button>
  </main>
  <script src="./js/app.js"><\/script>
</body>
</html>`,
      "css/style.css": `body {
  font-family: system-ui, sans-serif;
  margin: 0;
  padding: 40px;
  background: #f6f7fb;
  color: #172033;
}

main {
  max-width: 700px;
  margin: auto;
}

button {
  background: #ffbb35;
  border: 0;
  padding: 12px 18px;
  border-radius: 8px;
  cursor: pointer;
}`,
      "js/app.js": `document.getElementById("helloBtn")
  .addEventListener("click", () => {
    alert("Your JavaScript is connected!");
  });`
    };

    for (const [path, content] of Object.entries(starterFiles)) {
      await this.put("files", {
        id: crypto.randomUUID(),
        branchId,
        path,
        content,
        updatedAt: Date.now()
      });
    }

    this.state.projectId = projectId;
    this.state.branchId = branchId;
    this.state.activeFile = "index.html";
    this.state.openTabs = ["index.html"];
  },

  async duplicateBranch(name) {
    const sourceId = this.state.branchId;
    const branchId = crypto.randomUUID();
    const sourceFiles = await this.getFiles(sourceId);

    await this.put("branches", {
      id: branchId,
      projectId: this.state.projectId,
      name,
      protected: false,
      parentId: sourceId,
      createdAt: Date.now()
    });

    for (const file of sourceFiles) {
      await this.put("files", {
        ...file,
        id: crypto.randomUUID(),
        branchId
      });
    }

    this.state.branchId = branchId;
    await this.refreshProjectUI();
    this.setStatus(`Branch "${name}" created`);
  },

  async saveActiveFile() {
    const path = this.state.activeFile;
    if (!path) return;

    const files = await this.getFiles();
    const existing = files.find(file => file.path === path);

    if (!existing) return;

    existing.content = $("#codeEditor").value;
    existing.updatedAt = Date.now();

    await this.put("files", existing);
    this.setStatus("Saved locally");
    await this.analyzeProject();

    if ($("#autoPreview").checked) {
      this.schedulePreview();
    }
  },

  async refreshProjectUI() {
    const projects = await this.getAll("projects");
    const projectSelect = $("#projectSelect");
    projectSelect.replaceChildren();

    for (const project of projects) {
      const option = new Option(project.name, project.id);
      projectSelect.add(option);
    }
    projectSelect.value = this.state.projectId;

    const branches = await this.getBranches(this.state.projectId);
    const branchSelect = $("#branchSelect");
    branchSelect.replaceChildren();

    for (const branch of branches) {
      branchSelect.add(new Option(
        branch.protected ? `${branch.name} (protected)` : branch.name,
        branch.id
      ));
    }
    branchSelect.value = this.state.branchId;

    const files = await this.getFiles();
    if (!files.some(file => file.path === this.state.activeFile)) {
      this.state.activeFile = files[0]?.path || null;
    }

    this.state.openTabs = this.state.activeFile
      ? [this.state.activeFile] : [];

    await this.renderExplorer();
    await this.openFile(this.state.activeFile);
    await this.analyzeProject();
    await this.renderPreview();
  },

  async renderExplorer() {
    const files = await this.getFiles();
    const tree = $("#fileTree");
    tree.replaceChildren();

    const sorted = [...files].sort((a, b) =>
      a.path.localeCompare(b.path)
    );

    for (const file of sorted) {
      const button = document.createElement("button");
      button.className = "file-item";
      button.textContent = "📄 " + file.path;
      button.classList.toggle(
        "active", file.path === this.state.activeFile
      );
      button.addEventListener("click", () => this.openFile(file.path));
      tree.append(button);
    }

    $("#fileCount").textContent = `${files.length} files`;
  },

  async openFile(path) {
    if (!path) {
      $("#codeEditor").value = "";
      $("#activeFileLabel").textContent = "No file selected";
      return;
    }

    const files = await this.getFiles();
    const file = files.find(item => item.path === path);
    if (!file) return;

    this.state.activeFile = path;
    if (!this.state.openTabs.includes(path)) {
      this.state.openTabs.push(path);
    }

    $("#codeEditor").value = file.content;
    $("#activeFileLabel").textContent = path;
    $("#editorInfo").textContent = this.detectType(path);
    this.renderTabs();
    await this.renderExplorer();
    this.renderInsights();
  },

  renderTabs() {
    const tabs = $("#editorTabs");
    tabs.replaceChildren();

    for (const path of this.state.openTabs) {
      const button = document.createElement("button");
      button.className = "editor-tab";
      button.textContent = path.split("/").pop();
      button.classList.toggle(
        "active", path === this.state.activeFile
      );
      button.addEventListener("click", () => this.openFile(path));
      tabs.append(button);
    }
  },

  detectType(path) {
    const extension = path.split(".").pop().toLowerCase();
    const types = {
      html: "HTML", css: "CSS", js: "JavaScript",
      json: "JSON", md: "Markdown", txt: "Text"
    };
    return types[extension] || "Text / Asset";
  },

  setLayout(layout) {
    this.state.layout = layout;
    $("#workspace").className = `workspace ${layout}`;

    document.querySelectorAll(".layout-btn").forEach(button => {
      button.classList.toggle(
        "active", button.dataset.layout === layout
      );
    });
  },

  setMode(mode) {
    this.state.mode = mode;
    document.querySelectorAll(".mode").forEach(button => {
      button.classList.toggle(
        "active", button.dataset.mode === mode
      );
    });

    if (mode === "edit") this.setLayout("split");
    if (mode === "browse") this.setLayout("preview");

    this.renderInsights();
  },

  schedulePreview() {
    clearTimeout(this.state.previewTimer);
    this.state.previewTimer = setTimeout(
      () => this.renderPreview(), 350
    );
  },

  async renderPreview() {
    const files = await this.getFiles();
    const htmlFile = files.find(file => file.path === "index.html");

    if (!htmlFile) {
      $("#previewFrame").srcdoc =
        "<p style='font-family:sans-serif'>No index.html found.</p>";
      return;
    }

    const css = files
      .filter(file => file.path.endsWith(".css"))
      .map(file => file.content)
      .join("\n");

    const js = files
      .filter(file => file.path.endsWith(".js"))
      .map(file => file.content)
      .join("\n");

    // Initial preview adapter:
    // replace local stylesheet and script references.
    // A virtual file resolver will replace this in the next layer.
    let html = htmlFile.content;

    html = html.replace(
      /<link\b[^>]*rel=["']stylesheet["'][^>]*>/gi,
      ""
    );

    html = html.replace(
      /<script\b[^>]*src=["'][^"']+["'][^>]*><\/script>/gi,
      ""
    );

    const styleTag = document.createElement("style");
    styleTag.textContent = css;

    const scriptText = js.replace(/<\/script/gi, "<\\/script");

    html = html.replace(
      /<\/head>/i,
      `<style>${css.replace(/<\/style/gi, "<\\/style")}</style></head>`
    );

    html = html.replace(
      /<\/body>/i,
      `<script>${scriptText}<\/script></body>`
    );

    $("#previewFrame").srcdoc = html;
    $("#previewStatus").textContent = "Preview updated";
  },

  async analyzeProject() {
    const files = await this.getFiles();
    const paths = new Set(files.map(file => file.path));
    const issues = [];

    for (const file of files) {
      if (!file.path.endsWith(".html")) continue;

      const doc = new DOMParser().parseFromString(
        file.content, "text/html"
      );

      const references = [
        ...doc.querySelectorAll("script[src], link[href], img[src]")
      ];

      for (const element of references) {
        const reference =
          element.getAttribute("src") ||
          element.getAttribute("href");

        if (!reference ||
            reference.startsWith("http") ||
            reference.startsWith("data:") ||
            reference.startsWith("#")) continue;

        const clean = reference
          .split("?")[0]
          .split("#")[0]
          .replace(/^\.\//, "")
          .replace(/^\//, "");

        const base = file.path.includes("/")
          ? file.path.slice(0, file.path.lastIndexOf("/") + 1)
          : "";

        const resolved = base + clean;

        if (!paths.has(resolved)) {
          issues.push({
            type: "warning",
            message: `${file.path}: Missing reference "${reference}"`
          });
        }
      }
    }

    this.renderDiagnostics(issues);
    this.renderInsights();
  },

  renderDiagnostics(issues) {
    const container = $("#diagnosticList");
    container.replaceChildren();

    $("#issueCount").textContent = `${issues.length} issues`;

    if (!issues.length) {
      container.textContent = "No broken file references detected.";
      return;
    }

    for (const issue of issues) {
      const row = document.createElement("div");
      row.className = `issue ${issue.type}`;
      row.textContent = issue.message;
      container.append(row);
    }
  },

  async renderInsights() {
    const container = $("#insightContent");
    const path = this.state.activeFile;

    container.replaceChildren();

    if (!path) {
      container.textContent = "Select a file to inspect.";
      return;
    }

    const files = await this.getFiles();
    const file = files.find(item => item.path === path);
    if (!file) return;

    const title = document.createElement("h3");
    title.textContent = path;
    container.append(title);

    const description = document.createElement("p");
    const type = this.detectType(path);

    const explanations = {
      HTML: "HTML defines the structure and elements of a webpage.",
      CSS: "CSS controls appearance, layout, colors and responsive styling.",
      JavaScript: "JavaScript adds behavior and interactivity to the page.",
      JSON: "JSON stores structured data and configuration.",
      Markdown: "Markdown is a lightweight format for documentation."
    };

    description.textContent =
      explanations[type] || "This file is part of your project.";

    container.append(description);

    const details = document.createElement("p");
    details.textContent =
      `Type: ${type} · Size: ${file.content.length} characters`;

    container.append(details);

    if (this.state.mode === "structure") {
      const heading = document.createElement("h3");
      heading.textContent = "Project Files";
      container.append(heading);

      for (const item of files) {
        const row = document.createElement("div");
        row.textContent = `→ ${item.path}`;
        container.append(row);
      }
    }
  },

  async addFile(path) {
    const files = await this.getFiles();

    if (files.some(file => file.path === path)) {
      alert("A file with this path already exists.");
      return;
    }

    await this.put("files", {
      id: crypto.randomUUID(),
      branchId: this.state.branchId,
      path,
      content: "",
      updatedAt: Date.now()
    });

    await this.openFile(path);
    await this.renderExplorer();
    await this.analyzeProject();
  },

  async importFiles(fileList) {
    for (const file of fileList) {
      if (file.name.toLowerCase().endsWith(".zip")) {
        alert("ZIP extraction will be added in the import module.");
        continue;
      }

      const content = await file.text();
      const files = await this.getFiles();

      const existing = files.find(item => item.path === file.name);

      await this.put("files", {
        id: existing?.id || crypto.randomUUID(),
        branchId: this.state.branchId,
        path: file.name,
        content,
        updatedAt: Date.now()
      });
    }

    await this.refreshProjectUI();
    this.setStatus("Files imported");
  },

  async downloadActiveFile() {
    const files = await this.getFiles();
    const file = files.find(
      item => item.path === this.state.activeFile
    );

    if (!file) return;

    const blob = new Blob([file.content], {
      type: "text/plain;charset=utf-8"
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = file.path.split("/").pop();
    link.click();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },

  async shareActiveFile() {
    const files = await this.getFiles();
    const file = files.find(
      item => item.path === this.state.activeFile
    );
    if (!file) return;

    const shared = new File(
      [file.content],
      file.path.split("/").pop(),
      { type: "text/plain" }
    );

    if (navigator.canShare?.({ files: [shared] })) {
      try {
        await navigator.share({ files: [shared] });
      } catch (error) {
        if (error.name !== "AbortError") {
          this.setStatus("Sharing failed");
        }
      }
    } else {
      await this.downloadActiveFile();
      this.setStatus("File downloaded for sharing");
    }
  },

  async askName(title, defaultValue = "") {
    const dialog = $("#nameDialog");
    $("#dialogTitle").textContent = title;
    $("#nameInput").value = defaultValue;

    return new Promise(resolve => {
      const handler = () => {
        dialog.removeEventListener("close", handler);
        resolve(
          dialog.returnValue === "confirm"
            ? $("#nameInput").value.trim()
            : null
        );
      };

      dialog.addEventListener("close", handler);
      dialog.showModal();
    });
  },

  setStatus(message) {
    $("#saveStatus").textContent = message;
  },

  bindEvents() {
    $("#newProjectBtn").addEventListener("click", async () => {
      const name = await this.askName("New Project");
      if (!name) return;
      await this.createProject(name);
      await this.refreshProjectUI();
    });

    $("#branchBtn").addEventListener("click", async () => {
      const name = await this.askName("Duplicate Branch", "experiment");
      if (!name) return;
      await this.duplicateBranch(name);
    });

    $("#addFileBtn").addEventListener("click", async () => {
      const path = await this.askName("New File", "new-file.js");
      if (path) await this.addFile(path);
    });

    $("#projectSelect").addEventListener("change", async event => {
      this.state.projectId = event.target.value;
      const branches = await this.getBranches(this.state.projectId);
      this.state.branchId = branches[0]?.id || null;
      await this.refreshProjectUI();
    });

    $("#branchSelect").addEventListener("change", async event => {
      this.state.branchId = event.target.value;
      await this.refreshProjectUI();
    });

    $("#codeEditor").addEventListener("input", () => {
      this.setStatus("Editing...");
      clearTimeout(this.saveTimer);
      this.saveTimer = setTimeout(
        () => this.saveActiveFile(), 300
      );
    });

    document.querySelectorAll(".mode").forEach(button => {
      button.addEventListener("click", () =>
        this.setMode(button.dataset.mode)
      );
    });

    document.querySelectorAll(".layout-btn").forEach(button => {
      button.addEventListener("click", () =>
        this.setLayout(button.dataset.layout)
      );
    });

    $("#refreshPreview").addEventListener("click", () =>
      this.renderPreview()
    );

    $("#previewSize").addEventListener("change", event => {
      $("#previewFrame").parentElement.className =
        `preview-stage ${event.target.value}`;
    });

    $("#importBtn").addEventListener("click", () =>
      $("#fileInput").click()
    );

    $("#fileInput").addEventListener("change", async event => {
      await this.importFiles(event.target.files);
      event.target.value = "";
    });

    $("#exportBtn").addEventListener("click", () =>
      this.downloadActiveFile()
    );

    $("#shareBtn").addEventListener("click", () =>
      this.shareActiveFile()
    );
  }
};

window.GoFi = GoFi;

document.addEventListener("DOMContentLoaded", () => {
  GoFi.init().catch(error => {
    console.error("Go-Fi initialization failed:", error);
    document.querySelector("#saveStatus").textContent =
      "Initialization failed";
  });
});
