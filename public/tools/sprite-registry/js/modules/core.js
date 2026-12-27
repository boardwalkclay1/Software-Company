/*
========================================
CORE INITIALIZATION
========================================
*/

export function initCore() {
  loadSaved();

  refresh.set(() => {
    document.dispatchEvent(
      new CustomEvent("gotime:refresh")
    );
  });

  document.addEventListener("gotime:refresh", () => {
    import("./assets.js").then(module => {
      module.renderAssetList();
      module.renderConfiguration();
    });

    import("./animations.js").then(module => {
      module.renderAnimations();
      module.renderAnimationSelect();
      module.renderTimeline();
    });

    import("./canvas.js").then(module => {
      module.renderCanvas();
    });

    import("./registry-io.js").then(module => {
      module.updateJsonPreview();
    });
  });

  document.dispatchEvent(
    new CustomEvent("gotime:refresh")
  );
}
