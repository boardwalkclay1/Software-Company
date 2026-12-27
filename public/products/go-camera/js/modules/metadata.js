/**
 * Go Camera - Metadata
 * Optional date, time, location, categories and tags.
 */

export const metadataDefaults = {
  saveDate: true,
  saveTime: true,
  saveLocation: false,
  category: "Uncategorized",
  tags: [],
  notes: ""
};

export function getCaptureDate() {
  const now = new Date();

  return {
    timestamp: now.toISOString(),
    date: now.toLocaleDateString(),
    time: now.toLocaleTimeString()
  };
}

export async function getLocation() {
  if (!navigator.geolocation) {
    throw new Error("Geolocation is unavailable.");
  }

  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      position => {
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy
        });
      },
      error => reject(error),
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0
      }
    );
  });
}

export async function createMetadata(options = {}) {
  const settings = {
    ...metadataDefaults,
    ...options
  };

  const captured = getCaptureDate();

  const metadata = {
    date: settings.saveDate ? captured.date : null,
    time: settings.saveTime ? captured.time : null,
    timestamp: captured.timestamp,
    category: settings.category,
    tags: [...settings.tags],
    notes: settings.notes,
    location: null
  };

  if (settings.saveLocation) {
    try {
      metadata.location = await getLocation();
    } catch (error) {
      console.warn("Location not saved:", error.message);
    }
  }

  return metadata;
}

export function formatLocation(location) {
  if (!location) return "Location not recorded";

  return `${location.latitude.toFixed(5)}, ${location.longitude.toFixed(5)}`;
}

export function formatFileSize(bytes) {
  if (!bytes) return "0 B";

  const units = ["B", "KB", "MB", "GB"];
  const index = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1
  );

  return `${(bytes / Math.pow(1024, index)).toFixed(1)} ${units[index]}`;
}
