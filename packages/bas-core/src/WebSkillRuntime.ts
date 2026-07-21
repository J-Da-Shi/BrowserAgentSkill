/**
 * WebSkillRuntime —— @bas/core 的外部唯一入口(门面类)。
 *
 * 之前的 T3-T13 都是内部零件:类型、解析器、存储、沙箱、LLM 接口、
 * 事件、发现流程、执行流程。WebSkillRuntime 把它们打包成一个类,
 * 让外部用户只见这一个 API。
 *
 * 典型用法:
 *   const rt = new WebSkillRuntime({
 *     llm: myLlmAdapter,
 *     storage: await OpfsAdapter.fromNavigator(),  // 或不传,默认 MemoryAdapter
 *     workerFactory: () => new Worker('/bas-worker.js', { type: 'module' }),
 *   })
 *   await rt.discover('skills')      // 扫描 storage,拿到 catalog
 *   const r = await rt.run('...')    // 执行完整 6 步流水线
 *   rt.on('completed', h)            // 订阅事件
 */
import { MemoryAdapter } from './storage/memory-adapter.js';
import type { StorageAdapter } from './storage/opfs-adapter.js';
import type { LlmAdapter } from './llm/adapter.js';
import { SandboxHost } from './sandbox/sandbox-host.js';
import { TypedEmitter } from './events/emitter.js';
import { discoverSkills, readSkillDocument } from './runtime/discover.js';
import { executeRun, type RuntimeEvents } from './runtime/run.js';
import type { SkillCatalog, SkillDocument, RuntimeRunResult } from './types/index.js';

/**
 * WebSkillRuntime 的构造配置。
 *
 * llm 必填(V1 是 BYO LLM 策略);其他都是可选,默认走内存 + 报错模式,
 * 便于测试与本地调试。生产环境务必传 workerFactory 换成真 Worker。
 */
export interface WebSkillRuntimeConfig {
  /** BYO LLM。用户实现 LlmAdapter 接口传入。 */
  readonly llm: LlmAdapter;
  /** 存储适配器。不传时用 MemoryAdapter(数据只活在内存,进程结束就没)。 */
  readonly storage?: StorageAdapter;
  /**
   * Worker 工厂。传了会自动构造 SandboxHost。
   * 例:() => new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
   */
  readonly workerFactory?: () => Worker;
  /**
   * 直接注入 sandboxHost(便于测试用 StubSandbox)。
   * 与 workerFactory 互斥;传了它就不会用 workerFactory。
   */
  readonly sandboxHost?: SandboxHost;
  /**
   * 是否启用"未匹配到 skill 时自动 LLM 聊天"兜底(T17 新增)。
   * - 默认 false:route 未命中就返回 status='failed'/NO_SKILL_MATCHED,业务自己兜
   * - true:route 未命中时 runtime 会调 llm.chat 生成自然语言回复,
   *        并以 status='completed' + skillUsed=null 的形式返回
   *
   * ⚠️ 前提是 llm 实现了 chat 方法(可选)。若没实现,即使这里传 true 也会退回失败流程。
   */
  readonly chatFallback?: boolean;
}

export class WebSkillRuntime {
  /** 最近一次 discover 得到的目录清单。run 时用它做元数据 catalog。 */
  private catalog: SkillCatalog = { entries: [] };
  private rootDir = 'skills';
  private readonly storage: StorageAdapter;
  private readonly sandbox: SandboxHost;
  /** 事件总线。所有 emit 都从 executeRun 里发,消费方用 on/off 订阅。 */
  private readonly emitter = new TypedEmitter<RuntimeEvents>();

  constructor(private readonly config: WebSkillRuntimeConfig) {
    this.storage = config.storage ?? new MemoryAdapter();
    if (config.sandboxHost) {
      this.sandbox = config.sandboxHost;
    } else if (config.workerFactory) {
      this.sandbox = new SandboxHost(config.workerFactory);
    } else {
      // 明确抛错,避免后续 run 时才在 sandbox 层面报错,徒增排查成本
      throw new Error('WebSkillRuntime: must provide workerFactory or sandboxHost');
    }
  }

  /**
   * 扫描 storage,建立 skill 目录清单。必须在 run 之前调用。
   * 记住 rootDir 供后续 run 使用。
   */
  async discover(rootDir: string): Promise<SkillCatalog> {
    this.rootDir = rootDir;
    this.catalog = await discoverSkills(this.storage, rootDir);
    return this.catalog;
  }

  /**
   * 按名字读单个 skill 的完整文档。
   * 依赖已 discover 过 —— 从 catalog 里查 entry.path。
   */
  async read(skillName: string): Promise<SkillDocument> {
    const entry = this.catalog.entries.find((e) => e.metadata.name === skillName);
    if (!entry) throw new Error(`skill "${skillName}" not in catalog; did you discover()?`);
    return await readSkillDocument(this.storage, entry.path);
  }

  /**
   * 完整 6 步执行流。委托给 runtime/run.ts 里的 executeRun,
   * 把当前 runtime 拥有的依赖组装成 RunDeps 传进去。
   */
  async run(userMessage: string): Promise<RuntimeRunResult> {
    return await executeRun(
      {
        storage: this.storage,
        catalog: this.catalog,
        llm: this.config.llm,
        sandbox: this.sandbox,
        emitter: this.emitter,
        rootDir: this.rootDir,
        chatFallback: this.config.chatFallback,
      },
      userMessage,
    );
  }

  /** 订阅事件。返回值是 disposer,调用它等价于 off。 */
  on<K extends keyof RuntimeEvents>(name: K, handler: (payload: RuntimeEvents[K]) => void): () => void {
    return this.emitter.on(name, handler);
  }

  /** 取消订阅。 */
  off<K extends keyof RuntimeEvents>(name: K, handler: (payload: RuntimeEvents[K]) => void): void {
    this.emitter.off(name, handler);
  }

  /** 释放 Worker 资源(生产环境务必在页面卸载时调用)。 */
  dispose(): void {
    this.sandbox.dispose();
  }
}
