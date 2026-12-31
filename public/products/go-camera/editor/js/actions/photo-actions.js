export function createPhotoActions({ editor, tools } = {}) {
  return {
    cropPhoto: () => {
      throw new Error("Photo cropping is not connected yet.");
    },
    rotatePhoto: command => editor.rotatePhoto(command.direction),
    setBrightness: command => editor.setAdjustment("brightness", command.value),
    setContrast: command => editor.setAdjustment("contrast", command.value),
    setSaturation: command => editor.setAdjustment("saturation", command.value),
    resetAdjustments: () => editor.resetAdjustments()
  };
}
