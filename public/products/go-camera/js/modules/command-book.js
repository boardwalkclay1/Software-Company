export function createCommandBook(getCommands) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "command-book-button";
  button.setAttribute("aria-label", "Open voice command book");
  button.textContent = "📖";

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
  const results = document.createElement("div");
  results.className = "command-book-results";
  dialog.append(heading, close, help, search, results);
  document.body.append(button, dialog);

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
      if (!`${category} ${phrases.join(" ")}`.toLocaleLowerCase().includes(query)) continue;
      if (!groups.has(category)) groups.set(category, []);
      groups.get(category).push({ phrases, unavailable: command.unavailable });
    }
    results.replaceChildren();
    if (!query && featured.length) {
      const section = document.createElement("section");
      const title = document.createElement("h3");
      title.textContent = "Main commands";
      const list = document.createElement("ul");
      for (const command of featured) {
        const item = document.createElement("li");
        item.textContent = command.phrases[0];
        list.append(item);
      }
      section.append(title, list);
      results.append(section);
    }
    for (const [category, entries] of [...groups].sort(([a], [b]) => a.localeCompare(b))) {
      const section = document.createElement("section");
      const title = document.createElement("h3");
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
    render();
    dialog.showModal();
    search.focus();
  });
  close.addEventListener("click", () => dialog.close());
  search.addEventListener("input", render);
  return { open: () => button.click(), close: () => dialog.close() };
}
