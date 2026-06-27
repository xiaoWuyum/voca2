import { useState } from 'react';
import {
  Bookmark,
  BookOpen,
  GraduationCap,
  MessageSquare,
  Trash2,
  Edit2,
  Search,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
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
import type { CollectionItem, CollectionType } from '@/types';

interface CollectionManagerProps {
  collections: CollectionItem[];
  onUpdateCollection: (id: string, updates: Partial<CollectionItem>) => void;
  onDeleteCollection: (id: string) => void;
}

const collectionTypes: { id: CollectionType; name: string; icon: React.ElementType }[] = [
  { id: 'phrase', name: '词组', icon: MessageSquare },
  { id: 'vocabulary', name: '生词', icon: BookOpen },
  { id: 'grammar', name: '语法', icon: GraduationCap },
];

export function CollectionManager({
  collections,
  onUpdateCollection,
  onDeleteCollection,
}: CollectionManagerProps) {
  const [activeTab, setActiveTab] = useState<CollectionType>('phrase');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingItem, setEditingItem] = useState<CollectionItem | null>(null);
  const [deletingItemId, setDeletingItemId] = useState<string | null>(null);
  const [editNote, setEditNote] = useState('');
  const { toast } = useToast();

  const getCollectionsByType = (type: CollectionType) => {
    return collections
      .filter((item) => item.type === type)
      .filter(
        (item) =>
          searchQuery === '' ||
          item.content.toLowerCase().includes(searchQuery.toLowerCase()) ||
          item.translation?.toLowerCase().includes(searchQuery.toLowerCase()) ||
          item.note?.toLowerCase().includes(searchQuery.toLowerCase())
      )
      .sort((a, b) => b.createdAt - a.createdAt);
  };

  const openEditDialog = (item: CollectionItem) => {
    setEditingItem(item);
    setEditNote(item.note || '');
  };

  const saveEdit = () => {
    if (editingItem) {
      onUpdateCollection(editingItem.id, { note: editNote });
      setEditingItem(null);
      toast({
        title: '已更新',
      });
    }
  };

  const confirmDelete = () => {
    if (deletingItemId) {
      onDeleteCollection(deletingItemId);
      setDeletingItemId(null);
      toast({
        title: '已删除',
      });
    }
  };

  const formatDate = (timestamp: number) => {
    return new Date(timestamp).toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  return (
    <div className="space-y-8 sm:space-y-12 max-w-2xl mx-auto animate-in fade-in slide-in-from-bottom-8 duration-1000">
      <div className="flex flex-col items-center gap-4 sm:gap-6">
        <div className="glass-bubble h-[4.5rem] w-[4.5rem] sm:h-24 sm:w-24">
          <Bookmark className="h-8 w-8 sm:h-10 sm:w-10 text-blue-500 stroke-[2.5]" />
        </div>
        <div className="text-center space-y-2">
          <h2 className="text-2xl sm:text-3xl font-black tracking-tight">Collections</h2>
          <p className="text-xs sm:text-sm font-bold text-black/30 uppercase tracking-[0.18em] sm:tracking-[0.2em]">Saved for Later</p>
        </div>
      </div>

      <Card className="glass-card border-none overflow-hidden bg-white/70">
        <CardContent className="p-5 sm:p-10 space-y-7 sm:space-y-10">
          <Tabs
            value={activeTab}
            onValueChange={(v) => setActiveTab(v as CollectionType)}
            className="space-y-7 sm:space-y-10"
          >
            <TabsList className="grid w-full grid-cols-3 bg-black/[0.03] p-1.5 sm:p-2 rounded-[22px] sm:rounded-[28px] h-14 sm:h-16">
              {collectionTypes.map((type) => (
                <TabsTrigger 
                  key={type.id} 
                  value={type.id} 
                  className="gap-1.5 sm:gap-3 rounded-[18px] sm:rounded-[22px] data-[state=active]:bg-white data-[state=active]:shadow-lg transition-all duration-500 min-w-0"
                >
                  <type.icon className={`h-4 w-4 sm:h-5 sm:w-5 shrink-0 ${activeTab === type.id ? 'text-blue-500' : 'text-black/20'}`} />
                  <span className={`hidden sm:inline text-xs font-black uppercase tracking-widest ${activeTab === type.id ? 'text-[#1D1D1F]' : 'text-black/30'}`}>
                    {type.id}
                  </span>
                  <Badge className="sm:ml-1 bg-black/5 text-black/40 border-none px-1.5 sm:px-2 py-0.5 h-5 sm:h-6 rounded-full text-[10px] sm:text-[11px] font-black">
                    {collections.filter((c) => c.type === type.id).length}
                  </Badge>
                </TabsTrigger>
              ))}
            </TabsList>

            {/* 搜索框 */}
            <div className="relative group">
              <Search className="absolute left-5 sm:left-6 top-1/2 -translate-y-1/2 h-5 w-5 text-black/20 group-focus-within:text-blue-500 transition-colors" />
              <Input
                placeholder="Search collections..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-[3.25rem] sm:pl-16 pr-12 h-[3.25rem] sm:h-16 rounded-[20px] sm:rounded-[24px] border-none bg-black/[0.03] focus-visible:ring-blue-500/10 focus-visible:bg-black/[0.01] transition-all text-sm sm:text-base placeholder:text-black/20 font-medium"
              />
              {searchQuery && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="absolute right-4 top-1/2 -translate-y-1/2 h-10 w-10 rounded-full hover:bg-black/5"
                  onClick={() => setSearchQuery('')}
                >
                  <X className="h-4 w-4 text-black/30" />
                </Button>
              )}
            </div>

            {/* 收藏列表 */}
            {collectionTypes.map((type) => (
              <TabsContent key={type.id} value={type.id} className="mt-0 outline-none">
                <ScrollArea className="h-[min(600px,calc(100vh-19rem))] pr-2 sm:pr-4 no-scrollbar">
                  <div className="space-y-4 sm:space-y-6 pt-2">
                    {getCollectionsByType(type.id).map((item) => (
                      <div
                        key={item.id}
                        className="glass-card bg-white/40 hover:bg-white border-none p-5 sm:p-8 space-y-5 sm:space-y-6 transition-all duration-500 group shadow-sm hover:shadow-xl"
                      >
                        <div className="flex items-start justify-between gap-3 sm:gap-6">
                          <div className="flex-1 min-w-0">
                            <p className="text-base sm:text-xl font-bold tracking-tight text-[#1D1D1F]/90 break-words leading-relaxed">
                              {item.content}
                            </p>
                            {item.translation && (
                              <p className="text-sm sm:text-base font-medium text-black/40 mt-3 sm:mt-4 leading-relaxed italic break-words">
                                {item.translation}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-1 sm:gap-2 shrink-0 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-all duration-500">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-9 w-9 sm:h-10 sm:w-10 rounded-full hover:bg-black/5"
                              onClick={() => openEditDialog(item)}
                            >
                              <Edit2 className="h-4 w-4 text-black/30" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-9 w-9 sm:h-10 sm:w-10 rounded-full hover:bg-red-50 hover:text-red-500"
                              onClick={() => setDeletingItemId(item.id)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>

                        {item.note && (
                          <div className="text-sm font-medium bg-blue-50/50 text-blue-600/70 p-4 sm:p-6 rounded-[20px] sm:rounded-[24px] border border-blue-100/20 break-words">
                            <span className="font-black uppercase tracking-tighter opacity-30 mr-3 text-[10px]">Note:</span>
                            {item.note}
                          </div>
                        )}

                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-black/[0.03]">
                          <div className="flex flex-wrap gap-2">
                            {item.tags?.map((tag, index) => (
                              <Badge key={index} className="glass-pill bg-black/[0.03] border-none px-4 py-1 text-[11px] font-bold text-black/40">
                                {tag}
                              </Badge>
                            ))}
                          </div>
                          <span className="text-[10px] sm:text-[11px] font-black text-black/10 uppercase tracking-[0.2em]">{formatDate(item.createdAt)}</span>
                        </div>
                      </div>
                    ))}

                    {getCollectionsByType(type.id).length === 0 && (
                      <div className="flex flex-col items-center justify-center py-32 text-center space-y-6 opacity-20">
                        <Bookmark className="h-16 w-16" />
                        <p className="text-sm font-black uppercase tracking-[0.3em]">
                          {searchQuery ? 'No Results' : 'Empty Collection'}
                        </p>
                      </div>
                    )}
                  </div>
                </ScrollArea>
              </TabsContent>
            ))}
          </Tabs>
        </CardContent>
      </Card>

      {/* 编辑对话框 */}
      <Dialog
        open={!!editingItem}
        onOpenChange={(open) => !open && setEditingItem(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>编辑笔记</DialogTitle>
            <DialogDescription>修改收藏的笔记内容</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            {editingItem && (
              <div className="p-3 bg-muted rounded-md">
                <p className="font-medium">{editingItem.content}</p>
                {editingItem.translation && (
                  <p className="text-sm text-muted-foreground mt-1">
                    {editingItem.translation}
                  </p>
                )}
              </div>
            )}
            <div className="space-y-2">
              <label className="text-sm font-medium">笔记</label>
              <Input
                placeholder="添加笔记..."
                value={editNote}
                onChange={(e) => setEditNote(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingItem(null)}>
              取消
            </Button>
            <Button onClick={saveEdit}>保存</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 删除确认对话框 */}
      <AlertDialog
        open={!!deletingItemId}
        onOpenChange={() => setDeletingItemId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除？</AlertDialogTitle>
            <AlertDialogDescription>
              此操作不可撤销。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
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
