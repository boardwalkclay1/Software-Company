/**
 * Go Camera - Media Categories
 * User-defined categories for photos and videos.
 */

const STORAGE_KEY = "go-camera-categories";

export const DEFAULT_CATEGORIES = [
  "Uncategorized",
  "Personal",
  "Family",
  "Work",
  "Travel",
  "Nature",
  "Other"
];

export function getCategories() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));

    if (Array.isArray(saved)) {
      return saved;
    }
  } catch (error) {
    console.warn("Could not load categories:", error);
  }

  return [...DEFAULT_CATEGORIES];
}

export function saveCategories(categories) {
  if (!Array.isArray(categories)) {
    throw new Error("Categories must be an array.");
  }

  const clean = [
    ...new Set(
      categories
        .map(category => String(category).trim())
        .filter(Boolean)
    )
  ];

  if (!clean.includes("Uncategorized")) {
    clean.unshift("Uncategorized");
  }

  localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  return clean;
}

export function addCategory(name) {
  const category = String(name).trim();

  if (!category) {
    throw new Error("Category name cannot be empty.");
  }

  const categories = getCategories();

  if (
    categories.some(
      item => item.toLowerCase() === category.toLowerCase()
    )
  ) {
    throw new Error("Category already exists.");
  }

  categories.push(category);
  return saveCategories(categories);
}

export function renameCategory(oldName, newName) {
  const categories = getCategories();

  if (oldName === "Uncategorized") {
    throw new Error("The default category cannot be renamed.");
  }

  const index = categories.indexOf(oldName);
  if (index === -1) throw new Error("Category not found.");

  const replacement = String(newName).trim();
  if (!replacement) throw new Error("Enter a new category name.");

  if (categories.some(
    item => item !== oldName &&
    item.toLowerCase() === replacement.toLowerCase()
  )) {
    throw new Error("Category already exists.");
  }

  categories[index] = replacement;
  return saveCategories(categories);
}

export function deleteCategory(name) {
  if (name === "Uncategorized") {
    throw new Error("The default category cannot be deleted.");
  }

  return saveCategories(
    getCategories().filter(category => category !== name)
  );
}

export function resetCategories() {
  localStorage.removeItem(STORAGE_KEY);
  return [...DEFAULT_CATEGORIES];
}
