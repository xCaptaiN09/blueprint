import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { exec } from "node:child_process";
import { scanProject } from "./scanner.js";
import { buildGraph } from "./graph.js";
import { renderBlueprint } from "./renderer.js";

export interface LiveOptions {
  root: string;
  output: string;
  port: number;
  exclude?: string[];
  open?: boolean;
}

// Injected only into the live (served) response — never written to disk —
// so the saved blueprint.html stays a pure offline artifact.
const LIVE_SCRIPT =
  `<script>(function(){try{var es=new EventSource('/__bp_live');` +
  `es.addEventListener('reload',function(){location.reload();});` +
  `es.onerror=function(){};}catch(e){}})();</script>`;

const IGNORE_DIR = new Set([
  "node_modules",
  ".git",
  "dist",
  "build",
  "out",
  "coverage",
  ".next",
  ".nuxt",
  "__pycache__",
  ".venv",
  "venv",
  "target",
  ".idea",
  ".vscode",
  ".cache",
  "vendor",
]);

function isIgnored(rel: string): boolean {
  return rel.split(/[\\/]/).some((p) => IGNORE_DIR.has(p));
}

function regenerate(opts: LiveOptions): void {
  const scan = scanProject({ root: opts.root, exclude: opts.exclude });
  if (scan.totalFiles === 0) return;
  const graph = buildGraph(scan);
  renderBlueprint(graph, opts.output); // static on disk; live script added at serve time
}

export function runLive(opts: LiveOptions): void {
  const root = path.resolve(opts.root);
  const outAbs = path.resolve(root, opts.output);

  try {
    regenerate({ ...opts, root });
  } catch (e) {
    console.error("⚠️  initial generate failed:", (e as Error).message);
  }

  const clients = new Set<http.ServerResponse>();

  const server = http.createServer((req, res) => {
    const url = (req.url || "/").split("?")[0];
    if (url === "/__bp_live") {
      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      });
      res.write(": connected\n\n");
      clients.add(res);
      req.on("close", () => clients.delete(res));
      return;
    }
    try {
      let html = fs.readFileSync(outAbs, "utf-8");
      html = html.includes("</body>")
        ? html.replace("</body>", LIVE_SCRIPT + "\n</body>")
        : html + LIVE_SCRIPT;
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(html);
    } catch {
      res.writeHead(503, { "Content-Type": "text/plain" });
      res.end("blueprint not ready yet");
    }
  });

  function notify(): void {
    for (const c of clients) {
      try {
        c.write("event: reload\ndata: ok\n\n");
      } catch {
        clients.delete(c);
      }
    }
  }

  let timer: ReturnType<typeof setTimeout> | null = null;
  function scheduleRegen(): void {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      try {
        const t0 = Date.now();
        regenerate({ ...opts, root });
        process.stdout.write(
          `\r↻ regenerated in ${Date.now() - t0}ms · ${clients.size} live tab(s)   `,
        );
        notify();
      } catch (e) {
        process.stdout.write(
          `\r⚠ regenerate failed: ${(e as Error).message}   `,
        );
      }
    }, 180);
  }

  server.listen(opts.port, () => {
    const url = `http://localhost:${opts.port}/`;
    console.log(`\n🌐 Blueprint live at ${url}`);
    console.log(`   watching ${root}`);
    console.log(`   save a file → the tab reloads itself. Ctrl+C to stop.\n`);

    let watcher: fs.FSWatcher | null = null;
    try {
      watcher = fs.watch(root, { recursive: true }, (_evt, fname) => {
        if (!fname) return;
        const rel = String(fname).replace(/\\/g, "/");
        if (isIgnored(rel)) return;
        if (path.resolve(root, rel) === outAbs) return; // ignore our own write
        scheduleRegen();
      });
    } catch (e) {
      console.error(
        `⚠️  could not watch recursively (${(e as Error).message}). On Linux try: sudo sysctl fs.inotify.max_user_watches=524288`,
      );
    }

    if (opts.open) {
      const cmd =
        process.platform === "darwin"
          ? `open "${url}"`
          : process.platform === "win32"
            ? `start "" "${url}"`
            : `xdg-open "${url}"`;
      exec(cmd);
    }

    const shutdown = () => {
      console.log("\n\n👋 stopping blueprint live.");
      try {
        watcher?.close();
      } catch {}
      for (const c of clients) {
        try {
          c.end();
        } catch {}
      }
      server.close(() => process.exit(0));
      setTimeout(() => process.exit(0), 300).unref();
    };
    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
  });

  server.on("error", (e: NodeJS.ErrnoException) => {
    if (e.code === "EADDRINUSE") {
      console.error(
        `⚠️  port ${opts.port} is busy — pick another with -p <port>.`,
      );
      process.exit(1);
    }
    throw e;
  });
}
