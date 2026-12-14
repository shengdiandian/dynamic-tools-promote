---
changelogVersion: 1
plugin: "shengdiandian_dyntools"
version: "1.0.1"
locale: "en"
translations:
  zh-CN: CHANGELOG.zh-CN.md
---
# Changelog

## [1.0.1]

### Added

- Requests that declare tools inside `messages` now reach upstreams that only read the top-level `tools` field, so `tool_choice: "required"` produces a real tool call instead of a silent answer.
- Tools already present at the top level are merged with the extracted ones instead of being replaced.

### Changed

- The plugin key is now `shengdiandian_dyntools`, shortened to stay within the gateway's 30-character limit.
- The usage guide now documents the supported models, the channel setup and the token cost of promoting tools.

### Migration

- Gateways that installed version 1.0.0 must change the `plugin` field of their plugin instance to `shengdiandian_dyntools`, otherwise the instance matches no installed plugin.
