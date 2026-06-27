import { useState, useCallback } from 'react';
import type { CustomStyle, AIResponse } from '@/types';

const API_KEY_STORAGE_KEY = 'deepseek-api-key';
const DEEPSEEK_BASE_URL = 'https://api.deepseek.com/v1';
const ENV_API_KEY = import.meta.env.VITE_DEEPSEEK_API_KEY || '';

// 内置风格提示词
const builtInStylePrompts: Record<string, string> = {
  polite: 'polite and courteous, respectful tone',
  casual: 'casual and conversational, like talking to a friend',
  formal: 'formal and professional, business appropriate',
  humorous: 'humorous and light-hearted, with a touch of wit',
};

export function useDeepSeek() {
  const [apiKey, setApiKey] = useState<string>(() => {
    return localStorage.getItem(API_KEY_STORAGE_KEY) || ENV_API_KEY;
  });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const saveApiKey = useCallback((key: string) => {
    localStorage.setItem(API_KEY_STORAGE_KEY, key);
    setApiKey(key);
  }, []);

  const clearApiKey = useCallback(() => {
    localStorage.removeItem(API_KEY_STORAGE_KEY);
    setApiKey(ENV_API_KEY);
  }, []);

  const getStylePrompt = (styleId: string, customStyles: CustomStyle[]): string => {
    const customStyle = customStyles.find((s) => s.id === styleId);
    if (customStyle) return customStyle.prompt;
    return builtInStylePrompts[styleId] || styleId;
  };

  const getStyleName = (styleId: string, customStyles: CustomStyle[]): string => {
    const customStyle = customStyles.find((s) => s.id === styleId);
    if (customStyle) return customStyle.name;
    const nameMap: Record<string, string> = {
      polite: '礼貌',
      casual: '口语',
      formal: '正式',
      humorous: '幽默',
    };
    return nameMap[styleId] || styleId;
  };

  const generateDialogueResponses = useCallback(
    async (
      scene: string,
      tag: string,
      question: string,
      styles: string[] = ['polite', 'casual', 'formal'],
      customStyles: CustomStyle[] = []
    ): Promise<AIResponse[]> => {
      if (!apiKey) {
        throw new Error('请先设置 DeepSeek API Key');
      }

      setIsLoading(true);
      setError(null);

      try {
        const stylesConfig = styles.map((styleId) => ({
          id: styleId,
          name: getStyleName(styleId, customStyles),
          prompt: getStylePrompt(styleId, customStyles),
        }));

        const prompt = `You are an English language assistant helping a Chinese user learn English dialogues.

Context:
- Scene: ${scene}
- Tag/Topic: ${tag}
- User's question/situation: "${question}"

Please provide ${styles.length} different responses in English for this situation, each with a different style:
${stylesConfig.map((s, i) => `${i + 1}. ${s.prompt} (style: ${s.name})`).join('\n')}

For each response, provide:
1. The English response
2. Chinese translation

Format your answer exactly like this:
---
STYLE: [style name]
ENGLISH: [english response]
CHINESE: [chinese translation]
---
(repeat for each style)

Keep responses natural and appropriate for the context.`;

        const response = await fetch(`${DEEPSEEK_BASE_URL}/chat/completions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model: 'deepseek-chat',
            messages: [
              { role: 'system', content: 'You are a helpful language assistant.' },
              { role: 'user', content: prompt }
            ],
            temperature: 0.7,
          }),
        });

        if (!response.ok) {
          const errorData = await response.json();
          throw new Error(errorData.error?.message || 'DeepSeek API 请求失败');
        }

        const data = await response.json();
        const text = data.choices[0].message.content;

        const responses: AIResponse[] = [];
        const blocks = text.split('---').filter((block: string) => block.trim());

        for (let i = 0; i < blocks.length && i < styles.length; i++) {
          const block = blocks[i];
          const styleNameMatch = block.match(/STYLE:\s*([^\n]+)/i);
          const englishMatch = block.match(/ENGLISH:\s*([^]+?)(?=CHINESE:|$)/i);
          const chineseMatch = block.match(/CHINESE:\s*([^]+?)(?=---|$)/i);

          if (englishMatch) {
            const styleName = styleNameMatch 
              ? styleNameMatch[1].trim() 
              : getStyleName(styles[i], customStyles);
            
            responses.push({
              id: `resp-${i}`,
              style: styles[i],
              styleName,
              content: englishMatch[1].trim(),
              translation: chineseMatch ? chineseMatch[1].trim() : undefined,
            });
          }
        }

        return responses;
      } catch (err) {
        const errorMsg = err instanceof Error ? err.message : '生成回答时出错';
        setError(errorMsg);
        throw err;
      } finally {
        setIsLoading(false);
      }
    },
    [apiKey]
  );

  return {
    apiKey,
    isLoading,
    error,
    saveApiKey,
    clearApiKey,
    generateDialogueResponses,
  };
}
