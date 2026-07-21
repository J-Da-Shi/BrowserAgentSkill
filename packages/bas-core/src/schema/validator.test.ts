/**
 * Schema 校验器测试。
 *
 * 覆盖两个函数:
 * 1. validateArgs —— JSON Schema 子集校验(type/required/properties/enum)
 * 2. extractSchemaFromScriptSource —— 从脚本源码里静态提取
 *    `export const inputSchema = { ... }` 字面量
 */
import { describe, it, expect } from 'vitest';
import { validateArgs, extractSchemaFromScriptSource } from './validator';

/** 测试用 schema:一个必填 expression、一个可选 mode(带枚举)。 */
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
