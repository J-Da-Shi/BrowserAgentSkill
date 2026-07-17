# Plan 1: Monorepo 基础设施 + @bas/core 内核

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 搭建 BrowserAgentSkill monorepo 骨架,实现 `@bas/core` 内核(Skill 加载、渐进披露、OPFS 存储、Worker 沙箱、BYO LLM 适配、事件系统、执行流)。

**Architecture:** pnpm workspaces + Turborepo 组织三包结构;`@bas/core` 用纯 TypeScript 写,不依赖任何前端框架;Skill 脚本在 Web Worker 沙箱执行,通过 postMessage 与主线程通信;`WebSkillRuntime` 类作为唯一入口,内部编排 loader / storage / sandbox / llm 四个子模块。

**Tech Stack:** TypeScript 5.5+ / pnpm 11 / Turborepo 2 / Vitest / gray-matter (SKILL.md YAML 解析) / OPFS API / Web Worker API

## Global Constraints

- Node.js >= 22
- pnpm >= 11(强制,不用 npm/yarn)
- TypeScript strict mode 开启
- 所有包 target ES2022,module ESNext
- 包名前缀:`@bas/*`(备选 `@browser-agent-skill/*`,V1 冲突再切)
- 所有异步 IO 返回 Promise,不用回调
- 所有导出使用命名导出(named exports),禁止 default export
- 每个测试文件与被测源文件同层同名:`foo.ts` ↔ `foo.test.ts`
- 每完成一个 Task 立即 commit(TDD:红 → 绿 → commit)
- Commit message 遵循 Conventional Commits:`feat:` `fix:` `test:` `chore:` `docs:`

---

## 文件结构地图

Plan 1 会创建/修改这些文件:

```
~/Desktop/BrowserAgentSkill/
├── package.json                           # T1
├── pnpm-workspace.yaml                    # T1
├── turbo.json                             # T1
├── tsconfig.base.json                     # T1
├── .gitignore                             # T1
├── .npmrc                                 # T1
├── LICENSE                                # T1
├── README.md                              # T1
│
└── packages/bas-core/
    ├── package.json                       # T2
    ├── tsconfig.json                      # T2
    ├── vitest.config.ts                   # T2
    ├── src/
    │   ├── index.ts                       # T14(最后聚合导出)
    │   ├── types/
    │   │   └── index.ts                   # T3
    │   ├── loader/
    │   │   ├── skill-md-parser.ts         # T4
    │   │   └── skill-md-parser.test.ts    # T4
    │   ├── storage/
    │   │   ├── opfs-adapter.ts            # T5
    │   │   ├── opfs-adapter.test.ts       # T5
    │   │   ├── memory-adapter.ts          # T6
    │   │   └── memory-adapter.test.ts     # T6
    │   ├── schema/
    │   │   ├── validator.ts               # T7
    │   │   └── validator.test.ts          # T7
    │   ├── sandbox/
    │   │   ├── worker-runtime.ts          # T8(在 Worker 里跑)
    │   │   ├── sandbox-host.ts            # T9(主线程侧)
    │   │   └── sandbox-host.test.ts       # T9
    │   ├── llm/
    │   │   ├── adapter.ts                 # T10
    │   │   └── adapter.test.ts            # T10
    │   ├── events/
    │   │   ├── emitter.ts                 # T11
    │   │   └── emitter.test.ts            # T11
    │   ├── runtime/
    │   │   ├── discover.ts                # T12
    │   │   ├── discover.test.ts           # T12
    │   │   ├── run.ts                     # T13
    │   │   └── run.test.ts                # T13
    │   └── WebSkillRuntime.ts             # T14
    │
    └── test-fixtures/                     # 测试用假 skill 目录
        └── skills/
            └── echo/                      # T3 建立最小 fixture
                ├── SKILL.md
                └── scripts/run.ts
```

**文件职责边界**:
- `types/` 只放共享 TS 接口和类型,不含运行逻辑
- `loader/` 只负责把 SKILL.md 文本 → 结构化数据
- `storage/` 抽象读写接口,OPFS 和 memory 两个实现
- `schema/` 负责校验 inputSchema 和 skill 目录合规
- `sandbox/` Worker 沙箱,内部通信协议在这里
- `llm/` 只定义 LlmAdapter 接口 + 简单 mock,不实现具体厂商
- `events/` 轻量事件订阅
- `runtime/` 拆成 discover / run 等独立模块,便于分别测试
- `WebSkillRuntime.ts` 是外部唯一入口,只编排上面模块

---

## Task 概览

| # | 名称 | 依赖 | 关键交付物 |
|---|------|------|-----------|
| T1 | Monorepo 骨架 | - | pnpm 工作区可安装 |
| T2 | `@bas/core` 包初始化 | T1 | 空包能被 build |
| T3 | 公共类型定义 + 测试 fixture | T2 | `types/index.ts` |
| T4 | SKILL.md 解析器 | T3 | 元数据+正文分离 |
| T5 | OPFS 存储适配器 | T3 | 读写 skill 到浏览器 |
| T6 | Memory 存储适配器 | T3 | 单测用 |
| T7 | Schema 校验器 | T3 | inputSchema 三种推导 |
| T8 | Worker 端 runtime | T3 | Worker 里跑脚本 |
| T9 | Sandbox 主线程宿主 | T8 | 主线程↔Worker 桥 |
| T10 | LlmAdapter 接口 + Mock | T3 | route/plan 契约 |
| T11 | 事件系统 | T3 | on / emit |
| T12 | Runtime discover 方法 | T4-T7 | 扫描 skill 目录 |
| T13 | Runtime run 方法 | T9-T12 | 完整执行流 |
| T14 | WebSkillRuntime 聚合 + index 导出 | T12,T13 | 公开 API |

---

## Task 1: Monorepo 骨架

**Files:**
- Create: `~/Desktop/BrowserAgentSkill/package.json`
- Create: `~/Desktop/BrowserAgentSkill/pnpm-workspace.yaml`
- Create: `~/Desktop/BrowserAgentSkill/turbo.json`
- Create: `~/Desktop/BrowserAgentSkill/tsconfig.base.json`
- Create: `~/Desktop/BrowserAgentSkill/.gitignore`
- Create: `~/Desktop/BrowserAgentSkill/.npmrc`
- Create: `~/Desktop/BrowserAgentSkill/LICENSE`
- Create: `~/Desktop/BrowserAgentSkill/README.md`

**Interfaces:**
- Consumes: 无
- Produces: 一个可 `pnpm install` 的 workspace 根,后续所有包挂在此下

- [ ] **Step 1: 初始化 git 仓库**

```bash
cd ~/Desktop/BrowserAgentSkill
git init
git branch -M main
```

- [ ] **Step 2: 创建根 package.json**

`package.json`:

```json
{
  "name": "browseragentskill",
  "version": "0.0.0",
  "private": true,
  "description": "让任意 React 应用快速拥有浏览器端 AI 技能能力的开源库",
  "license": "MIT",
  "engines": {
    "node": ">=22",
    "pnpm": ">=11"
  },
  "packageManager": "pnpm@11.5.0",
  "scripts": {
    "build": "turbo run build",
    "test": "turbo run test",
    "typecheck": "turbo run typecheck",
    "clean": "turbo run clean"
  },
  "devDependencies": {
    "turbo": "^2.0.0",
    "typescript": "^5.5.0"
  }
}
```

- [ ] **Step 3: 创建 pnpm-workspace.yaml**

`pnpm-workspace.yaml`:

```yaml
packages:
  - 'packages/*'
  - 'examples/*'
```

- [ ] **Step 4: 创建 turbo.json**

`turbo.json`:

```json
{
  "$schema": "https://turbo.build/schema.json",
  "tasks": {
    "build": {
      "dependsOn": ["^build"],
      "outputs": ["dist/**"]
    },
    "test": {
      "dependsOn": ["^build"]
    },
    "typecheck": {
      "dependsOn": ["^build"]
    },
    "clean": {
      "cache": false
    }
  }
}
```

- [ ] **Step 5: 创建 tsconfig.base.json**

`tsconfig.base.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "lib": ["ES2022", "DOM", "DOM.Iterable", "WebWorker"],
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitOverride": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true,
    "isolatedModules": true,
    "verbatimModuleSyntax": true
  }
}
```

- [ ] **Step 6: 创建 .gitignore**

`.gitignore`:

```
node_modules/
dist/
.turbo/
*.tsbuildinfo
.DS_Store
.env
.env.local
coverage/
```

- [ ] **Step 7: 创建 .npmrc**

`.npmrc`:

```
auto-install-peers=true
strict-peer-dependencies=false
```

- [ ] **Step 8: 创建 LICENSE(MIT)**

`LICENSE`:

```
MIT License

Copyright (c) 2026 BrowserAgentSkill Contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

- [ ] **Step 9: 创建最小 README.md**

`README.md`:

```markdown
# BrowserAgentSkill

一个让任意 React 应用快速拥有浏览器端 AI 技能能力的开源库。

- 隐私安全:skill 存储于 OPFS,脚本在 Worker 沙箱执行
- 上下文优化:渐进式技能披露,不让 LLM 上下文爆炸
- 开箱即用:core + React 适配包 + 8 个官方 skill

## 状态

V1 开发中。详见 `docs/superpowers/specs/`。

## License

