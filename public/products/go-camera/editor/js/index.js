/**
 * GO TIME STUDIO - MAIN CONNECTOR
 * Go Time Software
 *
 * Unified photo and video editor.
 *
 * Batch 1:
 * - Media import
 * - Photo canvas preview
 * - Video playback
 * - Automatic media mode detection
 *
 * Editing tools and JSON commands will be
 * connected in later modules.
 */

const $ = id => document.getElementById(id);

const elements = {
  importBtn: $("importBtn"),
  emptyImportBtn: $("emptyImportBtn"),
  mediaInput: $("mediaInput"),

  emptyState: $("emptyState"),
  photoCanvas: $("photoCanvas"),
  videoPreview: $("videoPreview"),

  mediaTypeLabel: $("mediaTypeLabel"),
  studioStatus: $("studioStatus"),

  timelinePanel: $("timelinePanel"),
  timelineTracks: $("timelineTracks"),
  timelineDuration: $("timelineDuration"),

  layersPanel: $("layersPanel"),
  propertiesPanel: $("propertiesPanel"),

  exportBtn: $("exportBtn")
};

let currentMediaType = null;
let currentFile = null;
let videoURL = null;

/* STATUS */

function setStatus(text) {
  elements.studioStatus.textContent = text;
}

/* RESET WORKSPACE */

function resetWorkspace() {
  elements.emptyState.hidden = true;
  elements.photoCanvas.hidden = true;
  elements.videoPreview.hidden = true;
  elements.timelinePanel.hidden = true;

  elements.videoPreview.pause();
  elements.videoPreview.removeAttribute("src");
  elements.videoPreview.load();

  if (videoURL) {
    URL.revokeObjectURL(videoURL);
    videoURL = null;
  }

  currentMediaType = null;
  currentFile = null;
}

/* PHOTO IMPORT */

async function loadPhoto(file) {
  const bitmap = await createImageBitmap(file);
  const canvas = elements.photoCanvas;
  const context = canvas.getContext("2d");

  canvas.width = bitmap.width;
  canvas.height = bitmap.height;

  context.clearRect(
    0,
    0,
    canvas.width,
    canvas.height
  );

  context.drawImage(bitmap, 0, 0);
  bitmap.close();

  currentMediaType = "photo";
  currentFile = file;

  canvas.hidden = false;

  elements.mediaTypeLabel.textContent =
    "Photo Editing";

  elements.layersPanel.textContent =
    `Background: ${file.name}`;

  elements.propertiesPanel.textContent =
    "Photo imported. Editing tools coming next.";

  elements.exportBtn.disabled = false;

  setStatus(`Loaded photo: ${file.name}`);
}

/* VIDEO IMPORT */

function loadVideo(file) {
  videoURL = URL.createObjectURL(file);

  elements.videoPreview.src = videoURL;
  elements.videoPreview.hidden = false;
  elements.videoPreview.load();

  elements.timelinePanel.hidden = false;

  currentMediaType = "video";
  currentFile = file;

  elements.mediaTypeLabel.textContent =
    "Video Editing";

  elements.timelineTracks.textContent =
    file.name;

  elements.layersPanel.textContent =
    "Video track loaded.";

  elements.propertiesPanel.textContent =
    "Video imported. Timeline tools coming next.";

  elements.exportBtn.disabled = true;

  setStatus(`Loaded video: ${file.name}`);
}

/* MEDIA IMPORT */

async function importMedia(file) {
  if (!file) return;

  const isPhoto = file.type.startsWith("image/");
  const isVideo = file.type.startsWith("video/");

  if (!isPhoto && !isVideo) {
    setStatus("Please select a photo or video.");
    return;
  }

  resetWorkspace();

  try {
    if (isPhoto) {
      await loadPhoto(file);
    } else {
      loadVideo(file);
    }
  } catch (error) {
    console.error("[Go Time Studio]", error);
    setStatus(error.message || "Unable to load media.");
  }
}

/* IMPORT BUTTONS */

function openFilePicker() {
  elements.mediaInput.click();
}

elements.importBtn.addEventListener(
  "click",
  openFilePicker
);

elements.emptyImportBtn.addEventListener(
  "click",
  openFilePicker
);

elements.mediaInput.addEventListener(
  "change",
  event => {
    const file = event.target.files[0];

    importMedia(file);

    event.target.value = "";
  }
);

/* PHOTO EXPORT */

elements.exportBtn.addEventListener(
  "click",
  () => {
    if (
      currentMediaType !== "photo" ||
      !currentFile
    ) {
      return;
    }

    elements.photoCanvas.toBlob(blob => {
      if (!blob) {
        setStatus("Photo export failed.");
        return;
      }

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download = "go-time-photo.png";
      link.click();

      setTimeout(() => {
        URL.revokeObjectURL(url);
      }, 1000);

      setStatus("Photo exported.");
    }, "image/png");
  }
);

/* VIDEO TIME DISPLAY */

elements.videoPreview.addEventListener(
  "timeupdate",
  () => {
    const video = elements.videoPreview;

    const current = Number.isFinite(video.currentTime)
      ? Math.floor(video.currentTime)
      : 0;

    const duration = Number.isFinite(video.duration)
      ? Math.floor(video.duration)
      : 0;

    const format = seconds => {
      const minutes = Math.floor(seconds / 60);
      const remainder = seconds % 60;

      return (
        String(minutes).padStart(2, "0") +
        ":" +
        String(remainder).padStart(2, "0")
      );
    };

    elements.timelineDuration.textContent =
      `${format(current)} / ${format(duration)}`;
  }
);

/* CLEANUP */

window.addEventListener("pagehide", () => {
  if (videoURL) {
    URL.revokeObjectURL(videoURL);
    videoURL = null;
  }
});

/* STARTUP */

setStatus("Ready to import a photo or video.");

console.info("[Go Time Studio] Editor initialized.");
