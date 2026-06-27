import { useEffect, useState } from 'react';
import {
  BookOpen,
  Bookmark,
  Menu,
  AudioLines,
  MessageSquare,
  Settings as SettingsIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet';
import { Toaster } from '@/components/ui/sonner';
import { useAppStore } from '@/hooks/useAppStore';
import { useGemini } from '@/hooks/useGemini';
import { useDeepSeek } from '@/hooks/useDeepSeek';
import { SceneManager } from '@/sections/SceneManager';
import { DialogueAssistant } from '@/sections/DialogueAssistant';
import { VocabularyLookup } from '@/sections/VocabularyLookup';
import { CollectionManager } from '@/sections/CollectionManager';
import { Settings as SettingsPanel } from '@/sections/Settings';
import { LiveCoach } from '@/sections/LiveCoach';
import type { Scene, Tag } from '@/types';

type TabType = 'dialogue' | 'live' | 'vocabulary' | 'collection' | 'settings';

function App() {
  const [activeTab, setActiveTab] = useState<TabType>('dialogue');
  const [selectedScene, setSelectedScene] = useState<Scene | null>(null);
  const [selectedTag, setSelectedTag] = useState<Tag | null>(null);
  const [dismissedTagSceneIds, setDismissedTagSceneIds] = useState<Set<string>>(new Set());
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const {
    state,
    isLoaded,
    addScene,
    updateScene,
    deleteScene,
    addTag,
    updateTag,
    deleteTag,
    addCustomStyle,
    deleteCustomStyle,
    addCollection,
    updateCollection,
    deleteCollection,
    addVocabularyQuery,
  } = useAppStore();

  const { apiKey: geminiKey, saveApiKey: saveGeminiKey, clearApiKey: clearGeminiKey } = useGemini();
  const { apiKey: deepseekKey, saveApiKey: saveDeepseekKey, clearApiKey: clearDeepseekKey } = useDeepSeek();

  useEffect(() => {
    if (!isLoaded) return;

    if (selectedTag && !state.tags.some((tag) => tag.id === selectedTag.id)) {
      setSelectedTag(null);
      return;
    }

    if (!selectedScene && state.scenes.length > 0) {
      const firstScene = state.scenes[0];
      setSelectedScene(firstScene);
      const firstTag = dismissedTagSceneIds.has(firstScene.id)
        ? null
        : state.tags.find((tag) => tag.sceneId === firstScene.id) || null;
      setSelectedTag(firstTag);
      return;
    }

    if (selectedScene && !selectedTag && !dismissedTagSceneIds.has(selectedScene.id)) {
      const firstTag = state.tags.find((tag) => tag.sceneId === selectedScene.id) || null;
      if (firstTag) {
        setSelectedTag(firstTag);
      }
    }
  }, [dismissedTagSceneIds, isLoaded, selectedScene, selectedTag, state.scenes, state.tags]);

  const handleSelectScene = (scene: Scene | null) => {
    setSelectedScene(scene);
    setSelectedTag(null);
    if (scene) {
      setDismissedTagSceneIds((prev) => {
        const next = new Set(prev);
        next.delete(scene.id);
        return next;
      });
    }
  };

  const handleSelectTag = (tag: Tag | null) => {
    setSelectedTag(tag);
    if (tag) {
      setDismissedTagSceneIds((prev) => {
        const next = new Set(prev);
        next.delete(tag.sceneId);
        return next;
      });
    }
  };

  const handleClearSelectedTag = () => {
    if (selectedScene) {
      setDismissedTagSceneIds((prev) => new Set(prev).add(selectedScene.id));
    }
    setSelectedTag(null);
  };

  const handleAddCollection = (
    type: 'phrase' | 'grammar' | 'vocabulary',
    content: string,
    translation?: string,
    note?: string,
    context?: string,
    tags?: string[]
  ) => {
    addCollection(type, content, translation, note, context, tags);
  };

  const handleAddVocabulary = (data: {
    word: string;
    englishDefinition: string;
    chineseDefinition: string;
    synonyms: string[];
    examples: string[];
  }) => {
    addVocabularyQuery(
      data.word,
      data.englishDefinition,
      data.chineseDefinition,
      data.synonyms,
      data.examples
    );
  };

  const handleClearAllData = () => {
    localStorage.removeItem('english-learning-assistant-v2');
    localStorage.removeItem('gemini-api-key');
    localStorage.removeItem('deepseek-api-key');
  };

  const renderContent = () => {
    switch (activeTab) {
      case 'dialogue':
        return (
          <DialogueAssistant
            selectedScene={selectedScene}
            selectedTag={selectedTag}
            geminiKey={geminiKey}
            deepseekKey={deepseekKey}
            customStyles={state.customStyles}
            onAddCollection={handleAddCollection}
            onAddCustomStyle={addCustomStyle}
            onDeleteCustomStyle={deleteCustomStyle}
            onClearSelectedTag={handleClearSelectedTag}
          />
        );
      case 'vocabulary':
        return (
          <VocabularyLookup
            apiKey={geminiKey}
            onAddVocabulary={handleAddVocabulary}
            onAddCollection={handleAddCollection}
          />
        );
      case 'live':
        return (
          <LiveCoach
            deepseekKey={deepseekKey}
            geminiKey={geminiKey}
            onAddCollection={handleAddCollection}
          />
        );
      case 'collection':
        return (
          <CollectionManager
            collections={state.collections}
            onUpdateCollection={updateCollection}
            onDeleteCollection={deleteCollection}
          />
        );
      case 'settings':
        return (
          <SettingsPanel
            geminiKey={geminiKey}
            deepseekKey={deepseekKey}
            onSaveGeminiKey={saveGeminiKey}
            onClearGeminiKey={clearGeminiKey}
            onSaveDeepseekKey={saveDeepseekKey}
            onClearDeepseekKey={clearDeepseekKey}
            onClearAllData={handleClearAllData}
          />
        );
      default:
        return null;
    }
  };

  if (!isLoaded) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F6F8] px-4">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F6F8] text-[#1D1D1F] font-sans selection:bg-blue-100 pb-28 sm:pb-32">
      {/* 顶部导航栏 */}
      <header className="fixed top-0 left-0 right-0 z-50 bg-white/50 backdrop-blur-xl border-b border-white/20">
        <div className="flex items-center justify-between h-16 sm:h-20 px-4 sm:px-8 max-w-7xl mx-auto">
          <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="rounded-full hover:bg-black/5 h-10 w-10 sm:h-12 sm:w-12">
                <Menu className="h-5 w-5 sm:h-6 sm:w-6 stroke-[1.5]" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-[88vw] max-w-80 p-0 glass-card border-none rounded-none rounded-r-[28px]">
              <div className="p-6 sm:p-8 border-b border-black/5">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-2xl sm:text-3xl logo-gradient tracking-tighter">Voca</span>
                </div>
              </div>
              <div className="p-4 sm:p-6 h-[calc(100vh-4rem)] sm:h-[calc(100vh-6rem)] overflow-y-auto no-scrollbar">
                <SceneManager
                  scenes={state.scenes}
                  tags={state.tags}
                  selectedScene={selectedScene}
                  selectedTag={selectedTag}
                  onSelectScene={handleSelectScene}
                  onSelectTag={handleSelectTag}
                  onAddScene={addScene}
                  onUpdateScene={updateScene}
                  onDeleteScene={deleteScene}
                  onAddTag={addTag}
                  onUpdateTag={updateTag}
                  onDeleteTag={deleteTag}
                />
              </div>
            </SheetContent>
          </Sheet>

          <div className="absolute left-1/2 -translate-x-1/2">
            <h1 className="text-2xl sm:text-4xl font-black tracking-tighter logo-gradient">Voca</h1>
          </div>

          <Button 
            variant="ghost" 
            size="icon" 
            className={`rounded-full hover:bg-black/5 h-10 w-10 sm:h-12 sm:w-12 transition-all ${activeTab === 'settings' ? 'text-purple-500 scale-110' : ''}`}
            onClick={() => setActiveTab('settings')}
          >
            <SettingsIcon className="h-5 w-5 sm:h-6 sm:w-6 stroke-[1.5]" />
          </Button>
        </div>
      </header>

      {/* 主内容区 */}
      <main className="pt-24 sm:pt-28 px-4 sm:px-6 max-w-6xl mx-auto w-full min-h-screen">
        {/* Welcome Section - 参考图 3：颜色更浅，马卡龙配色 */}
        {activeTab === 'dialogue' && !selectedScene && (
          <div className="welcome-section mb-8 sm:mb-12 animate-in fade-in slide-in-from-bottom-8 duration-1000 relative overflow-hidden p-6 sm:p-12 rounded-[28px] sm:rounded-[40px] bg-white/60 backdrop-blur-xl border border-white/40 shadow-sm">
            {/* 马卡龙装饰球 - 参考图 3 背景效果 */}
            <div className="absolute -top-20 -right-20 w-48 h-48 sm:w-64 sm:h-64 bg-purple-200/30 rounded-full blur-3xl" />
            <div className="absolute -bottom-20 -left-20 w-48 h-48 sm:w-64 sm:h-64 bg-blue-200/30 rounded-full blur-3xl" />
            
            <div className="relative z-10 space-y-6">
              <p className="text-sm sm:text-lg font-bold text-black/40">Hello Alan,</p>
              <h2 className="text-4xl sm:text-6xl font-black tracking-tighter text-black/90 leading-tight">
                Continue <br />
                <span className="logo-gradient">Learning!</span>
              </h2>
              <div className="pt-4">
                <p className="text-[11px] sm:text-sm font-black uppercase tracking-[0.25em] sm:tracking-[0.3em] text-black/20">Select a scene from the menu</p>
              </div>
            </div>
          </div>
        )}
        {renderContent()}
      </main>

      {/* 底部导航栏 - 图 2 风格 */}
      <div className="fixed bottom-3 sm:bottom-8 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-1rem)] sm:w-[95%] max-w-xl pb-[env(safe-area-inset-bottom)]">
        <nav className="glass-card flex items-center justify-around px-3 sm:px-5 h-[4.5rem] sm:h-24 bg-white/75 border border-white/40 shadow-[0_20px_50px_rgba(0,0,0,0.1)]">
          {/* 收藏 */}
          <Button
            variant="ghost"
            size="icon"
            className={`h-12 w-12 sm:h-14 sm:w-14 rounded-full transition-all duration-500 ${activeTab === 'collection' ? 'scale-110' : 'opacity-40 hover:opacity-100'}`}
            onClick={() => setActiveTab('collection')}
          >
            <div className={`glass-bubble h-full w-full ${activeTab === 'collection' ? '' : 'before:opacity-0'}`}>
              <Bookmark className={`h-5 w-5 sm:h-6 sm:w-6 stroke-[2] ${activeTab === 'collection' ? 'text-blue-500' : 'text-black'}`} />
            </div>
          </Button>

          <Button
            variant="ghost"
            size="icon"
            className={`h-12 w-12 sm:h-14 sm:w-14 rounded-full transition-all duration-500 ${activeTab === 'live' ? 'scale-110' : 'opacity-40 hover:opacity-100'}`}
            onClick={() => setActiveTab('live')}
          >
            <div className={`glass-bubble h-full w-full ${activeTab === 'live' ? '' : 'before:opacity-0'}`}>
              <MessageSquare className={`h-5 w-5 sm:h-6 sm:w-6 stroke-[2] ${activeTab === 'live' ? 'text-teal-500' : 'text-black'}`} />
            </div>
          </Button>

          {/* 对话助手 - 中心大按钮 */}
          <Button
            variant="ghost"
            size="icon"
            className={`relative h-16 w-16 sm:h-20 sm:w-20 rounded-full transition-all duration-700 ${activeTab === 'dialogue' ? 'scale-110' : 'scale-95 opacity-60 hover:opacity-100'}`}
            onClick={() => setActiveTab('dialogue')}
          >
            <div className={`glass-bubble h-full w-full animate-breath ${activeTab === 'dialogue' ? 'before:opacity-100 before:blur-[15px]' : 'before:opacity-40'}`}>
              <AudioLines className={`h-7 w-7 sm:h-10 sm:w-10 stroke-[2.5] ${activeTab === 'dialogue' ? 'text-blue-600' : 'text-black'}`} />
            </div>
          </Button>

          {/* 生词 */}
          <Button
            variant="ghost"
            size="icon"
            className={`h-12 w-12 sm:h-14 sm:w-14 rounded-full transition-all duration-500 ${activeTab === 'vocabulary' ? 'scale-110' : 'opacity-40 hover:opacity-100'}`}
            onClick={() => setActiveTab('vocabulary')}
          >
            <div className={`glass-bubble h-full w-full ${activeTab === 'vocabulary' ? '' : 'before:opacity-0'}`}>
              <BookOpen className={`h-5 w-5 sm:h-6 sm:w-6 stroke-[2] ${activeTab === 'vocabulary' ? 'text-pink-500' : 'text-black'}`} />
            </div>
          </Button>
        </nav>
      </div>

      <Toaster />
    </div>
  );
}

export default App;
