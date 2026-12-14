# newapi-plugins

NewAPI / one-api 兼容网关的自定义请求插件集合。

所有插件均遵循 NewAPI 的 request plugin 契约（`export const meta` + `export function ingress/outbound`），
通过 `napi plugin-upload` 上传、`napi plugin-activate` 激活，无需修改 NewAPI 源码。

## 插件列表

| 插件 | 版本 | 作用 |
|---|---|---|
| [dynamic-tools-promote](./dynamic-tools-promote/) | 1.0.0 | 把 Kimi 动态加载工具（`messages[]` 内的 `tools` 声明）提取并合并到请求顶层 `tools`，兼容只读顶层 `tools` 的上游渠道 |

## 安装

```bash
# 上传
napi plugin-upload ./dynamic-tools-promote/plugin.js

# 激活（版本号以上传输出为准）
napi plugin-activate dynamic-tools-promote 1.0.0

# 创建实例（通过管理 API）
curl -X PUT "$SITE/api/request_plugin/instances" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"instances":[ ... ]}'
```

## 插件实例配置

请求插件需要**实例**才会生效，实例通过 `PUT /api/request_plugin/instances` 管理
（注意：不能用 `/api/option/` 改，接口会返回
`Request plugin instances cannot be changed through the general settings API`）。

实例字段：

```json
{
  "id": "rp_dyntools",
  "name": "动态工具提升",
  "plugin": "dynamic-tools-promote",
  "enabled": true,
  "global": false,
  "groups": ["kimi-k3.1", "k3独享", "kimi独享", "kimi"],
  "models": ["kimi-k3.1-pro", "kimi-k3.1-pro-highspeed", "kimi-k3"],
  "config": {}
}
```

- `groups`：生效的分组，空数组 + `global: true` 表示全局
- `models`：生效的模型名
- `config`：插件自定义配置（各插件自行定义）

## 调试要点

1. **插件热加载**：激活后新请求即生效，无需重启容器（实测验证）
2. **验证版本**：查最新日志的 `other.admin_info.request_plugins[].version`
3. **查看改动**：`other.request_plugins[].changes[]` 记录每次 JSON Patch 的 `op/path/value`
4. **请求插件阶段**：
   - `ingress`：请求进入时（可改请求体）
   - `outbound`：发往上游前（可改请求体/头）
   - `egress`：响应返回时（**只读**，不能改响应体）

## 许可

私有仓库，仅供本站运维使用。
