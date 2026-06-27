import { useRef, useState } from 'react';
import { Bookmark, Sparkles, Plus, X, AudioLines } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useToast } from '@/hooks/use-toast';
import type { Scene, Tag, AIResponse, CustomStyle } from '@/types';

const ASR_WS_URL = import.meta.env.VITE_ASR_WS_URL || 'ws://127.0.0.1:8787/ws/asr';
const AI_PROVIDER = (import.meta.env.VITE_AI_PROVIDER || '').toLowerCase();
const ENABLE_GEMINI_FALLBACK = import.meta.env.VITE_ENABLE_GEMINI_FALLBACK === 'true';

const sendJsonIfOpen = (socket: WebSocket | null, payload: unknown) => {
  if (socket?.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(payload));
  }
};

const sendBlobIfOpen = async (socket: WebSocket, blob: Blob) => {
  if (blob.size === 0 || socket.readyState !== WebSocket.OPEN) return;
  const buffer = await blob.arrayBuffer();
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(buffer);
  }
};

interface DialogueAssistantProps {
  selectedScene: Scene | null;
  selectedTag: Tag | null;
  geminiKey: string;
  deepseekKey: string;
  customStyles: CustomStyle[];
  onAddCollection: (
    type: 'phrase' | 'grammar' | 'vocabulary',
    content: string,
    translation?: string,
    note?: string,
    context?: string,
    tags?: string[]
  ) => void;
  onAddCustomStyle: (name: string, prompt: string) => void;
  onDeleteCustomStyle: (id: string) => void;
  onClearSelectedTag: () => void;
}

// 内置风格
const builtInStyles = [
  { id: 'polite', name: '礼貌', description: '礼貌客气的表达' },
  { id: 'casual', name: '口语', description: '日常口语化表达' },
  { id: 'formal', name: '正式', description: '正式场合用语' },
  { id: 'humorous', name: '幽默', description: '轻松幽默的表达' },
];

// 支持的语言
const languages = [
  { code: 'en-US', name: '英语 (美国)', flag: '🇺🇸', prompt: 'American English' },
  { code: 'en-GB', name: '英语 (英国)', flag: '🇬🇧', prompt: 'British English' },
  { code: 'en-AU', name: '英语 (澳洲)', flag: '🇦🇺', prompt: 'Australian English' },
  { code: 'ja', name: '日语', flag: '🇯🇵', prompt: 'Japanese' },
  { code: 'ko', name: '韩语', flag: '🇰🇷', prompt: 'Korean' },
  { code: 'fr', name: '法语', flag: '🇫🇷', prompt: 'French' },
  { code: 'de', name: '德语', flag: '🇩🇪', prompt: 'German' },
  { code: 'es', name: '西班牙语', flag: '🇪🇸', prompt: 'Spanish' },
  { code: 'it', name: '意大利语', flag: '🇮🇹', prompt: 'Italian' },
  { code: 'pt', name: '葡萄牙语', flag: '🇵🇹', prompt: 'Portuguese' },
  { code: 'ru', name: '俄语', flag: '🇷🇺', prompt: 'Russian' },
  { code: 'th', name: '泰语', flag: '🇹🇭', prompt: 'Thai' },
];

const speechLanguages = [
  { code: 'auto', name: 'Auto Detect', label: 'Auto' },
  { code: 'en-US', name: 'English', label: 'EN' },
  { code: 'zh-CN', name: 'Chinese', label: '中文' },
] as const;

