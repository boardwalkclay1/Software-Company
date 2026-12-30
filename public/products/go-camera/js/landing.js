/**
 * GO CAMERA - LANDING PAGE DEMO
 * Go Time Software
 *
 * Standalone browser demo.
 * No automatic camera or microphone access.
 * No server uploads or Gallery storage.
 */

const $ = id => document.getElementById(id);

const preview = $("demoPreview");
const placeholder = $("demoPlaceholder");
const status = $("demoStatus");
const recordingIndicator = $("recordingIndicator");

const activateButton = $("activateDemo");
const photoButton = $("takePhoto");
const recordButton = $("recordVideo");
const stopButton = $("stopVideo");
const closeButton = $("deactivateDemo");

const results = $("demoResults");
const captureResult = $("captureResult");
const downloadLink = $("downloadCapture");

let stream = null;
let recorder = null;
let chunks = [];
let recognition = null;
let recognitionEnabled = false;
let recording = false;
let captureURL = null;
let activating = false;

const Recognition =
  window.SpeechRecognition ||
  window.webkitSpeechRecognition;

/* PURCHASE CONFIGURATION */

const PURCHASE_URL = "";

function configurePurchase() {
  const links = document.querySelectorAll(".purchase-link");
  const button = $("purchaseButton");
  const purchaseStatus = $("purchaseStatus");

  if (PURCHASE_URL && PURCHASE_URL.startsWith("https://")) {
    links.forEach(link => {
      link.href = PURCHASE_URL;
    });

    if (button) {
      button.href = PURCHASE_URL;
      button.removeAttribute("aria-disabled");
    }

    if (purchaseStatus) {
      purchaseStatus.textContent =
        "Secure purchase link available.";
    }
  } else {
    if (purchaseStatus) {
      purchaseStatus.textContent =
        "Purchase link coming soon. Go Camera is being prepared for release.";
    }

    if (button) {
      button.textContent = "Purchase Coming Soon";
      button.removeAttribute("href");
      button.setAttribute("aria-disabled", "true");
    }

    links.forEach(link => {
      link.href = "#purchase";
    });
  }
}

/* STATUS */

function setStatus(text) {
  if (status) {
    status.textContent = text;
  }
}

function updateButtons() {
  const active = Boolean(stream);

  if (activateButton) {
    activateButton.disabled = active || activating;
  }

  if (photoButton) {
    photoButton.disabled = !active || recording;
  }

  if (recordButton) {
    recordButton.disabled = !active || recording;
  }

  if (stopButton) {
    stopButton.disabled = !recording;
  }

  if (closeButton) {
    closeButton.disabled = !active || recording;
  }

  if (recordingIndicator) {
    recordingIndicator.hidden = !recording;
  }
}

/* CAMERA */

async function activateCamera() {
  if (stream || activating) return;

  if (!navigator.mediaDevices?.getUserMedia) {
    setStatus(
      "Camera access requires HTTPS and a supported browser."
    );
    return;
  }

  activating = true;
  updateButtons();

  setStatus("Requesting camera and microphone access...");

  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: "environment" }
      },
      audio: true
    });

    preview.srcObject = stream;
    preview.muted = true;
    preview.hidden = false;
    placeholder.hidden = true;

    await preview.play();

    setStatus(
      "Camera ready. Try a voice command or a button."
    );

    startVoice();
  } catch (error) {
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      stream = null;
    }

    preview.srcObject = null;
    preview.hidden = true;
    placeholder.hidden = false;

    setStatus(
      error.name === "NotAllowedError"
        ? "Permission denied. Allow camera and microphone access in browser settings, then try again."
        : error.message || "Unable to activate camera."
    );
  } finally {
    activating = false;
    updateButtons();
  }
}

function deactivateCamera() {
  if (recording) return;

  stopVoice();

  if (stream) {
    stream.getTracks().forEach(track => track.stop());
    stream = null;
  }

  preview.pause();
  preview.srcObject = null;
  preview.hidden = true;
  placeholder.hidden = false;

  setStatus(
    "Camera closed. Activate Demo to try again."
  );

  updateButtons();
}

