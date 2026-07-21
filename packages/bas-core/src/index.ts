/**
 * @bas/core 包对外唯一入口 —— 聚合导出所有公开 API。
 *
 * 消费者只从 '@bas/core' 直接 import,不用关心内部目录结构。
 * 各子模块的深路径(如 './sandbox/sandbox-host')视为内部实现细节,
 * 不承诺 API 稳定。
 */

/** 包版本号。运行时可读,调试时可以确认加载的是哪个版本。 */
export const VERSION = '0.0.1';

// ─── 门面类 ─────────────────────────────────────────────
export { WebSkillRuntime, type WebSkillRuntimeConfig } from './WebSkillRuntime.js';

// ─── 公共类型 ───────────────────────────────────────────
export type {
  SkillMetadata,
  SkillEntry,
  SkillCatalog,
  SkillScript,
  SkillDocument,
  ValidationLevel,
  ValidationIssue,
  ValidationReport,
  InstalledSkillManifest,
  TraceEntry,
  McpContentType,
  McpContent,
  RuntimeRunResult,
} from './types/index.js';

// ─── SKILL.md 解析器 ────────────────────────────────────
export {
  parseSkillMd,
  SkillMdParseError,
} from './loader/skill-md-parser.js';

// ─── 存储 ──────────────────────────────────────────────
export {
  OpfsAdapter,
  StorageNotFoundError,
  type StorageAdapter,
} from './storage/opfs-adapter.js';

export { MemoryAdapter } from './storage/memory-adapter.js';

// ─── Schema 校验 ────────────────────────────────────────
export {
  validateArgs,
  extractSchemaFromScriptSource,
  type ValidationResult,
} from './schema/validator.js';

// ─── 沙箱 ──────────────────────────────────────────────
export {
  SandboxHost,
  SandboxError,
} from './sandbox/sandbox-host.js';

// ─── LLM 适配器 ─────────────────────────────────────────
export {
  MockLlmAdapter,
  type LlmAdapter,
  type RouteInput,
  type RouteResult,
  type PlanInput,
  type PlanResult,
  type ChatInput,
  type MockRule,
  type MockChatRule,
} from './llm/adapter.js';

// ─── 事件系统 ──────────────────────────────────────────
export { TypedEmitter } from './events/emitter.js';

// ─── Runtime 底层函数(高级用户/自定义封装) ─────────────
export {
  discoverSkills,
  readSkillDocument,
} from './runtime/discover.js';

export {
  executeRun,
  type RuntimeEvents,
  type RunDeps,
} from './runtime/run.js';
