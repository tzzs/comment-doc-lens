# Agent Map

Comment Doc Lens is a VS Code extension that shows existing documentation at symbol reference sites as inlay hints. It is strictly read-only: it never generates comments, rewrites source, or uploads code. The checks under `scripts/` enforce that boundary, the language promotion gate, and the naming rules.

## Where To Look

- Product overview: [README.md](README.md) · documentation index: [docs/README.md](docs/README.md)
- Language support levels and the evidence gate: [docs/language-support.md](docs/language-support.md)
- Real language-service captures: [docs/language-service-evidence.md](docs/language-service-evidence.md)
- Release checks: [docs/release-quality-checklist.md](docs/release-quality-checklist.md)

## Judgement That Checks Cannot Make

- The capture status in [docs/language-service-evidence.md](docs/language-service-evidence.md) must describe a run you actually performed. The checks only prove that the recorded status, the support matrix, and the registry agree.
- The integration suite needs a GUI-capable VS Code host. If it aborts before any PASS or FAIL line, treat it as an extension-host environment issue, not a code failure.
