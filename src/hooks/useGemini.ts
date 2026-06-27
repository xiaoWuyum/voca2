import { useState, useCallback } from 'react';
import { GoogleGenerativeAI } from '@google/generative-ai';
import type { CustomStyle, AIResponse } from '@/types';

const API_KEY_STORAGE_KEY = 'gemini-api-key';
const ENV_API_KEY = import.meta.env.VITE_GEMINI_API_KEY || '';

// 内置风格提示词
const builtInStylePrompts: Record<string, string> = {
  polite: 'polite and courteous, respectful tone',
  casual: 'casual and conversational, like talking to a friend',
  formal: 'formal and professional, business appropriate',
  humorous: 'humorous and light-hearted, with a touch of wit',
};

export function useGemini() {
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

  // 获取风格提示词
  const getStylePrompt = (styleId: string, customStyles: CustomStyle[]): string => {
    // 先检查是否是自定义风格
    const customStyle = customStyles.find((s) => s.id === styleId);
    if (customStyle) {
      return customStyle.prompt;
    }
    // 内置风格
    return builtInStylePrompts[styleId] || styleId;
  };

  // 获取风格显示名称
  const getStyleName = (styleId: string, customStyles: CustomStyle[]): string => {
    const customStyle = customStyles.find((s) => s.id === styleId);
    if (customStyle) {
      return customStyle.name;
    }
    const nameMap: Record<string, string> = {
      polite: '礼貌',
      casual: '口语',
      formal: '正式',
      humorous: '幽默',
    };
    return nameMap[styleId] || styleId;
  };

  // 生成对话回答
  const generateDialogueResponses = useCallback(
    async (
      scene: string,
      tag: string,
      question: string,
      styles: string[] = ['polite', 'casual', 'formal'],
      customStyles: CustomStyle[] = []
    ): Promise<AIResponse[]> => {
      if (!apiKey) {
        throw new Error('请先设置 Gemini API Key');
      }

      setIsLoading(true);
      setError(null);

      try {
        const genAI = new GoogleGenerativeAI(apiKey);
        const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash-lite' });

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

        const result = await model.generateContent(prompt);
        const text = result.response.text();

        // 解析响应
        const responses: AIResponse[] = [];
        const blocks = text.split('---').filter((block) => block.trim());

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

  // 查询生词
  const lookupVocabulary = useCallback(
    async (word: string) => {
      if (!apiKey) {
        throw new Error('请先设置 Gemini API Key');
      }

      setIsLoading(true);
      setError(null);

      try {
        const genAI = new GoogleGenerativeAI(apiKey);
        const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash-lite' });

        const prompt = `You are an English dictionary for Chinese learners.

Please explain the word: "${word}"

Provide:
1. English definition (simple and clear)
2. 3-5 English synonyms (if applicable)
3. Chinese translation/definition
4. 2 example sentences in English with Chinese translations

Format exactly like this:
DEFINITION: [english definition]
SYNONYMS: [synonym1, synonym2, synonym3]
CHINESE: [chinese definition]
EXAMPLE1: [first example sentence]
EXAMPLE1_TRANS: [chinese translation]
EXAMPLE2: [second example sentence]
EXAMPLE2_TRANS: [chinese translation]`;

        const result = await model.generateContent(prompt);
        const text = result.response.text();

        // 解析响应
        const definitionMatch = text.match(/DEFINITION:\s*([^]+?)(?=SYNONYMS:|$)/i);
        const synonymsMatch = text.match(/SYNONYMS:\s*([^]+?)(?=CHINESE:|$)/i);
        const chineseMatch = text.match(/CHINESE:\s*([^]+?)(?=EXAMPLE1:|$)/i);
        const example1Match = text.match(/EXAMPLE1:\s*([^]+?)(?=EXAMPLE1_TRANS:|$)/i);
        const example2Match = text.match(/EXAMPLE2:\s*([^]+?)(?=EXAMPLE2_TRANS:|$)/i);

        const synonyms = synonymsMatch
          ? synonymsMatch[1]
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
          : [];

        const examples = [];
        if (example1Match) {
          examples.push(example1Match[1].trim());
        }
        if (example2Match) {
          examples.push(example2Match[1].trim());
        }

        return {
          word,
          englishDefinition: definitionMatch
            ? definitionMatch[1].trim()
            : 'No definition found',
          chineseDefinition: chineseMatch
            ? chineseMatch[1].trim()
            : '未找到释义',
          synonyms: synonyms.slice(0, 5),
          examples,
        };
      } catch (err) {
        const errorMsg = err instanceof Error ? err.message : '查询生词时出错';
        setError(errorMsg);
        throw err;
      } finally {
        setIsLoading(false);
      }
    },
    [apiKey]
  );

  // 测试 API 连接
  const testConnection = useCallback(async (): Promise<boolean> => {
    if (!apiKey) return false;
    
    try {
      const genAI = new GoogleGenerativeAI(apiKey);
      const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash-lite' });
      const result = await model.generateContent('Hello');
      return result.response.text().length > 0;
    } catch {
      return false;
    }
  }, [apiKey]);

  return {
    apiKey,
    isLoading,
    error,
    saveApiKey,
    clearApiKey,
    generateDialogueResponses,
    lookupVocabulary,
    testConnection,
    getStyleName,
  };
}
