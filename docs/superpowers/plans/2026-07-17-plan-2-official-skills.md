# Plan 2: @bas/skills 8 个官方 Skill 实现

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 实现 8 个官方 skill(4 工具类 + 2 数据类 + 2 表单类),按类别分子目录组织,验证 core 运行时的能力承载力。

**Architecture:** 每个 skill 一个独立子目录,遵循 SKILL.md 规范;所有 skill 都用纯 JS/TS 实现,不引入外部业务库(除必要的 CSV/日期基础工具);`form-filler` 引入主线程 DOM Bridge + 授权弹窗,建立"人类在环"pattern。

**Tech Stack:** TypeScript / Vitest / 依赖 `@bas/core`(通过 workspace 引用)

## Global Constraints

- 依赖 Plan 1 完成后的 `@bas/core`(workspace 依赖:`"@bas/core": "workspace:*"`)
- 所有 skill 目录结构:`packages/bas-skills/src/<category>/<skill-name>/`
- 每个 skill 必须提供:`SKILL.md`、`scripts/run.ts`、`scripts/run.test.ts`
- Skill 的 `run` 函数必须导出、必须提供 `inputSchema` 字面量、返回值必须是 `{ content: [...] }`
- 每个 skill 的 `run.test.ts` 直接对 `run` 函数做单元测试(不走 Worker,专注业务逻辑)
- 端到端(通过 core runtime + StubSandbox)的验证放在 T10 集成测试统一做
- 每完成一个 skill 立即 commit
- Commit prefix:`feat(skills): add <skill-name>` 或 `feat(skills): integrate ...`

---

## 文件结构地图

```
packages/bas-skills/
├── package.json                              # T1
├── tsconfig.json                             # T1
├── vitest.config.ts                          # T1
├── README.md                                 # T1
├── src/
│   ├── index.ts                              # T11(聚合导出,提供 seedSkills 帮助函数)
│   ├── tools/
│   │   ├── calculator/                       # T2(打标杆)
│   │   │   ├── SKILL.md
│   │   │   └── scripts/
│   │   │       ├── run.ts
│   │   │       └── run.test.ts
│   │   ├── datetime/                         # T3
│   │   │   └── ...
│   │   ├── json-tools/                       # T4
│   │   ├── text-processor/                   # T5
│   ├── data/
│   │   ├── csv-parser/                       # T7
│   │   ├── data-aggregator/                  # T8
│   ├── forms/
│   │   ├── form-validator/                   # T6
│   │   └── form-filler/                      # T9(架构压测)
│   └── dom-bridge/                           # T9
│       ├── bridge.ts                         # 主线程侧 DOM Bridge
│       ├── bridge.test.ts
│       ├── worker-proxy.ts                   # Worker 侧代理
│       └── consent-dialog.ts                 # 授权弹窗
```

**Skill 目录 vs 类别分组说明**:
- 一级:`tools / data / forms`(类别)
- 二级:`<skill-name>`
- 三级:`scripts/`、`references/`(可选)、`assets/`(可选)
- 与 Plan 1 T12 `discoverSkills` 的两层深度扫描完全一致 → 无需改 core

---

## Task 概览

| # | Skill / 组件 | 类别 | 关键交付物 |
|---|-------------|------|-----------|
| T1 | `@bas/skills` 包脚手架 | - | 空包 build 通过 |
| T2 | `calculator` ⭐打标杆 | tools | 白名单校验 + Function 构造器 |
| T3 | `datetime` | tools | 多操作(format/add/diff/convertZone) |
| T4 | `json-tools` | tools | format/minify/query/diff/validate |
| T5 | `text-processor` | tools | case/count/replace/unique/sort |
| T6 | `form-validator` | forms | phone/idcard/email/url/amount(身份证含校验位) |
| T7 | `csv-parser` | data | 自研解析 + 过滤 |
| T8 | `data-aggregator` | data | groupBy + aggregations |
| T9 | `form-filler` ⭐架构压测 | forms | DOM Bridge + 授权弹窗 |
| T10 | 集成测试(端到端跑通 8 个 skill) | - | 通过 core runtime 验证 |
| T11 | index.ts 聚合导出 + seedSkills 帮助函数 | - | 用户一行代码装入 storage |

---

## Task 1: `@bas/skills` 包脚手架

**Files:**
- Create: `packages/bas-skills/package.json`
- Create: `packages/bas-skills/tsconfig.json`
- Create: `packages/bas-skills/vitest.config.ts`
- Create: `packages/bas-skills/src/index.ts`
- Create: `packages/bas-skills/README.md`

**Interfaces:**
- Consumes: `@bas/core`(workspace)
- Produces: 一个可 build、可 test 的空包 `@bas/skills`

- [ ] **Step 1: package.json**

`packages/bas-skills/package.json`:

```json
{
  "name": "@bas/skills",
  "version": "0.0.1",
  "description": "BrowserAgentSkill 官方 skill 集合",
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
  "files": ["dist", "src", "README.md"],
  "scripts": {
    "build": "tsc -p tsconfig.json",
    "test": "vitest run",
    "test:watch": "vitest",
    "typecheck": "tsc --noEmit",
    "clean": "rm -rf dist .turbo *.tsbuildinfo"
  },
  "dependencies": {
    "@bas/core": "workspace:*"
  },
  "devDependencies": {
    "@types/node": "^22.0.0",
    "typescript": "^5.5.0",
    "vitest": "^2.0.0",
    "happy-dom": "^15.0.0"
  }
}
```

- [ ] **Step 2: tsconfig.json**

`packages/bas-skills/tsconfig.json`:

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "./dist",
    "rootDir": "./src"
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist", "**/*.test.ts"]
}
```

- [ ] **Step 3: vitest.config.ts**

`packages/bas-skills/vitest.config.ts`:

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

- [ ] **Step 4: 空 index.ts 占位**

`packages/bas-skills/src/index.ts`:

```ts
export const SKILLS_VERSION = '0.0.1';
```

- [ ] **Step 5: README.md**

`packages/bas-skills/README.md`:

```markdown
# @bas/skills

BrowserAgentSkill 官方 skill 集合(8 个 V1 skill)。

参见根 README。
```

- [ ] **Step 6: 安装依赖 + build + test**

```bash
cd ~/Desktop/BrowserAgentSkill
pnpm install
pnpm --filter @bas/skills build
pnpm --filter @bas/skills test
```

Expected:build 生成 `dist/index.js`;test 报"No test files found"

- [ ] **Step 7: Commit**

```bash
git add packages/bas-skills
git commit -m "chore(skills): scaffold @bas/skills package"
```

---

## Task 2: calculator ⭐ 打标杆

**Files:**
- Create: `packages/bas-skills/src/tools/calculator/SKILL.md`
- Create: `packages/bas-skills/src/tools/calculator/scripts/run.ts`
- Create: `packages/bas-skills/src/tools/calculator/scripts/run.test.ts`

**Interfaces:**
- Consumes: 无外部依赖
- Produces:
  - `run({ expression: string }): Promise<{ content: [{ type: 'text', data: string }] }>`
  - 只允许字符 `0-9 + - * / ( ) . 空格`,其它一律抛 `Error("表达式包含非法字符")`

- [ ] **Step 1: 写失败的测试**

`packages/bas-skills/src/tools/calculator/scripts/run.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { run } from './run';

describe('calculator/run', () => {
  it('简单加法', async () => {
    const r = await run({ expression: '1+2' });
    expect(r.content[0]).toEqual({ type: 'text', data: '计算结果:3' });
  });

  it('括号+乘法', async () => {
    const r = await run({ expression: '(12+8)*3' });
    expect(r.content[0]).toEqual({ type: 'text', data: '计算结果:60' });
  });

  it('小数', async () => {
    const r = await run({ expression: '1.5+2.5' });
    expect(r.content[0]).toEqual({ type: 'text', data: '计算结果:4' });
  });

  it('非法字符抛错', async () => {
    await expect(run({ expression: 'alert(1)' })).rejects.toThrow(/非法字符/);
  });

  it('空表达式抛错', async () => {
    await expect(run({ expression: '' })).rejects.toThrow();
  });
});
```

- [ ] **Step 2: 运行测试验证失败**

```bash
pnpm --filter @bas/skills test tools/calculator
```

Expected: FAIL(模块不存在)

- [ ] **Step 3: 写 run.ts**

`packages/bas-skills/src/tools/calculator/scripts/run.ts`:

```ts
export const inputSchema = {
  type: 'object',
  properties: {
    expression: { type: 'string', description: '数学表达式,仅允许 0-9 + - * / ( ) . 空格' },
  },
  required: ['expression'],
} as const;

const SAFE = /^[0-9+\-*/().\s]+$/;

export async function run({ expression }: { expression: string }): Promise<{
  content: { type: 'text'; data: string }[];
}> {
  if (!expression || !SAFE.test(expression)) {
    throw new Error('表达式包含非法字符');
  }
  const value = new Function(`"use strict"; return (${expression});`)() as number;
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error('计算结果非数字');
  }
  return {
    content: [{ type: 'text', data: `计算结果:${value}` }],
  };
}
```

- [ ] **Step 4: 写 SKILL.md**

`packages/bas-skills/src/tools/calculator/SKILL.md`:

```markdown
---
name: calculator
description: 数学表达式计算,支持四则运算、括号、小数
version: 1.0.0
category: tools
tags:
  - math
  - arithmetic
---

# Calculator

## 何时使用
用户需要计算一个数学表达式时。

