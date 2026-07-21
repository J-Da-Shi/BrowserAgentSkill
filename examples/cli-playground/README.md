# CLI Playground

在终端里体验 @bas/core 的最小交互 demo。**零浏览器、零 API Key、零 Worker。**

## 启动

```bash
pnpm install
pnpm --filter cli-playground start
```

## 能做什么

启动后进入交互提示符,你可以输入:

| 输入 | 效果 |
|------|------|
| `帮我算 (12+8)*3` | calculator skill 被路由 → 沙箱执行 → 输出 `60` |
| `计算 100/4` | 同上 |
| `你好世界` | greeter skill 被路由 → 输出问候语 |
| `今天天气` | 没有匹配的 skill,展示 `NO_SKILL_MATCHED` 失败流程 |
| `list` | 列出内置的所有 skill |
| `quit` / `exit` | 退出 |

每次执行都会实时打印 6 步事件:分析 → 匹配 → 执行 → 完成。

## 想加一个自己的 skill?

打开 `scripts/cli.ts`,照着 `CALCULATOR_MD` + `CALCULATOR_RUN` 的样子再写一份,塞进 `MemoryAdapter.seed({...})`,然后在 `MockLlmAdapter` 规则里加一条关键字匹配,重启就有了。
