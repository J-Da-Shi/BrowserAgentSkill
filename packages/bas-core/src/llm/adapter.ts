/**
 * LlmAdapter —— BYO LLM 接口(V1 的 LLM 策略,决策 4-A)。
 *
 * V1 不预置任何 OpenAI/Claude 具体实现,让用户自己带 LLM 进来。
 * 从"BYO"出发的抽象最干净:V2 内置 WebLLM/Gemini Nano 时只需
 * 塞一个新实现,架构完全不改。
 *
 * 拆成 route + plan 两阶段是"渐进式披露"的落点:
 * - route:只喂顶层元数据(metadata),节省上下文
 * - plan :匹配后再喂完整 SkillDocument,精细决策
 */
import type { SkillMetadata, SkillDocument } from '../types/index.js';

/** route 的输入。availableSkills 只含元数据,注意不是完整文档。 */
export interface RouteInput {
  readonly userMessage: string;
  readonly availableSkills: readonly SkillMetadata[];
}

/**
 * route 的输出。
 * - skillName=null 表示"没有合适 skill",runtime.run 会以 NO_SKILL_MATCHED 返回
 * - missingParams(可选)让 LLM 表达"该用哪个 skill 知道,但还差参数",
 *   V1 暂不消费,预留给 V2 awaiting-input 状态使用
 */
export interface RouteResult {
  readonly skillName: string | null;
  readonly args: Record<string, unknown>;
  readonly missingParams?: readonly string[];
}

/** plan 的输入。会拿到 skill 的完整文档(body / scripts 都齐全)。 */
export interface PlanInput {
  readonly userMessage: string;
  readonly skillDocument: SkillDocument;
  /** 未来对话上下文;V1 未使用,预留。 */
  readonly conversationContext?: string;
}

/** plan 的输出:确定要跑哪个脚本、以什么参数。 */
export interface PlanResult {
  readonly scriptToRun: string;
  readonly args: Record<string, unknown>;
}

/**
 * BYO LLM 契约。用户实现这个接口后,通过 WebSkillRuntime 的 llm
 * 参数注入即可。examples/ 里会提供 OpenAIAdapter 作为参考实现。
 */
export interface LlmAdapter {
  route(input: RouteInput): Promise<RouteResult>;
  plan(input: PlanInput): Promise<PlanResult>;
}

/**
 * MockLlmAdapter 的路由/规划规则。
 * - keyword:匹配 userMessage(包含关系)
 * - skillName / script / args:命中时返回给 runtime
 */
export interface MockRule {
  keyword: string;
  skillName: string;
  script?: string;
  args?: Record<string, unknown>;
}

/**
 * MockLlmAdapter —— 基于关键字规则的假 LLM,专供测试和 CI 使用。
 *
 * 命中第一条规则就返回;没命中的 route 返回 null,没命中的 plan
 * 返回 run.ts + {}(让测试即使没配 plan 规则也能跑到 sandbox 那步)。
 */
export class MockLlmAdapter implements LlmAdapter {
  constructor(private readonly rules: readonly MockRule[]) {}

  async route({ userMessage }: RouteInput): Promise<RouteResult> {
    for (const r of this.rules) {
      if (userMessage.includes(r.keyword)) {
        return { skillName: r.skillName, args: r.args ?? {} };
      }
    }
    return { skillName: null, args: {} };
  }

  async plan({ userMessage, skillDocument }: PlanInput): Promise<PlanResult> {
    // plan 阶段还要求 skillName 与当前文档一致,避免拿错规则
    for (const r of this.rules) {
      if (userMessage.includes(r.keyword) && r.skillName === skillDocument.metadata.name) {
        return { scriptToRun: r.script ?? 'run.ts', args: r.args ?? {} };
      }
    }
    return { scriptToRun: 'run.ts', args: {} };
  }
}
