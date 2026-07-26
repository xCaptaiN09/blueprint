import path from "node:path";
import {
  type LanguageParser,
  type RawImport,
  type ResolvedImport,
  getLineNumber,
} from "../core/parser.js";

const IMPORT_STMT = /^\s*import\s+([\w.]+)/gm;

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
  // Kotlin imports name packages/classes, not files, and many symbols live several
  // per file — so we can't reliably map them to a single local file. Report them as
  // external; the import list still shows in the detail panel.
  return { raw, resolvedPath: null, line: 0, isExternal: true };
}

export const kotlinParser: LanguageParser = {
  language: "kotlin",
  extractImports,
  resolveImport,
};
