import path from "node:path";
import {
  type LanguageParser,
  type RawImport,
  type ResolvedImport,
  getLineNumber,
} from "../core/parser.js";

const SINGLE_IMPORT = /import\s+(?:[\w.]+\s+)?["']([^"']+)["']/g;
const BLOCK_IMPORT = /import\s*\(([\s\S]*?)\)/g;
const BLOCK_ENTRY = /["']([^"']+)["']/g;

function extractImports(content: string): RawImport[] {
  const results: RawImport[] = [];
  const seen = new Set<string>();
  const push = (raw: string, index: number) => {
    const line = getLineNumber(content, index);
    const key = `${raw}:${line}`;
    if (!seen.has(key)) {
      seen.add(key);
      results.push({ raw, line });
    }
  };

  SINGLE_IMPORT.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = SINGLE_IMPORT.exec(content)) !== null) push(m[1], m.index);

  BLOCK_IMPORT.lastIndex = 0;
  while ((m = BLOCK_IMPORT.exec(content)) !== null) {
    const base = m.index + m[0].indexOf(m[1]);
    BLOCK_ENTRY.lastIndex = 0;
    let e: RegExpExecArray | null;
    while ((e = BLOCK_ENTRY.exec(m[1])) !== null) push(e[1], base + e.index);
  }

  return results.sort((a, b) => a.line - b.line);
}

function resolveImport(
  raw: string,
  fromFileRelativePath: string,
  allFiles: Set<string>,
): ResolvedImport {
  // Go imports are module paths, not relative file paths. Without parsing go.mod we
  // can't reliably map them to local files, so we only catch the obvious case: an
  // import whose final segment matches a package directory present in the project.
  const last = raw.split("/").pop() ?? raw;
  if (last && last !== "." && last !== "..") {
    for (const f of allFiles) {
      const dir = path.dirname(f);
      if (dir === last || dir.endsWith("/" + last)) {
        return { raw, resolvedPath: f, line: 0, isExternal: false };
      }
    }
  }
  return { raw, resolvedPath: null, line: 0, isExternal: true };
}

export const goParser: LanguageParser = {
  language: "go",
  extractImports,
  resolveImport,
};
