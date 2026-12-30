  () => {
    setControls(
      !app.classList.contains("controls-open")
    );
  }
);
 
$("settingsBtn")?.addEventListener(
  "click",
  () => {
    showSettings(true);
  }
);
 
$("closeSettingsBtn")?.addEventListener(
  "click",
  () => {
    showSettings(false);
  }
);
 
/* GO TIME STUDIO BUTTONS */
 
$("studioBtn")?.addEventListener(
  "click",
  () => {
    openStudio().catch(report);
  }
);
 
$("editPhotoBtn")?.addEventListener(
  "click",
  () => {
    openStudio().catch(report);
  }
);
 
$("editVideoBtn")?.addEventListener(
  "click",
  () => {
    openStudio().catch(report);
  }
);
 
/* CAMERA BUTTON */
 
$("startCameraBtn")?.addEventListener(
  "click",
  () => {
    Promise.resolve(
      camera.stream
        ? camera.stop()
        : ensureCamera()
    )
      .then(() => {
        updateStatus();
 
        if (menu) {
          menu.refresh();
        }
      })
      .catch(report);
  }
);
 
/* CAPTURE BUTTON */
 
$("captureBtn")?.addEventListener(
  "click",
  () => {
    const action = camera.recording
      ? "stopRecording"
      : mode === "video"
        ? "start
