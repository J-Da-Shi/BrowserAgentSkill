/**
 * executeRun 单元测试。
 *
 * 这里做的三件事:
 * 1. Happy path:一句话进,run 到 completed,拿到正确结果
 * 2. 无匹配 skill:LLM 说没合适的,status='failed' + error.code='NO_SKILL_MATCHED'
 * 3. 事件系统:routing/skill-selected/completed 都要按顺序触发
 *
 * 为了不真的开 Worker,这里用一个跟真 SandboxHost 接口一致的 StubSandbox。
 */
import { describe, it, expect, vi } from 'vitest';
import { MemoryAdapter } from '../storage/memory-adapter';
import { MockLlmAdapter } from '../llm/adapter';
import { TypedEmitter } from '../events/emitter';
import { executeRun, type RuntimeEvents, type RunDeps } from './run';
import type { McpContent } from '../types/index.js';
import { discoverSkills } from './discover';

const ECHO_MD = `---
name: echo
description: 回显
version: 1.0.0
---
body
`;

/**
 * 假沙箱:接口和真 SandboxHost 一致,但用 new Function 就地执行。
 * 让测试跑得又快又稳,不受 Worker 生命周期干扰。
 */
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
    const r = await this.script.run!(args);
    return r;
  }
  dispose() {}
}

/**
 * 造一份完整的 RunDeps —— 每个 test 用同一份基础,再按需覆盖。
 * 返回的 emitter 让测试可以订阅事件做断言。
 */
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
    // trace 里至少要有 route / read / plan 三条记录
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

  // ─── chatFallback(T16 新增) ───────────────────────
  it('未开启 chatFallback:无匹配时依然是 NO_SKILL_MATCHED', async () => {
    const { deps } = await setup();
    // 默认 chatFallback=false
    const r = await executeRun(deps, '完全不认识的话');
    expect(r.status).toBe('failed');
    expect(r.error?.code).toBe('NO_SKILL_MATCHED');
  });

  it('开启 chatFallback + llm 实现了 chat:无匹配走聊天,status=completed', async () => {
    const { deps } = await setup();
    // 换一个带 chat 能力的 llm
    const llmWithChat = new MockLlmAdapter(
      [],
      [{ keyword: '天气', reply: '☀️ 今天心情要好' }],
    );
    const depsWithFallback = { ...deps, llm: llmWithChat, chatFallback: true };
    const r = await executeRun(depsWithFallback, '今天天气怎么样');
    expect(r.status).toBe('completed');
    expect(r.skillUsed).toBeNull();
    expect(r.result.content[0]).toEqual({ type: 'text', data: '☀️ 今天心情要好' });
  });

  it('开启 chatFallback 但 llm 没实现 chat:仍走 NO_SKILL_MATCHED', async () => {
    const { deps } = await setup();
    // MockLlmAdapter 不传第二个参数 → 不挂载 chat
    const noChatLlm = new MockLlmAdapter([]);
    const r = await executeRun({ ...deps, llm: noChatLlm, chatFallback: true }, '任意话');
    expect(r.status).toBe('failed');
    expect(r.error?.code).toBe('NO_SKILL_MATCHED');
  });

  it('chatFallback 触发 chatting 事件', async () => {
    const { deps, emitter } = await setup();
    const chattingSpy = vi.fn();
    emitter.on('chatting', chattingSpy);
    const llmWithChat = new MockLlmAdapter([], [], '默认回复');
    await executeRun({ ...deps, llm: llmWithChat, chatFallback: true }, '无匹配话');
    expect(chattingSpy).toHaveBeenCalledWith({ userMessage: '无匹配话' });
  });
});
