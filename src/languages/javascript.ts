import path from "node:path";
import {
  type LanguageParser,
  type RawImport,
  type ResolvedImport,
  getLineNumber,
} from "../core/parser.js";

const ESM_IMPORT_EXPORT =
  /(?:import|export)\s+[\s\S]*?\s+from\s+['"]([^'"]+)['"]/g;
const SIDE_EFFECT_IMPORT = /import\s+['"]([^'"]+)['"]/g;
const REQUIRE_CALL = /require\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
const DYNAMIC_IMPORT = /import\s*\(\s*['"]([^'"]+)['"]\s*\)/g;

const RESOLVE_EXTENSIONS = [
  "",
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mts",
  ".cts",
  ".mjs",
  ".cjs",
];

const INDEX_EXTENSIONS = [".ts", ".tsx", ".js", ".jsx"];

const EXTENSION_SWAPS: Record<string, string> = {
  ".js": ".ts",
  ".jsx": ".tsx",
  ".mjs": ".mts",
  ".cjs": ".cts",
};

function extractImports(content: string): RawImport[] {
  const results: RawImport[] = [];
  const seen = new Set<string>();

  const patterns = [
    ESM_IMPORT_EXPORT,
    SIDE_EFFECT_IMPORT,
    REQUIRE_CALL,
    DYNAMIC_IMPORT,
  ];

  for (const pattern of patterns) {
    pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(content)) !== null) {
      const raw = match[1];
      const line = getLineNumber(content, match.index);
      const key = `${raw}:${line}`;
      if (!seen.has(key)) {
        seen.add(key);
        results.push({ raw, line });
      }
    }
  }

  return results.sort((a, b) => a.line - b.line);
}

function resolveImport(
  raw: string,
  fromFileRelativePath: string,
  allFiles: Set<string>,
): ResolvedImport {
  const isRelative = raw.startsWith(".") || raw.startsWith("/");

  if (!isRelative) {
    return { raw, resolvedPath: null, line: 0, isExternal: true };
  }

  const fromDir = path.dirname(fromFileRelativePath);
  const targetBase = path.normalize(path.join(fromDir, raw));

  for (const ext of RESOLVE_EXTENSIONS) {
    const candidate = targetBase + ext;
    if (allFiles.has(candidate)) {
      return { raw, resolvedPath: candidate, line: 0, isExternal: false };
    }
  }

  const ext = path.extname(targetBase);
  const swap = EXTENSION_SWAPS[ext];
  if (swap) {
    const swapped = targetBase.slice(0, -ext.length) + swap;
    if (allFiles.has(swapped)) {
      return { raw, resolvedPath: swapped, line: 0, isExternal: false };
    }
  }

  for (const idxExt of INDEX_EXTENSIONS) {
    const candidate = path.join(targetBase, "index" + idxExt);
    if (allFiles.has(candidate)) {
      return { raw, resolvedPath: candidate, line: 0, isExternal: false };
    }
  }

  return { raw, resolvedPath: null, line: 0, isExternal: false };
}

export const javascriptParser: LanguageParser = {
  language: "javascript",
  extractImports,
  resolveImport,
};
