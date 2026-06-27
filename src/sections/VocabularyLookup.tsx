import { useState } from 'react';
import { Search, Bookmark, Loader2, BookOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';

interface VocabularyLookupProps {
  apiKey: string;
  onAddVocabulary: (data: {
    word: string;
    englishDefinition: string;
    chineseDefinition: string;
    synonyms: string[];
    examples: string[];
  }) => void;
  onAddCollection: (
    type: 'vocabulary',
    content: string,
    translation?: string,
    note?: string
  ) => void;
}

interface VocabularyResult {
  word: string;
  englishDefinition: string;
  chineseDefinition: string;
  synonyms: string[];
  examples: string[];
}

// 支持的语言
const languages = [
  { code: 'en', name: '英语', flag: '🇺🇸', prompt: 'English' },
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

export function VocabularyLookup({
  apiKey,
  onAddVocabulary,
  onAddCollection,
}: VocabularyLookupProps) {
  const [word, setWord] = useState('');
  const [selectedLanguage, setSelectedLanguage] = useState(languages[0]);
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<VocabularyResult | null>(null);
  const [collectionDialog, setCollectionDialog] = useState<{
    isOpen: boolean;
    content: string;
    translation?: string;
  }>({ isOpen: false, content: '' });
  const [collectionNote, setCollectionNote] = useState('');
  const { toast } = useToast();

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
    return `查询失败：${errorStr}`;
  };

  const lookupWord = async () => {
    if (!word.trim()) {
      toast({
        title: '请输入单词',
        variant: 'destructive',
      });
      return;
    }
    if (!apiKey) {
      toast({
        title: '请先设置 API Key',
        description: '点击右上角的设置按钮',
        variant: 'destructive',
      });
      return;
    }

    setIsLoading(true);
    setResult(null);

    try {
      const { GoogleGenerativeAI } = await import('@google/generative-ai');
      const genAI = new GoogleGenerativeAI(apiKey);
      const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash-lite' });

      const prompt = `You are a ${selectedLanguage.prompt} dictionary for Chinese learners.

Please explain the ${selectedLanguage.prompt} word: "${word.trim()}"

Provide:
1. Definition in simple ${selectedLanguage.prompt}
2. 3-5 synonyms in ${selectedLanguage.prompt} (if applicable)
3. Chinese translation/definition
4. 2 example sentences in ${selectedLanguage.prompt} with Chinese translations

Format exactly like this:
DEFINITION: [definition in ${selectedLanguage.prompt}]
SYNONYMS: [synonym1, synonym2, synonym3]
CHINESE: [chinese definition]
EXAMPLE1: [first example sentence]
EXAMPLE1_TRANS: [chinese translation]
EXAMPLE2: [second example sentence]
EXAMPLE2_TRANS: [chinese translation]`;

      const geminiResult = await model.generateContent(prompt);
      const text = geminiResult.response.text();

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

      const parsedResult: VocabularyResult = {
        word: word.trim(),
        englishDefinition: definitionMatch
          ? definitionMatch[1].trim()
          : 'No definition found',
        chineseDefinition: chineseMatch
          ? chineseMatch[1].trim()
          : '未找到释义',
        synonyms: synonyms.slice(0, 5),
        examples,
      };

      setResult(parsedResult);
      onAddVocabulary(parsedResult);
    } catch (err) {
      const errorMsg = getErrorMessage(err);
      toast({
        title: '查询失败',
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
      'vocabulary',
      collectionDialog.content,
      collectionDialog.translation,
      collectionNote || undefined
    );
    setCollectionDialog({ isOpen: false, content: '' });
    toast({
      title: '已收藏',
      description: '可以在收藏夹中查看',
    });
  };

  return (
    <div className="space-y-8 sm:space-y-12 max-w-2xl mx-auto animate-in fade-in slide-in-from-bottom-8 duration-1000">
      <div className="flex flex-col items-center gap-4 sm:gap-6">
        <div className="glass-bubble h-[4.5rem] w-[4.5rem] sm:h-24 sm:w-24">
          <BookOpen className="h-8 w-8 sm:h-10 sm:w-10 text-pink-500 stroke-[2.5]" />
        </div>
        <div className="text-center space-y-2">
          <h2 className="text-2xl sm:text-3xl font-black tracking-tight">Dictionary</h2>
          <p className="text-xs sm:text-sm font-bold text-black/30 uppercase tracking-[0.18em] sm:tracking-[0.2em]">Explore and Learn</p>
        </div>
      </div>

      <Card className="glass-card border-none overflow-hidden">
        <CardContent className="space-y-7 sm:space-y-10 p-5 sm:p-10">
          {/* 语言选择 */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span className="text-[11px] sm:text-[12px] font-black text-black/30 uppercase tracking-[0.25em] sm:tracking-[0.3em]">Source Language</span>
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

          <div className="space-y-6">
            <div className="relative group">
              <Search className="absolute left-5 sm:left-6 top-1/2 -translate-y-1/2 h-5 w-5 sm:h-6 sm:w-6 text-black/20 group-focus-within:text-blue-500 transition-colors" />
              <Input
                placeholder={`Search ${selectedLanguage.name} word...`}
                value={word}
                onChange={(e) => setWord(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && lookupWord()}
                disabled={isLoading}
                className="pl-[3.25rem] sm:pl-16 pr-16 h-14 sm:h-20 rounded-[24px] sm:rounded-[32px] border-none bg-black/[0.03] focus-visible:ring-blue-500/10 focus-visible:bg-black/[0.01] transition-all text-base sm:text-xl placeholder:text-black/20 font-bold"
              />
              <div className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2">
                <Button
                  onClick={lookupWord}
                  disabled={isLoading || !word.trim()}
                  className="h-10 w-10 sm:h-12 sm:w-12 rounded-full bg-[#1D1D1F] text-white hover:bg-black transition-all active:scale-90"
                >
                  {isLoading ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <Search className="h-5 w-5" />
                  )}
                </Button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 查询结果 */}
      {result && (
        <div className="space-y-7 sm:space-y-10 pb-8 sm:pb-12 animate-in fade-in slide-in-from-bottom-8 duration-700">
          <Card className="glass-card border-none p-5 sm:p-12 space-y-8 sm:space-y-12 overflow-hidden relative bg-white/90">
            <div className="absolute top-0 right-0 p-6 sm:p-12 opacity-5">
              <BookOpen className="h-32 w-32 sm:h-48 sm:w-48 rotate-12" />
            </div>
            
            <div className="flex items-start justify-between gap-4 relative z-10">
              <div className="space-y-2 min-w-0">
                <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                  <span className="text-3xl sm:text-4xl leading-none shrink-0">{selectedLanguage.flag}</span>
                  <h2 className="text-3xl sm:text-5xl font-black tracking-tighter text-[#1D1D1F] break-words min-w-0">{result.word}</h2>
                </div>
                <p className="text-[10px] sm:text-[12px] font-black text-black/20 uppercase tracking-[0.3em] sm:tracking-[0.4em] sm:ml-16">Word Result</p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                className="h-11 w-11 sm:h-16 sm:w-16 rounded-full text-black/10 hover:text-blue-500 hover:bg-blue-50 transition-all duration-500 shrink-0"
                onClick={() =>
                  openCollectionDialog(
                    result.word,
                    result.chineseDefinition
                  )
                }
              >
                <Bookmark className="h-5 w-5 sm:h-8 sm:w-8 stroke-[1.5]" />
              </Button>
            </div>

            <div className="grid gap-8 sm:gap-12 relative z-10">
              {/* 释义 */}
              <div className="grid sm:grid-cols-2 gap-8 sm:gap-12">
                <div className="space-y-4 sm:space-y-6">
                  <span className="text-[10px] sm:text-[11px] font-black text-black/30 uppercase tracking-[0.25em] sm:tracking-[0.3em] break-words">{selectedLanguage.name} Definition</span>
                  <p className="text-base sm:text-xl font-bold leading-relaxed text-[#1D1D1F]/80 break-words">{result.englishDefinition}</p>
                </div>
                <div className="space-y-4 sm:space-y-6">
                  <span className="text-[10px] sm:text-[11px] font-black text-black/30 uppercase tracking-[0.25em] sm:tracking-[0.3em]">Chinese Translation</span>
                  <p className="text-base sm:text-xl font-bold leading-relaxed text-blue-600/70 break-words">{result.chineseDefinition}</p>
                </div>
              </div>

              {/* 近义词 */}
              {result.synonyms.length > 0 && (
                <div className="space-y-4 sm:space-y-6">
                  <span className="text-[10px] sm:text-[11px] font-black text-black/30 uppercase tracking-[0.25em] sm:tracking-[0.3em]">Synonyms</span>
                  <div className="flex flex-wrap gap-3">
                    {result.synonyms.map((synonym, index) => (
                      <Badge key={index} className="glass-pill border-none px-4 sm:px-6 py-2 text-xs sm:text-sm font-bold text-black/50 bg-black/[0.03] break-words">
                        {synonym}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {/* 例句 */}
              {result.examples.length > 0 && (
                <div className="space-y-5 sm:space-y-8 pt-6 sm:pt-10 border-t border-black/5">
                  <span className="text-[10px] sm:text-[11px] font-black text-black/30 uppercase tracking-[0.25em] sm:tracking-[0.3em]">Examples</span>
                  <div className="grid gap-4 sm:gap-6">
                    {result.examples.map((example, index) => (
                      <div
                        key={index}
                        className="group/ex relative bg-black/[0.01] hover:bg-black/[0.03] p-5 sm:p-8 rounded-[22px] sm:rounded-[28px] transition-all duration-500"
                      >
                        <p className="text-base sm:text-lg font-bold leading-relaxed text-[#1D1D1F]/80 pr-10 sm:pr-12 break-words">{example}</p>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="absolute top-4 right-4 sm:top-6 sm:right-6 h-9 w-9 sm:h-10 sm:w-10 rounded-full opacity-100 sm:opacity-0 sm:group-hover/ex:opacity-100 transition-all duration-500 text-black/20 hover:text-pink-500 hover:bg-pink-50"
                          onClick={() => openCollectionDialog(example)}
                        >
                          <Bookmark className="h-5 w-5 stroke-[1.5]" />
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </Card>
        </div>
      )}

      {/* 收藏对话框 */}
      <Dialog
        open={collectionDialog.isOpen}
        onOpenChange={(open) =>
          setCollectionDialog((prev) => ({ ...prev, isOpen: open }))
        }
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>收藏</DialogTitle>
            <DialogDescription>添加笔记（可选）</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="p-3 bg-muted rounded-md">
              <p className="font-medium">{collectionDialog.content}</p>
              {collectionDialog.translation && (
                <p className="text-sm text-muted-foreground mt-1">
                  {collectionDialog.translation}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">笔记</label>
              <Input
                placeholder="添加一些备注..."
                value={collectionNote}
                onChange={(e) => setCollectionNote(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() =>
                setCollectionDialog({ isOpen: false, content: '' })
              }
            >
              取消
            </Button>
            <Button onClick={saveCollection}>收藏</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
