/**
 * OpfsAdapter 单元测试。
 *
 * happy-dom 没有真正的 OPFS,因此这里通过一个"内存假 OPFS"验证
 * 适配器对 File System Access API 的调用契约(而非做真实 IO)。
 *
 * 假 root 模拟 FileSystemDirectoryHandle 的关键方法:
 * - getDirectoryHandle / getFileHandle,支持 { create: true }
 * - createWritable().write().close() 写入
 * - getFile().text() 读文本
 * - entries() 列出直接子项
 * - removeEntry 删除
 * 与浏览器行为对齐,包括不存在时抛 DOMException('NotFoundError')。
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { OpfsAdapter, StorageNotFoundError } from './opfs-adapter';

/**
 * 构造一个近似真实 OPFS 的假 root,内部用两个集合模拟文件系统:
 * - files: Map<绝对路径, 内容>
 * - dirs: Set<绝对路径>
 */
function makeMockRoot() {
  const files = new Map<string, string>();
  const dirs = new Set<string>(['']);

  const makeFileHandle = (path: string) => ({
    getFile: async () => ({
      text: async () => {
        const v = files.get(path);
        if (v === undefined) throw new DOMException('not found', 'NotFoundError');
        return v;
      },
    }),
    createWritable: async () => ({
      write: async (data: string) => {
        files.set(path, data);
      },
      close: async () => {},
    }),
  });

  const makeDirHandle = (dirPath: string): any => ({
    getDirectoryHandle: async (name: string, opts?: { create?: boolean }) => {
      const p = dirPath === '' ? name : `${dirPath}/${name}`;
      if (!dirs.has(p) && !opts?.create) {
        throw new DOMException('not found', 'NotFoundError');
      }
      dirs.add(p);
      return makeDirHandle(p);
    },
    getFileHandle: async (name: string, opts?: { create?: boolean }) => {
      const p = dirPath === '' ? name : `${dirPath}/${name}`;
      if (!files.has(p) && !opts?.create) {
        throw new DOMException('not found', 'NotFoundError');
      }
      if (opts?.create && !files.has(p)) files.set(p, '');
      return makeFileHandle(p);
    },
    removeEntry: async (name: string) => {
      const p = dirPath === '' ? name : `${dirPath}/${name}`;
      files.delete(p);
      dirs.delete(p);
    },
    async *entries() {
      // 只列出 dirPath 目录下的直接子项(去重,不递归)
      const prefix = dirPath === '' ? '' : `${dirPath}/`;
      const seen = new Set<string>();
      for (const f of files.keys()) {
        if (f.startsWith(prefix)) {
          const rest = f.slice(prefix.length);
          const first = rest.split('/')[0]!;
          if (!seen.has(first)) {
            seen.add(first);
            yield [first, { kind: 'file' }];
          }
        }
      }
      for (const d of dirs) {
        if (d.startsWith(prefix) && d !== dirPath) {
          const rest = d.slice(prefix.length);
          const first = rest.split('/')[0]!;
          if (!seen.has(first)) {
            seen.add(first);
            yield [first, { kind: 'directory' }];
          }
        }
      }
    },
  });

  return makeDirHandle('');
}

describe('OpfsAdapter', () => {
  let adapter: OpfsAdapter;

  beforeEach(() => {
    // 每个用例独立一份 mock root,避免相互污染
    const root = makeMockRoot();
    adapter = new OpfsAdapter(root);
  });

  it('writeText 后可以 readText', async () => {
    await adapter.writeText('a/b/c.txt', 'hello');
    expect(await adapter.readText('a/b/c.txt')).toBe('hello');
  });

  it('readText 不存在抛 StorageNotFoundError', async () => {
    await expect(adapter.readText('missing.txt')).rejects.toThrow(StorageNotFoundError);
  });

  it('exists 正确判定', async () => {
    await adapter.writeText('x.txt', 'v');
    expect(await adapter.exists('x.txt')).toBe(true);
    expect(await adapter.exists('y.txt')).toBe(false);
  });

  it('list 返回目录下的直接子项', async () => {
    // 三个文件里 skills/echo/* 应折叠为一个 "echo",skills/calc/* 折叠为 "calc"
    await adapter.writeText('skills/echo/SKILL.md', '...');
    await adapter.writeText('skills/echo/scripts/run.ts', '...');
    await adapter.writeText('skills/calc/SKILL.md', '...');
    const items = await adapter.list('skills');
    expect(items.sort()).toEqual(['calc', 'echo']);
  });

  it('remove 幂等', async () => {
    await adapter.writeText('t.txt', 'v');
    await adapter.remove('t.txt');
    // 第二次删除同一个文件不应抛错
    await adapter.remove('t.txt');
    expect(await adapter.exists('t.txt')).toBe(false);
  });
});
