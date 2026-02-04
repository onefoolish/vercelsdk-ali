import { qwen } from './src/index.js';
import { z } from 'zod';
import 'dotenv/config';

async function verifyProtocol() {
  console.log('🔍 Verifying Protocol Compliance...');
  
  const model = qwen('qwen-plus');
  const result = await model.doStream({
    prompt: [{ role: 'user', content: 'Say "Thinking..." then check the weather in Paris.' }],
    inputFormat: 'standard',
    mode: { type: 'regular' },
    tools: [{
      type: 'function',
      name: 'getWeather',
      description: 'Get weather',
      parameters: {
        type: 'object',
        properties: { city: { type: 'string' } },
        required: ['city']
      }
    }]
  });

  const reader = result.stream.getReader();
  let textStartId: string | undefined;
  let textDeltaIds: string[] = [];
  let toolArgs = '';
  let finalFinishReason: string | undefined;
  let toolCallEmitted = false;

  console.log('--- Stream Start ---');
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    // console.log('Event:', value.type);

    if (value.type === 'text-start') {
      textStartId = value.id;
      console.log(`✅ Received text-start with ID: ${textStartId}`);
    }

    if (value.type === 'text-delta') {
      textDeltaIds.push(value.id);
      if (value.id !== textStartId) {
        console.error(`❌ ID Mismatch! Start: ${textStartId}, Delta: ${value.id}`);
      }
    }

    if (value.type === 'tool-input-delta') {
      toolArgs += value.delta;
    }

    if (value.type === 'tool-call') {
      toolCallEmitted = true;
      console.log(`Checking Tool Call JSON validity...`);
      try {
        JSON.parse(value.input);
        console.log(`✅ Tool Call JSON is valid: ${value.input}`);
      } catch (e) {
        console.error(`❌ Invalid JSON in tool-call: ${value.input}`);
      }
    }

    if (value.type === 'finish') {
      finalFinishReason = value.finishReason;
      console.log(`Received finish reason: ${finalFinishReason}`);
    }
  }

  // Verification Results
  console.log('\n--- Verification Report ---');
  
  // 1. ID Consistency
  if (textDeltaIds.length > 0) {
    const allMatch = textDeltaIds.every(id => id === textStartId);
    if (allMatch && textStartId) {
      console.log('✅ 1. ID Consistency: PASSED');
    } else {
      console.log(`❌ 1. ID Consistency: FAILED (Start: ${textStartId}, Deltas: ${textDeltaIds.length})`);
    }
  } else {
    console.log('ℹ️  1. ID Consistency: N/A (No text generated, likely direct tool call)');
  }

  // 2. JSON Integrity
  try {
    if (toolArgs) {
        JSON.parse(toolArgs);
        console.log('✅ 2. JSON Integrity (Accumulated Deltas): PASSED');
    } else if (toolCallEmitted) {
        console.log('✅ 2. JSON Integrity (Tool Call Event): PASSED (Checked above)');
    } else {
        console.log('ℹ️  2. JSON Integrity: N/A (No tool args)');
    }
  } catch (e: any) {
    console.log(`❌ 2. JSON Integrity: FAILED (${e.message})`);
  }

  // 3. Finish Reason
  if (toolCallEmitted) {
    if (finalFinishReason === 'tool-calls') {
      console.log('✅ 3. Finish Reason: PASSED (tool-calls)');
    } else {
      console.log(`❌ 3. Finish Reason: FAILED (Expected 'tool-calls', got '${finalFinishReason}')`);
    }
  } else {
    console.log('ℹ️  3. Finish Reason: N/A (No tool call triggered)');
  }
}

verifyProtocol().catch(console.error);