## 输入
- expression (string, 必填):数学表达式。只允许数字、四则运算符、括号、小数点和空格。

## 输出
- 文本形式的计算结果:`计算结果:<value>`

## 示例
用户:"帮我算 (12+8)*3"
调用:`run({ expression: "(12+8)*3" })`
返回:`计算结果:60`

## 安全约束
- 使用白名单字符校验(`0-9 + - * / ( ) . 空格`)
- 使用 `Function` 构造器求值,不访问外部作用域,不引入 `eval`
- 非法字符或无穷/NaN 结果抛错
```

- [ ] **Step 5: 运行测试验证通过**

```bash
pnpm --filter @bas/skills test tools/calculator
```

Expected: 5 passed

- [ ] **Step 6: Commit**

```bash
git add packages/bas-skills/src/tools/calculator
git commit -m "feat(skills): add calculator skill with whitelist char validation"
```

---

## Task 3: datetime

**Files:**
- Create: `packages/bas-skills/src/tools/datetime/SKILL.md`
- Create: `packages/bas-skills/src/tools/datetime/scripts/run.ts`
- Create: `packages/bas-skills/src/tools/datetime/scripts/run.test.ts`

**Interfaces:**
- Consumes: 无
- Produces:
  - `run({ op, ...params }): Promise<{ content: [...] }>`,`op` ∈ `'format' | 'add' | 'diff' | 'convertZone'`
  - `format`:输入 `date: string, pattern: string`(pattern 支持 `YYYY-MM-DD HH:mm:ss`),输出格式化字符串
  - `add`:输入 `date: string, amount: number, unit: 'day' | 'hour' | 'minute'`,输出 ISO 字符串
  - `diff`:输入 `from: string, to: string, unit: 'day' | 'hour' | 'minute'`,输出数字
  - `convertZone`:输入 `date: string, targetTimezone: string`(IANA,如 `Asia/Shanghai`),输出该时区的本地时间字符串

- [ ] **Step 1: 写失败的测试**

`packages/bas-skills/src/tools/datetime/scripts/run.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { run } from './run';

describe('datetime/run', () => {
  it('format YYYY-MM-DD', async () => {
    const r = await run({
      op: 'format',
      date: '2026-07-17T10:30:00Z',
      pattern: 'YYYY-MM-DD',
    });
    expect(r.content[0]?.data).toBe('2026-07-17');
  });

  it('format 完整 pattern', async () => {
    const r = await run({
      op: 'format',
      date: '2026-07-17T10:30:45Z',
      pattern: 'YYYY-MM-DD HH:mm:ss',
    });
    expect(r.content[0]?.data).toBe('2026-07-17 10:30:45');
  });

  it('add 3 days', async () => {
    const r = await run({
      op: 'add',
      date: '2026-01-01T00:00:00Z',
      amount: 3,
      unit: 'day',
    });
    expect(r.content[0]?.data).toBe('2026-01-04T00:00:00.000Z');
  });

  it('diff in days', async () => {
    const r = await run({
      op: 'diff',
      from: '2026-01-01T00:00:00Z',
      to: '2026-01-04T00:00:00Z',
      unit: 'day',
    });
    expect(r.content[0]?.data).toBe(3);
  });

  it('convertZone Asia/Shanghai', async () => {
    const r = await run({
      op: 'convertZone',
      date: '2026-07-17T00:00:00Z',
      targetTimezone: 'Asia/Shanghai',
    });
    // UTC 0 点 → 上海 8 点
    expect(String(r.content[0]?.data)).toContain('08:00');
  });

  it('未知 op 抛错', async () => {
    await expect(run({ op: 'weird' } as any)).rejects.toThrow(/未知操作/);
  });
});
```

- [ ] **Step 2: 运行测试验证失败**

```bash
pnpm --filter @bas/skills test tools/datetime
```

Expected: FAIL

- [ ] **Step 3: 实现 run.ts**

`packages/bas-skills/src/tools/datetime/scripts/run.ts`:

```ts
export const inputSchema = {
  type: 'object',
  properties: {
    op: { type: 'string', enum: ['format', 'add', 'diff', 'convertZone'] },
    date: { type: 'string' },
    pattern: { type: 'string' },
    amount: { type: 'number' },
    unit: { type: 'string', enum: ['day', 'hour', 'minute'] },
    from: { type: 'string' },
    to: { type: 'string' },
    targetTimezone: { type: 'string' },
  },
  required: ['op'],
} as const;

type McpOut = { content: { type: 'text' | 'json'; data: unknown }[] };

