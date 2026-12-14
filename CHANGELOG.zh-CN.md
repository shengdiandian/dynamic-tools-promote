---
changelogVersion: 1
plugin: "shengdiandian_dyntools"
version: "1.0.1"
locale: "zh-CN"
---
# Changelog

## [1.0.1]

### Added

- 在 `messages` 内声明工具的请求，现在能送达只读取顶层 `tools` 字段的上游，`tool_choice: "required"` 会真正触发工具调用，而不是让模型直接作答。
- 请求顶层已有的 `tools` 会与提取出的工具合并，不再被覆盖。

### Changed

- 插件 key 改为 `shengdiandian_dyntools`，缩短以符合网关 30 字符的上限。
- 使用说明补充了支持的模型、渠道配置方式和提升工具带来的 token 成本。

### Migration

- 已安装 1.0.0 的网关需要把插件实例的 `plugin` 字段改为 `shengdiandian_dyntools`，否则实例匹配不到任何已安装插件。
