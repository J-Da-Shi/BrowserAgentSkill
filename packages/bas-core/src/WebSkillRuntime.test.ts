/**
 * WebSkillRuntime 端到端集成测试。
 *
 * 到这一步用户只需要:
 *   const rt = new WebSkillRuntime({ llm, storage, sandboxHost })
 *   await rt.discover('skills')
 *   const r = await rt.run('...')
 * 就能拿到结果 —— 之前 12 块拼图全被内部编排好了。
 */
import { describe, it, expect } from 'vitest';
import { WebSkillRuntime } from './WebSkillRuntime';
import { MemoryAdapter } from './storage/memory-adapter';
import { MockLlmAdapter } from './llm/adapter';
import type { McpContent } from './types/index';

/** 跟前面几个测试一致的假沙箱。 */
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
    // 一定要先 discover 才 run,因为 catalog 是 run 的输入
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

  // ─── T17:chatFallback 配置端到端 ────────────────────
  it('开启 chatFallback 后,无匹配输入会走聊天回复', async () => {
    const storage = MemoryAdapter.seed({
      'skills/echo/SKILL.md': ECHO_MD,
      'skills/echo/scripts/run.ts':
        "export async function run({text}){ return { content: [{ type:'text', data:'Echo: '+text }] }; }",
    });
    // llm 只配了 chat 规则,没配 route 规则 → 无论输入什么都会走聊天兜底
    const llm = new MockLlmAdapter(
      [],
      [{ keyword: '天气', reply: '☀️ 今天心情要好' }],
    );
    const rt = new WebSkillRuntime({
      llm,
      storage,
      sandboxHost: new StubSandbox() as any,
      chatFallback: true,
    });
    await rt.discover('skills');
    const r = await rt.run('今天天气');
    expect(r.status).toBe('completed');
    expect(r.skillUsed).toBeNull();
    expect(r.result.content[0]).toEqual({ type: 'text', data: '☀️ 今天心情要好' });
  });
});
