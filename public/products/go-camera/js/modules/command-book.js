import { TWO_WORD_VERBS, getRegisteredWords, registerWords, removeWords } from "./two-word.js";

function createWordRegistration(getCommands, scope) {
  const section = document.createElement("details");
  section.className = "command-book-words";
  const summary = document.createElement("summary");
  summary.textContent = "Your two-word commands";
  const form = document.createElement("form");

  const field = (text, control) => {
    const label = document.createElement("label");
    label.append(text, control);
    form.append(label);
    return control;
  };
  const verb = field("First word", document.createElement("select"));
  verb.append(...TWO_WORD_VERBS.map(value => new Option(value, value)));
  const word = field("Your second word", document.createElement("input"));
  word.type = "text";
  word.required = true;
  word.autocomplete = "off";
  const target = field("Does the same as", document.createElement("select"));
  const add = document.createElement("button");
  add.textContent = "Register";
  form.append(add);

  const message = document.createElement("p");
  message.setAttribute("role", "status");
  const list = document.createElement("ul");
  section.append(summary, form, message, list);

  const builtIns = () => getCommands()
    .filter(command => command.module === "two-word" && !command.unavailable)
    .flatMap(command => command.phrases);

  function fillTargets() {
    target.replaceChildren(...builtIns()
      .filter(phrase => phrase.startsWith(`${verb.value} `))
      .map(phrase => new Option(phrase, phrase)));
  }

  function fillList() {
    list.replaceChildren(...getRegisteredWords(scope).map(entry => {
      const item = document.createElement("li");
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "Remove";
      remove.setAttribute("aria-label", `Remove ${entry.phrase}`);
      remove.addEventListener("click", () => {
        removeWords(scope, entry.phrase);
        message.textContent = `Removed “${entry.phrase}”.`;
        fillList();
      });
      item.append(`“${entry.phrase}” → ${entry.target} `, remove);
      return item;
    }));
  }

  verb.addEventListener("change", fillTargets);
  form.addEventListener("submit", event => {
    event.preventDefault();
    try {
      const phrase = registerWords(
        scope,
        { verb: verb.value, word: word.value, target: target.value },
        builtIns(),
        getCommands().flatMap(command => command.phrases || [])
      );
      message.textContent = `Say “${phrase}” to run “${target.value}”.`;
      word.value = "";
      fillList();
    } catch (error) {
      message.textContent = error.message;
    }
  });

  return {
    element: section,
    refresh() {
      message.textContent = "";
      fillTargets();
      fillList();
    }
  };
}

export function createCommandBook(getCommands, { scope = "camera", trigger = null } = {}) {
  const button = trigger || document.createElement("button");
  button.type = "button";
  if (!trigger) button.className = "command-book-button";
  button.setAttribute("aria-label", "Open voice command book");
  if (!trigger) button.textContent = "📖";

  const dialog = document.createElement("dialog");
  dialog.className = "command-book";
  dialog.setAttribute("aria-labelledby", "command-book-title");
  const heading = document.createElement("h2");
  heading.id = "command-book-title";
  heading.textContent = "Voice command book";
  const close = document.createElement("button");
  close.type = "button";
  close.textContent = "Close";
  const help = document.createElement("p");
  help.textContent = "Search commands by phrase or category. Words in braces are values you can speak. Some commands require selected media or device support.";
  const search = document.createElement("input");
  search.type = "search";
  search.placeholder = "Search commands";
  search.setAttribute("aria-label", "Search voice commands");
  const categorySelect = document.createElement("select");
  categorySelect.setAttribute("aria-label", "Command category");
  const results = document.createElement("div");
  results.className = "command-book-results";
  const words = createWordRegistration(getCommands, scope);
  dialog.append(heading, close, help, words.element, search, categorySelect, results);
  if (!trigger) document.body.append(button);
  document.body.append(dialog);

  function refreshCategories() {
    const categories = [...new Set(getCommands().filter(command => command.enabled !== false)
      .map(command => command.module || "other"))].sort();
    categorySelect.replaceChildren(new Option("All categories", ""),
      ...categories.map(category => new Option(category.replace(/[-_]/g, " "), category)));
  }

  function render() {
    const query = search.value.trim().toLocaleLowerCase();
    const groups = new Map();
    const commands = getCommands();
    const mainActions = new Set([
      "takePhoto", "startRecording", "stopRecording", "openGallery", "openStudioGallery",
      "openMediaByNumber", "viewMedia", "playVideo", "playSelectedVideo",
      "startPhotoshoot", "undo", "exportPhoto", "exportVideo"
    ]);
    const featured = commands.filter(command => mainActions.has(command.action) && !command.unavailable);
    for (const command of commands) {
      if (command.enabled === false || !command.phrases?.length) continue;
      const category = command.module || "other";
      const phrases = command.phrases.filter(Boolean);
      if (categorySelect.value && category !== categorySelect.value) continue;
      if (!`${category} ${phrases.join(" ")}`.toLocaleLowerCase().includes(query)) continue;
      if (!groups.has(category)) groups.set(category, []);
      groups.get(category).push({ phrases, unavailable: command.unavailable });
    }
    results.replaceChildren();
    if (!query && !categorySelect.value && featured.length) {
      const section = document.createElement("details");
      const title = document.createElement("summary");
      title.textContent = "Main commands";
      const list = document.createElement("ul");
      for (const phrase of new Set(featured.map(command => command.phrases[0]))) {
        const item = document.createElement("li");
        item.textContent = phrase;
        list.append(item);
      }
      section.append(title, list);
      results.append(section);
    }
    for (const [category, entries] of [...groups].sort(([a], [b]) => a.localeCompare(b))) {
      const section = document.createElement("details");
      section.open = Boolean(query || categorySelect.value);
      const title = document.createElement("summary");
      title.textContent = category.replace(/[-_]/g, " ");
      const list = document.createElement("ul");
      for (const { phrases, unavailable } of entries) {
        const item = document.createElement("li");
        item.textContent = phrases.join(" · ") + (unavailable ? " — Not implemented yet" : "");
        list.append(item);
      }
      section.append(title, list);
      results.append(section);
    }
    if (!groups.size) results.textContent = "No matching commands.";
  }

  button.addEventListener("click", () => {
    words.refresh();
    refreshCategories();
    render();
    if (!dialog.open) dialog.showModal();
    search.focus();
  });
  close.addEventListener("click", () => dialog.close());
  search.addEventListener("input", render);
  categorySelect.addEventListener("change", render);
  return { open: () => button.click(), close: () => dialog.close() };
}
