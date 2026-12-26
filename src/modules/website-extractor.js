import { zipSync, strToU8 } from "fflate";

const API = "/api/website-extractor";

const MAX_FILES = 40;
const MAX_FILE_BYTES = 1_000_000;
const MAX_TOTAL_BYTES = 8_000_000;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store"
    }
  });
}

function validateURL(value, env, rootHost = null) {
  const url = new URL(value);

  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    (url.port && url.port !== "443")
  ) {
    throw new Error("Only standard HTTPS URLs are allowed.");
  }

  const host = url.hostname.toLowerCase();

  const approved = (env.ALLOWED_HOSTS || "")
    .split(",")
    .map(value => value.trim().toLowerCase())
    .filter(Boolean);

  if (!approved.includes(host)) {
    throw new Error("Domain is not approved for extraction.");
  }

  if (rootHost && host !== rootHost) {
    throw new Error("External domains are not included.");
  }

  if (
    !host.includes(".") ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.startsWith("[") ||
    /^[0-9.]+$/.test(host)
  ) {
    throw new Error("Invalid website hostname.");
  }

  url.hash = "";

  return url;
}

function normalizeName(value) {
  return String(value || "website-project")
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "website-project";
}

function fileType(contentType, pathname) {
  const type = contentType.toLowerCase();
  const path = pathname.toLowerCase();

  if (type.includes("html") || /\.html?$/.test(path)) {
    return "html";
  }

  if (type.includes("css") || path.endsWith(".css")) {
    return "css";
  }

  if (type.includes("javascript") || /\.m?js$/.test(path)) {
    return "js";
  }

  if (type.startsWith("image/")) {
    return "image";
  }

  if (
    type.startsWith("font/") ||
    /\.(woff2?|ttf|otf)$/.test(path)
  ) {
    return "font";
  }

  return "other";
}

function included(type, options) {
  const flags = options.include || {};

  const enabled = {
    html: flags.html !== false,
    css: flags.css !== false,
    js: flags.js !== false,
    image: flags.images !== false,
    font: flags.fonts !== false
  };

  return enabled[type] === true;
}

function safePath(url, type) {
  const raw = url.pathname
    .split("/")
    .filter(Boolean)
    .pop() || "index.html";

  let filename;

  try {
    filename = decodeURIComponent(raw);
  } catch {
    filename = raw;
  }

  filename = filename
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(0, 90);

  if (!/\.[a-z0-9]+$/i.test(filename)) {
    const extensions = {
      html: ".html",
      css: ".css",
      js: ".js",
      image: ".png",
      font: ".woff2",
      other: ".bin"
    };

    filename += extensions[type];
  }

  const folders = {
    html: "",
    css: "css/",
    js: "js/",
    image: "assets/images/",
    font: "assets/fonts/",
    other: "assets/other/"
  };

  return folders[type] + filename;
}

function discoverLinks(html, base, env, rootHost) {
  const links = [];

  const tagRegex =
    /<(?:script|img|link|source)\b[^>]*>/gi;

  const attributeRegex =
    /\b(?:src|href)\s*=\s*(?:"([^"]*)"|'([^']*)')/i;

  for (const match of html.matchAll(tagRegex)) {
    const attribute = match[0].match(attributeRegex);

    if (!attribute) continue;

    const value = attribute[1] || attribute[2];

    if (
      !value ||
      value.startsWith("data:") ||
      value.startsWith("#") ||
      value.startsWith("javascript:")
    ) {
      continue;
    }

    try {
      const target = validateURL(
        new URL(value, base).href,
        env,
        rootHost
      );

      links.push(target.href);
    } catch {
      // Skip unsupported or external resources.
    }
  }

  return [...new Set(links)];
}