function pad(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

function formatDate(d: Date, pattern: string): string {
  return pattern
    .replace('YYYY', String(d.getUTCFullYear()))
    .replace('MM', pad(d.getUTCMonth() + 1))
    .replace('DD', pad(d.getUTCDate()))
    .replace('HH', pad(d.getUTCHours()))
    .replace('mm', pad(d.getUTCMinutes()))
    .replace('ss', pad(d.getUTCSeconds()));
}

const UNIT_MS: Record<string, number> = {
  day: 86_400_000,
  hour: 3_600_000,
  minute: 60_000,
};

interface DatetimeArgs {
  op: 'format' | 'add' | 'diff' | 'convertZone';
  date?: string;
  pattern?: string;
  amount?: number;
  unit?: 'day' | 'hour' | 'minute';
  from?: string;
  to?: string;
  targetTimezone?: string;
}

export async function run(args: DatetimeArgs): Promise<McpOut> {
  if (args.op === 'format') {
    if (!args.date || !args.pattern) throw new Error('format 需要 date 和 pattern');
    const d = new Date(args.date);
    return { content: [{ type: 'text', data: formatDate(d, args.pattern) }] };
  }
  if (args.op === 'add') {
    if (!args.date || args.amount === undefined || !args.unit) {
      throw new Error('add 需要 date、amount、unit');
    }
    const d = new Date(args.date);
    const next = new Date(d.getTime() + args.amount * UNIT_MS[args.unit]!);
    return { content: [{ type: 'text', data: next.toISOString() }] };
  }
  if (args.op === 'diff') {
    if (!args.from || !args.to || !args.unit) throw new Error('diff 需要 from、to、unit');
    const ms = new Date(args.to).getTime() - new Date(args.from).getTime();
    return { content: [{ type: 'json', data: ms / UNIT_MS[args.unit]! }] };
  }
  if (args.op === 'convertZone') {
    if (!args.date || !args.targetTimezone) throw new Error('convertZone 需要 date、targetTimezone');
    const d = new Date(args.date);
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: args.targetTimezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
    const parts = fmt.formatToParts(d);
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
    const iso = `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}:${get('second')}`;
    return { content: [{ type: 'text', data: iso }] };
  }
  throw new Error(`未知操作:${(args as any).op}`);
}
```

- [ ] **Step 4: 写 SKILL.md**

`packages/bas-skills/src/tools/datetime/SKILL.md`:

```markdown
---
name: datetime
description: 日期时间处理:格式化、加减、时间差、时区转换
version: 1.0.0
category: tools
tags:
  - date
  - time
  - timezone
---

# Datetime

## 何时使用
用户需要处理日期时间时。

## 支持的操作
- format:按 pattern 格式化日期
- add:日期加减
- diff:两个日期之差
- convertZone:转换到目标时区

## 输入
- op (必填):`'format' | 'add' | 'diff' | 'convertZone'`
- 各 op 的额外参数见下表

| op | 参数 |
|----|------|
| format | date (ISO), pattern (支持 YYYY MM DD HH mm ss) |
| add | date (ISO), amount (number), unit ('day' \| 'hour' \| 'minute') |
| diff | from (ISO), to (ISO), unit |
| convertZone | date (ISO), targetTimezone (IANA 时区名) |

## 示例
- `run({ op: 'format', date: '2026-07-17T10:30:00Z', pattern: 'YYYY-MM-DD' })` → `2026-07-17`
- `run({ op: 'convertZone', date: '2026-07-17T00:00:00Z', targetTimezone: 'Asia/Shanghai' })` → `2026-07-17 08:00:00`
```

- [ ] **Step 5: 运行测试**

```bash
pnpm --filter @bas/skills test tools/datetime
```

Expected: 6 passed

- [ ] **Step 6: Commit**

```bash
git add packages/bas-skills/src/tools/datetime
git commit -m "feat(skills): add datetime skill with 4 operations"
```

---

## Task 4: json-tools

**Files:**
- Create: `packages/bas-skills/src/tools/json-tools/SKILL.md`
- Create: `packages/bas-skills/src/tools/json-tools/scripts/run.ts`
- Create: `packages/bas-skills/src/tools/json-tools/scripts/run.test.ts`

**Interfaces:**
- Consumes: 无
- Produces:
  - `run({ op, ... })`,op ∈ `'format' | 'minify' | 'query' | 'diff'`
  - `format`: `{ json: string, indent?: number }` → 格式化字符串
  - `minify`: `{ json: string }` → 压缩字符串
  - `query`: `{ json: string, path: string }` → 用简易 JSONPath 提取值(仅支持 `$.a.b.c` 和 `$.a[0].b`)
  - `diff`: `{ left: string, right: string }` → `{ added: [], removed: [], changed: [] }`

**注**:`validate`(JSON Schema 校验)V1 不做,因为已有 `@bas/core` 的 `validateArgs`;避免重复;V2 若需要独立"校验任意 JSON"再补。

- [ ] **Step 1: 写失败的测试**

`packages/bas-skills/src/tools/json-tools/scripts/run.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { run } from './run';

describe('json-tools/run', () => {
  it('format', async () => {
    const r = await run({ op: 'format', json: '{"a":1,"b":2}', indent: 2 });
    expect(r.content[0]?.data).toBe('{\n  "a": 1,\n  "b": 2\n}');
  });

  it('minify', async () => {
    const r = await run({ op: 'minify', json: '{\n  "a": 1\n}' });
    expect(r.content[0]?.data).toBe('{"a":1}');
  });

  it('query 点路径', async () => {
    const r = await run({ op: 'query', json: '{"a":{"b":{"c":42}}}', path: '$.a.b.c' });
    expect(r.content[0]?.data).toBe(42);
  });

  it('query 数组索引', async () => {
    const r = await run({ op: 'query', json: '{"list":[{"x":1},{"x":2}]}', path: '$.list[1].x' });
    expect(r.content[0]?.data).toBe(2);
  });

  it('diff', async () => {
    const r = await run({
      op: 'diff',
      left: '{"a":1,"b":2}',
      right: '{"a":1,"b":3,"c":4}',
    });
    const d = r.content[0]?.data as { added: string[]; removed: string[]; changed: string[] };
    expect(d.added).toEqual(['c']);
    expect(d.removed).toEqual([]);
    expect(d.changed).toEqual(['b']);
  });

  it('非法 JSON 抛错', async () => {
    await expect(run({ op: 'format', json: '{invalid' })).rejects.toThrow();
  });
});
```

- [ ] **Step 2: 运行测试验证失败**

```bash
pnpm --filter @bas/skills test tools/json-tools
```

Expected: FAIL

- [ ] **Step 3: 实现 run.ts**

`packages/bas-skills/src/tools/json-tools/scripts/run.ts`:

```ts
export const inputSchema = {
  type: 'object',
  properties: {
    op: { type: 'string', enum: ['format', 'minify', 'query', 'diff'] },
    json: { type: 'string' },
    indent: { type: 'number' },
    path: { type: 'string' },
    left: { type: 'string' },
    right: { type: 'string' },
  },
  required: ['op'],
} as const;

type McpOut = { content: { type: 'text' | 'json'; data: unknown }[] };

function queryPath(obj: unknown, path: string): unknown {
  if (!path.startsWith('$')) throw new Error('path 必须以 $ 开头');
  const rest = path.slice(1);
  const tokens: (string | number)[] = [];
  let cur = '';
  let i = 0;
  while (i < rest.length) {
    const ch = rest[i]!;
    if (ch === '.') {
      if (cur) { tokens.push(cur); cur = ''; }
      i += 1;
    } else if (ch === '[') {
      if (cur) { tokens.push(cur); cur = ''; }
      const end = rest.indexOf(']', i);
      if (end === -1) throw new Error('path 语法错误');
      tokens.push(Number(rest.slice(i + 1, end)));
      i = end + 1;
    } else {
      cur += ch;
      i += 1;
    }
  }
  if (cur) tokens.push(cur);
  let node: unknown = obj;
  for (const t of tokens) {
    if (node == null) return undefined;
    node = (node as Record<string, unknown>)[t as string];
  }
  return node;
}

function diffObjects(l: Record<string, unknown>, r: Record<string, unknown>) {
  const added: string[] = [];
  const removed: string[] = [];
  const changed: string[] = [];
  for (const k of Object.keys(r)) {
    if (!(k in l)) added.push(k);
    else if (JSON.stringify(l[k]) !== JSON.stringify(r[k])) changed.push(k);
  }
  for (const k of Object.keys(l)) {
    if (!(k in r)) removed.push(k);
  }
  return { added, removed, changed };
}

interface JsonToolsArgs {
  op: 'format' | 'minify' | 'query' | 'diff';
  json?: string;
  indent?: number;
  path?: string;
  left?: string;
  right?: string;
}

export async function run(args: JsonToolsArgs): Promise<McpOut> {
  if (args.op === 'format') {
    if (!args.json) throw new Error('format 需要 json');
    const obj = JSON.parse(args.json);
    return { content: [{ type: 'text', data: JSON.stringify(obj, null, args.indent ?? 2) }] };
  }
  if (args.op === 'minify') {
    if (!args.json) throw new Error('minify 需要 json');
    return { content: [{ type: 'text', data: JSON.stringify(JSON.parse(args.json)) }] };
  }
  if (args.op === 'query') {
    if (!args.json || !args.path) throw new Error('query 需要 json 和 path');
    return { content: [{ type: 'json', data: queryPath(JSON.parse(args.json), args.path) }] };
  }
  if (args.op === 'diff') {
    if (!args.left || !args.right) throw new Error('diff 需要 left 和 right');
    return { content: [{ type: 'json', data: diffObjects(JSON.parse(args.left), JSON.parse(args.right)) }] };
  }
  throw new Error(`未知操作:${(args as { op: string }).op}`);
}
```

- [ ] **Step 4: 写 SKILL.md**

`packages/bas-skills/src/tools/json-tools/SKILL.md`:

```markdown
---
name: json-tools
description: JSON 工具:格式化、压缩、路径查询、对象 diff
version: 1.0.0
category: tools
tags:
  - json
---

# JSON Tools

## 何时使用
用户需要对 JSON 字符串做处理时。

## 支持的操作
| op | 参数 | 说明 |
|----|------|------|
| format | json, indent (可选,默认 2) | 格式化 |
| minify | json | 压缩 |
| query | json, path (`$.a.b[0].c` 语法) | 提取字段 |
| diff | left, right | 对比两个 JSON,返回 added/removed/changed |

## 示例
- `run({ op: 'query', json: '{"a":{"b":42}}', path: '$.a.b' })` → `42`
- `run({ op: 'diff', left: '{"a":1}', right: '{"a":1,"b":2}' })` → `{ added:['b'], removed:[], changed:[] }`
```

- [ ] **Step 5: 运行测试**

```bash
pnpm --filter @bas/skills test tools/json-tools
```

Expected: 6 passed

- [ ] **Step 6: Commit**

```bash
git add packages/bas-skills/src/tools/json-tools
git commit -m "feat(skills): add json-tools skill (format/minify/query/diff)"
```

---

## Task 5: text-processor

**Files:**
- Create: `packages/bas-skills/src/tools/text-processor/SKILL.md`
- Create: `packages/bas-skills/src/tools/text-processor/scripts/run.ts`
- Create: `packages/bas-skills/src/tools/text-processor/scripts/run.test.ts`

**Interfaces:**
- Consumes: 无
- Produces:
  - `run({ op, text, ... })`,op ∈ `'case' | 'count' | 'replace' | 'unique' | 'sort'`
  - `case`: `{ text: string, target: 'upper' | 'lower' | 'title' }` → 转换后文本
  - `count`: `{ text: string }` → `{ chars, words, lines }`
  - `replace`: `{ text: string, pattern: string, replacement: string, isRegex?: boolean }` → 替换后文本
  - `unique`: `{ text: string }` → 按行去重(保序)
  - `sort`: `{ text: string, order?: 'asc' \| 'desc' }` → 按行排序

- [ ] **Step 1: 写失败的测试**

`packages/bas-skills/src/tools/text-processor/scripts/run.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { run } from './run';

describe('text-processor/run', () => {
  it('case upper', async () => {
    const r = await run({ op: 'case', text: 'hello world', target: 'upper' });
    expect(r.content[0]?.data).toBe('HELLO WORLD');
  });

  it('case title', async () => {
    const r = await run({ op: 'case', text: 'hello world', target: 'title' });
    expect(r.content[0]?.data).toBe('Hello World');
  });

  it('count', async () => {
    const r = await run({ op: 'count', text: 'hi\nyou' });
    expect(r.content[0]?.data).toEqual({ chars: 6, words: 2, lines: 2 });
  });

  it('replace 字符串', async () => {
    const r = await run({ op: 'replace', text: 'a-b-c', pattern: '-', replacement: '_' });
    expect(r.content[0]?.data).toBe('a_b_c');
  });

  it('replace 正则', async () => {
    const r = await run({
      op: 'replace',
      text: 'a1b2c3',
      pattern: '\\d',
      replacement: '#',
      isRegex: true,
    });
    expect(r.content[0]?.data).toBe('a#b#c#');
  });

  it('unique 保序', async () => {
    const r = await run({ op: 'unique', text: 'b\na\nb\nc\na' });
    expect(r.content[0]?.data).toBe('b\na\nc');
  });

  it('sort desc', async () => {
    const r = await run({ op: 'sort', text: 'c\na\nb', order: 'desc' });
    expect(r.content[0]?.data).toBe('c\nb\na');
  });
});
```

- [ ] **Step 2: 运行测试验证失败**

```bash
pnpm --filter @bas/skills test tools/text-processor
```

Expected: FAIL

- [ ] **Step 3: 实现 run.ts**

`packages/bas-skills/src/tools/text-processor/scripts/run.ts`:

```ts
export const inputSchema = {
  type: 'object',
  properties: {
    op: { type: 'string', enum: ['case', 'count', 'replace', 'unique', 'sort'] },
    text: { type: 'string' },
    target: { type: 'string', enum: ['upper', 'lower', 'title'] },
    pattern: { type: 'string' },
    replacement: { type: 'string' },
    isRegex: { type: 'boolean' },
    order: { type: 'string', enum: ['asc', 'desc'] },
  },
  required: ['op', 'text'],
} as const;

type McpOut = { content: { type: 'text' | 'json'; data: unknown }[] };

interface TextArgs {
  op: 'case' | 'count' | 'replace' | 'unique' | 'sort';
  text: string;
  target?: 'upper' | 'lower' | 'title';
  pattern?: string;
  replacement?: string;
  isRegex?: boolean;
  order?: 'asc' | 'desc';
}

function titleCase(t: string): string {
  return t.replace(/\b\w/g, (c) => c.toUpperCase());
}

export async function run(args: TextArgs): Promise<McpOut> {
  if (args.op === 'case') {
    if (!args.target) throw new Error('case 需要 target');
    const map: Record<'upper' | 'lower' | 'title', (t: string) => string> = {
      upper: (t) => t.toUpperCase(),
      lower: (t) => t.toLowerCase(),
      title: titleCase,
    };
    return { content: [{ type: 'text', data: map[args.target](args.text) }] };
  }
  if (args.op === 'count') {
    const chars = args.text.replace(/\s/g, '').length + args.text.split('').filter((c) => c === ' ').length;
    const words = args.text.trim().length === 0 ? 0 : args.text.trim().split(/\s+/).length;
    const lines = args.text.split('\n').length;
    return { content: [{ type: 'json', data: { chars, words, lines } }] };
  }
  if (args.op === 'replace') {
    if (args.pattern === undefined || args.replacement === undefined) throw new Error('replace 需要 pattern 和 replacement');
    const p = args.isRegex ? new RegExp(args.pattern, 'g') : args.pattern;
    return { content: [{ type: 'text', data: args.text.replaceAll(p as string & RegExp, args.replacement) }] };
  }
  if (args.op === 'unique') {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const line of args.text.split('\n')) {
      if (!seen.has(line)) { seen.add(line); out.push(line); }
    }
    return { content: [{ type: 'text', data: out.join('\n') }] };
  }
  if (args.op === 'sort') {
    const order = args.order ?? 'asc';
    const arr = args.text.split('\n');
    arr.sort();
    if (order === 'desc') arr.reverse();
    return { content: [{ type: 'text', data: arr.join('\n') }] };
  }
  throw new Error(`未知操作:${(args as { op: string }).op}`);
}
```

- [ ] **Step 4: 写 SKILL.md**

`packages/bas-skills/src/tools/text-processor/SKILL.md`:

```markdown
---
name: text-processor
description: 文本处理:大小写、字数统计、替换、去重、排序
version: 1.0.0
category: tools
tags:
  - text
  - string
