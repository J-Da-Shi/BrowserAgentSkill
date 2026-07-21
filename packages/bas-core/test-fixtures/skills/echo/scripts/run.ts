/**
 * echo 测试 fixture 的入口脚本。
 *
 * 这份脚本被 T4 及以后的测试用来验证:
 * - SKILL.md 解析器能否读到本目录里的 SKILL.md
 * - discover 能否正确识别出这是一个可执行 skill
 * - sandbox 能否加载并执行本文件的 run 函数
 *
 * 不要在此加真实业务逻辑 —— 它只应做最简单的原样回显。
 */

/**
 * 输入 schema(JSON Schema 子集)。V1 通过字面量导出,方便静态提取。
 */
export const inputSchema = {
  type: 'object',
  properties: {
    text: { type: 'string', description: '要回显的文本' }
  },
  required: ['text']
} as const;

/**
 * skill 主函数。返回 MCP 兼容的 { content: [...] } 结构。
 */
export async function run({ text }: { text: string }) {
  return {
    content: [
      { type: 'text', data: `Echo: ${text}` }
    ]
  };
}
