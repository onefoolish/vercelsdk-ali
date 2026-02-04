import type {
  LanguageModelV3,
  LanguageModelV3CallOptions,
  LanguageModelV3FinishReason,
  LanguageModelV3StreamPart,
} from '@ai-sdk/provider';
import {
  loadApiKey,
  postJsonToApi,
  createJsonResponseHandler,
  createJsonErrorResponseHandler,
} from '@ai-sdk/provider-utils';
import { z } from 'zod';

export type QwenModelId =
  | 'qwen-max'
  | 'qwen-plus'
  | 'qwen-turbo'
  | (string & {});

export interface QwenLanguageModelSettings {
  readonly modelId?: QwenModelId;
  readonly apiKey?: string;
  readonly baseUrl?: string;
}

export class QwenLanguageModel implements LanguageModelV3 {
  readonly specificationVersion = 'v3';
  readonly defaultObjectGenerationMode = 'json';

  get supportedUrls() {
    return {};
  }

  constructor(
    readonly modelId: QwenModelId,
    readonly settings: QwenLanguageModelSettings,
  ) {}

  get provider(): string {
    return 'alibaba-dashscope';
  }

  private getArgs(
    options: LanguageModelV3CallOptions,
    prompt: Parameters<LanguageModelV3['doGenerate']>[0]['prompt'],
    stream: boolean,
  ) {
    const args: any = {
      model: this.modelId,
      messages: prompt.map((m) => {
        const message: any = { role: m.role };

        if (typeof m.content === 'string') {
          message.content = m.content;
        } else if (Array.isArray(m.content)) {
          const textParts = m.content.filter((p) => p.type === 'text');
          if (textParts.length > 0) {
            message.content = textParts.map((p: any) => p.text).join('');
          }

          const toolCallParts = m.content.filter((p) => p.type === 'tool-call');
          if (toolCallParts.length > 0) {
            message.tool_calls = toolCallParts.map((p: any) => ({
              id: p.toolCallId,
              type: 'function',
              function: {
                name: p.toolName,
                arguments: JSON.stringify(p.input),
              },
            }));
          }

          const toolResultParts = m.content.filter(
            (p) => p.type === 'tool-result',
          );
          if (toolResultParts.length > 0) {
            const part: any = toolResultParts[0];
            message.tool_call_id = part.toolCallId;
            message.content = JSON.stringify(part.output.value);
          }
        }

        return message;
      }),
      temperature: options.temperature,
      top_p: options.topP,
      max_tokens: options.maxOutputTokens,
      stop: options.stopSequences,
      stream,
    };

    if (options.tools && options.tools.length > 0) {
      args.tools = options.tools.map((tool: any) => {
        return {
          type: 'function',
          function: {
            name: tool.name,
            description: tool.description,
            parameters: tool.parameters ?? tool.inputSchema,
          },
        };
      });

      if (options.toolChoice) {
        const toolChoice = options.toolChoice;
        if (
          toolChoice.type === 'none' ||
          toolChoice.type === 'auto' ||
          toolChoice.type === 'required'
        ) {
          args.tool_choice = toolChoice.type;
        } else if (toolChoice.type === 'tool') {
          args.tool_choice = {
            type: 'function',
            function: { name: toolChoice.toolName },
          };
        }
      }
    }

    if (options.responseFormat?.type === 'json') {
      args.response_format = { type: 'json_object' };
    }

    return args;
  }

