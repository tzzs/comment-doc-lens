# CLAUDE.md

Read [AGENTS.md](AGENTS.md) first: product boundary, documentation map, and the rules no check can enforce.

Comment Doc Lens renders existing symbol documentation (doc comments, JSDoc, docstrings, hover docs) as inlay hints at reference sites. It is strictly read-only: it never generates comments, rewrites source, or uploads code.

## Working Here

- The core is pure TypeScript behind injected interfaces; only the extension entry point and the editor seam import the VS Code API. The read-only boundary check enforces the seam and the no-network, no-process, no-rewrite rules.
- Unit tests use `node:test` with `node:assert/strict` and mock the injected interfaces instead of importing the editor API.
- The fast regression gate is the `test` script: it compiles, runs the repository checks, then the unit suite. The `harness:check` script verifies that the documentation index still covers every required document.
- Read the source for the hint pipeline, the adapter layout, and the diagnostics seam. This file deliberately does not restate them, because the code is the source of truth and prose drifts.
