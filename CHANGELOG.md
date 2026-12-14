# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.0.1] - 2026-12-14

### Changed

- `meta.key` 由 `dynamic-tools-promote` 改为 `shengdiandian_dynamic-tools-promote`，符合 GitHub 插件仓库命名规范
- `meta.author` 由 `多栈科技` 改为 `DZAI`
- 补全 README：支持范围、渠道配置要求、计费说明、完整请求示例
- 新增 CHANGELOG.md

### Notes

- 本次仅元数据与文档变更，插件逻辑与 1.0.0 完全一致
- **升级需同步更新插件实例的 `plugin` 字段**，否则实例将无法匹配到插件

## [1.0.0] - 2026-12-13

### Added

- 初始版本
- 从 `messages[]` 中提取带 `tools` 的条目并合并到请求顶层 `tools` 字段
- 倒序删除消息条目内的 `tools`，避免删除后索引偏移
- 有 `content` 时只摘除 `tools` 字段，无 `content` 时整条删除
- 客户端已有顶层 `tools` 时追加合并而非覆盖
- 兼容上游原生支持动态加载的场景（不会产生额外 patch）
- 兼容客户端直接使用顶层 `tools` 的场景（检测不到目标条目时不动作）

### 实测

- 未启用：`tool_calls = 0`，模型直接口算 `23 × 47 = 1081`
- 启用后：`tool_calls = 1`，正确调用 `Calculator({"expr": "23 * 47"})`，`finish_reason = tool_calls`
- 连测 5 次全部成功
