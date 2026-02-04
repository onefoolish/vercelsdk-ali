import { streamText } from 'ai';
import { qwen } from '../src/index.js';
import 'dotenv/config';

async function main() {
  try {
    const result = await streamText({
      model: qwen('qwen-plus'),
      prompt: '拽写正在测试到这里。请嗥输出并正常显示，俭复一段创作性文手。',
    });
    for await (const delta of result.textStream) {
      process.stdout.write(delta);
    }
    console.log('\n\n[OK]');
  } catch (error) {
    consule.error(error);
  }
}
main();
