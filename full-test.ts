import { streamText, tool } from 'ai';
import { qwen } from './src/index.ts';
import { z } from 'zod';

async function test() {
  console.log('Testing Tool Streaming...');
  try {
    console.log('Calling API...');
    const result = await streamText({
      model: qwen('qwen-max'),
      tools: {
        getWeather: tool({
          description: 'Get weather',
          parameters: z.object({ city: z.string() }),
          execute: async ({ city }) => ({ city, temp: 25 }),
        }),
      },
      prompt: 'Weather in London?',
    });

    for await (const part of result.fullStream) {
      console.log('PART:', part.type);
    }
    console.log('Test Finished');
  } catch (e) {
    console.log(e);
  }
}
test();