MIT
```

- [ ] **Step 10: 安装 root 依赖**

```bash
cd ~/Desktop/BrowserAgentSkill
pnpm install
```

Expected: `Done in Xs`,生成 `node_modules/` 和 `pnpm-lock.yaml`

- [ ] **Step 11: 验证 turbo 可运行**

```bash
pnpm turbo --version
```

Expected: 输出 `2.x.x`

- [ ] **Step 12: Commit**

```bash
cd ~/Desktop/BrowserAgentSkill
git add .
git commit -m "chore: initialize monorepo with pnpm + turborepo"
```

---

## Task 2: `@bas/core` 包初始化

**Files:**
- Create: `packages/bas-core/package.json`
- Create: `packages/bas-core/tsconfig.json`
- Create: `packages/bas-core/vitest.config.ts`
- Create: `packages/bas-core/src/index.ts`(临时占位)
- Create: `packages/bas-core/README.md`

**Interfaces:**
- Consumes: T1 提供的 tsconfig.base.json、workspace
- Produces: 一个可 build、可 test 的空包 `@bas/core`

- [ ] **Step 1: 创建 packages/bas-core/package.json**

`packages/bas-core/package.json`:

```json
{
  "name": "@bas/core",
  "version": "0.0.1",
  "description": "BrowserAgentSkill 核心运行时",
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
  "dependencies": {
    "gray-matter": "^4.0.3"
  },
  "devDependencies": {
    "@types/node": "^22.0.0",
    "typescript": "^5.5.0",
    "vitest": "^2.0.0",
    "@vitest/browser": "^2.0.0",
    "happy-dom": "^15.0.0"
  }
}
```

- [ ] **Step 2: 创建 packages/bas-core/tsconfig.json**

`packages/bas-core/tsconfig.json`:

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "./dist",
    "rootDir": "./src"
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist", "**/*.test.ts", "test-fixtures/**"]
}
```

- [ ] **Step 3: 创建 vitest.config.ts**

`packages/bas-core/vitest.config.ts`:

```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'happy-dom',
    include: ['src/**/*.test.ts'],
    globals: false,
  },
});
```

- [ ] **Step 4: 创建 src/index.ts 占位**

`packages/bas-core/src/index.ts`:

```ts
export const VERSION = '0.0.1';
```

- [ ] **Step 5: 创建 packages/bas-core/README.md**

`packages/bas-core/README.md`:

```markdown
# @bas/core

BrowserAgentSkill 的核心运行时(框架无关)。

参见根 README。
```

- [ ] **Step 6: 安装依赖**

```bash
cd ~/Desktop/BrowserAgentSkill
pnpm install
```

- [ ] **Step 7: 验证可 build**

```bash
pnpm --filter @bas/core build
```

Expected: `dist/index.js` 和 `dist/index.d.ts` 生成

- [ ] **Step 8: 验证 vitest 可运行(应报"no tests found")**

```bash
pnpm --filter @bas/core test
```

Expected: `No test files found` 或类似(非错误)

- [ ] **Step 9: Commit**

```bash
git add .
git commit -m "feat(core): scaffold @bas/core package"
```

---

## Task 3: 公共类型 + 测试 Fixture

**Files:**
- Create: `packages/bas-core/src/types/index.ts`
- Create: `packages/bas-core/test-fixtures/skills/echo/SKILL.md`
- Create: `packages/bas-core/test-fixtures/skills/echo/scripts/run.ts`

**Interfaces:**
- Consumes: 无
- Produces:
  - `SkillMetadata` — YAML frontmatter 结构
  - `SkillEntry` — 目录扫描后的一行
  - `SkillCatalog` — `{ entries: SkillEntry[] }`
  - `SkillDocument` — `{ metadata, body, scripts, references, assets }`
  - `ValidationReport` — `{ ok, issues }`
  - `ValidationIssue` — `{ level: 'error'|'warn', path, message }`
  - `InstalledSkillManifest` — `{ name, installedAt, integrity: { digest } }`
  - `TraceEntry` — `{ step, ts, durationMs, data? }`
  - `RuntimeRunResult` — `{ status, skillUsed, result, trace, error? }`
  - `McpContent` — `{ type: 'text'|'json'|'error', data: unknown }`

- [ ] **Step 1: 写公共类型**

`packages/bas-core/src/types/index.ts`:

```ts
export interface SkillMetadata {
  readonly name: string;
  readonly description: string;
  readonly version: string;
  readonly category?: string;
  readonly tags?: readonly string[];
}

export interface SkillEntry {
  readonly name: string;
  readonly path: string;
  readonly description: string;
  readonly hasScripts: boolean;
  readonly hasReferences: boolean;
  readonly metadata: SkillMetadata;
}

export interface SkillCatalog {
  readonly entries: readonly SkillEntry[];
}

export interface SkillScript {
  readonly filename: string;
  readonly source: string;
}

export interface SkillDocument {
  readonly metadata: SkillMetadata;
  readonly body: string;
  readonly scripts: readonly SkillScript[];
  readonly references: readonly string[];
  readonly assets: readonly string[];
}

export type ValidationLevel = 'error' | 'warn';

export interface ValidationIssue {
  readonly level: ValidationLevel;
  readonly path: string;
  readonly message: string;
}

export interface ValidationReport {
  readonly ok: boolean;
  readonly issues: readonly ValidationIssue[];
}

export interface InstalledSkillManifest {
  readonly name: string;
  readonly installedAt: string;
  readonly integrity: { readonly digest: string };
}

export interface TraceEntry {
  readonly step: string;
  readonly ts: number;
  readonly durationMs: number;
  readonly data?: unknown;
}

export type McpContentType = 'text' | 'json' | 'error';

export interface McpContent {
  readonly type: McpContentType;
  readonly data: unknown;
}

export interface RuntimeRunResult {
  readonly status: 'completed' | 'failed' | 'awaiting-input';
  readonly skillUsed: string | null;
  readonly result: { readonly content: readonly McpContent[] };
  readonly trace: readonly TraceEntry[];
  readonly error?: { readonly code: string; readonly message: string };
}
```

- [ ] **Step 2: 写测试 fixture skill(echo)的 SKILL.md**

`packages/bas-core/test-fixtures/skills/echo/SKILL.md`:

```markdown
---
name: echo
description: 回显输入的文本,用于测试
version: 1.0.0
category: test
tags:
  - test
  - fixture
---

# Echo

## 何时使用
测试专用,原样返回输入。

## 输入
- text (string, 必填):要回显的文本

## 输出
- 文本消息 `Echo: <text>`
```

- [ ] **Step 3: 写测试 fixture skill(echo)的脚本**

`packages/bas-core/test-fixtures/skills/echo/scripts/run.ts`:

```ts
export const inputSchema = {
  type: 'object',
  properties: {
    text: { type: 'string', description: '要回显的文本' }
  },
  required: ['text']
} as const;

export async function run({ text }: { text: string }) {
  return {
    content: [
      { type: 'text', data: `Echo: ${text}` }
    ]
  };
}
```

- [ ] **Step 4: 验证 typecheck**

```bash
pnpm --filter @bas/core typecheck
```

Expected: 无错误退出

- [ ] **Step 5: Commit**

```bash
git add .
git commit -m "feat(core): define public types and echo test fixture"
```

---

## Task 4: SKILL.md 解析器

**Files:**
- Create: `packages/bas-core/src/loader/skill-md-parser.ts`
- Test: `packages/bas-core/src/loader/skill-md-parser.test.ts`

**Interfaces:**
- Consumes: T3 的 `SkillMetadata` 类型;`gray-matter` npm 包
- Produces:
  - `parseSkillMd(source: string): { metadata: SkillMetadata; body: string }` — 从原始 SKILL.md 文本解析出元数据和正文;缺失必填字段抛 `SkillMdParseError`
  - `SkillMdParseError` — 继承 `Error`,message 里说明缺哪个字段

- [ ] **Step 1: 写失败的测试**

`packages/bas-core/src/loader/skill-md-parser.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { parseSkillMd, SkillMdParseError } from './skill-md-parser';

const VALID = `---
name: echo
description: 回显输入
version: 1.0.0
category: test
tags:
  - test
---

# Echo

## 何时使用
测试。
`;

describe('parseSkillMd', () => {
  it('提取元数据和正文', () => {
    const { metadata, body } = parseSkillMd(VALID);
    expect(metadata.name).toBe('echo');
    expect(metadata.description).toBe('回显输入');
    expect(metadata.version).toBe('1.0.0');
    expect(metadata.category).toBe('test');
    expect(metadata.tags).toEqual(['test']);
    expect(body).toContain('# Echo');
  });

  it('缺少 name 抛错', () => {
    const bad = VALID.replace('name: echo\n', '');
    expect(() => parseSkillMd(bad)).toThrow(SkillMdParseError);
    expect(() => parseSkillMd(bad)).toThrow(/name/);
  });

  it('缺少 description 抛错', () => {
    const bad = VALID.replace('description: 回显输入\n', '');
    expect(() => parseSkillMd(bad)).toThrow(/description/);
  });

  it('缺少 version 抛错', () => {
    const bad = VALID.replace('version: 1.0.0\n', '');
    expect(() => parseSkillMd(bad)).toThrow(/version/);
  });

  it('没有 frontmatter 抛错', () => {
    expect(() => parseSkillMd('# 直接标题')).toThrow(SkillMdParseError);
  });
});
```

- [ ] **Step 2: 运行测试验证失败**

```bash
pnpm --filter @bas/core test loader/skill-md-parser
```

Expected: FAIL(模块不存在)

- [ ] **Step 3: 实现解析器**

`packages/bas-core/src/loader/skill-md-parser.ts`:

```ts
import matter from 'gray-matter';
import type { SkillMetadata } from '../types/index.js';

export class SkillMdParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SkillMdParseError';
  }
}

export function parseSkillMd(source: string): {
  metadata: SkillMetadata;
  body: string;
} {
  const parsed = matter(source);
  const fm = parsed.data as Record<string, unknown>;

  if (!fm || Object.keys(fm).length === 0) {
    throw new SkillMdParseError('SKILL.md 缺少 YAML frontmatter');
  }

  const required = ['name', 'description', 'version'] as const;
  for (const key of required) {
    if (typeof fm[key] !== 'string' || (fm[key] as string).trim() === '') {
      throw new SkillMdParseError(`SKILL.md frontmatter 缺少必填字段 "${key}"`);
    }
  }

  const metadata: SkillMetadata = {
    name: fm.name as string,
    description: fm.description as string,
    version: fm.version as string,
    category: typeof fm.category === 'string' ? fm.category : undefined,
    tags: Array.isArray(fm.tags)
      ? (fm.tags.filter((t) => typeof t === 'string') as string[])
      : undefined,
  };

  return { metadata, body: parsed.content };
}
```