---

# Text Processor

## 何时使用
用户需要对文本进行简单处理时。

## 支持的操作
| op | 参数 |
|----|------|
| case | text, target: `'upper' \| 'lower' \| 'title'` |
| count | text (返回 chars/words/lines) |
| replace | text, pattern, replacement, isRegex? |
| unique | text (按行去重,保序) |
| sort | text, order?: `'asc' \| 'desc'` |
```

- [ ] **Step 5: 运行测试**

```bash
pnpm --filter @bas/skills test tools/text-processor
```

Expected: 7 passed

- [ ] **Step 6: Commit**

```bash
git add packages/bas-skills/src/tools/text-processor
git commit -m "feat(skills): add text-processor skill (case/count/replace/unique/sort)"
```

---

## Task 6: form-validator

**Files:**
- Create: `packages/bas-skills/src/forms/form-validator/SKILL.md`
- Create: `packages/bas-skills/src/forms/form-validator/scripts/run.ts`
- Create: `packages/bas-skills/src/forms/form-validator/scripts/run.test.ts`

**Interfaces:**
- Consumes: 无
- Produces:
  - `run({ value: string, type: 'phone' | 'idcard' | 'email' | 'url' | 'amount' })` → `{ valid: boolean, reason?: string }`
  - `phone`:中国手机号(1[3-9]\d{9})
  - `idcard`:18 位,按 GB11643 算校验位
  - `email`:标准正则
  - `url`:用 `new URL()` 试构造
  - `amount`:数字/小数,最多 2 位小数

- [ ] **Step 1: 写失败的测试**

`packages/bas-skills/src/forms/form-validator/scripts/run.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { run } from './run';

describe('form-validator/run', () => {
  it('phone valid', async () => {
    const r = await run({ value: '13800138000', type: 'phone' });
    expect(r.content[0]?.data).toEqual({ valid: true });
  });

  it('phone invalid', async () => {
    const r = await run({ value: '12345', type: 'phone' });
    const d = r.content[0]?.data as { valid: boolean; reason: string };
    expect(d.valid).toBe(false);
    expect(d.reason).toBeTruthy();
  });

  it('idcard 校验位', async () => {
    // 一个合法的 GB11643 测试身份证
    const r = await run({ value: '11010519491231002X', type: 'idcard' });
    expect(r.content[0]?.data).toEqual({ valid: true });
  });

  it('idcard 校验位错', async () => {
    const r = await run({ value: '110105194912310021', type: 'idcard' });
    const d = r.content[0]?.data as { valid: boolean };
    expect(d.valid).toBe(false);
  });

  it('email', async () => {
    expect((await run({ value: 'a@b.com', type: 'email' })).content[0]?.data).toEqual({ valid: true });
    expect(((await run({ value: 'bad', type: 'email' })).content[0]?.data as any).valid).toBe(false);
  });

  it('url', async () => {
    expect((await run({ value: 'https://x.com', type: 'url' })).content[0]?.data).toEqual({ valid: true });
    expect(((await run({ value: 'not a url', type: 'url' })).content[0]?.data as any).valid).toBe(false);
  });

  it('amount', async () => {
    expect((await run({ value: '12.34', type: 'amount' })).content[0]?.data).toEqual({ valid: true });
    expect(((await run({ value: '1.234', type: 'amount' })).content[0]?.data as any).valid).toBe(false);
    expect(((await run({ value: 'abc', type: 'amount' })).content[0]?.data as any).valid).toBe(false);
  });
});
```

- [ ] **Step 2: 运行测试验证失败**

```bash
pnpm --filter @bas/skills test forms/form-validator
```

Expected: FAIL

- [ ] **Step 3: 实现 run.ts**

`packages/bas-skills/src/forms/form-validator/scripts/run.ts`:

```ts
export const inputSchema = {
  type: 'object',
  properties: {
    value: { type: 'string' },
    type: { type: 'string', enum: ['phone', 'idcard', 'email', 'url', 'amount'] },
  },
  required: ['value', 'type'],
} as const;

type McpOut = { content: { type: 'json'; data: { valid: boolean; reason?: string } }[] };

function ok(): { valid: true } { return { valid: true }; }
function bad(reason: string): { valid: false; reason: string } { return { valid: false, reason }; }

function validatePhone(v: string) {
  return /^1[3-9]\d{9}$/.test(v) ? ok() : bad('不是合法的中国手机号');
}

function validateIdcard(v: string) {
  if (!/^\d{17}[\dXx]$/.test(v)) return bad('身份证格式错误');
  const weights = [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2];
  const codes = ['1', '0', 'X', '9', '8', '7', '6', '5', '4', '3', '2'];
  let sum = 0;
  for (let i = 0; i < 17; i += 1) sum += Number(v[i]) * weights[i]!;
  const expect = codes[sum % 11]!;
  return v[17]!.toUpperCase() === expect ? ok() : bad('身份证校验位不匹配');
}

function validateEmail(v: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? ok() : bad('邮箱格式错误');
}

function validateUrl(v: string) {
  try { new URL(v); return ok(); } catch { return bad('URL 不合法'); }
}

function validateAmount(v: string) {
  return /^\d+(\.\d{1,2})?$/.test(v) ? ok() : bad('金额格式错误(最多 2 位小数)');
}

const HANDLERS = {
  phone: validatePhone,
  idcard: validateIdcard,
  email: validateEmail,
  url: validateUrl,
  amount: validateAmount,
} as const;

export async function run(args: {
  value: string;
  type: 'phone' | 'idcard' | 'email' | 'url' | 'amount';
}): Promise<McpOut> {
  const fn = HANDLERS[args.type];
  const result = fn(args.value);
  return { content: [{ type: 'json', data: result }] };
}
```

- [ ] **Step 4: 写 SKILL.md**

`packages/bas-skills/src/forms/form-validator/SKILL.md`:

```markdown
---
name: form-validator
description: 表单值校验:手机号、身份证、邮箱、URL、金额
version: 1.0.0
category: forms
tags:
  - form
  - validation
---

# Form Validator

## 何时使用
校验用户输入的单个字段格式时。

## 输入
- value (string, 必填):待校验值
- type (string, 必填):`'phone' | 'idcard' | 'email' | 'url' | 'amount'`

## 输出
- `{ valid: boolean, reason?: string }`

## 特殊说明
- idcard 会按 GB11643 算校验位,格式对但校验位错也会 reject
- amount 最多 2 位小数
```

- [ ] **Step 5: 运行测试**

```bash
pnpm --filter @bas/skills test forms/form-validator
```

Expected: 7 passed

- [ ] **Step 6: Commit**

```bash
git add packages/bas-skills/src/forms/form-validator
git commit -m "feat(skills): add form-validator skill (phone/idcard/email/url/amount)"
```

---

## Task 7: csv-parser

**Files:**
- Create: `packages/bas-skills/src/data/csv-parser/SKILL.md`
- Create: `packages/bas-skills/src/data/csv-parser/scripts/run.ts`
- Create: `packages/bas-skills/src/data/csv-parser/scripts/run.test.ts`

**Interfaces:**
- Consumes: 无
- Produces:
  - `run({ csvText: string, options?: { delimiter?: string, hasHeader?: boolean } })`
  - 输出:`{ type: 'json', data: { headers: string[], rows: Record<string, string>[] } }`
  - 支持逗号(默认)/自定义分隔符,双引号包裹,双引号转义(`""`)

- [ ] **Step 1: 写失败的测试**

`packages/bas-skills/src/data/csv-parser/scripts/run.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { run } from './run';

