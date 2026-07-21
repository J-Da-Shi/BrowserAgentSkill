# ADR-01:未匹配 skill 时的兜底行为(chatFallback)

- **日期**:2026-07-21
- **状态**:✅ 已落地(T15-T18,提交 3f5ec36 / 5ed85b1 / cc771e9)
- **决策者**:mi + Claude

---

## 背景

Plan 1(T1-T14)完工后的 CLI 玩具里,发现一个体验问题:

用户输入 `今天天气怎么样`,由于 MockLlmAdapter 里没有配对应的 keyword 规则,
`llm.route` 返回 `{ skillName: null }`,executeRun 判定失败并返回:

```
{ status: 'failed', error: { code: 'NO_SKILL_MATCHED', ... } }
```

**用户视角**:明明只是想聊两句,却被告知"未匹配到合适的技能",体验很差。

用户提出:**"是不是应该让 LLM 自己回答,而不是直接失败?"**

## 讨论过的三个方案

### 方案 A:core 增加 chat 兜底(最终采用)

在 LlmAdapter 上加可选的 `chat(input)` 方法;在 WebSkillRuntimeConfig 上加
`chatFallback?: boolean` 开关;route 返回 null 且开启兜底且 llm 实现 chat 时,
自动走 chat 路径。

**优点**:
- 业务代码零改动即可获得 chatbot 体验
- 兼容性好 —— 老用户不开启,行为完全和 V1 一样
- 语义清晰 —— skill 结果 vs 聊天回复靠 `skillUsed` 字段区分(null = chat)

**缺点**:
- LlmAdapter 契约变复杂了(多一个可选方法)
- core 从"纯路由器"稍微往"Agent"偏了一点

### 方案 B:core 不动,由业务层自己兜(讨论过,未采用)

保持 core 只做技能路由,业务代码在 `NO_SKILL_MATCHED` 时自己调 LLM 聊天:

```ts
const r = await rt.run(msg)
if (r.error?.code === 'NO_SKILL_MATCHED') {
  const reply = await myLlm.chat(msg)
  showBubble(reply)
}
```

**优点**:core 极简,行为完全可控
**缺点**:每个用 BAS 的产品都要写同一段样板

### 方案 C:tool-use 式(讨论过,V2+ 再考虑)

学 OpenAI/Claude 官方 tool-use:LLM 自己判断"需要调 tool 吗",
需要就返回 tool_call,不需要就直接返自然语言。route 和 chat 合二为一。

**优点**:模型体验最原生,是主流方向
**缺点**:要重构现有 route/plan 两阶段设计,V1 阶段代价太大

## 为什么最终选 A

关键考量:

1. **产品直觉先于框架洁癖**。用户明确表达"想要 chatbot 体验",这个需求在
   任何用 BAS 做 AI 助手的产品里都会出现,不是一次性场景。
2. **成本可控**。改动集中在 3 个文件(adapter / run / WebSkillRuntime),
   加起来不到 100 行,不影响其他模块。
3. **完全可选,不破坏兼容**。老用户不开 chatFallback 且不实现 chat,行为不变。
4. **保留升级空间**。V2 若做 tool-use 式重构,chat 是天然的过渡点,不会浪费。

## 已落地的行为

| 触发条件 | status | skillUsed | error.code |
|---------|--------|-----------|-----------|
| skill 匹配成功 | `completed` | `'calculator'` | — |
| skill 未匹配 + chatFallback=false(默认) | `failed` | `null` | `NO_SKILL_MATCHED` |
| skill 未匹配 + chatFallback=true + llm.chat 已实现 | `completed` | `null` | — |
| skill 未匹配 + chatFallback=true + llm.chat 未实现 | `failed` | `null` | `NO_SKILL_MATCHED` |
| chat 调用抛错 | `failed` | `null` | `CHAT_FAILED` |

新增事件:`chatting: { userMessage }`,让 UI 层能显示"正在思考..."。

## 代码入口

- `packages/bas-core/src/llm/adapter.ts` —— LlmAdapter.chat 定义 + MockLlmAdapter 扩展
- `packages/bas-core/src/runtime/run.ts` —— executeRun 的分支判断
- `packages/bas-core/src/WebSkillRuntime.ts` —— chatFallback 配置透传
- `examples/cli-playground/scripts/cli.ts` —— 演示用法(chatRules + 结果标签)

## 未来何时回头看

- 若发现 chat 需要传对话历史(conversationContext) → 扩展 ChatInput 类型
- 若发现 chat 需要走不同的 LLM(比 skill 路由更便宜的模型) → 拆成独立的 LlmChatAdapter
- 若要做 tool-use 式重构(方案 C) → chat 保留为 legacy API
