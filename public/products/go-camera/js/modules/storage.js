/**
 * GO CAMERA - LOCAL MEDIA STORAGE
 * Go Time Software
 *
 * IndexedDB storage for photos, videos,
 * voice notes and their metadata.
 */

const DB_NAME = "go-camera-library";
const DB_VERSION = 1;
const STORE_NAME = "media";

const MEDIA_TYPES = ["photo", "video", "audio"];

export class GoStorage {
  constructor() {
    this.database = null;
    this.opening = null;
  }

  async open() {
    if (this.database) return this.database;
    if (this.opening) return this.opening;

    this.opening = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;

        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, {
            keyPath: "id"
          });

          store.createIndex("createdAt", "createdAt");
          store.createIndex("type", "type");
          store.createIndex("category", "category");
        }
      };

      request.onsuccess = () => {
        this.database = request.result;

        this.database.onversionchange = () => {
          this.database.close();
          this.database = null;
        };

        resolve(this.database);
      };

      request.onerror = () => {
        reject(request.error);
      };

      request.onblocked = () => {
        console.warn(
          "[Go Camera] Database opening is blocked."
        );
      };
    });

    try {
      return await this.opening;
    } finally {
      this.opening = null;
    }
  }

  detectType(blob, requestedType) {
    if (MEDIA_TYPES.includes(requestedType)) {
      return requestedType;
    }

    if (blob.type.startsWith("video/")) {
      return "video";
    }

    if (blob.type.startsWith("audio/")) {
      return "audio";
    }

    if (blob.type.startsWith("image/")) {
      return "photo";
    }

    throw new Error(
      "Unsupported media type. Expected photo, video or audio."
    );
  }

  async save(blob, metadata = {}) {
    if (!(blob instanceof Blob)) {
      throw new Error("A valid media file is required.");
    }

    const type = this.detectType(blob, metadata.type);
    const db = await this.open();

    const item = {
      id: crypto.randomUUID(),
      blob,
      type,
      name: metadata.name || `go-camera-${type}-${Date.now()}`,
      createdAt: metadata.createdAt ||
        new Date().toISOString(),
      category: metadata.category ||
        (type === "audio" ? "Voice Notes" : "Uncategorized"),
      favorite: Boolean(metadata.favorite),
      tags: Array.isArray(metadata.tags)
        ? metadata.tags
        : [],
      location: metadata.location ?? null,
      notes: metadata.notes || "",
      size: blob.size
    };

    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");

      tx.objectStore(STORE_NAME).put(item);

      tx.oncomplete = () => resolve(item);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(
        tx.error || new Error("Media save aborted.")
      );
    });
  }

  async getAll() {
    const db = await this.open();

    return new Promise((resolve, reject) => {
      const request = db
        .transaction(STORE_NAME, "readonly")
        .objectStore(STORE_NAME)
        .getAll();

      request.onsuccess = () => {
        resolve(
          request.result.sort(
            (a, b) =>
              new Date(b.createdAt) - new Date(a.createdAt)
          )
        );
      };

      request.onerror = () => reject(request.error);
    });
  }

  async get(id) {
    const db = await this.open();

    return new Promise((resolve, reject) => {
      const request = db
        .transaction(STORE_NAME, "readonly")
        .objectStore(STORE_NAME)
        .get(id);

      request.onsuccess = () => {
        resolve(request.result || null);
      };

      request.onerror = () => reject(request.error);
    });
  }

  async update(id, changes = {}) {
    const item = await this.get(id);

    if (!item) {
      throw new Error("Media not found.");
    }

    const {
      id: ignoredId,
      blob: ignoredBlob,
      ...allowedChanges
    } = changes;

    const updated = {
      ...item,
      ...allowedChanges,
      id: item.id,
      blob: item.blob,
      type: item.type,
      size: item.size
    };

    const db = await this.open();

    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");

      tx.objectStore(STORE_NAME).put(updated);

      tx.oncomplete = () => resolve(updated);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(
        tx.error || new Error("Media update aborted.")
      );
    });
  }

  async delete(id) {
    const db = await this.open();

    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");

      tx.objectStore(STORE_NAME).delete(id);

      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(
        tx.error || new Error("Media deletion aborted.")
      );
    });
  }

  async getUsage() {
    const items = await this.getAll();

    return {
      count: items.length,
      bytes: items.reduce(
        (total, item) => total + (item.size || 0),
        0
      )
    };
  }
}

export const goStorage = new GoStorage();
