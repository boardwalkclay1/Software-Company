/**
 * GO TIME STUDIO - EXPORT ENGINE
 * Go Time Software
 *
 * Photo exports and browser-supported
 * video stream recording.
 *
 * Full multitrack video rendering will
 * require a compositor in a later layer.
 */

export function createExportEngine({
  canvas,
  video,
  onStatus = null
} = {}) {
  function status(text) {
    onStatus?.(text);
  }

  function download(blob, filename) {
    if (!(blob instanceof Blob)) {
      throw new Error("Invalid export data.");
    }

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = filename;

    document.body.append(link);
    link.click();
    link.remove();

    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 60000);

    return filename;
  }

  function exportPhoto({
    format = "png",
    quality = 0.92,
    filename = null
  } = {}) {
    if (!(canvas instanceof HTMLCanvasElement)) {
      throw new Error("Photo canvas unavailable.");
    }

    const formats = {
      png: "image/png",
      jpeg: "image/jpeg",
      webp: "image/webp"
    };

    const mime = formats[format];

    if (!mime) {
      throw new Error("Unsupported photo format.");
    }

    return new Promise((resolve, reject) => {
      canvas.toBlob(blob => {
        if (!blob) {
          reject(new Error("Photo export failed."));
          return;
        }

        const actualFormat = blob.type === "image/jpeg"
          ? "jpg"
          : blob.type === "image/webp"
            ? "webp"
            : "png";

        const name =
          filename || `go-time-photo.${actualFormat}`;

        download(blob, name);
        status("Photo exported.");

        resolve(blob);
      }, mime, quality);
    });
  }

  async function exportVideo({
    filename = "go-time-video.webm",
    duration = 10,
    fps = 30
  } = {}) {
    if (!(canvas instanceof HTMLCanvasElement)) {
      throw new Error("Export canvas unavailable.");
    }

    if (
      typeof canvas.captureStream !== "function" ||
      typeof MediaRecorder === "undefined"
    ) {
      throw new Error(
        "Browser video recording export is unavailable."
      );
    }

    const seconds = Number(duration);

    if (
      !Number.isFinite(seconds) ||
      seconds <= 0 ||
      seconds > 600
    ) {
      throw new Error(
        "Export duration must be between 0 and 600 seconds."
      );
    }

    const stream = canvas.captureStream(fps);

    const mime = [
      "video/webm;codecs=vp9",
      "video/webm;codecs=vp8",
      "video/webm"
    ].find(type => MediaRecorder.isTypeSupported(type));

    if (!mime) {
      stream.getTracks().forEach(track => track.stop());
      throw new Error("WebM recording is unsupported.");
    }

    const recorder = new MediaRecorder(stream, {
      mimeType: mime
    });

    const chunks = [];

    return new Promise((resolve, reject) => {
      let finished = false;

      function cleanup() {
        stream.getTracks().forEach(track => track.stop());
      }

      recorder.ondataavailable = event => {
        if (event.data.size > 0) {
          chunks.push(event.data);
        }
      };

      recorder.onerror = () => {
        if (finished) return;
        finished = true;
        cleanup();
        reject(new Error("Video export failed."));
      };

      recorder.onstop = () => {
        if (finished) return;
        finished = true;
        cleanup();

        const blob = new Blob(chunks, {
          type: mime
        });

        if (!blob.size) {
          reject(new Error("No video frames exported."));
          return;
        }

        download(blob, filename);
        status("Video stream exported.");
        resolve(blob);
      };

      recorder.start(250);
      status("Recording canvas stream...");

      setTimeout(() => {
        if (recorder.state !== "inactive") {
          recorder.stop();
        }
      }, seconds * 1000);
    });
  }

  return {
    download,
    exportPhoto,
    exportVideo
  };
}
