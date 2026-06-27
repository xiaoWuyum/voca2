import { useState } from 'react';
import { Plus, Edit2, Trash2, FolderOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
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
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import type { Scene, Tag as TagType } from '@/types';

interface SceneManagerProps {
  scenes: Scene[];
  tags: TagType[];
  selectedScene: Scene | null;
  selectedTag: TagType | null;
  onSelectScene: (scene: Scene | null) => void;
  onSelectTag: (tag: TagType | null) => void;
  onAddScene: (name: string, description?: string) => void;
  onUpdateScene: (id: string, updates: Partial<Scene>) => void;
  onDeleteScene: (id: string) => void;
  onAddTag: (sceneId: string, name: string) => void;
  onUpdateTag: (id: string, updates: Partial<TagType>) => void;
  onDeleteTag: (id: string) => void;
}

export function SceneManager({
  scenes,
  tags,
  selectedScene,
  selectedTag,
  onSelectScene,
  onSelectTag,
  onAddScene,
  onUpdateScene,
  onDeleteScene,
  onAddTag,
  onUpdateTag,
  onDeleteTag,
}: SceneManagerProps) {
  const [isAddSceneOpen, setIsAddSceneOpen] = useState(false);
  const [isEditSceneOpen, setIsEditSceneOpen] = useState(false);
  const [isAddTagOpen, setIsAddTagOpen] = useState(false);
  const [isEditTagOpen, setIsEditTagOpen] = useState(false);
  const [sceneToDelete, setSceneToDelete] = useState<string | null>(null);
  const [tagToDelete, setTagToDelete] = useState<string | null>(null);
  const [newSceneName, setNewSceneName] = useState('');
  const [newSceneDesc, setNewSceneDesc] = useState('');
  const [editingScene, setEditingScene] = useState<Scene | null>(null);
  const [newTagName, setNewTagName] = useState('');
  const [editingTag, setEditingTag] = useState<TagType | null>(null);
  const [expandedScenes, setExpandedScenes] = useState<Set<string>>(new Set());

  const getTagsByScene = (sceneId: string) =>
    tags.filter((tag) => tag.sceneId === sceneId);

  const toggleSceneExpand = (sceneId: string) => {
    setExpandedScenes((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(sceneId)) {
        newSet.delete(sceneId);
      } else {
        newSet.add(sceneId);
      }
      return newSet;
    });
  };

  const handleAddScene = () => {
    if (newSceneName.trim()) {
      onAddScene(newSceneName.trim(), newSceneDesc.trim() || undefined);
      setNewSceneName('');
      setNewSceneDesc('');
      setIsAddSceneOpen(false);
    }
  };

  const handleEditScene = (scene: Scene) => {
    setEditingScene(scene);
    setNewSceneName(scene.name);
    setNewSceneDesc(scene.description || '');
    setIsEditSceneOpen(true);
  };

  const handleUpdateScene = () => {
    if (editingScene && newSceneName.trim()) {
      onUpdateScene(editingScene.id, {
        name: newSceneName.trim(),
        description: newSceneDesc.trim() || undefined,
      });
      setNewSceneName('');
      setNewSceneDesc('');
      setEditingScene(null);
      setIsEditSceneOpen(false);
    }
  };

  const handleAddTag = () => {
    if (selectedScene && newTagName.trim()) {
      onAddTag(selectedScene.id, newTagName.trim());
      setNewTagName('');
      setIsAddTagOpen(false);
      // 自动展开场景
      setExpandedScenes((prev) => new Set(prev).add(selectedScene.id));
    }
  };

  const handleEditTag = (tag: TagType) => {
    setEditingTag(tag);
    setNewTagName(tag.name);
    setIsEditTagOpen(true);
  };

  const handleUpdateTag = () => {
    if (editingTag && newTagName.trim()) {
      onUpdateTag(editingTag.id, { name: newTagName.trim() });
      setNewTagName('');
      setEditingTag(null);
      setIsEditTagOpen(false);
    }
  };

  const handleSelectTag = (scene: Scene, tag: TagType) => {
    onSelectScene(scene);
    onSelectTag(tag);
  };

  return (
    <div className="space-y-3">
      {/* 场景列表 */}
      <div className="space-y-2">
        {scenes.map((scene) => {
          const sceneTags = getTagsByScene(scene.id);
          const isExpanded = expandedScenes.has(scene.id);
          const isSelected = selectedScene?.id === scene.id;

          return (
            <Collapsible
              key={scene.id}
              open={isExpanded}
              onOpenChange={() => toggleSceneExpand(scene.id)}
              className="group"
            >
              <div className="glass-card border-none bg-black/[0.02] hover:bg-black/[0.04] transition-all duration-300 mb-2 overflow-hidden">
                {/* 场景头部 */}
                <CollapsibleTrigger asChild>
                  <div
                    className={`flex items-center justify-between px-4 py-3 cursor-pointer transition-all ${
                      isSelected && !selectedTag
                        ? 'bg-blue-50/50'
                        : ''
                    }`}
                    onClick={() => onSelectScene(scene)}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <FolderOpen className={`h-4 w-4 shrink-0 ${isSelected ? 'text-blue-500' : 'text-black/20'}`} />
                      <span className={`truncate text-sm font-bold tracking-tight ${isSelected ? 'text-blue-600' : 'text-black/60'}`}>{scene.name}</span>
                      <span className="text-[10px] font-black text-black/10 shrink-0">
                        {sceneTags.length}
                      </span>
                    </div>
                    <div
                      className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 rounded-full hover:bg-black/5"
                        onClick={() => handleEditScene(scene)}
                      >
                        <Edit2 className="h-3 w-3 text-black/40" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 rounded-full hover:bg-red-50 hover:text-red-500"
                        onClick={() => setSceneToDelete(scene.id)}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                </CollapsibleTrigger>

                {/* 标签列表 */}
                <CollapsibleContent>
                  <div className="pb-2 px-2 space-y-1">
                    {sceneTags.length === 0 ? (
                      <div className="px-4 py-3 text-[10px] font-bold text-black/10 uppercase tracking-widest text-center">
                        No Tags
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2 p-2">
                        {sceneTags.map((tag) => (
                          <div
                            key={tag.id}
                            className={`group/tag flex items-center gap-2 px-4 py-1.5 rounded-full cursor-pointer transition-all duration-300 border-none ${
                              selectedTag?.id === tag.id
                                ? 'glass-pill-selected text-foreground font-bold'
                                : 'glass-pill text-black/40 hover:text-black/60'
                            }`}
                            onClick={() => handleSelectTag(scene, tag)}
                          >
                            <span className="text-xs font-bold tracking-tight">{tag.name}</span>
                            <div
                              className="flex items-center gap-0.5 opacity-0 group-hover/tag:opacity-100 transition-opacity"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <Edit2 
                                className="h-2.5 w-2.5 hover:text-blue-500 transition-colors" 
                                onClick={() => handleEditTag(tag)}
                              />
                              <Trash2 
                                className="h-2.5 w-2.5 hover:text-red-500 transition-colors ml-1" 
                                onClick={() => setTagToDelete(tag.id)}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    {/* 添加标签按钮 */}
                    <div className="px-2 pt-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="w-full justify-center gap-2 h-9 rounded-full text-[10px] font-black uppercase tracking-widest text-black/20 hover:text-black/40 hover:bg-black/5 transition-all"
                        onClick={() => {
                          onSelectScene(scene);
                          setIsAddTagOpen(true);
                        }}
                      >
                        <Plus className="h-3 w-3" />
                        New Tag
                      </Button>
                    </div>
                  </div>
                </CollapsibleContent>
              </div>
            </Collapsible>
          );
        })}
      </div>

      {/* 添加场景按钮 */}
      <Dialog open={isAddSceneOpen} onOpenChange={setIsAddSceneOpen}>
        <DialogTrigger asChild>
          <Button variant="outline" className="w-full h-12 rounded-[18px] border-dashed border-black/10 hover:border-black/20 hover:bg-black/[0.02] text-xs font-black uppercase tracking-[0.2em] text-black/30 hover:text-black/60 transition-all gap-2">
            <Plus className="h-4 w-4" />
            Add Scene
          </Button>
        </DialogTrigger>
        <DialogContent className="glass-card border-none sm:max-w-[480px] p-10">
          <DialogHeader>
            <DialogTitle className="text-2xl font-black">添加新场景</DialogTitle>
            <DialogDescription className="text-black/40">创建一个新的对话场景分类</DialogDescription>
          </DialogHeader>
          <div className="space-y-6 py-6">
            <div className="space-y-3">
              <label className="text-[11px] font-black text-black/30 uppercase tracking-[0.2em]">场景名称</label>
              <Input
                placeholder="例如：商务英语"
                value={newSceneName}
                onChange={(e) => setNewSceneName(e.target.value)}
                className="h-12 rounded-2xl bg-black/[0.03] border-none focus-visible:ring-blue-500/10"
              />
            </div>
            <div className="space-y-3">
              <label className="text-[11px] font-black text-black/30 uppercase tracking-[0.2em]">描述（可选）</label>
              <Input
                placeholder="简要描述这个场景"
                value={newSceneDesc}
                onChange={(e) => setNewSceneDesc(e.target.value)}
                className="h-12 rounded-2xl bg-black/[0.03] border-none focus-visible:ring-blue-500/10"
              />
            </div>
          </div>
          <DialogFooter className="gap-3">
            <Button variant="ghost" onClick={() => setIsAddSceneOpen(false)} className="rounded-full font-bold px-8 hover:bg-black/5">
              取消
            </Button>
            <Button onClick={handleAddScene} className="rounded-full bg-[#1D1D1F] text-white hover:bg-black font-bold px-8">添加</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 添加标签对话框 */}
      <Dialog open={isAddTagOpen} onOpenChange={setIsAddTagOpen}>
        <DialogContent className="glass-card border-none sm:max-w-[480px] p-10">
          <DialogHeader>
            <DialogTitle className="text-2xl font-black">添加新标签</DialogTitle>
            <DialogDescription className="text-black/40">
              为 &quot;{selectedScene?.name}&quot; 添加一个标签
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-6 py-6">
            <div className="space-y-3">
              <label className="text-[11px] font-black text-black/30 uppercase tracking-[0.2em]">标签名称</label>
              <Input
                placeholder="例如：取快递"
                value={newTagName}
                onChange={(e) => setNewTagName(e.target.value)}
                className="h-12 rounded-2xl bg-black/[0.03] border-none focus-visible:ring-blue-500/10"
              />
            </div>
          </div>
          <DialogFooter className="gap-3">
            <Button variant="ghost" onClick={() => setIsAddTagOpen(false)} className="rounded-full font-bold px-8 hover:bg-black/5">
              取消
            </Button>
            <Button onClick={handleAddTag} className="rounded-full bg-[#1D1D1F] text-white hover:bg-black font-bold px-8">添加</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 编辑场景对话框 */}
      <Dialog open={isEditSceneOpen} onOpenChange={setIsEditSceneOpen}>
        <DialogContent className="glass-card border-none sm:max-w-[480px] p-10">
          <DialogHeader>
            <DialogTitle className="text-2xl font-black">编辑场景</DialogTitle>
          </DialogHeader>
          <div className="space-y-6 py-6">
            <div className="space-y-3">
              <label className="text-[11px] font-black text-black/30 uppercase tracking-[0.2em]">场景名称</label>
              <Input
                value={newSceneName}
                onChange={(e) => setNewSceneName(e.target.value)}
                className="h-12 rounded-2xl bg-black/[0.03] border-none focus-visible:ring-blue-500/10"
              />
            </div>
            <div className="space-y-3">
              <label className="text-[11px] font-black text-black/30 uppercase tracking-[0.2em]">描述</label>
              <Input
                value={newSceneDesc}
                onChange={(e) => setNewSceneDesc(e.target.value)}
                className="h-12 rounded-2xl bg-black/[0.03] border-none focus-visible:ring-blue-500/10"
              />
            </div>
          </div>
          <DialogFooter className="gap-3">
            <Button variant="ghost" onClick={() => setIsEditSceneOpen(false)} className="rounded-full font-bold px-8 hover:bg-black/5">
              取消
            </Button>
            <Button onClick={handleUpdateScene} className="rounded-full bg-[#1D1D1F] text-white hover:bg-black font-bold px-8">保存</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 编辑标签对话框 */}
      <Dialog open={isEditTagOpen} onOpenChange={setIsEditTagOpen}>
        <DialogContent className="glass-card border-none sm:max-w-[480px] p-10">
          <DialogHeader>
            <DialogTitle className="text-2xl font-black">编辑标签</DialogTitle>
          </DialogHeader>
          <div className="space-y-6 py-6">
            <div className="space-y-3">
              <label className="text-[11px] font-black text-black/30 uppercase tracking-[0.2em]">标签名称</label>
              <Input
                value={newTagName}
                onChange={(e) => setNewTagName(e.target.value)}
                className="h-12 rounded-2xl bg-black/[0.03] border-none focus-visible:ring-blue-500/10"
              />
            </div>
          </div>
          <DialogFooter className="gap-3">
            <Button variant="ghost" onClick={() => setIsEditTagOpen(false)} className="rounded-full font-bold px-8 hover:bg-black/5">
              取消
            </Button>
            <Button onClick={handleUpdateTag} className="rounded-full bg-[#1D1D1F] text-white hover:bg-black font-bold px-8">保存</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 删除场景确认 */}
      <AlertDialog open={!!sceneToDelete} onOpenChange={() => setSceneToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除场景？</AlertDialogTitle>
            <AlertDialogDescription>
              删除场景将同时删除该场景下的所有标签。此操作不可撤销。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (sceneToDelete) {
                  onDeleteScene(sceneToDelete);
                  if (selectedScene?.id === sceneToDelete) {
                    onSelectScene(null);
                    onSelectTag(null);
                  }
                  setSceneToDelete(null);
                }
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* 删除标签确认 */}
      <AlertDialog open={!!tagToDelete} onOpenChange={() => setTagToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除标签？</AlertDialogTitle>
            <AlertDialogDescription>此操作不可撤销。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (tagToDelete) {
                  onDeleteTag(tagToDelete);
                  if (selectedTag?.id === tagToDelete) {
                    onSelectTag(null);
                  }
                  setTagToDelete(null);
                }
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
