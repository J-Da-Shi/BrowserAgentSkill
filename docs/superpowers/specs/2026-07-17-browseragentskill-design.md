# BrowserAgentSkill 设计方案

> **文档版本**:v1.1
> **创建日期**:2026-07-17
> **状态**:所有章节完成,**待用户终审**
> **作者**:mi + Claude(brainstorming skill 协作产出)

---

## 目录

- [1. 项目全景](#1-项目全景)
- [2. 决策链路(为什么这么选)](#2-决策链路为什么这么选)
- [3. 仓库结构](#3-仓库结构)
- [4. 核心 API 设计(`@bas/core`)](#4-核心-api-设计bascore)
- [5. React 适配包设计(`@bas/react`)](#5-react-适配包设计basreact)
- [6. 官方 Skill 集合(`@bas/skills`)](#6-官方-skill-集合basskills)
- [7. 版本路线图](#7-版本路线图)
- [8. 风险与开放问题](#8-风险与开放问题)
- [附录 A:决策清单速览](#附录-a决策清单速览)

---

## 1. 项目全景

### 1.1 项目名

**BrowserAgentSkill**(缩写 **BAS**)

- npm scope:`@bas/*`
- 命名空间/前缀:`bas`
- 本地路径:`~/Desktop/BrowserAgentSkill/`

### 1.2 一句话定位

**一个让任意 React 应用快速拥有"浏览器端 AI 技能能力"的开源库 —— 隐私安全、上下文优化、开箱即用。**

### 1.3 灵感来源与关系

灵感来自《WebSkill - Agentic Web 面向 SaaS 的进化》这篇文档,但采用**独立品牌 + 自主实现**路线:

- 不 fork 原作者代码,不与其项目产生依赖或治理绑定
- 设计原则借鉴文档(OPFS、Worker 沙箱、渐进披露、SKILL.md 规范),但 API/命名/实现完全独立
- 保留自主演进空间,允许未来偏离原始文档的方向

### 1.4 目标用户

- **V1 主要用户**:想给 Web 应用加 AI 能力、但不想把用户数据传云端的 **React 开发者**
- **V2+ 扩展用户**:Vue / Svelte / 纯 JS 项目(通过额外框架适配包)

### 1.5 核心差异化(V1 押的两张牌)

1. **OPFS + Worker 沙箱** —— skill 存在浏览器本地私有文件系统,脚本在 Worker 隔离执行,天然的隐私闭环
2. **渐进式技能披露** —— 元数据 → 指令 → 资源三层按需加载,不让 LLM 上下文爆炸

其他两个特性(页面级动态 skill、Generative UI)V2 再补齐。

### 1.6 开源与商业模型

- **协议**:MIT
- **V1 阶段**:完全免费开源,只做运行时 + skill 集合
- **V2+ 商业化**:端侧 LLM 集成、页面级动态 skill、Generative UI
- **V3+ 变现**:skill 市场 + 云端 LLM 抽象层 + 企业版托管

---

## 2. 决策链路(为什么这么选)

这一节记录**从零到现在的每一个关键决策**,包括当时考虑过的其他选项和为什么否决它们。目的是让未来 (包括你自己) 能快速理解"为什么做成现在这样",避免反复推翻。

### 决策 1:项目战略(A/B/C/D)

**问题**:"我想做一个自己的 WebSkill"是什么意思?

| 选项 | 描述 | 是否选择 | 原因 |
|------|------|----------|------|
| A. 只做 skill 内容包 | 按文档规范写一批 skill,给别人的框架用 | ❌ | 天花板低,只是使用者 |
| B. 只做运行时框架 | 造一套和作者竞争的框架 | ❌ | 纯 B 难变现 |
| C. 只做 SaaS 产品 | 用作者框架做端到端产品 | ❌ | 依赖别人生态 |
| **B → C** | **框架为主,顺手做示范产品** | ✅ | **兼顾影响力和变现** |

**为什么选 B→C**:
- 建立技术影响力(B 的价值)
- 又保留商业化出口(C 的价值)
- 是开源项目的经典成功路径(Next.js/Vercel、Prisma、Supabase 都是这条路)

### 决策 2:与原 WebSkill 作者的关系

**问题**:作者已经在做同一件事,我怎么处理?

| 选项 | 描述 | 是否选择 | 原因 |
|------|------|----------|------|
| A. 竞争者 | 从零实现另一个 WebSkill 运行时 | ❌ | 分裂生态 |
| B. 贡献者 | 加入或 fork 作者项目 | ❌ | 受作者节奏影响 |
| C. 生态位 | 只做作者没做的部分(工具/市场/垂直特化) | ❌ | 天花板依赖作者 |
| **D. 独立品牌** | **借鉴思想,做完全自己的东西** | ✅ | **自主可控** |

**为什么选 D**:用户明确表示"想做一个自己的",且希望"适配任何项目",这需要完整的架构自主权。

### 决策 3:产品范围(运行时 vs skill 集合)

**问题**:做运行时,还是 skill 集合,还是都做?

| 选项 | 类比 | 是否选择 | 原因 |
|------|------|----------|------|
| A. 只做运行时 SDK | React、Vue | ❌ | 开发者上手要自己写 skill,首次体验差 |
| B. 只做 skill 集合 | Ant Design | ❌ | 没有底层控制权,受制于别人运行时 |
| **C. 两个都做** | **Next.js** | ✅ | **完整方案,冷启动最好** |

**为什么选 C**:V1 提供完整开箱体验(装完就能跑),否则新用户流失严重。工作量比单做多一倍,但换来的是**用户第一次成功运行的速度**,这决定了项目能否活下去。

### 决策 4:LLM 策略

**问题**:LLM 从哪来?自带、内置、还是混合?

| 选项 | 描述 | 是否选择 | 原因 |
|------|------|----------|------|
| **A. BYO LLM** | **用户自己接 LLM,库不管** | ✅ **V1** | **架构最干净,先跑通再说** |
| B. 内置端侧 LLM | 库自带 WebLLM / Gemini Nano | ⏳ V2 | 隐私卖点强,但端侧模型不稳定 |
| C. 混合模式 | 端侧+云端都支持 | ⏳ V3 | 完整方案,V1 做不完 |

**为什么 V1 选 A**:
- YAGNI —— LLM 集成有大量 corner case,V1 先扒开
- 从 BYO 出发的抽象更干净:V1 会强制定义"LLM 接口协议",V2 加内置/云端只是塞实现,架构一致
- 先收集真实使用反馈,V2 才不会做错方向

**风险**:V1 会被拿去和 LangChain / Vercel AI SDK 对比。缓解:V1 就把**核心差异化(OPFS+沙箱、渐进披露)**做扎实,不做"又一个 skill 运行器"。

### 决策 5:V1 核心差异化特性

**问题**:文档提到 4 个差异化特性,V1 押哪几个?

| 特性 | V1 是否做 | 原因 |
|------|----------|------|
| ① OPFS + Worker 沙箱 | ✅ | WebSkill 的根本 DNA,不做就不叫这类项目 |
| ② 渐进式技能披露 | ✅ | 直接解决"LLM 费钱"痛点,好讲清楚价值 |
| ③ 页面级动态 skill | ⏳ V2 | 依赖 Chrome navigator.modelContext 实验 API,V1 阶段不稳定 |
| ④ Generative UI 桥接 | ⏳ V2 | 需要 UI 层配合,V1 先不碰 |

**为什么押 ①②**:两个都能纯代码实现,不依赖实验 API 或额外 UI 库。V1 做扎实这两个,已经足够拉开与 LangChain 的差异。

### 决策 6:交付形态(SDK 结构)

**问题**:代码怎么打包?怎么分发?

| 选项 | 描述 | 是否选择 | 原因 |
|------|------|----------|------|
| A. 纯 JS/TS SDK | 单包,框架无关 | ❌ | React 用户接入门槛高 |
| B. React-first | 只做 React 版 | ❌ | 锁死生态,未来难扩展 |
| **C. 核心+框架适配包** | **`@bas/core` + `@bas/react`** | ✅ | **兼容所有主流场景,架构清晰** |

**V1 具体包**:
- `@bas/core`(必发)
- `@bas/react`(V1 发一个框架适配包,选 React)
- `@bas/skills`(V1 官方 skill 集合)

**为什么选 React 作为 V1 唯一框架**:
- 生态最大,冷启动容易
- 用户明确要求
- Vue/Svelte 适配 V2 再补,由于内核解耦,加起来成本低

### 决策 7:官方 skill 选品

**问题**:V1 官方 skill 覆盖什么范围?

| 选项 | 覆盖 | 是否选择 |
|------|------|----------|
| A. 生产力工具类 | calculator/datetime/json-tools... | ❌ 场景太单一 |
| B. 数据处理类 | csv-parser/data-aggregator... | ❌ 门槛稍高 |
| C. 表单交互类 | form-filler/form-validator... | ❌ 范围窄 |
| **D. 混合精选** | **每类挑最有代表性的** | ✅ 展示平台能力 |

**V1 的 8 个官方 skill**:

| 分类 | Skill | V1 作用 |
|------|-------|---------|
| 工具类 | calculator | 最简单,用来打样 SKILL.md 规范 |
| 工具类 | datetime | 覆盖时区处理 |
| 工具类 | json-tools | 开发者最爱 |
| 工具类 | text-processor | 通用 |
| 数据类 | csv-parser | 验证 OPFS 文件处理 |
| 数据类 | data-aggregator | 分组汇总 |
| 表单类 | form-filler | 验证 Worker↔主线程 DOM bridge 设计 |
| 表单类 | form-validator | 展示 Schema 生态 |

**砍掉的候选**:
- `skill-generator`(AI 生成新 skill):超级卖点但复杂度高,V2 再做
- `chart-generator`:要嵌入图表库,V1 不碰

### 决策 8:项目基础(名字/协议/仓库)

| 决策项 | 选择 | 原因 |
|--------|------|------|
| 项目名 | BrowserAgentSkill | 用户指定,长但含义明确;缩写 BAS |
| 开源协议 | MIT | 最宽松,推广友好;V3 商业化时再考虑双协议 |
| 代码托管 | GitHub(暂本地开发) | 主流,V1 先本地,发布前再推 |
| 仓库结构 | Monorepo (pnpm + turborepo) | 三个包共存,统一版本 |
| 本地路径 | ~/Desktop/BrowserAgentSkill/ | 用户指定 |

### 决策 9:React 适配包"能力边界"

**问题**:`@bas/react` 做多深?

| 选项 | 描述 | 是否选择 | 原因 |
|------|------|----------|------|
| A. 极简版 | 只 hooks 无组件 | ❌ | 5 分钟见效体验差 |
| **B. Headless 中等版** | **hooks + 无样式组件** | ✅ | **兼顾开箱即用和样式自由** |
| C. 完整版 | 带默认聊天 UI | ❌ | 样式强绑,难适配已有设计系统 |

**为什么选 B**:BrowserAgentSkill 定位是"适配任何项目",要装到已有 React 项目里,他们通常已有自己的设计系统。Headless 已是行业共识(shadcn/ui、Radix UI、React Aria)。

**V1 具体清单**:
- Hooks 4 个:`useSkillRuntime`、`useSkillRun`、`useSkillCatalog`、`useSkillTrace`
- 组件 3 个:`<SkillProvider>`、`<SkillRunner>`、`<SkillResult>`
- 明确不做:完整聊天窗口、消息历史、trace 可视化组件、install UI hook、主题系统(全部 V2+)

### 决策 10:Skill 目录组织与实施顺序

**Skill 目录**:按类别分子文件夹(`tools/`、`data/`、`forms/`)
- **原因**:便于文档站生成分类导航;新 skill 归类清晰,避免根目录膨胀

**Skill 实施顺序**:分三批,渐进验证架构
1. **打标杆**:`calculator`(最简,验证核心链路)
2. **中批 4 个**:`datetime`、`json-tools`、`text-processor`、`form-validator`(验证多种 skill 模式)
3. **压测收官**:`csv-parser`(OPFS)、`data-aggregator`(数据流水线)、`form-filler`(**Worker↔主线程 bridge**,最难留最后)

**form-filler 安全边界(V1 就做)**:
- Worker 不能直接访问 DOM(天然)
- 主线程 DOM Bridge 收到操作意图 → 弹授权弹窗 → 用户确认后执行
- 这是"人类在环 (Human-in-the-loop)"的实施模板,V2 起所有敏感操作复用

---

## 3. 仓库结构

```
~/Desktop/BrowserAgentSkill/
├── package.json                    # 根 workspace 配置
├── pnpm-workspace.yaml             # 声明 workspace 目录
├── turbo.json                      # Turborepo 构建管道
├── tsconfig.base.json              # 共享 TS 配置
├── .gitignore
├── .npmrc
├── README.md
├── LICENSE                         # MIT
├── CHANGELOG.md
│
├── packages/                       # ↓ 会发布到 npm 的包
│   ├── bas-core/                   # 核心运行时 (框架无关)
│   │   ├── src/
│   │   │   ├── index.ts
│   │   │   ├── runtime/            # Skill 生命周期、调度
│   │   │   ├── loader/             # SKILL.md 解析、渐进披露
│   │   │   ├── storage/            # OPFS 存储层
│   │   │   ├── sandbox/            # Worker 沙箱执行器
│   │   │   ├── schema/             # inputSchema 三种方式支持
│   │   │   ├── llm/                # BYO LLM 适配接口
│   │   │   └── types/              # 公共类型
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── README.md
│   │
│   ├── bas-react/                  # React 适配包
│   │   ├── src/
│   │   │   ├── index.ts
│   │   │   ├── hooks/              # useWebSkill, useSkillRun
│   │   │   ├── components/         # <SkillProvider>, <SkillRunner>
│   │   │   └── context/            # React Context
│   │   ├── package.json
│   │   └── README.md
│   │
│   └── bas-skills/                 # 官方 skill 集合 (8 个,按类别分子目录)
│       ├── src/
│       │   ├── tools/
│       │   │   ├── calculator/
│       │   │   ├── datetime/
│       │   │   ├── json-tools/
│       │   │   └── text-processor/
│       │   ├── data/
│       │   │   ├── csv-parser/
│       │   │   └── data-aggregator/
│       │   └── forms/
│       │       ├── form-filler/
│       │       └── form-validator/
│       ├── package.json
│       └── README.md
│
├── examples/                       # ↓ 不发布,只作演示
│   ├── react-basic/                # 最小 React 集成 demo
│   └── react-full/                 # 完整 8 个 skill 集成 demo
│
├── docs/                           # 文档
│   └── superpowers/
│       └── specs/                  # 设计文档(本文件所在处)
│
└── scripts/                        # 内部工具
    ├── build-skills.ts             # 打包 skill 集合成可分发格式
    └── validate-skill.ts           # 校验 skill 目录合规
```

### 3.1 三包关系

- **`@bas/core`** —— 底层,不依赖 React,不依赖任何前端框架
- **`@bas/react`** —— 依赖 `@bas/core`,提供 React hooks 和组件
- **`@bas/skills`** —— 独立包,静态资源集合,通过 `@bas/core` API 加载

### 3.2 为什么这样分层

- Core 独立 → 未来出 Vue / Svelte 适配包不用改核心
- Skills 独立 → 用户可以只用运行时不装 skill,或只用某几个 skill
- 三包各自可以独立发版本

### 3.3 Turborepo 的作用

- 并行构建三个包
- 缓存增量构建结果,改一次代码只重编改动的部分
- 后期 CI/CD 复用同一套管道

---

## 4. 核心 API 设计(`@bas/core`)

### 4.1 设计原则

1. **框架无关**:纯 TS,不依赖 React
2. **异步为主**:所有 IO(加载、执行、存储)都返回 Promise
3. **BYO LLM**:用户通过接口传入 LLM client,不写死任何厂商
4. **可观测**:每一步都能拿到中间状态

### 4.2 主入口:`WebSkillRuntime`

```ts
import { WebSkillRuntime } from '@bas/core';

const runtime = new WebSkillRuntime({
  llm: myLlmAdapter,            // 必填,BYO LLM
  storage: 'opfs',              // 'opfs' | 'memory'
  workerUrl: '/bas-worker.js',
  logLevel: 'info',
});
```

### 4.3 LLM 适配接口:`LlmAdapter`

```ts
interface LlmAdapter {
  route(input: {
    userMessage: string;
    availableSkills: SkillMetadata[];
  }): Promise<{
    skillName: string | null;
    args: Record<string, unknown>;
    missingParams?: string[];
  }>;

  plan(input: {
    userMessage: string;
    skillDocument: SkillDocument;
    conversationContext?: string;
  }): Promise<{
    scriptToRun: string;
    args: Record<string, unknown>;
  }>;
}
```

**为什么拆成 route + plan 两步**:

对应文档里的"渐进式披露",这也是 V1 差异化 ② 的落地方式:
- `route` 只喂顶层元数据 → 上下文超轻
- 匹配到后 `plan` 才喂完整 SKILL.md → 精细决策

V1 不提供开箱即用的 OpenAI/Claude 适配器(BYO),但 examples/ 里给参考实现让用户 copy-paste。

### 4.4 Skill 发现与管理

```ts
const catalog = await runtime.discover('/skills');       // SkillCatalog
const doc = await runtime.read('calculator');            // SkillDocument
const report = await runtime.validate('/skills');        // ValidationReport
const manifest = await runtime.install(url);             // InstalledSkillManifest
await runtime.uninstall('finance');
const installed = await runtime.listInstalled();
```

### 4.5 执行:`run` —— 最核心方法

```ts
const result = await runtime.run('帮我算一下 (12+8)*3 是多少');
```

**内部执行流程**:

```
runtime.run(userMessage)
   ↓
1. runtime 拿到用户输入
2. runtime.discover 已加载的 skill 列表 → 只取元数据
3. runtime.llm.route(userMessage, metadata) → LLM 选出 "calculator"
4. runtime.read("calculator") → 加载完整 SKILL.md body + scripts
5. runtime.llm.plan(userMessage, skillDocument) → LLM 决定用哪个 script + 参数
6. runtime.sandbox.execute(script, args) → 在 Worker 沙箱执行
7. 返回结果
```

**`RuntimeRun` 结构**:

```ts
interface RuntimeRun {
  status: 'completed' | 'failed' | 'awaiting-input';
  skillUsed: string | null;
  result: {
    content: Array<{ type: 'text' | 'json' | 'error'; data: unknown }>;
  };
  trace: TraceEntry[];
  error?: { code: string; message: string };
}
```

### 4.6 事件订阅

```ts
runtime.on('routing', ({ userMessage }) => { /* ... */ });
runtime.on('skill-selected', ({ skillName }) => { /* ... */ });
runtime.on('executing', ({ skillName, script }) => { /* ... */ });
runtime.on('completed', ({ result }) => { /* ... */ });
runtime.on('error', ({ error }) => { /* ... */ });
```

**为什么 V1 就加事件系统**:UI 层(尤其未来 React 适配包)必须能拿到中间状态才能做"分析中/执行中"这类反馈。V1 就把这个基座打好,后续 UI 层直接消费。

### 4.7 Skill 脚本规范

```ts
// skills/calculator/scripts/run.ts
export const inputSchema = {
  type: 'object',
  properties: {
    expression: { type: 'string', description: '数学表达式' }
  },
  required: ['expression']
};

export async function run({ expression }: { expression: string }) {
  // 白名单字符校验后用 Function 构造器求值(比 eval 更安全,不访问外部作用域)
  if (!/^[0-9+\-*/().\s]+$/.test(expression)) {
    throw new Error('表达式包含非法字符');
  }
  const result = new Function(`"use strict"; return (${expression})`)();
  return {
    content: [
      { type: 'text', data: `计算结果:${result}` }
    ]
  };
}
```

**硬性约束**(与原文档规范一致):
- 必须导出 `run` 函数
- 必须提供 `inputSchema`(显式 / TS interface 推导 / JSDoc 推导 三选一)
- 返回值必须是 MCP 标准的 `{ content: [...] }` 结构

---

## 5. React 适配包设计(`@bas/react`)

### 5.1 定位与哲学:Headless 中等版

V1 采用 **hooks + headless 组件** 方案(无默认样式,提供 render props / slots),对齐 shadcn/ui、Radix UI、React Aria 的行业共识。

**为什么选 headless 而非完整 UI**:

| 方案 | 优点 | 缺点 | V1 决策 |
|------|------|------|---------|
| 极简版(只 hooks) | 工作量最小 | 5 分钟见效体验差,新用户流失 | ❌ |
| **Headless 中等版** | **5 分钟见效 + 完全样式自由** | **组件设计要谨慎** | ✅ |
| 完整 UI 版 | 一行代码可用 | 样式强绑定,难融入已有设计系统 | ❌ |

关键论据:BrowserAgentSkill 的定位是"适配任何项目",要装到别人**已有的 React 项目**里,他们通常已有自己的设计系统(Ant Design / Tailwind / 内部 UI 库)。强绑样式会被拒之门外。

### 5.2 4 个 Hooks

#### `useSkillRuntime()`
拿到 runtime 实例本身,给高级用户直接调用 core API。

```ts
const runtime = useSkillRuntime();
await runtime.install('https://example.com/finance-skills.zip');
```

#### `useSkillRun()`
V1 最常用的 hook。触发 run,返回响应式状态。

```ts
const { run, isRunning, result, error, trace } = useSkillRun();

await run('帮我算 (12+8)*3');
// isRunning 从 false → true → false
// result 更新为 RuntimeRun 结果
```

内部会订阅 runtime 的事件,响应式更新 `isRunning` / `result` / `trace`。

#### `useSkillCatalog()`
列出已加载 / 已安装的 skill,用来做"技能列表"UI。

```ts
const { skills, refresh } = useSkillCatalog();
// skills: SkillEntry[]
```

#### `useSkillTrace()`
拿最近一次执行的 trace,做调试面板。

```ts
const trace = useSkillTrace();
// TraceEntry[]
```

### 5.3 3 个 Headless 组件

#### `<SkillProvider>`
顶层 Provider,注入 runtime 到整个 React 树。

```tsx
<SkillProvider
  llm={myLlmAdapter}
  skillsPath="/skills"
  workerUrl="/bas-worker.js"
>
  {children}
</SkillProvider>
```

内部一次性创建 `WebSkillRuntime` 实例并放入 Context。

#### `<SkillRunner>` (headless)
输入触发组件。不带任何默认样式,通过 render props 让用户完全控制外观。

```tsx
<SkillRunner>
  {({ run, isRunning, inputRef }) => (
    <div className="my-input-wrapper">
      <input
        ref={inputRef}
        disabled={isRunning}
        onKeyDown={(e) => e.key === 'Enter' && run(e.currentTarget.value)}
      />
      {isRunning && <Spinner />}
    </div>
  )}
</SkillRunner>
```

#### `<SkillResult>` (headless)
结果渲染。根据 MCP content 类型(text / json / error)分发到不同的渲染 slot。

```tsx
<SkillResult
  renderText={(text) => <p>{text}</p>}
  renderJson={(json) => <pre>{JSON.stringify(json, null, 2)}</pre>}
  renderError={(err) => <ErrorBanner msg={err.message} />}
/>
```

### 5.4 V1 明确不做的东西

以下功能都是 V2+ 再补,V1 不做以控制范围:

- ❌ 完整的聊天窗口组件(`<SkillChatBox>`)
- ❌ 消息历史管理 hook(`useSkillHistory`)
- ❌ Trace 可视化组件(`<SkillTraceViewer>`)—— hook 提供数据,UI 用户自己实现
- ❌ Install UI hook(`useSkillInstall`)—— 用户直接用 `useSkillRuntime()` 的 install 方法
- ❌ 主题 / 暗色模式(headless 天然不涉及)

### 5.5 与 core 的解耦点

`@bas/react` 只依赖 `@bas/core` 导出的公开类型和 `WebSkillRuntime` 类。**任何 React 特有逻辑都不能下沉到 core**,否则未来 Vue 适配包会重复实现。

---

## 6. 官方 Skill 集合(`@bas/skills`)

### 6.1 共同规范

每个 skill 目录:

```
skills/<category>/<skill-name>/
├── SKILL.md              # YAML frontmatter + Markdown 指令
├── scripts/
│   └── run.ts            # 主入口,必须导出 run 和 inputSchema
├── references/           # 可选,静态资源(模板、schema)
└── assets/               # 可选,图标等
```

**SKILL.md 骨架**:

```markdown
---
name: calculator
description: 数学表达式计算,支持四则运算、幂运算、括号
version: 1.0.0
category: tools
tags: [math, arithmetic]
---

# Calculator

## 何时使用
当用户需要计算数学表达式时使用。

## 输入
- expression (string, 必填):数学表达式

## 输出
- 计算结果的文本描述

## 示例
用户:"帮我算 (12+8)*3"
调用:run({ expression: "(12+8)*3" })
返回:计算结果:60
```

**为什么统一这个骨架**:
- 前 5 段(名字、描述、版本、分类、标签)是元数据,渐进披露的第一层只喂这些
- 后面 Markdown 正文是"指令层",第二层加载
- 保证所有 skill 都能被 LLM 用同样的方式理解

**目录按类别分**(tools / data / forms):
- 便于文档站生成分类导航
- 未来加新 skill 时归类清晰,避免根目录膨胀

### 6.2 8 个 Skill 详细规范

#### 1. `tools/calculator` —— 数学表达式计算

| 项 | 内容 |
|----|------|
| 描述 | 数学表达式计算,支持四则运算、幂运算、括号 |
| 输入 | `expression: string` |
| 输出 | `{ type: 'text', data: '计算结果:60' }` |
| V1 实现 | `Function` 构造器 + 白名单字符校验(比 eval 安全) |
| 依赖 | 无 |
| 优先级 | ⭐ **第 1 个做,打标杆** |

#### 2. `tools/datetime` —— 日期时间处理

| 项 | 内容 |
|----|------|
| 描述 | 日期时间处理:格式化、加减、时区转换、时间差 |
| 输入 | `{ op: 'format' \| 'add' \| 'diff' \| 'convertZone', ... }` |
| 输出 | 处理后的时间字符串或数字 |
| V1 实现 | 原生 `Intl.DateTimeFormat` + 自研工具,不引外部库 |
| 依赖 | 无 |
| 特殊点 | 展示"多操作单 skill"模式 |

#### 3. `tools/json-tools` —— JSON 工具箱

| 项 | 内容 |
|----|------|
| 描述 | JSON 格式化、压缩、路径查询、diff、schema 校验 |
| 输入 | `{ op: 'format' \| 'minify' \| 'query' \| 'diff' \| 'validate', ... }` |
| 输出 | 处理后的 JSON 字符串或对象 |
| V1 实现 | 原生 JSON API + 简易 JSONPath |
| 依赖 | 无 |
| 特殊点 | 高频开发者场景 |

#### 4. `tools/text-processor` —— 文本处理

| 项 | 内容 |
|----|------|
| 描述 | 大小写转换、字数统计、正则替换、去重、排序 |
| 输入 | `{ op, text, ... }` |
| 输出 | 处理后的文本或统计信息 |
| V1 实现 | 纯字符串 API |
| 依赖 | 无 |

#### 5. `data/csv-parser` —— CSV 解析

| 项 | 内容 |
|----|------|
| 描述 | CSV 解析、过滤、清洗 |
| 输入 | `{ csvText: string, options?: { delimiter, hasHeader, ... } }` |
| 输出 | `{ type: 'json', data: [{...}] }` |
| V1 实现 | 自研简易 CSV 解析(不引 papaparse) |
| 依赖 | 无 |
| 特殊点 | **验证 OPFS 存储**(可能读取本地文件) |

#### 6. `data/data-aggregator` —— 数据分组汇总

| 项 | 内容 |
|----|------|
| 描述 | 数据分组、汇总、透视 |
| 输入 | `{ data: array, groupBy: string, aggregations: [{ field, op }] }` |
| 输出 | 分组汇总结果 |
| V1 实现 | 纯 JS reduce |
| 依赖 | 无 |
| 特殊点 | 展示"数据流水线"能力 |

#### 7. `forms/form-filler` —— 智能表单填写

| 项 | 内容 |
|----|------|
| 描述 | 根据自然语言智能填写页面表单 |
| 输入 | `{ formSelector: string, userIntent: string }` |
| 输出 | 填写结果 + 操作日志 |
| V1 实现 | 通过 Worker↔主线程 bridge,主线程执行 DOM 操作 |
| 依赖 | 主线程侧"DOM Bridge"支持 |
| 优先级 | ⭐ **最后一个做,压测架构** |
| 特殊点 | **验证 Worker↔主线程通信**;每次操作前弹授权(见 6.3) |

#### 8. `forms/form-validator` —— 智能校验

| 项 | 内容 |
|----|------|
| 描述 | 智能校验:身份证、手机号、邮箱、URL、金额 |
| 输入 | `{ value: string, type: 'phone' \| 'idcard' \| 'email' \| 'url' \| 'amount' }` |
| 输出 | `{ valid: boolean, reason?: string }` |
| V1 实现 | 正则 + 校验位算法(身份证按 GB11643) |
| 依赖 | 无 |
| 特殊点 | 展示 inputSchema 的枚举约束 |

### 6.3 form-filler 的安全边界:V1 就要建立"人类在环"

`form-filler` 是 V1 里唯一有副作用的 skill(会改用户页面),它同时是**架构承压者** —— 一个 skill 想操作 DOM 时,应该怎么做。这套 pattern V1 就要定型:

**安全流程**:
1. Worker 沙箱**不能直接**访问 DOM(Worker 环境天然无 DOM)
2. 主线程注册 **DOM Bridge** 服务,监听 Worker 消息
3. Worker 里的 skill 想改 DOM → 通过 postMessage 发意图给主线程
4. 主线程 Bridge 收到意图 → **弹出授权弹窗**给用户确认
5. 用户点"确认" → 主线程执行操作 → 结果回传 Worker
6. 用户点"取消" → 主线程 abort → Worker 收到 abort 结果

**为什么 V1 就做**:
- 这是文档里"人类在环(Human-in-the-loop)"的核心实现示范
- 未来所有涉及 DOM / 敏感操作的 skill 都遵循这套 pattern
- 不做的话 form-filler 就是个假 skill,验证不了 Worker sandbox 的价值主张

**V1 只做最简版**:一个原生 `<dialog>` 弹窗,不做美化,由 `@bas/react` 后续做优雅的自定义弹窗接管。

### 6.4 V1 Skill 实施优先级

分三批做,渐进验证架构:

**第 1 批(打标杆)**:验证核心链路
1. `calculator` —— 最简,验证 SKILL.md 规范、渐进披露、Worker 执行、返回值格式

**第 2 批(拓展验证)**:验证多种 skill 模式
2. `datetime`(多操作单 skill)
3. `json-tools`(高频场景)
4. `text-processor`(纯 API)
5. `form-validator`(inputSchema 枚举)

**第 3 批(架构压测)**:验证复杂场景
6. `csv-parser`(OPFS 大文件)
7. `data-aggregator`(数据流水线)
8. `form-filler`(**Worker↔主线程 bridge + 授权弹窗**,最难的留最后)

---

## 7. 版本路线图

| 版本 | 时间预估 | 内容 | 目标 |
|------|---------|------|------|
| **V1** | **3-4 个月** | BYO LLM、OPFS+Worker、渐进披露、React 适配、8 个官方 skill | MVP 上线,开源 |
| V2 | +3-6 个月 | 端侧 LLM 集成、Generative UI、页面级动态 skill、Vue 适配包 | 完整体验 |
| V3 | +6-12 个月 | 云端 LLM 抽象层、skill 市场、企业版托管 | 商业化 |

---

## 8. 风险与开放问题

### 已识别风险

1. **被拿去和 LangChain 对比**:V1 必须把差异化(OPFS+沙箱、渐进披露)做扎实,否则会被认为是"又一个 skill 运行器"
2. **npm scope 冲突**:`@bas` 可能被占,发布前要在 npmjs.com 检查;备选 `@browser-agent-skill/*`
3. **Worker 沙箱安全深坑**:防越权、防意图碰撞需要谨慎设计;V1 保底不引入危险 API
4. **端侧 LLM V2 才做**:V1 阶段实际能跑的 demo 都要依赖用户自带的云端 LLM,冷启动体验取决于用户 LLM 质量

### 开放问题(V1 阶段暂缓,进入实施前不阻塞)

1. **是否留 `bas-devtools/` 目录位置给 V2 调试工具**?—— V1 先不留,V2 需要再加
2. **`LlmAdapter` 是否需要额外提供 `runtime.execute(skillName, args)` 程序化入口**?—— 建议 V1 就加,让高级用户跳过 LLM 直接调用 skill,便于测试;实施阶段决定
3. **npm 包名冲突预案**:`@bas` 若被占,备选 `@browser-agent-skill/*`;发布前再决定
4. **Worker 打包策略**:V1 用 Vite plugin 还是 rollup-plugin-worker?实施阶段决定
5. **SKILL.md 是否支持 `depends` 字段**(skill 依赖其他 skill)?—— V1 不做,V2 有需求再加

---

## 附录 A:决策清单速览

- 战略:B → C
- 与作者关系:D(独立品牌)
- 产品范围:C(运行时 + skill 集合)
- LLM:V1 用 A(BYO),V2+ 扩展 C(混合)
- V1 差异化:①(OPFS + Worker)+ ②(渐进披露)
- SDK 形态:C(core + React 适配包)
- Skill 选品:D(混合精选,V1 出 8 个)
- React 适配层:B(headless 中等版,4 hooks + 3 组件)
- Skill 目录:按类别分子文件夹(tools / data / forms)
- Skill 实施顺序:calculator 打标杆 → 中批 4 个 → form-filler 压测收官
- form-filler 安全:V1 就做人类在环授权弹窗
- 项目名:BrowserAgentSkill
- 协议:MIT
- 结构:Monorepo(pnpm + turborepo)
- 路径:~/Desktop/BrowserAgentSkill/

---

*文档已完整,状态:**待用户终审**。终审通过后,进入 writing-plans 阶段生成分阶段实施计划。*