export function DialogueAssistant({
  selectedScene,
  selectedTag,
  geminiKey,
  deepseekKey,
  customStyles,
  onAddCollection,
  onAddCustomStyle,
  onDeleteCustomStyle,
  onClearSelectedTag,
}: DialogueAssistantProps) {
  const [question, setQuestion] = useState('');
  const [selectedStyles, setSelectedStyles] = useState<string[]>(['polite', 'casual', 'formal', 'humorous']);
  const [selectedLanguage, setSelectedLanguage] = useState(languages[0]);
  const [selectedSpeechLanguage, setSelectedSpeechLanguage] = useState<(typeof speechLanguages)[number]>(speechLanguages[0]);
  const [isLoading, setIsLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [responses, setResponses] = useState<AIResponse[]>([]);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const speechSocketRef = useRef<WebSocket | null>(null);
  const speechBaseTextRef = useRef('');
  const modelType: 'deepseek' | 'gemini' =
    AI_PROVIDER === 'gemini' ? 'gemini' : AI_PROVIDER === 'deepseek' ? 'deepseek' : deepseekKey ? 'deepseek' : 'gemini';
  const [collectionDialog, setCollectionDialog] = useState<{
    isOpen: boolean;
    content: string;
    translation?: string;
  }>({ isOpen: false, content: '' });
  const [collectionNote, setCollectionNote] = useState('');
  
  // 自定义风格对话框
  const [isAddStyleOpen, setIsAddStyleOpen] = useState(false);
  const [newStyleName, setNewStyleName] = useState('');
  const [newStylePrompt, setNewStylePrompt] = useState('');
  
  const { toast } = useToast();

  const allStyles = [
    ...builtInStyles,
    ...customStyles.map((s) => ({ id: s.id, name: s.name, description: s.prompt })),
  ];

  const handleStyleToggle = (styleId: string) => {
    setSelectedStyles((prev) =>
      prev.includes(styleId)
        ? prev.filter((s) => s !== styleId)
        : [...prev, styleId]
    );
  };

  const mergeSpeechText = (transcript: string) => {
    const trimmed = transcript.trim();
    if (!trimmed) return;

    const base = speechBaseTextRef.current.trim();
    setQuestion(base ? `${base} ${trimmed}` : trimmed);
  };

  const stopSpeechInput = () => {
    mediaRecorderRef.current?.stop();
    mediaRecorderRef.current = null;
    mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    mediaStreamRef.current = null;

    sendJsonIfOpen(speechSocketRef.current, { type: 'stop' });

    setIsListening(false);
  };

  const toggleSpeechInput = async () => {
    if (isListening) {
      stopSpeechInput();
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      toast({
        title: '当前浏览器不支持录音',
        description: '请使用 Chrome 或 Edge 测试',
        variant: 'destructive',
      });
      return;
    }

    try {
      speechBaseTextRef.current = question;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const socket = new WebSocket(ASR_WS_URL);
      speechSocketRef.current = socket;

      socket.onopen = () => {
        socket.send(JSON.stringify({ type: 'start', language: selectedSpeechLanguage.code }));
        const recorder = new MediaRecorder(stream, { mimeType: 'audio/webm' });
        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = async (event) => {
          void sendBlobIfOpen(socket, event.data);
        };

        recorder.onerror = () => {
          toast({
            title: '录音失败',
            description: '请检查麦克风权限后重试',
            variant: 'destructive',
          });
          stopSpeechInput();
        };

        recorder.start(250);
        setIsListening(true);
      };

      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);
          if ((message.type === 'partial' || message.type === 'final') && message.text) {
            mergeSpeechText(message.text);
          }
          if (message.type === 'error') {
            toast({
              title: '语音识别失败',
              description: message.message || '后端识别服务返回错误',
              variant: 'destructive',
            });
          }
        } catch {
          // Ignore non-JSON diagnostic messages.
        }
      };

      socket.onerror = () => {
        toast({
          title: '语音服务连接失败',
          description: '请先启动 Go ASR 后端',
          variant: 'destructive',
        });
        stopSpeechInput();
      };

      socket.onclose = () => {
        mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
        mediaStreamRef.current = null;
        mediaRecorderRef.current = null;
        speechSocketRef.current = null;
        setIsListening(false);
      };
    } catch (error) {
      setIsListening(false);
      toast({
        title: '无法启动录音',
        description: error instanceof Error ? error.message : '请检查麦克风权限后重试',
        variant: 'destructive',
      });
    }
  };

  const getErrorMessage = (error: unknown): string => {
    const errorStr = error instanceof Error ? error.message : String(error);
    
    if (errorStr.includes('Quota exceeded') || errorStr.includes('quota')) {
      return 'API 配额已用完。Google Gemini 免费版有使用限制，请稍后再试或升级 API 套餐。';
    }
    if (errorStr.includes('API key not valid') || errorStr.includes('invalid')) {
      return 'API Key 无效，请检查设置中的 API Key 是否正确。';
    }
    if (errorStr.includes('429') || errorStr.includes('rate limit')) {
      return '请求太频繁，请稍后再试。';
    }
    if (errorStr.includes('network') || errorStr.includes('fetch')) {
      return '网络连接失败，请检查网络设置。';
    }
    return `请求失败：${errorStr}`;
  };

  const generateResponses = async () => {
    if (!selectedScene) {
      toast({
        title: '请先选择场景',
        description: '先选一个场景再生成',
        variant: 'destructive',
      });
      return;
    }
    if (!question.trim()) {
      toast({
        title: '请输入问题',
        variant: 'destructive',
      });
      return;
    }
    if (selectedStyles.length === 0) {
      toast({
        title: '请至少选择一种回答风格',
        variant: 'destructive',
      });
      return;
    }

    const currentKey = modelType === 'deepseek' ? deepseekKey : geminiKey;
    if (!currentKey) {
      toast({
        title: `请先设置 ${modelType === 'deepseek' ? 'DeepSeek' : 'Gemini'} API Key`,
        description: '点击右上角的设置按钮',
        variant: 'destructive',
      });
      return;
    }

    setIsLoading(true);
    setResponses([]);

    try {
      let text = '';
      const styleConfigs = selectedStyles.map((styleId) => {
        const builtIn = builtInStyles.find((s) => s.id === styleId);
        if (builtIn) {
          const promptMap: Record<string, string> = {
            polite: 'polite and courteous, respectful tone',
            casual: 'casual and conversational, like talking to a friend',
            formal: 'formal and professional, business appropriate',
            humorous: 'humorous and light-hearted, with a touch of wit',
          };
          return { id: styleId, name: builtIn.name, prompt: promptMap[styleId] };
        }
        const custom = customStyles.find((s) => s.id === styleId);
        return { id: styleId, name: custom?.name || styleId, prompt: custom?.prompt || styleId };
      });

      const isEnglish = selectedLanguage.code.startsWith('en');
      const targetLangName = isEnglish ? selectedLanguage.prompt : selectedLanguage.name;
      const translationLang = isEnglish ? 'Chinese' : 'Chinese (中文)';

      const topicName = selectedTag?.name || selectedScene.name;

      const prompt = `You are a language assistant helping a Chinese user learn ${targetLangName}.

Context:
- Scene: ${selectedScene.name}
- Tag/Topic: ${topicName}
- User's question/situation: "${question}"
- Target language: ${targetLangName}

Please provide ${selectedStyles.length} different responses in ${targetLangName} for this situation, each with a different style:
${styleConfigs.map((s, i) => `${i + 1}. ${s.prompt} (style: ${s.name})`).join('\n')}

For each response, provide:
1. The response in ${targetLangName}
2. ${translationLang} translation

Format your answer exactly like this:
---
STYLE: [style name]
${targetLangName.toUpperCase()}: [response in ${targetLangName}]
CHINESE: [chinese translation]
---
(repeat for each style)

Keep responses natural and appropriate for the context.`;

      const generateWithGemini = async (key: string) => {
        const { GoogleGenerativeAI } = await import('@google/generative-ai');
        const genAI = new GoogleGenerativeAI(key);
        const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash-lite' });
        const result = await model.generateContent(prompt);
        return result.response.text();
      };

      const generateWithDeepSeek = async (key: string) => {
        const response = await fetch('https://api.deepseek.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${key}`,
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
        return data.choices[0].message.content;
      };

      if (modelType === 'deepseek') {
        try {
          text = await generateWithDeepSeek(currentKey);
        } catch (error) {
          if (!ENABLE_GEMINI_FALLBACK || !geminiKey) {
            throw error;
          }
          text = await generateWithGemini(geminiKey);
        }
      } else {
        text = await generateWithGemini(currentKey);
      }

      // 解析响应
      const parsedResponses: AIResponse[] = [];
      const blocks = text.split('---').filter((block) => block.trim());
      const responseLabel = targetLangName.toUpperCase().replace(/\s+/g, '\\s*');

      for (let i = 0; i < blocks.length && i < selectedStyles.length; i++) {
        const block = blocks[i];
        const styleNameMatch = block.match(/STYLE:\s*([^\n]+)/i);
        const responseMatch =
          block.match(new RegExp(`${responseLabel}:\\s*([^]+?)(?=CHINESE:|TRANSLATION:|$)`, 'i')) ||
          block.match(/(?:ENGLISH|RESPONSE|ANSWER):\s*([^]+?)(?=CHINESE:|TRANSLATION:|$)/i);
        const chineseMatch = block.match(/CHINESE:\s*([^]+?)(?=---|$)/i);

        if (responseMatch) {
          const styleName = styleNameMatch
            ? styleNameMatch[1].trim()
            : styleConfigs[i]?.name || selectedStyles[i];

          parsedResponses.push({
            id: `resp-${i}`,
            style: selectedStyles[i],
            styleName,
            content: responseMatch[1].trim(),
            translation: chineseMatch ? chineseMatch[1].trim() : undefined,
          });
        }
      }

      if (parsedResponses.length === 0 && text.trim()) {
        parsedResponses.push({
          id: 'resp-fallback',
          style: selectedStyles[0],
          styleName: styleConfigs[0]?.name || 'Response',
          content: text.trim(),
        });
      }

      if (parsedResponses.length === 0) {
        throw new Error('无法解析 AI 响应，请重试');
      }

      setResponses(parsedResponses);
    } catch (err) {
      const errorMsg = getErrorMessage(err);
      toast({
        title: '生成回答失败',
        description: errorMsg,
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const openCollectionDialog = (content: string, translation?: string) => {
    setCollectionDialog({ isOpen: true, content, translation });
    setCollectionNote('');
  };

  const saveCollection = () => {
      onAddCollection(
      'phrase',
      collectionDialog.content,
      collectionDialog.translation,
      collectionNote || undefined,
      undefined,
      selectedTag ? [selectedTag.name] : selectedScene ? [selectedScene.name] : undefined
    );
    setCollectionDialog({ isOpen: false, content: '' });
    toast({
      title: '已收藏',
      description: '可以在收藏夹中查看',
    });
  };

  const handleAddCustomStyle = () => {
    if (newStyleName.trim() && newStylePrompt.trim()) {
      onAddCustomStyle(newStyleName.trim(), newStylePrompt.trim());
      setNewStyleName('');
      setNewStylePrompt('');
      setIsAddStyleOpen(false);
      toast({
        title: '自定义风格已添加',
      });
    }
  };

  return (
    <div className="space-y-8 sm:space-y-12 max-w-2xl mx-auto animate-in fade-in slide-in-from-bottom-8 duration-1000">
      {/* 顶部场景信息卡片 */}
      {selectedScene && (
        <div className="flex flex-col items-center gap-4 sm:gap-6">
          <button
            type="button"
            aria-label={isListening ? 'Stop voice input' : 'Start voice input'}
            aria-pressed={isListening}
            className={`glass-bubble h-[4.5rem] w-[4.5rem] sm:h-24 sm:w-24 transition active:scale-95 ${
              isListening ? 'ring-4 ring-blue-400/20' : ''
            }`}
            onClick={toggleSpeechInput}
          >
            <AudioLines className={`h-8 w-8 sm:h-10 sm:w-10 stroke-[2.5] ${isListening ? 'text-red-500 animate-pulse' : 'text-blue-600'}`} />
          </button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" className="h-9 rounded-full bg-white/50 px-4 text-[10px] font-black uppercase tracking-widest text-black/40 hover:bg-white/70">
                Speech: {selectedSpeechLanguage.label}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="center" className="w-44 glass-card p-2 border-none shadow-2xl">
              {speechLanguages.map((lang) => (
                <DropdownMenuItem
                  key={lang.code}
                  onClick={() => {
                    if (isListening) stopSpeechInput();
                    setSelectedSpeechLanguage(lang);
                  }}
                  className="rounded-2xl cursor-pointer hover:bg-black/5 p-3 text-sm font-bold"
                >
                  {lang.name}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <div className="text-center space-y-2">
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight break-words">{selectedScene.name}</h2>
            {selectedTag && (
              <Badge variant="outline" className="glass-pill relative px-4 sm:px-6 py-2 pr-8 border-none bg-pink-50/50 text-pink-500 text-xs sm:text-sm font-bold shadow-sm max-w-full break-words">
                {selectedTag.name}
                <button
                  type="button"
                  aria-label="Clear selected tag"
                  className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-white text-black/30 shadow-sm ring-1 ring-black/5 transition hover:text-red-400 hover:scale-105"
                  onClick={onClearSelectedTag}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </Badge>
            )}
          </div>
        </div>
      )}

      <Card className="glass-card border-none overflow-hidden">
        <CardContent className="space-y-7 sm:space-y-10 p-5 sm:p-10">
          {/* 语言和风格选择 */}
          <div className="space-y-6 sm:space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span className="text-[11px] sm:text-[12px] font-black text-black/30 uppercase tracking-[0.25em] sm:tracking-[0.3em]">Select Style</span>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="sm" className="h-10 w-full sm:w-auto justify-center px-4 rounded-full hover:bg-black/5 transition-colors gap-3 bg-white/40">
                    <span className="text-xl leading-none">{selectedLanguage.flag}</span>
                    <span className="text-xs font-black uppercase tracking-wider">{selectedLanguage.name}</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56 glass-card p-2 border-none shadow-2xl">
                  {languages.map((lang) => (
                    <DropdownMenuItem
                      key={lang.code}
                      onClick={() => setSelectedLanguage(lang)}
                      className="gap-3 rounded-2xl cursor-pointer hover:bg-black/5 p-3"
                    >
                      <span className="text-xl">{lang.flag}</span>
                      <span className={`text-sm ${selectedLanguage.code === lang.code ? 'font-bold' : 'font-medium'}`}>
                        {lang.name}
                      </span>
                      {selectedLanguage.code === lang.code && (
                        <span className="ml-auto text-blue-500">✓</span>
                      )}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
              {allStyles.map((style) => (
                <div
                  key={style.id}
                  onClick={() => handleStyleToggle(style.id)}
                  className={`relative flex min-h-14 flex-col items-center justify-center px-3 sm:px-4 py-3 sm:py-4 rounded-[20px] sm:rounded-[24px] cursor-pointer transition-all duration-500 group border-none ${
                    selectedStyles.includes(style.id)
                      ? 'glass-pill-selected text-foreground font-black'
                      : 'glass-pill text-black/30 hover:text-black/60'
                  }`}
                >
                  <span className="text-xs select-none tracking-tight text-center leading-tight break-words">{style.name}</span>
                  {customStyles.some((s) => s.id === style.id) && (
                    <div 
                      className="absolute -top-2 -right-2 p-1.5 bg-white rounded-full shadow-md opacity-0 group-hover:opacity-100 transition-all border border-black/5 hover:scale-110"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteCustomStyle(style.id);
                      }}
                    >
                      <X className="h-3 w-3 text-red-400" />
                    </div>
                  )}
                </div>
              ))}
              <Button
                variant="ghost"
                onClick={() => setIsAddStyleOpen(true)}
                className="glass-pill min-h-14 h-full rounded-[20px] sm:rounded-[24px] border-dashed border-black/10 hover:border-black/20 hover:bg-black/5 text-black/20"
              >
                <Plus className="h-5 w-5" />
              </Button>
            </div>
          </div>

          {/* 问题输入 */}
          <div className="space-y-5 sm:space-y-6">
            <div className="relative group">
              <Textarea
                placeholder="What would you like to talk about?"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                className="min-h-[150px] sm:min-h-[200px] px-5 sm:px-8 py-5 sm:py-8 resize-none rounded-[24px] sm:rounded-[32px] border-none bg-black/[0.03] focus-visible:ring-blue-500/10 focus-visible:bg-black/[0.01] transition-all text-base sm:text-lg placeholder:text-black/20 leading-relaxed"
                disabled={isLoading}
              />
              <div className="absolute bottom-4 right-5 sm:bottom-6 sm:right-8 flex items-center gap-2 sm:gap-3 pointer-events-none">
                <div className={`h-2 w-2 rounded-full ${deepseekKey ? 'bg-green-400' : 'bg-yellow-400'} opacity-40`} />
                <span className="text-[10px] font-black text-black/10 uppercase tracking-[0.2em]">
                  {modelType} engine
                </span>
              </div>
            </div>
            
            <Button
              onClick={generateResponses}
              disabled={isLoading || !selectedScene}
              className="w-full h-14 sm:h-20 rounded-[24px] sm:rounded-[32px] text-sm sm:text-lg font-black uppercase tracking-[0.16em] sm:tracking-[0.2em] shadow-2xl shadow-blue-500/20 bg-[#1D1D1F] text-white hover:bg-black transition-all active:scale-[0.98] disabled:opacity-20"
            >
              {isLoading ? (
                <div className="flex items-center gap-3 sm:gap-4">
                  <div className="h-5 w-5 border-3 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>Processing</span>
                </div>
              ) : (
                <div className="flex items-center gap-3 sm:gap-4">
                  <Sparkles className="h-5 w-5 sm:h-6 sm:w-6" />
                  <span>Generate</span>
                </div>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* 回答列表 */}
      {responses.length > 0 && (
        <div className="space-y-7 sm:space-y-10 pb-8 sm:pb-12">
          <div className="flex items-center justify-center gap-4 py-4">
            <div className="h-[1px] w-12 bg-black/5" />
            <span className="text-[11px] sm:text-[12px] font-black text-black/20 uppercase tracking-[0.3em] sm:tracking-[0.4em]">Suggestions</span>
            <div className="h-[1px] w-12 bg-black/5" />
          </div>
          
          <div className="grid gap-5 sm:gap-10">
            {responses.map((response) => (
              <div
                key={response.id}
                className="glass-card group relative p-5 sm:p-10 transition-all duration-700 hover:shadow-[0_30px_60px_rgba(0,0,0,0.08)] sm:hover:-translate-y-2 border-none bg-white/80"
              >
                <div className="flex items-start justify-between gap-3 mb-5 sm:mb-8">
                  <div className="max-w-[calc(100%-3rem)] px-4 sm:px-6 py-2 rounded-full bg-blue-50 text-blue-600 font-black text-[10px] sm:text-[11px] uppercase tracking-widest shadow-sm break-words">
                    {response.styleName}
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-10 w-10 sm:h-12 sm:w-12 rounded-full text-black/20 hover:text-pink-500 hover:bg-pink-50 transition-all duration-500 shrink-0"
                    onClick={() =>
                      openCollectionDialog(
                        response.content,
                        response.translation
                      )
                    }
                  >
                    <Bookmark className="h-6 w-6 stroke-[1.5]" />
                  </Button>
                </div>
                <div className="space-y-5 sm:space-y-8">
                  <p className="text-lg sm:text-2xl font-bold leading-relaxed text-[#1D1D1F] tracking-tight break-words">
                    {response.content}
                  </p>
                  {response.translation && (
                    <div className="pt-5 sm:pt-8 border-t border-black/5">
                      <p className="text-sm sm:text-base font-medium text-black/40 leading-relaxed italic break-words">
                        {response.translation}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 自定义风格对话框 */}
      <Dialog open={isAddStyleOpen} onOpenChange={setIsAddStyleOpen}>
        <DialogContent className="glass-card border-none sm:max-w-[480px] p-6 sm:p-10">
          <DialogHeader>
            <DialogTitle className="text-2xl font-black">添加自定义风格</DialogTitle>
            <DialogDescription className="text-black/40">
              创建你自己的回答风格
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-6 py-6">
            <div className="space-y-3">
              <label className="text-[11px] font-black text-black/30 uppercase tracking-[0.2em]">风格名称</label>
              <Input
                placeholder="例如：简洁、委婉、直接..."
                value={newStyleName}
                onChange={(e) => setNewStyleName(e.target.value)}
                className="h-12 rounded-2xl bg-black/[0.03] border-none focus-visible:ring-blue-500/10"
              />
            </div>
            <div className="space-y-3">
              <label className="text-[11px] font-black text-black/30 uppercase tracking-[0.2em]">风格描述（英文）</label>
              <Textarea
                placeholder="例如：brief and concise, get straight to the point"
                value={newStylePrompt}
                onChange={(e) => setNewStylePrompt(e.target.value)}
                className="min-h-[100px] rounded-2xl bg-black/[0.03] border-none focus-visible:ring-blue-500/10 resize-none"
              />
              <p className="text-[10px] text-black/20 font-medium">
                用英文描述你想要的风格特点，AI 会根据这个描述生成回答
              </p>
            </div>
          </div>
          <DialogFooter className="gap-3">
            <Button variant="ghost" onClick={() => setIsAddStyleOpen(false)} className="rounded-full font-bold px-8 hover:bg-black/5">
              取消
            </Button>
            <Button onClick={handleAddCustomStyle} className="rounded-full bg-[#1D1D1F] text-white hover:bg-black font-bold px-8">
              添加
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 收藏对话框 */}
      <Dialog
        open={collectionDialog.isOpen}
        onOpenChange={(open) =>
          setCollectionDialog((prev) => ({ ...prev, isOpen: open }))
        }
      >
        <DialogContent className="glass-card border-none sm:max-w-[480px] p-6 sm:p-10">
          <DialogHeader>
            <DialogTitle className="text-2xl font-black">收藏词组</DialogTitle>
            <DialogDescription className="text-black/40">添加笔记（可选）</DialogDescription>
          </DialogHeader>
          <div className="space-y-6 py-6">
            <div className="p-6 bg-black/[0.03] rounded-[24px] border-none">
              <p className="text-lg font-bold text-[#1D1D1F]">{collectionDialog.content}</p>
              {collectionDialog.translation && (
                <p className="text-sm text-black/40 mt-2 font-medium italic">
                  {collectionDialog.translation}
                </p>
              )}
            </div>
            <div className="space-y-3">
              <label className="text-[11px] font-black text-black/30 uppercase tracking-[0.2em]">笔记</label>
              <Input
                placeholder="添加一些备注..."
                value={collectionNote}
                onChange={(e) => setCollectionNote(e.target.value)}
                className="h-12 rounded-2xl bg-black/[0.03] border-none focus-visible:ring-blue-500/10"
              />
            </div>
          </div>
          <DialogFooter className="gap-3">
            <Button
              variant="ghost"
              onClick={() =>
                setCollectionDialog({ isOpen: false, content: '' })
              }
              className="rounded-full font-bold px-8 hover:bg-black/5"
            >
              取消
            </Button>
            <Button onClick={saveCollection} className="rounded-full bg-[#1D1D1F] text-white hover:bg-black font-bold px-8">收藏</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
