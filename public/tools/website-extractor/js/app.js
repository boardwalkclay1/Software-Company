import {
  captureWebsite,
  downloadProject
} from "./modules/api-client.js";

import {
  normalizeProjectName,
  categorizeFiles,
  renderFileList,
  renderFolderTree,
  generateFileReport
} from "./modules/file-manager.js";

const $ = id => document.getElementById(id);

const state = {
  project: null,
  files: [],
  busy: false
};

function setStatus(message, label = "Ready") {
  $("statusText").textContent = message;
  $("scanStatus").textContent = label;
}

function updateButtons() {
  $("extractBtn").disabled = state.busy;
  $("resetBtn").disabled = state.busy;
  $("downloadZipBtn").disabled = !state.project || state.busy;
  $("downloadReportBtn").disabled = !state.files.length || state.busy;

  $("extractBtnText").textContent = state.busy
    ? "Extracting..."
    : "Extract Website";
}

function getOptions() {
  return {
    url: $("websiteUrl").value.trim(),
    projectName: normalizeProjectName($("projectName").value),
    authorized: $("authorized").checked,
    repairPaths: $("repairPaths").checked,

    include: {
      html: $("includeHTML").checked,
      css: $("includeCSS").checked,
      js: $("includeJS").checked,
      images: $("includeImages").checked,
      fonts: $("includeFonts").checked
    }
  };
}

function renderStats() {
  const counts = categorizeFiles(state.files);

  $("totalFiles").textContent = state.files.length;
  $("htmlCount").textContent = counts.html;
  $("cssCount").textContent = counts.css;
  $("jsCount").textContent = counts.js;
  $("assetCount").textContent =
    counts.image + counts.font + counts.other;

  $("fileCountLabel").textContent =
    `${state.files.length} files`;
}

function renderProject() {
  if (!state.project) return;

  $("emptyState").hidden = true;
  $("resultsPanel").hidden = false;

  $("currentProject").textContent = state.project.name;
  $("projectDescription").textContent =
    `Source: ${state.project.url}`;

  $("projectStatus").textContent =
    `${state.files.length} files collected`;

  renderStats();

  renderFileList(
    $("fileList"),
    state.files,
    $("fileSearch").value,
    $("fileTypeFilter").value
  );

  renderFolderTree($("folderTree"), state.files);
  updateButtons();
}

async function startExtraction(event) {
  event.preventDefault();

  if (state.busy) return;

  const options = getOptions();

  if (!options.authorized) {
    setStatus("Please confirm website ownership or permission.", "Error");
    return;
  }

  state.busy = true;
  updateButtons();
  setStatus("Connecting to website extractor...", "Working");

  try {
    const result = await captureWebsite(options);

    state.project = {
      name: result.projectName || options.projectName,
      url: options.url,
      downloadId: result.downloadId
    };

    state.files = Array.isArray(result.files)
      ? result.files
      : [];

    renderProject();

    setStatus(
      `Extraction completed. ${state.files.length} files collected.`,
      "Complete"
    );
  } catch (error) {
    setStatus(`Extraction failed: ${error.message}`, "Error");
  } finally {
    state.busy = false;
    updateButtons();
  }
}

async function downloadZIP() {
  if (!state.project || state.busy) return;

  try {
    setStatus("Preparing project ZIP...", "Downloading");

    await downloadProject(
      state.project.downloadId,
      `${state.project.name}.zip`
    );

    setStatus("Project ZIP downloaded.", "Complete");
  } catch (error) {
    setStatus(`Download failed: ${error.message}`, "Error");
  }
}

function downloadReport() {
  if (!state.files.length) return;

  const report = generateFileReport(
    state.project,
    state.files
  );

  const blob = new Blob([report], {
    type: "text/plain;charset=utf-8"
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = `${state.project.name}-report.txt`;
  link.click();

  URL.revokeObjectURL(url);
}

function resetStudio() {
  if (state.busy) return;

  state.project = null;
  state.files = [];

  $("extractForm").reset();
  $("fileSearch").value = "";
  $("fileTypeFilter").value = "all";

  $("emptyState").hidden = false;
  $("resultsPanel").hidden = true;

  $("currentProject").textContent = "No project";
  $("projectDescription").textContent =
    "Your extracted website will appear here.";

  $("projectStatus").textContent = "No project loaded";

  $("folderTree").replaceChildren();

  const empty = document.createElement("p");
  empty.className = "muted";
  empty.textContent = "No folders generated yet.";
  $("folderTree").append(empty);

  setStatus("Ready to extract a website", "Ready");
  updateButtons();
}

$("extractForm").addEventListener("submit", startExtraction);
$("resetBtn").addEventListener("click", resetStudio);
$("downloadZipBtn").addEventListener("click", downloadZIP);
$("downloadReportBtn").addEventListener("click", downloadReport);

$("fileSearch").addEventListener("input", () => {
  if (state.project) renderProject();
});

$("fileTypeFilter").addEventListener("change", () => {
  if (state.project) renderProject();
});

updateButtons();
