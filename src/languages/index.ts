import { type LanguageParser } from "../core/parser.js";
import { javascriptParser } from "./javascript.js";
import { pythonParser } from "./python.js";
import { cFamilyParser } from "./cfamily.js";
import { goParser } from "./go.js";
import { rustParser } from "./rust.js";
import { javaParser } from "./java.js";
import { kotlinParser } from "./kotlin.js";

const parsers: Record<string, LanguageParser> = {
  javascript: javascriptParser,
  typescript: javascriptParser,
  python: pythonParser,
  c: cFamilyParser,
  cpp: cFamilyParser,
  go: goParser,
  rust: rustParser,
  java: javaParser,
  kotlin: kotlinParser,
};

export function getParser(language: string): LanguageParser | null {
  return parsers[language] ?? null;
}

export function getSupportedLanguages(): string[] {
  return Object.keys(parsers);
}
