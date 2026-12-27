"use strict";

/*
====================================================
GO TIME SPRITE REGISTRY STUDIO
DRAG AND DROP MODULE

File:
js/modules/drag-drop.js

Requires:
- #spriteUpload
- .upload-zone

Uses the existing spriteUpload change event,
so the main upload function remains unchanged.
====================================================
*/

export function initDragDrop(options = {}) {
  const zone = document.querySelector(
    options.zoneSelector || ".upload-zone"
  );

  const input = document.getElementById(
    options.inputId || "spriteUpload"
  );

  if (!zone || !input) {
    console.warn("Drag-drop elements not found.");
    return;
  }

  if (zone.dataset.dropInitialized === "true") {
    return;
  }

  zone.dataset.dropInitialized = "true";

  const acceptedTypes = [
    "image/png",
    "image/webp"
  ];

  function highlight() {
    zone.classList.add("drag-active");
  }

  function unhighlight() {
    zone.classList.remove("drag-active");
  }

  ["dragenter", "dragover"].forEach(eventName => {
    zone.addEventListener(eventName, event => {
      event.preventDefault();
      event.stopPropagation();
      highlight();
    });
  });

  ["dragleave", "dragend"].forEach(eventName => {
    zone.addEventListener(eventName, event => {
      event.preventDefault();
      event.stopPropagation();

      if (
        eventName === "dragend" ||
        !zone.contains(event.relatedTarget)
      ) {
        unhighlight();
      }
    });
  });

  zone.addEventListener("drop", event => {
    event.preventDefault();
    event.stopPropagation();

    unhighlight();

    const files = Array.from(
      event.dataTransfer?.files || []
    ).filter(file => acceptedTypes.includes(file.type));

    if (!files.length) {
      options.onError?.(
        "Drop PNG or WebP sprite sheets only."
      );
      return;
    }

    /*
      DataTransfer is used to populate the existing
      file input so index.js handles uploads normally.
    */

    const transfer = new DataTransfer();

    files.forEach(file => {
      transfer.items.add(file);
    });

    input.files = transfer.files;

    input.dispatchEvent(
      new Event("change", { bubbles: true })
    );
  });

  return {
    destroy() {
      /*
        Future extension point for cleanup.
        Current listeners remain for page lifetime.
      */
      unhighlight();
    }
  };
}
