import json
import re
from pathlib import Path


def generate_routes(root: Path, config: dict):
    modules_dir = (
        root / config.get("modules", "src/modules")
    ).resolve()

    output = modules_dir / "generated-routes.js"

    if not output.is_relative_to(root):
        raise ValueError("Invalid modules directory")

    routes = config.get("routes", [])

    imports = []
    handlers = []

    for index, route in enumerate(routes):
        module = route["module"]
        endpoint = route["path"]
        method = route.get("method", "GET").upper()
        export_name = route.get("export", "handleRequest")

        if not re.fullmatch(r"[A-Za-z_$][\w$]*", export_name):
            raise ValueError("Invalid export name")

        variable = f"handler{index}"

        imports.append(
            f'import {{ {export_name} as {variable} }} '
            f'from "./{module}";'
        )

        handlers.append(
            f"""  if (
    url.pathname === {json.dumps(endpoint)} &&
    request.method === {json.dumps(method)}
  ) {{
    return {variable}(request, env, ctx);
  }}"""
        )

    source = "\n".join(imports)

    source += """

export async function handleGeneratedRoutes(
  request,
  env,
  ctx
) {
  const url = new URL(request.url);

"""

    source += "\n\n".join(handlers)

    source += """

  return null;
}
"""

    modules_dir.mkdir(parents=True, exist_ok=True)

    output.write_text(source, encoding="utf-8")

    return output
