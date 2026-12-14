export const meta = {
  apiVersion: 1,
  key: "shengdiandian_dynamic-tools-promote",
  name: { en: "Promote dynamic tools", zh: "动态工具提升" },
  description: {
    en: "Moves tools declared inside messages[] (Kimi dynamic tool loading) into the top-level tools field, so upstreams that only read top-level tools can still see them",
    zh: "把 Kimi 动态加载工具（messages 内的 system.tools 声明）提取并合并到请求顶层 tools 字段，兼容只读顶层 tools 的上游渠道",
  },
  version: "1.0.1",
  author: { name: "DZAI" },
  website: "https://api.xaqianhao.com",
};

function isPlainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function hasNonEmptyContent(m) {
  if (!Object.prototype.hasOwnProperty.call(m, "content")) return false;
  const c = m.content;
  if (c === null || c === undefined || c === "") return false;
  if (Array.isArray(c) && c.length === 0) return false;
  return true;
}

// 动态加载工具：{} 内 role=system 且带 tools 数组
// 官方约定与该条消息不得同时携带 content；这里对两种情形都做安全处理。
export function ingress(ctx, req) {
  const body = req.body;
  if (!isPlainObject(body)) return { action: "continue" };

  const msgs = body.messages;
  if (!Array.isArray(msgs) || msgs.length === 0) return { action: "continue" };

  const hits = [];
  const merged = [];

  for (let i = 0; i < msgs.length; i++) {
    const m = msgs[i];
    if (!isPlainObject(m)) continue;
    const t = m.tools;
    if (!Array.isArray(t) || t.length === 0) continue;
    hits.push(i);
    for (let k = 0; k < t.length; k++) merged.push(t[k]);
  }

  if (hits.length === 0) return { action: "continue" };

  const ops = [];

  // 倒序处理，避免删除后索引偏移
  for (let k = hits.length - 1; k >= 0; k--) {
    const i = hits[k];
    const m = msgs[i];
    if (hasNonEmptyContent(m)) {
      // 同时带 content 与 tools：只摘掉 tools 字段，保留这条消息
      ops.push({ op: "remove", path: "/messages/" + i + "/tools" });
    } else {
      // 纯工具声明消息：整条移除，避免留下空 system 消息
      ops.push({ op: "remove", path: "/messages/" + i });
    }
  }

  // 合并进顶层 tools：已有则追加，没有则新建
  const top = Array.isArray(body.tools) ? body.tools.concat(merged) : merged;
  ops.push({ op: "add", path: "/tools", value: top });

  return { action: "continue", effects: [{ type: "json.patch", ops: ops }] };
}
