
const STORAGE_KEY = "gotime-font-maker-collection-v1";
const FAVORITES_KEY = "gotime-font-maker-favorites-v1";

function readJSON(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return Array.isArray(value) ? value : fallback;
  } catch {
    return fallback;
  }
}

export function loadCollection() {
  return readJSON(STORAGE_KEY, []);
}

export function saveCollection(items) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    return true;
  } catch {
    return false;
  }
}

export function loadFavorites() {
  return readJSON(FAVORITES_KEY, []);
}

export function saveFavorites(ids) {
  try {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(ids));
    return true;
  } catch {
    return false;
  }
}