describe('csv-parser/run', () => {
  it('基本解析(带 header)', async () => {
    const csv = 'name,age\nJack,30\nMary,25';
    const r = await run({ csvText: csv });
    const d = r.content[0]?.data as { headers: string[]; rows: Record<string, string>[] };
    expect(d.headers).toEqual(['name', 'age']);
    expect(d.rows).toEqual([
      { name: 'Jack', age: '30' },
      { name: 'Mary', age: '25' },
    ]);
  });

  it('自定义分隔符', async () => {
    const csv = 'a;b\n1;2';
    const r = await run({ csvText: csv, options: { delimiter: ';' } });
    const d = r.content[0]?.data as { rows: Record<string, string>[] };
    expect(d.rows).toEqual([{ a: '1', b: '2' }]);
  });

  it('双引号包裹字段包含分隔符', async () => {
    const csv = 'name,note\n"Jack","hello, world"';
    const r = await run({ csvText: csv });
    const d = r.content[0]?.data as { rows: Record<string, string>[] };
    expect(d.rows[0]?.note).toBe('hello, world');
  });

  it('双引号转义', async () => {
    const csv = 'a\n"He said ""hi"""';
    const r = await run({ csvText: csv });
    const d = r.content[0]?.data as { rows: Record<string, string>[] };
    expect(d.rows[0]?.a).toBe('He said "hi"');
  });

  it('无 header 模式', async () => {
    const csv = '1,2\n3,4';
    const r = await run({ csvText: csv, options: { hasHeader: false } });
    const d = r.content[0]?.data as { headers: string[]; rows: Record<string, string>[] };
    expect(d.headers).toEqual(['col_1', 'col_2']);
    expect(d.rows[0]).toEqual({ col_1: '1', col_2: '2' });
  });
});
```

- [ ] **Step 2: 运行测试验证失败**

```bash
pnpm --filter @bas/skills test data/csv-parser
```

Expected: FAIL

- [ ] **Step 3: 实现 run.ts**

`packages/bas-skills/src/data/csv-parser/scripts/run.ts`:

```ts
export const inputSchema = {
  type: 'object',
  properties: {
    csvText: { type: 'string' },
    options: {
      type: 'object',
      properties: {
        delimiter: { type: 'string' },
        hasHeader: { type: 'boolean' },
      },
    },
  },
  required: ['csvText'],
} as const;

type McpOut = { content: { type: 'json'; data: unknown }[] };

interface CsvOptions {
  delimiter?: string;
  hasHeader?: boolean;
}

function parseRow(line: string, delim: string): string[] {
  const cells: string[] = [];
  let cur = '';
  let inQuotes = false;
  let i = 0;
  while (i < line.length) {
    const ch = line[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') { cur += '"'; i += 2; continue; }
        inQuotes = false;
        i += 1;
      } else {
        cur += ch; i += 1;
      }
    } else {
      if (ch === '"') { inQuotes = true; i += 1; }
      else if (ch === delim) { cells.push(cur); cur = ''; i += 1; }
      else { cur += ch; i += 1; }
    }
  }
  cells.push(cur);
  return cells;
}

export async function run(args: {
  csvText: string;
  options?: CsvOptions;
}): Promise<McpOut> {
  const delim = args.options?.delimiter ?? ',';
  const hasHeader = args.options?.hasHeader ?? true;
  const lines = args.csvText.replace(/\r\n/g, '\n').split('\n').filter((l) => l.length > 0);
  if (lines.length === 0) {
    return { content: [{ type: 'json', data: { headers: [], rows: [] } }] };
  }
  const firstCells = parseRow(lines[0]!, delim);
  const headers = hasHeader ? firstCells : firstCells.map((_, i) => `col_${i + 1}`);
  const bodyLines = hasHeader ? lines.slice(1) : lines;
  const rows: Record<string, string>[] = bodyLines.map((line) => {
    const cells = parseRow(line, delim);
    const row: Record<string, string> = {};
    headers.forEach((h, i) => { row[h] = cells[i] ?? ''; });
    return row;
  });
  return { content: [{ type: 'json', data: { headers, rows } }] };
}
```

- [ ] **Step 4: 写 SKILL.md**

`packages/bas-skills/src/data/csv-parser/SKILL.md`:

```markdown
---
name: csv-parser
description: CSV 解析,支持双引号包裹和自定义分隔符
version: 1.0.0
category: data
tags:
  - csv
  - parse
---

# CSV Parser

## 何时使用
用户提供 CSV 文本,需要转成结构化数据时。

## 输入
- csvText (string, 必填)
- options.delimiter (string, 可选,默认 `,`)
- options.hasHeader (boolean, 可选,默认 true)

## 输出
- `{ headers: string[], rows: { [col]: string }[] }`

## 支持
- 双引号包裹字段
- 双引号转义(`""` → `"`)
- 无 header 模式:自动生成 `col_1`、`col_2` 列名
```

- [ ] **Step 5: 运行测试**

```bash
pnpm --filter @bas/skills test data/csv-parser
```

Expected: 5 passed

- [ ] **Step 6: Commit**

```bash
git add packages/bas-skills/src/data/csv-parser
git commit -m "feat(skills): add csv-parser skill with quoted fields support"
```

---

## Task 8: data-aggregator

**Files:**
- Create: `packages/bas-skills/src/data/data-aggregator/SKILL.md`
- Create: `packages/bas-skills/src/data/data-aggregator/scripts/run.ts`
- Create: `packages/bas-skills/src/data/data-aggregator/scripts/run.test.ts`

**Interfaces:**
- Consumes: 无
- Produces:
  - `run({ data: Record<string, unknown>[], groupBy: string, aggregations: { field: string; op: 'sum'|'avg'|'count'|'min'|'max' }[] })`
  - 输出:`{ type: 'json', data: { [groupValue: string]: { [aggKey: string]: number } } }`
  - aggKey 命名规则:`<op>_<field>`,如 `sum_amount`

- [ ] **Step 1: 写失败的测试**

`packages/bas-skills/src/data/data-aggregator/scripts/run.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { run } from './run';

const data = [
  { region: 'north', amount: 100 },
  { region: 'north', amount: 200 },
  { region: 'south', amount: 50 },
];

describe('data-aggregator/run', () => {
  it('sum by region', async () => {
    const r = await run({
      data,
      groupBy: 'region',
      aggregations: [{ field: 'amount', op: 'sum' }],
    });
    expect(r.content[0]?.data).toEqual({
      north: { sum_amount: 300 },
      south: { sum_amount: 50 },
    });
  });

  it('多种 op', async () => {
    const r = await run({
      data,
      groupBy: 'region',
      aggregations: [
        { field: 'amount', op: 'count' },
        { field: 'amount', op: 'avg' },
        { field: 'amount', op: 'min' },
        { field: 'amount', op: 'max' },
      ],
    });
    expect(r.content[0]?.data).toEqual({
      north: { count_amount: 2, avg_amount: 150, min_amount: 100, max_amount: 200 },
      south: { count_amount: 1, avg_amount: 50, min_amount: 50, max_amount: 50 },
    });
  });

  it('空 data 返回空对象', async () => {
    const r = await run({ data: [], groupBy: 'x', aggregations: [] });
    expect(r.content[0]?.data).toEqual({});
  });
});
```

- [ ] **Step 2: 运行测试验证失败**

```bash
pnpm --filter @bas/skills test data/data-aggregator
```

Expected: FAIL

- [ ] **Step 3: 实现 run.ts**

`packages/bas-skills/src/data/data-aggregator/scripts/run.ts`:

```ts
export const inputSchema = {
  type: 'object',
  properties: {
    data: { type: 'array' },
    groupBy: { type: 'string' },
    aggregations: { type: 'array' },
  },
  required: ['data', 'groupBy', 'aggregations'],
} as const;

type Op = 'sum' | 'avg' | 'count' | 'min' | 'max';

interface Agg {
  field: string;
  op: Op;
}

function reduceOp(op: Op, values: number[]): number {
  if (op === 'count') return values.length;
  if (values.length === 0) return 0;
  if (op === 'sum') return values.reduce((a, b) => a + b, 0);
  if (op === 'avg') return values.reduce((a, b) => a + b, 0) / values.length;
  if (op === 'min') return Math.min(...values);
  if (op === 'max') return Math.max(...values);
  throw new Error(`未知 op: ${op}`);
}

