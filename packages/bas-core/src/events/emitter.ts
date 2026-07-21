/**
 * TypedEmitter —— 强类型事件发射器。
 *
 * 为什么 V1 就自研而不用 mitt / EventEmitter3:
 * - 需要用泛型把事件名到 payload 的映射固化到类型上,消费方 emit/on
 *   时能得到编译期检查
 * - 依赖越少,后续打包体积越可控
 *
 * 用法:
 *   interface Events { foo: { x: number }; bar: void }
 *   const bus = new TypedEmitter<Events>()
 *   bus.on('foo', ({x}) => ...) // x 是 number
 */

/** 单个 handler 的签名。用私有类型别名统一书写。 */
type Handler<T> = (payload: T) => void;

export class TypedEmitter<TEvents extends Record<string, unknown>> {
  /**
   * 用 Set 保存 handler,天然去重,并支持 O(1) 移除。
   * 泛型信息在这一层被抹掉(存 Handler<unknown>),
   * 在 emit / on 边界处再 cast 回具体 payload 类型。
   */
  private readonly handlers = new Map<keyof TEvents, Set<Handler<unknown>>>();

  /**
   * 订阅事件。返回一个函数,调用它等价于 off(name, handler)。
   * 这个"返回 disposer"模式让消费者写起来更顺:
   *   useEffect(() => bus.on('foo', h), [])
   */
  on<K extends keyof TEvents>(name: K, handler: Handler<TEvents[K]>): () => void {
    let set = this.handlers.get(name);
    if (!set) {
      set = new Set();
      this.handlers.set(name, set);
    }
    set.add(handler as Handler<unknown>);
    return () => this.off(name, handler);
  }

  /** 取消订阅。handler 必须是当初注册的**同一个引用**。 */
  off<K extends keyof TEvents>(name: K, handler: Handler<TEvents[K]>): void {
    this.handlers.get(name)?.delete(handler as Handler<unknown>);
  }

  /**
   * 同步派发。V1 简化实现:不 try/catch handler 里的异常,
   * 让错误冒泡到调用者(便于测试时暴露问题);
   * 生产环境需要隔离时,消费方自己在 handler 里做 try/catch。
   */
  emit<K extends keyof TEvents>(name: K, payload: TEvents[K]): void {
    const set = this.handlers.get(name);
    if (!set) return;
    for (const h of set) {
      (h as Handler<TEvents[K]>)(payload);
    }
  }
}
