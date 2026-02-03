import { generateText } from 'ai';
import { qwen } from '../src';
import dotenv from 'dotenv';

dotenv.config();

async function main() {
  try {
    const { text } = await generateText({
      model: qwen('qwen-turbo'),
      prompt: '你好，请介绍一下你自己。',
    });

    console.log('Qwen Response:');
    console.log(text);
  } catch (error) {
    console.error('Error calling Qwen:', error);
  }
}

main();
