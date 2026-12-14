# dynamic-tools-promote

把 **Kimi 动态加载工具**（Dynamically Loaded Tools）声明从 `messages[]` 提取并合并到请求顶层 `tools` 字段。

## 解决的问题

Moonshot 官方支持一种「动态加载工具」写法——把工具定义塞进 `messages` 数组里的一条 `system` 消息：

```json
{
  "model": "kimi-k3.1-pro",
  "messages": [
    { "role": "system", "content": "You are Kimi..." },
    { "role": "user", "content": "帮我计算一下 23 * 47 的结果。" },
    { "role": "system", "tools": [ /* 工具定义 */ ] }
  ]
}
```

官方文档：<https://platform.kimi.com/docs/guide/use-dynamic-tool-loading>

**设计要求**：那条 `system` 消息不能携带 `content` 字段。

### 但多数中转上游不支持

实测多个中转上游（echostack、codex789 等）只读取**顶层 `tools`** 字段，
对 `messages` 内的 `tools` 声明**静默丢弃**，导致：

- 模型看不到工具定义
- `tool_choice: "required"` 失去作用对象（要求调工具，但没有工具可调）
- 模型直接口算出答案，不产生任何 `tool_calls`
- 客户侧「必须至少调用一个工具」的校验失败

## 插件做什么

```
请求到达
  ↓
[ingress] 扫描 messages[]
  ↓ 发现带 tools 的条目
  倒序删除这些条目的 tools（有 content 时只删 tools，无 content 时整条删除）
  ↓
  把收集到的 tools 合并到顶层 tools
  ↓
返回 JSON Patch，NewAPI 应用后转发
```

### 关键设计

- **倒序删除**：先删索引大的，避免删除后索引偏移
- **有 content 时只摘 `tools` 字段**：防止误删客户内容
- **无 content 时整条删除**：避免留下 `{"role":"system"}` 这样的空消息（部分上游会拒绝）
- **追加而非覆盖**：客户原本就有顶层 `tools` 时做合并，不丢弃

## 副作用

因为工具定义被提升到顶层，**动态加载原本的「省 token + 保留前缀缓存」优势会失去**——
每个请求仍会携带完整工具定义。

如果客户的工具库很大、对 token 成本敏感，需要权衡。

## 实测效果

测试请求（官方示例原文）：

```json
{
  "model": "kimi-k3.1-pro",
  "messages": [
    { "role": "system", "content": "You are Kimi..." },
    { "role": "user", "content": "帮我计算一下 23 * 47 的结果。" },
    { "role": "system", "tools": [ Calculator 工具定义 ] }
  ],
  "tool_choice": "required"
}
```

| 状态 | 结果 |
|---|---|
| **插件未启用** | `tool_calls = 0`，模型直接口算 `23 × 47 = 1081` |
| **插件启用** | `tool_calls = 1`，正确调用 `Calculator({"expr": "23 * 47"})`，`finish_reason = tool_calls` |

连测 5 次全部成功。

## 安装

```bash
napi plugin-upload ./plugin.js
napi plugin-activate dynamic-tools-promote 1.0.0
```

然后在管理 API 创建实例：

```json
{
  "id": "rp_dyntools",
  "name": "动态工具提升",
  "plugin": "dynamic-tools-promote",
  "enabled": true,
  "global": false,
  "groups": ["kimi-k3.1", "k3独享-七牛", "k3独享", "kimi独享", "kimi"],
  "models": ["kimi-k3.1-pro", "kimi-k3.1-pro-highspeed", "kimi-k3"],
  "config": {}
}
```

## 兼容性说明

插件本身对模型无要求，只做消息结构变换。但**只在同时满足以下条件时才有意义**：

1. 客户使用 `messages[]` 内的 `tools` 声明（动态加载写法）
2. 上游只读顶层 `tools`（否则插件是多余的，但不会造成错误）

若上游原生支持动态加载，插件会把 tools 提升到顶层，行为等价，无副作用。

## 版本

- **1.0.0**（初始版本）
  - 支持动态工具提取与顶层合并
  - 正确处理有/无 `content` 两种情况
  - 倒序删除避免索引偏移

## 源文件 hash

```
sha256: fd82dcc753ee865b0bf0f2c9007cc5f85b469877aa8f5d17946db2f1d2d491f9
```
