# Contributing to Blueprint

Thanks for your interest. Blueprint is deliberately small and hackable: a
TypeScript CLI, a handful of per-language parsers, and one self-contained HTML
template. There's no framework, no bundler config to fight, and the output opens
offline from a single file. Please keep it that way.

## Getting set up

    git clone <repo-url>
    cd blueprint
    npm install
    npm run build

Then point it at any project:

    cd path/to/some/project
    node /path/to/blueprint/dist/index.js generate --open

For a live view that reloads as you edit:

    node /path/to/blueprint/dist/index.js watch

## How it's laid out

- `src/core/scanner.ts` — walks the project tree, respects `.gitignore`,
  and groups files by language via `EXTENSION_MAP`.
- `src/languages/*.ts` — one parser per language. Each exports an object
  implementing the `LanguageParser` interface from `src/core/parser.ts`
  (`extractImports` + `resolveImport`).
- `src/languages/index.ts` — the registry that maps a language name to its parser.
- `src/core/graph.ts` — turns scan + parse results into nodes and edges,
  computes in/out degree, and detects circular dependencies (Tarjan's SCC).
- `src/core/renderer.ts` — injects the graph JSON into `templates/graph.html`.
- `src/core/server.ts` — the `watch`/`serve` local server with live reload.
- `templates/graph.html` — the entire visualization. Force layout for small
  repos, a module treemap for large ones. The `LAYOUT_THRESHOLD` and
  `EDGE_REST_CAP` constants at the top of its script are the main tuning knobs.

## Adding a language

1. Create `src/languages/<name>.ts` exporting a `LanguageParser`. Copy an
   existing parser (e.g. `python.ts`) as a starting point.
2. Register it in the map in `src/languages/index.ts`.
3. Add its file extensions to `EXTENSION_MAP` in `src/core/scanner.ts`.
4. Run it against a real project in that language and sanity-check the edges.

## A few ground rules

- The generated HTML must stay fully self-contained — no CDNs, no external
  fonts, no network calls. It has to open offline from a single file.
- Keep the CLI dependency-light. Prefer Node built-ins over new packages.
- Small, focused pull requests beat large ones. For anything substantial,
  open an issue first so we can agree on the approach.
- Issues labelled `good first issue` are intentionally scoped for newcomers —
  adding a language parser is a great one.
