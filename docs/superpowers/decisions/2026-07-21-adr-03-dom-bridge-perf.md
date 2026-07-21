# ADR-03:DOM Bridge 的批量协议与性能优化

- **日期**:2026-07-21
- **状态**:📋 已归档 —— 决策"保持单操作版",按需触发再优化
- **决策者**:mi + Claude

---

## 背景

用户在 Plan 1 完工后提出的疑问:

> 当 Skill 需要执行比较密集的 DOM 操作(比如批量修改表单、解析大段 HTML)时,
> 你是如何设计这个通信协议和调度机制的?如何避免频繁的 postMessage 或大块
> DOM 序列化/反序列化导致主线程卡顿,甚至阻塞用户的正常交互?

## 现状(Plan 2 form-filler 计划采用的单操作版)

```
[Worker: skill]                          [主线程: DomBridge]
─────────────                            ──────────────────

requestDomOp({ setInputValue, ... })
    │
    ├── postMessage ──────────────►  收到 InMessage
    │                                │
    │                                ▼  consent.request(op)  ⚠️ 弹一次授权
    │                                │
    │                                ▼  document.querySelector + 赋值
    │                                │
    │◄── postMessage ─────────────── 返回 { ok: true }
```

**问题**:填 20 个字段 = 20 次 postMessage + 20 次弹窗 + 主线程被打断 20 次。

## 问题拆解

| 层 | 问题 | 严重度 |
|---|------|-------|
| ① | 授权粒度太细 —— 每个操作单独弹窗 | 🔴 用户会疯 |
| ② | postMessage 次数太多 | 🟡 现代浏览器每秒可上万次,可接受 |
| ③ | 消息体大就慢(传大 HTML 时) | 🟡 场景依赖 |
| ④ | 主线程被打断次数多 | 🔴 UI 卡顿 |

**真正致命的是 ① + ④**,② 和 ③ 单看还好。

## 讨论过的四种方案

### 方案 A:批量协议 —— 一次通信搞多件事

```ts
// 之前
requestDomOp({ setInputValue, '#a', '1' })
requestDomOp({ setInputValue, '#b', '2' })
requestDomOp({ click, '#submit' })

// 之后
requestDomBatch([
  { setInputValue, '#a', '1' },
  { setInputValue, '#b', '2' },
  { click, '#submit' },
])
```

**收益**:1 次 postMessage、1 次弹窗、主线程只被打断一次
**成本**:约 40 行代码
**评价**:✅ 收益最大,V2 首选做

### 方案 B:声明式操作模板

```ts
requestFormFill({
  formSelector: '#user-form',
  fields: { name: 'Jack', age: '30' },
  submit: true,
})
```

**收益**:更少 postMessage、权限模型更好("填 3 个字段"比"改 3 个属性"更直观)、
Bridge 可智能合并重复赋值
**成本**:约 100 行,还得为每类常见操作设计"高层动词"(fillForm / navigateList / expandTree…)
**评价**:⏳ V2 观察实际用法后再抽

### 方案 C:调度层 —— rAF 分片让出主线程

```ts
async function executeBatch(ops, chunkSize = 8) {
  for (let i = 0; i < ops.length; i += chunkSize) {
    if (i > 0) await new Promise(r => requestAnimationFrame(r))
    for (const op of ops.slice(i, i + chunkSize)) executeOp(op)
  }
}
```

**收益**:大批操作时用户交互不卡顿
**代价**:总耗时变长(每帧只做 8 个)、有中间状态可见
**评价**:适合 >50 个操作的场景,和方案 A 是搭档

### 方案 D:传输优化 —— selector 而非数据

Skill 不再把大 HTML 通过 postMessage 传过来,而是给 selector,让 Bridge 就地读:

```ts
requestDomOp({
  type: 'readContent',
  selector: '#big-table',
  fields: ['textContent', 'dataset.id'],
})
```

**收益**:postMessage 消息体大幅减小(几 MB → 几 KB)
**成本**:要设计"字段选择器"协议
**评价**:⏳ V1 skill 用不到,V2 再看

## 推荐的组合(未来触发时)

**方案 A + 方案 C + 授权按 skill 记忆**,一起做 60 行 + 3 条测试。

**授权记忆**:弹窗上加"30 分钟不再询问该 skill"复选框,勾选后写 sessionStorage,
后续同 skill 的 DOM Bridge 请求直接放行。这是**零成本大幅改善 UX** 的补丁。

## V1 阶段的决策:不优化

选"不优化"的理由:

| 优化的三个前提 | 现状 |
|--------------|-----|
| 已有真实用户在痛 | ❌ 还没上线 |
| 已有真实场景在跑 | ❌ Plan 2 未做 |
| 已量过性能瓶颈 | ❌ 无数据 |

现在做优化是在**猜**。V1 阶段 form-filler 每次填几个字段,单操作版够用。
**等真的有 skill 一次填 30 个字段被用户吐槽,再回来做**——那时候有真实数据和
真实痛点,方案不会跑偏。

## 未来何时触发

- form-filler 或其他 skill 一次操作 >10 个 DOM 字段
- 用户抱怨"授权弹窗太多"
- 出现"skill 卡顿影响滚动/输入"的反馈
- 遇到需要解析 >100KB HTML 的场景 → 考虑方案 D

## 代码入口

- Plan 2 T9 待落地:`packages/bas-skills/src/dom-bridge/bridge.ts`(主线程侧)
- Plan 2 T9 待落地:`packages/bas-skills/src/dom-bridge/worker-proxy.ts`(Worker 侧)
- 消息协议扩展点:在现有 `{ id, kind: 'dom-op', op }` 基础上新增 `{ kind: 'dom-batch', ops }`

## 相关 ADR

- [ADR-02:Worker 沙箱的权限与安全层](2026-07-21-adr-02-sandbox-permissions.md) ——
  DomBridge 是权限层 Layer 2 的第一次实践,与本 ADR 深度耦合
