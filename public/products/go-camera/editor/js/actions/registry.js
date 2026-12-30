/**
 * GO TIME STUDIO - JSON ACTION REGISTRY
 * Go Time Software
 *
 * Loads action configuration from JSON files.
 * Validates registered action identifiers.
 *
 * Does not execute arbitrary JavaScript from JSON.
 */

const BASE_PATH =
  "/products/go-camera/editor/data/actions/";

async function loadJSON(url) {
  const response = await fetch(url, {
    cache: "no-store"
  });

  if (!response.ok) {
    throw new Error(
      `Could not load action configuration: ${url}`
    );
  }

  return response.json();
}

function validateManifest(manifest) {
  if (
    !manifest ||
    !Array.isArray(manifest.modules)
  ) {
    throw new Error(
      "Invalid Studio action manifest."
    );
  }

  return manifest;
}

function validateActionModule(module) {
  if (
    !module ||
    !Array.isArray(module.actions)
  ) {
    throw new Error(
      "Invalid Studio action module."
    );
  }

  return module;
}

export async function loadStudioActionRegistry() {
  const manifest = validateManifest(
    await loadJSON(
      `${BASE_PATH}manifest.json`
    )
  );

  const actions = new Map();

  for (const entry of manifest.modules) {
    if (!entry.enabled) continue;

    const module = validateActionModule(
      await loadJSON(
        `${BASE_PATH}${entry.file}`
      )
    );

    for (const action of module.actions) {
      if (
        typeof action.id !== "string" ||
        typeof action.handler !== "string"
      ) {
        throw new Error(
          "Invalid Studio action definition."
        );
      }

      if (actions.has(action.id)) {
        throw new Error(
          `Duplicate Studio action: ${action.id}`
        );
      }

      actions.set(action.id, {
        id: action.id,
        handler: action.handler,
        description: action.description || "",
        module: entry.id
      });
    }
  }

  return {
    manifest,
    actions,

    hasAction(id) {
      return actions.has(id);
    },

    getAction(id) {
      return actions.get(id) || null;
    },

    getActions() {
      return [...actions.values()];
    }
  };
}
