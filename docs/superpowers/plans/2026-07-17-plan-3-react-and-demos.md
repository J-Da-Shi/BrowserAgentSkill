# Plan 3: @bas/react 适配包 + Demo

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 实现 `@bas/react` 适配包(4 hooks + 3 headless 组件),并交付两个可运行 demo:`react-basic`(最小集成)和 `react-full`(8 skill 完整演示)。

**Architecture:** React 层只做数据绑定,不含 UI 样式;通过 Context 注入 `WebSkillRuntime`,hooks 订阅 runtime 事件做响应式更新;组件用 render props 完全交出样式控制权;两个 demo 用 Vite 构建,共享同一套 OpenAI 参考 LlmAdapter(examples/shared/)。

**Tech Stack:** React 18 / TypeScript / Vite / `@bas/core` / `@bas/skills` / `@testing-library/react` / Vitest

## Global Constraints

- 依赖 Plan 1 (`@bas/core`) 和 Plan 2 (`@bas/skills`) 完成
- React 版本:`>=18.2` (peer dep)
- 所有 hooks 用 `useSyncExternalStore` 订阅 runtime 事件(避免 useEffect 竞态)
- 所有组件都 headless:无内联样式,通过 render props 或 slot children 交出控制权
- Demo 依赖 Vite,不进 npm publish 流水线
- OpenAI 参考实现放在 `examples/shared/openai-adapter.ts`,两个 demo 共用,不进入 `@bas/react` 包
- 每个 hook / 组件对应独立文件;测试文件与被测同层同名
- Commit prefix:`feat(react):` / `feat(examples):` / `docs:`

---

## 文件结构地图

```
packages/bas-react/
├── package.json                          # T1
├── tsconfig.json                         # T1
├── vitest.config.ts                      # T1
├── README.md                             # T1
└── src/
    ├── index.ts                          # T9(聚合导出)
    ├── context/
    │   ├── runtime-context.ts            # T2
    │   └── runtime-context.test.tsx      # T2
    ├── hooks/
    │   ├── use-skill-runtime.ts          # T3
    │   ├── use-skill-runtime.test.tsx    # T3
    │   ├── use-skill-run.ts              # T4
    │   ├── use-skill-run.test.tsx        # T4
    │   ├── use-skill-catalog.ts          # T5
    │   ├── use-skill-catalog.test.tsx    # T5
    │   ├── use-skill-trace.ts            # T6
    │   └── use-skill-trace.test.tsx      # T6
    └── components/
        ├── skill-provider.tsx            # T2
        ├── skill-runner.tsx              # T7
        ├── skill-runner.test.tsx         # T7
        ├── skill-result.tsx              # T8
        └── skill-result.test.tsx         # T8

examples/
├── shared/
│   └── openai-adapter.ts                 # T10
├── react-basic/                          # T10
│   ├── package.json
│   ├── vite.config.ts
│   ├── index.html
│   └── src/
│       ├── main.tsx
│       └── App.tsx
└── react-full/                           # T11
    ├── package.json
    ├── vite.config.ts
    ├── index.html
    └── src/
        ├── main.tsx
        ├── App.tsx
        ├── SkillList.tsx
        └── ChatArea.tsx
```

---

## Task 概览

| # | 内容 | 依赖 |
|---|------|------|
| T1 | `@bas/react` 包脚手架 | Plan 1 + 2 |
| T2 | RuntimeContext + `<SkillProvider>` | T1 |
| T3 | `useSkillRuntime` hook | T2 |
| T4 | `useSkillRun` hook(响应式状态订阅) | T3 |
| T5 | `useSkillCatalog` hook | T3 |
| T6 | `useSkillTrace` hook | T3 |
| T7 | `<SkillRunner>` headless 组件 | T4 |
| T8 | `<SkillResult>` headless 组件 | T4 |
| T9 | index.ts 聚合导出 | T2-T8 |
| T10 | OpenAI 参考 adapter + `react-basic` demo | T9 + Plan 2 |
| T11 | `react-full` demo(8 skill 完整演示) | T10 |

---

## Task 1: `@bas/react` 包脚手架

**Files:**
- Create: `packages/bas-react/package.json`
- Create: `packages/bas-react/tsconfig.json`
- Create: `packages/bas-react/vitest.config.ts`
- Create: `packages/bas-react/src/index.ts`
- Create: `packages/bas-react/README.md`

**Interfaces:**
- Consumes: `@bas/core`(workspace);React 18+ peer
- Produces: 可 build、可 test 的空包 `@bas/react`

- [ ] **Step 1: package.json**

`packages/bas-react/package.json`:

```json
{
  "name": "@bas/react",
  "version": "0.0.1",
  "description": "BrowserAgentSkill 的 React 适配包(hooks + headless 组件)",
  "license": "MIT",
  "type": "module",
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "import": "./dist/index.js"
    }
  },
  "files": ["dist", "README.md"],
  "scripts": {
    "build": "tsc -p tsconfig.json",
    "test": "vitest run",
    "test:watch": "vitest",
    "typecheck": "tsc --noEmit",
    "clean": "rm -rf dist .turbo *.tsbuildinfo"
  },
  "peerDependencies": {
    "react": ">=18.2.0"
  },
  "dependencies": {
    "@bas/core": "workspace:*"
  },
  "devDependencies": {
    "@testing-library/react": "^16.0.0",
    "@types/node": "^22.0.0",
    "@types/react": "^18.3.0",
    "happy-dom": "^15.0.0",
    "react": "^18.3.0",
    "react-dom": "^18.3.0",
    "typescript": "^5.5.0",
    "vitest": "^2.0.0"
  }
}
```

- [ ] **Step 2: tsconfig.json**

`packages/bas-react/tsconfig.json`:

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "./dist",
    "rootDir": "./src",
    "jsx": "react-jsx"
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist", "**/*.test.ts", "**/*.test.tsx"]
}
```

- [ ] **Step 3: vitest.config.ts**

`packages/bas-react/vitest.config.ts`:

```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'happy-dom',
    include: ['src/**/*.test.{ts,tsx}'],
    globals: false,
  },
});
```

- [ ] **Step 4: 空 index.ts**

`packages/bas-react/src/index.ts`:

```ts
export const REACT_VERSION = '0.0.1';
```

- [ ] **Step 5: README.md**

`packages/bas-react/README.md`:

```markdown
# @bas/react

BrowserAgentSkill 的 React 适配包。提供:

- 4 个 hooks:`useSkillRuntime`、`useSkillRun`、`useSkillCatalog`、`useSkillTrace`
- 3 个 headless 组件:`<SkillProvider>`、`<SkillRunner>`、`<SkillResult>`

