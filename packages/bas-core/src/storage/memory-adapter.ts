/**
 * MemoryAdapter —— StorageAdapter 的内存实现。
 *
 * 主要用于单元测试:runtime、discover、run 等模块都可以通过
 * MemoryAdapter.seed(...) 一行代码搭出所需的假 skill 目录,
 * 完全不依赖浏览器 OPFS。
 *
 * 语义上和 OpfsAdapter 完全一致:
 * - 用扁平 Map<路径, 内容> 存文件;目录靠路径前缀隐式表达
 * - list 只返回直接子项(不递归)
 * - remove 幂等
 */
import { StorageNotFoundError, type StorageAdapter } from './opfs-adapter.js';

export class MemoryAdapter implements StorageAdapter {
  /** 扁平 KV 存储:key 是完整路径,value 是文本内容。 */
  private readonly files = new Map<string, string>();

  /**
   * 一次性批量填充。方便测试:
   *   const m = MemoryAdapter.seed({ 'skills/echo/SKILL.md': '...' })
   */
  static seed(initial: Record<string, string>): MemoryAdapter {
    const m = new MemoryAdapter();
    for (const [k, v] of Object.entries(initial)) {
      m.files.set(k, v);
    }
    return m;
  }

  async readText(path: string): Promise<string> {
    const v = this.files.get(path);
    if (v === undefined) throw new StorageNotFoundError(path);
    return v;
  }

  async writeText(path: string, content: string): Promise<void> {
    // 不需要显式建目录:目录只是路径前缀,直接落 file 就够
    this.files.set(path, content);
  }

  async list(dir: string): Promise<string[]> {
    // 例:dir="skills" → prefix="skills/",提取每条路径去掉 prefix 后的**第一段**
    const prefix = dir === '' ? '' : `${dir.replace(/\/$/, '')}/`;
    const set = new Set<string>();
    for (const path of this.files.keys()) {
      if (prefix === '' || path.startsWith(prefix)) {
        const rest = path.slice(prefix.length);
        const first = rest.split('/')[0];
        if (first !== undefined && first !== '') set.add(first);
      }
    }
    return Array.from(set);
  }

  async exists(path: string): Promise<boolean> {
    return this.files.has(path);
  }

  async remove(path: string): Promise<void> {
    // Map.delete 天然幂等,不存在时返回 false 但不抛
    this.files.delete(path);
  }
}
