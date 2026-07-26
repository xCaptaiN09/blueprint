import path from "node:path";
import {
  type LanguageParser,
  type RawImport,
  type ResolvedImport,
  getLineNumber,
} from "../core/parser.js";

const IMPORT_STMT = /^\s*import\s+(?:static\s+)?([\w.]+)\s*;/gm;

function extractImports(content: string): RawImport[] {
  const results: RawImport[] = [];
  const seen = new Set<string>();
  IMPORT_STMT.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = IMPORT_STMT.exec(content)) !== null) {
    const raw = m[1];
    const line = getLineNumber(content, m.index);
    const key = `${raw}:${line}`;
    if (!seen.has(key)) {
      seen.add(key);
      results.push({ raw, line });
    }
  }
  return results.sort((a, b) => a.line - b.line);
}

function resolveImport(
  raw: string,
  fromFileRelativePath: string,
  allFiles: Set<string>,
): ResolvedImport {
  if (raw.endsWith(".*"))
    return { raw, resolvedPath: null, line: 0, isExternal: true };
  const rel = raw.replace(/\./g, "/") + ".java";
  // Try the import path against every source root we can infer (e.g. src/main/java).
  for (const f of allFiles) {
    if (f === rel || f.endsWith("/" + rel)) {
      return { raw, resolvedPath: f, line: 0, isExternal: false };
    }
  }
  return { raw, resolvedPath: null, line: 0, isExternal: true };
}

export const javaParser: LanguageParser = {
  language: "java",
  extractImports,
  resolveImport,
};
