import { generateText, tool } from 'ai';
import { qwen } from '../src';
import { z } from 'zod';
import dotenv from 'dotenv';

dotenv.config();

async function main() {
  try {
    const { text, toolCalls, toolResults } = await generateText({
      model: qwen('qwen-plus'),
      tools: {
        getWeather: tool({
          description: '获取指定城市的天气',
          parameters: z.object({
            city: z.string().describe('城市名称'),
          }),
          execute: async ({ city }) => {
            console.log(`[Tool] Executing getWeather for ${city}...`);
            return { weather: '晴朗', temperature: 25 };
          },
        }),
      },
      prompt: '杭州天气怎么样？',
    });

    console.log('\n--- Final Response ---');
    if (toolCalls) {
      console.log('Tool Calls detected:', JSON.stringify(toolCalls, null, 2));
    }
    console.log('Text:', text);
  } catch (error) {
    console.error('Error in tool calling demo:', error);
  }
}

main();
