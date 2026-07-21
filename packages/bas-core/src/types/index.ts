/**
 * @bas/core 的公共类型定义。
 *
 * 只放共享 TS 接口和类型,不含运行逻辑。所有类型都用 readonly 标注,
 * 让外部消费者在类型层面感知到"内部数据结构不应被修改"。
 */

/**
 * SKILL.md 顶层 YAML frontmatter 结构。
 *
 * 是"渐进式披露"里最轻量的一层:LLM 在 route 阶段只看到这个,
 * 不会加载 Markdown 正文和 scripts,以节省上下文。
 */
export interface SkillMetadata {
  /** skill 唯一名称,如 "calculator"。用来在 catalog 里做主键。 */
  readonly name: string;
  /** 一句话说明这个 skill 做什么。LLM route 时的关键判据。 */
  readonly description: string;
  /** 语义化版本号,方便未来做 skill 依赖或升级判断。 */
  readonly version: string;
  /** 分类(tools / data / forms / ...),影响 UI 分组;可选。 */
  readonly category?: string;
  /** 自由标签,供 UI 过滤和搜索;可选。 */
  readonly tags?: readonly string[];
}

/**
 * skill 目录扫描的产物 —— 一行"目录里存在这个 skill"的记录。
 *
 * 只带元数据 + 磁盘路径 + 少量结构标记,不含正文或脚本,方便
 * 一次性列出上百个 skill 而不炸上下文。
 */
export interface SkillEntry {
  /** 来自 metadata.name,提到根,便于快速定位。 */
  readonly name: string;
  /** 相对 storage root 的目录路径,如 "skills/tools/calculator"。 */
  readonly path: string;
  /** 冗余存 description,让 UI 不必展开 metadata 就能拿到。 */
  readonly description: string;
  /** 是否包含 scripts/ 子目录 —— 判断"是否可执行"。 */
  readonly hasScripts: boolean;
  /** 是否包含 references/ 子目录 —— 判断"是否有额外资源"。 */
  readonly hasReferences: boolean;
  /** 完整的 metadata,保留原始信息以便扩展消费。 */
  readonly metadata: SkillMetadata;
}

/**
 * discover 的返回值。用对象包一层是为了未来加分页 / total / cursor
 * 之类字段时无需破坏调用方。
 */
export interface SkillCatalog {
  readonly entries: readonly SkillEntry[];
}

/**
 * 单个 skill 脚本文件。V1 每个 skill 通常只有一个 run.ts,
 * 结构留成数组是为了未来支持多脚本(如 install.ts / uninstall.ts)。
 */
export interface SkillScript {
  /** 脚本文件名,不含路径,如 "run.ts"。 */
  readonly filename: string;
  /** 原始源码文本 —— 会作为字符串传给 Worker sandbox 执行。 */
  readonly source: string;
}

/**
 * skill 完整文档 —— "渐进式披露"里第二层加载的内容。
 *
 * 只有当 LLM 通过 route 选中某个 skill 后,才会调 readSkillDocument 读整份,
 * 再喂给 plan 阶段决定 script 和参数。
 */
export interface SkillDocument {
  readonly metadata: SkillMetadata;
  /** Markdown 正文(YAML frontmatter 已剥离),供 LLM 学习 skill 用法。 */
  readonly body: string;
  readonly scripts: readonly SkillScript[];
  /** references/ 目录下的文件名列表(不预读内容,按需再读)。 */
  readonly references: readonly string[];
  /** assets/ 目录下的文件名列表(图标等)。 */
  readonly assets: readonly string[];
}

/** 校验问题的严重等级。error 会让 ok=false,warn 只是提醒。 */
export type ValidationLevel = 'error' | 'warn';

/** 单条校验问题。path 用来指出问题出在哪个文件/字段。 */
export interface ValidationIssue {
  readonly level: ValidationLevel;
  readonly path: string;
  readonly message: string;
}

/** validate 的完整报告 —— ok 只反映"有没有 error",warn 不影响 ok。 */
export interface ValidationReport {
  readonly ok: boolean;
  readonly issues: readonly ValidationIssue[];
}

/**
 * install() 完成后返回的清单条目。
 *
 * V1 只用来做展示,V2 会在这个基础上支持 uninstall / update 校验。
 */
export interface InstalledSkillManifest {
  readonly name: string;
  /** ISO 时间字符串,记录安装时机。 */
  readonly installedAt: string;
  /** 完整性摘要(如 sha256),用来检测是否被篡改。 */
  readonly integrity: { readonly digest: string };
}

/**
 * 单条执行轨迹。run() 会在每个阶段(route / read / plan / execute)
 * 追加一条,供 UI 做"分析中/执行中"反馈或用于事后调试。
 */
export interface TraceEntry {
  /** 阶段名,如 "route" / "plan" / "execute"。 */
  readonly step: string;
  /** 阶段开始时的时间戳(performance.now() 或 Date.now())。 */
  readonly ts: number;
  /** 阶段耗时(毫秒),便于识别性能瓶颈。 */
  readonly durationMs: number;
  /** 附加数据,不同阶段结构不同,故为 unknown。 */
  readonly data?: unknown;
}

/** MCP 内容分片的类型枚举。text 给用户看,json 结构化,error 用来包错误。 */
export type McpContentType = 'text' | 'json' | 'error';

/**
 * 单个 MCP content 分片。skill 的 run() 必须返回 { content: McpContent[] }。
 *
 * 用 MCP 兼容结构而不是自定义,是为了未来接入 MCP server / 直接和 Claude Desktop
 * 互通时零转换成本。
 */
export interface McpContent {
  readonly type: McpContentType;
  readonly data: unknown;
}

/**
 * runtime.run() 的完整返回。status 用来分发:
 * - completed:正常结束,消费 result.content
 * - failed:失败,读 error.code / message
 * - awaiting-input:等待用户补参数(V1 预留,当前不会实际触发)
 */
export interface RuntimeRunResult {
  readonly status: 'completed' | 'failed' | 'awaiting-input';
  /** 实际执行的 skill 名。route 阶段就失败时为 null。 */
  readonly skillUsed: string | null;
  readonly result: { readonly content: readonly McpContent[] };
  readonly trace: readonly TraceEntry[];
  readonly error?: { readonly code: string; readonly message: string };
}
