---
translations:
  zh-CN: README.zh-CN.md
---
# dynamic-tools-promote

Promotes tools that a client declares inside `messages` to the request's top-level `tools` field, so upstreams that only read the top-level field can see them.

## What it fixes

Kimi documents a dynamic tool loading form in which the tool definitions travel as a `system` message inside the `messages` array, with no `content` on that message. Many OpenAI-compatible upstream relays only read the top-level `tools` field and silently discard the copy inside `messages`. The model then has no tools to call, so `tool_choice: "required"` has nothing to enforce and the model answers from memory instead of producing a `tool_calls` array.

This plugin rewrites the request before it leaves the gateway: the tools are lifted out of `messages` and merged into the top-level `tools`, and the emptied message entries are removed.

## Channel setup

This is a request processing plugin, not a task plugin. It does not change the channel type, the API address or the credentials of any channel.

1. Install the plugin on the gateway and open its instances page.
2. Create an instance and bind it to the groups and models that should be rewritten. An instance restricted to `kimi-k3.1-pro` leaves every other model untouched.
3. Leave the instance disabled if you want to inspect requests first; enable it when you are ready.

Requests only match an instance when both their group and their model are listed on it. An instance with empty `groups` and `models` combined with the global switch applies to every request.

The plugin needs nothing from the channel: no header, no key format, no base URL change. It only requires that the upstream accepts the top-level `tools` field, which every OpenAI-compatible relay does.

## Models and endpoints

| Endpoint | Models |
| --- | --- |
| `POST /v1/chat/completions` | `kimi-k3.1-pro`, `kimi-k3.1-pro-highspeed`, `kimi-k3` |

The plugin inspects the request body and does not restrict the model by itself. List the models you want it to act on in the instance. Streaming and non-streaming requests are handled the same way, because only the request body is rewritten.

## Billing

The plugin reports no usage facts of its own and charges nothing. It only changes the shape of the request.

One cost effect is worth knowing before you enable it. Tool definitions placed inside `messages` are loaded on demand by the model, while tools at the top level are sent in full on every request. Promoting them therefore raises the input token count of each call by the size of the tool definitions.

| Request shape | Input tokens |
| --- | --- |
| Tools inside `messages`, plugin off | Only what the model loads |
| Tools promoted to the top level, plugin on | Full tool definitions on every request |

Bill this through the channel's normal input token price; no separate price field is needed for the plugin. If a client keeps a large tool library and is sensitive to input cost, measure the difference before enabling the instance globally.

## Example

Send the request in the dynamic tool loading form. The client needs no change.

    curl https://gateway.example.com/v1/chat/completions \
      -H "Authorization: Bearer sk-..." \
      -H "Content-Type: application/json" \
      -d '{
        "model": "kimi-k3.1-pro",
        "messages": [
          {"role": "system", "content": "You are Kimi."},
          {"role": "user", "content": "What is 23 * 47?"},
          {"role": "system", "tools": [{"type": "function", "function": {"name": "Calculator", "description": "Evaluates a math expression", "parameters": {"type": "object", "properties": {"expr": {"type": "string"}}, "required": ["expr"]}}}]}
        ],
        "tool_choice": "required",
        "max_tokens": 150
      }'

The gateway sends it upstream with the tools lifted to the top level:

    {
      "model": "kimi-k3.1-pro",
      "messages": [
        {"role": "system", "content": "You are Kimi."},
        {"role": "user", "content": "What is 23 * 47?"}
      ],
      "tools": [
        {"type": "function", "function": {"name": "Calculator", "description": "Evaluates a math expression", "parameters": {"type": "object", "properties": {"expr": {"type": "string"}}, "required": ["expr"]}}}
      ],
      "tool_choice": "required",
      "max_tokens": 150
    }

A working instance answers with a tool call:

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

## Limits

- A message entry that carries tools and also has non-empty `content` keeps its content and loses only the `tools` field, so client text is never dropped.
- A message entry that carries tools and has no `content` is removed entirely, because several upstreams reject an empty `system` message.
- Requests that already use the top-level `tools` field, and upstreams that natively understand the dynamic form, pass through unchanged; the plugin produces no edit for them.
- The plugin does not reorder, rename or modify tool definitions, and does not touch `tool_choice`.
