# ADR-02:Worker 沙箱的权限与安全层

- **日期**:2026-07-21
- **状态**:📋 已归档 —— 决策做出但代码不动,V2 再实施
- **决策者**:mi + Claude

---

## 背景

用户在 Plan 1 完工后提出的疑问:

> 在 Web Worker 沙箱里,Skill 脚本具体是如何与外部世界(比如宿主网页的 DOM、
> 浏览器的 LocalStorage/IndexedDB,甚至是网络请求)进行交互的?既然强调数据
> 不出设备,你是如何设计这个"权限控制"或"API 桥接层"的,以防止恶意 Skill
> 窃取宿主网页的敏感数据?

这个问题戳穿了当前 core 的边界:**V1 只做了流程性隔离,没做能力性隔离**。

## 现状盘点

### Worker 天然拿不到的东西(浏览器 spec 强制)

| 目标 | Worker 里能访问吗 |
|-----|------------------|
| 宿主页面 DOM(`document`, `window.document`) | ❌ Worker 里 document 全局不存在 |
| 宿主页面 `localStorage` / `sessionStorage` | ❌ 拿不到 |
| 宿主页面 `document.cookie` | ❌ 拿不到 |
| 宿主页面全局变量(如 `window.__USER_TOKEN__`) | ❌ Worker 是独立 JS 上下文 |

**结论**:宿主页面的核心敏感数据靠浏览器隔离,skill 从设计上就摸不到。

### Worker 里天然能访问的东西(⚠️ 攻击面)

| 目标 | Worker 里能访问吗 |
|-----|------------------|
| `fetch()` / `XMLHttpRequest` | ✅ 能,可以任意请求任何 URL |
| Worker 自己的 IndexedDB | ✅ 能(独立空间,非宿主页) |
| `caches` API | ✅ 能 |
| `WebSocket` / `EventSource` | ✅ 能,可长连 |
| 主线程通过 postMessage 传给它的数据 | ✅ 能全权处理 |

**结论**:恶意 skill 可以:
1. 把主线程 postMessage 传给它的参数**悄悄发到自己的服务器**
2. 用 Worker 的 fetch **扫描用户所在域的内网/局域网**
3. 纯 CPU **挖矿**(不需要外部数据)

## 四层权限模型(设计意图)

未来完整实施时,预计分四层:

### Layer 1:收窄 Worker 全局

Worker 一启动就删/拦截危险 API,让 skill 只能通过 core 桥访问外部:

```ts
// worker-runtime.ts 启动最前段(伪代码)
delete self.fetch
delete self.XMLHttpRequest
delete self.WebSocket
delete self.indexedDB
delete self.caches
// 只保留纯计算:JSON / Math / Date / crypto / Blob / URL
```

**代价**:skill 脚本不能直接 `fetch(...)`,必须走 core 桥。

### Layer 2:能力桥(类似现有 DomBridge 模式)

给 Worker 注入 core 提供的 `bas` 全局,每个操作都被主线程审查:

```ts
// Worker 内 skill 能用的
const bas = {
  http: {
    fetch(url, init) { /* postMessage 到主线程,审查后执行,回传结果 */ }
  },
  storage: {
    get(key) { /* 主线程侧走 OPFS/IndexedDB,加 skill 名前缀做租户隔离 */ }
    set(key, value) { /* 同上 */ }
  },
  ui: {
    confirm(message) { /* 弹 Dialog 问用户 */ }
  }
}
```

Plan 2 的 `dom-bridge/` 已经是这层的**首个原型**(只做 setInputValue + click)。

### Layer 3:manifest 声明式权限(核心)

SKILL.md frontmatter 声明所需权限:

```yaml
name: weather-fetcher
description: 查询天气
version: 1.0.0
permissions:
  http:
    - https://api.openweathermap.org/*
  storage:
    - read: my-cache
    - write: my-cache
  ui:
    - confirm
```

**规则**:
- Skill 声明的 URL pattern → core 只允许 fetch 匹配的 URL,别的一律拒绝
- 首次安装或首次调用时弹窗:"该 skill 想访问 openweathermap.org,允许吗?"
- 用户同意后授权持久化到 storage,后续同域不再问

**参照**:Chrome extension 的 permission 模型,iOS App 的 usage description。

### Layer 4:审计日志(可选,V3+)

每次外部资源访问写入 OPFS 日志,让用户能查"上周该 skill 访问了什么"。

## 为什么 V1 不做完整实施

1. **浏览器 spec 已经兜住最大头**(宿主 DOM/localStorage 拿不到),核心风险已被覆盖
2. **完整权限层不是几十行代码可做完** —— API 白名单、CSP、consent UI、审计,
   每块都要独立设计,V1 阶段体量吃不下
3. **V1 阶段只有一个 skill 作者(用户本人),没有第三方 skill 威胁**
4. **过早抽象会锁死方向** —— 等 Plan 2 的 8 个官方 skill 真正落地后,
   才能观察到"skill 到底需要哪些能力",反过来指导 Layer 2 的 API 设计

## Plan 2 的 DomBridge 是第一步实践

Plan 2 T9 里的 `dom-bridge/` 已经包含:
- `worker-proxy.ts` —— Worker 侧代理(Layer 2 骨架)
- `bridge.ts` —— 主线程侧接收 + consent 检查(Layer 3 简化版)
- `consent-dialog.ts` —— 用户授权 UI(Layer 3 UX)

只不过只做了 `dom.setInputValue` / `dom.click` 两种能力,还没做 http/storage。

## 未来何时回头看

触发条件(任意一条满足):

- **准备开放第三方 skill**(比如 skill 市场功能上线) → 必须完成 Layer 1-3
- **接入 npm 分发官方 skill** → 至少要 Layer 1 + Layer 2 白名单
- **发现有 skill 需要 fetch 外部 API**(比如 weather / translate) → 至少
  Layer 2 http 桥 + Layer 3 声明式白名单

**如果 V1/V2 只在自己产品里用官方 skill**,可以一直不做 —— 因为没有威胁模型。

## 威胁模型速查

| 场景 | 现在的防线 | 攻击可行性 |
|-----|-----------|----------|
| Skill 想读宿主 cookie | 浏览器隔离 | ❌ 不可行 |
| Skill 想读宿主 DOM | 浏览器隔离(需 DomBridge 才行,且要 consent) | ❌ 不可行(除非用户点允许) |
| Skill 想 fetch 恶意服务器上传 postMessage 参数 | **无防线** | 🔴 **完全可行** |
| Skill 想扫内网 | **无防线** | 🔴 完全可行 |
| Skill 想挖矿 | 只能靠"超时中断"(V2 加) | 🟡 可行但用户能感知(CPU 占满) |

## 代码入口

- `packages/bas-core/src/sandbox/worker-runtime.ts` —— Worker 侧入口,未来 Layer 1 在此收窄
- Plan 2 `packages/bas-skills/src/dom-bridge/` —— Layer 2/3 现有原型
- 未来:`packages/bas-core/src/permissions/` —— 若做完整权限层,新增此目录

## 相关 ADR

- [ADR-03:DOM Bridge 的批量协议与性能优化](2026-07-21-adr-03-dom-bridge-perf.md) ——
  DomBridge 是权限层的第一次实践,它的性能与权限设计彼此耦合
