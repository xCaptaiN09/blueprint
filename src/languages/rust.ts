import path from "node:path";
import {
  type LanguageParser,
  type RawImport,
  type ResolvedImport,
  getLineNumber,
} from "../core/parser.js";

const USE_STMT = /^\s*(?:pub\s+)?use\s+([^;{]+);/gm;
const MOD_STMT = /^\s*(?:pub\s+)?mod\s+([A-Za-z_][\w]*)\s*;/gm;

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

  USE_STMT.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = USE_STMT.exec(content)) !== null) push(m[1].trim(), m.index);

  MOD_STMT.lastIndex = 0;
  while ((m = MOD_STMT.exec(content)) !== null) push(m[1].trim(), m.index);

  return results.sort((a, b) => a.line - b.line);
}

function resolveImport(
  raw: string,
  fromFileRelativePath: string,
  allFiles: Set<string>,
): ResolvedImport {
  const fromDir = path.dirname(fromFileRelativePath);

  // `mod foo;` -> foo.rs or foo/mod.rs beside the declaring file.
  if (/^[A-Za-z_][\w]*$/.test(raw)) {
    const a = path.normalize(path.join(fromDir, raw + ".rs"));
    if (allFiles.has(a))
      return { raw, resolvedPath: a, line: 0, isExternal: false };
    const b = path.normalize(path.join(fromDir, raw, "mod.rs"));
    if (allFiles.has(b))
      return { raw, resolvedPath: b, line: 0, isExternal: false };
    return { raw, resolvedPath: null, line: 0, isExternal: false };
  }

  // `use crate::a::b` / `use super::x` — best-effort against the module tree.
  if (
    raw.startsWith("crate::") ||
    raw.startsWith("self::") ||
    raw.startsWith("super::")
  ) {
    let parts: string[];
    let base: string;
    if (raw.startsWith("crate::")) {
      parts = raw.slice(7).split("::");
      base = "src";
    } else if (raw.startsWith("super::")) {
      parts = raw.slice(7).split("::");
      base = path.dirname(fromDir);
    } else {
      parts = raw.slice(6).split("::");
      base = fromDir;
    }
    const seg = parts[0];
    if (seg) {
      const c1 = path.normalize(path.join(base, seg + ".rs"));
      if (allFiles.has(c1))
        return { raw, resolvedPath: c1, line: 0, isExternal: false };
      const c2 = path.normalize(path.join(base, seg, "mod.rs"));
      if (allFiles.has(c2))
        return { raw, resolvedPath: c2, line: 0, isExternal: false };
    }
    return { raw, resolvedPath: null, line: 0, isExternal: false };
  }

  // Anything else (std, external crates) is external.
  return { raw, resolvedPath: null, line: 0, isExternal: true };
}

export const rustParser: LanguageParser = {
  language: "rust",
  extractImports,
  resolveImport,
};
