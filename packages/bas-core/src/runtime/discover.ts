/**
 * Runtime 层的 discover / readSkillDocument。
 *
 * 定位:渐进式披露的两级入口。
 * - discoverSkills:遍历 storage,组装出只带元数据的 SkillCatalog。
 *   这是 route 阶段喂给 LLM 的**轻量清单**,不含 body 和 scripts。
 * - readSkillDocument:被 LLM 选中后,再单独读整份内容供 plan 阶段用。
 *
 * 目录约定 —— 支持"扁平"和"按类别分类"两种,深度最多 2 层:
 *   rootDir/<skill>/SKILL.md
 *   rootDir/<category>/<skill>/SKILL.md
 *
 * 单个 skill 目录出错(SKILL.md 非法、文件缺失)时,discover 只跳过它,
 * 不抛整体错误 —— 让"一个坏 skill 拖垮整个目录扫描"这种事不会发生。
 */
import type { SkillCatalog, SkillEntry, SkillDocument, SkillScript } from '../types/index.js';
import type { StorageAdapter } from '../storage/opfs-adapter.js';
import { StorageNotFoundError } from '../storage/opfs-adapter.js';
import { parseSkillMd, SkillMdParseError } from '../loader/skill-md-parser.js';

/**
 * 尝试把某个目录当成 skill 目录读一次。
 * - 成功:返回 SkillEntry
 * - 目录里没有 SKILL.md 或格式非法:返回 null(不抛,让上层跳过)
 * - 其它 IO 错误:抛出,让上层感知系统性问题
 */
async function tryReadSkillEntry(
  storage: StorageAdapter,
  dir: string,
): Promise<SkillEntry | null> {
  try {
    const mdPath = `${dir}/SKILL.md`;
    const src = await storage.readText(mdPath);
    const { metadata } = parseSkillMd(src);
    // list 出来的直接子项 → 用来判断是否含 scripts/references 子目录
    const items = await storage.list(dir);
    return {
      name: metadata.name,
      path: dir,
      description: metadata.description,
      hasScripts: items.includes('scripts'),
      hasReferences: items.includes('references'),
      metadata,
    };
  } catch (e) {
    // 两种"这不是 skill"的信号:文件不存在 / 内容不合规
    if (e instanceof StorageNotFoundError || e instanceof SkillMdParseError) return null;
    throw e;
  }
}

/**
 * 扫描 rootDir。先尝试把每个直接子目录当作扁平 skill;
 * 不行的话,再当作"category 目录"下探一层。
 */
export async function discoverSkills(
  storage: StorageAdapter,
  rootDir: string,
): Promise<SkillCatalog> {
  const entries: SkillEntry[] = [];
  const topItems = await storage.list(rootDir);
  for (const item of topItems) {
    const childDir = `${rootDir}/${item}`;
    // 第一层:childDir 直接就是 skill 目录?
    const asSkill = await tryReadSkillEntry(storage, childDir);
    if (asSkill) {
      entries.push(asSkill);
      continue;
    }
    // 第二层:childDir 是 category,下探到每个孙目录
    const subItems = await storage.list(childDir);
    for (const sub of subItems) {
      const grandDir = `${childDir}/${sub}`;
      const asSubSkill = await tryReadSkillEntry(storage, grandDir);
      if (asSubSkill) entries.push(asSubSkill);
    }
  }
  return { entries };
}

/**
 * list() 的软失败版:目录不存在返回空数组,不抛。
 * 用在读 scripts/references/assets 这类"可有可无"的子目录上。
 */
async function listOrEmpty(storage: StorageAdapter, dir: string): Promise<string[]> {
  try {
    return await storage.list(dir);
  } catch {
    return [];
  }
}

/**
 * 读单个 skill 的完整文档 —— 用于 plan 阶段。
 * 会读:SKILL.md、scripts/*.ts、references/、assets/。
 */
export async function readSkillDocument(
  storage: StorageAdapter,
  skillDir: string,
): Promise<SkillDocument> {
  const src = await storage.readText(`${skillDir}/SKILL.md`);
  const { metadata, body } = parseSkillMd(src);

  // scripts 全量读入(它们要交给 sandbox 执行)
  const scriptFiles = await listOrEmpty(storage, `${skillDir}/scripts`);
  const scripts: SkillScript[] = [];
  for (const filename of scriptFiles) {
    const source = await storage.readText(`${skillDir}/scripts/${filename}`);
    scripts.push({ filename, source });
  }

  // references / assets 只列文件名,不预读内容,按需再读
  const references = await listOrEmpty(storage, `${skillDir}/references`);
  const assets = await listOrEmpty(storage, `${skillDir}/assets`);

  return { metadata, body, scripts, references, assets };
}
