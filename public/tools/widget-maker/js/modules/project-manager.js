/*
 * GO TIME WIDGET MAKER
 * Project Manager
 *
 * Features:
 * - Save editable project JSON
 * - Import saved project
 * - Validate project structure
 * - Restore hotspots and image
 * - Safe filenames
 * - Project version tracking
 */

const PROJECT_VERSION = 1;

export function createProject(state) {
  return {
    version: PROJECT_VERSION,
    type: "go-time-widget-project",
    name: state.name || "My Interactive Widget",
    image: state.image || null,
    hotspots: Array.isArray(state.hotspots)
      ? state.hotspots.map(hotspot => ({ ...hotspot }))
      : [],
    settings: {
      backgroundColor: state.backgroundColor || "transparent",
      responsive: true
    }
  };
}

export function downloadProject(project) {
  const validation = validateProject(project);

  if (!validation.valid) {
    throw new Error(validation.errors.join("\n"));
  }

  const json = JSON.stringify(project, null, 2);

  const blob = new Blob(
    [json],
    { type: "application/json;charset=utf-8" }
  );

  downloadBlob(
    blob,
    safeFilename(project.name) + "-project.json"
  );
}

export async function importProject(file) {
  if (!file) {
    throw new Error("Select a project JSON file.");
  }

  if (!file.name.toLowerCase().endsWith(".json")) {
    throw new Error("Only JSON project files are supported.");
  }

  if (file.size > 30 * 1024 * 1024) {
    throw new Error("Project file exceeds 30 MB.");
  }

  const text = await file.text();

  let project;

  try {
    project = JSON.parse(text);
  } catch {
    throw new Error("Invalid JSON project file.");
  }

  const validation = validateProject(project);

  if (!validation.valid) {
    throw new Error(validation.errors.join("\n"));
  }

  return {
    version: project.version,
    name: project.name,
    image: project.image,
    hotspots: project.hotspots.map(
      hotspot => ({ ...hotspot })
    ),
    settings: {
      backgroundColor:
        project.settings?.backgroundColor || "transparent",
      responsive: true
    }
  };
}

export function validateProject(project) {
  const errors = [];

  if (!project || typeof project !== "object") {
    return {
      valid: false,
      errors: ["Invalid project structure."]
    };
  }

  if (
    project.type &&
    project.type !== "go-time-widget-project"
  ) {
    errors.push("This is not a Go Time Widget project.");
  }

  if (project.version !== PROJECT_VERSION) {
    errors.push("Unsupported project version.");
  }

  if (
    typeof project.name !== "string" ||
    !project.name.trim()
  ) {
    errors.push("Project name is missing.");
  }

  if (
    typeof project.image !== "string" ||
    !project.image.startsWith("data:image/")
  ) {
    errors.push("Project image is missing or invalid.");
  }

  if (!Array.isArray(project.hotspots)) {
    errors.push("Project hotspots are invalid.");
  } else {
    for (const hotspot of project.hotspots) {
      if (
        typeof hotspot.id !== "number" ||
        typeof hotspot.x !== "number" ||
        typeof hotspot.y !== "number" ||
        typeof hotspot.width !== "number" ||
        typeof hotspot.height !== "number"
      ) {
        errors.push("A hotspot contains invalid geometry.");
        break;
      }

      if (
        hotspot.x < 0 ||
        hotspot.y < 0 ||
        hotspot.width <= 0 ||
        hotspot.height <= 0 ||
        hotspot.x + hotspot.width > 100 ||
        hotspot.y + hotspot.height > 100
      ) {
        errors.push("A hotspot is outside the image.");
        break;
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

export function safeFilename(value) {
  return String(value || "widget")
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "widget";
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");

  anchor.href = url;
  anchor.download = filename;

  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();

  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