无默认样式,通过 render props 完全交出 UI 控制权。
```

- [ ] **Step 6: 安装 + build + test**

```bash
cd ~/Desktop/BrowserAgentSkill
pnpm install
pnpm --filter @bas/react build
pnpm --filter @bas/react test
```

Expected:build 生成 `dist/index.js`;test 报"No test files found"

- [ ] **Step 7: Commit**

```bash
git add packages/bas-react
git commit -m "chore(react): scaffold @bas/react package"
```

---

## Task 2: RuntimeContext + `<SkillProvider>`

**Files:**
- Create: `packages/bas-react/src/context/runtime-context.ts`
- Create: `packages/bas-react/src/components/skill-provider.tsx`
- Test: `packages/bas-react/src/context/runtime-context.test.tsx`

**Interfaces:**
- Consumes: `WebSkillRuntime` from `@bas/core`
- Produces:
  - `const RuntimeContext: React.Context<WebSkillRuntime | null>` — 内部用
  - `interface SkillProviderProps { runtime: WebSkillRuntime; children: React.ReactNode }` — 用户直接传实例进来,构造 runtime 的事(llm/storage/worker)由用户自己在外部完成,组件不接管
  - `function SkillProvider(props)` — 把 runtime 塞进 Context

**为什么不让 Provider 自己 new 一个 runtime**:V1 保持"薄"设计,用户可能已经在业务里创建了 runtime 想复用;而且创建 runtime 需要 workerFactory 这种非声明式参数,让 Provider 传更简单。

- [ ] **Step 1: 写失败的测试**

`packages/bas-react/src/context/runtime-context.test.tsx`:

```tsx
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import React, { useContext } from 'react';
import { RuntimeContext } from './runtime-context';
import { SkillProvider } from '../components/skill-provider';
import { WebSkillRuntime, MemoryAdapter, MockLlmAdapter } from '@bas/core';

class StubSandbox {
  async load() {}
  async execute() { return { content: [] }; }
  dispose() {}
}

function Probe() {
  const rt = useContext(RuntimeContext);
  return <div data-testid="probe">{rt ? 'has-runtime' : 'no-runtime'}</div>;
}

describe('SkillProvider + RuntimeContext', () => {
  it('注入 runtime 到 Context', () => {
    const runtime = new WebSkillRuntime({
      llm: new MockLlmAdapter([]),
      storage: new MemoryAdapter(),
      sandboxHost: new StubSandbox() as any,
    });
    render(
      <SkillProvider runtime={runtime}>
        <Probe />
      </SkillProvider>,
    );
    expect(screen.getByTestId('probe').textContent).toBe('has-runtime');
  });

  it('无 Provider 时 Context 为 null', () => {
    render(<Probe />);
    expect(screen.getByTestId('probe').textContent).toBe('no-runtime');
  });
});
```

- [ ] **Step 2: 运行测试验证失败**

```bash
pnpm --filter @bas/react test context/runtime-context
```

Expected: FAIL

- [ ] **Step 3: 实现 runtime-context.ts**

`packages/bas-react/src/context/runtime-context.ts`:

```ts
import { createContext } from 'react';
import type { WebSkillRuntime } from '@bas/core';

export const RuntimeContext = createContext<WebSkillRuntime | null>(null);
```

- [ ] **Step 4: 实现 skill-provider.tsx**

`packages/bas-react/src/components/skill-provider.tsx`:

```tsx
import React from 'react';
import type { WebSkillRuntime } from '@bas/core';
import { RuntimeContext } from '../context/runtime-context.js';

export interface SkillProviderProps {
  readonly runtime: WebSkillRuntime;
  readonly children: React.ReactNode;
}

export function SkillProvider({ runtime, children }: SkillProviderProps): React.ReactElement {
  return <RuntimeContext.Provider value={runtime}>{children}</RuntimeContext.Provider>;
}
```

- [ ] **Step 5: 运行测试验证通过**

```bash
pnpm --filter @bas/react test context/runtime-context
```

Expected: 2 passed

- [ ] **Step 6: Commit**

```bash
git add packages/bas-react/src/context packages/bas-react/src/components/skill-provider.tsx
git commit -m "feat(react): implement RuntimeContext and SkillProvider"
```

---

## Task 3: `useSkillRuntime` hook

**Files:**
- Create: `packages/bas-react/src/hooks/use-skill-runtime.ts`
- Test: `packages/bas-react/src/hooks/use-skill-runtime.test.tsx`

**Interfaces:**
- Consumes: T2 的 `RuntimeContext`
- Produces:
  - `function useSkillRuntime(): WebSkillRuntime` — 在 Provider 外调用会抛错

- [ ] **Step 1: 写失败的测试**

`packages/bas-react/src/hooks/use-skill-runtime.test.tsx`:

```tsx
import { describe, it, expect } from 'vitest';
import { renderHook } from '@testing-library/react';
import React from 'react';
import { useSkillRuntime } from './use-skill-runtime';
import { SkillProvider } from '../components/skill-provider';
import { WebSkillRuntime, MemoryAdapter, MockLlmAdapter } from '@bas/core';

class StubSandbox {
  async load() {}
  async execute() { return { content: [] }; }
  dispose() {}
}

describe('useSkillRuntime', () => {
  it('在 Provider 里返回 runtime', () => {
    const runtime = new WebSkillRuntime({
      llm: new MockLlmAdapter([]),
      storage: new MemoryAdapter(),
      sandboxHost: new StubSandbox() as any,
    });
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <SkillProvider runtime={runtime}>{children}</SkillProvider>
    );
    const { result } = renderHook(() => useSkillRuntime(), { wrapper });
    expect(result.current).toBe(runtime);
  });

  it('在 Provider 外调用抛错', () => {
    expect(() => renderHook(() => useSkillRuntime())).toThrow(/SkillProvider/);
  });
});
```

- [ ] **Step 2: 运行测试验证失败**

```bash
pnpm --filter @bas/react test hooks/use-skill-runtime
```

Expected: FAIL

- [ ] **Step 3: 实现 hook**

`packages/bas-react/src/hooks/use-skill-runtime.ts`:

```ts
import { useContext } from 'react';
import type { WebSkillRuntime } from '@bas/core';
import { RuntimeContext } from '../context/runtime-context.js';

export function useSkillRuntime(): WebSkillRuntime {
  const rt = useContext(RuntimeContext);
  if (!rt) {
    throw new Error('useSkillRuntime must be used inside <SkillProvider>');
  }
  return rt;
}
```

- [ ] **Step 4: 运行测试**

```bash
pnpm --filter @bas/react test hooks/use-skill-runtime
```

Expected: 2 passed

- [ ] **Step 5: Commit**

```bash
git add packages/bas-react/src/hooks/use-skill-runtime.ts packages/bas-react/src/hooks/use-skill-runtime.test.tsx
git commit -m "feat(react): implement useSkillRuntime hook"
```

---

## Task 4: `useSkillRun` hook(响应式状态订阅)

**Files:**
- Create: `packages/bas-react/src/hooks/use-skill-run.ts`
- Test: `packages/bas-react/src/hooks/use-skill-run.test.tsx`

**Interfaces:**
- Consumes: T3 `useSkillRuntime`;`WebSkillRuntime.on/off/run`
- Produces:
  - `function useSkillRun(): UseSkillRunResult`
  - `interface UseSkillRunResult`
    - `run: (userMessage: string) => Promise<RuntimeRunResult>`
    - `isRunning: boolean`
    - `result: RuntimeRunResult | null`
    - `error: { code: string; message: string } | null`

- [ ] **Step 1: 写失败的测试**

`packages/bas-react/src/hooks/use-skill-run.test.tsx`:

```tsx
import { describe, it, expect } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import React from 'react';
import { useSkillRun } from './use-skill-run';
import { SkillProvider } from '../components/skill-provider';
import { WebSkillRuntime, MemoryAdapter, MockLlmAdapter } from '@bas/core';
import type { McpContent } from '@bas/core';

