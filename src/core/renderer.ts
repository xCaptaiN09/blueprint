import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { type GraphData } from "./graph.js";

const here = path.dirname(fileURLToPath(import.meta.url));

export function renderBlueprint(graph: GraphData, outputPath: string): string {
  const candidates = [
    path.resolve(here, "..", "templates", "graph.html"),
    path.resolve(here, "..", "..", "templates", "graph.html"),
    path.resolve(process.cwd(), "templates", "graph.html"),
  ];

  const templatePath = candidates.find((p) => fs.existsSync(p));
  if (!templatePath) {
    throw new Error("Could not locate templates/graph.html");
  }

  const template = fs.readFileSync(templatePath, "utf-8");

  // Inert JSON block: parsed as raw text by the HTML parser (fast, no execution),
  // then JSON.parse'd lazily so the loading screen can paint first.
  // Escaping "<" guarantees the payload can never contain a closing </script>.
  const payload = JSON.stringify(graph).replace(/</g, "\\u003c");
  const injection = `<script type="application/json" id="bp-data">${payload}</script>`;

  const html = template.includes("</body>")
    ? template.replace("</body>", `${injection}\n</body>`)
    : template + injection;

  const absOutput = path.resolve(outputPath);
  fs.writeFileSync(absOutput, html, "utf-8");
  return absOutput;
}
