import path from "node:path";
import {
  type LanguageParser,
  type RawImport,
  type ResolvedImport,
  getLineNumber,
} from "../core/parser.js";

const LOCAL_INCLUDE = /#include\s+"([^"]+)"/g;
const SYSTEM_INCLUDE = /#include\s+<([^>]+)>/g;

function extractImports(content: string): RawImport[] {
  const results: RawImport[] = [];
  const seen = new Set<string>();

  const patterns = [LOCAL_INCLUDE, SYSTEM_INCLUDE];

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
  const fromDir = path.dirname(fromFileRelativePath);
  const target = path.normalize(path.join(fromDir, raw));

  if (allFiles.has(target)) {
    return { raw, resolvedPath: target, line: 0, isExternal: false };
  }

  if (allFiles.has(raw)) {
    return { raw, resolvedPath: raw, line: 0, isExternal: false };
  }

  return { raw, resolvedPath: null, line: 0, isExternal: true };
}

export const cFamilyParser: LanguageParser = {
  language: "cfamily",
  extractImports,
  resolveImport,
};
