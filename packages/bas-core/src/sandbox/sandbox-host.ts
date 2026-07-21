/**
 * SandboxHost —— Worker 沙箱在主线程侧的对偶。
 *
 * 职责:
 * - 拥有一个 Worker 实例(通过 factory 注入,便于测试)
 * - 把 load/execute 调用转成 postMessage,再用 message id 把响应
 *   路由回对应的 Promise
 * - 统一异常包装成 SandboxError 抛出
 *
 * 生命周期:V1 一个 SandboxHost 管一个 Worker,一个 Worker 装一个脚本。
 * dispose() 会 terminate Worker、清空 pending 队列,防内存泄漏。
 * 未来若需要并发或长连接,可以在这层加 worker 池。
 */
import type { McpContent } from '../types/index.js';

/** 沙箱执行相关的错误。code 允许上层做细分处理(NOT_LOADED / SANDBOX_ERROR / ...)。 */
export class SandboxError extends Error {
  constructor(message: string, public readonly code: string = 'SANDBOX_ERROR') {
    super(message);
    this.name = 'SandboxError';
  }
}

/**
 * Worker → 主线程 的统一响应结构。
 * ok=true 时 result 有值;ok=false 时 error 有值。
 */
interface OutMessage {
  id: string;
  ok: boolean;
  result?: { content: McpContent[] };
  error?: { code: string; message: string };
}

export class SandboxHost {
  private readonly worker: Worker;
  /** 用 message id 索引在飞的 Promise resolve/reject 回调。 */
  private readonly pending = new Map<
    string,
    { resolve: (v: { content: McpContent[] }) => void; reject: (e: Error) => void }
  >();
  /** 记录已 load 过的 scriptId,让 execute 提前判失败。 */
  private readonly loaded = new Set<string>();
  private counter = 0;

  /**
   * @param workerFactory 一个返回 Worker 的工厂函数。抽成工厂形式
   *   是为了让测试注入 FakeWorker,生产则传 () => new Worker(url)。
   */
  constructor(workerFactory: () => Worker) {
    this.worker = workerFactory();
    this.worker.addEventListener('message', this.onMessage);
  }

  /** 收到 Worker 消息:按 id 查表,resolve 或 reject 对应 Promise。 */
  private readonly onMessage = (e: MessageEvent<OutMessage>) => {
    const msg = e.data;
    const p = this.pending.get(msg.id);
    if (!p) return; // 迟到 / 未知 id,忽略
    this.pending.delete(msg.id);
    if (msg.ok) {
      p.resolve(msg.result ?? { content: [] });
    } else {
      p.reject(new SandboxError(msg.error?.message ?? 'unknown', msg.error?.code));
    }
  };

  /** 简易单调 id 生成器,足够在单个 Host 生命周期内唯一。 */
  private nextId(): string {
    this.counter += 1;
    return `m${this.counter}`;
  }

  /** 载入脚本源码。成功后 execute(scriptId, ...) 才可用。 */
  async load(scriptId: string, source: string): Promise<void> {
    const id = this.nextId();
    await new Promise<{ content: McpContent[] }>((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage({ id, type: 'load', source });
    });
    this.loaded.add(scriptId);
  }

  /** 执行 run(args)。scriptId 必须先经过 load。 */
  async execute(scriptId: string, args: Record<string, unknown>): Promise<{ content: McpContent[] }> {
    if (!this.loaded.has(scriptId)) {
      // 提前失败:不发消息给 Worker,给上层一个明确的错误码
      throw new SandboxError(`script "${scriptId}" not loaded`, 'NOT_LOADED');
    }
    const id = this.nextId();
    return await new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage({ id, type: 'execute', args });
    });
  }

  /** 释放资源:摘监听、终止 Worker、清空 pending。幂等友好。 */
  dispose(): void {
    this.worker.removeEventListener('message', this.onMessage);
    this.worker.terminate();
    this.pending.clear();
    this.loaded.clear();
  }
}