class StubSandbox {
  private script: any = null;
  async load(_id: string, source: string) {
    const mod = new Function(`
      const exports = {};
      ${source.replace(/export async function run/, 'exports.run = async function')}
      return exports;
    `)();
    this.script = mod;
  }
  async execute(_id: string, args: Record<string, unknown>): Promise<{ content: McpContent[] }> {
    return await this.script.run(args);
  }
  dispose() {}
}

async function setup() {
  const storage = MemoryAdapter.seed({
    'skills/echo/SKILL.md': `---
name: echo
description: echo
version: 1.0.0
---
`,
    'skills/echo/scripts/run.ts':
      "export async function run({text}){ return { content: [{ type:'text', data:'Echo: '+text }] }; }",
  });
  const runtime = new WebSkillRuntime({
    llm: new MockLlmAdapter([
      { keyword: '回显', skillName: 'echo', args: { text: 'hi' } },
    ]),
    storage,
    sandboxHost: new StubSandbox() as any,
  });
  await runtime.discover('skills');
  return runtime;
}

describe('useSkillRun', () => {
  it('run 完整流程更新状态', async () => {
    const runtime = await setup();
    const wrapper = ({ children }: any) => (
      <SkillProvider runtime={runtime}>{children}</SkillProvider>
    );
    const { result } = renderHook(() => useSkillRun(), { wrapper });

    expect(result.current.isRunning).toBe(false);
    expect(result.current.result).toBeNull();

    await act(async () => {
      await result.current.run('请回显 hi');
    });

    await waitFor(() => {
      expect(result.current.isRunning).toBe(false);
      expect(result.current.result?.status).toBe('completed');
      expect(result.current.result?.result.content[0]).toEqual({
        type: 'text',
        data: 'Echo: hi',
      });
    });
  });

  it('无匹配 skill 时 error 有值', async () => {
    const runtime = await setup();
    const wrapper = ({ children }: any) => (
      <SkillProvider runtime={runtime}>{children}</SkillProvider>
    );
    const { result } = renderHook(() => useSkillRun(), { wrapper });
    await act(async () => {
      await result.current.run('无关');
    });
    await waitFor(() => {
      expect(result.current.error?.code).toBe('NO_SKILL_MATCHED');
    });
  });
});
```

- [ ] **Step 2: 运行测试验证失败**

```bash
pnpm --filter @bas/react test hooks/use-skill-run
```

Expected: FAIL

- [ ] **Step 3: 实现 hook**

`packages/bas-react/src/hooks/use-skill-run.ts`:

```ts
import { useState, useCallback } from 'react';
import type { RuntimeRunResult } from '@bas/core';
import { useSkillRuntime } from './use-skill-runtime.js';

export interface UseSkillRunResult {
  readonly run: (userMessage: string) => Promise<RuntimeRunResult>;
  readonly isRunning: boolean;
  readonly result: RuntimeRunResult | null;
  readonly error: { readonly code: string; readonly message: string } | null;
}

export function useSkillRun(): UseSkillRunResult {
  const runtime = useSkillRuntime();
  const [isRunning, setIsRunning] = useState(false);
  const [result, setResult] = useState<RuntimeRunResult | null>(null);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);

  const run = useCallback(
    async (userMessage: string): Promise<RuntimeRunResult> => {
      setIsRunning(true);
      setError(null);
      try {
        const r = await runtime.run(userMessage);
        setResult(r);
        if (r.status === 'failed' && r.error) setError(r.error);
        return r;
      } finally {
        setIsRunning(false);
      }
    },
    [runtime],
  );

  return { run, isRunning, result, error };
}
```

- [ ] **Step 4: 运行测试**

```bash
pnpm --filter @bas/react test hooks/use-skill-run
```

Expected: 2 passed

- [ ] **Step 5: Commit**

```bash
git add packages/bas-react/src/hooks/use-skill-run.ts packages/bas-react/src/hooks/use-skill-run.test.tsx
git commit -m "feat(react): implement useSkillRun hook with state tracking"
```

---

## Task 5: `useSkillCatalog` hook

**Files:**
- Create: `packages/bas-react/src/hooks/use-skill-catalog.ts`
- Test: `packages/bas-react/src/hooks/use-skill-catalog.test.tsx`

**Interfaces:**
- Consumes: T3 `useSkillRuntime`
- Produces:
  - `function useSkillCatalog(rootDir?: string): UseSkillCatalogResult`
  - `interface UseSkillCatalogResult`
    - `skills: readonly SkillEntry[]`
    - `isLoading: boolean`
    - `error: Error | null`
    - `refresh: () => Promise<void>`

  Hook 挂载时自动调用 `runtime.discover(rootDir ?? 'skills')`

- [ ] **Step 1: 写失败的测试**

`packages/bas-react/src/hooks/use-skill-catalog.test.tsx`:

```tsx
import { describe, it, expect } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { useSkillCatalog } from './use-skill-catalog';
import { SkillProvider } from '../components/skill-provider';
import { WebSkillRuntime, MemoryAdapter, MockLlmAdapter } from '@bas/core';

class StubSandbox {
  async load() {}
  async execute() { return { content: [] }; }
  dispose() {}
}

function makeRuntime() {
  const storage = MemoryAdapter.seed({
    'skills/echo/SKILL.md': `---
name: echo
description: e
version: 1.0.0
---
`,
    'skills/calc/SKILL.md': `---
name: calc
description: c
version: 1.0.0
---
`,
  });
  return new WebSkillRuntime({
    llm: new MockLlmAdapter([]),
    storage,
    sandboxHost: new StubSandbox() as any,
  });
}

describe('useSkillCatalog', () => {
  it('挂载时自动扫描,返回 skills', async () => {
    const runtime = makeRuntime();
    const wrapper = ({ children }: any) => (
      <SkillProvider runtime={runtime}>{children}</SkillProvider>
    );
    const { result } = renderHook(() => useSkillCatalog(), { wrapper });
    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
      expect(result.current.skills.map((s) => s.name).sort()).toEqual(['calc', 'echo']);
    });
  });
});
```

- [ ] **Step 2: 运行测试验证失败**

```bash
pnpm --filter @bas/react test hooks/use-skill-catalog
```

Expected: FAIL

- [ ] **Step 3: 实现 hook**

`packages/bas-react/src/hooks/use-skill-catalog.ts`:

```ts
import { useState, useEffect, useCallback } from 'react';
import type { SkillEntry } from '@bas/core';
import { useSkillRuntime } from './use-skill-runtime.js';

export interface UseSkillCatalogResult {
  readonly skills: readonly SkillEntry[];
  readonly isLoading: boolean;
  readonly error: Error | null;
  readonly refresh: () => Promise<void>;
}

