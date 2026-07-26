export interface RawImport {
  raw: string;
  line: number;
}

export interface ResolvedImport {
  raw: string;
  resolvedPath: string | null;
  line: number;
  isExternal: boolean;
}

export interface LanguageParser {
  language: string;
  extractImports(content: string): RawImport[];
  resolveImport(
    raw: string,
    fromFileRelativePath: string,
    allFiles: Set<string>,
  ): ResolvedImport;
}

export function getLineNumber(content: string, index: number): number {
  return content.substring(0, index).split("\n").length;
}
