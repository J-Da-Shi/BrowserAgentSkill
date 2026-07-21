/**
 * discoverSkills + readSkillDocument 单元测试。
 *
 * discover 支持两种目录形态:
 *   扁平:      skills/echo/SKILL.md
 *   按类别分类:skills/tools/calculator/SKILL.md
 *
 * 两种都要能识别,且遇到非法 SKILL.md 时不能整体崩掉,只跳过坏的。
 */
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
    // scripts 子目录存在 → hasScripts=true
    expect(cat.entries[0]?.hasScripts).toBe(true);
  });

  it('按类别分类目录扫描', async () => {
    const s = MemoryAdapter.seed({
      'skills/tools/calculator/SKILL.md': CALC_MD,
      'skills/tools/calculator/scripts/run.ts': '',
      'skills/data/echo/SKILL.md': ECHO_MD,
    });
    const cat = await discoverSkills(s, 'skills');
    // 两个都要被找到,不管一级目录是 tools 还是 data
    expect(cat.entries.map((e) => e.name).sort()).toEqual(['calculator', 'echo']);
  });

  it('SKILL.md 格式非法跳过并不抛错', async () => {
    const s = MemoryAdapter.seed({
      'skills/bad/SKILL.md': 'no frontmatter',
      'skills/echo/SKILL.md': ECHO_MD,
    });
    const cat = await discoverSkills(s, 'skills');
    // 坏的被跳过,好的仍然被列出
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
