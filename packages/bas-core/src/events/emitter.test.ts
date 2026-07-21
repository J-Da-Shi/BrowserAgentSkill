/**
 * TypedEmitter 单元测试。
 *
 * 关注四点行为契约:
 * 1. on/emit 能正确传递 payload
 * 2. on 返回的取消函数能取消订阅
 * 3. off 也能取消(等价)
 * 4. 同一事件多个 handler 都被触发
 */
import { describe, it, expect, vi } from 'vitest';
import { TypedEmitter } from './emitter';

/** 一个演示用的事件表:hello 带 payload,bye 无 payload。 */
interface E {
  hello: { name: string };
  bye: void;
}

describe('TypedEmitter', () => {
  it('on/emit 传递 payload', () => {
    const e = new TypedEmitter<E>();
    const h = vi.fn();
    e.on('hello', h);
    e.emit('hello', { name: 'jack' });
    expect(h).toHaveBeenCalledWith({ name: 'jack' });
  });

  it('on 返回的函数能取消订阅', () => {
    const e = new TypedEmitter<E>();
    const h = vi.fn();
    const off = e.on('hello', h);
    off();
    e.emit('hello', { name: 'x' });
    expect(h).not.toHaveBeenCalled();
  });

  it('off 也能取消', () => {
    const e = new TypedEmitter<E>();
    const h = vi.fn();
    e.on('hello', h);
    e.off('hello', h);
    e.emit('hello', { name: 'x' });
    expect(h).not.toHaveBeenCalled();
  });

  it('多个 handler 都会触发', () => {
    const e = new TypedEmitter<E>();
    const h1 = vi.fn();
    const h2 = vi.fn();
    e.on('hello', h1);
    e.on('hello', h2);
    e.emit('hello', { name: 'y' });
    expect(h1).toHaveBeenCalledTimes(1);
    expect(h2).toHaveBeenCalledTimes(1);
  });
});