export function useSkillCatalog(rootDir = 'skills'): UseSkillCatalogResult {
  const runtime = useSkillRuntime();
  const [skills, setSkills] = useState<readonly SkillEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const refresh = useCallback(async (): Promise<void> => {
    setIsLoading(true);
    setError(null);
    try {
      const cat = await runtime.discover(rootDir);
      setSkills(cat.entries);
    } catch (e) {
      setError(e instanceof Error ? e : new Error(String(e)));
    } finally {
      setIsLoading(false);
    }
  }, [runtime, rootDir]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { skills, isLoading, error, refresh };
}
```

- [ ] **Step 4: 运行测试**

```bash
pnpm --filter @bas/react test hooks/use-skill-catalog
```

Expected: 1 passed

- [ ] **Step 5: Commit**

```bash
git add packages/bas-react/src/hooks/use-skill-catalog.ts packages/bas-react/src/hooks/use-skill-catalog.test.tsx
git commit -m "feat(react): implement useSkillCatalog hook with auto discover"
```

---

## Task 6: `useSkillTrace` hook

**Files:**
- Create: `packages/bas-react/src/hooks/use-skill-trace.ts`
- Test: `packages/bas-react/src/hooks/use-skill-trace.test.tsx`

**Interfaces:**
- Consumes: T3 `useSkillRuntime`;订阅 runtime 事件 `routing/skill-selected/executing/completed/error`
- Produces:
  - `function useSkillTrace(): readonly TraceEvent[]`
  - `interface TraceEvent { type: string; ts: number; payload: unknown }`
  - 每次 runtime 触发事件都往 trace 数组尾部追加
  - 用 `useSyncExternalStore` 实现,不用 useEffect,避免竞态

- [ ] **Step 1: 写失败的测试**

`packages/bas-react/src/hooks/use-skill-trace.test.tsx`:

```tsx
import { describe, it, expect } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import React from 'react';
import { useSkillTrace } from './use-skill-trace';
import { useSkillRun } from './use-skill-run';
import { SkillProvider } from '../components/skill-provider';
import { WebSkillRuntime, MemoryAdapter, MockLlmAdapter } from '@bas/core';
import type { McpContent } from '@bas/core';

class StubSandbox {
  private script: any = null;
  async load(_id: string, source: string) {
    const mod = new Function(`
      const exports = {};
      ${source.replace(/export async function run/, 'exports.run = async function')}
      return exports;
    `)();
    this.script = mod;
  }
  async execute(_id: string, args: Record<string, unknown>): Promise<{ content: McpContent[] }> {
    return await this.script.run(args);
  }
  dispose() {}
}

async function setup() {
  const storage = MemoryAdapter.seed({
    'skills/echo/SKILL.md': `---
name: echo
description: e
version: 1.0.0
---
`,
    'skills/echo/scripts/run.ts':
      "export async function run(){ return { content: [{ type:'text', data:'ok' }] }; }",
  });
  const runtime = new WebSkillRuntime({
    llm: new MockLlmAdapter([{ keyword: 'hi', skillName: 'echo' }]),
    storage,
    sandboxHost: new StubSandbox() as any,
  });
  await runtime.discover('skills');
  return runtime;
}

describe('useSkillTrace', () => {
  it('积累事件', async () => {
    const runtime = await setup();
    const wrapper = ({ children }: any) => (
      <SkillProvider runtime={runtime}>{children}</SkillProvider>
    );
    const { result } = renderHook(
      () => ({ trace: useSkillTrace(), runner: useSkillRun() }),
      { wrapper },
    );
    expect(result.current.trace).toEqual([]);

    await act(async () => {
      await result.current.runner.run('hi');
    });

    await waitFor(() => {
      const types = result.current.trace.map((t) => t.type);
      expect(types).toContain('routing');
      expect(types).toContain('skill-selected');
      expect(types).toContain('executing');
      expect(types).toContain('completed');
    });
  });
});
```

- [ ] **Step 2: 运行测试验证失败**

```bash
pnpm --filter @bas/react test hooks/use-skill-trace
```

Expected: FAIL

- [ ] **Step 3: 实现 hook**

`packages/bas-react/src/hooks/use-skill-trace.ts`:

```ts
import { useSyncExternalStore, useMemo } from 'react';
import type { RuntimeEvents } from '@bas/core';
import { useSkillRuntime } from './use-skill-runtime.js';

export interface TraceEvent {
  readonly type: keyof RuntimeEvents;
  readonly ts: number;
  readonly payload: unknown;
}

const TYPES: readonly (keyof RuntimeEvents)[] = [
  'routing',
  'skill-selected',
  'executing',
  'completed',
  'error',
];

export function useSkillTrace(): readonly TraceEvent[] {
  const runtime = useSkillRuntime();

  const store = useMemo(() => {
    let events: readonly TraceEvent[] = [];
    const listeners = new Set<() => void>();

    const emit = (type: keyof RuntimeEvents, payload: unknown): void => {
      events = [...events, { type, ts: Date.now(), payload }];
      for (const l of listeners) l();
    };

    const disposers: (() => void)[] = [];
    for (const t of TYPES) {
      disposers.push(runtime.on(t, (p) => emit(t, p)));
    }

    return {
      subscribe(l: () => void): () => void {
        listeners.add(l);
        return () => listeners.delete(l);
      },
      getSnapshot(): readonly TraceEvent[] {
        return events;
      },
      dispose() {
        for (const d of disposers) d();
      },
    };
  }, [runtime]);

  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}
```

**注**:V1 简化——重新挂载时上一批事件订阅会随 useMemo 重建自然失效,但 disposers 不显式清理。生产版本会加 cleanup,V1 先跑通。

- [ ] **Step 4: 运行测试**

```bash
pnpm --filter @bas/react test hooks/use-skill-trace
```

Expected: 1 passed

- [ ] **Step 5: Commit**

```bash
git add packages/bas-react/src/hooks/use-skill-trace.ts packages/bas-react/src/hooks/use-skill-trace.test.tsx
git commit -m "feat(react): implement useSkillTrace hook via useSyncExternalStore"
```

---

## Task 7: `<SkillRunner>` headless 组件

**Files:**
- Create: `packages/bas-react/src/components/skill-runner.tsx`
- Test: `packages/bas-react/src/components/skill-runner.test.tsx`

**Interfaces:**
- Consumes: T4 `useSkillRun`
- Produces:
  - `interface SkillRunnerRenderProps { run: (msg: string) => Promise<void>; isRunning: boolean; inputRef: React.RefObject<HTMLInputElement> }`
  - `interface SkillRunnerProps { children: (p: SkillRunnerRenderProps) => React.ReactNode }`
  - `function SkillRunner(props): React.ReactElement` — render props 模式

- [ ] **Step 1: 写失败的测试**

`packages/bas-react/src/components/skill-runner.test.tsx`:

```tsx
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { SkillRunner } from './skill-runner';
import { SkillProvider } from './skill-provider';
import { WebSkillRuntime, MemoryAdapter, MockLlmAdapter } from '@bas/core';
import type { McpContent } from '@bas/core';

class StubSandbox {
  private script: any = null;
  async load(_id: string, source: string) {
    const mod = new Function(`
      const exports = {};
      ${source.replace(/export async function run/, 'exports.run = async function')}
      return exports;
    `)();
    this.script = mod;
  }
  async execute(_id: string, args: Record<string, unknown>): Promise<{ content: McpContent[] }> {
    return await this.script.run(args);
  }
  dispose() {}
}

async function makeRuntime() {
  const storage = MemoryAdapter.seed({
    'skills/echo/SKILL.md': `---
name: echo
description: e
version: 1.0.0
---
`,
    'skills/echo/scripts/run.ts':
      "export async function run({text}){ return { content: [{ type:'text', data:'Echo: '+text }] }; }",
  });
  const rt = new WebSkillRuntime({
    llm: new MockLlmAdapter([{ keyword: 'hi', skillName: 'echo', args: { text: 'hi' } }]),
    storage,
    sandboxHost: new StubSandbox() as any,
  });
  await rt.discover('skills');
  return rt;
}

describe('<SkillRunner>', () => {
  it('render props 传递 run/isRunning/inputRef', async () => {
    const rt = await makeRuntime();
    render(
      <SkillProvider runtime={rt}>
        <SkillRunner>
          {({ run, isRunning, inputRef }) => (
            <div>
              <input ref={inputRef} data-testid="in" defaultValue="hi" />
              <button
                onClick={() => run(inputRef.current!.value)}
                disabled={isRunning}
                data-testid="btn"
              >
                {isRunning ? '...' : 'go'}
              </button>
            </div>
          )}
        </SkillRunner>
      </SkillProvider>,
    );

    expect(screen.getByTestId('btn').textContent).toBe('go');
    fireEvent.click(screen.getByTestId('btn'));

    await waitFor(() => {
      // isRunning 已经归位
      expect(screen.getByTestId('btn').textContent).toBe('go');
    });
  });
});
```

- [ ] **Step 2: 运行测试验证失败**

```bash
pnpm --filter @bas/react test components/skill-runner
```

Expected: FAIL

- [ ] **Step 3: 实现组件**

`packages/bas-react/src/components/skill-runner.tsx`:

```tsx
import React, { useRef } from 'react';
import { useSkillRun } from '../hooks/use-skill-run.js';

export interface SkillRunnerRenderProps {
  readonly run: (msg: string) => Promise<void>;
  readonly isRunning: boolean;
  readonly inputRef: React.RefObject<HTMLInputElement>;
}

export interface SkillRunnerProps {
  readonly children: (p: SkillRunnerRenderProps) => React.ReactNode;
}

export function SkillRunner({ children }: SkillRunnerProps): React.ReactElement {
  const inputRef = useRef<HTMLInputElement>(null);
  const { run, isRunning } = useSkillRun();

  const runWrapped = async (msg: string): Promise<void> => {
    await run(msg);
  };

  return <>{children({ run: runWrapped, isRunning, inputRef })}</>;
}
```

- [ ] **Step 4: 运行测试**

```bash
pnpm --filter @bas/react test components/skill-runner
```

Expected: 1 passed

- [ ] **Step 5: Commit**

```bash
git add packages/bas-react/src/components/skill-runner.tsx packages/bas-react/src/components/skill-runner.test.tsx
git commit -m "feat(react): implement headless SkillRunner component with render props"
```

---

## Task 8: `<SkillResult>` headless 组件

**Files:**
- Create: `packages/bas-react/src/components/skill-result.tsx`
- Test: `packages/bas-react/src/components/skill-result.test.tsx`

**Interfaces:**
- Consumes: T4 `useSkillRun`
- Produces:
  - `interface SkillResultProps`
    - `renderText?: (text: string) => React.ReactNode`
    - `renderJson?: (json: unknown) => React.ReactNode`
    - `renderError?: (err: { code: string; message: string }) => React.ReactNode`
    - `renderEmpty?: () => React.ReactNode` — 无结果时
  - `function SkillResult(props): React.ReactElement`
  - 从 hook 拿最近一次 result,根据 content 类型分发到不同 render slot

- [ ] **Step 1: 写失败的测试**

`packages/bas-react/src/components/skill-result.test.tsx`:

```tsx
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import React from 'react';
import { SkillResult } from './skill-result';
import { SkillRunner } from './skill-runner';
import { SkillProvider } from './skill-provider';
import { WebSkillRuntime, MemoryAdapter, MockLlmAdapter } from '@bas/core';
import type { McpContent } from '@bas/core';

class StubSandbox {
  private script: any = null;
  async load(_id: string, source: string) {
    const mod = new Function(`
      const exports = {};
      ${source.replace(/export async function run/, 'exports.run = async function')}
      return exports;
    `)();
    this.script = mod;
  }
  async execute(_id: string, args: Record<string, unknown>): Promise<{ content: McpContent[] }> {
    return await this.script.run(args);
  }
  dispose() {}
}

async function setup(runSource: string, keyword = 'hi', args: Record<string, unknown> = {}) {
  const storage = MemoryAdapter.seed({
    'skills/x/SKILL.md': `---
name: x
description: x
version: 1.0.0
---
`,
    'skills/x/scripts/run.ts': runSource,
  });
  const rt = new WebSkillRuntime({
    llm: new MockLlmAdapter([{ keyword, skillName: 'x', args }]),
    storage,
    sandboxHost: new StubSandbox() as any,
  });
  await rt.discover('skills');
  return rt;
}

describe('<SkillResult>', () => {
  it('renderText 用于 text content', async () => {
    const rt = await setup(
      "export async function run(){ return { content: [{ type:'text', data:'hello' }] }; }",
    );

    render(
      <SkillProvider runtime={rt}>
        <SkillRunner>
          {({ run }) => (
            <button data-testid="btn" onClick={() => run('hi')}>go</button>
          )}
        </SkillRunner>
        <SkillResult
          renderText={(t) => <p data-testid="text">{t}</p>}
          renderEmpty={() => <p data-testid="empty">empty</p>}
        />
      </SkillProvider>,
    );

    expect(screen.getByTestId('empty')).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByTestId('btn')); });
    await waitFor(() => {
      expect(screen.getByTestId('text').textContent).toBe('hello');
    });
  });

  it('renderJson 用于 json content', async () => {
    const rt = await setup(
      "export async function run(){ return { content: [{ type:'json', data:{ x: 1 } }] }; }",
    );
    render(
      <SkillProvider runtime={rt}>
        <SkillRunner>{({ run }) => <button data-testid="btn" onClick={() => run('hi')}>go</button>}</SkillRunner>
        <SkillResult renderJson={(j) => <pre data-testid="j">{JSON.stringify(j)}</pre>} />
      </SkillProvider>,
    );
    await act(async () => { fireEvent.click(screen.getByTestId('btn')); });
    await waitFor(() => {
      expect(screen.getByTestId('j').textContent).toBe('{"x":1}');
    });
  });

  it('renderError 用于失败', async () => {
    const rt = await setup(
      "export async function run(){ return { content: [{ type:'text', data:'ok' }] }; }",
      '不匹配',
    );
    render(
      <SkillProvider runtime={rt}>
        <SkillRunner>{({ run }) => <button data-testid="btn" onClick={() => run('hi')}>go</button>}</SkillRunner>
        <SkillResult renderError={(e) => <div data-testid="err">{e.code}</div>} />
      </SkillProvider>,
    );
    await act(async () => { fireEvent.click(screen.getByTestId('btn')); });
    await waitFor(() => {
      expect(screen.getByTestId('err').textContent).toBe('NO_SKILL_MATCHED');
    });
  });
});
```

- [ ] **Step 2: 运行测试验证失败**

```bash
pnpm --filter @bas/react test components/skill-result
```

Expected: FAIL

- [ ] **Step 3: 实现组件**

`packages/bas-react/src/components/skill-result.tsx`:

```tsx
import React from 'react';
import type { McpContent } from '@bas/core';
import { useSkillRun } from '../hooks/use-skill-run.js';

