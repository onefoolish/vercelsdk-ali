import { streamText, tool } from 'ai';
import { qwen } from '../src';
import { z } from 'zod';
import dotenv from 'dotenv';

dotenv.config();

async function main() {
  try {
    const result = await streamText({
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
      maxSteps: 5,
  });

  console.log('--- Stream Events ---');
  for await (const part of result.fullStream) {
    console.log('[Part]:', part.type);
    if (part.type === 'tool-call') console.log('    -> Tool:', part.toolName, 'Args:', JSON.stringify(part.args));
  }

  /*
    });

    console.log('\n--- Final Response ---');
    console.log('Total Steps:', result.steps.length);
    console.log('Text:', result.text);
  } catch (error) {
    console.error('Error in tool calling demo:', error);
  }
}

main();
*/
