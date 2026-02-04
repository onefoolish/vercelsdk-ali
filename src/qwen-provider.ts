import { QwenLanguageModel } from './qwen-language-model.js';
import type { QwenLanguageModelSettings, QwenModelId } from './qwen-language-model.js';

export interface QwenProvider {
  (modelId: QwenModelId, settings?: QwenLanguageModelSettings): QwenLanguageModel;
  /**
   * Creates a Qwen model.
   */
  languageModel(modelId: QwenModelId, settings?: QwenLanguageModelSettings): QwenLanguageModel;
}

/**
 * Create an Alibaba DashScope (Qwen) provider instance.
 */
export function createQwen(options: QwenLanguageModelSettings = {}): QwenProvider {
  const createModel = (modelId: QwenModelId, settings?: QwenLanguageModelSettings) =>
    new QwenLanguageModel(modelId, {
      ...options,
      ...settings,
    });

  const provider = (modelId: QwenModelId, settings?: QwenLanguageModelSettings) =>
    createModel(modelId, settings);

  provider.languageModel = createModel;

  return provider as QwenProvider;
}

/**
 * Default Qwen provider instance.
 */
export const qwen = createQwen();