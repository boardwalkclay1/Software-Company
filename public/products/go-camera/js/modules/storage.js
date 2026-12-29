/**
 * GO CAMERA - MEDIA STORAGE
 * Go Time Software
 *
 * IndexedDB storage for photos, videos and audio.
 */

const DB_NAME = "go-camera-storage";
const DB_VERSION = 1;
const STORE_NAME = "media";

class GoStorage {
  constructor() {
    this.db = null;
    this.opening = null;
  }

  async open() {
    if (this.db) return this.db;
    if (this.opening) return this.opening;

    this.opening = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;

        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, {
            keyPath: "id"
          });

          store.createIndex("type", "type");
          store.createIndex("createdAt", "createdAt");
          store.createIndex("favorite", "favorite");
        }
      };

      request.onsuccess = () => {
        this.db = request.result;

        this.db.onversionchange = () => {
          this.db.close();
          this.db = null;
        };

        resolve(this.db);
      };

      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(
        new Error("Storage is blocked by another tab.")
      );
    });

    try {
      return await this.opening;
    } finally {
      this.opening = null;
    }
  }

  async request(mode, operation) {
    const db = await this.open();

    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, mode);
      const store = transaction.objectStore(STORE_NAME);

      let result;

      transaction.oncomplete = () => resolve(result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);

      try {
        const request = operation(store);

        request.onsuccess = () => {
          result = request.result;
        };
      } catch (error) {
        transaction.abort();
        reject(error);
      }
    });
  }

  async save(blob, metadata = {}) {
    if (!(blob instanceof Blob) || !blob.size) {
      throw new Error("Cannot save empty media.");
    }

    const id = crypto.randomUUID();

    const item = {
      id,
      blob,
      name: metadata.name || `go-camera-${id}`,
      type: metadata.type || "photo",
      category: metadata.category || "Uncategorized",
      favorite: false,
      createdAt: new Date().toISOString(),
      ...metadata
    };

    await this.request("readwrite", store => store.put(item));

    return item;
  }

  async get(id) {
    return this.request("readonly", store => store.get(id));
  }

  async getAll() {
    const items = await this.request(
      "readonly",
      store => store.getAll()
    );

    return items.sort(
      (a, b) =>
        new Date(b.createdAt || 0) -
        new Date(a.createdAt || 0)
    );
  }

  async update(id, changes = {}) {
    const item = await this.get(id);

    if (!item) {
      throw new Error("Media not found.");
    }

    const updated = {
      ...item,
      ...changes,
      id,
      blob: item.blob
    };

    await this.request(
      "readwrite",
      store => store.put(updated)
    );

    return updated;
  }

  async delete(id) {
    await this.request(
      "readwrite",
      store => store.delete(id)
    );

    return true;
  }

  async getUsage() {
    const items = await this.getAll();

    return {
      count: items.length,
      bytes: items.reduce(
        (total, item) => total + (item.blob?.size || 0),
        0
      )
    };
  }
}

export const goStorage = new GoStorage();