/* CAPTURE RESULTS */

function displayCapture(blob, type) {
  if (captureURL) {
    URL.revokeObjectURL(captureURL);
  }

  captureURL = URL.createObjectURL(blob);
  captureResult.replaceChildren();

  const media = document.createElement(
    type === "photo" ? "img" : "video"
  );

  media.src = captureURL;

  if (type === "photo") {
    media.alt = "Captured demo photo";
  } else {
    media.controls = true;
    media.playsInline = true;
    media.muted = false;
  }

  captureResult.append(media);

  downloadLink.href = captureURL;

  const extension = type === "photo"
    ? "jpg"
    : blob.type.includes("mp4")
      ? "mp4"
      : "webm";

  downloadLink.download =
    `go-camera-demo-${Date.now()}.${extension}`;

  results.hidden = false;
}

/* PHOTO */

function takePhoto() {
  if (!stream || recording || !preview.videoWidth) {
    setStatus("Camera is not ready for a photo.");
    return;
  }

  const canvas = document.createElement("canvas");
  canvas.width = preview.videoWidth;
  canvas.height = preview.videoHeight;

  const context = canvas.getContext("2d");

  context.drawImage(
    preview,
    0,
    0,
    canvas.width,
    canvas.height
  );

  canvas.toBlob(blob => {
    if (!blob) {
      setStatus("Photo capture failed.");
      return;
    }

    displayCapture(blob, "photo");

    setStatus(
      "Photo captured. You can download it below."
    );
  }, "image/jpeg", 0.92);
}

/* VIDEO RECORDING */

function startRecording() {
  if (!stream || recording) return;

  if (typeof MediaRecorder === "undefined") {
    setStatus(
      "Video recording is unsupported in this browser."
    );
    return;
  }

  const formats = [
    "video/webm;codecs=vp8,opus",
    "video/webm",
    "video/mp4"
  ];

  const mimeType = formats.find(type =>
    MediaRecorder.isTypeSupported(type)
  );

  try {
    recorder = new MediaRecorder(
      stream,
      mimeType ? { mimeType } : undefined
    );

    chunks = [];

    recorder.ondataavailable = event => {
      if (event.data.size > 0) {
        chunks.push(event.data);
      }
    };

    recorder.onstop = () => {
      const blob = new Blob(chunks, {
        type: recorder.mimeType || "video/webm"
      });

      recording = false;
      updateButtons();

      if (blob.size) {
        displayCapture(blob, "video");
        setStatus(
          "Video captured. Download it below."
        );
      } else {
        setStatus("No video data was captured.");
      }
    };

    recorder.onerror = () => {
      recording = false;
      updateButtons();
      setStatus("Video recording failed.");
    };

    recorder.start(1000);
    recording = true;

    setStatus(
      "Recording video. Say Stop Recording to finish."
    );

    updateButtons();
  } catch (error) {
    setStatus(
      error.message || "Unable to record video."
    );
  }
}

function stopRecording() {
  if (!recording || !recorder) return;

  if (recorder.state !== "inactive") {
    recorder.stop();
    setStatus("Finishing recording...");
  }
}

/* SAMPLE VOICE COMMANDS */