- [ ] **Step 4: 运行测试验证通过**

```bash
pnpm --filter @bas/core test loader/skill-md-parser
```

Expected: 5 passed

- [ ] **Step 5: Commit**

```bash
git add .
git commit -m "feat(core): implement SKILL.md parser with frontmatter validation"
```

---

## Task 5: OPFS 存储适配器

**Files:**
- Create: `packages/bas-core/src/storage/opfs-adapter.ts`
- Test: `packages/bas-core/src/storage/opfs-adapter.test.ts`

**Interfaces:**
- Consumes: 浏览器 `navigator.storage.getDirectory()` API(happy-dom 中不可用,测试用 mock)
- Produces:
  - `interface StorageAdapter` — 存储的抽象契约,后续 T6 (memory) 复用
    - `readText(path: string): Promise<string>` — 读文本,不存在抛 `StorageNotFoundError`
    - `writeText(path: string, content: string): Promise<void>` — 写文本,自动创建父目录
    - `list(dir: string): Promise<string[]>` — 列出目录下直接子项名字
    - `exists(path: string): Promise<boolean>`
    - `remove(path: string): Promise<void>` — 幂等,不存在也不抛
  - `class OpfsAdapter implements StorageAdapter` — OPFS 具体实现
  - `class StorageNotFoundError extends Error`

- [ ] **Step 1: 写失败的测试**

因为 happy-dom 没有 OPFS,这个 Task 的测试用**依赖注入 mock** 验证 OPFS API 调用契约,不做真实 IO。

`packages/bas-core/src/storage/opfs-adapter.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { OpfsAdapter, StorageNotFoundError } from './opfs-adapter';

function makeMockRoot() {
  const files = new Map<string, string>();
  const dirs = new Set<string>(['']);

  const makeFileHandle = (path: string) => ({
    getFile: async () => ({
      text: async () => {
        const v = files.get(path);
        if (v === undefined) throw new DOMException('not found', 'NotFoundError');
        return v;
      },
    }),
    createWritable: async () => ({
      write: async (data: string) => {
        files.set(path, data);
      },
      close: async () => {},
    }),
  });

  const makeDirHandle = (dirPath: string): any => ({
    getDirectoryHandle: async (name: string, opts?: { create?: boolean }) => {
      const p = dirPath === '' ? name : `${dirPath}/${name}`;
      if (!dirs.has(p) && !opts?.create) {
        throw new DOMException('not found', 'NotFoundError');
      }
      dirs.add(p);
      return makeDirHandle(p);
    },
    getFileHandle: async (name: string, opts?: { create?: boolean }) => {
      const p = dirPath === '' ? name : `${dirPath}/${name}`;
      if (!files.has(p) && !opts?.create) {
        throw new DOMException('not found', 'NotFoundError');
      }
      if (opts?.create && !files.has(p)) files.set(p, '');
      return makeFileHandle(p);
    },
    removeEntry: async (name: string) => {
      const p = dirPath === '' ? name : `${dirPath}/${name}`;
      files.delete(p);
      dirs.delete(p);
    },
    async *entries() {
      const prefix = dirPath === '' ? '' : `${dirPath}/`;
      const seen = new Set<string>();
      for (const f of files.keys()) {
        if (f.startsWith(prefix)) {
          const rest = f.slice(prefix.length);
          const first = rest.split('/')[0]!;
          if (!seen.has(first)) {
            seen.add(first);
            yield [first, { kind: 'file' }];
          }
        }
      }
      for (const d of dirs) {
        if (d.startsWith(prefix) && d !== dirPath) {
          const rest = d.slice(prefix.length);
          const first = rest.split('/')[0]!;
          if (!seen.has(first)) {
            seen.add(first);
            yield [first, { kind: 'directory' }];
          }
        }
      }
    },
  });

  return makeDirHandle('');
}

describe('OpfsAdapter', () => {
  let adapter: OpfsAdapter;

  beforeEach(() => {
    const root = makeMockRoot();
    adapter = new OpfsAdapter(root);
  });

  it('writeText 后可以 readText', async () => {
    await adapter.writeText('a/b/c.txt', 'hello');
    expect(await adapter.readText('a/b/c.txt')).toBe('hello');
  });

  it('readText 不存在抛 StorageNotFoundError', async () => {
    await expect(adapter.readText('missing.txt')).rejects.toThrow(StorageNotFoundError);
  });

  it('exists 正确判定', async () => {
    await adapter.writeText('x.txt', 'v');
    expect(await adapter.exists('x.txt')).toBe(true);
    expect(await adapter.exists('y.txt')).toBe(false);
  });

  it('list 返回目录下的直接子项', async () => {
    await adapter.writeText('skills/echo/SKILL.md', '...');
    await adapter.writeText('skills/echo/scripts/run.ts', '...');
    await adapter.writeText('skills/calc/SKILL.md', '...');
    const items = await adapter.list('skills');
    expect(items.sort()).toEqual(['calc', 'echo']);
  });

  it('remove 幂等', async () => {
    await adapter.writeText('t.txt', 'v');
    await adapter.remove('t.txt');
    await adapter.remove('t.txt');
    expect(await adapter.exists('t.txt')).toBe(false);
  });
});
```

- [ ] **Step 2: 运行测试验证失败**

```bash
pnpm --filter @bas/core test storage/opfs-adapter
```

Expected: FAIL

- [ ] **Step 3: 实现 OpfsAdapter**

`packages/bas-core/src/storage/opfs-adapter.ts`:

```ts
export interface StorageAdapter {
  readText(path: string): Promise<string>;
  writeText(path: string, content: string): Promise<void>;
  list(dir: string): Promise<string[]>;
  exists(path: string): Promise<boolean>;
  remove(path: string): Promise<void>;
}

export class StorageNotFoundError extends Error {
  constructor(path: string) {
    super(`Storage path not found: ${path}`);
    this.name = 'StorageNotFoundError';
  }
}

type DirHandle = FileSystemDirectoryHandle;
type FileHandle = FileSystemFileHandle;

function splitPath(p: string): string[] {
  return p.split('/').filter((s) => s.length > 0);
}

async function walkDir(
  root: DirHandle,
  segments: readonly string[],
  create: boolean,
): Promise<DirHandle> {
  let cur = root;
  for (const seg of segments) {
    cur = await cur.getDirectoryHandle(seg, { create });
  }
  return cur;
}

export class OpfsAdapter implements StorageAdapter {
  constructor(private readonly root: DirHandle) {}

  static async fromNavigator(): Promise<OpfsAdapter> {
    const root = await navigator.storage.getDirectory();
    return new OpfsAdapter(root);
  }

  async readText(path: string): Promise<string> {
    const parts = splitPath(path);
    if (parts.length === 0) throw new StorageNotFoundError(path);
    const fileName = parts[parts.length - 1]!;
    try {
      const dir = await walkDir(this.root, parts.slice(0, -1), false);
      const file = await dir.getFileHandle(fileName);
      const blob = await file.getFile();
      return await blob.text();
    } catch (e) {
      if (e instanceof DOMException && e.name === 'NotFoundError') {
        throw new StorageNotFoundError(path);
      }
      throw e;
    }
  }

  async writeText(path: string, content: string): Promise<void> {
    const parts = splitPath(path);
    if (parts.length === 0) throw new Error('invalid path');
    const fileName = parts[parts.length - 1]!;
    const dir = await walkDir(this.root, parts.slice(0, -1), true);
    const file: FileHandle = await dir.getFileHandle(fileName, { create: true });
    const writable = await (file as any).createWritable();
    await writable.write(content);
    await writable.close();
  }

  async list(dir: string): Promise<string[]> {
    const parts = splitPath(dir);
    try {
      const d = await walkDir(this.root, parts, false);
      const out: string[] = [];
      for await (const [name] of (d as any).entries()) {
        out.push(name as string);
      }
      return out;
    } catch (e) {
      if (e instanceof DOMException && e.name === 'NotFoundError') return [];
      throw e;
    }
  }

  async exists(path: string): Promise<boolean> {
    try {
      await this.readText(path);
      return true;
    } catch (e) {
      if (e instanceof StorageNotFoundError) return false;
      throw e;
    }
  }

  async remove(path: string): Promise<void> {
    const parts = splitPath(path);
    if (parts.length === 0) return;
    const fileName = parts[parts.length - 1]!;
    try {
      const dir = await walkDir(this.root, parts.slice(0, -1), false);
      await dir.removeEntry(fileName);
    } catch (e) {
      if (e instanceof DOMException && e.name === 'NotFoundError') return;
      throw e;
    }
  }
}
```

- [ ] **Step 4: 运行测试验证通过**

```bash
pnpm --filter @bas/core test storage/opfs-adapter
```

Expected: 5 passed

- [ ] **Step 5: Commit**

```bash
git add .
git commit -m "feat(core): implement OPFS storage adapter"
```

---

## Task 6: Memory 存储适配器

**Files:**
- Create: `packages/bas-core/src/storage/memory-adapter.ts`
- Test: `packages/bas-core/src/storage/memory-adapter.test.ts`

**Interfaces:**
- Consumes: T5 的 `StorageAdapter` 接口和 `StorageNotFoundError`
- Produces:
  - `class MemoryAdapter implements StorageAdapter` — 内存版存储,用 Map 实现,后续单测复用

- [ ] **Step 1: 写失败的测试**

