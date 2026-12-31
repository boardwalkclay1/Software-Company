/**
 * Go Camera
 * command-list.js
 *
 * Categorized voice command directory.
 * Reads command JSON files without registering,
 * executing, or modifying their actions.
 */

const DEFAULT_CATEGORIES = [
  "Camera",
  "Photos",
  "Videos",
  "Gallery",
  "Editing",
  "Audio",
  "Navigation",
  "Settings",
  "Help",
  "General"
];

const CATEGORY_ICONS = {
  Camera: "📷",
  Photos: "🖼️",
  Videos: "🎬",
  Gallery: "📁",
  Editing: "✏️",
  Audio: "🎤",
  Navigation: "🧭",
  Settings: "⚙️",
  Help: "❓",
  General: "🗣️"
};

const CATEGORY_KEYWORDS = {
  Camera: ["camera", "capture", "recording"],
  Photos: ["photo", "picture", "image"],
  Videos: ["video", "movie", "clip"],
  Gallery: ["gallery", "album", "media"],
  Editing: ["edit", "editor", "studio", "filter"],
  Audio: ["audio", "sound", "music", "voice"],
  Navigation: ["navigation", "navigate", "screen"],
  Settings: ["setting", "configuration", "preferences"],
  Help: ["help", "support", "tutorial"]
};

const DEFAULT_COMMAND_FILES = [
  "camera-commands.json",
  "photo-commands.json",
  "video-commands.json",
  "gallery-commands.json",
  "editing-commands.json",
  "audio-commands.json",
  "navigation-commands.json",
  "settings-commands.json",
  "help-commands.json"
];

const clean = value =>
  String(value ?? "").trim();

function readableName(value) {
  return clean(value)
    .replace(/\.json$/i, "")
    .replace(/[-_]/g, " ")
    .replace(/\b\w/g, letter => letter.toUpperCase());
}

function inferCategory(filename) {
  const name = clean(filename).toLowerCase();

  for (const [category, keywords] of Object.entries(
    CATEGORY_KEYWORDS
  )) {
    if (keywords.some(word => name.includes(word))) {
      return category;
    }
  }

  return "General";
}

function normalizeCategory(value, fallback = "General") {
  const name = clean(value).toLowerCase();

  return (
    DEFAULT_CATEGORIES.find(
      category => category.toLowerCase() === name
    ) || (value ? readableName(value) : fallback)
  );
}

function normalizePhrases(value) {
  if (typeof value === "string") {
    return [value.trim()].filter(Boolean);
  }

  if (!Array.isArray(value)) return [];

  return value
    .filter(item => typeof item === "string")
    .map(item => item.trim())
    .filter(Boolean);
}

function extractCommands(data, filename) {
  const fallbackCategory = inferCategory(filename);
  const results = [];

  function addCommand(entry, key, category) {
    if (typeof entry === "string") {
      results.push({
        name: readableName(key || entry),
        phrases: [entry],
        action: "",
        description: "",
        category,
        source: filename
      });
      return;
    }

    if (!entry || typeof entry !== "object") return;

    const phrases = [
      ...normalizePhrases(entry.phrases),
      ...normalizePhrases(entry.commands),
      ...normalizePhrases(entry.examples),
      ...normalizePhrases(entry.utterances),
      ...normalizePhrases(entry.triggers),
      ...normalizePhrases(entry.patterns),
      ...normalizePhrases(entry.phrase),
      ...normalizePhrases(entry.command)
    ];

    const uniquePhrases = [...new Set(phrases)];

    const action =
      typeof entry.action === "string"
        ? entry.action
        : typeof entry.actionId === "string"
          ? entry.actionId
          : typeof entry.intent === "string"
            ? entry.intent
            : "";

    const name =
      entry.label ||
      entry.title ||
      entry.name ||
      entry.id ||
      key ||
      action ||
      uniquePhrases[0];

    if (!name && !uniquePhrases.length) return;

    results.push({
      name: readableName(name),
      phrases: uniquePhrases,
      action,
      description: clean(entry.description || entry.help),
      category: normalizeCategory(
        entry.category,
        category
      ),
      source: filename
    });
  }

  function walk(value, category = fallbackCategory) {
    if (Array.isArray(value)) {
      value.forEach(item => {
        if (typeof item === "string") {
          addCommand(item, item, category);
        } else {
          walk(item, category);
        }
      });
      return;
    }

    if (!value || typeof value !== "object") return;

    const commandFields = [
      "phrases",
      "phrase",
      "command",
      "commands",
      "examples",
      "utterances",
      "triggers",
      "patterns",
      "action",
      "actionId",
      "intent"
    ];

    const isCommand = commandFields.some(field =>
      Object.prototype.hasOwnProperty.call(value, field)
    );

    const currentCategory = normalizeCategory(
      value.category,
      category
    );

    if (isCommand) {
      addCommand(value, "", currentCategory);
      return;
    }

    for (const [key, child] of Object.entries(value)) {
      if (
        ["version", "description", "metadata", "name"]
          .includes(key.toLowerCase())
      ) {
        continue;
      }

      if (key === "categories" || key === "groups") {
        walk(child, currentCategory);
        continue;
      }

      if (Array.isArray(child)) {
        if (
          child.every(item => typeof item === "string")
        ) {
          addCommand({
            name: key,
            phrases: child
          }, key, currentCategory);
        } else {
          walk(child, currentCategory);
        }
      } else if (
        child &&
        typeof child === "object"
      ) {
        const hasCommandFields = commandFields.some(
          field => Object.prototype.hasOwnProperty.call(
            child,
            field
          )
        );

        if (hasCommandFields) {
          addCommand(child, key, currentCategory);
        } else {
          walk(
            child,
            DEFAULT_CATEGORIES.some(
              item => item.toLowerCase() === key.toLowerCase()
            )
              ? normalizeCategory(key)
              : currentCategory
          );
        }
      } else if (typeof child === "string") {
        addCommand(child, key, currentCategory);
      }
    }
  }

  walk(data);
  return results;
}

