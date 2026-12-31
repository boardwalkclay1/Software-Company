/**
 * GO TIME STUDIO - NUMBERED GALLERY PICKER
 * Go Time Software
 *
 * Saved Go Camera photos, videos and voice notes, numbered
 * newest first like the camera Gallery, so "view 3" works.
 */

const TYPES = ["photo", "video", "audio"];
const LABELS = { photo: "Photo", video: "▶ Video", audio: "♫ Voice Note" };

export function createGalleryPicker({
  root,
  grid,
  filterSelect,
  closeButton,
  player,
  storage,
  onOpen,
  onStatus = null,
  onError = console.error
} = {}) {
  let items = [];
  const urls = new Map();
  let playerURL = null;

  const visible = (type = filterSelect.value) => items.filter(item =>
    type === "all" || !type || item.type === type
  );

  function urlFor(item) {
    if (!urls.has(item.id)) urls.set(item.id, URL.createObjectURL(item.blob));
    return urls.get(item.id);
  }

  function clearURLs() {
    for (const url of urls.values()) URL.revokeObjectURL(url);
    urls.clear();
  }

  function stopPlayer() {
    player.pause();
    player.removeAttribute("src");
    player.hidden = true;
    if (playerURL) URL.revokeObjectURL(playerURL);
    playerURL = null;
  }

  function render() {
    grid.replaceChildren();
    const list = visible();

    if (!list.length) {
      grid.textContent = "Nothing saved here yet. Capture something in Go Camera.";
      return;
    }

    list.forEach((item, index) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "picker-item";
      card.setAttribute("aria-label", `${index + 1}: ${item.type} ${item.name || "Untitled"}`);

      if (item.type === "audio") {
        const icon = document.createElement("span");
        icon.className = "picker-audio";
        icon.textContent = "♫";
        card.append(icon);
      } else {
        const preview = document.createElement(item.type === "video" ? "video" : "img");
        if (item.type === "video") {
          preview.muted = true;
          preview.playsInline = true;
          preview.preload = "metadata";
          preview.src = `${urlFor(item)}#t=0.1`;
        } else {
          preview.alt = "";
          preview.loading = "lazy";
          preview.src = urlFor(item);
        }
        card.append(preview);
      }

      const number = document.createElement("span");
      number.className = "picker-number";
      number.textContent = String(index + 1);

      const label = document.createElement("span");
      label.className = "picker-label";
      label.textContent = LABELS[item.type];

      card.append(number, label);
      card.addEventListener("click", () => openItem(item).catch(onError));
      grid.append(card);
    });
  }

  async function refresh() {
    items = (await storage.getAll())
      .filter(item => TYPES.includes(item.type) && item.blob instanceof Blob)
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    clearURLs();
    render();
    return items;
  }

  async function open(filter = null) {
    if (filter) filterSelect.value = filter;
    root.hidden = false;
    await refresh();
    root.scrollIntoView?.({ block: "nearest" });
    return true;
  }

  function close() {
    stopPlayer();
    root.hidden = true;
    return true;
  }

  async function playVoiceNote(item) {
    await open();
    stopPlayer();
    playerURL = URL.createObjectURL(item.blob);
    player.src = playerURL;
    player.hidden = false;

    try {
      await player.play();
      onStatus?.(`Playing ${item.name || "voice note"}`);
    } catch (error) {
      if (error.name !== "NotAllowedError") throw error;
      onStatus?.("Tap play to hear this voice note.");
    }
  }

  async function openItem(item) {
    if (item.type === "audio") {
      await playVoiceNote(item);
      return true;
    }

    const opened = await onOpen(item);
    if (opened) close();
    return opened;
  }

  /**
   * "view 3" opens card 3. "view video 3" opens card 3 when it is
   * a video, otherwise the third video.
   */
  async function openNumber(number, type = null) {
    if (root.hidden) await refresh();

    const card = visible()[number - 1];
    const item = !type || card?.type === type ? card : visible(type)[number - 1];

    if (!item) throw new Error(`There is no ${type ?? "item"} number ${number}.`);
    return openItem(item);
  }

  async function openLatest(type) {
    await refresh();
    const item = visible(type)[0];
    if (!item) throw new Error(`No saved ${type}s in Go Camera yet.`);
    return openItem(item);
  }

  filterSelect.addEventListener("change", () => {
    stopPlayer();
    render();
  });
  closeButton.addEventListener("click", close);

  return {
    open,
    close,
    refresh,
    openNumber,
    openLatest,
    destroy() {
      stopPlayer();
      clearURLs();
    }
  };
}