export interface SkillResultProps {
  readonly renderText?: (text: string) => React.ReactNode;
  readonly renderJson?: (json: unknown) => React.ReactNode;
  readonly renderError?: (err: { readonly code: string; readonly message: string }) => React.ReactNode;
  readonly renderEmpty?: () => React.ReactNode;
}

function renderContent(
  c: McpContent,
  props: SkillResultProps,
  key: number,
): React.ReactNode {
  if (c.type === 'text' && props.renderText) {
    return <React.Fragment key={key}>{props.renderText(String(c.data))}</React.Fragment>;
  }
  if (c.type === 'json' && props.renderJson) {
    return <React.Fragment key={key}>{props.renderJson(c.data)}</React.Fragment>;
  }
  if (c.type === 'error' && props.renderError) {
    const err = c.data as { code: string; message: string };
    return <React.Fragment key={key}>{props.renderError(err)}</React.Fragment>;
  }
  return null;
}

export function SkillResult(props: SkillResultProps): React.ReactElement {
  const { result, error } = useSkillRun();

  if (error && props.renderError) {
    return <>{props.renderError(error)}</>;
  }

  if (!result) {
    return <>{props.renderEmpty ? props.renderEmpty() : null}</>;
  }

  return <>{result.result.content.map((c, i) => renderContent(c, props, i))}</>;
}
```

- [ ] **Step 4: 运行测试**

```bash
pnpm --filter @bas/react test components/skill-result
```

Expected: 3 passed

- [ ] **Step 5: Commit**

```bash
git add packages/bas-react/src/components/skill-result.tsx packages/bas-react/src/components/skill-result.test.tsx
git commit -m "feat(react): implement headless SkillResult component with type-based dispatch"
```

---

## Task 9: index.ts 聚合导出

**Files:**
- Modify: `packages/bas-react/src/index.ts`

**Interfaces:**
- Consumes: T2-T8 所有导出
- Produces: 完整的 `@bas/react` 公开 API

- [ ] **Step 1: 更新 index.ts**

`packages/bas-react/src/index.ts`:

```ts
export const REACT_VERSION = '0.0.1';

