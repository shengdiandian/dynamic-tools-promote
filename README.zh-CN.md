---
locale: zh-CN
---
# dynamic-tools-promote

把客户端写在 `messages` 里的工具定义提升到请求顶层的 `tools` 字段，让只读取顶层字段的上游也能看到这些工具。

## 解决的问题

Kimi 文档里有一种动态加载工具的写法：工具定义作为 `system` 消息放在 `messages` 数组中，且这条消息不带 `content`。很多 OpenAI 兼容的中转上游只读顶层 `tools`，会把 `messages` 里的这份副本静默丢弃。于是模型没有可调用的工具，`tool_choice: "required"` 无对象可约束，模型直接凭记忆作答，不返回 `tool_calls`。

本插件在请求离开网关之前改写请求：把工具从 `messages` 中取出并合并进顶层 `tools`，同时删除被取空的消息条目。

## 渠道设置

这是请求处理插件，不是任务插件。它不修改任何渠道的类型、接口地址或密钥。

1. 在网关上安装插件，打开实例页面。
2. 创建实例，并绑定需要改写的分组和模型。只绑定 `kimi-k3.1-pro` 的实例不会影响其他模型。
3. 想先观察请求可以先不启用实例；确认后再启用。

只有当请求的分组和模型都在实例上列出时才会匹配。实例的 `groups` 和 `models` 都留空并打开全局开关时，作用于所有请求。

插件对渠道没有额外要求：不需要加请求头、不改密钥格式、不改 Base URL。它只要求上游接受顶层 `tools` 字段，这是所有 OpenAI 兼容中转的基本能力。

## 模型与接口

| 接口 | 模型 |
| --- | --- |
| `POST /v1/chat/completions` | `kimi-k3.1-pro`、`kimi-k3.1-pro-highspeed`、`kimi-k3` |

插件只检查请求体，本身不限制模型。请在实例中列出需要作用的模型。流式和非流式请求处理方式完全相同，因为改写只发生在请求体上。

## 计费

插件不上报任何用量字段，也不单独收费，只改变请求的形状。

启用前需要知道一个成本影响：放在 `messages` 里的工具定义由模型按需加载，而顶层 `tools` 会在每个请求中完整发送。因此提升之后，每次调用的输入 token 会增加工具定义所占的部分。

| 请求形态 | 输入 token |
| --- | --- |
| 工具在 `messages` 内，插件未启用 | 只有模型实际加载的部分 |
| 工具已提升到顶层，插件启用 | 每个请求都带完整工具定义 |

按渠道正常的输入 token 价格计费即可，插件不需要单独的价格字段。如果客户端工具库很大且对输入成本敏感，建议先测量差异再全局启用实例。

## 示例

按动态加载工具的写法发送请求，客户端不需要任何改动。

    curl https://gateway.example.com/v1/chat/completions \
      -H "Authorization: Bearer sk-..." \
      -H "Content-Type: application/json" \
      -d '{
        "model": "kimi-k3.1-pro",
        "messages": [
          {"role": "system", "content": "You are Kimi."},
          {"role": "user", "content": "23 乘以 47 等于多少？"},
          {"role": "system", "tools": [{"type": "function", "function": {"name": "Calculator", "description": "计算数学表达式", "parameters": {"type": "object", "properties": {"expr": {"type": "string"}}, "required": ["expr"]}}}]}
        ],
        "tool_choice": "required",
        "max_tokens": 150
      }'

网关发给上游时，工具已被提升到顶层：

    {
      "model": "kimi-k3.1-pro",
      "messages": [
        {"role": "system", "content": "You are Kimi."},
        {"role": "user", "content": "23 乘以 47 等于多少？"}
      ],
      "tools": [
        {"type": "function", "function": {"name": "Calculator", "description": "计算数学表达式", "parameters": {"type": "object", "properties": {"expr": {"type": "string"}}, "required": ["expr"]}}}
      ],
      "tool_choice": "required",
      "max_tokens": 150
    }

生效后的响应会带上工具调用：

    {
      "choices": [{
        "message": {
          "role": "assistant",
          "content": "",
          "tool_calls": [{"id": "call_...", "type": "function", "function": {"name": "Calculator", "arguments": "{\"expr\":\"23 * 47\"}"}}]
        },
        "finish_reason": "tool_calls"
      }]
    }

## 限制

- 一条消息同时带工具和非空 `content` 时，只摘掉 `tools` 字段并保留内容，客户端文本不会被丢弃。
- 一条消息带工具但没有 `content` 时会被整条删除，因为多个上游会拒绝空的 `system` 消息。
- 已经使用顶层 `tools` 字段的请求，以及原生支持动态加载形式的上游，会原样通过；插件对它们不产生任何改写。
- 插件不会重排、重命名或修改工具定义，也不会改动 `tool_choice`。
