import fs from "node:fs";
import path from "node:path";
import { type ScanResult } from "./scanner.js";
import { getParser } from "../languages/index.js";

export interface GraphNode {
  id: string;
  label: string;
  language: string;
  directory: string;
  inDegree: number;
  outDegree: number;
}

export interface GraphEdge {
  source: string;
  target: string;
}

export interface GraphStats {
  totalFiles: number;
  internalImports: number;
  externalImports: number;
  languages: Record<string, number>;
  circular: string[][];
  isolated: string[];
}

export interface GraphData {
  project: string;
  root: string;
  generatedAt: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
  stats: GraphStats;
}

export function buildGraph(scan: ScanResult): GraphData {
  const allFilesSet = new Set(scan.files.map((f) => f.relativePath));
  const edgeSet = new Set<string>();
  const edges: GraphEdge[] = [];
  const inDegree = new Map<string, number>();
  const outDegree = new Map<string, number>();
  let externalImports = 0;

  for (const file of scan.files) {
    const parser = getParser(file.language);
    if (!parser) continue;

    let content: string;
    try {
      content = fs.readFileSync(file.absolutePath, "utf-8");
    } catch {
      continue;
    }

    for (const ri of parser.extractImports(content)) {
      const resolved = parser.resolveImport(
        ri.raw,
        file.relativePath,
        allFilesSet,
      );

      if (resolved.isExternal || !resolved.resolvedPath) {
        if (resolved.isExternal) externalImports++;
        continue;
      }
      if (resolved.resolvedPath === file.relativePath) continue;

      const key = `${file.relativePath}→${resolved.resolvedPath}`;
      if (edgeSet.has(key)) continue;
      edgeSet.add(key);

      edges.push({ source: file.relativePath, target: resolved.resolvedPath });
      outDegree.set(
        file.relativePath,
        (outDegree.get(file.relativePath) ?? 0) + 1,
      );
      inDegree.set(
        resolved.resolvedPath,
        (inDegree.get(resolved.resolvedPath) ?? 0) + 1,
      );
    }
  }

  const nodes: GraphNode[] = scan.files.map((f) => ({
    id: f.relativePath,
    label: path.basename(f.relativePath),
    language: f.language,
    directory: path.dirname(f.relativePath),
    inDegree: inDegree.get(f.relativePath) ?? 0,
    outDegree: outDegree.get(f.relativePath) ?? 0,
  }));

  const languages: Record<string, number> = {};
  for (const f of scan.files) {
    languages[f.language] = (languages[f.language] ?? 0) + 1;
  }

  const circular = detectCycles(nodes, edges);
  const isolated = nodes
    .filter((n) => n.inDegree === 0 && n.outDegree === 0)
    .map((n) => n.id);

  return {
    project: path.basename(scan.root),
    root: scan.root,
    generatedAt: new Date().toISOString(),
    nodes,
    edges,
    stats: {
      totalFiles: nodes.length,
      internalImports: edges.length,
      externalImports,
      languages,
      circular,
      isolated,
    },
  };
}

function detectCycles(nodes: GraphNode[], edges: GraphEdge[]): string[][] {
  const adj = new Map<string, string[]>();
  for (const n of nodes) adj.set(n.id, []);
  for (const e of edges) adj.get(e.source)?.push(e.target);

  let index = 0;
  const indices = new Map<string, number>();
  const lowlink = new Map<string, number>();
  const onStack = new Set<string>();
  const stack: string[] = [];
  const sccs: string[][] = [];

  function strongconnect(v: string) {
    indices.set(v, index);
    lowlink.set(v, index);
    index++;
    stack.push(v);
    onStack.add(v);

    for (const w of adj.get(v) ?? []) {
      if (!indices.has(w)) {
        strongconnect(w);
        lowlink.set(v, Math.min(lowlink.get(v)!, lowlink.get(w)!));
      } else if (onStack.has(w)) {
        lowlink.set(v, Math.min(lowlink.get(v)!, indices.get(w)!));
      }
    }

    if (lowlink.get(v) === indices.get(v)) {
      const scc: string[] = [];
      let w: string;
      do {
        w = stack.pop()!;
        onStack.delete(w);
        scc.push(w);
      } while (w !== v);
      if (scc.length > 1) sccs.push(scc);
    }
  }

  for (const n of nodes) {
    if (!indices.has(n.id)) strongconnect(n.id);
  }

  return sccs;
}