export async function run(args: {
  data: Record<string, unknown>[];
  groupBy: string;
  aggregations: Agg[];
}): Promise<{ content: { type: 'json'; data: Record<string, Record<string, number>> }[] }> {
  const groups = new Map<string, Record<string, unknown>[]>();
  for (const row of args.data) {
    const key = String(row[args.groupBy]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(row);
  }
  const out: Record<string, Record<string, number>> = {};
  for (const [key, rows] of groups) {
    out[key] = {};
    for (const agg of args.aggregations) {
      const values = rows
        .map((r) => Number(r[agg.field]))
        .filter((n) => Number.isFinite(n));
      out[key]![`${agg.op}_${agg.field}`] = reduceOp(agg.op, values);
    }
  }
  return { content: [{ type: 'json', data: out }] };
}
```

- [ ] **Step 4: 写 SKILL.md**

`packages/bas-skills/src/data/data-aggregator/SKILL.md`:

```markdown
---
name: data-aggregator
description: 数据分组汇总:sum/avg/count/min/max
version: 1.0.0
category: data
tags:
  - data
  - aggregation
---

# Data Aggregator

## 何时使用
用户提供一组结构化数据,需要按字段分组并对指标求和/求均等时。

## 输入
- data (array, 必填):对象数组
- groupBy (string, 必填):分组字段
- aggregations (array, 必填):`[{ field, op }]`,op ∈ `'sum'|'avg'|'count'|'min'|'max'`

## 输出
- 对象,key 是分组值,value 是 `{ <op>_<field>: number }`
```

- [ ] **Step 5: 运行测试**

```bash
pnpm --filter @bas/skills test data/data-aggregator
```

Expected: 3 passed

- [ ] **Step 6: Commit**

```bash
git add packages/bas-skills/src/data/data-aggregator
git commit -m "feat(skills): add data-aggregator skill (groupBy + 5 aggregate ops)"
```

---

## Task 9: form-filler ⭐ 架构压测

这是 V1 里唯一有副作用的 skill,同时验证 Worker↔主线程 bridge 和"人类在环"授权 pattern。

**Files:**
- Create: `packages/bas-skills/src/dom-bridge/bridge.ts`
- Create: `packages/bas-skills/src/dom-bridge/bridge.test.ts`
- Create: `packages/bas-skills/src/dom-bridge/worker-proxy.ts`
- Create: `packages/bas-skills/src/dom-bridge/consent-dialog.ts`
- Create: `packages/bas-skills/src/forms/form-filler/SKILL.md`
- Create: `packages/bas-skills/src/forms/form-filler/scripts/run.ts`
- Create: `packages/bas-skills/src/forms/form-filler/scripts/run.test.ts`

**Interfaces:**
- Consumes: 无(独立于 core;Worker 与主线程通信借用 postMessage,主 skill 也能被 core 加载执行)
- Produces:
  - `class DomBridge` — 主线程侧
    - `constructor(config?: { consent?: ConsentProvider })`
    - `attach(worker: Worker): void` — 监听 Worker postMessage 的 `dom-op` 请求
    - `detach(): void`
  - `interface ConsentProvider`
    - `request(op: DomOp): Promise<boolean>`
  - `class DefaultConsentDialog implements ConsentProvider` — 用原生 `<dialog>` 实现最小版
  - **Worker 侧 API**(worker-proxy.ts):
    - `async function requestDomOp(op: DomOp): Promise<DomOpResult>` —— skill 脚本里调,内部发消息给主线程
  - **消息协议**(主 ↔ Worker):
    - Worker → 主:`{ id, kind: 'dom-op', op: DomOp }`
    - 主 → Worker:`{ id, kind: 'dom-op-result', result: DomOpResult }`
  - `type DomOp = { type: 'setInputValue'; selector: string; value: string } | { type: 'click'; selector: string }`
  - `type DomOpResult = { ok: true } | { ok: false; error: string; reason?: 'denied' | 'not-found' | 'error' }`

**注**:worker-proxy.ts 不能直接测(它跑在 Worker 里),测试只覆盖 bridge.ts 的主线程侧逻辑。form-filler 的 run.test.ts 通过 mock `requestDomOp` 测试业务逻辑。

- [ ] **Step 1: 写 bridge.ts 的失败测试**

`packages/bas-skills/src/dom-bridge/bridge.test.ts`:

```ts
import { describe, it, expect, vi } from 'vitest';
import { DomBridge, type ConsentProvider } from './bridge';

class FakeWorker {
  onmessage: ((e: MessageEvent) => void) | null = null;
  posted: any[] = [];
  postMessage(msg: any) { this.posted.push(msg); }
  addEventListener(type: string, l: (e: MessageEvent) => void) {
    if (type === 'message') this.onmessage = l;
  }
  removeEventListener() {}
  fireFromWorker(data: any) { this.onmessage?.(new MessageEvent('message', { data })); }
}

const alwaysAllow: ConsentProvider = { request: async () => true };
const alwaysDeny: ConsentProvider = { request: async () => false };

describe('DomBridge', () => {
  it('setInputValue:同意 → 找到元素并写值', async () => {
    document.body.innerHTML = '<input id="x" />';
    const bridge = new DomBridge({ consent: alwaysAllow });
    const worker = new FakeWorker();
    bridge.attach(worker as any);
    worker.fireFromWorker({
      id: '1',
      kind: 'dom-op',
      op: { type: 'setInputValue', selector: '#x', value: 'hello' },
    });
    await new Promise((r) => setTimeout(r, 0));
    expect((document.getElementById('x') as HTMLInputElement).value).toBe('hello');
    const posted = worker.posted[0];
    expect(posted.id).toBe('1');
    expect(posted.result.ok).toBe(true);
  });

  it('用户拒绝 → reason=denied', async () => {
    document.body.innerHTML = '<input id="x" />';
    const bridge = new DomBridge({ consent: alwaysDeny });
    const worker = new FakeWorker();
    bridge.attach(worker as any);
    worker.fireFromWorker({
      id: '2',
      kind: 'dom-op',
      op: { type: 'setInputValue', selector: '#x', value: 'nope' },
    });
    await new Promise((r) => setTimeout(r, 0));
    expect((document.getElementById('x') as HTMLInputElement).value).toBe('');
    expect(worker.posted[0].result).toEqual({ ok: false, error: '用户拒绝授权', reason: 'denied' });
  });

  it('元素不存在 → reason=not-found', async () => {
    document.body.innerHTML = '';
    const bridge = new DomBridge({ consent: alwaysAllow });
    const worker = new FakeWorker();
    bridge.attach(worker as any);
    worker.fireFromWorker({
      id: '3',
      kind: 'dom-op',
      op: { type: 'setInputValue', selector: '#missing', value: 'x' },
    });
    await new Promise((r) => setTimeout(r, 0));
    expect(worker.posted[0].result.reason).toBe('not-found');
  });

  it('click 触发 click 事件', async () => {
    document.body.innerHTML = '<button id="b">c</button>';
    const spy = vi.fn();
    document.getElementById('b')!.addEventListener('click', spy);
    const bridge = new DomBridge({ consent: alwaysAllow });
    const worker = new FakeWorker();
    bridge.attach(worker as any);
    worker.fireFromWorker({
      id: '4',
      kind: 'dom-op',
      op: { type: 'click', selector: '#b' },
    });
    await new Promise((r) => setTimeout(r, 0));
    expect(spy).toHaveBeenCalled();
    expect(worker.posted[0].result.ok).toBe(true);
  });
});
```

- [ ] **Step 2: 运行测试验证失败**

```bash
pnpm --filter @bas/skills test dom-bridge/bridge
```

Expected: FAIL

- [ ] **Step 3: 实现 bridge.ts**

`packages/bas-skills/src/dom-bridge/bridge.ts`:

```ts
export type DomOp =
  | { type: 'setInputValue'; selector: string; value: string }
  | { type: 'click'; selector: string };

export type DomOpResult =
  | { ok: true }
  | { ok: false; error: string; reason?: 'denied' | 'not-found' | 'error' };

export interface ConsentProvider {
  request(op: DomOp): Promise<boolean>;
}

interface InMessage {
  id: string;
  kind: 'dom-op';
  op: DomOp;
}

function executeOp(op: DomOp): DomOpResult {
  const el = document.querySelector(op.selector);
  if (!el) return { ok: false, error: `未找到元素:${op.selector}`, reason: 'not-found' };
  try {
    if (op.type === 'setInputValue') {
      (el as HTMLInputElement).value = op.value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    } else {
      (el as HTMLElement).click();
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message, reason: 'error' };
  }
}

export class DomBridge {
  private worker: Worker | null = null;
  private readonly consent: ConsentProvider;

  constructor(config?: { consent?: ConsentProvider }) {
    this.consent = config?.consent ?? { request: async () => true };
  }

  attach(worker: Worker): void {
    this.worker = worker;
    worker.addEventListener('message', this.onMessage);
  }

  detach(): void {
    if (this.worker) {
      this.worker.removeEventListener('message', this.onMessage);
      this.worker = null;
    }
  }

  private readonly onMessage = (e: MessageEvent<InMessage>): void => {
    const msg = e.data;
    if (msg?.kind !== 'dom-op') return;
    void (async () => {
      const allowed = await this.consent.request(msg.op);
      if (!allowed) {
        this.worker?.postMessage({
          id: msg.id,
          kind: 'dom-op-result',
          result: { ok: false, error: '用户拒绝授权', reason: 'denied' },
        });
        return;
      }
      const result = executeOp(msg.op);
      this.worker?.postMessage({ id: msg.id, kind: 'dom-op-result', result });
    })();
  };
}
```

- [ ] **Step 4: 运行测试验证通过**

```bash
pnpm --filter @bas/skills test dom-bridge/bridge
```

Expected: 4 passed

- [ ] **Step 5: 实现 consent-dialog.ts(默认原生弹窗)**

`packages/bas-skills/src/dom-bridge/consent-dialog.ts`:

```ts
import type { ConsentProvider, DomOp } from './bridge.js';

function describeOp(op: DomOp): string {
  if (op.type === 'setInputValue') return `写入表单字段 "${op.selector}":${op.value}`;
  if (op.type === 'click') return `点击元素 "${op.selector}"`;
  return String(op);
}

export class DefaultConsentDialog implements ConsentProvider {
  async request(op: DomOp): Promise<boolean> {
    const dialog = document.createElement('dialog');
    dialog.innerHTML = `
      <p>AI 请求执行以下操作,是否允许?</p>
      <pre>${describeOp(op)}</pre>
      <form method="dialog" style="display:flex;gap:8px;justify-content:flex-end">
        <button value="deny">拒绝</button>
        <button value="allow" autofocus>允许</button>
      </form>
    `;
    document.body.appendChild(dialog);
    dialog.showModal();
    return await new Promise<boolean>((resolve) => {
      dialog.addEventListener('close', () => {
        const allowed = dialog.returnValue === 'allow';
        dialog.remove();
        resolve(allowed);
      });
    });
  }
}
```

- [ ] **Step 6: 实现 worker-proxy.ts**

`packages/bas-skills/src/dom-bridge/worker-proxy.ts`:

```ts
import type { DomOp, DomOpResult } from './bridge.js';

let counter = 0;
const pending = new Map<string, (r: DomOpResult) => void>();

interface OutMessage {
  id: string;
  kind: 'dom-op-result';
  result: DomOpResult;
}

self.addEventListener('message', (e: MessageEvent<OutMessage>) => {
  const msg = e.data;
  if (msg?.kind !== 'dom-op-result') return;
  const resolve = pending.get(msg.id);
  if (resolve) {
    pending.delete(msg.id);
    resolve(msg.result);
  }
});

export async function requestDomOp(op: DomOp): Promise<DomOpResult> {
  counter += 1;
  const id = `op-${counter}`;
  return await new Promise<DomOpResult>((resolve) => {
    pending.set(id, resolve);
    (self as unknown as Worker).postMessage({ id, kind: 'dom-op', op });
  });
}
```

- [ ] **Step 7: 写 form-filler 的失败测试**

form-filler 的 run 依赖 `requestDomOp`。测试里用 `vi.mock` 替换。

`packages/bas-skills/src/forms/form-filler/scripts/run.test.ts`:

```ts
import { describe, it, expect, vi } from 'vitest';

vi.mock('../../../dom-bridge/worker-proxy', () => ({
  requestDomOp: vi.fn(),
}));

import { run } from './run';
import { requestDomOp } from '../../../dom-bridge/worker-proxy';

describe('form-filler/run', () => {
  it('按 fieldMap 逐个 setInputValue,全部成功', async () => {
    (requestDomOp as any).mockResolvedValue({ ok: true });
    const r = await run({
      fieldMap: {
        '#name': 'Jack',
        '#age': '30',
      },
    });
    expect(requestDomOp).toHaveBeenCalledTimes(2);
    const d = r.content[0]?.data as { filled: string[]; failed: string[] };
    expect(d.filled).toEqual(['#name', '#age']);
    expect(d.failed).toEqual([]);
  });

  it('被拒绝时记录 failed', async () => {
    (requestDomOp as any).mockResolvedValueOnce({ ok: false, error: '用户拒绝授权', reason: 'denied' });
    (requestDomOp as any).mockResolvedValueOnce({ ok: true });
    const r = await run({
      fieldMap: { '#a': '1', '#b': '2' },
    });
    const d = r.content[0]?.data as { filled: string[]; failed: string[] };
    expect(d.filled).toEqual(['#b']);
    expect(d.failed).toEqual(['#a']);
  });
});
```

- [ ] **Step 8: 运行测试验证失败**

```bash
pnpm --filter @bas/skills test forms/form-filler
```

Expected: FAIL

- [ ] **Step 9: 实现 form-filler 的 run.ts**

`packages/bas-skills/src/forms/form-filler/scripts/run.ts`:

```ts
import { requestDomOp } from '../../../dom-bridge/worker-proxy.js';

export const inputSchema = {
  type: 'object',
  properties: {
    fieldMap: {
      type: 'object',
      description: 'CSS selector → 要填入的值',
    },
  },
  required: ['fieldMap'],
} as const;

type McpOut = { content: { type: 'json'; data: unknown }[] };

export async function run(args: {
  fieldMap: Record<string, string>;
}): Promise<McpOut> {
  const filled: string[] = [];
  const failed: string[] = [];
  for (const [selector, value] of Object.entries(args.fieldMap)) {
    const result = await requestDomOp({ type: 'setInputValue', selector, value });
    if (result.ok) filled.push(selector);
    else failed.push(selector);
  }
  return { content: [{ type: 'json', data: { filled, failed } }] };
}
```

- [ ] **Step 10: 写 SKILL.md**

`packages/bas-skills/src/forms/form-filler/SKILL.md`:

```markdown
---
name: form-filler
description: 智能填写页面表单字段(需要用户授权)
version: 1.0.0
category: forms
tags:
  - form
  - dom
  - human-in-the-loop
---

# Form Filler

## 何时使用
用户希望 AI 帮忙填写页面上的表单字段。

## 输入
- fieldMap (object, 必填):`{ [cssSelector]: string }`,例如 `{ '#name': 'Jack', '#age': '30' }`

## 输出
- `{ filled: string[], failed: string[] }`

## 安全说明
- 每次填写字段都会通过 DomBridge 弹出授权确认框(除非宿主注入自定义 ConsentProvider)
- 被用户拒绝的操作记为 failed,不会强制执行
- 本 skill 不读取现有 DOM,只写入,避免隐私泄漏
```

- [ ] **Step 11: 运行测试验证通过**

```bash
pnpm --filter @bas/skills test forms/form-filler
```

Expected: 2 passed

- [ ] **Step 12: 全 skill 包测试**

```bash
pnpm --filter @bas/skills test
```

Expected: 全部通过

- [ ] **Step 13: Commit**

```bash
git add packages/bas-skills/src/dom-bridge packages/bas-skills/src/forms/form-filler
git commit -m "feat(skills): add form-filler skill with DOM bridge and consent dialog"
```

---

## Task 10: 集成测试(端到端跑通 8 个 skill)

**Files:**
- Create: `packages/bas-skills/src/__integration__/e2e.test.ts`

**Interfaces:**
- Consumes: `@bas/core`(WebSkillRuntime、MemoryAdapter、MockLlmAdapter);Plan 1 T14 里的 StubSandbox 模式
- Produces: 一个跑通所有 8 个 skill 的端到端测试

- [ ] **Step 1: 写测试**

`packages/bas-skills/src/__integration__/e2e.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { WebSkillRuntime, MemoryAdapter, MockLlmAdapter } from '@bas/core';
import type { McpContent } from '@bas/core';

// 手工把 8 个 skill 的 SKILL.md + run.ts 内联进 MemoryAdapter
// 之所以不 import 真实文件:是为了让 skill 源码走 sandbox load 路径,验证渐进披露真实链路
import calcRun from '../tools/calculator/scripts/run?raw';
import dtRun from '../tools/datetime/scripts/run?raw';
import jsonRun from '../tools/json-tools/scripts/run?raw';
import textRun from '../tools/text-processor/scripts/run?raw';
import csvRun from '../data/csv-parser/scripts/run?raw';
import aggRun from '../data/data-aggregator/scripts/run?raw';
import validatorRun from '../forms/form-validator/scripts/run?raw';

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

async function makeRuntime(rules: any[]) {
  const md = (name: string, category = 'tools') => `---
name: ${name}
description: ${name}
version: 1.0.0
category: ${category}
---
body
`;
  const storage = MemoryAdapter.seed({
    'skills/tools/calculator/SKILL.md': md('calculator', 'tools'),
    'skills/tools/calculator/scripts/run.ts': calcRun,
    'skills/tools/datetime/SKILL.md': md('datetime', 'tools'),
    'skills/tools/datetime/scripts/run.ts': dtRun,
    'skills/tools/json-tools/SKILL.md': md('json-tools', 'tools'),
    'skills/tools/json-tools/scripts/run.ts': jsonRun,
    'skills/tools/text-processor/SKILL.md': md('text-processor', 'tools'),
    'skills/tools/text-processor/scripts/run.ts': textRun,
    'skills/data/csv-parser/SKILL.md': md('csv-parser', 'data'),
    'skills/data/csv-parser/scripts/run.ts': csvRun,
    'skills/data/data-aggregator/SKILL.md': md('data-aggregator', 'data'),
    'skills/data/data-aggregator/scripts/run.ts': aggRun,
    'skills/forms/form-validator/SKILL.md': md('form-validator', 'forms'),
    'skills/forms/form-validator/scripts/run.ts': validatorRun,
  });
  const rt = new WebSkillRuntime({
    llm: new MockLlmAdapter(rules),
    storage,
    sandboxHost: new StubSandbox() as any,
  });
  await rt.discover('skills');
  return rt;
}

describe('E2E: 8 skills via WebSkillRuntime (excl. form-filler)', () => {
  it('calculator', async () => {
    const rt = await makeRuntime([
      { keyword: '算', skillName: 'calculator', args: { expression: '(12+8)*3' } },
    ]);
    const r = await rt.run('帮我算一下');
    expect(r.status).toBe('completed');
    expect(r.result.content[0]).toEqual({ type: 'text', data: '计算结果:60' });
  });

  it('datetime', async () => {
    const rt = await makeRuntime([
      { keyword: '格式化', skillName: 'datetime', args: {
        op: 'format', date: '2026-07-17T10:00:00Z', pattern: 'YYYY-MM-DD',
      } },
    ]);
    const r = await rt.run('帮我格式化日期');
    expect(r.result.content[0]?.data).toBe('2026-07-17');
  });

  it('json-tools', async () => {
    const rt = await makeRuntime([
      { keyword: 'json', skillName: 'json-tools', args: {
        op: 'format', json: '{"a":1}', indent: 2,
      } },
    ]);
    const r = await rt.run('帮我格式化 json');
    expect((r.result.content[0]?.data as string)).toContain('"a": 1');
  });

  it('text-processor', async () => {
    const rt = await makeRuntime([
      { keyword: '大写', skillName: 'text-processor', args: {
        op: 'case', text: 'hello', target: 'upper',
      } },
    ]);
    const r = await rt.run('大写化');
    expect(r.result.content[0]?.data).toBe('HELLO');
  });

  it('csv-parser', async () => {
    const rt = await makeRuntime([
      { keyword: 'csv', skillName: 'csv-parser', args: { csvText: 'a,b\n1,2' } },
    ]);
    const r = await rt.run('解析 csv');
    expect((r.result.content[0]?.data as any).rows[0]).toEqual({ a: '1', b: '2' });
  });

  it('data-aggregator', async () => {
    const rt = await makeRuntime([
      { keyword: '汇总', skillName: 'data-aggregator', args: {
        data: [{ x: 1 }, { x: 2 }],
        groupBy: 'x',
        aggregations: [{ field: 'x', op: 'count' }],
      } },
    ]);
    const r = await rt.run('帮我汇总');
    expect((r.result.content[0]?.data as any)['1']).toEqual({ count_x: 1 });
  });

  it('form-validator', async () => {
    const rt = await makeRuntime([
      { keyword: '校验', skillName: 'form-validator', args: {
        value: '13800138000', type: 'phone',
      } },
    ]);
    const r = await rt.run('校验手机');
    expect(r.result.content[0]?.data).toEqual({ valid: true });
  });
});
```

**注**:`?raw` 是 Vite/Vitest 的 raw import 后缀,把文件当纯文本导入。需要在 `vitest.config.ts` 里保证支持(V1 默认支持)。form-filler 因为依赖 Worker↔主线程 bridge 的真实 postMessage,不进 E2E 用例,单独在 T9 已通过 unit test 覆盖。

- [ ] **Step 2: 运行 E2E 测试**

```bash
pnpm --filter @bas/skills test __integration__/e2e
```

Expected: 7 passed

- [ ] **Step 3: Commit**

```bash
git add packages/bas-skills/src/__integration__
git commit -m "test(skills): add e2e integration tests for 7 skills via WebSkillRuntime"
```

---

## Task 11: index.ts 聚合导出 + seedSkills 帮助函数

**Files:**
- Modify: `packages/bas-skills/src/index.ts`
- Test: `packages/bas-skills/src/index.test.ts`

**Interfaces:**
- Consumes: 每个 skill 的 SKILL.md 和 run.ts 源码文本、`StorageAdapter` from `@bas/core`
- Produces:
  - `OFFICIAL_SKILLS: readonly SkillSource[]` — 8 个 skill 的静态清单
  - `interface SkillSource { name: string; category: 'tools'|'data'|'forms'; skillMd: string; scripts: { filename: string; source: string }[] }`
  - `async function seedSkills(storage: StorageAdapter, rootDir?: string): Promise<void>` — 一行代码把 8 个 skill 灌入任意 StorageAdapter

- [ ] **Step 1: 写失败的测试**

`packages/bas-skills/src/index.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { MemoryAdapter } from '@bas/core';
import { OFFICIAL_SKILLS, seedSkills } from './index';

describe('@bas/skills index', () => {
  it('OFFICIAL_SKILLS 列出 8 个 skill', () => {
    const names = OFFICIAL_SKILLS.map((s) => s.name).sort();
    expect(names).toEqual([
      'calculator',
      'csv-parser',
      'data-aggregator',
      'datetime',
      'form-filler',
      'form-validator',
      'json-tools',
      'text-processor',
    ]);
  });

  it('seedSkills 把 skill 灌入 storage(默认 rootDir=skills)', async () => {
    const s = new MemoryAdapter();
    await seedSkills(s);
    expect(await s.exists('skills/tools/calculator/SKILL.md')).toBe(true);
    expect(await s.exists('skills/tools/calculator/scripts/run.ts')).toBe(true);
    expect(await s.exists('skills/forms/form-filler/SKILL.md')).toBe(true);
  });

  it('自定义 rootDir', async () => {
    const s = new MemoryAdapter();
    await seedSkills(s, 'my-skills');
    expect(await s.exists('my-skills/tools/calculator/SKILL.md')).toBe(true);
  });
});
```

- [ ] **Step 2: 运行测试验证失败**

```bash
pnpm --filter @bas/skills test index
```

Expected: FAIL

- [ ] **Step 3: 实现 index.ts**

`packages/bas-skills/src/index.ts`:

```ts
import type { StorageAdapter } from '@bas/core';

import calculatorMd from './tools/calculator/SKILL.md?raw';
import calculatorRun from './tools/calculator/scripts/run.ts?raw';
import datetimeMd from './tools/datetime/SKILL.md?raw';
import datetimeRun from './tools/datetime/scripts/run.ts?raw';
import jsonMd from './tools/json-tools/SKILL.md?raw';
import jsonRun from './tools/json-tools/scripts/run.ts?raw';
import textMd from './tools/text-processor/SKILL.md?raw';
import textRun from './tools/text-processor/scripts/run.ts?raw';
import csvMd from './data/csv-parser/SKILL.md?raw';
import csvRun from './data/csv-parser/scripts/run.ts?raw';
import aggMd from './data/data-aggregator/SKILL.md?raw';
import aggRun from './data/data-aggregator/scripts/run.ts?raw';
import validatorMd from './forms/form-validator/SKILL.md?raw';
import validatorRun from './forms/form-validator/scripts/run.ts?raw';
import fillerMd from './forms/form-filler/SKILL.md?raw';
import fillerRun from './forms/form-filler/scripts/run.ts?raw';

export const SKILLS_VERSION = '0.0.1';

export type SkillCategory = 'tools' | 'data' | 'forms';

export interface SkillSource {
  readonly name: string;
  readonly category: SkillCategory;
  readonly skillMd: string;
  readonly scripts: readonly { readonly filename: string; readonly source: string }[];
}

export const OFFICIAL_SKILLS: readonly SkillSource[] = [
  { name: 'calculator', category: 'tools', skillMd: calculatorMd, scripts: [{ filename: 'run.ts', source: calculatorRun }] },
  { name: 'datetime', category: 'tools', skillMd: datetimeMd, scripts: [{ filename: 'run.ts', source: datetimeRun }] },
  { name: 'json-tools', category: 'tools', skillMd: jsonMd, scripts: [{ filename: 'run.ts', source: jsonRun }] },
  { name: 'text-processor', category: 'tools', skillMd: textMd, scripts: [{ filename: 'run.ts', source: textRun }] },
  { name: 'csv-parser', category: 'data', skillMd: csvMd, scripts: [{ filename: 'run.ts', source: csvRun }] },
  { name: 'data-aggregator', category: 'data', skillMd: aggMd, scripts: [{ filename: 'run.ts', source: aggRun }] },
  { name: 'form-validator', category: 'forms', skillMd: validatorMd, scripts: [{ filename: 'run.ts', source: validatorRun }] },
  { name: 'form-filler', category: 'forms', skillMd: fillerMd, scripts: [{ filename: 'run.ts', source: fillerRun }] },
];

export async function seedSkills(
  storage: StorageAdapter,
  rootDir = 'skills',
): Promise<void> {
  for (const s of OFFICIAL_SKILLS) {
    const base = `${rootDir}/${s.category}/${s.name}`;
    await storage.writeText(`${base}/SKILL.md`, s.skillMd);
    for (const script of s.scripts) {
      await storage.writeText(`${base}/scripts/${script.filename}`, script.source);
    }
  }
}

export { DomBridge, DefaultConsentDialog, type ConsentProvider, type DomOp, type DomOpResult } from './dom-bridge/bridge.js';
```

**注**:worker-proxy.ts 不在 index.ts 里 export,因为它只能在 Worker 内 import;宿主(主线程)只用 DomBridge。

- [ ] **Step 4: 运行所有测试**

```bash
pnpm --filter @bas/skills test
```

Expected: 全部通过

- [ ] **Step 5: 运行 build**

```bash
pnpm --filter @bas/skills build
```

Expected: `dist/index.js` 生成,包含所有 skill 源码字符串

- [ ] **Step 6: 运行 typecheck**

```bash
pnpm --filter @bas/skills typecheck
```

Expected: 无错误

- [ ] **Step 7: Commit**

```bash
git add packages/bas-skills/src/index.ts packages/bas-skills/src/index.test.ts
git commit -m "feat(skills): expose OFFICIAL_SKILLS list and seedSkills helper"
```

---

## 完成标准

Plan 2 完成时应满足:

- [ ] 8 个 skill 目录齐全,每个都有 `SKILL.md + scripts/run.ts + scripts/run.test.ts`
- [ ] DOM Bridge 三件套(bridge.ts / consent-dialog.ts / worker-proxy.ts)完成
- [ ] `pnpm --filter @bas/skills test` 全部通过(约 50 个 test)
- [ ] E2E 集成测试:7 个 skill(除 form-filler)通过 `WebSkillRuntime` 端到端跑通
- [ ] `pnpm --filter @bas/skills build` 无错误
- [ ] `pnpm --filter @bas/skills typecheck` 无错误
- [ ] `seedSkills(storage)` 可一行代码把 8 个 skill 装入 OPFS/Memory

---

## 下一步

Plan 2 完成后:
- **Plan 3**:`@bas/react` 适配包(4 hooks + 3 组件)+ react-basic / react-full 两个 demo
