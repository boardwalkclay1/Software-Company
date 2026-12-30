/**
 * GO TIME STUDIO - STORAGE
 * Go Time Software
 *
 * IndexedDB storage for editable project data.
 * Original media is not overwritten.
 */

const DB_NAME = "go-time-studio";
const DB_VERSION = 1;
const STORE_NAME = "projects";

export function createStudioStorage() {
  let databasePromise = null;

  function open() {
    if (databasePromise) return databasePromise;

    databasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;

        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, {
            keyPath: "id"
          });
        }
      };

      request.onsuccess = () => {
        resolve(request.result);
      };

      request.onerror = () => {
        databasePromise = null;
        reject(request.error);
      };
    });

    return databasePromise;
  }

  async function transaction(mode, operation) {
    const db = await open();

    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, mode);
      const store = tx.objectStore(STORE_NAME);

      const request = operation(store);

      request.onsuccess = () => {
        resolve(request.result);
      };

      request.onerror = () => {
        reject(request.error);
      };

      tx.onerror = () => {
        reject(tx.error);
      };
    });
  }

  async function saveProject(project) {
    if (!project?.id) {
      throw new Error("Project ID required.");
    }

    const record = {
      ...project,
      updatedAt: new Date().toISOString()
    };

    await transaction(
      "readwrite",
      store => store.put(record)
    );

    return record;
  }

  function loadProject(id) {
    return transaction(
      "readonly",
      store => store.get(id)
    );
  }

  function listProjects() {
    return transaction(
      "readonly",
      store => store.getAll()
    );
  }

  async function deleteProject(id) {
    await transaction(
      "readwrite",
      store => store.delete(id)
    );

    return true;
  }

  async function clearProjects() {
    await transaction(
      "readwrite",
      store => store.clear()
    );

    return true;
  }

  return {
    open,
    saveProject,
    loadProject,
    listProjects,
    deleteProject,
    clearProjects
  };
}
