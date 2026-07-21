/**
 * LlmAdapter + MockLlmAdapter 单元测试。
 *
 * MockLlmAdapter 是一个基于关键字规则的假 LLM,用于所有 core 集成测试。
 * 它把"LLM 选 skill 的语义"退化成"字符串包含匹配",这样测试链路
 * 就跟真 LLM 无关,可以在纯本地跑。
 */
import { describe, it, expect } from 'vitest';
import { MockLlmAdapter } from './adapter';
import type { SkillMetadata, SkillDocument } from '../types/index.js';

/** 一个最小 catalog:两个 skill,route 阶段供 LLM 选择。 */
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
