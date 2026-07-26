import fs from "node:fs";
import path from "node:path";
import { exec } from "node:child_process";
import { fileURLToPath } from "node:url";
import { Command } from "commander";
import { scanProject } from "./core/scanner.js";
import { buildGraph } from "./core/graph.js";
import { renderBlueprint } from "./core/renderer.js";
import { runLive } from "./core/server.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(
  fs.readFileSync(path.join(here, "..", "package.json"), "utf-8"),
) as { version: string };

const program = new Command();
program
  .name("blueprint")
  .description("Generate interactive dependency blueprints for any codebase.")
  .version(pkg.version);

program
  .command("generate", { isDefault: true })
  .description(
    "Scan the current project and generate a dependency blueprint HTML file.",
  )
  .option(
    "-o, --output <path>",
    "Output path for the HTML file",
    "blueprint.html",
  )
  .option("--exclude <patterns...>", "Additional glob patterns to exclude")
  .option("--json", "Also output the raw graph as JSON")
  .option("--open", "Open the result in your default browser")
  .action((options) => {
    const t0 = Date.now();
    console.log("🔍 Scanning project...");
    const scan = scanProject({ root: process.cwd(), exclude: options.exclude });
    if (scan.totalFiles === 0) {
      console.log("⚠️  No supported source files found in this directory.");
      return;
    }
    console.log(
      `   ${scan.totalFiles} source file(s), ${Object.keys(scan.filesByLanguage).length} language(s)`,
    );
    console.log("🔗 Tracing imports...");
    const graph = buildGraph(scan);
    const outputPath = renderBlueprint(graph, options.output);
    const elapsed = ((Date.now() - t0) / 1000).toFixed(2);
    console.log("\n📐 Blueprint generated!");
    console.log(`   ${outputPath}\n`);
    console.log(
      `   ${graph.stats.totalFiles} files · ${graph.stats.internalImports} links · ${elapsed}s`,
    );
    if (graph.stats.circular.length > 0)
      console.log(
        `   ⚠️  ${graph.stats.circular.length} circular dependency group(s) detected`,
      );
    if (graph.stats.isolated.length > 0)
      console.log(
        `   ◌  ${graph.stats.isolated.length} isolated file(s) with no connections`,
      );
    if (options.json) {
      const jsonPath = options.output.replace(/\.html?$/i, "") + ".json";
      fs.writeFileSync(jsonPath, JSON.stringify(graph, null, 2));
      console.log(`   Graph JSON written to ${jsonPath}`);
    }
    console.log(
      "\n   Open the HTML file in any browser — fully offline, nothing leaves your machine.",
    );
    if (options.open) {
      const cmd =
        process.platform === "darwin"
          ? `open "${outputPath}"`
          : process.platform === "win32"
            ? `start "" "${outputPath}"`
            : `xdg-open "${outputPath}"`;
      exec(cmd);
    }
  });

program
  .command("watch")
  .description(
    "Watch the project and serve a live-updating blueprint at localhost.",
  )
  .option(
    "-o, --output <path>",
    "Output path for the HTML file",
    "blueprint.html",
  )
  .option("-p, --port <number>", "Port to serve on", "4321")
  .option("--exclude <patterns...>", "Additional glob patterns to exclude")
  .option("--no-open", "Do not open the browser automatically")
  .action((options) => {
    runLive({
      root: process.cwd(),
      output: options.output,
      port: Number(options.port),
      exclude: options.exclude,
      open: options.open,
    });
  });

program
  .command("serve")
  .description(
    "Alias for watch — serve a live-updating blueprint at localhost.",
  )
  .option(
    "-o, --output <path>",
    "Output path for the HTML file",
    "blueprint.html",
  )
  .option("-p, --port <number>", "Port to serve on", "4321")
  .option("--exclude <patterns...>", "Additional glob patterns to exclude")
  .option("--no-open", "Do not open the browser automatically")
  .action((options) => {
    runLive({
      root: process.cwd(),
      output: options.output,
      port: Number(options.port),
      exclude: options.exclude,
      open: options.open,
    });
  });

program.parse();