`packages/bas-core/src/storage/memory-adapter.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { MemoryAdapter } from './memory-adapter';
import { StorageNotFoundError } from './opfs-adapter';

describe('MemoryAdapter', () => {
  it('writeText 后可以 readText', async () => {
    const m = new MemoryAdapter();
    await m.writeText('a/b/c.txt', 'hello');
    expect(await m.readText('a/b/c.txt')).toBe('hello');
  });

  it('readText 不存在抛 StorageNotFoundError', async () => {
    const m = new MemoryAdapter();
    await expect(m.readText('x')).rejects.toThrow(StorageNotFoundError);
  });

  it('list 返回直接子项(文件或目录名)', async () => {
    const m = new MemoryAdapter();
    await m.writeText('skills/echo/SKILL.md', '');
    await m.writeText('skills/echo/scripts/run.ts', '');
    await m.writeText('skills/calc/SKILL.md', '');
    const items = (await m.list('skills')).sort();
    expect(items).toEqual(['calc', 'echo']);
  });

  it('remove 幂等', async () => {
    const m = new MemoryAdapter();
    await m.writeText('x', 'v');
    await m.remove('x');
    await m.remove('x');
    expect(await m.exists('x')).toBe(false);
  });

  it('seed 静态方法从对象批量建立文件', async () => {
    const m = MemoryAdapter.seed({
      'skills/echo/SKILL.md': '---\nname: echo\n---\nbody',
      'skills/echo/scripts/run.ts': 'export {}',
    });
    expect(await m.readText('skills/echo/SKILL.md')).toContain('name: echo');
  });
});
```

- [ ] **Step 2: 运行测试验证失败**

```bash
pnpm --filter @bas/core test storage/memory-adapter
```

Expected: FAIL

- [ ] **Step 3: 实现 MemoryAdapter**

`packages/bas-core/src/storage/memory-adapter.ts`:

```ts
import { StorageNotFoundError, type StorageAdapter } from './opfs-adapter.js';

export class MemoryAdapter implements StorageAdapter {
  private readonly files = new Map<string, string>();

  static seed(initial: Record<string, string>): MemoryAdapter {
    const m = new MemoryAdapter();
    for (const [k, v] of Object.entries(initial)) {
      m.files.set(k, v);
    }
    return m;
  }

  async readText(path: string): Promise<string> {
    const v = this.files.get(path);
    if (v === undefined) throw new StorageNotFoundError(path);
    return v;
  }

  async writeText(path: string, content: string): Promise<void> {
    this.files.set(path, content);
  }

  async list(dir: string): Promise<string[]> {
    const prefix = dir === '' ? '' : `${dir.replace(/\/$/, '')}/`;
    const set = new Set<string>();
    for (const path of this.files.keys()) {
      if (prefix === '' || path.startsWith(prefix)) {
        const rest = path.slice(prefix.length);
        const first = rest.split('/')[0];
        if (first !== undefined && first !== '') set.add(first);
      }
    }
    return Array.from(set);
  }

  async exists(path: string): Promise<boolean> {
    return this.files.has(path);
  }

  async remove(path: string): Promise<void> {
    this.files.delete(path);
  }
}
```

- [ ] **Step 4: 运行测试**

```bash
pnpm --filter @bas/core test storage/memory-adapter
```

Expected: 5 passed

- [ ] **Step 5: Commit**

```bash
git add .
git commit -m "feat(core): implement in-memory storage adapter for tests"
```

---

## Task 7: Schema 校验器

**Files:**
- Create: `packages/bas-core/src/schema/validator.ts`
- Test: `packages/bas-core/src/schema/validator.test.ts`

**Interfaces:**
- Consumes: T3 的类型
- Produces:
  - `validateArgs(schema: unknown, args: unknown): { ok: true } | { ok: false; missing: string[]; wrongType: string[] }` — 只支持 JSON Schema 的 type/required/properties/enum 子集(V1 够用)
  - `extractSchemaFromScriptSource(source: string): unknown | null` — 用正则从 script 源码里抓 `export const inputSchema = { ... }` 的字面量(V1 只支持字面量,不 eval)

**注**:V1 只做"显式 JSON Schema"这一种方式,TS interface 推导和 JSDoc 推导 V2 再补 —— 这样能保证 V1 交付时间。文档层面在 spec 已有澄清空间,实施时我们用**渐进增强**策略。

- [ ] **Step 1: 写失败的测试**

`packages/bas-core/src/schema/validator.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { validateArgs, extractSchemaFromScriptSource } from './validator';

const schema = {
  type: 'object',
  properties: {
    expression: { type: 'string' },
    mode: { type: 'string', enum: ['exact', 'approx'] },
  },
  required: ['expression'],
};

describe('validateArgs', () => {
  it('合法参数通过', () => {
    expect(validateArgs(schema, { expression: '1+1' })).toEqual({ ok: true });
  });

  it('缺必填字段', () => {
    const r = validateArgs(schema, {}) as { ok: false; missing: string[] };
    expect(r.ok).toBe(false);
    expect(r.missing).toEqual(['expression']);
  });

  it('类型不对', () => {
    const r = validateArgs(schema, { expression: 42 }) as { ok: false; wrongType: string[] };
    expect(r.ok).toBe(false);
    expect(r.wrongType).toContain('expression');
  });

  it('enum 不匹配算 wrongType', () => {
    const r = validateArgs(schema, { expression: '1', mode: 'weird' }) as { ok: false; wrongType: string[] };
    expect(r.ok).toBe(false);
    expect(r.wrongType).toContain('mode');
  });
});

describe('extractSchemaFromScriptSource', () => {
  it('抽取字面量 schema', () => {
    const src = `export const inputSchema = {
  type: 'object',
  properties: { x: { type: 'string' } },
  required: ['x']
};

export async function run() { return { content: [] }; }`;
    const s = extractSchemaFromScriptSource(src) as any;
    expect(s?.type).toBe('object');
    expect(s?.required).toEqual(['x']);
  });

  it('没有 inputSchema 返回 null', () => {
    expect(extractSchemaFromScriptSource('export async function run(){}')).toBeNull();
  });
});
```

- [ ] **Step 2: 运行测试验证失败**

```bash
pnpm --filter @bas/core test schema/validator
```

Expected: FAIL

- [ ] **Step 3: 实现校验器**

`packages/bas-core/src/schema/validator.ts`:

```ts
export type ValidationResult =
  | { ok: true }
  | { ok: false; missing: string[]; wrongType: string[] };

interface JsonSchemaProperty {
  type?: string;
  enum?: readonly unknown[];
}

interface JsonSchema {
  type?: string;
  properties?: Record<string, JsonSchemaProperty>;
  required?: readonly string[];
}

function jsTypeOf(v: unknown): string {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  return typeof v;
}

export function validateArgs(schemaIn: unknown, argsIn: unknown): ValidationResult {
  const schema = (schemaIn ?? {}) as JsonSchema;
  const args = (argsIn ?? {}) as Record<string, unknown>;

  const missing: string[] = [];
  const wrongType: string[] = [];

  for (const key of schema.required ?? []) {
    if (!(key in args)) missing.push(key);
  }

  for (const [key, prop] of Object.entries(schema.properties ?? {})) {
    if (!(key in args)) continue;
    const value = args[key];
    if (prop.type !== undefined && jsTypeOf(value) !== prop.type) {
      wrongType.push(key);
      continue;
    }
    if (prop.enum !== undefined && !prop.enum.includes(value)) {
      wrongType.push(key);
    }
  }

  if (missing.length === 0 && wrongType.length === 0) return { ok: true };
  return { ok: false, missing, wrongType };
}

const SCHEMA_RE =
  /export\s+const\s+inputSchema\s*=\s*(\{[\s\S]*?\})\s*(?:as\s+const\s*)?;/;

export function extractSchemaFromScriptSource(source: string): unknown | null {
  const m = source.match(SCHEMA_RE);
  if (!m) return null;
  try {
    // V1 简化:用 Function 构造器求值字面量;后续 T13 会通过 Worker 拿到真实 schema,这里只是静态兜底
    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    return new Function(`"use strict"; return (${m[1]});`)();
  } catch {
    return null;
  }
}
```

- [ ] **Step 4: 运行测试验证通过**

```bash
pnpm --filter @bas/core test schema/validator
```

Expected: 6 passed

- [ ] **Step 5: Commit**

```bash
git add .
git commit -m "feat(core): implement JSON schema validator and static schema extractor"
```

---

## Task 8: Worker 端 Runtime

**Files:**
- Create: `packages/bas-core/src/sandbox/worker-runtime.ts`

**Interfaces:**
- Consumes: 无(Worker 侧独立文件,通过 postMessage 与主线程通信)
- Produces:
  - **消息协议**:
    - 主线程 → Worker:`{ id: string, type: 'load', source: string } | { id: string, type: 'execute', args: Record<string, unknown> }`
    - Worker → 主线程:`{ id: string, ok: true, result: { content: McpContent[] } } | { id: string, ok: false, error: { code: string; message: string } }`

**注**:V1 Worker 内先只支持"内联脚本执行"(主线程把 skill 的 script 源码传进来),不支持动态 import,避免 CSP 陷阱。V2 再加 blob URL / import maps。

- [ ] **Step 1: 写 Worker 端脚本**

`packages/bas-core/src/sandbox/worker-runtime.ts`:

