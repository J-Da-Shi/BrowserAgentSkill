/**
 * executeRun —— 把 demo 里那 6 步手工流程抽成一个函数。
 *
 * ⚠️ 读这份代码的对照方法:
 *    每一步的注释都对应 __demo__/e2e-walkthrough.test.ts 里的一个「───」分隔块。
 *    Demo 里手工调 discover / llm.route / readSkillDocument / llm.plan / sandbox
 *    的顺序,就是这里 executeRun 内部的顺序。
 *
 * 为什么要抽成函数?
 * - Demo 是"给人看",executeRun 是"给 WebSkillRuntime 类调用"。
 * - 拆成纯函数(依赖通过 RunDeps 显式注入)最好测,任何依赖都能替换。
 */
import type { SkillCatalog, RuntimeRunResult, TraceEntry, McpContent } from '../types/index.js';
import type { StorageAdapter } from '../storage/opfs-adapter.js';
import type { LlmAdapter } from '../llm/adapter.js';
import type { SandboxHost } from '../sandbox/sandbox-host.js';
import type { TypedEmitter } from '../events/emitter.js';
import { readSkillDocument } from './discover.js';

/**
 * 运行时会发出的事件表。UI 层订阅这些做"分析中/执行中/完成"提示。
 * 与 TypedEmitter 泛型配合使用,消费者能得到强类型 payload。
 *
 * 用 type 而非 interface,是为了让 TS 认为它满足 Record<string, unknown>
 * 的索引签名约束(interface 版本会被 TS 严格拒绝)。
 */
export type RuntimeEvents = {
  /** 开始处理用户消息(还没决定用哪个 skill)。 */
  routing: { userMessage: string };
  /** LLM 已经选出目标 skill。 */
  'skill-selected': { skillName: string };
  /** 即将进入 sandbox 执行。 */
  executing: { skillName: string; script: string };
  /** route 未命中,进入 chat 兜底(仅在 chatFallback=true 时触发)。 */
  chatting: { userMessage: string };
  /** 执行成功,拿到 MCP content。 */
  completed: { result: { content: readonly McpContent[] } };
  /** 任意阶段失败。error.code 用来分发错误处理。 */
  error: { error: { code: string; message: string } };
};

/**
 * executeRun 的依赖包。用显式依赖注入的方式而不是"到处 import 单例",
 * 好处:测试时可以整包替换,不用打补丁 mock。
 */
export interface RunDeps {
  readonly storage: StorageAdapter;
  readonly catalog: SkillCatalog;
  readonly llm: LlmAdapter;
  readonly sandbox: SandboxHost;
  readonly emitter: TypedEmitter<RuntimeEvents>;
  readonly rootDir: string;
  /**
   * 是否启用 chat 兜底(T16 新增)。
   * - false / undefined:route 返回 null 时以 NO_SKILL_MATCHED 失败(V1 原行为)
   * - true:route 返回 null 时调用 llm.chat 生成自然语言回复,
   *        并以 status='completed' 返回。若 llm 未实现 chat,依然按失败处理。
   */
  readonly chatFallback?: boolean;
}