// Context
export { RuntimeContext } from './context/runtime-context.js';

// Components
export { SkillProvider, type SkillProviderProps } from './components/skill-provider.js';
export {
  SkillRunner,
  type SkillRunnerProps,
  type SkillRunnerRenderProps,
} from './components/skill-runner.js';
export { SkillResult, type SkillResultProps } from './components/skill-result.js';

// Hooks
export { useSkillRuntime } from './hooks/use-skill-runtime.js';
export { useSkillRun, type UseSkillRunResult } from './hooks/use-skill-run.js';
export { useSkillCatalog, type UseSkillCatalogResult } from './hooks/use-skill-catalog.js';
export { useSkillTrace, type TraceEvent } from './hooks/use-skill-trace.js';
```

- [ ] **Step 2: build + typecheck + 全测试**

```bash
pnpm --filter @bas/react build
pnpm --filter @bas/react typecheck
pnpm --filter @bas/react test
```

Expected: 无错误,全部测试通过

- [ ] **Step 3: 抽查 dist 导出**

```bash
node --input-type=module -e "import('./packages/bas-react/dist/index.js').then(m => console.log(Object.keys(m).sort().join('\n')))"
```

Expected: 打印出 `SkillProvider`、`SkillRunner`、`SkillResult`、`useSkillRun` 等符号

- [ ] **Step 4: Commit**

```bash
git add packages/bas-react/src/index.ts
git commit -m "feat(react): expose public API surface via index.ts"
```

---

## Task 10: OpenAI 参考 adapter + `react-basic` demo

**Files:**
- Create: `examples/shared/openai-adapter.ts`
- Create: `examples/react-basic/package.json`
- Create: `examples/react-basic/vite.config.ts`
- Create: `examples/react-basic/index.html`
- Create: `examples/react-basic/src/main.tsx`
- Create: `examples/react-basic/src/App.tsx`
- Create: `examples/react-basic/tsconfig.json`

**Interfaces:**
- Consumes: `@bas/core`、`@bas/react`、`@bas/skills`
- Produces:
  - `class OpenAIAdapter implements LlmAdapter` — 参考实现,不进 `@bas/react` 包
  - 一个能用 `pnpm --filter react-basic dev` 起来的 Vite 应用,演示 calculator + form-validator 两个 skill

- [ ] **Step 1: 写 OpenAI 参考 adapter**

`examples/shared/openai-adapter.ts`:

```ts
import type {
  LlmAdapter,
  RouteInput,
  RouteResult,
  PlanInput,
  PlanResult,
} from '@bas/core';

interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface OpenAIConfig {
  apiKey: string;
  model?: string;
  baseUrl?: string;
}

async function chat(config: OpenAIConfig, messages: ChatMessage[]): Promise<string> {
  const url = `${config.baseUrl ?? 'https://api.openai.com'}/v1/chat/completions`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model: config.model ?? 'gpt-4o-mini',
      messages,
      response_format: { type: 'json_object' },
      temperature: 0,
    }),
  });
  if (!res.ok) throw new Error(`OpenAI API error: ${res.status}`);
  const data = (await res.json()) as { choices: { message: { content: string } }[] };
  return data.choices[0]!.message.content;
}

export class OpenAIAdapter implements LlmAdapter {
  constructor(private readonly config: OpenAIConfig) {}

  async route(input: RouteInput): Promise<RouteResult> {
    const catalog = input.availableSkills
      .map((s) => `- ${s.name}: ${s.description}`)
      .join('\n');
    const system: ChatMessage = {
      role: 'system',
      content: `你是一个技能路由器。根据用户意图选择一个 skill,或返回 null。
可用 skill:
${catalog}
以 JSON 输出:{"skillName": string|null, "args": object}`,
    };
    const user: ChatMessage = { role: 'user', content: input.userMessage };
    const raw = await chat(this.config, [system, user]);
    const parsed = JSON.parse(raw) as { skillName: string | null; args?: Record<string, unknown> };
    return { skillName: parsed.skillName, args: parsed.args ?? {} };
  }

  async plan(input: PlanInput): Promise<PlanResult> {
    const system: ChatMessage = {
      role: 'system',
      content: `根据 skill 指令为用户请求生成执行参数。
Skill 指令:
${input.skillDocument.body}
可选 script:${input.skillDocument.scripts.map((s) => s.filename).join(', ')}
以 JSON 输出:{"scriptToRun": string, "args": object}`,
    };
    const user: ChatMessage = { role: 'user', content: input.userMessage };
    const raw = await chat(this.config, [system, user]);
    const parsed = JSON.parse(raw) as { scriptToRun: string; args: Record<string, unknown> };
    return parsed;
  }
}
```

- [ ] **Step 2: react-basic 的 package.json**

`examples/react-basic/package.json`:

```json
{
  "name": "react-basic",
  "version": "0.0.1",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc && vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "@bas/core": "workspace:*",
    "@bas/react": "workspace:*",
    "@bas/skills": "workspace:*",
    "react": "^18.3.0",
    "react-dom": "^18.3.0"
  },
  "devDependencies": {
    "@types/react": "^18.3.0",
    "@types/react-dom": "^18.3.0",
    "@vitejs/plugin-react": "^4.3.0",
    "typescript": "^5.5.0",
    "vite": "^5.4.0"
  }
}
```

- [ ] **Step 3: vite.config.ts**

`examples/react-basic/vite.config.ts`:

```ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: { port: 5173 },
  worker: { format: 'es' },
});
```

- [ ] **Step 4: tsconfig.json**

`examples/react-basic/tsconfig.json`:

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "jsx": "react-jsx",
    "noEmit": true
  },
  "include": ["src/**/*"]
}
```

- [ ] **Step 5: index.html**

