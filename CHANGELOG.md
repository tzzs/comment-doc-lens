# Changelog

## [0.8.0](https://github.com/tzzs/comment-doc-lens/compare/comment-doc-lens-v0.7.0...comment-doc-lens-v0.8.0) (2026-12-16)

### Inline documentation

* Summaries on a line now share the configured length limit. Longer summaries use an ellipsis and folded symbols appear as `+N`. Markdown links and emoji stay readable. ([#50](https://github.com/tzzs/comment-doc-lens/pull/50))
* Enable `commentDocLens.enableHintInteractions` to read full documentation on hover and jump to each visible symbol’s own definition. Hints remain display-only by default.
* Toggle hints with Ctrl+Alt+D (Cmd+Alt+D on macOS). Workspace diagnosis now reports progress and supports cancellation. ([#47](https://github.com/tzzs/comment-doc-lens/pull/47))

### Performance and reliability

* Reuse repeated requests for unchanged ranges, share pending lookups, resolve grouped details concurrently and stop reading lines once the scan budget is reached.
* Refresh stale documentation after edits and retry incomplete results during language-service startup.

Desktop VS Code remains the supported host. The web entry point is still unverified.

## [0.7.0](https://github.com/tzzs/comment-doc-lens/compare/comment-doc-lens-v0.6.3...comment-doc-lens-v0.7.0) (2026-08-17)


### Features

* architecture deepening and review optimizations ([#41](https://github.com/tzzs/comment-doc-lens/issues/41)) ([47f6157](https://github.com/tzzs/comment-doc-lens/commit/47f615780fcba595f3eb37bf51d9a41abec09f37))
* **hints:** summarize long documentation adaptively with a display policy ([ed6417b](https://github.com/tzzs/comment-doc-lens/commit/ed6417b0d1c9f47951e82ba7c3fa1c02f93fbf10))
* **languages:** resolve go group members to block-level comments ([c6147c2](https://github.com/tzzs/comment-doc-lens/commit/c6147c277900d878aa2a4f0298cfba9e0ee6cd71))


### Bug Fixes

* **diagnostics:** dedupe repeated failure events by message, not details ([f7a9f36](https://github.com/tzzs/comment-doc-lens/commit/f7a9f3632d9493d3a8a9f07d9c3cbfe06255442a))
* **diagnostics:** swallow rejected health promise and dedupe repeated failure events ([e57ab29](https://github.com/tzzs/comment-doc-lens/commit/e57ab29e9209891d70d57e29b52115ea79bddc62))
* **go:** never treat trailing comments as documentation; adaptive summaries ([aa27935](https://github.com/tzzs/comment-doc-lens/commit/aa27935752c2bd0d2e47ace3245b93fc0dd4be60))
* **resolver:** reject trailing comments as documentation for local declarations ([493d76c](https://github.com/tzzs/comment-doc-lens/commit/493d76cdcd3e359de63b7ae4cbc5294f197e0074))
* **resolver:** reject trailing-comment hover docs for local declarations ([ea3a97b](https://github.com/tzzs/comment-doc-lens/commit/ea3a97bc98664cc0a685f1405733555a0ab4f299))
* **resolver:** reject trailing-comment hover docs for local declarations ([#45](https://github.com/tzzs/comment-doc-lens/issues/45)) ([4709c02](https://github.com/tzzs/comment-doc-lens/commit/4709c0298f06285fb6c6b7a39ebed9da6bb46778))
* **scanner:** complete php keyword list and lock default-language behavior ([bc3cc67](https://github.com/tzzs/comment-doc-lens/commit/bc3cc6751c4c8bb3d1c1b2aa699981a6530d1b89))
* **source-comment:** honor anchor declarations and multi-line Go block comments ([#43](https://github.com/tzzs/comment-doc-lens/issues/43)) ([bbae194](https://github.com/tzzs/comment-doc-lens/commit/bbae19419a52cb8a6085d97eb41c29b3307d5037))


### Performance Improvements

* **languages:** anchor source-comment lookups at the definition location ([18cb73d](https://github.com/tzzs/comment-doc-lens/commit/18cb73df44c11727bbdebca8f88e77292ee8f76a))
* **languages:** widen local definition lookback on the cold path ([601e8db](https://github.com/tzzs/comment-doc-lens/commit/601e8dbfe87d4ef5771986c9dd7e948f1942f92d))

## [0.6.3](https://github.com/tzzs/comment-doc-lens/compare/comment-doc-lens-v0.6.2...comment-doc-lens-v0.6.3) (2026-08-07)


### Bug Fixes

* **hints:** join prose paragraphs into inlay summaries ([d9d3b11](https://github.com/tzzs/comment-doc-lens/commit/d9d3b11021591f4178f4eaf38c35a6ee12dc0ea2))

## [0.6.2](https://github.com/tzzs/comment-doc-lens/compare/comment-doc-lens-v0.6.1...comment-doc-lens-v0.6.2) (2026-06-30)


### Bug Fixes

* **hints:** keep documentation hints at line ends ([84215ec](https://github.com/tzzs/comment-doc-lens/commit/84215ec8fedb57ca09cb8f72d1afda087e667821))

## [0.6.1](https://github.com/tzzs/comment-doc-lens/compare/comment-doc-lens-v0.6.0...comment-doc-lens-v0.6.1) (2026-06-27)


### Bug Fixes

* **hints:** suppress definition-line self documentation ([7d4909e](https://github.com/tzzs/comment-doc-lens/commit/7d4909ebdfa256634d4620b806c0080ff0308bfc))

## [0.6.0](https://github.com/tzzs/comment-doc-lens/compare/comment-doc-lens-v0.5.0...comment-doc-lens-v0.6.0) (2026-06-26)


### Features

* **diagnostics:** improve feedback evidence loops ([#29](https://github.com/tzzs/comment-doc-lens/issues/29)) ([e19bbcf](https://github.com/tzzs/comment-doc-lens/commit/e19bbcfcd29ed445c12f3f6c7c10d4c7ea4b4a27))
* **hints:** prioritize candidate ranking ([cc2f4ed](https://github.com/tzzs/comment-doc-lens/commit/cc2f4ed2250c5d828ceee24143050e3b58e62d90))


### Bug Fixes

* **formatter:** filter gopls hover documentation links ([d6731d1](https://github.com/tzzs/comment-doc-lens/commit/d6731d188f51e4e7c8271727ae8dbd25b84e2f76))

## [0.5.0](https://github.com/tzzs/comment-doc-lens/compare/comment-doc-lens-v0.4.2...comment-doc-lens-v0.5.0) (2026-06-16)


### Features

* add multilanguage adapter architecture ([#10](https://github.com/tzzs/comment-doc-lens/issues/10)) ([3c542b1](https://github.com/tzzs/comment-doc-lens/commit/3c542b18911f12c97672ab179a0ed07524d929c0))
* **extension:** add marketplace icon ([#6](https://github.com/tzzs/comment-doc-lens/issues/6)) ([cd30e2a](https://github.com/tzzs/comment-doc-lens/commit/cd30e2ad4e845f030e8f51a4b7e4bc929f7cb3c9))
* improve Comment Doc Lens diagnostics and language evidence ([#21](https://github.com/tzzs/comment-doc-lens/issues/21)) ([3be26c4](https://github.com/tzzs/comment-doc-lens/commit/3be26c4a65073c6d56ba288e4c4d1c80b7d8abf8))
* **inlay-hints:** add opt-in hint interactions ([47a2d16](https://github.com/tzzs/comment-doc-lens/commit/47a2d161aa377ddfb54574b7f365fcca848907bf))
* **inlay-hints:** improve validation and hint filtering ([65272d6](https://github.com/tzzs/comment-doc-lens/commit/65272d6ee7c27f20bd596be7f15f233a99ca866a))
* **inlay-hints:** refine display and go documentation ([0056a2e](https://github.com/tzzs/comment-doc-lens/commit/0056a2e6ebc43e0ab0784ef16a0d98814f7d3e8c))
* **language:** strengthen php fallback coverage ([bef869a](https://github.com/tzzs/comment-doc-lens/commit/bef869a3670971af1ae98e8494e61cc4ae6c3471))
* **status:** add actionable language health guidance ([6fc4168](https://github.com/tzzs/comment-doc-lens/commit/6fc41684e9e38768e7b26e06b58a205dbc82c49f))


### Bug Fixes

* align publish workflow with comment-lens releases ([#17](https://github.com/tzzs/comment-doc-lens/issues/17)) ([0134469](https://github.com/tzzs/comment-doc-lens/commit/013446925c8ffc46645780bb2633597c1ff6706f))
* **extension:** use transparent marketplace icon ([#8](https://github.com/tzzs/comment-doc-lens/issues/8)) ([381c018](https://github.com/tzzs/comment-doc-lens/commit/381c0186abc1b1fbb86a12e56321f9087b18ce8e))
* **inlay-hints:** cover symbol docs and bound lookups ([85ed1b2](https://github.com/tzzs/comment-doc-lens/commit/85ed1b23de12811f1be608031d05058d1a8aefef))
* use unique marketplace display name ([#19](https://github.com/tzzs/comment-doc-lens/issues/19)) ([38ba4e6](https://github.com/tzzs/comment-doc-lens/commit/38ba4e6c94d76b8c7b4111ec5f1ea89d6436f523))

## [0.4.2](https://github.com/tzzs/comment-doc-lens/compare/comment-doc-lens-v0.4.1...comment-doc-lens-v0.4.2) (2026-06-15)


### Bug Fixes

* use unique marketplace display name ([#19](https://github.com/tzzs/comment-doc-lens/issues/19)) ([38ba4e6](https://github.com/tzzs/comment-doc-lens/commit/38ba4e6c94d76b8c7b4111ec5f1ea89d6436f523))

## [0.4.1](https://github.com/tzzs/comment-doc-lens/compare/comment-doc-lens-v0.4.0...comment-doc-lens-v0.4.1) (2026-06-15)


### Bug Fixes

* align publish workflow with comment-doc-lens releases ([#17](https://github.com/tzzs/comment-doc-lens/issues/17)) ([0134469](https://github.com/tzzs/comment-doc-lens/commit/013446925c8ffc46645780bb2633597c1ff6706f))

## [0.4.0](https://github.com/tzzs/comment-doc-lens/compare/comment-doc-lens-v0.3.0...comment-doc-lens-v0.4.0) (2026-06-15)


### Features

* add multilanguage adapter architecture ([#10](https://github.com/tzzs/comment-doc-lens/issues/10)) ([3c542b1](https://github.com/tzzs/comment-doc-lens/commit/3c542b18911f12c97672ab179a0ed07524d929c0))
* **extension:** add marketplace icon ([#6](https://github.com/tzzs/comment-doc-lens/issues/6)) ([cd30e2a](https://github.com/tzzs/comment-doc-lens/commit/cd30e2ad4e845f030e8f51a4b7e4bc929f7cb3c9))
* **inlay-hints:** add opt-in hint interactions ([47a2d16](https://github.com/tzzs/comment-doc-lens/commit/47a2d161aa377ddfb54574b7f365fcca848907bf))
* **inlay-hints:** improve validation and hint filtering ([65272d6](https://github.com/tzzs/comment-doc-lens/commit/65272d6ee7c27f20bd596be7f15f233a99ca866a))
* **inlay-hints:** refine display and go documentation ([0056a2e](https://github.com/tzzs/comment-doc-lens/commit/0056a2e6ebc43e0ab0784ef16a0d98814f7d3e8c))
* **language:** strengthen php fallback coverage ([bef869a](https://github.com/tzzs/comment-doc-lens/commit/bef869a3670971af1ae98e8494e61cc4ae6c3471))
* **status:** add actionable language health guidance ([6fc4168](https://github.com/tzzs/comment-doc-lens/commit/6fc41684e9e38768e7b26e06b58a205dbc82c49f))


### Bug Fixes

* **extension:** use transparent marketplace icon ([#8](https://github.com/tzzs/comment-doc-lens/issues/8)) ([381c018](https://github.com/tzzs/comment-doc-lens/commit/381c0186abc1b1fbb86a12e56321f9087b18ce8e))
* **inlay-hints:** cover symbol docs and bound lookups ([85ed1b2](https://github.com/tzzs/comment-doc-lens/commit/85ed1b23de12811f1be608031d05058d1a8aefef))

## [0.3.0](https://github.com/tzzs/comment-doc-lens/compare/comment-doc-lens-v0.2.1...comment-doc-lens-v0.3.0) (2026-06-14)


### Features

* add multilanguage adapter architecture ([#10](https://github.com/tzzs/comment-doc-lens/issues/10)) ([3c542b1](https://github.com/tzzs/comment-doc-lens/commit/3c542b18911f12c97672ab179a0ed07524d929c0))

## [0.2.1](https://github.com/tzzs/comment-doc-lens/compare/comment-doc-lens-v0.2.0...comment-doc-lens-v0.2.1) (2026-06-12)


### Bug Fixes

* **extension:** use transparent marketplace icon ([#8](https://github.com/tzzs/comment-doc-lens/issues/8)) ([381c018](https://github.com/tzzs/comment-doc-lens/commit/381c0186abc1b1fbb86a12e56321f9087b18ce8e))

## [0.2.0](https://github.com/tzzs/comment-doc-lens/compare/comment-doc-lens-v0.1.0...comment-doc-lens-v0.2.0) (2026-06-12)


### Features

* **extension:** add marketplace icon ([#6](https://github.com/tzzs/comment-doc-lens/issues/6)) ([cd30e2a](https://github.com/tzzs/comment-doc-lens/commit/cd30e2ad4e845f030e8f51a4b7e4bc929f7cb3c9))

## [0.1.0](https://github.com/tzzs/comment-doc-lens/compare/comment-doc-lens-v0.0.5...comment-doc-lens-v0.1.0) (2026-06-12)


### Features

* **inlay-hints:** improve validation and hint filtering ([65272d6](https://github.com/tzzs/comment-doc-lens/commit/65272d6ee7c27f20bd596be7f15f233a99ca866a))
* **inlay-hints:** refine display and go documentation ([0056a2e](https://github.com/tzzs/comment-doc-lens/commit/0056a2e6ebc43e0ab0784ef16a0d98814f7d3e8c))


### Bug Fixes

* **inlay-hints:** cover symbol docs and bound lookups ([85ed1b2](https://github.com/tzzs/comment-doc-lens/commit/85ed1b23de12811f1be608031d05058d1a8aefef))

## 0.0.5

- Prepare Comment Doc Lens for Marketplace and Open VSX release automation.
