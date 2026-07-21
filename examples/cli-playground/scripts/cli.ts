/**
 * BrowserAgentSkill · 终端 CLI 玩具
 * ────────────────────────────────────────────────────────
 * 目的:让你在终端里像跟 chatbot 聊天一样,输入自然语言指令,
 *       亲眼看到 @bas/core 内部的完整流程和最终结果。
 *
 * T18 更新:启用 chatFallback。
 *   - 输入命中关键字 → 走 skill(calculator/greeter)
 *   - 输入未命中     → 走 llm.chat 兜底,返回一句自然语言,不再"失败"
 *
 * 不依赖:浏览器、OpenAI API、Worker、OPFS。
 * 用到的都是 @bas/core 已经导出的东西 + Node 内建 readline。
 */
import readline from 'node:readline';
import {
  WebSkillRuntime,
  MemoryAdapter,
  MockLlmAdapter,
  type McpContent,
  type MockChatRule,
} from '@bas/core';

// ═══════════════════════════════════════════════════════════════
// 1. 造两个内置 skill 放进内存文件系统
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
// 2. 假沙箱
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
// 3. 存储
// ═══════════════════════════════════════════════════════════════
const storage = MemoryAdapter.seed({
  'skills/tools/calculator/SKILL.md': CALCULATOR_MD,
  'skills/tools/calculator/scripts/run.ts': CALCULATOR_RUN,
  'skills/tools/greeter/SKILL.md': GREETER_MD,
  'skills/tools/greeter/scripts/run.ts': GREETER_RUN,
});

// ═══════════════════════════════════════════════════════════════
// 4. Chat 兜底规则:未命中 skill 时用的"假聊天回复"
//    真项目会换成 OpenAI/Claude API,这里用关键字模拟
// ═══════════════════════════════════════════════════════════════
const CHAT_RULES: MockChatRule[] = [
  { keyword: '天气', reply: '☀️ 我暂时看不到实时天气,但今天心情要好呀~' },
  { keyword: '晚饭', reply: '🍜 我吃电,不过你不妨试试炸酱面。' },
  { keyword: '无聊', reply: '😄 那要不我们讲个冷笑话?为什么程序员喜欢黑色?因为怕光变量。' },
  { keyword: '为什么', reply: '🤔 这个问题不错,我需要更多上下文才能给你像样的回答哦。' },
];
const CHAT_FALLBACK = '🤖 (我是个 Demo LLM,还听不太懂你说的,但正在努力学习~)';

// ═══════════════════════════════════════════════════════════════
// 5. 主循环
// ═══════════════════════════════════════════════════════════════
async function main() {
  // 先做一次 discover,拿到 catalog 展示给用户
  const bootRt = new WebSkillRuntime({
    llm: new MockLlmAdapter([]),
    storage,
    sandboxHost: new StubSandbox() as any,
  });
  const catalog = await bootRt.discover('skills');

  console.log('\n' + '═'.repeat(60));
  console.log('  🎮 BrowserAgentSkill · 终端 Playground (with chatFallback)');
  console.log('═'.repeat(60));
  console.log(`  已加载 ${catalog.entries.length} 个 skill:`);
  for (const e of catalog.entries) {
    console.log(`    • ${e.name} — ${e.description}`);
  }
  console.log('\n  试试输入:');
  console.log('    "帮我算 (12+8)*3"    (走 skill)');
  console.log('    "你好世界"           (走 skill)');
  console.log('    "今天天气怎么样"     (走 chat 兜底 ⭐)');
  console.log('    "晚饭吃什么好呢"     (走 chat 兜底 ⭐)');
  console.log('    "list"              (列出所有 skill)');
  console.log('    "quit" / "exit"     (退出)');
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

    // 每句话根据输入动态生成 args(把表达式抠出来);同时挂上 chat 规则
    const llm = new MockLlmAdapter(
      [
        { keyword: '算',   skillName: 'calculator', args: { expression: extractMathExpression(msg) } },
        { keyword: '计算', skillName: 'calculator', args: { expression: extractMathExpression(msg) } },
        { keyword: '你好', skillName: 'greeter',   args: { name: '朋友' } },
        { keyword: '问候', skillName: 'greeter',   args: { name: '朋友' } },
      ],
      CHAT_RULES,
      CHAT_FALLBACK,
    );

    const rt = new WebSkillRuntime({
      llm,
      storage,
      sandboxHost: new StubSandbox() as any,
      chatFallback: true,      // ⭐ 关键:开启兜底
    });
    rt.on('routing',        ({ userMessage }) => console.log(`  🔍  正在分析:「${userMessage}」`));
    rt.on('skill-selected', ({ skillName })   => console.log(`  ✅  匹配 skill: ${skillName}`));
    rt.on('executing',      ({ script })      => console.log(`  ⚙️   执行脚本: ${script}`));
    rt.on('chatting',       ()                => console.log('  💬  未匹配 skill,走 LLM 聊天...'));
    rt.on('completed',      ()                => console.log('  🎉  完成'));
    rt.on('error',          ({ error })       => console.log(`  ❌  失败 [${error.code}] ${error.message}`));

    await rt.discover('skills');

    console.log();
    const result = await rt.run(msg);
    if (result.status === 'completed') {
      const text = result.result.content
        .map((c) => (c.type === 'text' ? String(c.data) : JSON.stringify(c.data)))
        .join('\n');
      // skillUsed=null 意味着结果来自 chat 兜底而不是 skill,给用户一个区分标记
      const tag = result.skillUsed ? `[skill:${result.skillUsed}]` : '[chat]';
      console.log(`\nBAS ${tag} > ${text}\n`);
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
  const best = m.map((s) => s.trim()).filter((s) => s.length > 1).sort((a, b) => b.length - a.length)[0];
  return best ?? '0';
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
