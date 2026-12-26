/*
 * Vinyl Layer Studio
 * Export Preview Window
 */

import { downloadZIP } from "./zip-exporter.js";

let currentOverlay = null;
let currentURL = null;

function closePreview() {
  if (currentURL) {
    URL.revokeObjectURL(currentURL);
    currentURL = null;
  }

  if (currentOverlay) {
    currentOverlay.remove();
    currentOverlay = null;
  }
}

export function showExportPreview(files, options = {}) {
  closePreview();

  if (!files.length) {
    throw new Error("Nothing available to preview.");
  }

  const overlay = document.createElement("div");
  currentOverlay = overlay;

  Object.assign(overlay.style, {
    position: "fixed",
    inset: "0",
    zIndex: "99999",
    background: "rgba(0,0,0,.88)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "15px"
  });

  const modal = document.createElement("div");

  Object.assign(modal.style, {
    width: "100%",
    maxWidth: "1050px",
    maxHeight: "95vh",
    overflow: "auto",
    background: "#171c27",
    color: "#fff",
    border: "1px solid #394253",
    borderRadius: "14px",
    padding: "20px",
    fontFamily: "Arial, sans-serif"
  });

  const heading = document.createElement("h2");
  heading.textContent = "SVG Cutting Preview";

  const description = document.createElement("p");
  description.textContent =
    "Inspect the design and individual layers before downloading.";
  description.style.color = "#aab5c5";

  const selector = document.createElement("select");

  Object.assign(selector.style, {
    width: "100%",
    padding: "12px",
    marginBottom: "15px",
    background: "#242c3b",
    color: "#fff",
    border: "1px solid #4b5668",
    borderRadius: "8px"
  });

  files.forEach((file, index) => {
    const option = document.createElement("option");
    option.value = index;
    option.textContent = file.name;
    selector.appendChild(option);
  });

  const previewArea = document.createElement("div");

  Object.assign(previewArea.style, {
    minHeight: "350px",
    maxHeight: "55vh",
    overflow: "auto",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: "#e5e5e5",
    borderRadius: "10px",
    padding: "20px"
  });

  const image = document.createElement("img");

  Object.assign(image.style, {
    maxWidth: "100%",
    maxHeight: "50vh",
    objectFit: "contain"
  });

  image.alt = "SVG cutting design preview";
  previewArea.appendChild(image);

  const details = document.createElement("p");
  details.style.fontSize = "12px";
  details.style.color = "#aab5c5";

  function updatePreview() {
    if (currentURL) URL.revokeObjectURL(currentURL);

    const file = files[Number(selector.value)];

    currentURL = URL.createObjectURL(
      new Blob(
        [file.content],
        { type: "image/svg+xml;charset=utf-8" }
      )
    );

    image.src = currentURL;
    details.textContent = `Previewing: ${file.name}`;
  }

  selector.addEventListener("change", updatePreview);

  const actions = document.createElement("div");

  Object.assign(actions.style, {
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    gap: "10px",
    marginTop: "20px"
  });

  function makeButton(label, primary = false) {
    const button = document.createElement("button");

    button.textContent = label;

    Object.assign(button.style, {
      padding: "12px 17px",
      borderRadius: "8px",
      cursor: "pointer",
      fontWeight: "bold",
      border: "1px solid #495366",
      background: primary ? "#ffbf32" : "#283142",
      color: primary ? "#111" : "#fff"
    });

    return button;
  }

  const cancel = makeButton("Cancel");
  const download = makeButton(
    options.zip ? "Download ZIP" : "Download SVG",
    true
  );

  cancel.addEventListener("click", closePreview);

  download.addEventListener("click", () => {
    if (options.zip) {
      downloadZIP(files, "vinyl-layer-studio-all-layers.zip");
    } else {
      const file = files[Number(selector.value)];
      const url = URL.createObjectURL(
        new Blob(
          [file.content],
          { type: "image/svg+xml;charset=utf-8" }
        )
      );

      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = file.name;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();

      setTimeout(() => URL.revokeObjectURL(url), 30000);
    }

    closePreview();
  });

  actions.append(cancel, download);

  modal.append(
    heading,
    description,
    selector,
    previewArea,
    details,
    actions
  );

  overlay.appendChild(modal);
  document.body.appendChild(overlay);

  overlay.addEventListener("click", event => {
    if (event.target === overlay) closePreview();
  });

  updatePreview();
}
