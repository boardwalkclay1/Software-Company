
/**
 * Go Camera - Command List
 * Read-only command directory and browser.
 *
 * Does not register, execute, or modify commands.
 */

const COMMAND_FILES = [
  "camera.json",
  "categories.json",
  "gallery.json",
  "ghost-icon.json",
  "manifest.json",
  "navigation.json",
  "photos.json",
  "recording.json",
  "settings.json",
  "videos.json",
  "voice-notes.json"
];

const CATEGORY_NAMES = {
  camera: "Camera",
  categories: "Categories",
  gallery: "Gallery & Editing",
  "ghost-icon": "Ghost Icon",
  manifest: "Manifest",
  navigation: "Navigation",
  photos: "Photos",
  recording: "Recording",
  settings: "Settings",
  videos: "Videos",
  "voice-notes": "Voice Notes"
};

const CATEGORY_ICONS = {
  camera: "📷",
  categories: "📚",
  gallery: "🖼️",
  "ghost-icon": "👻",
  manifest: "📋",
  navigation: "🧭",
  photos: "📸",
  recording: "⏺️",
  settings: "⚙️",
  videos: "🎬",
  "voice-notes": "🎙️"
};

const PHRASE_FIELDS = [
  "phrases",
  "phrase",
  "commands",
  "command",
  "utterances",
  "utterance",
  "triggers",
  "trigger",
  "examples",
  "synonyms",
  "aliases",
  "patterns"
];

const ACTION_FIELDS = [
  "action",
  "actionId",
  "intent",
  "handler"
];

const SKIP_FIELDS = new Set([
  "version",
  "description",
  "metadata",
  "updated",
  "created",
  "enabled",
  "priority",
  "language",
  "locale",
  "schema",
  "notes"
]);

function clean(value) {
  return typeof value === "string" ? value.trim() : "";
}

function label(value) {
  return String(value || "")
    .replace(/\.json$/i, "")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[-_]/g, " ")
    .replace(/\b\w/g, letter => letter.toUpperCase());
}

function strings(value) {
  if (typeof value === "string") {
    return value.trim() ? [value.trim()] : [];
  }

  if (!Array.isArray(value)) return [];

  return value
    .filter(item => typeof item === "string")
    .map(item => item.trim())
    .filter(Boolean);
}

function unique(values) {
  return [...new Set(values)];
}

function extractCommands(data, filename) {
  const found = [];
  const visited = new WeakSet();

  function add(entry, fallback, path) {
    const phrases = unique(
      PHRASE_FIELDS.flatMap(field => strings(entry[field]))
    );

    const action = ACTION_FIELDS
      .map(field => clean(entry[field]))
      .find(Boolean) || "";

    const name =
      clean(entry.label) ||
      clean(entry.title) ||
      clean(entry.name) ||
      clean(entry.id) ||
      clean(fallback) ||
      action ||
      phrases[0] ||
      "Unnamed Command";

    found.push({
      name: label(name),
      phrases,
      action,
      description: clean(entry.description || entry.help),
      file: filename,
      path
    });
  }

  function walk(value, path = "", fallback = "") {
    if (!value || typeof value !== "object") return;

    if (visited.has(value)) return;
    visited.add(value);

    if (Array.isArray(value)) {
      value.forEach((item, index) => {
        if (typeof item === "string") {
          // Strings in an unknown array are not
          // automatically assumed to be commands.
          return;
        }

        walk(item, `${path}[${index}]`, fallback);
      });
      return;
    }

    const hasPhrases = PHRASE_FIELDS.some(field =>
      Object.prototype.hasOwnProperty.call(value, field) &&
      strings(value[field]).length > 0
    );

    const hasAction = ACTION_FIELDS.some(field =>
      typeof value[field] === "string" &&
      value[field].trim()
    );

    if (hasPhrases || hasAction) {
      add(value, fallback, path);
    }

    for (const [key, child] of Object.entries(value)) {
      if (SKIP_FIELDS.has(key)) continue;
      if (PHRASE_FIELDS.includes(key)) continue;
      if (ACTION_FIELDS.includes(key)) continue;

      if (child && typeof child === "object") {
        walk(
          child,
          path ? `${path}.${key}` : key,
          key
        );
      }
    }
  }

  walk(data);

  const seen = new Set();

  return found.filter(command => {
    const key = [
      command.file,
      command.path,
      command.action,
      command.phrases.join("|")
    ].join("::");

    if (seen.has(key)) return false;

    seen.add(key);
    return true;
  });
}

export class GoCommandList {
  constructor(options = {}) {
    this.basePath = options.basePath || "../../data/commands/";
    this.files = options.files || COMMAND_FILES;

    this.groups = [];
    this.errors = [];
    this.searchText = "";
    this.activeCategory = "all";
    this.root = null;
  }

  async load() {
    this.groups = [];
    this.errors = [];

    const results = await Promise.all(
      this.files.map(async filename => {
        try {
          const url = new URL(filename, this.baseURL());

          const response = await fetch(url.href, {
            cache: "no-store"
          });

          if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
          }

          const data = await response.json();

          return {
            id: filename.replace(/\.json$/i, ""),
            filename,
            data,
            commands: extractCommands(data, filename),
            error: null
          };
        } catch (error) {
          return {
            id: filename.replace(/\.json$/i, ""),
            filename,
            data: null,
            commands: [],
            error: error.message
          };
        }
      })
    );

    this.groups = results;

    this.errors = results
      .filter(result => result.error)
      .map(result => ({
        filename: result.filename,
        message: result.error
      }));

    this.render();

