import { GoCamera, downloadMedia } from "./camera.js";

const $ = id => document.getElementById(id);

const camera = new GoCamera($("cameraPreview"), $("photoCanvas"));

let mode = "photo";
let timerSeconds = 0;
let busy = false;

function message(text) {
  $("captureHint").textContent = text;
}

function updateStatus() {
  $("cameraStatus").textContent = camera.recording
    ? "● Recording"
    : camera.stream ? "Camera ready" : "Camera off";

  $("cameraMessage").classList.toggle("hidden", Boolean(camera.stream));
  $("captureBtn").classList.toggle("recording", camera.recording);
  $("captureBtn").classList.toggle("video-mode", mode === "video");

  $("captureBtn").setAttribute(
    "aria-label",
    camera.recording ? "Stop recording" :
    mode === "video" ? "Start recording" : "Take photo"
  );

  $("recordingTimer").classList.toggle("hidden", !camera.recording);
  $("startCameraBtn").textContent = camera.stream ? "Stop Camera" : "Start Camera";
  $("audioBtn").classList.toggle("active", camera.audioEnabled);
  $("flashBtn").classList.toggle("active", camera.torchEnabled);
}

function updateCapabilities(capabilities = {}) {
  const flash = $("flashBtn");
  flash.disabled = !capabilities.torch;
  flash.title = capabilities.torch ? "Toggle torch" : "Torch unavailable";

  const slider = $("zoomSlider");
  if (capabilities.zoom) {
    slider.disabled = false;
    slider.min = capabilities.zoom.min;
    slider.max = capabilities.zoom.max;
    slider.step = capabilities.zoom.step || 0.1;
    slider.value = camera.getVideoTrack()?.getSettings().zoom || capabilities.zoom.min;
  } else {
    slider.disabled = true;
    slider.min = 1;
    slider.max = 1;
    slider.value = 1;
  }

  $("zoomValue").textContent = Number(slider.value).toFixed(1) + "×";
}

function setMode(nextMode) {
  if (camera.recording || busy) return;
  mode = nextMode;

  document.querySelectorAll(".mode-btn").forEach(button => {
    button.classList.toggle("active", button.dataset.mode === mode);
  });

  updateStatus();
  message(mode === "photo" ? "Ready to capture" : "Ready to record");
}

function fileName(prefix, extension) {
  return `go-camera-${prefix}-${new Date().toISOString().replace(/[:.]/g, "-")}.${extension}`;
}

async function toggleCamera() {
  if (busy || camera.recording) return;
  busy = true;

  try {
    if (camera.stream) {
      await camera.stop();
      updateCapabilities();
      message("Camera stopped");
    } else {
      const capabilities = await camera.start();
      updateCapabilities(capabilities);
      message("Camera ready");
    }
  } catch (error) {
    message(error.message);
  } finally {
    busy = false;
    updateStatus();
  }
}

async function capture() {
  if (busy) return;
  if (!camera.stream) {
    message("Start the camera first");
    return;
  }

  busy = true;

  try {
    if (camera.recording) {
      const blob = await camera.stopRecording();
      const extension = blob.type.includes("mp4") ? "mp4" : "webm";
      downloadMedia(blob, fileName("video", extension));
      message("Video saved to downloads");
    } else if (mode === "video") {
      camera.startRecording();
      message("Recording video...");
    } else {
      if (timerSeconds) {
        for (let remaining = timerSeconds; remaining > 0; remaining--) {
          message(`Taking photo in ${remaining}...`);
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
      }

      const blob = await camera.takePhoto();
      downloadMedia(blob, fileName("photo", "jpg"));
      message("Photo saved to downloads");
    }
  } catch (error) {
    message(error.message);
  } finally {
    busy = false;
    updateStatus();
  }
}

camera.onTimer = seconds => {
  const minutes = String(Math.floor(seconds / 60)).padStart(2, "0");
  const remainder = String(seconds % 60).padStart(2, "0");
  $("recordingTimer").textContent = `● ${minutes}:${remainder}`;
};

$("startCameraBtn").addEventListener("click", toggleCamera);
$("captureBtn").addEventListener("click", capture);

document.querySelectorAll(".mode-btn").forEach(button => {
  button.addEventListener("click", () => setMode(button.dataset.mode));
});

$("settingsBtn").addEventListener("click", () => {
  $("settingsPanel").classList.toggle("hidden");
});

$("timerSetting").addEventListener("change", event => {
  timerSeconds = Number(event.target.value);
  message(timerSeconds ? `${timerSeconds}-second photo timer` : "Timer off");
});

$("timerBtn").addEventListener("click", () => {
  const choices = [0, 3, 5, 10];
  timerSeconds = choices[(choices.indexOf(timerSeconds) + 1) % choices.length];
  $("timerSetting").value = String(timerSeconds);
  message(timerSeconds ? `Timer: ${timerSeconds} seconds` : "Timer off");
});

async function changeAudio(enabled) {
  if (busy || camera.recording) {
    $("audioSetting").checked = camera.audioEnabled;
    return;
  }

  busy = true;
  try {
    const capabilities = await camera.setAudio(enabled);
    updateCapabilities(capabilities);
    message(enabled ? "Audio enabled" : "Audio disabled");
  } catch (error) {
    $("audioSetting").checked = camera.audioEnabled;
    message(error.message);
  } finally {
    busy = false;
    updateStatus();
  }
}

$("audioBtn").addEventListener("click", async () => {
  const enabled = !camera.audioEnabled;
  await changeAudio(enabled);
  $("audioSetting").checked = camera.audioEnabled;
});

$("audioSetting").addEventListener("change", event => {
  changeAudio(event.target.checked);
});

$("switchCameraBtn").addEventListener("click", async () => {
  if (busy || camera.recording) return;
  busy = true;

  try {
    const capabilities = await camera.switchCamera();
    updateCapabilities(capabilities);
    message("Camera switched");
  } catch (error) {
    message(error.message);
  } finally {
    busy = false;
    updateStatus();
  }
});

$("flashBtn").addEventListener("click", async () => {
  try {
    await camera.setTorch(!camera.torchEnabled);
    message(camera.torchEnabled ? "Torch on" : "Torch off");
  } catch (error) {
    message(error.message);
  }
  updateStatus();
});

$("zoomSlider").addEventListener("input", async event => {
  try {
    const value = await camera.setZoom(event.target.value);
    $("zoomValue").textContent = value.toFixed(1) + "×";
  } catch (error) {
    message(error.message);
  }
});

$("galleryBtn").addEventListener("click", () => {
  message("Go Gallery will connect in the storage batch.");
});

$("voiceBtn").addEventListener("click", () => {
  message("Voice command module will be connected in a later batch.");
});

$("voiceBtn").disabled = true;
$("galleryBtn").disabled = true;

updateStatus();
