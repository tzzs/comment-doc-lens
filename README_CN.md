<p align="center">
  <img src="assets/icon.png" alt="Comment Doc Lens 图标" width="96" height="96">
</p>

<h1 align="center">Comment Doc Lens</h1>

<p align="center">
  在 VS Code 引用处以内联提示展示定义注释与符号文档。
</p>

<p align="center">
  简体中文 | <a href="README.md">English</a>
</p>

<p align="center">
  <a href="https://github.com/tzzs/comment-doc-lens">
    <img alt="GitHub 仓库" src="https://img.shields.io/badge/GitHub-Repository-181717?logo=github">
  </a>
  <a href="https://github.com/tzzs/comment-doc-lens/issues">
    <img alt="反馈问题" src="https://img.shields.io/badge/Report-Issue-0969da?logo=github">
  </a>
</p>

<p align="center">
  <img src="assets/social-preview.png" alt="Comment Doc Lens 在 VS Code 中展示内联符号文档的预览图">
</p>

## 演示

| 开启前 | 开启后 |
| --- | --- |
| <img src="assets/demo-before.png" alt="开启 Comment Doc Lens 前的 VS Code 编辑器"> | <img src="assets/demo-after.png" alt="开启 Comment Doc Lens 后在引用行尾展示内联文档提示"> |

## 为什么需要它

Comment Doc Lens 把有用的定义文档放回你正在阅读的代码旁边。只要引用到的符号带有文档注释、JSDoc、docstring、Javadoc、PHPDoc，或语言服务能够返回有价值的 hover 文档，扩展就会把第一条有用摘要展示在当前行末尾。

它面向阅读和理解代码，不会修改源文件。Comment Doc Lens 不生成注释、不重写代码、不高亮 TODO，也不索引注释锚点。

## 它展示什么

Comment Doc Lens 会扫描当前可见的标识符，调用 VS Code 当前语言服务的 hover 与 definition 能力，然后把简洁的文档摘要渲染成 inlay hint。

适合这些场景：

- 阅读带有文档的函数、常量、变量、方法、枚举成员和对象属性。
- 不跳转离开当前文件，也能看到定义处的说明。
- 保持提示短小、只展示信息，并且默认不附带跳转交互。
- 检查当前语言服务是否能提供可用文档。

提示默认显示在行尾，避免插入到表达式中间。同一行的所有摘要默认共享 120 个字符，前缀 `// ` 不计入上限。

## 语言支持

| 等级 | 语言 | 说明 |
| --- | --- | --- |
| 稳定推荐 | Go、TypeScript、JavaScript、TSX、JSX、Python、Java、Rust、PHP | 推荐日常使用，已有测试、fixture、文档说明，并在适用时提供 fallback。 |
| 实验支持 | C#、Ruby、Kotlin、Swift、C、C++ | 已可使用，但更依赖推荐语言扩展、项目索引和后续真实语言服务验证。 |

非内置语言建议安装对应的推荐扩展。Go 推荐官方 Go 扩展和 `gopls`；Python 推荐 Python 扩展和 Pylance；Rust 推荐 rust-analyzer。

完整支持等级、文档来源能力、推荐依赖、fallback 策略和验证状态见 [语言支持矩阵](docs/language-support.md)。

## 命令

| 命令 | 用途 |
| --- | --- |
| `Comment Doc Lens: Toggle` | 开启或关闭内联文档提示。 |
| `Comment Doc Lens: Refresh` | 清理缓存并刷新提示。 |
| `Comment Doc Lens: Show Language Status` | 检查当前文件语言服务是 ready、degraded、missing dependency 还是 unknown。 |
| `Comment Doc Lens: Diagnose Workspace` | 扫描代表性工作区文件并输出语言服务健康报告。 |
| `Comment Doc Lens: Copy Diagnostics for Issue` | 复制最近诊断事件，生成可粘贴到 GitHub issue 的 Markdown。 |
| `Comment Doc Lens: Explain Hidden Hint` | 解释当前行为什么没有显示内联文档提示。 |
| `Comment Doc Lens: Open Sample Gallery` | 打开代表性的内联文档示例。 |

快捷键：编辑器获得焦点时，`Ctrl+Alt+D`（macOS 为 `Cmd+Alt+D`）可以切换 Comment Doc Lens 的启用状态。在 `Ctrl+Alt` 等同于 AltGr 的 Windows/Linux 键盘布局下，该快捷键可能影响特殊字符输入；如有冲突，可在键盘快捷方式设置中改绑或移除。

## 平台支持

Comment Doc Lens 目前在桌面版 VS Code 上运行。扩展声明了 `browser` 入口和 `extensionKind: ["workspace"]`，具备在 `vscode.dev` 等 Web 宿主中加载的条件，但 Web 场景尚未验证：inlay hints 目前只对 `file` scheme 的文档注册，vscode.dev 支持属于待验证状态，暂不作为对外宣传能力。

## 语言服务状态

在命令面板运行 `Comment Doc Lens: Show Language Status` 可以检查当前文件。状态检查会验证推荐扩展、hover 输出、definition 输出，以及当前 adapter 是否具备源码注释 fallback。

