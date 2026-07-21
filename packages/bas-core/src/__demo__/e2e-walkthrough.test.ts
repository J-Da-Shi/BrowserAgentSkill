/**
 * 🎬 端到端演示测试:让你亲眼看看 12 块拼图怎么协作。
 *
 * 这个文件不是给 core 用的正式代码,它只是把之前 T4-T12 所有模块
 * 手工串起来跑一遍,并用 console.log 打印每一步在做什么。
 *
 * 场景:
 *   用户输入「帮我算 (12+8)*3」
 *   期望输出:「计算结果:60」
 *
 * 运行方式:
 *   pnpm --filter @bas/core test __demo__/e2e
 */
import { describe, it, expect } from 'vitest';
import { MemoryAdapter } from '../storage/memory-adapter';
import { MockLlmAdapter } from '../llm/adapter';
import { TypedEmitter } from '../events/emitter';
import { discoverSkills, readSkillDocument } from '../runtime/discover';
import type { McpContent } from '../types/index';

// ─────────────────────────────────────────────────────────────
// 准备工作 1:一个假的 calculator skill(在内存里造两个文件)
// ─────────────────────────────────────────────────────────────

const CALCULATOR_SKILL_MD = `---
name: calculator
description: 数学表达式计算,支持四则运算、括号、小数
version: 1.0.0
category: tools
---

# Calculator

用户请求算数时使用。输入 expression 字符串,返回文本形式的结果。
`;

const CALCULATOR_RUN_SOURCE = `
export async function run({ expression }) {
  const value = new Function('return (' + expression + ')')();
  return {
    content: [{ type: 'text', data: '计算结果:' + value }]
  };
}
`;

// ─────────────────────────────────────────────────────────────
// 准备工作 2:一个假的 Sandbox(不真的开 Worker,直接用 Function
// 把脚本源码执行掉。行为跟真 SandboxHost 完全一致,只是省了 Worker)
// ─────────────────────────────────────────────────────────────

/**
 * StubSandbox —— 主线程"假沙箱",接口和真 SandboxHost 一致,
 * 但内部用 new Function 直接执行,方便在 happy-dom 里做端到端演示。
 *
 * 生产环境跑的是真 Worker 版本(T8+T9),隔离级别不一样,但**上游代码
 * 完全不需要改**。这就是"接口分层"的价值。
 */
class StubSandbox {
  private script: { run?: (a: Record<string, unknown>) => Promise<{ content: McpContent[] }> } = {};

  async load(_id: string, source: string) {
    // 把 `export async function run` 改成 `exports.run = async function`
    // 这样就能用 Function 构造器把它执行掉,不需要真的 import
    const mod = new Function(`
      const exports = {};
      ${source.replace(/export async function run/, 'exports.run = async function')}
      return exports;
    `)();
    this.script = mod;
  }

  async execute(_id: string, args: Record<string, unknown>): Promise<{ content: McpContent[] }> {
    return await this.script.run!(args);
  }
}

// ─────────────────────────────────────────────────────────────
// 主戏:手工串起来跑一遍,每步打印
// ─────────────────────────────────────────────────────────────

