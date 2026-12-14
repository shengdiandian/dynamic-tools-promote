# dynamic-tools-promote

把 **Kimi 动态加载工具**（Dynamically Loaded Tools）声明从 `messages[]` 提取并合并到请求顶层 `tools` 字段，让只读顶层 `tools` 的上游渠道也能正常看到工具定义。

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

官方文档（<https://platform.kimi.com/docs/guide/use-dynamic-tool-loading>）要求：那条 `system` 消息**不能携带 `content` 字段**。

### 但多数中转上游不支持

实测多个中转上游（echostack、codex789 等）只读取**顶层 `tools`** 字段，对 `messages` 内的 `tools` 声明**静默丢弃**，导致：

- 模型看不到工具定义
- `tool_choice: "required"` 失去作用对象（要求调工具，但没有工具可调）
- 模型直接口算出答案，不产生任何 `tool_calls`
- 客户端「必须至少调用一个工具」的校验失败

## 支持范围

| 项目 | 范围 |
|---|---|
| **接口** | `POST /v1/chat/completions`（OpenAI 兼容格式） |
| **模型** | `kimi-k3.1-pro`、`kimi-k3.1-pro-highspeed`、`kimi-k3`（凡使用动态加载写法的模型均可，插件不限制模型） |
| **请求阶段** | `ingress`（请求进入网关时改写，失败不影响上游调用） |
| **非流式** | 支持 |
| **流式** | 支持（请求侧改写，与 `stream` 取值无关） |

## 渠道配置要求

插件只做请求体结构变换，对上游渠道要求很低，但**必须满足**：

1. **渠道声明了对应模型**：渠道 `models` 字段需包含客户端请求的模型名（如 `kimi-k3.1-pro`）
2. **上游接受顶层 `tools`**：这是几乎所有 OpenAI 兼容渠道的基本能力
3. **渠道在实例的 `groups` 内**：只有匹配分组/模型的请求才会经过该插件

渠道侧**无需**做任何特殊配置（不需要改 base_url、不需要加 header、不需要自定义映射）。

### 插件实例配置

插件需要**实例**才生效，通过 `PUT /api/request_plugin/instances` 管理：

```json
{
  "id": "rp_dyntools",
  "name": "动态工具提升",
  "plugin": "shengdiandian_dynamic-tools-promote",
  "enabled": true,
  "global": false,
  "groups": ["kimi-k3.1", "k3独享-七牛", "k3独享", "kimi独享", "kimi"],
  "models": ["kimi-k3.1-pro", "kimi-k3.1-pro-highspeed", "kimi-k3"],
  "config": {}
}
```

字段说明：

| 字段 | 说明 |
|---|---|
| `groups` | 生效的令牌/用户分组。留空数组 + `global: true` 表示全局生效 |
| `models` | 生效的模型名。留空数组表示全模型 |
| `config` | 本插件无配置项，固定 `{}` |

> **注意**：实例不能用 `/api/option/` 修改，接口会返回
> `Request plugin instances cannot be changed through the general settings API`。
> 必须走 `PUT /api/request_plugin/instances`。

## 计费说明

**插件本身不产生额外费用**，计费完全由上游模型调用决定。但要注意一个**副作用**：

| 状态 | 输入 token | 说明 |
|---|---|---|
| **未启用插件** | 工具定义留在 `messages` 内，按普通消息计费 | 动态加载的「按需加载」优势保留，但**工具不可用** |
| **启用插件** | 工具定义被提升到顶层 `tools`，**每个请求都完整携带** | 工具可用，但**失去动态加载的省 token 优势** |

**如果工具体量很大、客户端对 token 成本敏感，需要权衡。**

插件不改变 `max_tokens`、不注入内容、不修改响应，因此不会造成隐性扣费。

## 请求示例

### 动态加载写法（客户端原样发送，无需改动）

```bash
curl https://your-gateway.example.com/v1/chat/completions \
  -H "Authorization: Bearer sk-your-token" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "kimi-k3.1-pro",
    "messages": [
      { "role": "system", "content": "You are Kimi, a helpful assistant." },
      { "role": "user", "content": "帮我计算一下 23 * 47 的结果。" },
      {
        "role": "system",
        "tools": [
          {
            "type": "function",
            "function": {
              "name": "Calculator",
              "description": "计算数学表达式",
              "parameters": {
                "type": "object",
                "properties": {
                  "expr": { "type": "string", "description": "要计算的表达式" }
                },
                "required": ["expr"]
              }
            }
          }
        ]
      }
    ],
    "tool_choice": "required",
    "max_tokens": 150
  }'
```

### 插件改写后的实际发给上游的请求

```json
{
  "model": "kimi-k3.1-pro",
  "messages": [
    { "role": "system", "content": "You are Kimi, a helpful assistant." },
    { "role": "user", "content": "帮我计算一下 23 * 47 的结果。" }
  ],
  "tools": [
    {
      "type": "function",
      "function": {
        "name": "Calculator",
        "description": "计算数学表达式",
        "parameters": { "type": "object", "properties": { "expr": { "type": "string" } }, "required": ["expr"] }
      }
    }
  ],
  "tool_choice": "required",
  "max_tokens": 150
}
```

### 期望响应

```json
{
  "id": "chatcmpl-...",
  "model": "kimi-k3.1-pro",
  "choices": [{
    "index": 0,
    "message": {
      "role": "assistant",
      "content": "",
      "tool_calls": [{
        "id": "call_...",
        "type": "function",
        "function": { "name": "Calculator", "arguments": "{\"expr\":\"23 * 47\"}" }
      }]
    },
    "finish_reason": "tool_calls"
  }]
}
```

## 实现细节

```
请求到达
  ↓
[ingress] 扫描 messages[]
  ↓ 发现带 tools 的条目
  倒序删除这些条目的 tools
    · 有 content → 只删 tools 字段，保留消息
    · 无 content → 整条删除（避免留下空 system 消息被上游拒）
  ↓
  把收集到的 tools 合并到顶层 tools
    · 客户端已有顶层 tools → 追加合并，不覆盖
  ↓
返回 JSON Patch，网关应用后转发
```

**关键设计**：

- **倒序删除**：先删索引大的，避免删除后索引偏移
- **有 content 时只摘 `tools`**：防止误删客户内容
- **无 content 时整条删除**：避免 `{"role":"system"}` 空消息（部分上游会拒绝空 content）
- **追加而非覆盖**：客户原本就有顶层 `tools` 时做合并，不丢弃

## 实测效果

测试请求（官方示例原文，`tool_choice: "required"`）：

| 状态 | 结果 |
|---|---|
| **插件未启用** | `tool_calls = 0`，模型直接口算 `23 × 47 = 1081` |
| **插件启用** | `tool_calls = 1`，正确调用 `Calculator({"expr": "23 * 47"})`，`finish_reason = tool_calls` |

连测 5 次全部成功。

## 兼容性

插件对模型无要求，只做消息结构变换。以下两种情况都不会出错：

- **上游原生支持动态加载**：tools 被提升到顶层，行为等价，无副作用
- **客户端本来就用顶层 tools**：检测不到 `messages` 内的 tools，插件不产生任何 patch

## 安装

```bash
# 上传
napi plugin-upload ./plugin.js

# 激活（版本号必须与 release 标签一致）
napi plugin-activate shengdiandian_dynamic-tools-promote 1.0.1
```

然后按上文「插件实例配置」创建实例。

## 许可

MIT
