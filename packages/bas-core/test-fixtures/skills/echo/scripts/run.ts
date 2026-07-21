export const inputSchema = {
  type: 'object',
  properties: {
    text: { type: 'string', description: '要回显的文本' }
  },
  required: ['text']
} as const;

export async function run({ text }: { text: string }) {
  return {
    content: [
      { type: 'text', data: `Echo: ${text}` }
    ]
  };
}