    return this;
  }

  baseURL() {
    return new URL(this.basePath, import.meta.url);
  }

  getCommands() {
    return this.groups.flatMap(group => group.commands);
  }

  getStats() {
    return {
      files: this.groups.length,
      loaded: this.groups.filter(group => !group.error).length,
      commands: this.getCommands().length,
      failed: this.errors.length
    };
  }

  getVisibleGroups() {
    const query = this.searchText.toLowerCase();

    return this.groups
      .filter(group =>
        this.activeCategory === "all" ||
        group.id === this.activeCategory
      )
      .map(group => ({
        ...group,
        commands: group.commands.filter(command => {
          if (!query) return true;

          return [
            command.name,
            command.action,
            command.description,
            command.file,
            ...command.phrases
          ].some(value =>
            String(value).toLowerCase().includes(query)
          );
        })
      }))
      .filter(group =>
        !query ||
        group.commands.length > 0 ||
        group.filename.toLowerCase().includes(query)
      );
  }

  element(tag, className = "", text = "") {
    const node = document.createElement(tag);

    if (className) node.className = className;
    if (text) node.textContent = text;

    return node;
  }

  createCard(command) {
    const card = this.element("article", "command-card");

    card.appendChild(
      this.element("h3", "command-name", command.name)
    );

    if (command.description) {
      card.appendChild(
        this.element(
          "p",
          "command-description",
          command.description
        )
      );
    }

    if (command.phrases.length) {
      const phrases = this.element("div", "command-phrases");

      command.phrases.forEach(phrase => {
        phrases.appendChild(
          this.element("span", "command-phrase", phrase)
        );
      });

      card.appendChild(phrases);
    }

    if (command.action) {
      card.appendChild(
        this.element(
          "div",
          "command-action",
          `Action: ${command.action}`
        )
      );
    }

    return card;
  }

  createGroup(group) {
    const section = this.element(
      "section",
      "command-category"
    );

    const heading = this.element(
      "div",
      "category-heading"
    );

    heading.appendChild(
      this.element(
        "h2",
        "",
        `${CATEGORY_ICONS[group.id] || "📄"} ` +
        `${CATEGORY_NAMES[group.id] || label(group.id)}`
      )
    );

    heading.appendChild(
      this.element(
        "span",
        "category-count",
        `${group.commands.length} commands`
      )
    );

    section.appendChild(heading);

    section.appendChild(
      this.element(
        "div",
        "category-file",
        group.filename
      )
    );

    if (group.error) {
      section.appendChild(
        this.element(
          "p",
          "command-error",
          `Could not load: ${group.error}`
        )
      );

      return section;
    }

    if (!group.commands.length) {
      section.appendChild(
        this.element(
          "p",
          "command-empty",
          "JSON loaded, but no recognizable command " +
          "entries were found."
        )
      );

      return section;
    }

    const cards = this.element("div", "command-grid");

    group.commands.forEach(command => {
      cards.appendChild(this.createCard(command));
    });

    section.appendChild(cards);

    return section;
  }

  mount(target) {
    this.root = typeof target === "string"
      ? document.querySelector(target)
      : target;

    if (!this.root) {
      throw new Error("Command list container not found");
    }

    this.render();
    return this;
  }

  render() {
    if (!this.root) return;

    this.root.replaceChildren();

    const stats = this.getStats();

    const summary = this.element("div", "command-summary");

    [
      ["JSON Files", stats.files],
      ["Loaded", stats.loaded],
      ["Commands", stats.commands],
      ["Errors", stats.failed]
    ].forEach(([name, value]) => {
      const box = this.element("div", "stat-box");

      box.appendChild(
        this.element("strong", "", String(value))
      );

      box.appendChild(
        this.element("span", "", name)
      );

      summary.appendChild(box);
    });

    this.root.appendChild(summary);

    const search = this.element(
      "input",
      "command-search"
    );

    search.type = "search";
    search.placeholder = "Search all voice commands...";
    search.value = this.searchText;
    search.setAttribute(
      "aria-label",
      "Search voice commands"
    );

    search.addEventListener("input", event => {
      this.searchText = event.target.value;
      this.renderGroups();
    });

    this.root.appendChild(search);

    const filters = this.element(
      "div",
      "command-filters"
    );

    const categories = [
      {
        id: "all",
        name: "All Commands"
      },
      ...this.groups.map(group => ({
        id: group.id,
        name: CATEGORY_NAMES[group.id] || label(group.id)
      }))
    ];

    categories.forEach(category => {
      const button = this.element(
        "button",
        "filter-button",
        category.name
      );

      button.type = "button";

      if (this.activeCategory === category.id) {
        button.classList.add("active");
      }

      button.addEventListener("click", () => {
        this.activeCategory = category.id;
        this.render();
      });

      filters.appendChild(button);
    });

    this.root.appendChild(filters);

    this.results = this.element(
      "div",
      "command-results"
    );

    this.root.appendChild(this.results);

    this.renderGroups();
  }

  renderGroups() {
    if (!this.results) return;

    this.results.replaceChildren();

    const groups = this.getVisibleGroups();

    if (!groups.length) {
      this.results.appendChild(
        this.element(
          "p",
          "command-empty",
          "No matching commands found."
        )
      );
      return;
    }

    groups.forEach(group => {
      this.results.appendChild(
        this.createGroup(group)
      );
    });
  }

  printToConsole() {
    this.groups.forEach(group => {
      console.group(group.filename);

      console.table(
        group.commands.map(command => ({
          Name: command.name,
          Phrases: command.phrases.join(", "),
          Action: command.action
        }))
      );

      console.groupEnd();
    });
  }
}

export async function createCommandList(options = {}) {
  const list = new GoCommandList(options);

  if (options.container) {
    list.mount(options.container);
  }

  await list.load();

  return list;
}

export default GoCommandList;
