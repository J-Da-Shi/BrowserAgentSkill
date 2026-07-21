/**
 * SKILL.md 解析器 —— 把一份 SKILL.md 文本拆成 { metadata, body }。
 *
 * 定位:渐进式披露的"第一层入口"。发现 skill 时只需读 SKILL.md,
 * 就能拿到 metadata 供 LLM 路由;需要执行时再回来读 body 和 scripts。
 *
 * 硬性契约(和 SkillMetadata 类型一致):
 * - 必须有 YAML frontmatter
 * - name / description / version 三个字段必填且必须为非空字符串
 * - category 可选字符串;tags 可选字符串数组
 *
 * 不做的事:
 * - 不做 semver 语法校验(V2 再加)
 * - 不校验 name 是否与目录名一致(交给上层 discover 处理)
 */
import matter from 'gray-matter';
import type { SkillMetadata } from '../types/index.js';

/**
 * SKILL.md 解析失败时抛出的错误。用独立错误类而不是 Error,
 * 便于上层用 instanceof 精准区分"文件不是合法 skill"和其他 IO 错误。
 */
export class SkillMdParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SkillMdParseError';
  }
}

/**
 * 解析 SKILL.md 源文本。
 *
 * @param source 原始 SKILL.md 文本(含 YAML frontmatter 和 Markdown 正文)
 * @returns 解析后的 { metadata, body }
 * @throws SkillMdParseError 当 frontmatter 缺失或必填字段不合法时
 */
export function parseSkillMd(source: string): {
  metadata: SkillMetadata;
  body: string;
} {
  // gray-matter 会自动拆出 --- 之间的 YAML 和后面的正文
  const parsed = matter(source);
  const fm = parsed.data as Record<string, unknown>;

  // 没有 frontmatter 时,gray-matter 返回空对象;我们视为非法
  if (!fm || Object.keys(fm).length === 0) {
    throw new SkillMdParseError('SKILL.md 缺少 YAML frontmatter');
  }

  // 三个必填字段必须都是非空字符串,否则报错并指出具体是哪个字段
  const required = ['name', 'description', 'version'] as const;
  for (const key of required) {
    if (typeof fm[key] !== 'string' || (fm[key] as string).trim() === '') {
      throw new SkillMdParseError(`SKILL.md frontmatter 缺少必填字段 "${key}"`);
    }
  }

  // 组装 metadata:tags 过滤掉非字符串,保证输出类型稳定
  const metadata: SkillMetadata = {
    name: fm.name as string,
    description: fm.description as string,
    version: fm.version as string,
    category: typeof fm.category === 'string' ? fm.category : undefined,
    tags: Array.isArray(fm.tags)
      ? (fm.tags.filter((t) => typeof t === 'string') as string[])
      : undefined,
  };

  return { metadata, body: parsed.content };
}
