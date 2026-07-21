/**
 * BrowserAgentSkill · 终端 CLI 玩具
 * ────────────────────────────────────────────────────────
 * 目的:让你在终端里像跟 chatbot 聊天一样,输入自然语言指令,
 *       亲眼看到 @bas/core 内部的完整 6 步流程和最终结果。
 *
 * 不依赖:浏览器、OpenAI API、Worker、OPFS。
 * 用到的都是 @bas/core 已经导出的东西 + Node 内建 readline。
 *
 * 运行:
 *   pnpm --filter cli-playground start
 *   或直接:node --experimental-strip-types scripts/cli.ts
 */
import readline from 'node:readline';
import {
  WebSkillRuntime,
  MemoryAdapter,
  MockLlmAdapter,
  type McpContent,
} from '@bas/core';

// ═══════════════════════════════════════════════════════════════
// 1. 造两个内置 skill 放进内存文件系统
//    你可以随手在这里加/删/改
// ═══════════════════════════════════════════════════════════════

const CALCULATOR_MD = `---
name: calculator
description: 计算数学表达式,支持四则、括号、小数
version: 1.0.0
category: tools
---
# Calculator
用户想算数学时用。参数 expression 是表达式字符串。
`;

const CALCULATOR_RUN = `
export async function run({ expression }) {
  const value = new Function('return (' + expression + ')')();
  return { content: [{ type: 'text', data: '计算结果:' + value }] };
}
`;

const GREETER_MD = `---
name: greeter
description: 生成一句问候语
version: 1.0.0
category: tools
---
# Greeter
参数 name 是要问候的人。
`;

const GREETER_RUN = `
export async function run({ name }) {
  return { content: [{ type: 'text', data: '你好,' + name + '!今天也要加油哦 🎉' }] };
}
`;

