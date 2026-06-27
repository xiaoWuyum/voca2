import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  AudioLines,
  BookOpen,
  Bookmark,
  History,
  MessageSquare,
  Pause,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useAsrSpeech } from '@/hooks/useAsrSpeech';
import { useBrowserSpeech } from '@/hooks/useBrowserSpeech';
import { useToast } from '@/hooks/use-toast';
import { analyzeSpeechSegment, type KeywordItem, type SpeechAnalysisResult } from '@/services/speechAnalysis';

type WordType = 'hypernym' | 'collocation' | 'hyponym';

interface WordItem extends KeywordItem {
  id: string;
  type: WordType;
}

interface LiveCoachProps {
  deepseekKey: string;
  geminiKey: string;
  onAddCollection: (
    type: 'phrase' | 'grammar' | 'vocabulary',
    content: string,
    translation?: string,
    note?: string,
    context?: string,
    tags?: string[]
  ) => void;
}

interface AnalysisHistoryItem {
  id: number;
  text: string;
  analysis: SpeechAnalysisResult;
}

const typeLabels: Record<WordType, string> = {
  hypernym: 'Topic',
  collocation: 'Phrase',
  hyponym: 'Word',
};

const typeClasses: Record<WordType, string> = {
  hypernym: 'bg-blue-50 text-blue-600 border-blue-100',
  collocation: 'bg-teal-50 text-teal-700 border-teal-100',
  hyponym: 'bg-pink-50 text-pink-600 border-pink-100',
};

const sentenceEndings = ['.', '?', '!', '\u3002', '\uff1f', '\uff01'];
const SPEECH_PROVIDER = (import.meta.env.VITE_SPEECH_PROVIDER || 'asr').toLowerCase();

const speechLanguages = [
  { code: 'auto', label: 'Auto Detect', shortLabel: 'Auto' },
  { code: 'en-US', label: 'English', shortLabel: 'EN' },
  { code: 'zh-CN', label: 'Chinese', shortLabel: '中文' },
] as const;

const flattenWords = (analysis: SpeechAnalysisResult | null): WordItem[] => {
  if (!analysis) return [];
  return [
    ...analysis.keywords.hypernyms.map((item, index) => ({
      ...item,
      id: `hypernym-${analysis.segmentId}-${index}`,
      type: 'hypernym' as const,
    })),
    ...analysis.keywords.collocations.map((item, index) => ({
      ...item,
      id: `collocation-${analysis.segmentId}-${index}`,
      type: 'collocation' as const,
    })),
    ...analysis.keywords.hyponyms.map((item, index) => ({
      ...item,
      id: `hyponym-${analysis.segmentId}-${index}`,
      type: 'hyponym' as const,
    })),
  ];
};