function normalize(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[.,!?]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function handleVoiceCommand(transcript) {
  const spoken = normalize(transcript);

  const commands = {
    "take a photo": takePhoto,
    "take a picture": takePhoto,
    "snap a photo": takePhoto,
    "start recording": startRecording,
    "record video": startRecording,
    "stop recording": stopRecording,
    "stop video": stopRecording,
    "switch to photo mode": () => {
      setStatus("Photo mode ready.");
    },
    "switch to video mode": () => {
      setStatus("Video mode ready.");
    },
    "close camera": deactivateCamera
  };

  const handler = commands[spoken];

  if (handler) {
    handler();
  } else {
    setStatus(
      `Heard: "${transcript}". Try a listed demo command.`
    );
  }
}

function startVoice() {
  if (!Recognition || recognitionEnabled) {
    if (!Recognition) {
      setStatus(
        "Camera ready. Voice recognition is unavailable here; use the buttons."
      );
    }
    return;
  }

  recognition = new Recognition();
  recognition.lang = "en-US";
  recognition.continuous = true;
  recognition.interimResults = false;

  recognition.onresult = event => {
    for (
      let i = event.resultIndex;
      i < event.results.length;
      i++
    ) {
      if (!event.results[i].isFinal) continue;

      const transcript =
        event.results[i][0].transcript.trim();

      handleVoiceCommand(transcript);
    }
  };

  recognition.onerror = event => {
    if (
      event.error === "not-allowed" ||
      event.error === "service-not-allowed"
    ) {
      recognitionEnabled = false;

      setStatus(
        "Voice recognition permission unavailable. Use the buttons."
      );
    }
  };

  recognition.onend = () => {
    if (recognitionEnabled && stream) {
      try {
        recognition.start();
      } catch (error) {
        console.warn(
          "[Go Camera Demo] Voice restart:",
          error
        );
      }
    }
  };

  recognitionEnabled = true;

  try {
    recognition.start();
  } catch (error) {
    recognitionEnabled = false;

    console.warn(
      "[Go Camera Demo] Voice start:",
      error
    );
  }
}

function stopVoice() {
  recognitionEnabled = false;

  if (recognition) {
    recognition.onend = null;
    recognition.abort();
    recognition = null;
  }
}

/* SHARING */

async function sharePage() {
  const shareStatus = $("shareStatus");

  const data = {
    title: "Go Camera by Go Time Software",
    text: "Check out Go Camera. Hands-free capture for moments when tapping Record gets in the way.",
    url: window.location.href
  };

  try {
    if (navigator.share) {
      await navigator.share(data);

      if (shareStatus) {
        shareStatus.textContent =
          "Thanks for sharing Go Camera!";
      }
    } else {
      await copyPageLink();
    }
  } catch (error) {
    if (error.name !== "AbortError") {
      console.error(
        "[Go Camera Demo] Share failed:",
        error
      );

      if (shareStatus) {
        shareStatus.textContent =
          "Sharing unavailable. Try copying the page link.";
      }
    }
  }
}

/* COPY PAGE LINK */

async function copyPageLink() {
  const shareStatus = $("shareStatus");
  const url = window.location.href;

  try {
    if (!navigator.clipboard?.writeText) {
      throw new Error(
        "Clipboard access is unavailable."
      );
    }

    await navigator.clipboard.writeText(url);

    if (shareStatus) {
      shareStatus.textContent =
        "Page link copied!";
    }

    return true;
  } catch (error) {
    console.error(
      "[Go Camera Demo] Copy failed:",
      error
    );

    if (shareStatus) {
      shareStatus.textContent =
        "Could not copy the page link.";
    }

    return false;
  }
}

/* BUTTON CONNECTIONS */

activateButton?.addEventListener(
  "click",
  () => {
    activateCamera().catch(error => {
      setStatus(error.message);
    });
  }
);

photoButton?.addEventListener(
  "click",
  takePhoto
);

recordButton?.addEventListener(
  "click",
  startRecording
);

stopButton?.addEventListener(
  "click",
  stopRecording
);

closeButton?.addEventListener(
  "click",
  deactivateCamera
);

$("shareButton")?.addEventListener(
  "click",
  () => {
    sharePage().catch(console.error);
  }
);

$("copyLinkButton")?.addEventListener(
  "click",
  () => {
    copyPageLink().catch(console.error);
  }
);

/* PAGE INITIALIZATION */

configurePurchase();
updateButtons();

/* CLEANUP */

window.addEventListener("pagehide", () => {
  stopVoice();

  if (recorder && recorder.state !== "inactive") {
    recorder.stop();
  }

  if (stream) {
    stream.getTracks().forEach(track => track.stop());
    stream = null;
  }

  if (captureURL) {
    URL.revokeObjectURL(captureURL);
    captureURL = null;
  }
});