// ═══════════════════════════════════════════════════════════════
// 2. 假沙箱:接口和真 SandboxHost 一致,但在主线程直接执行,
//    不用真开 Worker(Node 也能跑)
// ═══════════════════════════════════════════════════════════════
class StubSandbox {
  private script: { run?: (a: Record<string, unknown>) => Promise<{ content: McpContent[] }> } = {};
  async load(_id: string, source: string) {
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
  dispose() {}
}

// ═══════════════════════════════════════════════════════════════
// 3. 假 LLM:关键字规则匹配
//    真项目里换成 OpenAIAdapter 即可,其他代码不动
// ═══════════════════════════════════════════════════════════════
const llm = new MockLlmAdapter([
  // 数学:抓 "算"/"计算"/"加"/"减"/"乘"/"除"/"+" 等
  {
    keyword: '算',
    skillName: 'calculator',
    args: {},  // 真实 args 会在运行时由用户输入注入(见下方 rewrite 逻辑)
  },
  // 问候:抓 "你好"/"打招呼"/"问候"
  { keyword: '你好', skillName: 'greeter', args: { name: '朋友' } },
  { keyword: '问候', skillName: 'greeter', args: { name: '朋友' } },
]);

// ═══════════════════════════════════════════════════════════════
// 4. 组装 runtime
// ═══════════════════════════════════════════════════════════════
const storage = MemoryAdapter.seed({
  'skills/tools/calculator/SKILL.md': CALCULATOR_MD,
  'skills/tools/calculator/scripts/run.ts': CALCULATOR_RUN,
  'skills/tools/greeter/SKILL.md': GREETER_MD,
  'skills/tools/greeter/scripts/run.ts': GREETER_RUN,
});

const rt = new WebSkillRuntime({
  llm,
  storage,
  sandboxHost: new StubSandbox() as any,
});

// ═══════════════════════════════════════════════════════════════
// 5. 订阅事件,实时打印每一步(这也是 UI 层未来干的活)
// ═══════════════════════════════════════════════════════════════
rt.on('routing', ({ userMessage }) => {
  console.log(`  🔍  正在分析:「${userMessage}」`);
});
rt.on('skill-selected', ({ skillName }) => {
  console.log(`  ✅  匹配 skill: ${skillName}`);
});
rt.on('executing', ({ script }) => {
  console.log(`  ⚙️   执行脚本: ${script}`);
});
rt.on('completed', () => {
  console.log('  🎉  执行完成');
});
rt.on('error', ({ error }) => {
  console.log(`  ❌  失败 [${error.code}] ${error.message}`);
});

// ═══════════════════════════════════════════════════════════════
// 6. 主循环:readline 交互式提问
// ═══════════════════════════════════════════════════════════════
async function main() {
  await rt.discover('skills');
  const catalog = await rt.discover('skills');

  console.log('\n' + '═'.repeat(60));
  console.log('  🎮 BrowserAgentSkill · 终端 Playground');
  console.log('═'.repeat(60));
  console.log(`  已加载 ${catalog.entries.length} 个 skill:`);
  for (const e of catalog.entries) {
    console.log(`    • ${e.name} — ${e.description}`);
  }
  console.log('\n  试试输入:');
  console.log('    "帮我算 (12+8)*3"');
  console.log('    "计算 100/4"');
  console.log('    "你好世界"');
  console.log('    "今天天气"     (故意无匹配,看失败流程)');
  console.log('    "list"         (列出所有 skill)');
  console.log('    "quit" / "exit" (退出)');
  console.log('═'.repeat(60) + '\n');

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const ask = () => rl.question('你 > ', async (line) => {
    const msg = line.trim();
    if (!msg) return ask();
    if (msg === 'quit' || msg === 'exit') { rl.close(); return; }
    if (msg === 'list') {
      console.log('\n📚 已加载 skill:');
      for (const e of catalog.entries) {
        console.log(`  • [${e.metadata.category ?? '?'}] ${e.name} — ${e.description}`);
      }
      console.log();
      return ask();
    }

    // ─── 关键改造:从用户输入里抓表达式,动态注入到 args
    // (Mock LLM 只做 skill 路由,不做 NLU,所以要在这一层帮它一把)
    const enhancedLlm = new MockLlmAdapter([
      {
        keyword: '算',
        skillName: 'calculator',
        args: { expression: extractMathExpression(msg) },
      },
      {
        keyword: '计算',
        skillName: 'calculator',
        args: { expression: extractMathExpression(msg) },
      },
      { keyword: '你好', skillName: 'greeter', args: { name: '朋友' } },
      { keyword: '问候', skillName: 'greeter', args: { name: '朋友' } },
    ]);
    // 换 llm 时最省事的办法:重造一个 runtime。真实项目里 llm 是稳定的,
    // 不会像这里每句话都换。
    const rt2 = new WebSkillRuntime({
      llm: enhancedLlm,
      storage,
      sandboxHost: new StubSandbox() as any,
    });
    rt2.on('routing', ({ userMessage }) => console.log(`  🔍  正在分析:「${userMessage}」`));
    rt2.on('skill-selected', ({ skillName }) => console.log(`  ✅  匹配 skill: ${skillName}`));
    rt2.on('executing', ({ script }) => console.log(`  ⚙️   执行脚本: ${script}`));
    rt2.on('completed', () => console.log('  🎉  执行完成'));
    rt2.on('error', ({ error }) => console.log(`  ❌  失败 [${error.code}] ${error.message}`));
    await rt2.discover('skills');

    console.log();
    const result = await rt2.run(msg);
    if (result.status === 'completed') {
      const text = result.result.content
        .map((c) => (c.type === 'text' ? String(c.data) : JSON.stringify(c.data)))
        .join('\n');
      console.log(`\nBAS > ${text}\n`);
    } else {
      console.log(`\nBAS > (未能完成)\n`);
    }
    ask();
  });
  ask();
}

/** 从 "帮我算 (12+8)*3" 里抠出 "(12+8)*3"。V1 简单粗暴用正则,够玩。 */
function extractMathExpression(text: string): string {
  const m = text.match(/[0-9+\-*/().\s]+/g);
  if (!m) return '0';
  // 挑最长的一段(过滤单字符空白)
  const best = m.map((s) => s.trim()).filter((s) => s.length > 1).sort((a, b) => b.length - a.length)[0];
  return best ?? '0';
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
