/**
 * OPFS(Origin Private File System)存储适配器。
 *
 * 定位:V1 差异化 ① —— 让 skill 存在浏览器本地私有文件系统里,
 * 与云盘、cookie 等区分,不经过网络。
 *
 * 关键设计:
 * - 定义一个通用的 StorageAdapter 接口,让 core 不与 OPFS 绑死,
 *   测试或非浏览器环境可以换成 MemoryAdapter(见 T6)
 * - 构造器接收一个 root DirHandle,方便测试注入假 root
 * - readText 不存在时抛专用 StorageNotFoundError,便于上层判定
 */

/**
 * 底层存储契约。所有 IO 都是 Promise。
 * V1 只支持文本读写(SKILL.md + scripts 都是纯文本),
 * V2 若要支持二进制资源(assets)会再加 readBytes / writeBytes。
 */
export interface StorageAdapter {
  /** 读取文本;不存在抛 StorageNotFoundError。 */
  readText(path: string): Promise<string>;
  /** 写入文本;自动创建缺失的父目录。 */
  writeText(path: string, content: string): Promise<void>;
  /** 列出目录下的**直接**子项(不递归)。目录不存在返回空数组。 */
  list(dir: string): Promise<string[]>;
  /** 判断路径是否存在(文件语义,非目录)。 */
  exists(path: string): Promise<boolean>;
  /** 删除;不存在不抛(幂等)。 */
  remove(path: string): Promise<void>;
}

/**
 * 专用错误 —— 让上层能用 instanceof 精准区分"文件不在"
 * 和"权限不够 / 磁盘满 / 编码错误"等其他 IO 异常。
 */
export class StorageNotFoundError extends Error {
  constructor(path: string) {
    super(`Storage path not found: ${path}`);
    this.name = 'StorageNotFoundError';
  }
}

type DirHandle = FileSystemDirectoryHandle;
type FileHandle = FileSystemFileHandle;

/** 把 "a/b/c" 切成 ["a","b","c"],同时丢弃空段。 */
function splitPath(p: string): string[] {
  return p.split('/').filter((s) => s.length > 0);
}

/**
 * 按 segments 从 root 逐层进入子目录。
 * @param create 中间目录不存在时是否自动创建
 */
async function walkDir(
  root: DirHandle,
  segments: readonly string[],
  create: boolean,
): Promise<DirHandle> {
  let cur = root;
  for (const seg of segments) {
    cur = await cur.getDirectoryHandle(seg, { create });
  }
  return cur;
}

/**
 * OPFS 具体实现。构造时传入 root handle,允许测试注入 mock,
 * 生产用 OpfsAdapter.fromNavigator() 从浏览器拿真 root。
 */
export class OpfsAdapter implements StorageAdapter {
  constructor(private readonly root: DirHandle) {}

  /**
   * 从当前浏览器的 navigator.storage 获取 OPFS 根目录。
   * 只能在浏览器环境调用(Node/happy-dom 里没有这个 API)。
   */
  static async fromNavigator(): Promise<OpfsAdapter> {
    const root = await navigator.storage.getDirectory();
    return new OpfsAdapter(root);
  }

  async readText(path: string): Promise<string> {
    const parts = splitPath(path);
    if (parts.length === 0) throw new StorageNotFoundError(path);
    const fileName = parts[parts.length - 1]!;
    try {
      const dir = await walkDir(this.root, parts.slice(0, -1), false);
      const file = await dir.getFileHandle(fileName);
      const blob = await file.getFile();
      return await blob.text();
    } catch (e) {
      // 只把 NotFoundError 转成我们的自定义错误,其它一律往上抛
      if (e instanceof DOMException && e.name === 'NotFoundError') {
        throw new StorageNotFoundError(path);
      }
      throw e;
    }
  }

  async writeText(path: string, content: string): Promise<void> {
    const parts = splitPath(path);
    if (parts.length === 0) throw new Error('invalid path');
    const fileName = parts[parts.length - 1]!;
    // create: true 递归创建目录,和普通 fs.mkdirp 语义一致
    const dir = await walkDir(this.root, parts.slice(0, -1), true);
    const file: FileHandle = await dir.getFileHandle(fileName, { create: true });
    // WritableFileStream 的类型在 lib.dom 里不够全,用 any 兜住;
    // 运行时行为完全按 File System Access API 规范。
    const writable = await (file as any).createWritable();
    await writable.write(content);
    await writable.close();
  }

  async list(dir: string): Promise<string[]> {
    const parts = splitPath(dir);
    try {
      const d = await walkDir(this.root, parts, false);
      const out: string[] = [];
      // async iterator entries() 的类型也不在 lib.dom 里,同样 any 处理
      for await (const [name] of (d as any).entries()) {
        out.push(name as string);
      }
      return out;
    } catch (e) {
      // 目录不存在视为空列表,让 discover 更容易写
      if (e instanceof DOMException && e.name === 'NotFoundError') return [];
      throw e;
    }
  }

  async exists(path: string): Promise<boolean> {
    // 借用 readText 的存在性判断 —— 目录不算 exists,只判文件
    try {
      await this.readText(path);
      return true;
    } catch (e) {
      if (e instanceof StorageNotFoundError) return false;
      throw e;
    }
  }

  async remove(path: string): Promise<void> {
    const parts = splitPath(path);
    if (parts.length === 0) return;
    const fileName = parts[parts.length - 1]!;
    try {
      const dir = await walkDir(this.root, parts.slice(0, -1), false);
      await dir.removeEntry(fileName);
    } catch (e) {
      // 幂等语义:不存在就当已删,不抛错
      if (e instanceof DOMException && e.name === 'NotFoundError') return;
      throw e;
    }
  }
}
