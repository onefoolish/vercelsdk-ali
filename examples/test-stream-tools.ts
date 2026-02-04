import { qwen } from '../src/index.js';
import { streamText, tool } from 'ai';
import { z } from 'zod';
import 'dotenv/config';

async function testStreamTools() {
  console.log('🚀 开始集成测试：流式工具调用...');
  try {
    const result = await streamText({
      model: qwen('qwen-max'),
      tools: {
        getWeather: tool({
          description: '获取指定城市的当前天气',
          parameters: z.object({
            city: z.string().describe('城市名称'),
          }),
          execute: async ({ city }) => {
            console.log('[工具执行] 正在查询: ' + city);
            return { city, temperature: 28, condition: 'Sunny' };
          },
        }),
      },
      prompt: '上海的天气怎么样？请先查一下再回答我。',
    });

    console.log('--- 收到事件流 ---');
    for await (const part of result.fullStream) {
      console.log('[Part Type]:', part.type);
      if (part.type === 'tool-call') {
        console.log('  -> 工具名:', part.toolName);
        console.log('  -> 完整参数:', part.args);
      }
    }
    console.log('--- 事件流结束 ---');
    console.log('✅ 测试完成！');
  } catch (error) {
    console.error('❌ 测试失败:', error);
    process.exit(1);
  }
}

testStreamTools();