export class GoCommandList {
  constructor(options = {}) {
    this.basePath = options.basePath || "./data/commands/";
    this.files = options.files || DEFAULT_COMMAND_FILES;
    this.commands = [];
    this.errors = [];
    this.container = null;
    this.searchTerm = "";
    this.selectedCategory = "All";
  }

  async load() {
    this.commands = [];
    this.errors = [];

    const results = await Promise.all(
      this.files.map(async filename => {
        const url = new URL(filename, new URL(
          this.basePath,
          document.baseURI
        ));

        try {
          const response = await fetch(url.href, {
            cache: "no-cache"
          });

          if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
          }

          const json = await response.json();

          return {
            filename,
            commands: extractCommands(json, filename)
          };
        } catch (error) {
          return {
            filename,
            commands: [],
            error: error.message
          };
        }
      })
    );

    for (const result of results) {
      this.commands.push(...result.commands);

      if (result.error) {
        this.errors.push({
          file: result.filename,
          error: result.error
        });
      }
    }

    this.commands = this.deduplicate(this.commands);
    this.render();

    return this.commands;
  }

  deduplicate(commands) {
    const seen = new Set();

    return commands.filter(command => {
      const key = [
        command.category,
        command.name,
        command.action,
        command.phrases.join("|")
      ].join("::").toLowerCase();

      if (seen.has(key)) return false;

      seen.add(key);
      return true;
    });
  }

  getCategories() {
    const categories = [
      ...new Set(
        this.commands.map(command => command.category)
      )
    ];

    return categories.sort((a, b) => {
      const first = DEFAULT_CATEGORIES.indexOf(a);
      const second = DEFAULT_CATEGORIES.indexOf(b);

      if (first !== -1 && second !== -1) {
        return first - second;
      }

      if (first !== -1) return -1;
      if (second !== -1) return 1;

      return a.localeCompare(b);
    });
  }

  getCommands(category = "All", search = "") {
    const query = clean(search).toLowerCase();

    return this.commands.filter(command => {
      if (
        category !== "All" &&
        command.category !== category
      ) {
        return false;
      }

      if (!query) return true;

      return [
        command.name,
        command.category,
        command.description,
        command.action,
        ...command.phrases
      ].some(value =>
        clean(value).toLowerCase().includes(query)
      );
    });
  }

  createElement(tag, className, text) {
    const element = document.createElement(tag);

    if (className) element.className = className;

    if (text !== undefined) {
      element.textContent = text;
    }

    return element;
  }

  createCommandCard(command) {
    const card = this.createElement(
      "article",
      "go-command-card"
    );

    const heading = this.createElement(
      "h3",
      "go-command-name",
      command.name
    );

    card.appendChild(heading);

    if (command.description) {
      card.appendChild(
        this.createElement(
          "p",
          "go-command-description",
          command.description
        )
      );
    }

    if (command.phrases.length) {
      const phraseList = this.createElement(
        "div",
        "go-command-phrases"
      );

      command.phrases.forEach(phrase => {
        phraseList.appendChild(
          this.createElement(
            "span",
            "go-command-phrase",
            `"${phrase}"`
          )
        );
      });

      card.appendChild(phraseList);
    }

    if (command.action) {
      card.appendChild(
        this.createElement(
          "small",
          "go-command-action",
          `Action: ${command.action}`
        )
      );
    }

    card.appendChild(
      this.createElement(
        "small",
        "go-command-source",
        `Source: ${command.source}`
      )
    );

    return card;
  }

  mount(target) {
    this.container =
      typeof target === "string"
        ? document.querySelector(target)
        : target;

    if (!this.container) {
      throw new Error(
        "[Go Camera] Command list container not found"
      );
    }

    this.render();
    return this;
  }

  render() {
    if (!this.container) return;

    this.container.replaceChildren();

    const wrapper = this.createElement(
      "section",
      "go-command-directory"
    );

    const title = this.createElement(
      "h2",
      "go-command-directory-title",
      "Go Camera Voice Commands"
    );

    wrapper.appendChild(title);

    const summary = this.createElement(
      "p",
      "go-command-summary",
      `${this.commands.length} commands across ` +
      `${this.getCategories().length} categories`
    );

    wrapper.appendChild(summary);

    const search = this.createElement(
      "input",
      "go-command-search"
    );

    search.type = "search";
    search.placeholder = "Search voice commands...";
    search.setAttribute(
      "aria-label",
      "Search voice commands"
    );
    search.value = this.searchTerm;

    wrapper.appendChild(search);

    const filters = this.createElement(
      "nav",
      "go-command-filters"
    );

    filters.setAttribute(
      "aria-label",
      "Command categories"
    );

    const categories = [
      "All",
      ...this.getCategories()
    ];

    categories.forEach(category => {
      const count = category === "All"
        ? this.commands.length
        : this.getCommands(category).length;

      const button = this.createElement(
        "button",
        "go-command-filter",
        `${category} (${count})`
      );

      button.type = "button";
      button.setAttribute(
        "aria-pressed",
        String(this.selectedCategory === category)
      );

      button.addEventListener("click", () => {
        this.selectedCategory = category;
        this.render();
      });

      filters.appendChild(button);
    });

    wrapper.appendChild(filters);

    const content = this.createElement(
      "div",
      "go-command-content"
    );

    const visible = this.getCommands(
      this.selectedCategory,
      this.searchTerm
    );

    const visibleCategories =
      this.selectedCategory === "All"
        ? this.getCategories()
        : [this.selectedCategory];

    visibleCategories.forEach(category => {
      const commands = visible.filter(
        command => command.category === category
      );

      if (!commands.length) return;

      const section = this.createElement(
        "section",
        "go-command-category"
      );

      const heading = this.createElement(
        "h2",
        "go-command-category-title",
        `${CATEGORY_ICONS[category] || "📋"} ` +
        `${category} (${commands.length})`
      );

      section.appendChild(heading);

      const cards = this.createElement(
        "div",
        "go-command-cards"
      );

      commands.forEach(command => {
        cards.appendChild(
          this.createCommandCard(command)
        );
      });

      section.appendChild(cards);
      content.appendChild(section);
    });

    if (!visible.length) {
      content.appendChild(
        this.createElement(
          "p",
          "go-command-empty",
          "No matching commands found."
        )
      );
    }

    wrapper.appendChild(content);

    if (this.errors.length) {
      const warning = this.createElement(
        "details",
        "go-command-errors"
      );

      warning.appendChild(
        this.createElement(
          "summary",
          "",
          `${this.errors.length} command JSON files ` +
          "could not be loaded"
        )
      );

      const list = this.createElement("ul");

      this.errors.forEach(error => {
        list.appendChild(
          this.createElement(
            "li",
            "",
            `${error.file}: ${error.error}`
          )
        );
      });

      warning.appendChild(list);
      wrapper.appendChild(warning);
    }

    this.container.appendChild(wrapper);

    search.addEventListener("input", event => {
      this.searchTerm = event.target.value;

      const updated = this.getCommands(
        this.selectedCategory,
        this.searchTerm
      );

      const nextContent = this.createElement(
        "div",
        "go-command-content"
      );

      const nextCategories =
        this.selectedCategory === "All"
          ? this.getCategories()
          : [this.selectedCategory];

      nextCategories.forEach(category => {
        const commands = updated.filter(
          command => command.category === category
        );

        if (!commands.length) return;

        const section = this.createElement(
          "section",
          "go-command-category"
        );

        section.appendChild(
          this.createElement(
            "h2",
            "go-command-category-title",
            `${CATEGORY_ICONS[category] || "📋"} ` +
            `${category} (${commands.length})`
          )
        );

        const cards = this.createElement(
          "div",
          "go-command-cards"
        );

        commands.forEach(command => {
          cards.appendChild(
            this.createCommandCard(command)
          );
        });

        section.appendChild(cards);
        nextContent.appendChild(section);
      });

      if (!updated.length) {
        nextContent.appendChild(
          this.createElement(
            "p",
            "go-command-empty",
            "No matching commands found."
          )
        );
      }

      content.replaceWith(nextContent);
      content.replaceChildren(
        ...Array.from(nextContent.childNodes).map(
          node => node.cloneNode(true)
        )
      );
    });
  }

  getSummary() {
    return {
      totalCommands: this.commands.length,
      categories: this.getCategories().map(category => ({
        name: category,
        count: this.getCommands(category).length
      })),
      loadedFiles: [
        ...new Set(
          this.commands.map(command => command.source)
        )
      ],
      errors: [...this.errors]
    };
  }

  printToConsole() {
    console.group("Go Camera Voice Commands");

    this.getCategories().forEach(category => {
      console.group(
        `${category} (${this.getCommands(category).length})`
      );

      console.table(
        this.getCommands(category).map(command => ({
          Command: command.name,
          Phrases: command.phrases.join(", "),
          Action: command.action,
          JSON: command.source
        }))
      );

      console.groupEnd();
    });

    console.groupEnd();
  }
}

export async function createCommandList(options = {}) {
  const directory = new GoCommandList(options);

  if (options.container) {
    directory.mount(options.container);
  }

  await directory.load();

  return directory;
}

export default GoCommandList;
