export async function enterFullscreen() {
  if (document.fullscreenElement) return;
  if (!document.documentElement.requestFullscreen) {
    throw new Error("Fullscreen is not supported by this browser.");
  }
  try {
    await document.documentElement.requestFullscreen();
  } catch (error) {
    if (error.name === "TypeError" || error.name === "NotAllowedError") {
      throw new Error("The browser requires a tap to enter fullscreen. Use the Fullscreen button.");
    }
    throw error;
  }
}

export async function exitFullscreen() {
  if (document.fullscreenElement) await document.exitFullscreen();
}

export async function toggleFullscreen() {
  if (document.fullscreenElement) await exitFullscreen();
  else await enterFullscreen();
}