```ts
/// <reference lib="webworker" />

interface LoadMessage {
  id: string;
  type: 'load';
  source: string;
}

interface ExecuteMessage {
  id: string;
  type: 'execute';
  args: Record<string, unknown>;
}

type InMessage = LoadMessage | ExecuteMessage;

let loaded: {
  run?: (args: Record<string, unknown>) => Promise<{ content: unknown[] }>;
} | null = null;

async function handleLoad(source: string): Promise<void> {
  // V1:通过 blob URL 动态 import,让 Worker 拿到 ESM 模块的 exports
  const blob = new Blob([source], { type: 'text/javascript' });
  const url = URL.createObjectURL(blob);
  try {
    const mod = (await import(/* @vite-ignore */ url)) as {
      run?: (args: Record<string, unknown>) => Promise<{ content: unknown[] }>;
    };
    if (typeof mod.run !== 'function') {
      throw new Error('script does not export a run() function');
    }
    loaded = { run: mod.run };
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function handleExecute(args: Record<string, unknown>): Promise<{ content: unknown[] }> {
  if (!loaded?.run) throw new Error('script not loaded');
  const out = await loaded.run(args);
  if (!out || !Array.isArray(out.content)) {
    throw new Error('run() must return { content: [...] }');
  }
  return out;
}

self.addEventListener('message', (e: MessageEvent<InMessage>) => {
  const msg = e.data;
  void (async () => {
    try {
      if (msg.type === 'load') {
        await handleLoad(msg.source);
        (self as unknown as Worker).postMessage({ id: msg.id, ok: true, result: { content: [] } });
      } else if (msg.type === 'execute') {
        const r = await handleExecute(msg.args);
        (self as unknown as Worker).postMessage({ id: msg.id, ok: true, result: r });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      (self as unknown as Worker).postMessage({
        id: msg.id,
        ok: false,
        error: { code: 'SANDBOX_ERROR', message },
      });
    }
  })();
});
```

**注**:这个文件本身在浏览器里作为 Worker 入口运行,不导出任何东西给主线程 import。主线程侧通过 `new Worker(url)` 加载。测试留在 T9 通过 sandbox-host 间接测。

- [ ] **Step 2: 让 tsconfig 认识 WebWorker lib(检查已在 base 里)**

已在 T1 的 `tsconfig.base.json` 里加了 `WebWorker` lib,不需改。

- [ ] **Step 3: 运行 typecheck**

```bash
pnpm --filter @bas/core typecheck
```

Expected: 无错误

- [ ] **Step 4: Commit**

```bash
git add .
git commit -m "feat(core): implement worker-side sandbox runtime"
```

---

## Task 9: Sandbox 主线程宿主

**Files:**
- Create: `packages/bas-core/src/sandbox/sandbox-host.ts`
- Test: `packages/bas-core/src/sandbox/sandbox-host.test.ts`

**Interfaces:**
- Consumes: T3 的 `McpContent` 类型
- Produces:
  - `class SandboxHost` — 主线程侧
    - `constructor(workerFactory: () => Worker)` — 传一个 Worker 工厂,便于测试注入
    - `load(scriptId: string, source: string): Promise<void>`
    - `execute(scriptId: string, args: Record<string, unknown>): Promise<{ content: McpContent[] }>`
    - `dispose(): void`
  - `class SandboxError extends Error { code: string }`

**注**:V1 一个 SandboxHost 管一个 Worker,每个 skill 独占一个;后续可优化为池化。

- [ ] **Step 1: 写失败的测试(用假 Worker)**

`packages/bas-core/src/sandbox/sandbox-host.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { SandboxHost, SandboxError } from './sandbox-host';

interface InMessage {
  id: string;
  type: 'load' | 'execute';
  source?: string;
  args?: Record<string, unknown>;
}

class FakeWorker {
  onmessage: ((e: MessageEvent) => void) | null = null;
  private script: { run?: (a: Record<string, unknown>) => Promise<unknown> } | null = null;

  postMessage(msg: InMessage) {
    queueMicrotask(async () => {
      try {
        if (msg.type === 'load') {
          const src = msg.source!;
          if (src.includes('throw-on-load')) throw new Error('bad script');
          const mod = new Function(`
            const exports = {};
            ${src.replace(/export async function run/, 'exports.run = async function')}
            return exports;
          `)();
          this.script = mod;
          this.onmessage?.(new MessageEvent('message', {
            data: { id: msg.id, ok: true, result: { content: [] } },
          }));
        } else {
          const out = await this.script!.run!(msg.args ?? {});
          this.onmessage?.(new MessageEvent('message', {
            data: { id: msg.id, ok: true, result: out },
          }));
        }
      } catch (e) {
        this.onmessage?.(new MessageEvent('message', {
          data: {
            id: msg.id,
            ok: false,
            error: { code: 'SANDBOX_ERROR', message: (e as Error).message },
          },
        }));
      }
    });
  }

  terminate() {}
  addEventListener(type: string, listener: (e: MessageEvent) => void) {
    if (type === 'message') this.onmessage = listener;
  }
  removeEventListener() {}
}

describe('SandboxHost', () => {
  const factory = () => new FakeWorker() as unknown as Worker;

  it('load + execute 返回结果', async () => {
    const host = new SandboxHost(factory);
    const src = `export async function run(args) {
      return { content: [{ type: 'text', data: 'hi ' + args.name }] };
    }`;
    await host.load('s1', src);
    const r = await host.execute('s1', { name: 'jack' });
    expect(r.content[0]).toEqual({ type: 'text', data: 'hi jack' });
    host.dispose();
  });

  it('script 加载出错抛 SandboxError', async () => {
    const host = new SandboxHost(factory);
    await expect(host.load('bad', 'throw-on-load')).rejects.toThrow(SandboxError);
    host.dispose();
  });

  it('未 load 直接 execute 抛错', async () => {
    const host = new SandboxHost(factory);
    await expect(host.execute('nope', {})).rejects.toThrow(SandboxError);
    host.dispose();
  });
});
```

- [ ] **Step 2: 运行测试验证失败**

```bash
pnpm --filter @bas/core test sandbox/sandbox-host
```

Expected: FAIL

- [ ] **Step 3: 实现 SandboxHost**

`packages/bas-core/src/sandbox/sandbox-host.ts`:

```ts
import type { McpContent } from '../types/index.js';

export class SandboxError extends Error {
  constructor(message: string, public readonly code: string = 'SANDBOX_ERROR') {
    super(message);
    this.name = 'SandboxError';
  }
}

interface OutMessage {
  id: string;
  ok: boolean;
  result?: { content: McpContent[] };
  error?: { code: string; message: string };
}

export class SandboxHost {
  private readonly worker: Worker;
  private readonly pending = new Map<
    string,
    { resolve: (v: { content: McpContent[] }) => void; reject: (e: Error) => void }
  >();
  private readonly loaded = new Set<string>();
  private counter = 0;

  constructor(workerFactory: () => Worker) {
    this.worker = workerFactory();
    this.worker.addEventListener('message', this.onMessage);
  }

  private readonly onMessage = (e: MessageEvent<OutMessage>) => {
    const msg = e.data;
    const p = this.pending.get(msg.id);
    if (!p) return;
    this.pending.delete(msg.id);
    if (msg.ok) {
      p.resolve(msg.result ?? { content: [] });
    } else {
      p.reject(new SandboxError(msg.error?.message ?? 'unknown', msg.error?.code));
    }
  };

  private nextId(): string {
    this.counter += 1;
    return `m${this.counter}`;
  }

  async load(scriptId: string, source: string): Promise<void> {
    const id = this.nextId();
    await new Promise<{ content: McpContent[] }>((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage({ id, type: 'load', source });
    });
    this.loaded.add(scriptId);
  }

  async execute(scriptId: string, args: Record<string, unknown>): Promise<{ content: McpContent[] }> {
    if (!this.loaded.has(scriptId)) {
      throw new SandboxError(`script "${scriptId}" not loaded`, 'NOT_LOADED');
    }
    const id = this.nextId();
    return await new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage({ id, type: 'execute', args });
    });
  }

  dispose(): void {
    this.worker.removeEventListener('message', this.onMessage);
    this.worker.terminate();
    this.pending.clear();
    this.loaded.clear();
  }
}
```

- [ ] **Step 4: 运行测试验证通过**

```bash
pnpm --filter @bas/core test sandbox/sandbox-host
```

Expected: 3 passed

- [ ] **Step 5: Commit**

```bash
git add .
git commit -m "feat(core): implement main-thread sandbox host with worker bridge"
```

---

## Task 10: LlmAdapter 接口 + Mock

**Files:**
- Create: `packages/bas-core/src/llm/adapter.ts`
- Test: `packages/bas-core/src/llm/adapter.test.ts`

**Interfaces:**
- Consumes: T3 的 `SkillMetadata`、`SkillDocument`
- Produces:
  - `interface LlmAdapter { route(...); plan(...) }`(参数与返回如下)
  - `class MockLlmAdapter implements LlmAdapter` — 用规则驱动的测试适配器
    - `constructor(rules: { keyword: string; skillName: string; script?: string; args?: Record<string, unknown> }[])`
    - route:如果 userMessage 包含 keyword,返回对应 skillName
    - plan:返回规则里的 script(默认 `run.ts`)和 args

- [ ] **Step 1: 写失败的测试**

`packages/bas-core/src/llm/adapter.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { MockLlmAdapter } from './adapter';
import type { SkillMetadata, SkillDocument } from '../types/index.js';

const catalog: SkillMetadata[] = [
  { name: 'echo', description: 'echo', version: '1.0.0' },
  { name: 'calc', description: 'math', version: '1.0.0' },
];

describe('MockLlmAdapter', () => {
  it('route 匹配 keyword 返回 skillName + args', async () => {
    const llm = new MockLlmAdapter([
      { keyword: '算', skillName: 'calc', args: { expression: '1+1' } },
    ]);
    const r = await llm.route({ userMessage: '帮我算 1+1', availableSkills: catalog });
    expect(r.skillName).toBe('calc');
    expect(r.args).toEqual({ expression: '1+1' });
  });

  it('route 没匹配返回 null', async () => {
    const llm = new MockLlmAdapter([]);
    const r = await llm.route({ userMessage: 'hi', availableSkills: catalog });
    expect(r.skillName).toBeNull();
  });

  it('plan 返回 scriptToRun 和 args', async () => {
    const llm = new MockLlmAdapter([
      { keyword: '算', skillName: 'calc', script: 'run.ts', args: { x: 1 } },
    ]);
    const doc: SkillDocument = {
      metadata: { name: 'calc', description: '', version: '1.0.0' },
      body: '',
      scripts: [],
      references: [],
      assets: [],
    };
    const r = await llm.plan({ userMessage: '帮我算 1+1', skillDocument: doc });
    expect(r.scriptToRun).toBe('run.ts');
    expect(r.args).toEqual({ x: 1 });
  });
});
```

