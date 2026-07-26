import fs from "node:fs";
import path from "node:path";
import ignore, { type Ignore } from "ignore";

const DEFAULT_EXCLUDES = [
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
  ".DS_Store",
];

const EXTENSION_MAP: Record<string, string> = {
  ".js": "javascript",
  ".jsx": "javascript",
  ".mjs": "javascript",
  ".cjs": "javascript",
  ".ts": "typescript",
  ".tsx": "typescript",
  ".mts": "typescript",
  ".cts": "typescript",
  ".py": "python",
  ".c": "c",
  ".h": "c",
  ".cpp": "cpp",
  ".cc": "cpp",
  ".cxx": "cpp",
  ".hpp": "cpp",
  ".hxx": "cpp",
  ".java": "java",
  ".go": "go",
  ".rs": "rust",
  ".kt": "kotlin",
  ".kts": "kotlin",
  ".rb": "ruby",
  ".php": "php",
  ".swift": "swift",
  ".cs": "csharp",
};

export interface ScannedFile {
  absolutePath: string;
  relativePath: string;
  language: string;
  extension: string;
}

export interface ScanResult {
  root: string;
  files: ScannedFile[];
  filesByLanguage: Record<string, ScannedFile[]>;
  totalFiles: number;
  skippedDirs: string[];
}

export interface ScanOptions {
  exclude?: string[];
  root?: string;
}

export function scanProject(options: ScanOptions = {}): ScanResult {
  const root = path.resolve(options.root || process.cwd());

  const ig = ignore();
  ig.add(DEFAULT_EXCLUDES);

  if (options.exclude && options.exclude.length > 0) {
    ig.add(options.exclude);
  }

  const gitignorePath = path.join(root, ".gitignore");
  if (fs.existsSync(gitignorePath)) {
    const content = fs.readFileSync(gitignorePath, "utf-8");
    ig.add(content);
  }

  const files: ScannedFile[] = [];
  const skippedDirs: string[] = [];

  walkDir(root, root, ig, files, skippedDirs);

  const filesByLanguage: Record<string, ScannedFile[]> = {};
  for (const file of files) {
    if (!filesByLanguage[file.language]) {
      filesByLanguage[file.language] = [];
    }
    filesByLanguage[file.language].push(file);
  }

  return {
    root,
    files,
    filesByLanguage,
    totalFiles: files.length,
    skippedDirs,
  };
}

function walkDir(
  currentDir: string,
  root: string,
  ig: Ignore,
  files: ScannedFile[],
  skippedDirs: string[],
): void {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(currentDir, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    const fullPath = path.join(currentDir, entry.name);
    const relativePath = path.relative(root, fullPath).replace(/\\/g, "/");

    if (ig.ignores(relativePath)) {
      if (entry.isDirectory()) {
        skippedDirs.push(relativePath);
      }
      continue;
    }

    if (entry.isDirectory()) {
      walkDir(fullPath, root, ig, files, skippedDirs);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      const language = EXTENSION_MAP[ext];
      if (language) {
        files.push({
          absolutePath: fullPath,
          relativePath,
          language,
          extension: ext,
        });
      }
    }
  }
}
