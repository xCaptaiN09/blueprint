import path from "node:path";
import {
  type LanguageParser,
  type RawImport,
  type ResolvedImport,
  getLineNumber,
} from "../core/parser.js";

const IMPORT_STMT = /^import\s+([\w.]+)/gm;
const FROM_IMPORT = /^from\s+([\w.]+)\s+import/gm;

function extractImports(content: string): RawImport[] {
  const results: RawImport[] = [];
  const seen = new Set<string>();

  const patterns = [IMPORT_STMT, FROM_IMPORT];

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

function tryResolveModule(
  modulePath: string,
  allFiles: Set<string>,
): string | null {
  const asFile = modulePath + ".py";
  if (allFiles.has(asFile)) return asFile;

  const asPackage = path.join(modulePath, "__init__.py");
  if (allFiles.has(asPackage)) return asPackage;

  return null;
}

function resolveImport(
  raw: string,
  fromFileRelativePath: string,
  allFiles: Set<string>,
): ResolvedImport {
  const isRelative = raw.startsWith(".");

  if (isRelative) {
    const dots = raw.match(/^\.+/)?.[0] ?? "";
    const modulePart = raw.slice(dots.length);
    const fromDir = path.dirname(fromFileRelativePath);

    let baseDir = fromDir;
    for (let i = 1; i < dots.length; i++) {
      baseDir = path.dirname(baseDir);
    }

    if (modulePart) {
      const modulePath = modulePart.replace(/\./g, "/");
      const target = path.normalize(path.join(baseDir, modulePath));
      const resolved = tryResolveModule(target, allFiles);
      if (resolved) {
        return { raw, resolvedPath: resolved, line: 0, isExternal: false };
      }
    }

    return { raw, resolvedPath: null, line: 0, isExternal: false };
  }

  const modulePath = raw.replace(/\./g, "/");

  const fromDir = path.dirname(fromFileRelativePath);
  const sameDirTarget = path.normalize(path.join(fromDir, modulePath));
  const sameDirResolved = tryResolveModule(sameDirTarget, allFiles);
  if (sameDirResolved) {
    return { raw, resolvedPath: sameDirResolved, line: 0, isExternal: false };
  }

  const rootResolved = tryResolveModule(modulePath, allFiles);
  if (rootResolved) {
    return { raw, resolvedPath: rootResolved, line: 0, isExternal: false };
  }

  let currentDir = fromDir;
  while (currentDir !== "." && currentDir !== "") {
    const parentTarget = path.normalize(path.join(currentDir, modulePath));
    const parentResolved = tryResolveModule(parentTarget, allFiles);
    if (parentResolved) {
      return { raw, resolvedPath: parentResolved, line: 0, isExternal: false };
    }
    currentDir = path.dirname(currentDir);
  }

  return { raw, resolvedPath: null, line: 0, isExternal: true };
}

export const pythonParser: LanguageParser = {
  language: "python",
  extractImports,
  resolveImport,
};
