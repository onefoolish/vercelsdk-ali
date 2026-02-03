import {
  LanguageModelV3,
  LanguageModelV3CallSettings,
  processTextStreamValues,
} from '@ai-sdk/provider';
import {
  loadApiKey,
  postJsonToApi,
  ResponseHandler,
} from '@ai-sdk/provider-utils';
import { z } from 'zod';

export type QwenModelId =
  | 'qwen-max'
  | 'qwen-plus'
  | 'qwen-turbo'
  | (string & {});

export interface QwenLanguageModelSettings {
  readonly modelId: QwenModelId;
  readonly apiKey?: string;
  readonly baseUrl?: string;
}

export class QwenLanguageModel implements LanguageModelV3 {
  readonly specificationVersion = 'v3';
  readonly defaultObjectGenerationMode = 'json';

  constructor(
    readonly modelId: QwenModelId,
    readonly settings: QwenLanguageModelSettings,
  ) {}

  get provider(): string {
    return 'alibaba-dashscope';
  }

  private getArgs(
    options: LanguageModelV3CallSettings,
    prompt: Parameters<LanguageModelV3['doGenerate']>[0]['prompt'],
  ) {
    const type = options.mode.type;

    const args: any = {
      model: this.modelId,
      messages: prompt.map((m) => ({
        role: m.role,
        content: m.content,
        tool_calls: 'toolRol' in m ? (m as any).toolCalls : undefined,
        tool_call_id: 'toolCallId' in m ? (m as any).toolCallId : undefined,
      })),
      temperature: options.temperature,
      top_p: options.topP,
      max_tokens: options.maxTokens,
      stop: options.stopSequences,
      stream: false,
    };

    // 处理工具调用
    if (type === 'regular') {
      if (options.mode.tools && options.mode.tools.length > 0) {
        args.tools = options.mode.tools.map((tool) => ({
          type: 'function',
          function: {
            name: tool.name,
            description: tool.description,
            parameters: tool.parameters,
          },
        }));
        
        if (options.mode.toolChoice) {
          const toolChoice = options.mode.toolChoice;
          if (toolChoice.type === 'none' || toolChoice.type === 'auto' || toolChoice.type === 'required') {
            args.tool_choice = toolChoice.type;
          } else if (toolChoice.type === 'tool') {
            args.tool_choice = {
              type: 'function',
              function: { name: toolChoice.toolName },
            };
          }
        }
      }
    } else if (type === 'object-json') {
      args.response_format = { type: 'json_object' };
    }

    return args;
  }

  async doGenerate(
    options: Parameters<LanguageModelV3['doGenerate']>[0],
  ): Promise<Awaited<ReturnType<LanguageModelV3['doGenerate']>>> {
    const args = this.getArgs(options, options.prompt);

    const response = await postJsonToApi({
      url: `${this.settings.baseUrl ?? 'https://dashscope.aliyuncs.com/compatible-mode/v1'}/chat/completions`,
      headers: {
        Authorization: `Bearer ${loadApiKey({
          apiKey: this.settings.apiKey,
          environmentVariableName: 'DASHSCOPE_API_KEY',
          description: 'Alibaba DashScope',
        })}`,
      },
      body: args,
      failedResponseHandler: ResponseHandler.createEmpty(),
      successfulResponseHandler: ResponseHandler.createJsonResponse(
        z.object({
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
              finish_reason: z.string(),
            }),
          ),
          usage: z.object({
            prompt_tokens: z.number(),
            completion_tokens: z.number(),
          }),
        }),
      ),
      abortSignal: options.abortSignal,
    });

    const { value: responseBody } = response;
    const firstChoice = responseBody.choices[0];

    return {
      text: firstChoice.message.content ?? undefined,
      toolCalls: firstChoice.message.tool_calls?.map((tc) => ({
        toolCallType: 'function',
        toolCallId: tc.id,
        toolName: tc.function.name,
        args: tc.function.arguments,
      })),
      finishReason: firstChoice.finish_reason as any,
      usage: {
        promptTokens: responseBody.usage.prompt_tokens,
        completionTokens: responseBody.usage.completion_tokens,
      },
      rawCall: { rawPrompt: options.prompt, rawSettings: args },
    };
  }

  async doStream(
    options: Parameters<LanguageModelV3['doStream']>[0],
  ): Promise<Awaited<ReturnType<LanguageModelV3['doStream']>>> {
    const args = { ...this.getArgs(options, options.prompt), stream: true };

    const response = await postJsonToApi({
      url: `${this.settings.baseUrl ?? 'https://dashscope.aliyuncs.com/compatible-mode/v1'}/chat/completions`,
      headers: {
        Authorization: `Bearer ${loadApiKey({
          apiKey: this.settings.apiKey,
          environmentVariableName: 'DASHSCOPE_API_KEY',
          description: 'Alibaba DashScope',
        })}`,
      },
      body: args,
      failedResponseHandler: ResponseHandler.createEmpty(),
      successfulResponseHandler: ResponseHandler.createStreamResponse(),
      abortSignal: options.abortSignal,
    });

    const { value: responseStream } = response;

    return {
      stream: responseStream.pipeThrough(
        processTextStreamValues({
          isDelta: true,
          chunkParser: (chunk) => {
            const lines = chunk.split('\n');
            let result: any = null;

            for (const line of lines) {
              if (line.trim() === '') continue;
              if (line.startsWith('data: ')) {
                const data = line.slice(6);
                if (data === '[DONE]') return null;
                
                try {
                  const json = JSON.parse(data);
                  const delta = json.choices[0].delta;
                  
                  if (delta.content) {
                    return { type: 'text-delta', textDelta: delta.content };
                  }
                  
                  if (delta.tool_calls) {
                    const tc = delta.tool_calls[0];
                    return {
                      type: 'tool-call-delta',
                      toolCallId: tc.id,
                      toolCallType: 'function',
                      toolName: tc.function?.name,
                      argsTextDelta: tc.function?.arguments,
                    };
                  }

                  if (json.choices[0].finish_reason) {
                    return {
                      type: 'finish',
                      finishReason: json.choices[0].finish_reason,
                      usage: json.usage ? {
                        promptTokens: json.usage.prompt_tokens,
                        completionTokens: json.usage.completion_tokens,
                      } : { promptTokens: 0, completionTokens: 0 },
                    };
                  }
                } catch (e) {}
              }
            }
            return null;
          },
        }),
      ),
      rawCall: { rawPrompt: options.prompt, rawSettings: args },
    };
  }
}