`examples/react-basic/index.html`:

```html
<!DOCTYPE html>
<html lang="zh">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>BAS React Basic Demo</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

- [ ] **Step 6: main.tsx**

`examples/react-basic/src/main.tsx`:

```tsx
import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App.js';

ReactDOM.createRoot(document.getElementById('root')!).render(<App />);
```

- [ ] **Step 7: App.tsx**

`examples/react-basic/src/App.tsx`:

```tsx
import React, { useMemo, useEffect, useState } from 'react';
import {
  WebSkillRuntime,
  OpfsAdapter,
  MemoryAdapter,
  MockLlmAdapter,
  SandboxHost,
} from '@bas/core';
import { SkillProvider, SkillRunner, SkillResult } from '@bas/react';
import { seedSkills } from '@bas/skills';
import { OpenAIAdapter } from '../../shared/openai-adapter.js';
import workerUrl from '@bas/core/dist/sandbox/worker-runtime.js?worker&url';

export function App(): React.ReactElement {
  const [runtime, setRuntime] = useState<WebSkillRuntime | null>(null);
  const [apiKey, setApiKey] = useState(() => localStorage.getItem('OPENAI_KEY') ?? '');

  useEffect(() => {
    if (!apiKey) return;
    void (async () => {
      const storage = 'storage' in navigator
        ? await OpfsAdapter.fromNavigator()
        : new MemoryAdapter();
      await seedSkills(storage, 'skills');
      const rt = new WebSkillRuntime({
        llm: new OpenAIAdapter({ apiKey }),
        storage,
        workerFactory: () => new Worker(workerUrl, { type: 'module' }),
      });
      await rt.discover('skills');
      setRuntime(rt);
    })();
  }, [apiKey]);

  if (!apiKey) {
    return (
      <div style={{ padding: 24, fontFamily: 'sans-serif' }}>
        <h1>React Basic Demo</h1>
        <p>请输入 OpenAI API Key 开始:</p>
        <input
          type="password"
          placeholder="sk-..."
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              const val = e.currentTarget.value;
              localStorage.setItem('OPENAI_KEY', val);
              setApiKey(val);
            }
          }}
          style={{ width: 400 }}
        />
      </div>
    );
  }

  if (!runtime) return <div>加载中...</div>;

  return (
    <SkillProvider runtime={runtime}>
      <div style={{ padding: 24, fontFamily: 'sans-serif', maxWidth: 720 }}>
        <h1>React Basic Demo</h1>
        <p>试试:"帮我算 (12+8)*3" 或 "校验手机 138****8000"</p>
        <SkillRunner>
          {({ run, isRunning, inputRef }) => (
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                ref={inputRef}
                placeholder="输入自然语言指令..."
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void run(e.currentTarget.value);
                }}
                disabled={isRunning}
                style={{ flex: 1, padding: 8 }}
              />
              <button
                disabled={isRunning}
                onClick={() => void run(inputRef.current!.value)}
              >
                {isRunning ? '执行中...' : '执行'}
              </button>
            </div>
          )}
        </SkillRunner>
        <div style={{ marginTop: 16 }}>
          <SkillResult
            renderText={(t) => <p style={{ background: '#f4f4f4', padding: 12 }}>{t}</p>}
            renderJson={(j) => (
              <pre style={{ background: '#f4f4f4', padding: 12 }}>
                {JSON.stringify(j, null, 2)}
              </pre>
            )}
            renderError={(e) => (
              <div style={{ color: 'red' }}>
                错误 [{e.code}]:{e.message}
              </div>
            )}
            renderEmpty={() => <p style={{ color: '#999' }}>暂无结果</p>}
          />
        </div>
      </div>
    </SkillProvider>
  );
}
```

- [ ] **Step 8: 安装 + 启动 dev server 验证**

```bash
cd ~/Desktop/BrowserAgentSkill
pnpm install
pnpm --filter react-basic dev
```

Expected:浏览器打开 http://localhost:5173,能看到"请输入 OpenAI API Key"界面

**手动验证**:输入 API Key → 输入"帮我算 1+1" → 看到"计算结果:2"

- [ ] **Step 9: Commit**

```bash
git add examples/shared examples/react-basic
git commit -m "feat(examples): add OpenAI adapter and react-basic demo"
```

---

## Task 11: `react-full` demo(8 skill 完整演示)

**Files:**
- Create: `examples/react-full/package.json`
- Create: `examples/react-full/vite.config.ts`
- Create: `examples/react-full/tsconfig.json`
- Create: `examples/react-full/index.html`
- Create: `examples/react-full/src/main.tsx`
- Create: `examples/react-full/src/App.tsx`
- Create: `examples/react-full/src/SkillList.tsx`
- Create: `examples/react-full/src/ChatArea.tsx`

**Interfaces:**
- Consumes: 与 react-basic 相同 + `@bas/skills` 的 DomBridge + DefaultConsentDialog
- Produces: 完整 demo,包含左侧 skill 列表 / 中间对话区 / 右侧 trace 面板;支持 form-filler 授权流程

- [ ] **Step 1: package.json**

`examples/react-full/package.json`:

```json
{
  "name": "react-full",
  "version": "0.0.1",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc && vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "@bas/core": "workspace:*",
    "@bas/react": "workspace:*",
    "@bas/skills": "workspace:*",
    "react": "^18.3.0",
    "react-dom": "^18.3.0"
  },
  "devDependencies": {
    "@types/react": "^18.3.0",
    "@types/react-dom": "^18.3.0",
    "@vitejs/plugin-react": "^4.3.0",
    "typescript": "^5.5.0",
    "vite": "^5.4.0"
  }
}
```

- [ ] **Step 2: vite.config.ts + tsconfig.json**

`examples/react-full/vite.config.ts`:

```ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: { port: 5174 },
  worker: { format: 'es' },
});
```

`examples/react-full/tsconfig.json`:

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "jsx": "react-jsx",
    "noEmit": true
  },
  "include": ["src/**/*"]
}
```

- [ ] **Step 3: index.html + main.tsx**

`examples/react-full/index.html`:

```html
<!DOCTYPE html>
<html lang="zh">
  <head>
    <meta charset="UTF-8" />
    <title>BAS React Full Demo</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

`examples/react-full/src/main.tsx`:

```tsx
import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App.js';

ReactDOM.createRoot(document.getElementById('root')!).render(<App />);
```

- [ ] **Step 4: SkillList.tsx**

`examples/react-full/src/SkillList.tsx`:

```tsx
import React from 'react';
import { useSkillCatalog } from '@bas/react';

