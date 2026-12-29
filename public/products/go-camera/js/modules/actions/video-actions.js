/**
 * GO CAMERA - VIDEO ACTIONS
 * Go Time Software
 *
 * Single video actions module.
 *
 * Features:
 * - Gallery video playback
 * - Pause, restart and seek
 * - Mini video player
 * - Dual side-by-side video playback
 * - Live camera background
 * - Playback while recording
 *
 * No additional imports.
 */

export function createVideoActions(context) {
  const {
    message,
    gallery,
    showGallery,
    showSettings,
    setControls,
    ensureCamera
  } = context;

  const storage = context.goStorage || context.storage;

  let overlay = null;
  let overlayURLs = [];
  let overlayVideos = [];

  /* UTILITIES */

  function notify(text) {
    if (typeof message === "function") {
      message(text);
    }
  }

  function getVideo() {
    const video = gallery?.viewer?.querySelector("video") ||
      document.querySelector(
        ".go-media-viewer:not(.go-comparison-viewer) video"
      );

    if (!video) {
      throw new Error("Open a video in Go Gallery first.");
    }

    return video;
  }

  function getOverlayVideos() {
    return overlayVideos.filter(video => video.isConnected);
  }

  function releaseOverlayURLs() {
    overlayURLs.forEach(url => {
      URL.revokeObjectURL(url);
    });

    overlayURLs = [];
  }

  function closeOverlay() {
    overlayVideos.forEach(video => {
      video.pause();
      video.removeAttribute("src");
      video.load();
    });

    overlayVideos = [];

    if (overlay) {
      overlay.remove();
      overlay = null;
    }

    releaseOverlayURLs();
  }

  function byNewest(a, b) {
    return new Date(b.createdAt || 0).getTime() -
      new Date(a.createdAt || 0).getTime();
  }

  async function getRecentVideos(count = 1) {
    if (!storage || typeof storage.getAll !== "function") {
      throw new Error("Go Camera storage is unavailable.");
    }

    const items = await storage.getAll();

    return items
      .filter(item =>
        item.type === "video" &&
        item.blob instanceof Blob
      )
      .sort(byNewest)
      .slice(0, Math.min(Math.max(1, count), 2));
  }

  /* CAMERA BACKGROUND */

  async function prepareCamera() {
    if (typeof showGallery === "function") {
      await showGallery(false);
    }

    if (typeof showSettings === "function") {
      showSettings(false);
    }

    if (typeof setControls === "function") {
      setControls(false);
    }

    if (typeof ensureCamera === "function") {
      await ensureCamera();
    }
  }

  /* OVERLAY CONTAINER */

  function createOverlay(count) {
    const container = document.createElement("div");

    container.id = "goVideoOverlay";
    container.className = count === 2
      ? "go-video-overlay go-video-dual"
      : "go-video-overlay go-video-mini";

    container.setAttribute(
      "aria-label",
      count === 2
        ? "Two video players"
        : "Mini video player"
    );

    Object.assign(container.style, {
      position: "fixed",
      right: "12px",
      bottom: "max(80px, env(safe-area-inset-bottom))",
      zIndex: "80",
      display: "grid",
      gridTemplateColumns: count === 2
        ? "repeat(2, minmax(0, 1fr))"
        : "minmax(0, 1fr)",
      gap: "8px",
      width: count === 2
        ? "min(94vw, 560px)"
        : "min(42vw, 240px)",
      maxWidth: "100%",
      padding: "8px",
      border: "1px solid rgba(255,204,0,0.45)",
      borderRadius: "16px",
      background: "rgba(0,0,0,0.92)",
      boxShadow: "0 0 20px rgba(0,0,0,0.6)",
      boxSizing: "border-box"
    });

    return container;
  }

  function createPlayer(item, index) {
    const wrapper = document.createElement("div");

    Object.assign(wrapper.style, {
      minWidth: "0",
      overflow: "hidden",
      borderRadius: "11px",
      background: "#101010"
    });

    const header = document.createElement("div");

    Object.assign(header.style, {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "5px",
      padding: "5px 7px",
      color: "#ffcc00",
      fontSize: "11px"
    });

    const label = document.createElement("span");
    label.textContent = index === 0
      ? "Latest video"
      : "Previous video";

    const close = document.createElement("button");
    close.type = "button";
    close.textContent = "×";
    close.setAttribute("aria-label", "Close video player");

    Object.assign(close.style, {
      border: "none",
      background: "transparent",
      color: "#ffffff",
      fontSize: "20px",
      cursor: "pointer"
    });

    const video = document.createElement("video");

    const url = URL.createObjectURL(item.blob);
    overlayURLs.push(url);

    video.src = url;
    video.controls = true;
    video.muted = true;
    video.playsInline = true;
    video.preload = "metadata";

    Object.assign(video.style, {
      display: "block",
      width: "100%",
      aspectRatio: "16 / 9",
      objectFit: "contain",
      background: "#000000"
    });

    close.addEventListener("click", () => {
      video.pause();
      video.removeAttribute("src");
      video.load();

      const playerIndex = overlayVideos.indexOf(video);

      if (playerIndex !== -1) {
        overlayVideos.splice(playerIndex, 1);
      }

      wrapper.remove();

      if (!getOverlayVideos().length) {
        closeOverlay();
      }
    });

    header.append(label, close);
    wrapper.append(header, video);

    overlayVideos.push(video);

    return wrapper;
  }

  /* MINI AND DUAL PLAYBACK */

  async function openVideoOverlay(count) {
    const requested = count === 2 ? 2 : 1;

    const items = await getRecentVideos(requested);

    if (!items.length) {
      notify("No saved videos available.");
      return;
    }

    if (requested === 2 && items.length < 2) {
      notify("Two saved videos are needed.");
      return;
    }

    await prepareCamera();

    closeOverlay();

    overlay = createOverlay(requested);

    items.forEach((item, index) => {
      overlay.append(createPlayer(item, index));
    });

    document.body.append(overlay);

    const results = await Promise.allSettled(
      overlayVideos.map(video => video.play())
    );

    const failed = results.some(result =>
      result.status === "rejected"
    );

    if (failed) {
      notify(
        "Video players opened. Press Play if automatic playback is blocked."
      );
    } else {
      notify(
        requested === 2
          ? "Two videos playing"
          : "Mini video playing"
      );
    }

    return items;
  }

  /* PLAYBACK ACTIONS */

  return {
    async playSelectedVideo() {
      const video = getVideo();

      await video.play();
      notify("Video playing");
    },

    async pauseSelectedVideo() {
      getVideo().pause();
      notify("Video paused");
    },

    async restartSelectedVideo() {
      const video = getVideo();

      video.currentTime = 0;
      await video.play();

      notify("Video restarted");
    },

    async seekVideo(command = {}) {
      const video = getVideo();
      const seconds = Number(command.seconds ?? 10);

      if (!Number.isFinite(seconds)) {
        throw new Error("Invalid video seek time.");
      }

      const duration = Number.isFinite(video.duration)
        ? video.duration
        : Math.max(0, video.currentTime + seconds);

      video.currentTime = Math.max(
        0,
        Math.min(
          duration,
          video.currentTime + seconds
        )
      );

      notify("Video position updated");
    },

    async openVideoEditor() {
      throw new Error(
        "Video editor is not connected yet."
      );
    },

    /* RETURN TO LIVE CAMERA */

    async openCamera() {
      closeOverlay();

      await prepareCamera();

      notify("Live camera ready");
    },

    /* SINGLE MINI VIDEO */

    async openMiniVideo() {
      return openVideoOverlay(1);
    },

    async closeMiniVideo() {
      closeOverlay();
      notify("Mini video closed");
    },

    async pauseMiniVideo() {
      const videos = getOverlayVideos();

      if (!videos.length) {
        throw new Error("No mini video is open.");
      }

      videos.forEach(video => video.pause());
      notify("Mini video paused");
    },

    async resumeMiniVideo() {
      const videos = getOverlayVideos();

      if (!videos.length) {
        throw new Error("No mini video is open.");
      }

      await Promise.all(
        videos.map(video => video.play())
      );

      notify("Mini video playing");
    },

    /* TWO VIDEO PLAYERS */

    async openDualVideo() {
      return openVideoOverlay(2);
    },

    async closeDualVideo() {
      closeOverlay();
      notify("Dual video players closed");
    },

    async pauseDualVideo() {
      const videos = getOverlayVideos();

      if (!videos.length) {
        throw new Error("No video overlays are open.");
      }

      videos.forEach(video => video.pause());

      notify("Video playback paused");
    },

    async resumeDualVideo() {
      const videos = getOverlayVideos();

      if (!videos.length) {
        throw new Error("No video overlays are open.");
      }

      await Promise.all(
        videos.map(video => video.play())
      );

      notify("Video playback resumed");
    }
  };
}