- [ ] **Step 2: 运行测试验证失败**

```bash
pnpm --filter @bas/core test llm/adapter
```

Expected: FAIL

- [ ] **Step 3: 实现接口和 Mock**

`packages/bas-core/src/llm/adapter.ts`:

```ts
import type { SkillMetadata, SkillDocument } from '../types/index.js';

export interface RouteInput {
  readonly userMessage: string;
  readonly availableSkills: readonly SkillMetadata[];
}

export interface RouteResult {
  readonly skillName: string | null;
  readonly args: Record<string, unknown>;
  readonly missingParams?: readonly string[];
}

export interface PlanInput {
  readonly userMessage: string;
  readonly skillDocument: SkillDocument;
  readonly conversationContext?: string;
}

export interface PlanResult {
  readonly scriptToRun: string;
  readonly args: Record<string, unknown>;
}

export interface LlmAdapter {
  route(input: RouteInput): Promise<RouteResult>;
  plan(input: PlanInput): Promise<PlanResult>;
}

export interface MockRule {
  keyword: string;
  skillName: string;
  script?: string;
  args?: Record<string, unknown>;
}

export class MockLlmAdapter implements LlmAdapter {
  constructor(private readonly rules: readonly MockRule[]) {}

  async route({ userMessage }: RouteInput): Promise<RouteResult> {
    for (const r of this.rules) {
      if (userMessage.includes(r.keyword)) {
        return { skillName: r.skillName, args: r.args ?? {} };
      }
    }
    return { skillName: null, args: {} };
  }

  async plan({ userMessage, skillDocument }: PlanInput): Promise<PlanResult> {
    for (const r of this.rules) {
      if (userMessage.includes(r.keyword) && r.skillName === skillDocument.metadata.name) {
        return { scriptToRun: r.script ?? 'run.ts', args: r.args ?? {} };
      }
    }
    return { scriptToRun: 'run.ts', args: {} };
  }
}
```

- [ ] **Step 4: 运行测试验证通过**

```bash
pnpm --filter @bas/core test llm/adapter
```

Expected: 3 passed

- [ ] **Step 5: Commit**

```bash
git add .
git commit -m "feat(core): define LlmAdapter interface with mock impl"
```

---

## Task 11: 事件系统

**Files:**
- Create: `packages/bas-core/src/events/emitter.ts`
- Test: `packages/bas-core/src/events/emitter.test.ts`

**Interfaces:**
- Consumes: 无
- Produces:
  - `class TypedEmitter<TEvents extends Record<string, unknown>>` — 强类型事件发射器
    - `on<K extends keyof TEvents>(name: K, handler: (payload: TEvents[K]) => void): () => void` — 返回取消订阅函数
    - `emit<K extends keyof TEvents>(name: K, payload: TEvents[K]): void`
    - `off<K extends keyof TEvents>(name: K, handler: (payload: TEvents[K]) => void): void`

- [ ] **Step 1: 写失败的测试**

`packages/bas-core/src/events/emitter.test.ts`:

```ts
import { describe, it, expect, vi } from 'vitest';
import { TypedEmitter } from './emitter';

interface E {
  hello: { name: string };
  bye: void;
}

describe('TypedEmitter', () => {
  it('on/emit 传递 payload', () => {
    const e = new TypedEmitter<E>();
    const h = vi.fn();
    e.on('hello', h);
    e.emit('hello', { name: 'jack' });
    expect(h).toHaveBeenCalledWith({ name: 'jack' });
  });

  it('on 返回的函数能取消订阅', () => {
    const e = new TypedEmitter<E>();
    const h = vi.fn();
    const off = e.on('hello', h);
    off();
    e.emit('hello', { name: 'x' });
    expect(h).not.toHaveBeenCalled();
  });

  it('off 也能取消', () => {
    const e = new TypedEmitter<E>();
    const h = vi.fn();
    e.on('hello', h);
    e.off('hello', h);
    e.emit('hello', { name: 'x' });
    expect(h).not.toHaveBeenCalled();
  });

  it('多个 handler 都会触发', () => {
    const e = new TypedEmitter<E>();
    const h1 = vi.fn();
    const h2 = vi.fn();
    e.on('hello', h1);
    e.on('hello', h2);
    e.emit('hello', { name: 'y' });
    expect(h1).toHaveBeenCalledTimes(1);
    expect(h2).toHaveBeenCalledTimes(1);
  });
});
```

- [ ] **Step 2: 运行测试验证失败**

```bash
pnpm --filter @bas/core test events/emitter
```

Expected: FAIL

- [ ] **Step 3: 实现 TypedEmitter**

`packages/bas-core/src/events/emitter.ts`:

```ts
type Handler<T> = (payload: T) => void;

export class TypedEmitter<TEvents extends Record<string, unknown>> {
  private readonly handlers = new Map<keyof TEvents, Set<Handler<unknown>>>();

  on<K extends keyof TEvents>(name: K, handler: Handler<TEvents[K]>): () => void {
    let set = this.handlers.get(name);
    if (!set) {
      set = new Set();
      this.handlers.set(name, set);
    }
    set.add(handler as Handler<unknown>);
    return () => this.off(name, handler);
  }

  off<K extends keyof TEvents>(name: K, handler: Handler<TEvents[K]>): void {
    this.handlers.get(name)?.delete(handler as Handler<unknown>);
  }

  emit<K extends keyof TEvents>(name: K, payload: TEvents[K]): void {
    const set = this.handlers.get(name);
    if (!set) return;
    for (const h of set) {
      (h as Handler<TEvents[K]>)(payload);
    }
  }
}
```

- [ ] **Step 4: 运行测试验证通过**

```bash
pnpm --filter @bas/core test events/emitter
```

Expected: 4 passed

- [ ] **Step 5: Commit**

```bash
git add .
git commit -m "feat(core): implement typed event emitter"
```

---

## Task 12: Runtime discover 方法

**Files:**
- Create: `packages/bas-core/src/runtime/discover.ts`
- Test: `packages/bas-core/src/runtime/discover.test.ts`

**Interfaces:**
- Consumes: T3 类型;T4 `parseSkillMd`;T5/T6 `StorageAdapter`
- Produces:
  - `async function discoverSkills(storage: StorageAdapter, rootDir: string): Promise<SkillCatalog>` — 扫描 rootDir 下每个直接子目录(按 category 分子目录时递归到叶子),读取 SKILL.md,组装 SkillEntry
  - `async function readSkillDocument(storage: StorageAdapter, skillDir: string): Promise<SkillDocument>` — 读单个 skill 的完整内容

**目录约定**:
- `rootDir` 可以是扁平结构(`rootDir/echo/SKILL.md`)或按 category 分类(`rootDir/tools/calculator/SKILL.md`);V1 支持两层深度扫描

- [ ] **Step 1: 写失败的测试**

`packages/bas-core/src/runtime/discover.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { MemoryAdapter } from '../storage/memory-adapter';
import { discoverSkills, readSkillDocument } from './discover';

const ECHO_MD = `---
name: echo
description: 回显
version: 1.0.0
---

body
`;

const CALC_MD = `---
name: calculator
description: 算数
version: 1.0.0
category: tools
---

calc body
`;

describe('discoverSkills', () => {
  it('扁平目录扫描', async () => {
    const s = MemoryAdapter.seed({
      'skills/echo/SKILL.md': ECHO_MD,
      'skills/echo/scripts/run.ts': 'export {}',
    });
    const cat = await discoverSkills(s, 'skills');
    expect(cat.entries).toHaveLength(1);
    expect(cat.entries[0]?.name).toBe('echo');
    expect(cat.entries[0]?.hasScripts).toBe(true);
  });

  it('按类别分类目录扫描', async () => {
    const s = MemoryAdapter.seed({
      'skills/tools/calculator/SKILL.md': CALC_MD,
      'skills/tools/calculator/scripts/run.ts': '',
      'skills/data/echo/SKILL.md': ECHO_MD,
    });
    const cat = await discoverSkills(s, 'skills');
    expect(cat.entries.map((e) => e.name).sort()).toEqual(['calculator', 'echo']);
  });

  it('SKILL.md 格式非法跳过并不抛错', async () => {
    const s = MemoryAdapter.seed({
      'skills/bad/SKILL.md': 'no frontmatter',
      'skills/echo/SKILL.md': ECHO_MD,
    });
    const cat = await discoverSkills(s, 'skills');
    expect(cat.entries.map((e) => e.name)).toEqual(['echo']);
  });
});

describe('readSkillDocument', () => {
  it('组装完整文档', async () => {
    const s = MemoryAdapter.seed({
      'skills/echo/SKILL.md': ECHO_MD,
      'skills/echo/scripts/run.ts': 'export const inputSchema = {}; export async function run(){}',
      'skills/echo/references/tpl.txt': 'template',
    });
    const doc = await readSkillDocument(s, 'skills/echo');
    expect(doc.metadata.name).toBe('echo');
    expect(doc.body).toContain('body');
    expect(doc.scripts).toHaveLength(1);
    expect(doc.scripts[0]?.filename).toBe('run.ts');
    expect(doc.references).toContain('tpl.txt');
  });
});
```

- [ ] **Step 2: 运行测试验证失败**

```bash
pnpm --filter @bas/core test runtime/discover
```

Expected: FAIL

- [ ] **Step 3: 实现 discover**

`packages/bas-core/src/runtime/discover.ts`:

