import { useState } from 'react';
import { Settings2, Key, Trash2, AlertTriangle, TestTube, ExternalLink, Edit2, Plus, Sparkle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useToast } from '@/hooks/use-toast';

interface SettingsProps {
  geminiKey: string;
  deepseekKey: string;
  onSaveGeminiKey: (key: string) => void;
  onClearGeminiKey: () => void;
  onSaveDeepseekKey: (key: string) => void;
  onClearDeepseekKey: () => void;
  onClearAllData: () => void;
}

export function Settings({
  geminiKey,
  deepseekKey,
  onSaveGeminiKey,
  onClearGeminiKey,
  onSaveDeepseekKey,
  onClearDeepseekKey,
  onClearAllData,
}: SettingsProps) {
  const [inputGeminiKey, setInputGeminiKey] = useState(geminiKey);
  const [inputDeepseekKey, setInputDeepseekKey] = useState(deepseekKey);
  const [isGeminiDialogOpen, setIsGeminiDialogOpen] = useState(false);
  const [isDeepseekDialogOpen, setIsDeepseekDialogOpen] = useState(false);
  const [isClearDataDialogOpen, setIsClearDataDialogOpen] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const { toast } = useToast();

  const handleSaveGeminiKey = () => {
    if (inputGeminiKey.trim()) {
      onSaveGeminiKey(inputGeminiKey.trim());
      setIsGeminiDialogOpen(false);
      toast({ title: 'Gemini API Key 已保存' });
    }
  };

  const handleSaveDeepseekKey = () => {
    if (inputDeepseekKey.trim()) {
      onSaveDeepseekKey(inputDeepseekKey.trim());
      setIsDeepseekDialogOpen(false);
      toast({ title: 'DeepSeek API Key 已保存' });
    }
  };

  const handleClearGeminiKey = () => {
    onClearGeminiKey();
    setInputGeminiKey('');
    toast({ title: 'Gemini API Key 已清除' });
  };

  const handleClearDeepseekKey = () => {
    onClearDeepseekKey();
    setInputDeepseekKey('');
    toast({ title: 'DeepSeek API Key 已清除' });
  };

  const handleClearAllData = () => {
    onClearAllData();
    setIsClearDataDialogOpen(false);
    toast({
      title: '所有数据已清除',
      description: '页面将刷新以应用更改',
    });
    setTimeout(() => window.location.reload(), 1500);
  };

  const testDeepSeekConnection = async () => {
    if (!deepseekKey) {
      toast({ title: '请先设置 DeepSeek API Key', variant: 'destructive' });
      return;
    }

    setIsTesting(true);
    try {
      const response = await fetch('https://api.deepseek.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${deepseekKey}`,
        },
        body: JSON.stringify({
          model: 'deepseek-chat',
          messages: [{ role: 'user', content: 'Hello' }],
          max_tokens: 5,
        }),
      });
      
      if (response.ok) {
        toast({ title: '连接成功', description: 'DeepSeek API 可以正常使用' });
      } else {
        throw new Error('请求失败');
      }
    } catch (err) {
      toast({
        title: '连接失败',
        description: err instanceof Error ? err.message : '请检查 API Key 是否正确',
        variant: 'destructive',
      });
    } finally {
      setIsTesting(false);
    }
  };

  const testGeminiConnection = async () => {
    if (!geminiKey) {
      toast({ title: '请先设置 Gemini API Key', variant: 'destructive' });
      return;
    }

    setIsTesting(true);
    try {
      const { GoogleGenerativeAI } = await import('@google/generative-ai');
      const genAI = new GoogleGenerativeAI(geminiKey);
      const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash-lite' });
      const result = await model.generateContent('Hello');
      
      if (result.response.text().length > 0) {
        toast({ title: '连接成功', description: 'Gemini API 可以正常使用' });
      }
    } catch (err) {
      toast({
        title: '连接失败',
        description: err instanceof Error ? err.message : '请检查 API Key 是否正确',
        variant: 'destructive',
      });
    } finally {
      setIsTesting(false);
    }
  };

  const maskApiKey = (key: string) => {
    if (key.length <= 8) return '••••••••';
    return key.slice(0, 4) + '••••••••' + key.slice(-4);
  };

  return (
    <div className="space-y-6 sm:space-y-8 max-w-2xl mx-auto animate-in fade-in slide-in-from-bottom-4 duration-700">
      <Card className="glass-card border-none">
        <CardHeader className="pt-6 sm:pt-8 pb-3 sm:pb-4">
          <CardTitle className="text-lg sm:text-xl font-black uppercase tracking-widest flex items-center gap-3 justify-center text-black/40">
            <Settings2 className="h-5 w-5" />
            Settings
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-8 sm:space-y-10 p-5 sm:p-8 pt-3 sm:pt-4">
          {/* DeepSeek API Key 设置 */}
          <div className="space-y-6">
            <div className="flex items-start sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-2xl bg-blue-50 flex items-center justify-center shrink-0">
                  <Key className="h-5 w-5 text-blue-500" />
                </div>
                <div>
                  <h3 className="text-sm font-bold tracking-tight">DeepSeek API</h3>
                  <p className="text-[10px] font-bold text-black/20 uppercase tracking-wider">High performance dialogue</p>
                </div>
              </div>
              {deepseekKey && <Badge className="bg-green-50 text-green-500 border-none px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider shrink-0">Active</Badge>}
            </div>
            
            <p className="text-xs font-medium text-black/40 leading-relaxed">
              Provides intelligent oral responses. 
              <a href="https://platform.deepseek.com/" target="_blank" rel="noopener noreferrer" className="text-blue-500 hover:underline ml-1 inline-flex items-center gap-0.5">
                Get Key <ExternalLink className="h-3 w-3" />
              </a>
            </p>

            {deepseekKey ? (
              <div className="space-y-4">
                <div className="flex items-center gap-2 min-w-0">
                  <code className="bg-black/[0.03] px-3 sm:px-4 py-3 rounded-[18px] text-[11px] sm:text-xs font-mono flex-1 min-w-0 truncate text-black/60 tracking-wider">
                    {maskApiKey(deepseekKey)}
                  </code>
                  <Button variant="ghost" size="icon" className="h-10 w-10 rounded-full hover:bg-black/5 shrink-0" onClick={() => setIsDeepseekDialogOpen(true)}>
                    <Edit2 className="h-4 w-4 text-black/40" />
                  </Button>
                  <Button variant="ghost" size="icon" className="h-10 w-10 rounded-full hover:bg-red-50 hover:text-red-500 shrink-0" onClick={handleClearDeepseekKey}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
                <Button variant="outline" size="sm" className="w-full h-11 rounded-full border-black/5 hover:bg-black/[0.02] text-[10px] font-black uppercase tracking-widest text-black/40 gap-2 transition-all" onClick={testDeepSeekConnection} disabled={isTesting}>
                  <TestTube className="h-3.5 w-3.5" />
                  {isTesting ? 'Testing...' : 'Test Connection'}
                </Button>
              </div>
            ) : (
              <Button variant="outline" className="w-full h-14 rounded-[20px] border-dashed border-black/10 hover:border-black/20 hover:bg-black/[0.02] text-xs font-black uppercase tracking-[0.2em] text-black/30 hover:text-black/60 transition-all gap-2" onClick={() => setIsDeepseekDialogOpen(true)}>
                <Plus className="h-4 w-4" /> Set DeepSeek Key
              </Button>
            )}
          </div>

          {/* Gemini API Key 设置 */}
          <div className="space-y-6 pt-8 sm:pt-10 border-t border-black/5">
            <div className="flex items-start sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-2xl bg-pink-50 flex items-center justify-center shrink-0">
                  <Sparkle className="h-5 w-5 text-pink-500" />
                </div>
                <div>
                  <h3 className="text-sm font-bold tracking-tight">Gemini API</h3>
                  <p className="text-[10px] font-bold text-black/20 uppercase tracking-wider">Vocabulary & Fallback</p>
                </div>
              </div>
              {geminiKey && <Badge className="bg-green-50 text-green-500 border-none px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider shrink-0">Active</Badge>}
            </div>

            {geminiKey ? (
              <div className="space-y-4">
                <div className="flex items-center gap-2 min-w-0">
                  <code className="bg-black/[0.03] px-3 sm:px-4 py-3 rounded-[18px] text-[11px] sm:text-xs font-mono flex-1 min-w-0 truncate text-black/60 tracking-wider">
                    {maskApiKey(geminiKey)}
                  </code>
                  <Button variant="ghost" size="icon" className="h-10 w-10 rounded-full hover:bg-black/5 shrink-0" onClick={() => setIsGeminiDialogOpen(true)}>
                    <Edit2 className="h-4 w-4 text-black/40" />
                  </Button>
                  <Button variant="ghost" size="icon" className="h-10 w-10 rounded-full hover:bg-red-50 hover:text-red-500 shrink-0" onClick={handleClearGeminiKey}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
                <Button variant="outline" size="sm" className="w-full h-11 rounded-full border-black/5 hover:bg-black/[0.02] text-[10px] font-black uppercase tracking-widest text-black/40 gap-2 transition-all" onClick={testGeminiConnection} disabled={isTesting}>
                  <TestTube className="h-3.5 w-3.5" />
                  {isTesting ? 'Testing...' : 'Test Connection'}
                </Button>
              </div>
            ) : (
              <Button variant="outline" className="w-full h-14 rounded-[20px] border-dashed border-black/10 hover:border-black/20 hover:bg-black/[0.02] text-xs font-black uppercase tracking-[0.2em] text-black/30 hover:text-black/60 transition-all gap-2" onClick={() => setIsGeminiDialogOpen(true)}>
                <Plus className="h-4 w-4" /> Set Gemini Key
              </Button>
            )}
          </div>

          {/* 数据管理 */}
          <div className="space-y-6 pt-8 sm:pt-10 border-t border-black/5">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-2xl bg-red-50 flex items-center justify-center">
                <Trash2 className="h-5 w-5 text-red-500" />
              </div>
              <div>
                <h3 className="text-sm font-bold tracking-tight text-red-500">Danger Zone</h3>
                <p className="text-[10px] font-bold text-black/20 uppercase tracking-wider">Irreversible actions</p>
              </div>
            </div>
            <Button variant="ghost" className="w-full h-14 rounded-[20px] text-xs font-bold text-red-400 hover:text-red-500 hover:bg-red-50 transition-all border border-dashed border-red-100" onClick={() => setIsClearDataDialogOpen(true)}>
              <AlertTriangle className="h-4 w-4 mr-2" /> Clear All Local Data
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* DeepSeek API Key 对话框 */}
      <Dialog open={isDeepseekDialogOpen} onOpenChange={setIsDeepseekDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>设置 DeepSeek API Key</DialogTitle>
            <DialogDescription>输入你的 DeepSeek API Key</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <Input
              placeholder="输入 API Key..."
              value={inputDeepseekKey}
              onChange={(e) => setInputDeepseekKey(e.target.value)}
              type="password"
            />
            <p className="text-xs text-muted-foreground">
              API Key 将保存在你的浏览器本地存储中，不会上传到任何服务器。
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDeepseekDialogOpen(false)}>取消</Button>
            <Button onClick={handleSaveDeepseekKey}>保存</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Gemini API Key 对话框 */}
      <Dialog open={isGeminiDialogOpen} onOpenChange={setIsGeminiDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>设置 Gemini API Key</DialogTitle>
            <DialogDescription>输入你的 Google Gemini API Key</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <Input
              placeholder="输入 API Key..."
              value={inputGeminiKey}
              onChange={(e) => setInputGeminiKey(e.target.value)}
              type="password"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsGeminiDialogOpen(false)}>取消</Button>
            <Button onClick={handleSaveGeminiKey}>保存</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 清除数据确认对话框 */}
      <AlertDialog
        open={isClearDataDialogOpen}
        onOpenChange={setIsClearDataDialogOpen}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认清除所有数据？</AlertDialogTitle>
            <AlertDialogDescription>
              这将删除所有场景、标签、收藏和查询记录。此操作不可撤销。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleClearAllData}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              确认清除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
