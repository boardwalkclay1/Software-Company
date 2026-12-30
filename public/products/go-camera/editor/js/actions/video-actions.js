/**
 * GO CAMERA - VIDEO ACTIONS
 * Go Time Software
 *
 * JSON-driven video selection, deletion,
 * Gallery navigation and Studio handoff.
 *
 * Optional Studio editing support:
 * playback, splitting, trimming and speed.
 *
 * No hardcoded spoken phrases.
 */

const MAX_EDIT_VIDEOS = 2;
const MAX_SELECTION_RANGE = 1000;

export function createVideoActions({
  editor,
  video,
  clips,
  gallery,
  onStatus = null,
  message = null,
  refreshGallery = null
} = {}) {

  /* STATUS */

  function status(text) {
    if (typeof onStatus === "function") {
      onStatus(text);
    } else if (typeof message === "function") {
      message(text);
    }

    gallery?.setStatus?.(text);
  }

  /* VALIDATION */

  function requireVideo() {
    if (
      !editor ||
      typeof editor.getMediaType !== "function" ||
      editor.getMediaType() !== "video"
    ) {
      throw new Error("Import a video first.");
    }
  }

  function requireGallery() {
    if (!gallery) {
      throw new Error("Gallery unavailable.");
    }

    return gallery;
  }

  function requireMethod(module, method) {
    if (
      !module ||
      typeof module[method] !== "function"
    ) {
      throw new Error(
        `Video feature unavailable: ${method}`
      );
    }

    return module[method].bind(module);
  }

  /* GALLERY DATA */

  async function ensureVideos() {
    requireGallery();

    if (
      !Array.isArray(gallery.items) ||
      !gallery.items.length
    ) {
      if (typeof refreshGallery === "function") {
        await refreshGallery();
      } else {
        await gallery.load();
      }
    }

    return gallery.getVisibleItems("video");
  }

  function getVisibleVideos() {
    return requireGallery().getVisibleItems("video");
  }

  function getVideoByNumber(value) {
    const number = Number(value);
    const videos = getVisibleVideos();

    if (
      !Number.isInteger(number) ||
      number < 1 ||
      number > videos.length
    ) {
      throw new Error("Video number is out of range.");
    }

    return videos[number - 1];
  }

  function getCommandNumber(command = {}) {
    return (
      command.index ??
      command.number ??
      command.position ??
      null
    );
  }

  /* NUMBER PARSING */

  function parseNumberList(value) {
    if (Array.isArray(value)) {
      const numbers = value.map(Number);

      if (
        !numbers.length ||
        numbers.some(number =>
          !Number.isInteger(number) ||
          number < 1
        )
      ) {
        throw new Error("Invalid video number list.");
      }

      return [...new Set(numbers)];
    }

    const text = String(value ?? "")
      .toLowerCase()
      .replace(/\band\b/g, ",")
      .replace(/\s+/g, " ")
      .trim();

    const numbers = text
      .split(/[,\s]+/)
      .filter(Boolean)
      .map(Number);

    if (
      !numbers.length ||
      numbers.some(number =>
        !Number.isInteger(number) ||
        number < 1
      )
    ) {
      throw new Error("Invalid video number list.");
    }

    return [...new Set(numbers)];
  }

  /* VIDEO SELECTION */

  function selectNumbers(numbers) {
    requireGallery();

    const videos = getVisibleVideos();
    const selected = [];

    for (const number of numbers) {
      const videoItem = videos[number - 1];

      if (!videoItem) {
        throw new Error(
          `Video ${number} is unavailable.`
        );
      }

      selected.push(videoItem.id);
    }

    gallery.selectionMode = true;

    for (const id of selected) {
      gallery.selected.add(id);
    }

    gallery.render();

    status(`${selected.length} videos selected`);

    return selected;
  }

  function selectRange(start, end) {
    const first = Number(start);
    const last = Number(end);

    if (
      !Number.isInteger(first) ||
      !Number.isInteger(last) ||
      first < 1 ||
      last < first ||
      last - first + 1 > MAX_SELECTION_RANGE
    ) {
      throw new Error("Invalid video selection range.");
    }

    const numbers = [];

    for (
      let number = first;
      number <= last;
      number++
    ) {
      numbers.push(number);
    }

    return selectNumbers(numbers);
  }

  function getSelectedVideos() {
    return requireGallery()
      .getSelectedItems()
      .filter(item => item.type === "video");
  }

  function requestVideoDeletion(ids) {
    if (!ids.length) {
      throw new Error("No videos selected.");
    }

    return requireGallery().requestDelete(ids);
  }

  /* STUDIO HANDOFF */

  async function editSelectedVideos() {
    const videos = getSelectedVideos();

    if (!videos.length) {
      throw new Error("Select videos first.");
    }

    if (videos.length > MAX_EDIT_VIDEOS) {
      throw new Error(
        "Go Time Studio supports up to 2 videos per session."
      );
    }

    if (typeof gallery.editItems !== "function") {
      throw new Error(
        "Multi-video Studio handoff is unavailable."
      );
    }

    return gallery.editItems(
      videos.map(item => item.id)
    );
  }

  /* ACTION HANDLERS */

  return {

    /* SINGLE VIDEO SELECTION */

    async selectVideo(command = {}) {
      await ensureVideos();

      const number = getCommandNumber(command);

      return selectNumbers([Number(number)]);
    },

    async deselectVideo(command = {}) {
      await ensureVideos();

      const number = getCommandNumber(command);
      const item = getVideoByNumber(number);

      gallery.selected.delete(item.id);
      gallery.render();

      status(`Video ${number} deselected`);

      return true;
    },

    /* MULTIPLE VIDEO SELECTION */

    async selectVideoNumbers(command = {}) {
      await ensureVideos();

      const value =
        command.numbers ??
        command.indices ??
        command.indexes ??
        command.numberList ??
        command.number ??
        command.index;

      return selectNumbers(
        parseNumberList(value)
      );
    },

    /* VIDEO RANGE SELECTION */

    async selectVideoRange(command = {}) {
      await ensureVideos();

      const start =
        command.start ??
        command.from ??
        command.first;

      const end =
        command.end ??
        command.to ??
        command.last;

      return selectRange(start, end);
    },

    /* SELECT ALL VIDEOS */

    async selectAllVideos() {
      await ensureVideos();

      const videos = getVisibleVideos();

      gallery.selectionMode = true;

      for (const item of videos) {
        gallery.selected.add(item.id);
      }

      gallery.render();

      status(`${videos.length} videos selected`);

      return videos;
    },

    /* CLEAR VIDEO SELECTION */

    async clearVideoSelection() {
      await ensureVideos();

      const videos = getVisibleVideos();
      const ids = new Set(
        videos.map(item => item.id)
      );

      for (const id of gallery.selected) {
        if (ids.has(id)) {
          gallery.selected.delete(id);
        }
      }

      gallery.render();

      status("Video selection cleared");

      return true;
    },

    /* DELETE SINGLE VIDEO */

    async deleteVideo(command = {}) {
      await ensureVideos();

      const item = getVideoByNumber(
        getCommandNumber(command)
      );

      return requestVideoDeletion([item.id]);
    },

    /* DELETE SELECTED VIDEOS */

    async deleteSelectedVideos() {
      await ensureVideos();

      return requestVideoDeletion(
        getSelectedVideos().map(item => item.id)
      );
    },

    /* VIEW VIDEO */

    async viewVideo(command = {}) {
      await ensureVideos();

      const item = getVideoByNumber(
        getCommandNumber(command)
      );

      return gallery.openItem(item.id);
    },

    /* DATE VIEW */

    async showVideosByDate() {
      await ensureVideos();

      return gallery.showVideosByDate();
    },

    /* GRID VIEW */

    async showVideosGrid() {
      await ensureVideos();

      gallery.setFilter("video");

      return gallery.setViewMode("grid");
    },

    /* OPEN VIDEO EDITOR */

    async openVideoEditor() {
      await ensureVideos();

      const videos = getSelectedVideos();

      if (videos.length) {
        return editSelectedVideos();
      }

      const currentId = gallery.viewerItemId;

      if (currentId != null) {
        const item = gallery.items.find(
          entry => entry.id === currentId
        );

        if (item?.type === "video") {
          return gallery.editItem(currentId);
        }
      }

      throw new Error("Select a video to edit.");
    },

    /* EDIT SELECTED VIDEOS */

    async editSelectedVideos() {
      await ensureVideos();

      return editSelectedVideos();
    },

    /* VIDEO PLAYBACK */

    async playVideo() {
      requireVideo();

      if (!video) {
        throw new Error("Video preview unavailable.");
      }

      await video.play();
      return true;
    },

    pauseVideo() {
      requireVideo();

      video.pause();
      return true;
    },

    stopVideo() {
      requireVideo();

      video.pause();
      video.currentTime = 0;

      return true;
    },

    /* VIDEO CLIP EDITING */

    splitClip(command = {}) {
      requireVideo();

      return requireMethod(
        clips,
        "split"
      )(command);
    },

    trimClipStart(command = {}) {
      requireVideo();

      return requireMethod(
        clips,
        "trimStart"
      )(command);
    },

    trimClipEnd(command = {}) {
      requireVideo();

      return requireMethod(
        clips,
        "trimEnd"
      )(command);
    },

    setVideoSpeed(command = {}) {
      requireVideo();

      const speed = Number(command.value);

      if (
        !Number.isFinite(speed) ||
        speed <= 0 ||
        speed > 16
      ) {
        throw new Error(
          "Video speed must be greater than 0 and no more than 16."
        );
      }

      video.playbackRate = speed;
      return speed;
    }
  };
}
