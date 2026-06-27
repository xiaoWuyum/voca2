export interface KeywordItem {
  en: string;
  cn: string;
}

export interface SpeechAnalysisResult {
  segmentId: number;
  raw: string;
  polished: string;
  reason?: string;
  keywords: {
    hypernyms: KeywordItem[];
    collocations: KeywordItem[];
    hyponyms: KeywordItem[];
  };
}

export type AiProvider = 'deepseek' | 'gemini';

const AI_PROVIDER = (import.meta.env.VITE_AI_PROVIDER || '').toLowerCase();
const ENABLE_GEMINI_FALLBACK = import.meta.env.VITE_ENABLE_GEMINI_FALLBACK === 'true';

const normalizeItems = (items: unknown): KeywordItem[] => {
  if (!Array.isArray(items)) return [];
  return items
    .map((item) => {
      if (typeof item === 'string') return { en: item, cn: '' };
      if (item && typeof item === 'object') {
        const record = item as Record<string, unknown>;
        return {
          en: String(record.en || '').trim(),
          cn: String(record.cn || '').trim(),
        };
      }
      return { en: '', cn: '' };
    })
    .filter((item) => item.en);
};

const parseAnalysis = (text: string, raw: string, segmentId: number): SpeechAnalysisResult => {
  const cleaned = text.replace(/```json/g, '').replace(/```/g, '').trim();
  const data = JSON.parse(cleaned) as Record<string, unknown>;
  const keywords = (data.keywords || {}) as Record<string, unknown>;

  return {
    segmentId,
    raw: String(data.raw || raw),
    polished: String(data.polished || raw),
    reason: data.reason ? String(data.reason) : undefined,
    keywords: {
      hypernyms: normalizeItems(keywords.Hypernym || keywords.hypernyms),
      collocations: normalizeItems(keywords.Collocation || keywords.collocations),
      hyponyms: normalizeItems(keywords.Hyponym || keywords.hyponyms),
    },
  };
};

const buildPrompt = (text: string, segmentId: number, includePolishing: boolean) => `Analyze this spoken English segment for a Chinese learner.

Segment ID: ${segmentId}
Segment: "${text}"

Return JSON only with this exact shape:
{
  "segment_id": ${segmentId},
  "raw": "original segment",
  "polished": "short, natural improved sentence",
  "reason": "brief Chinese explanation of why the polish is better",
  "keywords": {
    "Hypernym": [{"en": "broad topic", "cn": "中文"}],
    "Collocation": [{"en": "natural phrase", "cn": "中文"}],
    "Hyponym": [{"en": "specific related word", "cn": "中文"}]
  }
}

Rules:
- Generate 3-4 Hypernym items, 5-7 Collocation items, and 5-7 Hyponym items.
- Prefer practical spoken English and useful meeting/travel/life expressions.
- Polishing is ${includePolishing ? 'enabled' : 'disabled; set polished equal to raw'}.
- Keep explanations concise.`;

async function analyzeWithDeepSeek(apiKey: string, text: string, segmentId: number, includePolishing: boolean) {
  const response = await fetch('https://api.deepseek.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'deepseek-chat',
      messages: [
        { role: 'system', content: 'You are a precise JSON-only English learning analyst.' },
        { role: 'user', content: buildPrompt(text, segmentId, includePolishing) },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.4,
    }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => null);
    throw new Error(errorData?.error?.message || 'DeepSeek analysis request failed');
  }

  const data = await response.json();
  return parseAnalysis(data.choices?.[0]?.message?.content || '{}', text, segmentId);
}

async function analyzeWithGemini(apiKey: string, text: string, segmentId: number, includePolishing: boolean) {
  const { GoogleGenerativeAI } = await import('@google/generative-ai');
  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash-lite' });
  const result = await model.generateContent(buildPrompt(text, segmentId, includePolishing));
  return parseAnalysis(result.response.text(), text, segmentId);
}

export async function analyzeSpeechSegment({
  text,
  segmentId,
  includePolishing,
  deepseekKey,
  geminiKey,
}: {
  text: string;
  segmentId: number;
  includePolishing: boolean;
  deepseekKey: string;
  geminiKey: string;
}) {
  const provider: AiProvider =
    AI_PROVIDER === 'gemini' ? 'gemini' : AI_PROVIDER === 'deepseek' ? 'deepseek' : deepseekKey ? 'deepseek' : 'gemini';

  if (provider === 'deepseek') {
    if (!deepseekKey) throw new Error('DeepSeek API key is required for live analysis.');
    try {
      return await analyzeWithDeepSeek(deepseekKey, text, segmentId, includePolishing);
    } catch (error) {
      if (!ENABLE_GEMINI_FALLBACK || !geminiKey) throw error;
      return analyzeWithGemini(geminiKey, text, segmentId, includePolishing);
    }
  }

  if (!geminiKey) throw new Error('Gemini API key is required for live analysis.');
  return analyzeWithGemini(geminiKey, text, segmentId, includePolishing);
}
