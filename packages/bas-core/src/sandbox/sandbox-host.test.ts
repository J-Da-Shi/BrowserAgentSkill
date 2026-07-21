/**
 * SandboxHost 单元测试。
 *
 * 用一个 FakeWorker 假冒真实 Web Worker,验证:
 * - load + execute happy path,能正确把消息路由回原始 Promise
 * - 载入脚本失败(FakeWorker 里"throw-on-load"哨兵)时抛 SandboxError
 * - 未 load 就 execute 抛错(NOT_LOADED)
 *
 * FakeWorker 用 new Function 把 skill 源码里的 export async function run
 * 改写成 exports.run 赋值,模拟 Worker 里的动态 import 效果。
 */
import { describe, it, expect } from 'vitest';
import { SandboxHost, SandboxError } from './sandbox-host';

interface InMessage {
  id: string;
  type: 'load' | 'execute';
  source?: string;
  args?: Record<string, unknown>;
}

/**
 * 用 postMessage/addEventListener 的最小实现模仿 Worker,
 * 让 SandboxHost 不必真的启动一个线程也能被测。
 */
class FakeWorker {
  onmessage: ((e: MessageEvent) => void) | null = null;
  private script: { run?: (a: Record<string, unknown>) => Promise<unknown> } | null = null;

  postMessage(msg: InMessage) {
    queueMicrotask(async () => {
      try {
        if (msg.type === 'load') {
          const src = msg.source!;
          // 用哨兵字符串触发"载入失败"分支
          if (src.includes('throw-on-load')) throw new Error('bad script');
          // 把 ES module 语法改写成 exports 赋值,让 Function 构造器能吃下去
          const mod = new Function(`
            const exports = {};
            ${src.replace(/export async function run/, 'exports.run = async function')}
            return exports;
          `)();
          this.script = mod;
          this.onmessage?.(new MessageEvent('message', {
            data: { id: msg.id, ok: true, result: { content: [] } },
          }));
        } else {
          const out = await this.script!.run!(msg.args ?? {});
          this.onmessage?.(new MessageEvent('message', {
            data: { id: msg.id, ok: true, result: out },
          }));
        }
      } catch (e) {
        this.onmessage?.(new MessageEvent('message', {
          data: {
            id: msg.id,
            ok: false,
            error: { code: 'SANDBOX_ERROR', message: (e as Error).message },
          },
        }));
      }
    });
  }

  terminate() {}
  addEventListener(type: string, listener: (e: MessageEvent) => void) {
    if (type === 'message') this.onmessage = listener;
  }
  removeEventListener() {}
}

describe('SandboxHost', () => {
  const factory = () => new FakeWorker() as unknown as Worker;

  it('load + execute 返回结果', async () => {
    const host = new SandboxHost(factory);
    const src = `export async function run(args) {
      return { content: [{ type: 'text', data: 'hi ' + args.name }] };
    }`;
    await host.load('s1', src);
    const r = await host.execute('s1', { name: 'jack' });
    expect(r.content[0]).toEqual({ type: 'text', data: 'hi jack' });
    host.dispose();
  });

  it('script 加载出错抛 SandboxError', async () => {
    const host = new SandboxHost(factory);
    await expect(host.load('bad', 'throw-on-load')).rejects.toThrow(SandboxError);
    host.dispose();
  });

  it('未 load 直接 execute 抛错', async () => {
    const host = new SandboxHost(factory);
    await expect(host.execute('nope', {})).rejects.toThrow(SandboxError);
    host.dispose();
  });
});