export function LiveCoach({ deepseekKey, geminiKey, onAddCollection }: LiveCoachProps) {
  const [speechLanguage, setSpeechLanguage] = useState<(typeof speechLanguages)[number]>(speechLanguages[0]);
  const browserSpeech = useBrowserSpeech(speechLanguage.code === 'auto' ? 'en-US' : speechLanguage.code);
  const asrSpeech = useAsrSpeech(speechLanguage.code);
  const speech = SPEECH_PROVIDER === 'browser' ? browserSpeech : asrSpeech;
  const {
    isListening,
    transcript,
    error,
    startListening,
    stopListening,
    resetSpeech,
    clearError,
  } = speech;
  const [isPaused, setIsPaused] = useState(false);
  const [manualText, setManualText] = useState('');
  const [includePolishing, setIncludePolishing] = useState(true);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [currentAnalysis, setCurrentAnalysis] = useState<SpeechAnalysisResult | null>(null);
  const [history, setHistory] = useState<AnalysisHistoryItem[]>([]);
  const [savedWords, setSavedWords] = useState<WordItem[]>([]);
  const [selectedWord, setSelectedWord] = useState<WordItem | null>(null);
  const lastProcessedTranscript = useRef('');
  const pauseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const segmentIdRef = useRef(1);
  const { toast } = useToast();

  const words = useMemo(() => flattenWords(currentAnalysis), [currentAnalysis]);
  const activeProvider = (import.meta.env.VITE_AI_PROVIDER || (deepseekKey ? 'deepseek' : 'gemini')).toLowerCase();

  const runAnalysis = useCallback(
    async (text: string) => {
      const content = text.trim();
      if (content.length < 2) return;
      if (!deepseekKey && !geminiKey) {
        toast({
          title: 'Missing API key',
          description: 'Set VITE_DEEPSEEK_API_KEY or VITE_GEMINI_API_KEY in .env.',
          variant: 'destructive',
        });
        return;
      }

      const segmentId = segmentIdRef.current;
      segmentIdRef.current += 1;
      setIsAnalyzing(true);
      try {
        const analysis = await analyzeSpeechSegment({
          text: content,
          segmentId,
          includePolishing,
          deepseekKey,
          geminiKey,
        });
        setCurrentAnalysis(analysis);
        setHistory((prev) => [{ id: segmentId, text: content, analysis }, ...prev]);
      } catch (err) {
        toast({
          title: 'Analysis failed',
          description: err instanceof Error ? err.message : 'Unable to analyze this segment.',
          variant: 'destructive',
        });
      } finally {
        setIsAnalyzing(false);
      }
    },
    [deepseekKey, geminiKey, includePolishing, toast]
  );

  useEffect(() => {
    if (!isListening || isPaused) return;

    const trimmed = transcript.trim();
    if (!trimmed || trimmed === lastProcessedTranscript.current) return;

    const newContent = trimmed.slice(lastProcessedTranscript.current.length).trim();
    if (newContent.length < 3) return;

    const processSegment = () => {
      const latestTrimmed = transcript.trim();
      const latestNewContent = latestTrimmed.slice(lastProcessedTranscript.current.length).trim();
      if (latestNewContent.length < 3) return;
      lastProcessedTranscript.current = latestTrimmed;
      void runAnalysis(latestNewContent);
    };

    if (sentenceEndings.includes(trimmed.slice(-1))) {
      processSegment();
      return;
    }

    if (pauseTimerRef.current) clearTimeout(pauseTimerRef.current);
    pauseTimerRef.current = setTimeout(processSegment, 900);

    return () => {
      if (pauseTimerRef.current) clearTimeout(pauseTimerRef.current);
    };
  }, [isListening, isPaused, runAnalysis, transcript]);

  const toggleListening = () => {
    if (isListening) {
      stopListening();
      setIsPaused(true);
      return;
    }
    startListening();
    setIsPaused(false);
  };

  const resetSession = () => {
    stopListening();
    resetSpeech();
    setIsPaused(false);
    setCurrentAnalysis(null);
    setHistory([]);
    setSelectedWord(null);
    lastProcessedTranscript.current = '';
    segmentIdRef.current = 1;
  };

  const saveWord = (word: WordItem) => {
    setSavedWords((prev) => {
      if (prev.some((item) => item.en.toLowerCase() === word.en.toLowerCase())) return prev;
      return [word, ...prev];
    });
    onAddCollection('vocabulary', word.en, word.cn, `Live Coach ${typeLabels[word.type]}`, currentAnalysis?.raw, [
      'Live Coach',
      typeLabels[word.type],
    ]);
    toast({ title: 'Saved', description: `${word.en} added to collection.` });
    setSelectedWord(null);
  };

  const submitManualText = () => {
    void runAnalysis(manualText);
    setManualText('');
  };

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-5 pb-8 lg:grid-cols-[minmax(0,1fr)_340px]">
      <section className="relative min-h-[640px] overflow-hidden rounded-[28px] border border-white/50 bg-[#F7FAFB] px-5 py-6 shadow-[0_24px_70px_rgba(20,35,45,0.08)] sm:px-8">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(255,255,255,0.95),transparent_35%),radial-gradient(circle_at_85%_10%,rgba(191,219,254,0.45),transparent_28%),radial-gradient(circle_at_50%_88%,rgba(153,246,228,0.32),transparent_34%)]" />
        <div className="relative z-10 flex flex-col gap-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-white/70 px-3 py-1 text-[10px] font-black uppercase tracking-[0.22em] text-slate-400">
                <AudioLines className="h-3.5 w-3.5 text-blue-500" />
                Live Coach
              </div>
              <h2 className="text-3xl font-black tracking-tight text-slate-900 sm:text-4xl">Realtime Speech Analysis</h2>
              <p className="mt-2 max-w-xl text-sm font-medium leading-relaxed text-slate-500">
                Speak in English, then Voca extracts useful phrases, related words, and a polished version of each segment.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="rounded-full border-white/70 bg-white/70 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-slate-500">
                {activeProvider} engine
              </Badge>
              <Badge variant="outline" className="rounded-full border-white/70 bg-white/70 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-slate-500">
                {SPEECH_PROVIDER === 'browser' ? 'browser speech' : 'local asr'}
              </Badge>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" className="h-9 rounded-full border-white/70 bg-white/70 px-4 text-[10px] font-black uppercase tracking-widest text-slate-500">
                    {speechLanguage.shortLabel}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="rounded-2xl border-white/60 bg-white/95 p-2">
                  {speechLanguages.map((language) => (
                    <DropdownMenuItem
                      key={language.code}
                      className="rounded-xl text-sm font-bold"
                      onClick={() => {
                        if (isListening) stopListening();
                        setIsPaused(false);
                        setSpeechLanguage(language);
                      }}
                    >
                      {language.label}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
              <Button
                variant={includePolishing ? 'default' : 'outline'}
                className="h-9 rounded-full px-4 text-[10px] font-black uppercase tracking-widest"
                onClick={() => setIncludePolishing((prev) => !prev)}
              >
                <Sparkles className="mr-2 h-3.5 w-3.5" />
                Polish
              </Button>
            </div>
          </div>

          {error && (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-red-100 bg-red-50/80 px-4 py-3 text-sm text-red-600">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4" />
                <span>{error}</span>
              </div>
              <button type="button" onClick={clearError} className="rounded-full p-1 hover:bg-red-100">
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          <div className="flex flex-1 flex-col items-center justify-center gap-8 py-6">
            <button
              type="button"
              onClick={toggleListening}
              className={`relative flex h-52 w-52 items-center justify-center rounded-full border transition duration-500 sm:h-64 sm:w-64 ${
                isListening
                  ? 'scale-105 border-blue-200 bg-blue-100/40 shadow-[0_0_90px_rgba(96,165,250,0.45)]'
                  : isPaused
                    ? 'border-teal-200 bg-teal-50/50 shadow-[0_0_70px_rgba(45,212,191,0.24)]'
                    : 'border-white/80 bg-white/40 shadow-[0_30px_80px_rgba(15,23,42,0.08)]'
              }`}
              aria-pressed={isListening}
            >
              <span className={`absolute inset-7 rounded-full blur-2xl ${isListening ? 'animate-pulse bg-blue-300/50' : 'bg-white/50'}`} />
              <span className="absolute inset-0 rounded-full bg-gradient-to-br from-white/80 via-white/20 to-transparent" />
              <span className="relative flex h-24 w-24 items-center justify-center rounded-full bg-white/70 text-blue-600 shadow-inner">
                {isListening ? <Pause className="h-10 w-10" /> : <Play className="h-10 w-10 fill-current" />}
              </span>
            </button>

            <div className="flex flex-wrap justify-center gap-3">
              <Button className="h-11 rounded-full px-5 font-bold" onClick={toggleListening}>
                {isListening ? 'Pause Capture' : isPaused ? 'Resume Capture' : 'Start Capture'}
              </Button>
              <Button variant="outline" className="h-11 rounded-full px-5 font-bold" onClick={resetSession}>
                <RotateCcw className="mr-2 h-4 w-4" />
                Reset
              </Button>
            </div>

            <Card className="w-full max-w-2xl border-none bg-white/75 shadow-sm">
              <CardContent className="space-y-4 p-5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[10px] font-black uppercase tracking-[0.25em] text-slate-300">Caption</span>
                  {isAnalyzing && <span className="text-[10px] font-black uppercase tracking-widest text-blue-500">Analyzing...</span>}
                </div>
                <p className="min-h-16 text-center text-sm font-medium leading-relaxed text-slate-600">
                  {transcript || (isListening ? 'Listening...' : 'Press Start Capture or analyze text manually.')}
                </p>
                {currentAnalysis?.polished && (
                  <div className="rounded-2xl border border-blue-100 bg-blue-50/60 p-4">
                    <div className="mb-1 flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-blue-500">
                      <Sparkles className="h-3.5 w-3.5" />
                      Polished Suggestion
                    </div>
                    <p className="text-sm font-bold leading-relaxed text-slate-800">{currentAnalysis.polished}</p>
                    {currentAnalysis.reason && <p className="mt-2 text-xs leading-relaxed text-slate-500">{currentAnalysis.reason}</p>}
                  </div>
                )}
              </CardContent>
            </Card>

            <div className="grid w-full max-w-3xl gap-3 sm:grid-cols-[1fr_auto]">
              <Textarea
                value={manualText}
                onChange={(event) => setManualText(event.target.value)}
                placeholder="Type a sentence here if browser speech recognition is unavailable..."
                className="min-h-20 rounded-3xl border-white/70 bg-white/70"
              />
              <Button className="h-full min-h-14 rounded-3xl px-6 font-black" onClick={submitManualText} disabled={!manualText.trim() || isAnalyzing}>
                <Send className="mr-2 h-4 w-4" />
                Analyze
              </Button>
            </div>
          </div>

          {words.length > 0 && (
            <div className="relative z-10 rounded-[24px] border border-white/60 bg-white/55 p-4">
              <div className="mb-4 flex items-center justify-between gap-3">
                <span className="text-[10px] font-black uppercase tracking-[0.25em] text-slate-400">Keyword Cloud</span>
                <span className="text-xs font-bold text-slate-400">{words.length} items</span>
              </div>
              <div className="flex flex-wrap justify-center gap-3">
                {words.map((word, index) => (
                  <button
                    key={word.id}
                    type="button"
                    className={`rounded-full border px-4 py-2 text-sm font-bold transition hover:-translate-y-0.5 hover:shadow-sm ${typeClasses[word.type]} ${
                      index % 3 === 0 ? 'text-base' : ''
                    }`}
                    onClick={() => setSelectedWord(word)}
                  >
                    {word.en}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {selectedWord && (
          <div className="absolute inset-x-5 bottom-5 z-20 mx-auto max-w-md rounded-[24px] border border-white/70 bg-white/90 p-5 shadow-2xl backdrop-blur-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">{typeLabels[selectedWord.type]}</span>
                <h3 className="mt-1 text-xl font-black text-slate-900">{selectedWord.en}</h3>
                {selectedWord.cn && <p className="mt-2 text-sm font-medium text-slate-500">{selectedWord.cn}</p>}
              </div>
              <button type="button" className="rounded-full p-2 hover:bg-slate-100" onClick={() => setSelectedWord(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <Button className="mt-5 w-full rounded-full font-bold" onClick={() => saveWord(selectedWord)}>
              <Bookmark className="mr-2 h-4 w-4" />
              Save to Collection
            </Button>
          </div>
        )}
      </section>

      <aside className="space-y-5">
        <Tabs defaultValue="summary" className="rounded-[28px] border border-white/50 bg-white/70 p-4 shadow-sm backdrop-blur-xl">
          <TabsList className="grid w-full grid-cols-3 rounded-2xl bg-slate-100/70">
            <TabsTrigger value="summary" className="rounded-xl text-[10px] font-black uppercase tracking-widest">
              Summary
            </TabsTrigger>
            <TabsTrigger value="history" className="rounded-xl text-[10px] font-black uppercase tracking-widest">
              History
            </TabsTrigger>
            <TabsTrigger value="words" className="rounded-xl text-[10px] font-black uppercase tracking-widest">
              Words
            </TabsTrigger>
          </TabsList>

          <TabsContent value="summary" className="mt-5 space-y-5">
            <PanelTitle icon={MessageSquare} title="Current Segment" />
            <div className="rounded-3xl bg-slate-50/80 p-4">
              <p className="text-xs font-bold uppercase tracking-widest text-slate-300">Raw</p>
              <p className="mt-2 text-sm font-medium leading-relaxed text-slate-600">{currentAnalysis?.raw || 'Waiting for input...'}</p>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <Stat label="Topics" value={currentAnalysis?.keywords.hypernyms.length || 0} />
              <Stat label="Phrases" value={currentAnalysis?.keywords.collocations.length || 0} />
              <Stat label="Words" value={currentAnalysis?.keywords.hyponyms.length || 0} />
            </div>
          </TabsContent>

          <TabsContent value="history" className="mt-5 max-h-[520px] space-y-3 overflow-y-auto pr-1">
            <PanelTitle icon={History} title="Segment History" />
            {history.length === 0 ? (
              <EmptyState text="No analyzed segments yet." />
            ) : (
              history.map((item) => (
                <div key={item.id} className="rounded-3xl border border-slate-100 bg-white/70 p-4">
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-300">Segment #{item.id}</p>
                  <p className="mt-2 text-sm font-medium leading-relaxed text-slate-600">{item.text}</p>
                  <p className="mt-3 rounded-2xl bg-teal-50/70 p-3 text-sm font-bold leading-relaxed text-slate-800">{item.analysis.polished}</p>
                </div>
              ))
            )}
          </TabsContent>

          <TabsContent value="words" className="mt-5 max-h-[520px] space-y-4 overflow-y-auto pr-1">
            <PanelTitle icon={BookOpen} title="Saved Words" />
            {savedWords.length === 0 ? (
              <EmptyState text="Save words from the cloud to keep them here." />
            ) : (
              savedWords.map((word) => (
                <div key={word.id} className="rounded-2xl border border-slate-100 bg-white/70 p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-black text-slate-800">{word.en}</p>
                      {word.cn && <p className="text-xs font-medium text-slate-400">{word.cn}</p>}
                    </div>
                    <Badge variant="outline" className="rounded-full text-[9px] font-black uppercase">
                      {typeLabels[word.type]}
                    </Badge>
                  </div>
                </div>
              ))
            )}
          </TabsContent>
        </Tabs>

        <div className="rounded-[28px] border border-white/50 bg-white/70 p-5 shadow-sm backdrop-blur-xl">
          <PanelTitle icon={Sparkles} title="How It Works" />
          <p className="mt-3 text-sm font-medium leading-relaxed text-slate-500">
            Voca listens for short speech segments, waits for a sentence ending or a brief pause, then asks the selected AI provider for a polished sentence and layered vocabulary.
          </p>
        </div>
      </aside>
    </div>
  );
}

function PanelTitle({ icon: Icon, title }: { icon: typeof Sparkles; title: string }) {
  return (
    <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.22em] text-slate-400">
      <Icon className="h-4 w-4 text-blue-500" />
      {title}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl bg-slate-50/80 p-3 text-center">
      <p className="text-lg font-black text-slate-800">{value}</p>
      <p className="text-[9px] font-black uppercase tracking-widest text-slate-300">{label}</p>
    </div>
  );
}

function EmptyState({ text }: { text: string }) {
  return <p className="rounded-3xl bg-slate-50/80 p-8 text-center text-sm font-medium text-slate-400">{text}</p>;
}