describe('🎬 端到端演示:输入一句话 → 拿到结果', () => {
  it('帮我算 (12+8)*3', async () => {
    console.log('\n' + '='.repeat(60));
    console.log('🎬 演示开始');
    console.log('='.repeat(60));

    // 步骤 0:搭场景 —— 把 calculator skill 存进内存文件系统
    const storage = MemoryAdapter.seed({
      'skills/tools/calculator/SKILL.md': CALCULATOR_SKILL_MD,
      'skills/tools/calculator/scripts/run.ts': CALCULATOR_RUN_SOURCE,
    });
    console.log('\n📁 storage 里已放好文件:');
    console.log('   - skills/tools/calculator/SKILL.md');
    console.log('   - skills/tools/calculator/scripts/run.ts');

    // 造一个假 LLM:看到"算"字就选 calculator,并直接给参数
    const llm = new MockLlmAdapter([
      { keyword: '算', skillName: 'calculator', args: { expression: '(12+8)*3' } },
    ]);
    console.log('\n🧠 MockLlm 规则:遇到"算" → calculator, expression=(12+8)*3');

    // 事件总线:UI 想知道每步进展的话就订阅
    // 用 type 而不是 interface,因为 TypedEmitter 泛型约束需要索引签名
    type Events = {
      routing: { userMessage: string };
      selected: { skillName: string };
      completed: { result: unknown };
    };
    const bus = new TypedEmitter<Events>();
    bus.on('routing', () => console.log('   [事件] 🔍 分析中...'));
    bus.on('selected', (p) => console.log(`   [事件] ✅ 选中 skill = ${p.skillName}`));
    bus.on('completed', () => console.log('   [事件] 🎉 完成'));

    const sandbox = new StubSandbox();

    const userMessage = '帮我算 (12+8)*3';
    console.log(`\n👤 用户输入:「${userMessage}」`);

    // ── 步骤 1:扫描 storage,拿到 skill 目录清单(只含元数据)
    console.log('\n─── 步骤 1:discover(扫描目录,只拿元数据)───');
    const catalog = await discoverSkills(storage, 'skills');
    console.log(`   找到 ${catalog.entries.length} 个 skill:`);
    for (const e of catalog.entries) {
      console.log(`     • ${e.name} — ${e.description}`);
    }

    // ── 步骤 2:让 LLM 从元数据里选一个 skill(渐进披露第一层)
    console.log('\n─── 步骤 2:llm.route(只给元数据,选 skill)───');
    bus.emit('routing', { userMessage });
    const routed = await llm.route({
      userMessage,
      availableSkills: catalog.entries.map((e) => e.metadata),
    });
    console.log(`   LLM 决定 → skillName=${routed.skillName}, args=${JSON.stringify(routed.args)}`);
    expect(routed.skillName).toBe('calculator');
    bus.emit('selected', { skillName: routed.skillName! });

    // ── 步骤 3:从 storage 读完整 skill 文档(渐进披露第二层)
    console.log('\n─── 步骤 3:readSkillDocument(读完整说明书)───');
    const entry = catalog.entries.find((e) => e.name === routed.skillName)!;
    const doc = await readSkillDocument(storage, entry.path);
    console.log(`   metadata.name = ${doc.metadata.name}`);
    console.log(`   body 摘要 = "${doc.body.slice(0, 30)}..."`);
    console.log(`   scripts = [${doc.scripts.map((s) => s.filename).join(', ')}]`);

    // ── 步骤 4:让 LLM 决定跑哪个脚本、传什么参数
    console.log('\n─── 步骤 4:llm.plan(拿完整文档,定脚本+参数)───');
    const plan = await llm.plan({ userMessage, skillDocument: doc });
    console.log(`   LLM 决定 → 跑 ${plan.scriptToRun}, args=${JSON.stringify(plan.args)}`);

    // ── 步骤 5:把脚本源码交给 sandbox 执行
    console.log('\n─── 步骤 5:sandbox.load + execute(隔离执行)───');
    const script = doc.scripts.find((s) => s.filename === plan.scriptToRun)!;
    await sandbox.load('calc-run', script.source);
    console.log('   ✅ 脚本已 load 进 sandbox');
    const result = await sandbox.execute('calc-run', plan.args);
    console.log(`   ✅ 执行完毕,拿到 result`);

    // ── 步骤 6:通知完成
    console.log('\n─── 步骤 6:emit completed + 返回结果 ───');
    bus.emit('completed', { result });

    // 最终结果
    console.log('\n' + '='.repeat(60));
    console.log('🎬 演示结束 —— 最终输出:');
    console.log('   ' + JSON.stringify(result.content[0]));
    console.log('='.repeat(60) + '\n');

    // 断言(仅确认演示逻辑无误)
    expect(result.content[0]).toEqual({ type: 'text', data: '计算结果:60' });
  });
});