- `ready`：语言服务能够提供可用文档。
- `missingDependency`：推荐扩展未安装或未启用。
- `degraded`：语言服务存在，但 hover 或 definition 输出暂时不够有用。
- `unknown`：Comment Doc Lens 无法判断当前语言服务状态。

如果状态是 `missingDependency`，请安装或启用提示中的推荐扩展。如果状态是 `degraded`，请把光标放在带文档的符号上，并确认项目索引已经完成。

`sourceFallback=true` 表示 adapter 可以在 hover 缺失时尝试读取定义附近的源码注释，但它不能替代推荐语言扩展。Java、C# 或其他外部语言服务未安装时，`missingDependency` 加 `sourceFallback=true` 是预期状态。真实项目请安装提示中的扩展和工具链；手工同文件 fixture 请确认光标在调用点、运行 `Comment Doc Lens: Refresh`，并使用最新安装的 VSIX。

反馈缺失提示前，请先运行 `Comment Doc Lens: Show Language Status`、`Comment Doc Lens: Explain Hidden Hint` 和 `Comment Doc Lens: Copy Diagnostics for Issue`。缺失提示 issue 模板会要求粘贴这些输出，方便维护者区分配置、语言服务、fallback 和超时问题，同时不需要收集源码。

## 配置项

| 配置 | 用途 |
| --- | --- |
| `commentDocLens.enabled` | 开启 Comment Doc Lens。 |
| `commentDocLens.languages` | 指定 Comment Doc Lens 运行的已注册 adapter 语言。 |
| `commentDocLens.languageOverrides` | 按语言开启或关闭 Comment Doc Lens。 |
| `commentDocLens.maxHintsPerRequest` | 限制单次 inlay hint 请求生成的提示数量。 |
| `commentDocLens.maxHintsPerLine` | 候选优先级排序后，限制同一行展示的提示数量。 |
| `commentDocLens.maxLineLength` | 跳过过长的生成代码或压缩代码行。 |
| `commentDocLens.maxHintLength` | 每行提示的总字符上限，包含符号名和分隔符，不含前缀。 |
| `commentDocLens.maxHintLines` | 行内摘要最多考虑的文档行数。优先使用文档第一段。 |
| `commentDocLens.minimumDocumentationWords` | 过滤过短、低信号的摘要。 |
| `commentDocLens.minIdentifierLength` | 忽略过短标识符，除非文档带有定义位置。 |
| `commentDocLens.preferPropertyTail` | 在 `foo.bar.baz` 这类属性链中优先取末尾标识符。 |
| `commentDocLens.dedupeLineHints` | 去重同一行上的重复摘要。 |
| `commentDocLens.resolveTimeoutMs` | 限制单次文档查询耗时。 |
| `commentDocLens.maxCacheEntries` | 限制 resolver 缓存规模。 |
| `commentDocLens.hintPrefix` | 自定义摘要前缀。 |
| `commentDocLens.enableHintInteractions` | 可选开启 inlay hint tooltip 和定义位置跳转。 |

同一行有多个符号时，优先显示调用目标和成员。例如，`formatState(Paid)` 可以显示为 `// formatState: 格式化订单列表中的状态。 | Paid: 已付清。`。短摘要会把剩余空间留给长摘要。`…` 表示摘要已截短，`+1` 表示还折叠了一条说明。

开启 `commentDocLens.enableHintInteractions` 后，悬停在各段摘要上可以阅读完整文档。语言服务提供定义位置时，可以从对应摘要跳转。悬停在 `+N` 上可以查看折叠的说明。交互默认关闭。

## 已知限制

Comment Doc Lens 只在已注册 adapter 语言的 `file` 文档中运行，并且受配置开关控制。覆盖范围和文案质量取决于各语言服务的 hover 与 definition provider。

当 hover 没有可用文档时，带 source fallback 的 adapter 可以读取定义附近的前置源码注释。超时处理可以避免展示过期提示，但已经发出的 VS Code command 调用无法被扩展强制取消。

## 开发

```bash
npm install
npm run compile
npm test
```

发布前建议运行：

```bash
npm run compile
npm test
npm run package
```

本地 VS Code/Electron 宿主可用时，运行 `npm run test:integration`。可通过 `VSCODE_EXECUTABLE_PATH` 指定已安装的可执行文件。单独运行 `COMMENT_DOC_LENS_BENCHMARK=1 npm run test:integration` 可在 TypeScript 服务预热后测量 15 次清空插件缓存的请求、500 次同一范围的重复请求和 50 次编辑器命令，输出中位数和 P95。编辑器命令包含宿主间通信，所有计时均不含屏幕绘制。

## 链接

- [English README](README.md)
- [语言支持矩阵](docs/language-support.md)
- [示例库](docs/sample-gallery.md)
- [不生成注释的行内文档](docs/articles/inline-docs-without-generating-comments.md)
- [维护指标](docs/maintenance-metrics.md)
- [发布质量清单](docs/release-quality-checklist.md)
- [更新日志](CHANGELOG.md)
- [MIT License](LICENSE)