  async doGenerate(
    options: Parameters<LanguageModelV3['doGenerate']>[0],
  ): Promise<Awaited<ReturnType<LanguageModelV3['doGenerate']>>> {
    const args = this.getArgs(options, options.prompt, false);

    const response = await postJsonToApi({
      url: `${this.settings.baseUrl ?? 'https://dashscope.aliyuncs.com/compatible-mode/v1'}/chat/completions`,
      headers: {
        Authorization: `Bearer ${loadApiKey({
          apiKey: this.settings.apiKey,
          environmentVariableName: 'API_KEY',
          description: 'Alibaba DashScope',
        })}`,
      },
      body: args,
      failedResponseHandler: createJsonErrorResponseHandler({
        errorSchema: z.any(),
        errorToMessage: (e: any) => e.message ?? JSON.stringify(e),
      }),
      successfulResponseHandler: createJsonResponseHandler(
        z.object({
          id: z.string().optional(),
          choices: z.array(
            z.object({
              message: z.object({
                content: z.string().nullable(),
                tool_calls: z
                  .array(
                    z.object({
                      id: z.string(),
                      type: z.literal('function'),
                      function: z.object({
                        name: z.string(),
                        arguments: z.string(),
                      }),
                    }),
                  )
                  .optional(),
              }),
              finish_reason: z.string().nullable().optional(),
            }),
          ),
          usage: z.object({
            prompt_tokens: z.number(),
            completion_tokens: z.number(),
          }),
        }),
      ),
      ...(options.abortSignal ? { abortSignal: options.abortSignal } : {}),
    });

    const { value: responseBody } = response as any;
    const firstChoice = responseBody.choices[0];

    if (!firstChoice) {
      throw new Error('No choices returned from DashScope API');
    }

    const content: any[] = [];

    if (firstChoice.message.content !== null && firstChoice.message.content !== undefined && firstChoice.message.content !== '') {
      content.push({ type: 'text', text: firstChoice.message.content });
    }

    if (firstChoice.message.tool_calls) {
      for (const tc of firstChoice.message.tool_calls) {
        content.push({
          type: 'tool-call',
          toolCallId: tc.id,
          toolName: tc.function.name,
          input: JSON.parse(tc.function.arguments),
        });
      }
    }

    return {
      content,
      finishReason: mapFinishReason(firstChoice.finish_reason),
      usage: {
        inputTokens: { total: responseBody.usage.prompt_tokens, noCache: undefined, cacheRead: undefined, cacheWrite: undefined },
        outputTokens: { total: responseBody.usage.completion_tokens, text: undefined, reasoning: undefined },
      },
      warnings: [],
      response: {
        id: responseBody.id ?? `qwen-${Date.now()}`,
        modelId: this.modelId,
        timestamp: new Date(),
      },
    };
  }

