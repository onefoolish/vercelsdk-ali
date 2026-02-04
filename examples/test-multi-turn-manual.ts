import { qwen } from '../src';
import { z } from 'zod';
import dotenv from 'dotenv';

dotenv.config();

async function main() {
  console.log('>>> 开始 Provider 多轮逻辑单元测试 <<<\n');

  const model = qwen('qwen-plus');

  // 构造 LanguageModelV3 规范的 Prompt (SDK 内部传给 Provider 的就是这种格式)
  const prompt = [
    { role: 'user' as const, content: '杭州天气怎么样？' },
    {
      role: 'assistant' as const,
      content: [
        {
          type: 'tool-call' as const,
          toolCallId: 'call_123456789',
          toolName: 'getWeather',
          args: { city: '杭州' }, // Provider 内部逻辑会处理这个对象
        },
      ],
    },
    {
      role: 'tool' as const,
      content: [
        {
          type: 'tool-result' as const,
          toolCallId: 'call_123456789',
          toolName: 'getWeather',
          result: { weather: '晴朗', temperature: 25 },
        },
      ],
    },
  ];

  console.log('[System] Calling doGenerate directly with multi-turn prompt...');

  try {
    // 直接调用 doGenerate，绕过 ai SDK 的输入校验
    const result = await model.doGenerate({
      inputFormat: 'prompt',
      mode: { type: 'regular' },
      prompt,
      // 模拟工具定义
      tools: [
        {
          type: 'function',
          name: 'getWeather',
          description: '获取指定城市的天气',
          parameters: {
            type: 'object',
            properties: { city: { type: 'string' } },
            required: ['city'],
          },
        },
      ],
    } as any);

    // 检查结果
    const textPart = result.content.find((p) => p.type === 'text');
    console.log(`\n[Round 2] Assistant Response: ${textPart?.text}`);

    if (textPart?.text?.includes('晴') || textPart?.text?.includes('25')) {
      console.log('\n✅ 单元测试成功！Provider 正确将 tool-result 发送给了 API。');
    } else {
      console.log('\n⚠️ 响应未包含预期信息。');
    }

  } catch (error) {
    console.error('\n❌ 测试失败:', error);
  }
}

main().catch(console.error);