async function fetchLimited(url) {
  const response = await fetch(url, {
    method: "GET",
    redirect: "manual",
    signal: AbortSignal.timeout(8000)
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  const contentType =
    response.headers.get("content-type") || "";

  const declaredSize = Number(
    response.headers.get("content-length") || 0
  );

  if (declaredSize > MAX_FILE_BYTES) {
    throw new Error("Resource exceeds file size limit.");
  }

  if (!response.body) {
    throw new Error("Resource has no readable body.");
  }

  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (done) break;

      size += value.byteLength;

      if (size > MAX_FILE_BYTES) {
        await reader.cancel();
        throw new Error("Resource exceeds file size limit.");
      }

      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const data = new Uint8Array(size);
  let offset = 0;

  for (const chunk of chunks) {
    data.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return { data, contentType };
}

async function captureWebsite(options, env) {
  const start = validateURL(options.url, env);
  const rootHost = start.hostname;

  const projectName = normalizeName(
    options.projectName
  );

  const projectId = crypto.randomUUID();

  await env.DB.prepare(`
    INSERT INTO extractor_projects
      (id, project_name, source_url, source_host, status)
    VALUES (?, ?, ?, ?, 'processing')
  `).bind(
    projectId,
    projectName,
    start.href,
    rootHost
  ).run();

  const pending = [start.href];
  const visited = new Set();

  const files = [];
  const archive = {};
  const errors = [];

  let totalBytes = 0;

  try {
    while (pending.length && visited.size < MAX_FILES) {
      const address = pending.shift();

      if (visited.has(address)) continue;
      visited.add(address);

      try {
        const url = validateURL(
          address,
          env,
          rootHost
        );

        const { data, contentType } =
          await fetchLimited(url.href);

        const type = fileType(
          contentType,
          url.pathname
        );

        if (type === "html") {
          const html = new TextDecoder().decode(data);

          const links = discoverLinks(
            html,
            url.href,
            env,
            rootHost
          );

          for (const link of links) {
            if (
              !visited.has(link) &&
              !pending.includes(link)
            ) {
              pending.push(link);
            }
          }
        }

        if (!included(type, options)) continue;

        if (
          totalBytes + data.byteLength >
          MAX_TOTAL_BYTES
        ) {
          errors.push("Total archive size limit reached.");
          break;
        }

        let path = safePath(url, type);

        if (archive[`${projectName}/${path}`]) {
          path =
            `${files.length}-` +
            path.replaceAll("/", "_");
        }

        archive[`${projectName}/${path}`] = data;
        totalBytes += data.byteLength;

        const record = {
          name: path.split("/").pop(),
          path,
          type,
          size: data.byteLength,
          sourceUrl: url.href
        };

        files.push(record);

        await env.DB.prepare(`
          INSERT INTO extractor_files
            (
              project_id,
              name,
              path,
              source_url,
              file_type,
              size_bytes
            )
          VALUES (?, ?, ?, ?, ?, ?)
        `).bind(
          projectId,
          record.name,
          record.path,
          record.sourceUrl,
          record.type,
          record.size
        ).run();

      } catch (error) {
        errors.push(`${address}: ${error.message}`);
      }
    }

    if (!files.length) {
      throw new Error(
        "No accessible website files were collected."
      );
    }

    archive[`${projectName}/IMPORT-REPORT.txt`] =
      strToU8([
        "GO TIME WEBSITE EXTRACTOR",
        `Source: ${start.href}`,
        `Project: ${projectName}`,
        `Files: ${files.length}`,
        "",
        "Failed resources:",
        ...errors
      ].join("\n"));

    const zip = zipSync(archive, {
      level: 4
    });

    const r2Key =
      `website-extractor/${projectId}.zip`;

    await env.ARCHIVES.put(r2Key, zip, {
      httpMetadata: {
        contentType: "application/zip"
      }
    });

    await env.DB.prepare(`
      UPDATE extractor_projects
      SET
        status = 'completed',
        file_count = ?,
        total_bytes = ?,
        r2_key = ?,
        completed_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).bind(
      files.length,
      totalBytes,
      r2Key,
      projectId
    ).run();

    return {
      projectName,
      downloadId: projectId,
      files,
      warnings: errors
    };

  } catch (error) {
    await env.DB.prepare(`
      UPDATE extractor_projects
      SET status = 'failed',
          error_message = ?
      WHERE id = ?
    `).bind(
      error.message,
      projectId
    ).run();

    throw error;
  }
}

async function downloadProject(projectId, env) {
  if (!/^[a-f0-9-]{36}$/i.test(projectId)) {
    return json({
      error: "Invalid project ID."
    }, 400);
  }

  const project = await env.DB.prepare(`
    SELECT project_name, r2_key, status
    FROM extractor_projects
    WHERE id = ?
  `).bind(projectId).first();

  if (!project || project.status !== "completed") {
    return json({
      error: "Project not found."
    }, 404);
  }

  const object = await env.ARCHIVES.get(
    project.r2_key
  );

  if (!object) {
    return json({
      error: "Archive unavailable."
    }, 404);
  }

  return new Response(object.body, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition":
        `attachment; filename="${project.project_name}.zip"`,
      "Cache-Control": "no-store"
    }
  });
}

/*
  Route handler for the EXISTING Go Time main Worker.

  Important:
  The main Worker must authenticate and authorize the
  requesting user before calling this handler.
*/

export async function handleWebsiteExtractor(
  request,
  env
) {
  const url = new URL(request.url);

  try {
    if (
      url.pathname === `${API}/capture` &&
      request.method === "POST"
    ) {
      const options = await request.json();

      if (options.authorized !== true) {
        return json({
          error: "Website ownership or permission is required."
        }, 400);
      }

      return json(
        await captureWebsite(options, env)
      );
    }

    const downloadMatch = url.pathname.match(
      /^\/api\/website-extractor\/download\/([^/]+)$/
    );

    if (
      downloadMatch &&
      request.method === "GET"
    ) {
      return downloadProject(
        downloadMatch[1],
        env
      );
    }

    return json({
      error: "Website Extractor endpoint not found."
    }, 404);

  } catch (error) {
    return json({
      error: error.message
    }, 400);
  }
}
