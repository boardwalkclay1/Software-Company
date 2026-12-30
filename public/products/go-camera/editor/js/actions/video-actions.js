/**
 * GO TIME STUDIO - VIDEO ACTIONS
 * Go Time Software
 *
 * Video editing and Gallery action handlers.
 *
 * Supports:
 * - Video playback
 * - Clip splitting and trimming
 * - Playback speed
 * - Numbered video selection
 * - Multiple-number selection
 * - Video number ranges
 * - Confirmed deletion
 * - Up to 2 videos per Studio session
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
  onStatus = null
} = {}) {
  /* STATUS */

  function status(text) {
    if (typeof onStatus === "function") {
      onStatus(text);
    }

    gallery?.setStatus?.(text);
  }

  /* VALIDATION */

  function requireVideo() {
    if (!editor || editor.getMediaType() !== "video") {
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
    if (!module || typeof module[method] !== "function") {
      throw new Error(
        `Video feature unavailable: ${method}`
      );
    }

    return module[method].bind(module);
  }

  /* VIDEO NUMBERING */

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

  function parseNumberList(value) {
    if (Array.isArray(value)) {
      return value.map(Number);
    }

    const text = String(value || "")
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

  function selectNumbers(numbers) {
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

    for (let number = first; number <= last; number++) {
      numbers.push(number);
    }

    return selectNumbers(numbers);
  }

  /* GALLERY VIDEO ACTIONS */

  function selectVideo(command = {}) {
    return selectNumbers([Number(command.index)]);
  }

  function deselectVideo(command = {}) {
    const item = getVideoByNumber(command.index);

    gallery.selected.delete(item.id);
    gallery.render();

    status(`Video ${command.index} deselected`);

    return true;
  }

  function selectAllVideos() {
    const videos = getVisibleVideos();

    gallery.selectionMode = true;

    for (const item of videos) {
      gallery.selected.add(item.id);
    }

    gallery.render();

    status(`${videos.length} videos selected`);

    return videos;
  }

  function getSelectedVideos() {
    return requireGallery().getSelectedItems().filter(
      item => item.type === "video"
    );
  }

  function requestVideoDeletion(ids) {
    if (!ids.length) {
      throw new Error("No videos selected.");
    }

    return gallery.requestDelete(ids);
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
        "Multi-video Studio handoff is not connected yet."
      );
    }

    return gallery.editItems(
      videos.map(item => item.id)
    );
  }

  /* ACTION HANDLERS */

  return {
    /* GALLERY SELECTION */

    selectVideo,

    deselectVideo,

    selectVideoNumbers: command =>
      selectNumbers(
        parseNumberList(command.numbers)
      ),

    selectVideoRange: command =>
      selectRange(
        command.start,
        command.end
      ),

    selectAllVideos,

    /* GALLERY DELETION */

    deleteVideo: command => {
      const item = getVideoByNumber(command.index);

      return requestVideoDeletion([
        item.id
      ]);
    },

    deleteSelectedVideos: () =>
      requestVideoDeletion(
        getSelectedVideos().map(item => item.id)
      ),

    /* GALLERY VIEWING */

    viewVideo: command => {
      const item = getVideoByNumber(command.index);

      return gallery.openItem(item.id);
    },

    showVideosByDate: () =>
      requireGallery().showVideosByDate(),

    showVideosGrid: () => {
      gallery.setFilter("video");
      return gallery.setViewMode("grid");
    },

    /* STUDIO */

    openVideoEditor: () => {
      const videos = getSelectedVideos();

      if (videos.length) {
        return editSelectedVideos();
      }

      const currentId = gallery?.viewerItemId;

      if (currentId) {
        return gallery.editItem(currentId);
      }

      throw new Error("Select a video to edit.");
    },

    editSelectedVideos,

    /* VIDEO PLAYBACK */

    playVideo: async () => {
      requireVideo();

      if (!video) {
        throw new Error("Video preview unavailable.");
      }

      await video.play();
      return true;
    },

    pauseVideo: () => {
      requireVideo();

      video.pause();
      return true;
    },

    stopVideo: () => {
      requireVideo();

      video.pause();
      video.currentTime = 0;

      return true;
    },

    /* VIDEO CLIP EDITING */

    splitClip: command => {
      requireVideo();

      return requireMethod(
        clips,
        "split"
      )(command);
    },

    trimClipStart: command => {
      requireVideo();

      return requireMethod(
        clips,
        "trimStart"
      )(command);
    },

    trimClipEnd: command => {
      requireVideo();

      return requireMethod(
        clips,
        "trimEnd"
      )(command);
    },

    setVideoSpeed: command => {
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
