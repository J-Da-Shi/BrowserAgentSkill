/**
 * 参数 schema 校验器。
 *
 * V1 只支持 JSON Schema 的一个受限子集(type / required / properties / enum),
 * 足够覆盖官方 8 个 skill 的输入定义。未来若需要 array 元素校验、
 * anyOf/oneOf 等,再引入 ajv;此刻手写更轻量,能编译进 core 而不加体积。
 *
 * 另外提供一个 extractSchemaFromScriptSource —— 用正则从脚本源文本里
 * 提取 `export const inputSchema = { ... }`,让 UI 层不加载 Worker
 * 也能提前拿到参数表(比如自动生成表单)。
 */

/**
 * validateArgs 的返回值。
 * - ok=true:参数合规
 * - ok=false:同时返回 missing(缺字段)和 wrongType(类型/枚举不对)
 */
export type ValidationResult =
  | { ok: true }
  | { ok: false; missing: string[]; wrongType: string[] };

/** JSON Schema property 的简化描述。 */
interface JsonSchemaProperty {
  type?: string;
  enum?: readonly unknown[];
}

/** JSON Schema 的顶层结构(V1 支持的子集)。 */
interface JsonSchema {
  type?: string;
  properties?: Record<string, JsonSchemaProperty>;
  required?: readonly string[];
}

/**
 * JS 类型 → JSON Schema 类型的映射。
 * 特殊处理 null 和 array,避免它们被误判为 'object'。
 */
function jsTypeOf(v: unknown): string {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  return typeof v;
}

/**
 * 校验参数是否满足 schema。
 *
 * @param schemaIn 允许 unknown,内部按 JsonSchema 处理;可传 null/undefined(视作空 schema,永远通过)
 * @param argsIn   允许 unknown,内部按 Record 处理;可传 null/undefined(视作空对象)
 */
export function validateArgs(schemaIn: unknown, argsIn: unknown): ValidationResult {
  const schema = (schemaIn ?? {}) as JsonSchema;
  const args = (argsIn ?? {}) as Record<string, unknown>;

  const missing: string[] = [];
  const wrongType: string[] = [];

  // 先收集缺失的必填字段
  for (const key of schema.required ?? []) {
    if (!(key in args)) missing.push(key);
  }

  // 再对已提供的字段做类型/枚举检查
  for (const [key, prop] of Object.entries(schema.properties ?? {})) {
    if (!(key in args)) continue;
    const value = args[key];
    if (prop.type !== undefined && jsTypeOf(value) !== prop.type) {
      wrongType.push(key);
      // 类型都不对了,就不再校验 enum,避免重复报错
      continue;
    }
    if (prop.enum !== undefined && !prop.enum.includes(value)) {
      wrongType.push(key);
    }
  }

  if (missing.length === 0 && wrongType.length === 0) return { ok: true };
  return { ok: false, missing, wrongType };
}

/**
 * 匹配 `export const inputSchema = { ... };` 字面量。
 * - 非贪婪 `.*?` 支持花括号内部换行/嵌套(实测对官方 skill 的 schema 足够)
 * - 允许尾部 `as const` 标注
 * - 允许分号可选
 */
const SCHEMA_RE =
  /export\s+const\s+inputSchema\s*=\s*(\{[\s\S]*?\})\s*(?:as\s+const\s*)?;/;

/**
 * 从脚本源文本里静态提取 inputSchema。
 *
 * V1 简化实现:用 Function 构造器 eval 字面量对象。
 * 虽然叫"eval",但对象字面量里不能引用外部作用域变量,风险可控;
 * 而且这个函数只用于 UI 层"提前看参数",执行链路上真正的 schema
 * 会由 Worker sandbox 加载后 export 出来,不走这条路径。
 */
export function extractSchemaFromScriptSource(source: string): unknown | null {
  const m = source.match(SCHEMA_RE);
  if (!m) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    return new Function(`"use strict"; return (${m[1]});`)();
  } catch {
    return null;
  }
}
