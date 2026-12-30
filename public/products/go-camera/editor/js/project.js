/**
 * GO TIME STUDIO - PROJECT MANAGER
 * Go Time Software
 *
 * Creates and manages editable projects.
 * Coordinates storage and project metadata.
 */

export function createProjectManager({
  storage,
  onChange = null
} = {}) {
  if (!storage) {
    throw new Error("Project storage required.");
  }

  let currentProject = null;

  function notify() {
    onChange?.(getCurrentProject());
  }

  function getCurrentProject() {
    return currentProject
      ? structuredClone(currentProject)
      : null;
  }

  function createProject({
    name = "Untitled Project",
    mediaType = "photo"
  } = {}) {
    if (!["photo", "video"].includes(mediaType)) {
      throw new Error("Invalid project media type.");
    }

    currentProject = {
      id: crypto.randomUUID(),
      name,
      mediaType,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      layers: [],
      clips: [],
      tracks: [],
      captions: [],
      keyframes: [],
      settings: {}
    };

    notify();
    return getCurrentProject();
  }

  function updateProject(changes = {}) {
    if (!currentProject) {
      throw new Error("No active project.");
    }

    const protectedFields = [
      "id",
      "createdAt"
    ];

    const safeChanges = { ...changes };

    for (const field of protectedFields) {
      delete safeChanges[field];
    }

    currentProject = {
      ...currentProject,
      ...safeChanges,
      updatedAt: new Date().toISOString()
    };

    notify();
    return getCurrentProject();
  }

  async function save() {
    if (!currentProject) {
      throw new Error("No active project.");
    }

    return storage.saveProject(
      getCurrentProject()
    );
  }

  async function load(id) {
    const project = await storage.loadProject(id);

    if (!project) {
      throw new Error("Project not found.");
    }

    currentProject = project;
    notify();

    return getCurrentProject();
  }

  async function remove(id) {
    await storage.deleteProject(id);

    if (currentProject?.id === id) {
      currentProject = null;
      notify();
    }

    return true;
  }

  function exportProject() {
    if (!currentProject) {
      throw new Error("No active project.");
    }

    return JSON.stringify(
      currentProject,
      null,
      2
    );
  }

  function importProject(json) {
    const project = JSON.parse(json);

    if (
      !project ||
      typeof project !== "object" ||
      !project.id ||
      !["photo", "video"].includes(project.mediaType)
    ) {
      throw new Error("Invalid Studio project.");
    }

    currentProject = structuredClone(project);
    notify();

    return getCurrentProject();
  }

  return {
    createProject,
    updateProject,
    getCurrentProject,
    save,
    load,
    remove,
    exportProject,
    importProject
  };
}