  async doStream(
    options: Parameters<LanguageModelV3['doStream']>[0],
  ): Promise<Awaited<ReturnType<LanguageModelV3['doStream']>>> {
    const args = this.getArgs(options, options.prompt, true);

    const response = await postJsonToApi({
      url: `${this.settings.baseUrl ?? 'https://dashscope.aliyuncs.com/compatible-mode/v1'}/chat/completions`,
      headers: {
        Authorization: `Bearer ${loadApiKey({
          apiKey: this.settings.apiKey,
          environmentVariableName: 'API_KEY',
          description: 'Alibaba DashScope',
        })}`,
      },
      body: args,
      failedResponseHandler: createJsonErrorResponseHandler({
        errorSchema: z.any(),
        errorToMessage: (e: any) => e.message ?? JSON.stringify(e),
      }),
      successfulResponseHandler: async ({ response }) => ({
        value: response.body!,
      }),
      ...(options.abortSignal ? { abortSignal: options.abortSignal } : {}),
    });

    const { value: responseStream } = response as { value: ReadableStream };
    const responseId = `qwen-${Date.now()}`;

            const stream = new ReadableStream<LanguageModelV3StreamPart>({
          async start(controller) {
            const reader = responseStream.getReader();
            const decoder = new TextDecoder();
            let buffer = '';
            let isTextStreamStarted = false;
    
            const toolCalls: Record<number, {
              id: string;
              name: string;
              arguments: string;
              hasStarted: boolean;
            }> = {};
    
            try {
              while (true) {
                const { done, value } = await reader.read();
                if (done) break;
    
                buffer += decoder.decode(value, { stream: true });
                let lineBreakIndex;
                while ((lineBreakIndex = buffer.indexOf('\n')) !== -1) {
                  const line = buffer.slice(0, lineBreakIndex).trim();
                  buffer = buffer.slice(lineBreakIndex + 1);
    
                  if (line.startsWith('data: ')) {
                    const data = line.slice(6);
                    if (data === '[DONE]') continue;
    
                    try {
                      const json = JSON.parse(data);
                      const delta = json.choices[0]?.delta;
                      if (!delta) continue;
    
                      if (delta.content) {
                        if (!isTextStreamStarted) {
                          controller.enqueue({ type: 'text-start', id: responseId } as any);
                          isTextStreamStarted = true;
                        }
                        controller.enqueue({ type: 'text-delta', delta: delta.content, id: responseId } as any);
                      }
    
                      if (delta.tool_calls) {
                        for (const tc of delta.tool_calls) {
                          const index = tc.index ?? 0;
                          if (!toolCalls[index]) {
                            toolCalls[index] = {
                              id: tc.id ?? '',
                              name: tc.function?.name ?? '',
                              arguments: '',
                              hasStarted: false,
                            };
                          }
    
                          const toolCall = toolCalls[index]!;
                          if (tc.id) toolCall.id = tc.id;
                          if (tc.function?.name) toolCall.name = tc.function.name;
    
                          if (!toolCall.hasStarted && toolCall.id && toolCall.name) {
                            controller.enqueue({
                              type: 'tool-input-start',
                              id: toolCall.id,
                              toolName: toolCall.name,
                            } as any);
                            toolCall.hasStarted = true;
                          }
    
                                                                                            if (tc.function?.arguments) {
    
                                                                                              toolCall.arguments += tc.function.arguments;
    
                                                                                              if (toolCall.hasStarted) {                              controller.enqueue({
                                type: 'tool-input-delta',
                                id: toolCall.id,
                                delta: tc.function.arguments,
                              } as any);
                            }
                          }
                        }
                      }
    
                      if (json.choices[0].finish_reason) {
                        // Send text-end if we were streaming text
                        if (isTextStreamStarted) {
                          controller.enqueue({ type: 'text-end', id: responseId } as any);
                          isTextStreamStarted = false;
                        }
    
                        const finishReason = json.choices[0].finish_reason;
                        if (finishReason === 'tool_calls' || finishReason === 'function_call') {
                          for (const index of Object.keys(toolCalls)) {
                            const tc = toolCalls[Number(index)]!;
                                                                            if (tc.hasStarted) {
                                                                              controller.enqueue({
                                                                                type: 'tool-input-end',
                                                                                id: tc.id,
                                                                              } as any);
                                                                              
                                                                              controller.enqueue({
                                                                                type: 'tool-call',
                                                                                toolCallId: tc.id,
                                                                                toolName: tc.name,
                                                                                input: tc.arguments,
                                                                              } as any);
                                                                            }
                                                                          }
                                                                        }                        controller.enqueue({
                          type: 'finish',
                          finishReason: mapFinishReason(finishReason),
                          usage: json.usage ? {
                            inputTokens: { total: json.usage.prompt_tokens, noCache: undefined, cacheRead: undefined, cacheWrite: undefined },
                            outputTokens: { total: json.usage.completion_tokens, text: undefined, reasoning: undefined },
                          } : { inputTokens: { total: 0, noCache: undefined, cacheRead: undefined, cacheWrite: undefined }, outputTokens: { total: 0, text: undefined, reasoning: undefined } },
                        });
                      }
                    } catch (e) {
                      // Ignore parse errors for non-JSON lines
                    }
                  }
                }
              }
            } catch (e) {
              controller.error(e);
            } finally {
              controller.close();
            }
          },
        });
    return { stream };
  }
}

function mapFinishReason(reason: string | null | undefined): LanguageModelV3FinishReason {
  switch (reason) {
    case 'stop': return 'stop' as any;
    case 'tool_calls': return 'tool-calls' as any;
    case 'length': return 'length' as any;
    case 'content_filter': return 'content-filter' as any;
    default: return 'other' as any;
  }
}