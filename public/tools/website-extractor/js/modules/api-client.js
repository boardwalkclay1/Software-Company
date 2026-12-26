const API_BASE = "/api/website-extractor";

async function readError(response) {
  try {
    const data = await response.json();
    return data.error || `Request failed: ${response.status}`;
  } catch {
    return `Request failed: ${response.status}`;
  }
}

export async function captureWebsite(options) {
  const response = await fetch(`${API_BASE}/capture`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(options)
  });

  if (!response.ok) {
    throw new Error(await readError(response));
  }

  const result = await response.json();

  if (!result.downloadId || !Array.isArray(result.files)) {
    throw new Error("The server returned an invalid project.");
  }

  return result;
}

export async function downloadProject(downloadId, filename) {
  if (!downloadId) {
    throw new Error("No project is available for download.");
  }

  const response = await fetch(
    `${API_BASE}/download/${encodeURIComponent(downloadId)}`
  );

  if (!response.ok) {
    throw new Error(await readError(response));
  }

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = filename || "website-project.zip";

  document.body.append(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
