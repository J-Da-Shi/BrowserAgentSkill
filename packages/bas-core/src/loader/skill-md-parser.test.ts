/**
 * SKILL.md 解析器单元测试。
 *
 * TDD 顺序:先写这份测试并让它失败,再实现 skill-md-parser.ts
 * 直到全部 5 条 case 通过。
 *
 * 测试目标:
 * - 正常路径:能从合法 SKILL.md 中拆出 metadata 和 body
 * - 错误路径:缺失必填字段 / 无 frontmatter 时抛 SkillMdParseError,
 *   且错误消息里要能定位到出问题的字段
 */
import { describe, it, expect } from 'vitest';
import { parseSkillMd, SkillMdParseError } from './skill-md-parser';

/** 一份"参照系"的合法 SKILL.md,后续每条错误用例都在此基础上做删改。 */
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
    // body 应包含正文的 Markdown 标题,不包含 frontmatter 分隔符
    expect(body).toContain('# Echo');
  });

  it('缺少 name 抛错', () => {
    const bad = VALID.replace('name: echo\n', '');
    expect(() => parseSkillMd(bad)).toThrow(SkillMdParseError);
    // 错误消息要能定位到缺失的字段名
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
    // 只有 Markdown 内容、没有 YAML 头 —— 应该被识别为非 skill 文件
    expect(() => parseSkillMd('# 直接标题')).toThrow(SkillMdParseError);
  });
});
