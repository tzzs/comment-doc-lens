# Comment Doc Lens Docs

Repository-local map for product decisions, support evidence, release checks, and agent handoff. The harness check verifies that this index covers every required document.

| Document | Use when | Status |
| --- | --- | --- |
| [Language support matrix](language-support.md) | Changing adapters, language ids, recommended extensions, support levels, fallback behavior, or language-status troubleshooting | Current source of truth |
| [Experimental language service evidence](language-service-evidence.md) | Capturing real hover/definition evidence for C#, Ruby, Kotlin, Swift, or C/C++ | Current evidence gate and fixture map |
| [Optimization plan status](2026-06-16-comment-lens-optimization-plan.md) | Checking completed work, pending work, and the next roadmap | Current completed/pending plan |
| [Architecture deepening plan](2026-08-07-architecture-deepening-plan.md) | Reviewing the completed deepening candidates from the 2026-08-07 architecture review | Completed plan with implementation order |
| [Project review optimization plan](2026-08-07-project-review-optimization-plan.md) | Planning the 2026-08-07 full-project review findings | Current review plan |
| [Trailing comment provenance fix](2026-08-18-trailing-comment-provenance.md) | Reviewing the Issue #44 hover documentation provenance validation | Completed fix with regression cases |
| [Documentation model and adaptive summary](2026-08-18-provenance-adaptive-summary.md) | Reviewing the documentation data model and the adaptive summary policy | Completed redesign |
| [Second-batch language evaluation](second-batch-language-evaluation.md) | Working on PHP, Ruby, Kotlin, Swift, C, or C++ evidence | Current evaluation |
| [Sample gallery](sample-gallery.md) | Adding examples, screenshots, or marketplace demo material | Current packaged sample reference |
| [Inline docs without generating comments](articles/inline-docs-without-generating-comments.md) | Explaining positioning against generators, AI docs tools, and official language extensions | Current positioning article |
| [Maintenance metrics](maintenance-metrics.md) | Planning monthly quality releases or quarterly language upgrades | Current cadence and metrics guide |
| [Release quality checklist](release-quality-checklist.md) | Preparing a release or post-publish verification | Current release checklist |

## Agent Workflow

1. Read [AGENTS.md](../AGENTS.md) first.
2. Use this index to find the current source of truth before editing product, release, or language docs.
3. After editing docs or package metadata, run the harness check; after code, metadata, or language changes, run the fast regression gate.
4. Re-package when packaging behavior or packaged docs and assets change.