/** 拿"现在的时间"。浏览器优先用 performance.now,更精细。 */
function now(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

/** 一行代码封装 "开始 → 结束 → 打耗时" 的 TraceEntry。 */
function step(name: string, start: number, data?: unknown): TraceEntry {
  return { step: name, ts: start, durationMs: now() - start, data };
}

/**
 * 完整的 6 步流水线。返回值总是 RuntimeRunResult,不抛异常
 * (即使内部出错也包成 status='failed' + error 返回)。这样上层
 * UI 拿到结果后能一路走完 render,无需再套 try/catch。
 */
export async function executeRun(
  deps: RunDeps,
  userMessage: string,
): Promise<RuntimeRunResult> {
  const trace: TraceEntry[] = [];

  // ── 步骤 1:routing(开始) ─────────────────────────────
  // 对应 demo 的「步骤 2:llm.route」的开头。UI 拿到这个事件后
  // 可以显示"分析中..."。
  deps.emitter.emit('routing', { userMessage });
  const t0 = now();
  const routed = await deps.llm.route({
    userMessage,
    availableSkills: deps.catalog.entries.map((e) => e.metadata),
  });
  trace.push(step('route', t0, { skillName: routed.skillName }));

  // LLM 说没合适 skill —— 分两种处理路径
  if (!routed.skillName) {
    // ── 路径 A:开启了 chatFallback 且 llm 实现了 chat → 兜底聊天
    if (deps.chatFallback && typeof deps.llm.chat === 'function') {
      deps.emitter.emit('chatting', { userMessage });
      const tChat = now();
      try {
        const reply = await deps.llm.chat({ userMessage });
        trace.push(step('chat', tChat));
        const content: McpContent[] = [
          // 用普通的 text 类型;UI 层若需要区分,可以看 skillUsed=null
          // (即"结果不是来自 skill,是聊天兜底")
          { type: 'text', data: reply },
        ];
        deps.emitter.emit('completed', { result: { content } });
        return {
          status: 'completed',
          skillUsed: null,
          result: { content },
          trace,
        };
      } catch (e) {
        // chat 自己炸了,退回失败流程,给业务层一个明确错误码
        const message = e instanceof Error ? e.message : String(e);
        const error = { code: 'CHAT_FAILED', message };
        deps.emitter.emit('error', { error });
        return { status: 'failed', skillUsed: null, result: { content: [] }, trace, error };
      }
    }

    // ── 路径 B:没开 chatFallback,或 llm 没实现 chat → 走 V1 原失败流程
    const error = { code: 'NO_SKILL_MATCHED', message: '未匹配到合适的 skill' };
    deps.emitter.emit('error', { error });
    return {
      status: 'failed',
      skillUsed: null,
      result: { content: [] },
      trace,
      error,
    };
  }

  // ── 步骤 2:skill-selected(找到目标) ─────────────────
  // 从 catalog 里定位到 skill entry。理论上 llm.route 返回的
  // skillName 必然在 catalog 里,但防御性检查一次,避免 LLM 幻觉。
  const entry = deps.catalog.entries.find((e) => e.metadata.name === routed.skillName);
  if (!entry) {
    const error = {
      code: 'SKILL_NOT_FOUND',
      message: `catalog 里没有 skill "${routed.skillName}"`,
    };
    deps.emitter.emit('error', { error });
    return { status: 'failed', skillUsed: null, result: { content: [] }, trace, error };
  }
  deps.emitter.emit('skill-selected', { skillName: entry.metadata.name });

  // ── 步骤 3:加载完整文档 ──────────────────────────────
  // 对应 demo 的「步骤 3:readSkillDocument」。渐进披露第二层
  // 在这一步展开(前面 llm.route 只看了元数据)。
  const t1 = now();
  const doc = await readSkillDocument(deps.storage, entry.path);
  trace.push(step('read-document', t1));

  // ── 步骤 4:plan(定脚本 + 参数) ──────────────────────
  // 对应 demo 的「步骤 4:llm.plan」。此时 LLM 拿到完整 SKILL.md
  // 正文和 scripts 列表,可以精细决策。
  const t2 = now();
  const plan = await deps.llm.plan({ userMessage, skillDocument: doc });
  trace.push(step('plan', t2, { scriptToRun: plan.scriptToRun }));

  // ── 步骤 5:sandbox 执行 ──────────────────────────────
  // 先定位脚本(LLM 有可能挑一个不存在的名字,防御处理)
  const script = doc.scripts.find((s) => s.filename === plan.scriptToRun);
  if (!script) {
    const error = {
      code: 'SCRIPT_NOT_FOUND',
      message: `skill "${entry.metadata.name}" 没有脚本 "${plan.scriptToRun}"`,
    };
    deps.emitter.emit('error', { error });
    return {
      status: 'failed',
      skillUsed: entry.metadata.name,
      result: { content: [] },
      trace,
      error,
    };
  }

  deps.emitter.emit('executing', {
    skillName: entry.metadata.name,
    script: plan.scriptToRun,
  });

  // sandbox 用 "skill 名 + 脚本文件名" 作为唯一 id,避免不同 skill
  // 的同名脚本互相覆盖。
  const scriptKey = `${entry.metadata.name}/${plan.scriptToRun}`;
  const t3 = now();
  try {
    await deps.sandbox.load(scriptKey, script.source);
    const out = await deps.sandbox.execute(scriptKey, plan.args);
    trace.push(step('execute', t3));

    // ── 步骤 6:completed(收尾) ───────────────────────
    deps.emitter.emit('completed', { result: out });
    return {
      status: 'completed',
      skillUsed: entry.metadata.name,
      result: out,
      trace,
    };
  } catch (e) {
    // Worker 里的运行时异常在这里被兜住 —— 用户拿到的是结构化错误,
    // 而不是被扔出的 Promise reject。
    const message = e instanceof Error ? e.message : String(e);
    const error = { code: 'EXECUTION_FAILED', message };
    deps.emitter.emit('error', { error });
    return {
      status: 'failed',
      skillUsed: entry.metadata.name,
      result: { content: [] },
      trace,
      error,
    };
  }
}
