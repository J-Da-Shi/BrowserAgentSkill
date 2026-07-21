/**
 * MemoryAdapter 单元测试。
 *
 * MemoryAdapter 的语义必须和 OpfsAdapter 完全一致(实现相同接口),
 * 因此测试覆盖的用例和 opfs-adapter.test.ts 基本对齐。
 *
 * 额外验证 MemoryAdapter.seed() 静态方法 —— 后续所有单测都靠它
 * 一行代码搭出假 skill 目录。
 */
import { describe, it, expect } from 'vitest';
import { MemoryAdapter } from './memory-adapter';
import { StorageNotFoundError } from './opfs-adapter';

describe('MemoryAdapter', () => {
  it('writeText 后可以 readText', async () => {
    const m = new MemoryAdapter();
    await m.writeText('a/b/c.txt', 'hello');
    expect(await m.readText('a/b/c.txt')).toBe('hello');
  });

  it('readText 不存在抛 StorageNotFoundError', async () => {
    const m = new MemoryAdapter();
    await expect(m.readText('x')).rejects.toThrow(StorageNotFoundError);
  });

  it('list 返回直接子项(文件或目录名)', async () => {
    const m = new MemoryAdapter();
    await m.writeText('skills/echo/SKILL.md', '');
    await m.writeText('skills/echo/scripts/run.ts', '');
    await m.writeText('skills/calc/SKILL.md', '');
    const items = (await m.list('skills')).sort();
    expect(items).toEqual(['calc', 'echo']);
  });

  it('remove 幂等', async () => {
    const m = new MemoryAdapter();
    await m.writeText('x', 'v');
    await m.remove('x');
    await m.remove('x');
    expect(await m.exists('x')).toBe(false);
  });

  it('seed 静态方法从对象批量建立文件', async () => {
    // seed 是所有测试的"造场"入口 —— 把 SKILL.md + scripts 内容一次性灌入
    const m = MemoryAdapter.seed({
      'skills/echo/SKILL.md': '---\nname: echo\n---\nbody',
      'skills/echo/scripts/run.ts': 'export {}',
    });
    expect(await m.readText('skills/echo/SKILL.md')).toContain('name: echo');
  });
});