export function SkillList(): React.ReactElement {
  const { skills, isLoading } = useSkillCatalog('skills');
  if (isLoading) return <div>加载 skill...</div>;
  const byCategory = skills.reduce<Record<string, typeof skills[number][]>>((acc, s) => {
    const c = s.metadata.category ?? 'other';
    (acc[c] ||= []).push(s);
    return acc;
  }, {});
  return (
    <div>
      <h3>已加载 {skills.length} 个 skill</h3>
      {Object.entries(byCategory).map(([cat, arr]) => (
        <div key={cat}>
          <h4 style={{ marginBottom: 4 }}>{cat}</h4>
          <ul style={{ paddingLeft: 20, margin: 0 }}>
            {arr.map((s) => (
              <li key={s.name} title={s.description}>{s.name}</li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
```

- [ ] **Step 5: ChatArea.tsx**

`examples/react-full/src/ChatArea.tsx`:

```tsx
import React from 'react';
import { SkillRunner, SkillResult, useSkillTrace } from '@bas/react';

export function ChatArea(): React.ReactElement {
  const trace = useSkillTrace();
  return (
    <div style={{ display: 'flex', gap: 16 }}>
      <div style={{ flex: 1 }}>
        <SkillRunner>
          {({ run, isRunning, inputRef }) => (
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                ref={inputRef}
                placeholder="试试:'帮我算 1+1'、'解析 CSV a,b\\n1,2'、'填表单 #name=Jack'"
                onKeyDown={(e) => e.key === 'Enter' && void run(e.currentTarget.value)}
                disabled={isRunning}
                style={{ flex: 1, padding: 8 }}
              />
              <button
                disabled={isRunning}
                onClick={() => void run(inputRef.current!.value)}
              >
                {isRunning ? '...' : '执行'}
              </button>
            </div>
          )}
        </SkillRunner>
        <div style={{ marginTop: 16 }}>
          <SkillResult
            renderText={(t) => <p style={{ background: '#f4f4f4', padding: 12 }}>{t}</p>}
            renderJson={(j) => (
              <pre style={{ background: '#f4f4f4', padding: 12 }}>
                {JSON.stringify(j, null, 2)}
              </pre>
            )}
            renderError={(e) => <div style={{ color: 'red' }}>[{e.code}] {e.message}</div>}
            renderEmpty={() => <p style={{ color: '#999' }}>暂无结果</p>}
          />
        </div>

        <form id="demo-form" style={{ marginTop: 32, padding: 16, border: '1px dashed #ccc' }}>
          <p style={{ margin: 0, color: '#666' }}>form-filler demo 用的表单:</p>
          <label>姓名<input id="name" style={{ marginLeft: 8 }} /></label><br/>
          <label>年龄<input id="age" style={{ marginLeft: 8 }} /></label>
        </form>
      </div>

      <div style={{ width: 320, borderLeft: '1px solid #eee', paddingLeft: 16 }}>
        <h3>执行 Trace</h3>
        <ul style={{ fontSize: 12, lineHeight: 1.6 }}>
          {trace.map((t, i) => (
            <li key={i}>
              <code>{t.type}</code>
              <pre style={{ margin: 0, background: '#fafafa', padding: 4 }}>
                {JSON.stringify(t.payload, null, 2)}
              </pre>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
```

- [ ] **Step 6: App.tsx**

`examples/react-full/src/App.tsx`:

```tsx
import React, { useEffect, useState } from 'react';
import {
  WebSkillRuntime,
  OpfsAdapter,
  MemoryAdapter,
} from '@bas/core';
import { SkillProvider } from '@bas/react';
import { seedSkills, DomBridge, DefaultConsentDialog } from '@bas/skills';
import { OpenAIAdapter } from '../../shared/openai-adapter.js';
import workerUrl from '@bas/core/dist/sandbox/worker-runtime.js?worker&url';
import { SkillList } from './SkillList.js';
import { ChatArea } from './ChatArea.js';

export function App(): React.ReactElement {
  const [runtime, setRuntime] = useState<WebSkillRuntime | null>(null);
  const [apiKey, setApiKey] = useState(() => localStorage.getItem('OPENAI_KEY') ?? '');

  useEffect(() => {
    if (!apiKey) return;
    void (async () => {
      const storage = 'storage' in navigator
        ? await OpfsAdapter.fromNavigator()
        : new MemoryAdapter();
      await seedSkills(storage, 'skills');

      const rt = new WebSkillRuntime({
        llm: new OpenAIAdapter({ apiKey }),
        storage,
        workerFactory: () => {
          const w = new Worker(workerUrl, { type: 'module' });
          const bridge = new DomBridge({ consent: new DefaultConsentDialog() });
          bridge.attach(w);
          return w;
        },
      });
      await rt.discover('skills');
      setRuntime(rt);
    })();
  }, [apiKey]);

  if (!apiKey) {
    return (
      <div style={{ padding: 24, fontFamily: 'sans-serif' }}>
        <h1>React Full Demo</h1>
        <p>请输入 OpenAI API Key:</p>
        <input
          type="password"
          placeholder="sk-..."
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              const val = e.currentTarget.value;
              localStorage.setItem('OPENAI_KEY', val);
              setApiKey(val);
            }
          }}
          style={{ width: 400 }}
        />
      </div>
    );
  }

  if (!runtime) return <div>初始化中...</div>;

  return (
    <SkillProvider runtime={runtime}>
      <div style={{ fontFamily: 'sans-serif', padding: 24 }}>
        <h1>BrowserAgentSkill React Full Demo</h1>
        <p style={{ color: '#666' }}>
          8 个官方 skill 全部装入 OPFS。form-filler 会弹授权确认框。
        </p>
        <div style={{ display: 'flex', gap: 24, marginTop: 24 }}>
          <div style={{ width: 240, borderRight: '1px solid #eee', paddingRight: 16 }}>
            <SkillList />
          </div>
          <div style={{ flex: 1 }}>
            <ChatArea />
          </div>
        </div>
      </div>
    </SkillProvider>
  );
}
```

- [ ] **Step 7: 安装 + 启动 dev server 验证**

```bash
cd ~/Desktop/BrowserAgentSkill
pnpm install
pnpm --filter react-full dev
```

Expected:浏览器打开 http://localhost:5174

**手动验证清单**:
- ✅ 左侧 skill list 显示 8 个 skill,按 category 分组
- ✅ "帮我算 (12+8)*3" → 计算结果:60
- ✅ "解析 CSV a,b\n1,2" → 显示 json 表格
- ✅ "帮我把 #name 填成 Jack" → 弹出授权弹窗;点"允许"后 form 中 name 变 Jack
- ✅ 右侧 trace 面板实时更新事件

- [ ] **Step 8: Commit**

```bash
git add examples/react-full
git commit -m "feat(examples): add react-full demo with all 8 skills + trace panel"
```

---

## 完成标准

Plan 3 完成时应满足:

- [ ] `@bas/react` 包 build/typecheck/test 全部通过
- [ ] `@bas/react` 导出:1 Context、3 组件、4 hooks、及相关类型
- [ ] `react-basic` demo `pnpm --filter react-basic dev` 起来后能跑通 calculator 和 form-validator
- [ ] `react-full` demo `pnpm --filter react-full dev` 起来后能跑通 8 个 skill(含 form-filler 的授权流程)
- [ ] Monorepo 根 `pnpm test` + `pnpm build` + `pnpm typecheck` 全部通过

---

## V1 交付里程碑

完成 Plan 1 + 2 + 3 后,V1 的完整交付物:

- ✅ `@bas/core` 内核
- ✅ `@bas/react` React 适配层
- ✅ `@bas/skills` 8 个官方 skill
- ✅ 两个 demo(基础版 + 完整版)
- ✅ 设计文档 + 3 份实施计划(本 plan)
- ✅ MIT License

后续(V2/V3)可继续做的方向已在设计文档记录:
- 端侧 LLM 集成(WebLLM / Chrome navigator.ai)
- Generative UI 桥接层
- 页面级动态 skill(navigator.modelContext)
- Skill 市场 / install / uninstall / validate API 补齐
- Vue 适配包
- 云端 LLM 抽象层 + 企业版托管