```ts
import type { SkillCatalog, SkillEntry, SkillDocument, SkillScript } from '../types/index.js';
import type { StorageAdapter } from '../storage/opfs-adapter.js';
import { StorageNotFoundError } from '../storage/opfs-adapter.js';
import { parseSkillMd, SkillMdParseError } from '../loader/skill-md-parser.js';

async function tryReadSkillEntry(
  storage: StorageAdapter,
  dir: string,
): Promise<SkillEntry | null> {
  try {
    const mdPath = `${dir}/SKILL.md`;
    const src = await storage.readText(mdPath);
    const { metadata } = parseSkillMd(src);
    const items = await storage.list(dir);
    return {
      name: metadata.name,
      path: dir,
      description: metadata.description,
      hasScripts: items.includes('scripts'),
      hasReferences: items.includes('references'),
      metadata,
    };
  } catch (e) {
    if (e instanceof StorageNotFoundError || e instanceof SkillMdParseError) return null;
    throw e;
  }
}

export async function discoverSkills(
  storage: StorageAdapter,
  rootDir: string,
): Promise<SkillCatalog> {
  const entries: SkillEntry[] = [];
  const topItems = await storage.list(rootDir);
  for (const item of topItems) {
    const childDir = `${rootDir}/${item}`;
    const asSkill = await tryReadSkillEntry(storage, childDir);
    if (asSkill) {
      entries.push(asSkill);
      continue;
    }
    // 二层:按 category 分子目录
    const subItems = await storage.list(childDir);
    for (const sub of subItems) {
      const grandDir = `${childDir}/${sub}`;
      const asSubSkill = await tryReadSkillEntry(storage, grandDir);
      if (asSubSkill) entries.push(asSubSkill);
    }
  }
  return { entries };
}

async function listOrEmpty(storage: StorageAdapter, dir: string): Promise<string[]> {
  try {
    return await storage.list(dir);
  } catch {
    return [];
  }
}

export async function readSkillDocument(
  storage: StorageAdapter,
  skillDir: string,
): Promise<SkillDocument> {
  const src = await storage.readText(`${skillDir}/SKILL.md`);
  const { metadata, body } = parseSkillMd(src);

  const scriptFiles = await listOrEmpty(storage, `${skillDir}/scripts`);
  const scripts: SkillScript[] = [];
  for (const filename of scriptFiles) {
    const source = await storage.readText(`${skillDir}/scripts/${filename}`);
    scripts.push({ filename, source });
  }

  const references = await listOrEmpty(storage, `${skillDir}/references`);
  const assets = await listOrEmpty(storage, `${skillDir}/assets`);

  return { metadata, body, scripts, references, assets };
}
```

- [ ] **Step 4: 运行测试验证通过**

```bash
pnpm --filter @bas/core test runtime/discover
```

Expected: 4 passed

- [ ] **Step 5: Commit**

```bash
git add .
git commit -m "feat(core): implement skill discovery and document loading"
```

---

## Task 13: Runtime run 方法

**Files:**
- Create: `packages/bas-core/src/runtime/run.ts`
- Test: `packages/bas-core/src/runtime/run.test.ts`

**Interfaces:**
- Consumes: T8/T9 SandboxHost;T10 LlmAdapter;T11 TypedEmitter;T12 discoverSkills/readSkillDocument
- Produces:
  - `interface RuntimeEvents` — routing / skill-selected / executing / completed / error 五个事件的 payload 类型
  - `async function executeRun(deps: RunDeps, userMessage: string): Promise<RuntimeRunResult>` — 完整的 6 步执行流

- [ ] **Step 1: 写失败的测试**

`packages/bas-core/src/runtime/run.test.ts`:

```ts
import { describe, it, expect, vi } from 'vitest';
import { MemoryAdapter } from '../storage/memory-adapter';
import { MockLlmAdapter } from '../llm/adapter';
import { TypedEmitter } from '../events/emitter';
import { executeRun, type RuntimeEvents, type RunDeps } from './run';
import type { SkillCatalog, McpContent } from '../types/index.js';
import { discoverSkills } from './discover';

const ECHO_MD = `---
name: echo
description: 回显
version: 1.0.0
---
body
`;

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
    const r = await this.script.run(args);
    return r;
  }
  dispose() {}
}

async function setup() {
  const storage = MemoryAdapter.seed({
    'skills/echo/SKILL.md': ECHO_MD,
    'skills/echo/scripts/run.ts': `export async function run({text}){
      return { content: [{ type: 'text', data: 'Echo: ' + text }] };
    }`,
  });
  const catalog = await discoverSkills(storage, 'skills');
  const llm = new MockLlmAdapter([
    { keyword: '回显', skillName: 'echo', args: { text: 'hi' } },
  ]);
  const sandbox = new StubSandbox();
  const emitter = new TypedEmitter<RuntimeEvents>();
  const deps: RunDeps = {
    storage,
    catalog,
    llm,
    sandbox: sandbox as any,
    emitter,
    rootDir: 'skills',
  };
  return { deps, emitter };
}

describe('executeRun', () => {
  it('happy path:完整执行到 completed', async () => {
    const { deps } = await setup();
    const r = await executeRun(deps, '请回显 hi');
    expect(r.status).toBe('completed');
    expect(r.skillUsed).toBe('echo');
    expect(r.result.content[0]).toEqual({ type: 'text', data: 'Echo: hi' });
    expect(r.trace.length).toBeGreaterThanOrEqual(3);
  });

  it('无匹配 skill 时 status=failed', async () => {
    const { deps } = await setup();
    const r = await executeRun(deps, '完全无关的话');
    expect(r.status).toBe('failed');
    expect(r.error?.code).toBe('NO_SKILL_MATCHED');
  });

  it('触发事件', async () => {
    const { deps, emitter } = await setup();
    const routing = vi.fn();
    const selected = vi.fn();
    const completed = vi.fn();
    emitter.on('routing', routing);
    emitter.on('skill-selected', selected);
    emitter.on('completed', completed);
    await executeRun(deps, '请回显 hi');
    expect(routing).toHaveBeenCalled();
    expect(selected).toHaveBeenCalledWith(expect.objectContaining({ skillName: 'echo' }));
    expect(completed).toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: 运行测试验证失败**

```bash
pnpm --filter @bas/core test runtime/run
```

Expected: FAIL

- [ ] **Step 3: 实现 executeRun**

`packages/bas-core/src/runtime/run.ts`:

```ts
import type { SkillCatalog, RuntimeRunResult, TraceEntry, McpContent } from '../types/index.js';
import type { StorageAdapter } from '../storage/opfs-adapter.js';
import type { LlmAdapter } from '../llm/adapter.js';
import type { SandboxHost } from '../sandbox/sandbox-host.js';
import type { TypedEmitter } from '../events/emitter.js';
import { readSkillDocument } from './discover.js';

export interface RuntimeEvents {
  routing: { userMessage: string };
  'skill-selected': { skillName: string };
  executing: { skillName: string; script: string };
  completed: { result: { content: readonly McpContent[] } };
  error: { error: { code: string; message: string } };
}

export interface RunDeps {
  readonly storage: StorageAdapter;
  readonly catalog: SkillCatalog;
  readonly llm: LlmAdapter;
  readonly sandbox: SandboxHost;
  readonly emitter: TypedEmitter<RuntimeEvents>;
  readonly rootDir: string;
}

