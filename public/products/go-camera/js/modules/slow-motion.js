export async function renderSlowMotion(blob) {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.style.cssText = "position:fixed;left:-10000px;top:0;width:1px;height:1px";
  document.body.append(video);
  const url = URL.createObjectURL(blob);
  let inputStream;
  let outputStream;
  let recorder;
  let frame = null;
  let visibilityHandler = null;
  try {
    if (document.hidden) throw new Error("Keep the tab visible while rendering slow motion.");
    video.src = url;
    await new Promise((resolve, reject) => {
      video.onloadeddata = resolve;
      video.onerror = () => reject(new Error("Cannot decode the original recording."));
    });
    const capture = video.captureStream || video.mozCaptureStream;
    if (!capture) throw new Error("This browser cannot preserve audio in slow-motion exports.");
    video.playbackRate = 0.5;
    video.preservesPitch = false;
    inputStream = capture.call(video);
    const audioTracks = inputStream.getAudioTracks();
    if (!audioTracks.length) throw new Error("The recorded audio is unavailable for slow-motion export.");
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext("2d");
    if (!context || !canvas.captureStream) throw new Error("Slow-motion video export is unavailable.");
    outputStream = canvas.captureStream(30);
    audioTracks.forEach(track => outputStream.addTrack(track));
    const mimeType = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"]
      .find(type => MediaRecorder.isTypeSupported(type));
    if (!mimeType) throw new Error("This browser cannot encode slow-motion video with audio.");
    recorder = new MediaRecorder(outputStream, { mimeType });
    const chunks = [];
    recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
    const finished = new Promise((resolve, reject) => {
      recorder.onstop = () => resolve();
      recorder.onerror = event => reject(event.error || new Error("Slow-motion export failed."));
      video.onerror = () => reject(new Error("Cannot decode the original recording."));
      video.onended = () => { if (recorder.state !== "inactive") recorder.stop(); };
      visibilityHandler = () => {
        if (document.hidden) reject(new Error("The tab was hidden during slow-motion export."));
      };
      document.addEventListener("visibilitychange", visibilityHandler);
    });
    const draw = () => {
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      frame = requestAnimationFrame(draw);
    };
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    recorder.start(250);
    draw();
    await video.play();
    await finished;
    const result = new Blob(chunks, { type: recorder.mimeType || mimeType });
    if (!result.size) throw new Error("Slow-motion export produced no video.");
    return result;
  } finally {
    if (visibilityHandler) document.removeEventListener("visibilitychange", visibilityHandler);
    if (frame !== null) cancelAnimationFrame(frame);
    if (recorder && recorder.state !== "inactive") recorder.stop();
    inputStream?.getTracks().forEach(track => track.stop());
    outputStream?.getTracks().forEach(track => track.stop());
    video.pause();
    video.removeAttribute("src");
    video.load();
    video.remove();
    URL.revokeObjectURL(url);
  }
}
