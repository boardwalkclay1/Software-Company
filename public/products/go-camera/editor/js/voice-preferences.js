import { getSettings, updateSettings } from "../../js/modules/settings.js";

export async function shouldResumeVoice() {
  if (!getSettings().voice.enabled) return false;

  if (navigator.permissions?.query) {
    try {
      const permission = await navigator.permissions.query({ name: "microphone" });
      return permission.state === "granted";
    } catch (error) {
      console.warn("[Go Time Studio] Microphone permission status unavailable:", error);
    }
  }

  try {
    return sessionStorage.getItem("go-camera-media-access") === "granted";
  } catch (error) {
    console.warn("[Go Time Studio] Session storage unavailable:", error);
    return false;
  }
}

export function setVoicePreference(enabled) {
  return updateSettings("voice", { enabled });
}