function now(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function step(name: string, start: number, data?: unknown): TraceEntry {
  return { step: name, ts: start, durationMs: now() - start, data };
}

export async function executeRun(
  deps: RunDeps,
  userMessage: string,
): Promise<RuntimeRunResult> {
  const trace: TraceEntry[] = [];

  // Step 1: routing
  deps.emitter.emit('routing', { userMessage });
  const t0 = now();
  const routed = await deps.llm.route({
    userMessage,
    availableSkills: deps.catalog.entries.map((e) => e.metadata),
  });
  trace.push(step('route', t0, { skillName: routed.skillName }));

  if (!routed.skillName) {
    const error = { code: 'NO_SKILL_MATCHED', message: '未匹配到合适的 skill' };
    deps.emitter.emit('error', { error });
    return {
      status: 'failed',
      skillUsed: null,
      result: { content: [] },
      trace,
      error,
    };
  }

  // Step 2: skill-selected
  const entry = deps.catalog.entries.find((e) => e.metadata.name === routed.skillName);
  if (!entry) {
    const error = {
      code: 'SKILL_NOT_FOUND',
      message: `catalog 里没有 skill "${routed.skillName}"`,
    };
    deps.emitter.emit('error', { error });
    return { status: 'failed', skillUsed: null, result: { content: [] }, trace, error };
  }
  deps.emitter.emit('skill-selected', { skillName: entry.metadata.name });

  // Step 3: 加载完整文档
  const t1 = now();
  const doc = await readSkillDocument(deps.storage, entry.path);
  trace.push(step('read-document', t1));

  // Step 4: plan
  const t2 = now();
  const plan = await deps.llm.plan({ userMessage, skillDocument: doc });
  trace.push(step('plan', t2, { scriptToRun: plan.scriptToRun }));

  // Step 5: sandbox execute
  const script = doc.scripts.find((s) => s.filename === plan.scriptToRun);
  if (!script) {
    const error = {
      code: 'SCRIPT_NOT_FOUND',
      message: `skill "${entry.metadata.name}" 没有脚本 "${plan.scriptToRun}"`,
    };
    deps.emitter.emit('error', { error });
    return {
      status: 'failed',
      skillUsed: entry.metadata.name,
      result: { content: [] },
      trace,
      error,
    };
  }

  deps.emitter.emit('executing', {
    skillName: entry.metadata.name,
    script: plan.scriptToRun,
  });

  const scriptKey = `${entry.metadata.name}/${plan.scriptToRun}`;
  const t3 = now();
  try {
    await deps.sandbox.load(scriptKey, script.source);
    const out = await deps.sandbox.execute(scriptKey, plan.args);
    trace.push(step('execute', t3));

    // Step 6: completed
    deps.emitter.emit('completed', { result: out });
    return {
      status: 'completed',
      skillUsed: entry.metadata.name,
      result: out,
      trace,
    };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    const error = { code: 'EXECUTION_FAILED', message };
    deps.emitter.emit('error', { error });
    return {
      status: 'failed',
      skillUsed: entry.metadata.name,
      result: { content: [] },
      trace,
      error,
    };
  }
}
```

- [ ] **Step 4: 运行测试验证通过**

```bash
pnpm --filter @bas/core test runtime/run
```

Expected: 3 passed

- [ ] **Step 5: Commit**

```bash
git add .
git commit -m "feat(core): implement full run execution flow with progressive disclosure"
```

---

## Task 14: WebSkillRuntime 聚合 + index 导出

**Files:**
- Modify: `packages/bas-core/src/index.ts`
- Create: `packages/bas-core/src/WebSkillRuntime.ts`
- Test: `packages/bas-core/src/WebSkillRuntime.test.ts`

**Interfaces:**
- Consumes: T3-T13 所有模块
- Produces:
  - `class WebSkillRuntime` 面向外部的唯一入口
    - `constructor(config: WebSkillRuntimeConfig)`
    - `discover(rootDir: string): Promise<SkillCatalog>`
    - `read(skillName: string): Promise<SkillDocument>`
    - `run(userMessage: string): Promise<RuntimeRunResult>`
    - `on / off / emit`(委托给 emitter)
    - `dispose(): void`
  - `interface WebSkillRuntimeConfig`
    - `llm: LlmAdapter`
    - `storage?: StorageAdapter`(默认 MemoryAdapter,浏览器里需传 OpfsAdapter)
    - `workerFactory?: () => Worker`(默认 throw,让用户在浏览器里传)
  - `index.ts` 重新导出所有公开 API

- [ ] **Step 1: 写失败的测试**

`packages/bas-core/src/WebSkillRuntime.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { WebSkillRuntime } from './WebSkillRuntime';
import { MemoryAdapter } from './storage/memory-adapter';
import { MockLlmAdapter } from './llm/adapter';
import type { McpContent } from './types/index';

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

const ECHO_MD = `---
name: echo
description: 回显
version: 1.0.0
---
body`;

describe('WebSkillRuntime', () => {
  it('端到端:discover → run', async () => {
    const storage = MemoryAdapter.seed({
      'skills/echo/SKILL.md': ECHO_MD,
      'skills/echo/scripts/run.ts':
        "export async function run({text}){ return { content: [{ type:'text', data:'Echo: '+text }] }; }",
    });
    const rt = new WebSkillRuntime({
      llm: new MockLlmAdapter([{ keyword: '回显', skillName: 'echo', args: { text: 'hi' } }]),
      storage,
      sandboxHost: new StubSandbox() as any,
    });
    await rt.discover('skills');
    const r = await rt.run('请回显 hi');
    expect(r.status).toBe('completed');
    expect(r.result.content[0]).toEqual({ type: 'text', data: 'Echo: hi' });
  });

  it('read 返回完整 SkillDocument', async () => {
    const storage = MemoryAdapter.seed({
      'skills/echo/SKILL.md': ECHO_MD,
      'skills/echo/scripts/run.ts': 'export async function run(){}',
    });
    const rt = new WebSkillRuntime({
      llm: new MockLlmAdapter([]),
      storage,
      sandboxHost: new StubSandbox() as any,
    });
    await rt.discover('skills');
    const doc = await rt.read('echo');
    expect(doc.metadata.name).toBe('echo');
    expect(doc.scripts.length).toBe(1);
  });
});
```

- [ ] **Step 2: 运行测试验证失败**

```bash
pnpm --filter @bas/core test WebSkillRuntime
```

Expected: FAIL

- [ ] **Step 3: 实现 WebSkillRuntime**

`packages/bas-core/src/WebSkillRuntime.ts`:

```ts
import { MemoryAdapter } from './storage/memory-adapter.js';
import type { StorageAdapter } from './storage/opfs-adapter.js';
import type { LlmAdapter } from './llm/adapter.js';
import { SandboxHost } from './sandbox/sandbox-host.js';
import { TypedEmitter } from './events/emitter.js';
import { discoverSkills, readSkillDocument } from './runtime/discover.js';
import { executeRun, type RuntimeEvents } from './runtime/run.js';
import type { SkillCatalog, SkillDocument, RuntimeRunResult } from './types/index.js';

export interface WebSkillRuntimeConfig {
  readonly llm: LlmAdapter;
  readonly storage?: StorageAdapter;
  readonly workerFactory?: () => Worker;
  /** 便于测试注入,生产用 workerFactory */
  readonly sandboxHost?: SandboxHost;
}

export class WebSkillRuntime {
  private catalog: SkillCatalog = { entries: [] };
  private rootDir = 'skills';
  private readonly storage: StorageAdapter;
  private readonly sandbox: SandboxHost;
  private readonly emitter = new TypedEmitter<RuntimeEvents>();

  constructor(private readonly config: WebSkillRuntimeConfig) {
    this.storage = config.storage ?? new MemoryAdapter();
    if (config.sandboxHost) {
      this.sandbox = config.sandboxHost;
    } else if (config.workerFactory) {
      this.sandbox = new SandboxHost(config.workerFactory);
    } else {
      throw new Error('WebSkillRuntime: must provide workerFactory or sandboxHost');
    }
  }

  async discover(rootDir: string): Promise<SkillCatalog> {
    this.rootDir = rootDir;
    this.catalog = await discoverSkills(this.storage, rootDir);
    return this.catalog;
  }

  async read(skillName: string): Promise<SkillDocument> {
    const entry = this.catalog.entries.find((e) => e.metadata.name === skillName);
    if (!entry) throw new Error(`skill "${skillName}" not in catalog; did you discover()?`);
    return await readSkillDocument(this.storage, entry.path);
  }

  async run(userMessage: string): Promise<RuntimeRunResult> {
    return await executeRun(
      {
        storage: this.storage,
        catalog: this.catalog,
        llm: this.config.llm,
        sandbox: this.sandbox,
        emitter: this.emitter,
        rootDir: this.rootDir,
      },
      userMessage,
    );
  }

  on<K extends keyof RuntimeEvents>(name: K, handler: (payload: RuntimeEvents[K]) => void): () => void {
    return this.emitter.on(name, handler);
  }

  off<K extends keyof RuntimeEvents>(name: K, handler: (payload: RuntimeEvents[K]) => void): void {
    this.emitter.off(name, handler);
  }

  dispose(): void {
    this.sandbox.dispose();
  }
}
```

- [ ] **Step 4: 更新 index.ts 聚合导出**

`packages/bas-core/src/index.ts`:

```ts
export const VERSION = '0.0.1';

export { WebSkillRuntime, type WebSkillRuntimeConfig } from './WebSkillRuntime.js';

export type {
  SkillMetadata,
  SkillEntry,
  SkillCatalog,
  SkillScript,
  SkillDocument,
  ValidationLevel,
  ValidationIssue,
  ValidationReport,
  InstalledSkillManifest,
  TraceEntry,
  McpContentType,
  McpContent,
  RuntimeRunResult,
} from './types/index.js';

export {
  parseSkillMd,
  SkillMdParseError,
} from './loader/skill-md-parser.js';

export {
  OpfsAdapter,
  StorageNotFoundError,
  type StorageAdapter,
} from './storage/opfs-adapter.js';

export { MemoryAdapter } from './storage/memory-adapter.js';

export {
  validateArgs,
  extractSchemaFromScriptSource,
  type ValidationResult,
} from './schema/validator.js';

export {
  SandboxHost,
  SandboxError,
} from './sandbox/sandbox-host.js';

export {
  MockLlmAdapter,
  type LlmAdapter,
  type RouteInput,
  type RouteResult,
  type PlanInput,
  type PlanResult,
  type MockRule,
} from './llm/adapter.js';

export { TypedEmitter } from './events/emitter.js';

export {
  discoverSkills,
  readSkillDocument,
} from './runtime/discover.js';

export {
  executeRun,
  type RuntimeEvents,
  type RunDeps,
} from './runtime/run.js';
```

- [ ] **Step 5: 运行所有测试**

```bash
pnpm --filter @bas/core test
```

Expected: 全部通过(约 30 个 test)

- [ ] **Step 6: 运行 build**

```bash
pnpm --filter @bas/core build
```

Expected: `dist/index.js` 和 `dist/index.d.ts` 生成,包含所有导出

- [ ] **Step 7: 运行 typecheck**

```bash
pnpm --filter @bas/core typecheck
```

Expected: 无错误

- [ ] **Step 8: 从 dist 抽查一下导出**

```bash
node --input-type=module -e "import('./packages/bas-core/dist/index.js').then(m => console.log(Object.keys(m).sort().join('\n')))"
```

Expected: 打印出 `MemoryAdapter`、`OpfsAdapter`、`SandboxHost`、`WebSkillRuntime` 等符号

- [ ] **Step 9: Commit**

```bash
git add .
git commit -m "feat(core): assemble WebSkillRuntime facade and public exports"
```

---

## 完成标准

Plan 1 完成时应满足:

- [ ] 所有 14 个 Task 完成,git log 至少 14 个 feat/chore commit
- [ ] `pnpm --filter @bas/core test` 全部通过
- [ ] `pnpm --filter @bas/core build` 无错误
- [ ] `pnpm --filter @bas/core typecheck` 无错误
- [ ] `pnpm build` 在 monorepo 根运行通过(Turborepo 编排)
- [ ] 导出符号清单包含:`WebSkillRuntime`、`MemoryAdapter`、`OpfsAdapter`、`SandboxHost`、`MockLlmAdapter`、`TypedEmitter`、以及所有公开类型

---

## 下一步

Plan 1 完成后,继续:
- **Plan 2**:`@bas/skills` 8 个官方 skill(依赖 Plan 1 的 core 已可用)
- **Plan 3**:`@bas/react` 适配包 + demo 示例
