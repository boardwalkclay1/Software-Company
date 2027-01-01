import test from "node:test";
import assert from "node:assert/strict";
import { VOICE_LANGUAGES, localizedCommands, matchLocalizedCommand } from "../../js/modules/languages.js";
import { GoVoice } from "../../js/modules/voice.js";

test("the 30 languages expose core commands for their relevant app", () => {
  assert.equal(VOICE_LANGUAGES.length, 30);
  assert.equal(new Set(VOICE_LANGUAGES.map(language => language.code)).size, 30);
  for (const language of VOICE_LANGUAGES.filter(language => language.code !== "en-US")) {
    for (const scope of ["camera", "studio"]) {
      for (const command of localizedCommands(language.code, scope)) {
        assert.equal(matchLocalizedCommand(command.phrases[0], language.code, scope).action, command.action);
      }
    }
  }
  assert.equal(matchLocalizedCommand("拍照。", "zh-CN", "camera").action, "takePhoto");
  assert.equal(matchLocalizedCommand("abrir galería", "es-ES", "studio").action, "openStudioGallery");
});

test("camera dispatches localized commands but not during deletion confirmation", async () => {
  globalThis.window = {};
  const received = [];
  try {
    const voice = new GoVoice({ language: "es-ES", onCommand: command => received.push(command.action) });
    voice.enabled = true;
    assert.equal(await voice.processTranscript("tomar una foto"), true);
    voice.setConfirmationPending(true);
    assert.equal(await voice.processTranscript("abrir galería"), false);
    assert.deepEqual(received, ["takePhoto"]);
  } finally {
    delete globalThis.window;
  }
});
