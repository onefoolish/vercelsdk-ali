import { CoreMessage, CoreToolMessage } from 'ai';

const toolMsg: CoreToolMessage = {
  role: 'tool',
  content: [
    {
      type: 'tool-result',
      toolCallId: '123',
      toolName: 'test',
      result: 'success',
    }
  ]
};

console.log('Type check passed');
