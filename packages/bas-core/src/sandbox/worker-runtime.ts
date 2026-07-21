/// <reference lib="webworker" />
/**
 * Worker 端 skill runtime。
 *
 * 这个文件本身在浏览器里作为 Web Worker 入口运行,与主线程完全隔离,
 * 天然没有 DOM / window 访问权(V1 差异化 ① 的"沙箱"落点)。
 *
 * 主线程通过 SandboxHost(见 T9)向本 Worker 发送两类消息:
 * - { type: 'load', source } —— 载入 skill 脚本源码
 * - { type: 'execute', args } —— 调用已载入脚本的 run(args)
 *
 * Worker 内部只保留最近一次载入的模块 `loaded`(V1 简化:一个
 * SandboxHost 对一个 Worker,一个 Worker 装一个脚本;需要并发时
 * 上层可以池化多个 SandboxHost)。
 *
 * V2 会加:blob URL 复用、动态 import 缓存、CSP 兼容策略、超时中断等。
 */

/** 主 → Worker:载入脚本。 */
interface LoadMessage {
  id: string;
  type: 'load';
  source: string;
}

/** 主 → Worker:执行已载入脚本。 */
interface ExecuteMessage {
  id: string;
  type: 'execute';
  args: Record<string, unknown>;
}

type InMessage = LoadMessage | ExecuteMessage;

/**
 * 当前 Worker 里已载入的脚本模块。V1 只保留最近一次 load 的结果,
 * 再次 load 会直接覆盖。
 */
let loaded: {
  run?: (args: Record<string, unknown>) => Promise<{ content: unknown[] }>;
} | null = null;

/**
 * 载入脚本:把源码打包成 Blob,通过一次性 URL 让浏览器把它当成 ESM 模块 import。
 * 用完立刻 revoke URL,不留污染。
 */
async function handleLoad(source: string): Promise<void> {
  const blob = new Blob([source], { type: 'text/javascript' });
  const url = URL.createObjectURL(blob);
  try {
    // @vite-ignore 让 Vite/rollup 不静态分析这个动态 import,url 是运行时值
    const mod = (await import(/* @vite-ignore */ url)) as {
      run?: (args: Record<string, unknown>) => Promise<{ content: unknown[] }>;
    };
    // 硬性约束:skill 脚本必须导出 run 函数(与 SkillScript 契约一致)
    if (typeof mod.run !== 'function') {
      throw new Error('script does not export a run() function');
    }
    loaded = { run: mod.run };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * 执行:调用最近一次 load 的 run(args)。
 * 严格校验返回值必须是 MCP 标准的 { content: [...] } 结构。
 */
async function handleExecute(args: Record<string, unknown>): Promise<{ content: unknown[] }> {
  if (!loaded?.run) throw new Error('script not loaded');
  const out = await loaded.run(args);
  if (!out || !Array.isArray(out.content)) {
    throw new Error('run() must return { content: [...] }');
  }
  return out;
}

/**
 * 消息主循环。所有异常统一 catch 成 { ok: false, error } 结构回传主线程,
 * 保证 SandboxHost 侧的 Promise 一定会 resolve 或 reject,不会挂死。
 */
self.addEventListener('message', (e: MessageEvent<InMessage>) => {
  const msg = e.data;
  void (async () => {
    try {
      if (msg.type === 'load') {
        await handleLoad(msg.source);
        (self as unknown as Worker).postMessage({ id: msg.id, ok: true, result: { content: [] } });
      } else if (msg.type === 'execute') {
        const r = await handleExecute(msg.args);
        (self as unknown as Worker).postMessage({ id: msg.id, ok: true, result: r });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      (self as unknown as Worker).postMessage({
        id: msg.id,
        ok: false,
        error: { code: 'SANDBOX_ERROR', message },
      });
    }
  })();
});
