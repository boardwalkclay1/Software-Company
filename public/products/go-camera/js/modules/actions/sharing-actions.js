/**
 * GO CAMERA - SHARING ACTIONS
 * Go Time Software
 */

import { GoSharing } from "../sharing.js";
import { goStorage } from "../storage.js";

export function createSharingActions(context) {
  const {
    getSelectedMediaId,
    getSelectedMediaIds,
    message
  } = context;

  function selectedId() {
    const id = getSelectedMediaId();

    if (!id) {
      throw new Error("Select media before sharing.");
    }

    return id;
  }

  return {
    async shareSelected() {
      await GoSharing.share(selectedId());
      message("Share action completed");
    },

    async shareLatestPhoto() {
      const items = await goStorage.getAll();
      const photo = items.find(item => item.type === "photo");

      if (!photo) {
        throw new Error("No photos available.");
      }

      await GoSharing.share(photo.id);
    },

    async shareSelectedGroup() {
      const ids = getSelectedMediaIds();

      if (!ids.length) {
        throw new Error("Select multiple media items first.");
      }

      await GoSharing.shareMultiple(ids);
    },

    async downloadSelected() {
      const item = await goStorage.get(selectedId());

      if (!item) throw new Error("Media not found.");

      GoSharing.download(item);
      message("Download requested");
    },

    async shareWithoutLocation() {
      // Existing sharing module does not attach
      // database location fields to the share payload.
      await GoSharing.share(selectedId());
    },

    async shareWithLocation() {
      throw new Error(
        "Sharing location details requires an additional export feature."
      );
    },

    async copySelected() {
      const item = await goStorage.get(selectedId());

      if (!item || item.type !== "photo") {
        throw new Error("Select a photo to copy.");
      }

      if (!navigator.clipboard?.write || !window.ClipboardItem) {
        throw new Error("Image clipboard is unavailable.");
      }

      const image = await createImageBitmap(item.blob);
      const canvas = document.createElement("canvas");

      canvas.width = image.width;
      canvas.height = image.height;

      canvas.getContext("2d").drawImage(image, 0, 0);
      image.close();

      const png = await new Promise((resolve, reject) => {
        canvas.toBlob(
          blob => blob ? resolve(blob) : reject(
            new Error("Image conversion failed.")
          ),
          "image/png"
        );
      });

      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": png })
      ]);

      message("Photo copied");
    },

    async cancelSharing() {
      // Native share sheets are controlled by the OS.
      message("Close the device share menu to cancel.");
    }
  };
}
