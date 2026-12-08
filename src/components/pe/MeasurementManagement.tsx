'use client';
import { useState, useMemo, useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { 
    addItem as addItemToDb, 
    archiveItem, 
    archiveCategory, 
    getItems,
    deleteItemAndAssociatedRecords,
    deleteCategoryAndAssociatedRecords,
    updateItem,
    deactivateItem,
    reactivateItem,
    deactivateCategory,
    updateSchoolPeriods,
    getSchoolByName,
} from '@/lib/services/peService';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { Plus, Loader2, Trash2, Pencil, Swords, Target, CalendarRange, Check, X, ChevronRight, Youtube, Calendar as CalendarIcon } from 'lucide-react';
import type { MeasurementItem, RecordType, MeasurementPeriod, MeasurementPeriodLevel } from '@/lib/pe/types';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
  DialogClose,
  DialogDescription,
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
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { papsStandards } from '@/lib/pe/paps';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import { Checkbox } from '@/components/ui/checkbox';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { Popover, PopoverContent } from '@/components/ui/popover';
import { PopoverAnchor } from '@radix-ui/react-popover';
import { Calendar } from '@/components/ui/calendar';
import { parse, isValid } from 'date-fns';

interface MeasurementManagementProps {
  items: MeasurementItem[];
  onItemsUpdate: (items: MeasurementItem[]) => void;
}

const recordTypeDisplay: Record<RecordType, string> = {
    time: "시간(낮을수록 우수)",
    count: "횟수(높을수록 우수)",
    distance: "거리(높을수록 우수)",
    weight: "무게(높을수록 우수)",
    level: "상중하(정성평가)",
    compound: "복합(BMI 등)"
};

export default function MeasurementManagement({ items, onItemsUpdate }: MeasurementManagementProps) {
  const { user } = useAuth(); const school = 'KISH';
  const { toast } = useToast();
  
  const [editMode, setEditMode] = useState<'none' | 'delete' | 'measurementWeek'>('none');
  const [selection, setSelection] = useState<Record<string, boolean>>({});
  const [isProcessing, setIsProcessing] = useState(false);
  const [schoolSettings, setSchoolSettings] = useState<any>({ measurementPeriods: [] });

  const refreshItems = async () => {
      if (!school) return;
      try {
        const [updatedItems, updatedSchool] = await Promise.all([
          getItems(school),
          getSchoolByName(school)
        ]);
        onItemsUpdate(updatedItems);
        if (updatedSchool) setSchoolSettings(updatedSchool);
      } catch (e) {
        console.error('refreshItems error:', e);
      }
  }

  useEffect(() => {
    if (school) {
      getSchoolByName(school).then(s => {
        if (s) setSchoolSettings(s);
      }).catch(console.error);
    }
  }, [school]);

  // Handle automatic deactivation of measurement week if period ended
  useEffect(() => {
    if (!school || !schoolSettings?.measurementPeriods?.length || !items.length) return;

    const today = new Date().toISOString().split('T')[0];
    const isAnyPeriodActive = schoolSettings.measurementPeriods.some((p: any) => 
      today >= p.startDate && today <= p.endDate
    );
    const hasAnyPeriodInFuture = schoolSettings.measurementPeriods.some((p: any) => 
      today < p.startDate
    );

    // If no periods are active and all have passed
    const allPeriodsPassed = !isAnyPeriodActive && !hasAnyPeriodInFuture;
    
    if (allPeriodsPassed) {
      const itemsToDisable = items.filter(i => i.isMeasurementWeek);
      if (itemsToDisable.length > 0) {
        // Automatically set isMeasurementWeek to false for all items
        const updatedItems = items.map(i => i.isMeasurementWeek ? { ...i, isMeasurementWeek: false } : i);
        onItemsUpdate(updatedItems);
        
        // Sync with DB
        Promise.all(itemsToDisable.map(i => updateItem(school, i.id, { isMeasurementWeek: false })))
          .then(() => {
            toast({ title: '측정 종료', description: '측정 기간이 종료되어 모든 종목의 측정 주간 설정이 자동 해제되었습니다.' });
          });
      }
    }
  }, [schoolSettings, school]);

  const handleAddItem = async (newItem: Omit<MeasurementItem, 'id'>) => {
    if (newItem.name.trim() === '' || !school) {
      toast({
        variant: 'destructive',
        title: '입력 오류',
        description: '종목 이름을 입력해주세요.',
      });
      return;
    }
    await addItemToDb(school, newItem);
    await refreshItems();
    toast({
      title: '추가/활성화 완료',
      description: `"${newItem.name}" 종목이 활성 목록에 추가되었습니다.`,
    });
  };

  const handleUpdateSchoolPeriods = async (periods: MeasurementPeriod[]) => {
    const schoolId = (school as any)?.id || (typeof school === 'string' ? school : null);
    if (!schoolId) return;
    try {
      await updateSchoolPeriods(schoolId, periods);
      await refreshItems();
      toast({ title: '학교 측정 주간 저장 완료' });
    } catch (e) {
      toast({ variant: 'destructive', title: '저장 실패' });
    }
  };
  
  const handleUpdateItem = async (itemId: string, data: Partial<Omit<MeasurementItem, 'id'>>) => {
    if (!school) return;
    try {
        await updateItem(school, itemId, data);
        await refreshItems();
        toast({ title: '수정 완료', description: '종목 정보가 업데이트되었습니다.'});
    } catch (e) {
        toast({ variant: 'destructive', title: '수정 실패', description: '종목 정보 업데이트 중 오류가 발생했습니다.'});
    }
  }

  const handleToggleMeasurementWeek = async (item: MeasurementItem, checked: boolean) => {
    if (!school) return;
    try {
      // Optimistic update
      const updatedItems = items.map(i => i.id === item.id ? { ...i, isMeasurementWeek: checked } : i);
      onItemsUpdate(updatedItems);
      
      await updateItem(school, item.id, { isMeasurementWeek: checked });
    } catch(error) {
       toast({
        variant: 'destructive',
        title: '업데이트 실패',
      });
      // Rollback
      const rolledBack = items.map(i => i.id === item.id ? { ...i, isMeasurementWeek: !checked } : i);
      onItemsUpdate(rolledBack);
    }
  };

  const cancelEditMode = () => {
    setEditMode('none');
    setSelection({});
  }

  const toggleCategorySelection = (category: string, checked: boolean) => {
    const categoryItems = items.filter(item => {
        const itemCategory = item.category || (item.isPaps ? 'PAPS' : '기타');
        return itemCategory === category && !item.isDeactivated;
    });
    
    const newSelection = { ...selection };
    categoryItems.forEach(item => {
        newSelection[item.id] = checked;
    });
    newSelection[category] = checked;
    setSelection(newSelection);
  }

  const handleBulkAction = async () => {
    if (!school || editMode === 'none') return;

    const selectedItems = items.filter(item => selection[item.id]);
    const selectedCategories = Object.keys(selection).filter(key => !items.some(item => item.id === key) && selection[key]);
    
    if (selectedItems.length === 0 && selectedCategories.length === 0) {
      toast({ variant: 'destructive', title: '선택 오류', description: '처리할 항목을 선택해주세요.' });
      return;
    }

    setIsProcessing(true);
    try {
        if (editMode === 'delete') {
            const papsIncluded = selectedItems.some(i => i.isPaps);
            if (papsIncluded) {
                toast({ variant: 'destructive', title: '삭제 불가', description: 'PAPS 종목은 영구 삭제할 수 없습니다. 대신 비활성화를 이용해주세요.' });
                setIsProcessing(false);
                return;
            }
            for (const category of selectedCategories) {
                await deleteCategoryAndAssociatedRecords(school, category, items);
            }
            for (const item of selectedItems) {
                await deleteItemAndAssociatedRecords(school, item);
            }
            toast({ title: '영구 삭제 완료', description: '선택한 항목과 관련 기록이 모두 삭제되었습니다.' });
        } else {
            // Archive / Deactivate mode
            for (const item of selectedItems) {
                await archiveItem(school, item.id, true);
            }
            for (const category of selectedCategories) {
                await archiveCategory(school, category, items, true);
            }
            toast({ title: '비활성화 완료', description: '선택한 항목들이 목록에서 숨겨졌습니다.' });
        }
        
        await refreshItems();
        cancelEditMode();
    } catch (error) {
        console.error("Failed to perform bulk action", error);
        toast({ variant: 'destructive', title: '작업 실패' });
    } finally {
        setIsProcessing(false);
    }
  };

  const { groupedItems, groupedArchivedItems } = useMemo(() => {
    const active: Record<string, MeasurementItem[]> = {};
    const archived: Record<string, MeasurementItem[]> = {};
    const seenActiveNames = new Set<string>();
    const seenArchivedNames = new Set<string>();

    items.forEach(item => {
        if (item.isDeactivated) return; 
        const normalizedName = (item.name || '').trim();
        if (!normalizedName) return;

        const category = item.category || (item.isPaps ? 'PAPS' : '기타');
        if (item.isArchived) {
            if (seenArchivedNames.has(normalizedName)) return;
            seenArchivedNames.add(normalizedName);
            if (!archived[category]) archived[category] = [];
            archived[category].push(item);
        } else {
            if (seenActiveNames.has(normalizedName)) return;
            seenActiveNames.add(normalizedName);
            if (!active[category]) active[category] = [];
            active[category].push(item);
        }
    });

    const orderCategories = (data: Record<string, MeasurementItem[]>) => {
        const ordered: Record<string, MeasurementItem[]> = {};
        if (data['PAPS']) ordered['PAPS'] = data['PAPS'];
        Object.keys(data)
            .filter(k => k !== 'PAPS' && k !== '기타')
            .sort((a, b) => a.localeCompare(b))
            .forEach(k => { ordered[k] = data[k]; });
        if (data['기타']) ordered['기타'] = data['기타'];
        return ordered;
    };

    return { 
        groupedItems: orderCategories(active), 
        groupedArchivedItems: orderCategories(archived) 
    };
  }, [items]);

  if (!school) {
    return (
        <Card className="bg-transparent shadow-none border-none">
            <CardHeader>
                <Skeleton className="h-8 w-48 mb-2" />
                <Skeleton className="h-4 w-full max-w-[500px]" />
            </CardHeader>
            <CardContent className="space-y-6">
                <div className="flex gap-2">
                    <Skeleton className="h-10 w-24" />
                    <Skeleton className="h-10 w-24" />
                    <Skeleton className="h-10 w-24" />
                </div>
                <div className="border rounded-md p-6 space-y-4">
                    <Skeleton className="h-6 w-32" />
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {[1,2,3,4,5,6].map(i => <Skeleton key={i} className="h-12 w-full" />)}
                    </div>
                </div>
            </CardContent>
        </Card>
    );
  }

  return (
    <Card className="bg-transparent shadow-none border-none">
      <CardHeader>
        <CardTitle>종목 관리</CardTitle>
        <CardDescription>측정할 종목을 추가하고 관리합니다. 비활성화된 종목은 '+스포츠' 또는 '+PAPS' 메뉴에서 다시 꺼낼 수 있습니다.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex w-full flex-wrap items-center gap-2">
            <AddPapsItemDialog onAddItem={handleAddItem} currentItems={items} onRefresh={refreshItems} />
            <AddSportDialog onAddItem={handleAddItem} allItems={items} onRefresh={refreshItems} />
            <AddCustomItemDialog onAddItem={handleAddItem} />

            <div className="flex flex-col items-start sm:items-end gap-2 w-full sm:w-auto min-w-0 sm:ml-auto">
                {schoolSettings?.measurementPeriods?.length > 0 && (
                  <div className="flex flex-wrap justify-start sm:justify-end gap-2 mb-1">
                    {schoolSettings.measurementPeriods.map((p: any) => (
                      <Badge key={p.id} variant="secondary" className="text-[10px] px-1.5 py-0 h-5 bg-primary/10 text-primary border-primary/20">
                        {p.name} ({p.startDate.split('-').slice(1).join('/')}~)
                      </Badge>
                    ))}
                  </div>
                )}
                <div className="flex flex-wrap gap-2 sm:justify-end">
                    <SchoolPeriodDialog
                      school={schoolSettings} 
                      onUpdate={handleUpdateSchoolPeriods} 
                      items={items} 
                      onToggleItem={handleToggleMeasurementWeek} 
                    />
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="outline"><Trash2 className="mr-2 h-4 w-4" /> 종목 편집/삭제</Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent>
                        <DropdownMenuItem onSelect={() => { setEditMode('measurementWeek'); setSelection({}); }}>
                          비활성화 (항목 숨기기)
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => { setEditMode('delete'); setSelection({}); }} className="text-destructive font-semibold">
                          선택 항목 영구 삭제 (데이터 소멸)
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            </div>
        </div>

        <div className="border rounded-md p-4 space-y-2">
            <div className="flex items-center justify-between mb-2">
                <h3 className="font-semibold">활성 종목 목록</h3>
            </div>
            
            {Object.values(groupedItems).some(arr => arr.length > 0) ? (
                <Accordion type="multiple" defaultValue={Object.keys(groupedItems)} className="w-full">
                    {Object.entries(groupedItems).map(([category, categoryItems]) => (
                        categoryItems.length > 0 && (
                            <AccordionItem value={category} key={category}>
                                <div className="flex items-center w-full">
                                    {editMode !== 'none' && (
                                        <Checkbox
                                            id={`category-${category}`}
                                            checked={selection[category] || false}
                                            onCheckedChange={(checked) => toggleCategorySelection(category, !!checked)}
                                            className="mr-4"
                                        />
                                    )}
                                    <AccordionTrigger className="font-semibold flex-1">
                                        {category} ({categoryItems.length})
                                    </AccordionTrigger>
                                </div>
                                <AccordionContent>
                                    <ul className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 pl-2">
                                        {categoryItems.map((item) => (
                                          <li key={item.id} className="flex items-center p-2 bg-secondary rounded-md text-sm group">
                                               {editMode !== 'none' && (
                                                    <Checkbox
                                                        id={`item-${item.id}`}
                                                        checked={selection[item.id] || false}
                                                        onCheckedChange={(checked) => setSelection(prev => ({...prev, [item.id]: !!checked}))}
                                                        className="mr-4"
                                                    />
                                                )}
                                              <div className="flex-1 truncate">
                                                  <span className="font-semibold">{item.name}</span>
                                                  <span className="text-muted-foreground ml-2">({item.unit})</span>
                                              </div>
                                              <div className="flex gap-1 ml-auto opacity-0 group-hover:opacity-100 transition-opacity">
                                                  <EditItemDialog item={item} onUpdate={handleUpdateItem} />
                                              </div>
                                          </li>
                                        ))}
                                    </ul>
                                </AccordionContent>
                            </AccordionItem>
                        )
                    ))}
                </Accordion>
            ) : (
                <p className="text-sm text-muted-foreground text-center py-4">활성화된 종목이 없습니다.</p>
            )}
        </div>

        {editMode !== 'none' && (
            <div className="flex justify-between items-center p-4 border rounded-md bg-primary/5 animate-in fade-in slide-in-from-bottom-2">
                <div className="flex items-center gap-2">
                    <p className="text-sm font-medium">{Object.values(selection).filter(Boolean).length}개 항목 선택됨</p>
                </div>
                <div className="flex gap-2">
                    <Button variant="ghost" size="sm" onClick={cancelEditMode}>취소</Button>
                    <AlertDialog>
                        <AlertDialogTrigger asChild>
                            <Button
                                size="sm"
                                variant={editMode === 'delete' ? "destructive" : "default"}
                                disabled={isProcessing || Object.values(selection).filter(Boolean).length === 0}
                            >
                                {isProcessing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                                {editMode === 'delete' ? '선택 항목 영구 삭제' : '선택 항목 비활성화'}
                            </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                            <AlertDialogHeader>
                                <AlertDialogTitle>
                                    {editMode === 'delete' ? '정말로 영구 삭제하시겠습니까?' : '선택한 항목을 비활성화하시겠습니까?'}
                                </AlertDialogTitle>
                                <AlertDialogDescription>
                                    {editMode === 'delete' 
                                        ? '이 작업은 되돌릴 수 없습니다. 모든 기록이 영구적으로 삭제됩니다. (PAPS는 삭제 불가)'
                                        : '비활성화된 종목은 목록에서 숨겨지며, 언제든지 상위 [+스포츠] 또는 [+PAPS] 버튼을 통해 다시 복원할 수 있습니다.'}
                                </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                                <AlertDialogCancel>취소</AlertDialogCancel>
                                <AlertDialogAction onClick={handleBulkAction} className={editMode === 'delete' ? "bg-destructive" : ""}>
                                    확인
                                </AlertDialogAction>
                            </AlertDialogFooter>
                        </AlertDialogContent>
                    </AlertDialog>
                </div>
            </div>
        )}
      </CardContent>
    </Card>
  );
}

function EditItemDialog({ item, onUpdate }: { item: MeasurementItem, onUpdate: (itemId: string, data: Partial<Omit<MeasurementItem, 'id'>>) => Promise<void> }) {
    const [isOpen, setIsOpen] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [name, setName] = useState(item.name || '');
    const [unit, setUnit] = useState(item.unit || '');
    const [recordType, setRecordType] = useState<RecordType>(item.recordType);
    const [goal, setGoal] = useState(item.goal?.toString() || '');
    const [category, setCategory] = useState(item.category || '');
    const [videoUrl, setVideoUrl] = useState(item.videoUrl || '');
    const { toast } = useToast();
    
    useEffect(() => {
        if(isOpen) {
            setName(item.name || '');
            setUnit(item.unit || '');
            setRecordType(item.recordType);
            setGoal(item.goal?.toString() || '');
            setCategory(item.category || (item.isPaps ? 'PAPS' : ''));
            setVideoUrl(item.videoUrl || '');
        }
    }, [isOpen, item]);

    const handleSubmit = async () => {
        if (!name.trim() || !unit.trim()) {
            toast({ variant: 'destructive', title: '입력 오류', description: '이름과 단위는 필수입니다.' });
            return;
        }

        const dataToUpdate: any = {};
        
        if (!item.isPaps) {
            dataToUpdate.name = name.trim();
            dataToUpdate.recordType = recordType;
            dataToUpdate.unit = unit.trim();
        }
        
        dataToUpdate.category = category.trim();
        dataToUpdate.videoUrl = videoUrl.trim();
        
        if (recordType !== 'time' && recordType !== 'level' && recordType !== 'compound') {
            dataToUpdate.goal = goal ? parseFloat(goal) : null;
        } else {
            dataToUpdate.goal = null;
        }
        
        setIsSubmitting(true);
        try {
            await onUpdate(item.id, dataToUpdate);
            setIsOpen(false);
        } catch (e) {
            console.error("Update failed", e);
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={setIsOpen}>
            <DialogTrigger asChild>
                <Button variant="ghost" size="icon" className="h-6 w-6 ml-auto hover:bg-primary/10">
                    <Pencil className="h-4 w-4 text-muted-foreground group-hover:text-primary" />
                </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md">
                <DialogHeader>
                    <DialogTitle>종목 정보 수정</DialogTitle>
                    <DialogDescription>
                        {item.isPaps ? 'PAPS 종목은 이름과 측정 방식을 수정할 수 없습니다.' : '종목의 상세 설정을 수정합니다.'}
                    </DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                    <div className="grid grid-cols-4 items-center gap-4">
                        <Label htmlFor="edit-name" className="text-right">종목명</Label>
                        <Input id="edit-name" value={name} onChange={(e) => setName(e.target.value)} disabled={item.isPaps} className="col-span-3" />
                    </div>
                    <div className="grid grid-cols-4 items-center gap-4">
                        <Label htmlFor="edit-category" className="text-right">카테고리</Label>
                        <Input id="edit-category" value={category} onChange={(e) => setCategory(e.target.value)} className="col-span-3" placeholder="예: 구기, 육상" />
                    </div>
                    <div className="grid grid-cols-4 items-center gap-4">
                        <Label htmlFor="edit-unit" className="text-right">단위</Label>
                        <Input id="edit-unit" value={unit} onChange={(e) => setUnit(e.target.value)} className="col-span-3" placeholder="예: 회, 초, m" />
                    </div>
                    <div className="grid grid-cols-4 items-center gap-4">
                        <Label htmlFor="edit-type" className="text-right">기록 유형</Label>
                        <Select value={recordType} onValueChange={(v) => setRecordType(v as RecordType)} disabled={item.isPaps}>
                            <SelectTrigger className="col-span-3"><SelectValue /></SelectTrigger>
                            <SelectContent>
                                {Object.entries(recordTypeDisplay).map(([key, label]) => (
                                    <SelectItem key={key} value={key}>{label}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    {(recordType !== 'time' && recordType !== 'level' && recordType !== 'compound') && (
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="edit-goal" className="text-right">목표값</Label>
                            <Input id="edit-goal" type="number" value={goal} onChange={(e) => setGoal(e.target.value)} className="col-span-3" placeholder="달성률 계산 기준 (예: 10)" />
                        </div>
                    )}
                    <div className="grid grid-cols-4 items-center gap-4">
                        <Label htmlFor="edit-video" className="text-right flex items-center justify-end gap-1"><Youtube className="h-4 w-4 text-red-600" /> 영상 주소</Label>
                        <Input id="edit-video" value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} className="col-span-3" placeholder="유튜브 링크 (선택 사항)" />
                    </div>
                </div>
                <DialogFooter>
                    <DialogClose asChild><Button variant="outline">취소</Button></DialogClose>
                    <Button onClick={handleSubmit} disabled={isSubmitting}>
                        {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        저장하기
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

function AddPapsItemDialog({ onAddItem, currentItems, onRefresh }: { onAddItem: (item: Omit<MeasurementItem, 'id'>) => Promise<void>, currentItems: MeasurementItem[], onRefresh: () => Promise<void> }) {
    const [open, setOpen] = useState(false);
    const [checkedNames, setCheckedNames] = useState<Set<string>>(new Set());
    const [isSubmitting, setIsSubmitting] = useState(false);
    const { toast } = useToast();

    // 활성 종목 이름 집합 (비활성화되지 않은 종목)
    const activeNames = useMemo(() =>
        new Set(currentItems.filter(i => i.isPaps && !i.isDeactivated).map(i => i.name)),
        [currentItems]
    );

    const allPapsNames = Object.keys(papsStandards);

    const handleOpen = (v: boolean) => {
        setOpen(v);
        if (v) setCheckedNames(new Set()); // 다이얼로그 열 때 초기화
    };

    const toggleCheck = (name: string) => {
        if (activeNames.has(name)) return; // 이미 활성인 종목은 변경 불가
        setCheckedNames(prev => {
            const next = new Set(prev);
            if (next.has(name)) next.delete(name);
            else next.add(name);
            return next;
        });
    };

    const handleSubmit = async () => {
        if (checkedNames.size === 0) return;
        setIsSubmitting(true);
        try {
            for (const name of checkedNames) {
                // isDeactivated 여부와 무관하게 이름+isPaps로 모든 문서를 검색하여 중복 생성 원천 차단
                const allMatches = currentItems.filter(i => i.name === name && i.isPaps);
                if (allMatches.length > 0) {
                    // 비활성 버전 우선 복원 (deactivated 문서가 있으면 그것을 재활성화)
                    const deactivatedOne = allMatches.find(i => i.isDeactivated);
                    const target = deactivatedOne ?? allMatches[0];
                    await reactivateItem('KISH', target.id);
                } else {
                    // 동일 이름의 PAPS 문서 자체가 없을 때만 신규 생성
                    const standard = papsStandards[name as keyof typeof papsStandards];
                    await onAddItem({
                        name,
                        unit: standard.unit,
                        recordType: standard.type,
                        isPaps: true,
                        isCompound: standard.type === 'compound',
                        category: 'PAPS',
                    });
                }
            }
            toast({ title: `${checkedNames.size}개 PAPS 종목 활성화 완료` });
            await onRefresh();
            setOpen(false);
        } catch (e) {
            toast({ variant: 'destructive', title: '활성화 실패', description: String(e) });
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={handleOpen}>
            <DialogTrigger asChild><Button variant="outline"><Plus className="mr-2 h-4 w-4" /> PAPS</Button></DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>PAPS 종목 추가/활성화</DialogTitle>
                    <DialogDescription>비활성화된 PAPS 종목을 다시 활성 목록으로 가져옵니다.</DialogDescription>
                </DialogHeader>
                <div className="max-h-72 overflow-y-auto space-y-2 py-2 pr-1">
                    {allPapsNames.map(name => {
                        const isActive = activeNames.has(name);
                        const isChecked = isActive || checkedNames.has(name);
                        return (
                            <div
                                key={name}
                                className={`flex items-center justify-between rounded-lg border px-3 py-2 cursor-pointer transition-colors ${isActive ? 'bg-muted opacity-60 cursor-not-allowed' : isChecked ? 'bg-primary/10 border-primary' : 'hover:bg-accent'}`}
                                onClick={() => toggleCheck(name)}
                            >
                                <div className="flex items-center gap-2">
                                    <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${isChecked ? 'bg-primary border-primary' : 'border-muted-foreground'}`}>
                                        {isChecked && <Check className="w-2.5 h-2.5 text-white" />}
                                    </div>
                                    <span className="text-sm font-medium">{name}</span>
                                </div>
                                <Badge variant={isActive ? 'default' : 'outline'} className={`text-xs ${isActive ? 'bg-green-100 text-green-700 border-green-300' : 'bg-rose-50 text-rose-600 border-rose-300'}`}>
                                    {isActive ? '활성' : '비활성'}
                                </Badge>
                            </div>
                        );
                    })}
                </div>
                <DialogFooter>
                    <DialogClose asChild><Button variant="outline">취소</Button></DialogClose>
                    <Button onClick={handleSubmit} disabled={checkedNames.size === 0 || isSubmitting}>
                        {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        활성화 적용 ({checkedNames.size})
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}


function AddSportDialog({ onAddItem, allItems, onRefresh }: { onAddItem: (item: Omit<MeasurementItem, 'id'>) => Promise<void>, allItems: MeasurementItem[], onRefresh: () => Promise<void> }) {
    const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
    const { toast } = useToast();

    const baseCategories = ['배구', '농구', '야구', '축구', '피구'];
    const currentCategories = allItems
        .filter(i => !i.isPaps && i.category && i.category.trim() !== '' && i.category.trim() !== '기타')
        .map(i => i.category!.trim());
    const categories = Array.from(new Set([...baseCategories, ...currentCategories])).sort();

    const deactivatedInCategory = useMemo(() => {
        if (!selectedCategory) return [];
        return allItems.filter(i => i.category === selectedCategory && i.isDeactivated);
    }, [selectedCategory, allItems]);

    const handleReactivate = async (item: MeasurementItem) => {
        try {
            await reactivateItem('KISH', item.id);
            toast({ title: `${item.name} 종목 복원 완료` });
            await onRefresh();
        } catch (e) {
            toast({ variant: 'destructive', title: '복원 실패', description: String(e) });
        }
    };

    return (
        <Dialog onOpenChange={(open) => !open && setSelectedCategory(null)}>
            <DialogTrigger asChild><Button className="bg-primary text-white"><Swords className="mr-2 h-4 w-4" /> +스포츠</Button></DialogTrigger>
            <DialogContent className="max-w-2xl">
                <DialogHeader>
                    <DialogTitle>스포츠 종목 관리</DialogTitle>
                    <DialogDescription>스포츠를 선택하여 비활성화된 종목을 복원하거나 새 지표를 추가하세요.</DialogDescription>
                </DialogHeader>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 py-4">
                    <div className="space-y-2">
                        <Label>카테고리 선택</Label>
                        <div className="grid grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-2">
                            {categories.map((cat, index) => (
                                <Button key={`sport-cat-${cat}-${index}`} variant={selectedCategory === cat ? "default" : "outline"} onClick={() => setSelectedCategory(cat)} className="justify-between">
                                    {cat} <ChevronRight className="h-4 w-4 opacity-50" />
                                </Button>
                            ))}
                        </div>
                        <AddCategoryDialog onAdd={(name) => setSelectedCategory(name)} />
                    </div>
                    <div className="space-y-4 border-l pl-6">
                        {selectedCategory ? (
                            <>
                                <div className="flex items-center justify-between">
                                    <h4 className="font-bold text-lg text-primary">{selectedCategory} 지표</h4>
                                    <AddMetricInCategoryDialog category={selectedCategory} onAddItem={onAddItem} />
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-muted-foreground text-xs">비활성화된 종목</Label>
                                    <div className="space-y-1">
                                        {deactivatedInCategory.length > 0 ? (
                                            deactivatedInCategory.map(item => (
                                                <Button key={item.id} variant="secondary" className="w-full justify-start text-sm" onClick={() => handleReactivate(item)}>
                                                    <Plus className="h-3 w-3 mr-2" /> {item.name} ({item.unit})
                                                </Button>
                                            ))
                                        ) : <p className="text-xs text-muted-foreground text-center py-4 border border-dashed rounded-md">관리할 수 있는 종목이 없습니다.</p>}
                                    </div>
                                </div>
                            </>
                        ) : (
                            <div className="flex flex-col items-center justify-center h-full text-muted-foreground opacity-50">
                                <Swords className="h-12 w-12 mb-2" /><p className="text-sm">스포츠를 선택해주세요.</p>
                            </div>
                        )}
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}


function AddCategoryDialog({ onAdd }: { onAdd: (name: string) => void }) {
    const [name, setName] = useState('');
    const [isOpen, setIsOpen] = useState(false);
    return (
        <Dialog open={isOpen} onOpenChange={setIsOpen}>
            <DialogTrigger asChild><Button variant="ghost" className="w-full border-dashed border-2 mt-2"><Plus className="h-4 w-4 mr-2" /> 새로운 스포츠 추가</Button></DialogTrigger>
            <DialogContent>
                <DialogHeader><DialogTitle>새 스포츠 카테고리</DialogTitle></DialogHeader>
                <div className="py-4">
                    <Label htmlFor="new-cat-name">스포츠 이름</Label>
                    <Input id="new-cat-name" value={name} onChange={e => setName(e.target.value)} placeholder="예: 배드민턴, 핸드볼" />
                </div>
                <DialogFooter><Button onClick={() => { if(name.trim()) { onAdd(name.trim()); setIsOpen(false); setName(''); } }}>추가</Button></DialogFooter>
            </DialogContent>
        </Dialog>
    )
}

function AddMetricInCategoryDialog({ category, onAddItem }: { category: string, onAddItem: (item: Omit<MeasurementItem, 'id'>) => Promise<void> }) {
    const [name, setName] = useState('');
    const [unit, setUnit] = useState('');
    const [recordType, setRecordType] = useState<RecordType>('count');
    const [goal, setGoal] = useState('');
    const [videoUrl, setVideoUrl] = useState('');
    const [isOpen, setIsOpen] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const handleSubmit = async () => {
        if (!name.trim() || !unit.trim()) return;
        setIsSubmitting(true);
        const itemData: Omit<MeasurementItem, 'id'> = {
            name: name.trim(),
            unit: unit.trim(),
            recordType,
            category,
            isPaps: false,
            videoUrl: videoUrl.trim(),
        };
        if (recordType !== 'time' && recordType !== 'level' && goal.trim() !== '') {
            const parsedGoal = parseFloat(goal);
            if (!isNaN(parsedGoal)) itemData.goal = parsedGoal;
        }
        await onAddItem(itemData);
        setIsSubmitting(false); setIsOpen(false); setName(''); setUnit(''); setGoal(''); setVideoUrl('');
    }

    return (
        <Dialog open={isOpen} onOpenChange={setIsOpen}>
            <DialogTrigger asChild><Button size="sm" variant="outline"><Plus className="h-3 w-3 mr-1" /> 추가</Button></DialogTrigger>
            <DialogContent>
                <DialogHeader><DialogTitle>{category} 지표 추가</DialogTitle></DialogHeader>
                <div className="grid gap-4 py-4">
                    <div className="grid grid-cols-4 items-center gap-4"><Label className="text-right">지표명</Label><Input value={name} onChange={e => setName(e.target.value)} className="col-span-3" placeholder="예: 스파이트 성공" /></div>
                    <div className="grid grid-cols-4 items-center gap-4"><Label className="text-right">단위</Label><Input value={unit} onChange={e => setUnit(e.target.value)} className="col-span-3" placeholder="예: 회, 초" /></div>
                    <div className="grid grid-cols-4 items-center gap-4">
                        <Label className="text-right">유형</Label>
                        <Select value={recordType} onValueChange={v => setRecordType(v as RecordType)}>
                            <SelectTrigger className="col-span-3"><SelectValue /></SelectTrigger>
                            <SelectContent>{Object.entries(recordTypeDisplay).map(([key, label]) => <SelectItem key={key} value={key}>{label}</SelectItem>)}</SelectContent>
                        </Select>
                    </div>
                    {recordType !== 'time' && recordType !== 'level' && (
                        <div className="grid grid-cols-4 items-center gap-4"><Label className="text-right">목표치</Label><Input type="number" value={goal} onChange={e => setGoal(e.target.value)} className="col-span-3" /></div>
                    )}
                    <div className="grid grid-cols-4 items-center gap-4"><Label className="text-right font-bold"><Youtube className="h-4 w-4 text-red-600 inline mr-1" /> 영상</Label><Input value={videoUrl} onChange={e => setVideoUrl(e.target.value)} className="col-span-3" placeholder="링크" /></div>
                </div>
                <DialogFooter><Button onClick={handleSubmit} disabled={isSubmitting}>{isSubmitting ? <Loader2 className="animate-spin h-4 w-4" /> : '추가하기'}</Button></DialogFooter>
            </DialogContent>
        </Dialog>
    )
}

function AddCustomItemDialog({ onAddItem }: { onAddItem: (item: Omit<MeasurementItem, 'id'>) => Promise<void> }) {
  const [name, setName] = useState('');
  const [unit, setUnit] = useState('');
  const [recordType, setRecordType] = useState<RecordType | ''>('');
  const [goal, setGoal] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { toast } = useToast();

  const handleSubmit = async () => {
    if (!name || !unit || !recordType) return;
    setIsSubmitting(true);
    const newItem: Omit<MeasurementItem, 'id'> = { name, unit, recordType, isPaps: false, category: '기타', videoUrl: videoUrl.trim() };
    if (goal) newItem.goal = parseFloat(goal);
    await onAddItem(newItem);
    setName(''); setUnit(''); setRecordType(''); setGoal(''); setVideoUrl(''); setIsSubmitting(false);
    document.getElementById('add-custom-item-dialog-close')?.click();
  };

  return (
    <Dialog>
      <DialogTrigger asChild><Button variant="outline"><Target className="mr-2 h-4 w-4" /> +기타</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>기타 종목 추가</DialogTitle></DialogHeader>
        <div className="grid gap-4 py-4">
          <div className="grid grid-cols-4 items-center gap-4"><Label className="text-right">종목명</Label><Input value={name} onChange={e => setName(e.target.value)} className="col-span-3" /></div>
          <div className="grid grid-cols-4 items-center gap-4"><Label className="text-right">단위</Label><Input value={unit} onChange={e => setUnit(e.target.value)} className="col-span-3" /></div>
          <div className="grid grid-cols-4 items-center gap-4">
            <Label className="text-right">유형</Label>
            <Select onValueChange={(v) => setRecordType(v as RecordType)} value={recordType}>
                <SelectTrigger className="col-span-3"><SelectValue /></SelectTrigger>
                <SelectContent>
                    <SelectItem value="time">시간</SelectItem>
                    <SelectItem value="count">횟수</SelectItem>
                    <SelectItem value="distance">거리</SelectItem>
                    <SelectItem value="weight">무게</SelectItem>
                    <SelectItem value="level">상중하</SelectItem>
                </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-4 items-center gap-4"><Label className="text-right">영상</Label><Input value={videoUrl} onChange={e => setVideoUrl(e.target.value)} className="col-span-3" /></div>
        </div>
        <DialogFooter>
          <DialogClose asChild><Button id="add-custom-item-dialog-close" variant="outline">취소</Button></DialogClose>
          <Button onClick={handleSubmit} disabled={isSubmitting}>추가</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PeriodDateInput({
  value,
  onChange,
  placeholder = 'YYYY-MM-DD',
}: {
  value: string;
  onChange: (nextVal: string) => void;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);

  const parsedDate = useMemo(() => {
    if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
    const d = parse(value, 'yyyy-MM-dd', new Date());
    return isValid(d) ? d : undefined;
  }, [value]);

  const handleTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    // 숫자 8자리(예: 20261203) 입력 시 자동으로 YYYY-MM-DD로 보정
    if (/^\d{8}$/.test(raw)) {
      onChange(`${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`);
      return;
    }
    onChange(raw);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <div className="relative flex-1 min-w-0" onClick={(e) => e.stopPropagation()}>
          <div className="relative flex items-center">
            <Input
              type="text"
              value={value}
              onChange={handleTextChange}
              onClick={() => setOpen(true)}
              placeholder={placeholder}
              maxLength={10}
              className="h-7 text-xs bg-white pl-2 pr-6 font-medium tabular-nums"
            />
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setOpen((prev) => !prev);
              }}
              className="absolute right-1.5 text-slate-400 hover:text-indigo-600 cursor-pointer"
              title="달력에서 날짜 선택"
            >
              <CalendarIcon className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </PopoverAnchor>
      <PopoverContent
        side="bottom"
        align="start"
        sideOffset={4}
        onOpenAutoFocus={(e) => e.preventDefault()}
        className="w-auto p-0 z-[100001] rounded-md border bg-white text-slate-900 shadow-lg outline-none pointer-events-auto"
      >
        <Calendar
          mode="single"
          selected={parsedDate}
          defaultMonth={parsedDate}
          onSelect={(date) => {
            if (date) {
              onChange(format(date, 'yyyy-MM-dd'));
              setOpen(false);
            }
          }}
          initialFocus={false}
          className="p-2.5 w-[248px]"
          classNames={{
            months: 'flex flex-col',
            month: 'space-y-2 relative',
            month_caption: 'flex justify-center items-center h-7 relative',
            caption_label: 'text-xs font-bold text-slate-800',
            nav: 'flex items-center justify-between absolute inset-x-0 top-0 h-7 z-10 pointer-events-none',
            button_previous: 'pointer-events-auto h-6 w-6 bg-white p-0 opacity-70 hover:opacity-100 inline-flex items-center justify-center rounded border border-slate-200 cursor-pointer',
            button_next: 'pointer-events-auto h-6 w-6 bg-white p-0 opacity-70 hover:opacity-100 inline-flex items-center justify-center rounded border border-slate-200 cursor-pointer',
            month_grid: 'w-full border-collapse',
            weekdays: 'grid grid-cols-7',
            weekday: 'text-slate-500 w-8 h-7 font-semibold text-[11px] flex items-center justify-center',
            week: 'grid grid-cols-7 mt-0.5',
            day: 'h-8 w-8 p-0 text-center text-xs flex items-center justify-center rounded-md',
            day_button: 'h-8 w-8 p-0 font-normal rounded-md hover:bg-indigo-50 hover:text-indigo-700 inline-flex items-center justify-center cursor-pointer transition-colors',
            selected: 'bg-indigo-600 text-white hover:bg-indigo-600 hover:text-white font-bold rounded-md',
            today: 'bg-slate-100 text-slate-900 font-bold rounded-md',
            outside: 'text-slate-300 opacity-60',
            disabled: 'text-slate-300 opacity-40',
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

function SchoolPeriodDialog({ school, onUpdate, items, onToggleItem }: { school: any, onUpdate: (periods: MeasurementPeriod[]) => Promise<void>, items: MeasurementItem[], onToggleItem?: (item: MeasurementItem, checked: boolean) => Promise<void> }) {
    const [isOpen, setIsOpen] = useState(false);
    const [periods, setPeriods] = useState<MeasurementPeriod[]>([]);
    const [selectedPeriodId, setSelectedPeriodId] = useState<string>('');
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        if (isOpen) {
            const rawPeriods: any[] = school?.measurementPeriods || [];
            const initialPeriods: MeasurementPeriod[] = rawPeriods.map((p: any) => ({
                ...p,
                items: p.items || p.criteria?.itemNames || [],
                criteria: p.criteria || {
                    highMin: 8,
                    midMin: 5,
                    itemNames: p.items || [],
                }
            }));
            setPeriods(initialPeriods);
            if (initialPeriods.length > 0) {
                setSelectedPeriodId(initialPeriods[0].id);
            } else {
                setSelectedPeriodId('');
            }
        }
    }, [isOpen, school]);

    const activeItems = useMemo(() => {
        const filtered = items.filter(i => !i.isDeactivated && !i.isArchived);
        const catRank = (item: MeasurementItem) => {
            const cat = item.category || (item.isPaps ? 'PAPS' : '기타');
            if (item.isPaps || cat === 'PAPS') return 0;
            if (cat === '기타') return 2;
            return 1;
        };
        return [...filtered].sort((a, b) => {
            const rankDiff = catRank(a) - catRank(b);
            if (rankDiff !== 0) return rankDiff;
            const catA = a.category || (a.isPaps ? 'PAPS' : '기타');
            const catB = b.category || (b.isPaps ? 'PAPS' : '기타');
            const catDiff = catA.localeCompare(catB, 'ko');
            if (catDiff !== 0) return catDiff;
            return a.name.localeCompare(b.name, 'ko');
        });
    }, [items]);

    const groupedActiveItems = useMemo(() => {
        const map = new Map<string, MeasurementItem[]>();
        activeItems.forEach(item => {
            const cat = item.isPaps ? 'PAPS' : (item.category || '기타');
            const list = map.get(cat) || [];
            list.push(item);
            map.set(cat, list);
        });
        return Array.from(map.entries());
    }, [activeItems]);

    const selectedPeriod = useMemo(() => {
        return periods.find(p => p.id === selectedPeriodId) || periods[0] || null;
    }, [periods, selectedPeriodId]);

    const addPeriod = () => {
        const newId = crypto.randomUUID();
        const newPeriod: MeasurementPeriod = {
            id: newId,
            name: `${periods.length + 1}차 측정`,
            startDate: format(new Date(), 'yyyy-MM-dd'),
            endDate: format(new Date(), 'yyyy-MM-dd'),
            items: [],
            criteria: {
                highMin: 8,
                midMin: 5,
                itemNames: []
            }
        };
        setPeriods([...periods, newPeriod]);
        setSelectedPeriodId(newId);
    };

    const removePeriod = (id: string, e: React.MouseEvent) => {
        e.stopPropagation();
        const filtered = periods.filter(p => p.id !== id);
        setPeriods(filtered);
        if (selectedPeriodId === id) {
            setSelectedPeriodId(filtered.length > 0 ? filtered[0].id : '');
        }
    };

    const updateSelectedPeriod = (updater: (prev: MeasurementPeriod) => MeasurementPeriod) => {
        if (!selectedPeriod) return;
        setPeriods(prev => prev.map(p => p.id === selectedPeriod.id ? updater(p) : p));
    };

    const toggleItemForPeriod = (itemName: string) => {
        if (!selectedPeriod) return;
        const currentItems = selectedPeriod.criteria?.itemNames || selectedPeriod.items || [];
        const exists = currentItems.includes(itemName);
        const updated = exists 
            ? currentItems.filter(n => n !== itemName)
            : [...currentItems, itemName];

        updateSelectedPeriod(prev => ({
            ...prev,
            items: updated,
            criteria: {
                ...(prev.criteria || { highMin: 8, midMin: 5 }),
                itemNames: updated,
            }
        }));
    };

    const handleSave = async () => {
        setIsSaving(true);
        try {
            await onUpdate(periods);
            setIsOpen(false);
        } finally {
            setIsSaving(false);
        }
    };

    const highMin = selectedPeriod?.criteria?.highMin ?? 8;
    const midMin = selectedPeriod?.criteria?.midMin ?? 5;
    const selectedItemNames = selectedPeriod?.criteria?.itemNames || selectedPeriod?.items || [];

    const selectedItemObjs = useMemo(() => {
        return selectedItemNames
            .map(name => items.find(i => i.name === name))
            .filter(Boolean) as MeasurementItem[];
    }, [selectedItemNames, items]);

    const nonPapsSelectedItems = useMemo(
        () => selectedItemObjs.filter(i => !i.isPaps),
        [selectedItemObjs]
    );
    const hasNonPapsItems = nonPapsSelectedItems.length > 0;
    const hasOnlyPapsItems = selectedItemObjs.length > 0 && nonPapsSelectedItems.length === 0;

    const currentLevels: MeasurementPeriodLevel[] = useMemo(() => {
        const saved = selectedPeriod?.criteria?.levels;
        if (saved && saved.length >= 2) return saved;
        return [
            { label: '잘함', minScore: highMin },
            { label: '보통', minScore: midMin },
            { label: '노력요함' },
        ];
    }, [selectedPeriod?.criteria?.levels, highMin, midMin]);

    const updateCriteriaLevels = (nextLevels: MeasurementPeriodLevel[]) => {
        const thresholdLevels = nextLevels.slice(0, -1);
        const nextHigh = thresholdLevels[0]?.minScore ?? 8;
        const nextMid = thresholdLevels[thresholdLevels.length - 1]?.minScore ?? 5;
        updateSelectedPeriod(prev => ({
            ...prev,
            criteria: {
                ...(prev.criteria || { highMin: nextHigh, midMin: nextMid }),
                highMin: nextHigh,
                midMin: nextMid,
                levels: nextLevels,
                itemNames: prev.criteria?.itemNames || prev.items || [],
            },
        }));
    };

    const handleAddCriteriaLevel = () => {
        const topMin = currentLevels[0]?.minScore ?? 8;
        const hasVeryHigh = currentLevels.some(l => l.label === '매우잘함');
        const newLevel: MeasurementPeriodLevel = hasVeryHigh
            ? { label: `단계 ${currentLevels.length}`, minScore: Math.max(0, topMin + 2) }
            : { label: '매우잘함', minScore: topMin + 2 };
        updateCriteriaLevels([newLevel, ...currentLevels]);
    };

    const handleRemoveCriteriaLevel = (idx: number) => {
        if (currentLevels.length <= 2) return;
        const next = currentLevels.filter((_, i) => i !== idx);
        if (next.length > 0) {
            next[next.length - 1] = { label: next[next.length - 1].label };
        }
        updateCriteriaLevels(next);
    };

    return (
        <Dialog open={isOpen} onOpenChange={setIsOpen}>
            <DialogTrigger asChild>
                <Button variant="outline" className="border-primary text-primary hover:bg-primary/5">
                    <CalendarRange className="mr-2 h-4 w-4" /> 측정 주간 & 종목 설정
                </Button>
            </DialogTrigger>
            <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col p-6">
                <DialogHeader>
                    <DialogTitle className="text-lg font-bold flex items-center gap-2">학교 공통 측정 설정</DialogTitle>
                    <DialogDescription className="text-xs text-muted-foreground">
                        측정 기간과 해당 주간에 측정할 종목 및 종합 평가 기준을 설정하세요.
                    </DialogDescription>
                </DialogHeader>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-5 py-3 flex-1 min-h-0 overflow-hidden">
                    {/* 좌측: 기간 목록 */}
                    <div className="md:col-span-5 flex flex-col min-h-0 border-r pr-4 space-y-3">
                        <div className="flex items-center justify-between shrink-0">
                            <h4 className="font-bold flex items-center gap-1.5 text-sm">
                                <CalendarIcon className="h-4 w-4 text-blue-600" /> 기간 목록
                            </h4>
                            <Button 
                                size="sm" 
                                variant="default" 
                                className="h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white gap-1" 
                                onClick={addPeriod}
                            >
                                + 주간 추가
                            </Button>
                        </div>

                        <div className="flex-1 min-h-0 overflow-y-auto space-y-2.5 pr-1">
                            {periods.map((p) => {
                                const isSelected = selectedPeriod?.id === p.id;
                                return (
                                    <div
                                        key={p.id}
                                        onClick={() => setSelectedPeriodId(p.id)}
                                        className={cn(
                                            "p-3 rounded-lg border transition-all cursor-pointer space-y-2",
                                            isSelected 
                                                ? "border-blue-500 bg-blue-50/70 ring-1 ring-blue-500 shadow-xs" 
                                                : "border-slate-200 bg-white hover:border-slate-300"
                                        )}
                                    >
                                        <div className="flex items-center gap-2">
                                            <Input
                                                value={p.name}
                                                onClick={(e) => e.stopPropagation()}
                                                onChange={e => {
                                                    const val = e.target.value;
                                                    setPeriods(prev => prev.map(pr => pr.id === p.id ? { ...pr, name: val } : pr));
                                                }}
                                                className="h-8 font-bold text-sm bg-white"
                                                placeholder="주간명 (예: 피클볼 평가)"
                                            />
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="h-7 w-7 text-slate-400 hover:text-destructive hover:bg-red-50 shrink-0"
                                                onClick={(e) => removePeriod(p.id, e)}
                                                title="주간 삭제"
                                            >
                                                <X className="h-4 w-4" />
                                            </Button>
                                        </div>
                                        <div className="flex items-center gap-1 text-xs">
                                            <PeriodDateInput
                                                value={p.startDate}
                                                onChange={(val) => {
                                                    setPeriods(prev => prev.map(pr => pr.id === p.id ? { ...pr, startDate: val } : pr));
                                                }}
                                            />
                                            <span className="text-slate-400 font-medium shrink-0">~</span>
                                            <PeriodDateInput
                                                value={p.endDate}
                                                onChange={(val) => {
                                                    setPeriods(prev => prev.map(pr => pr.id === p.id ? { ...pr, endDate: val } : pr));
                                                }}
                                            />
                                        </div>
                                    </div>
                                );
                            })}

                            {periods.length === 0 && (
                                <div className="p-8 text-center text-xs text-muted-foreground border border-dashed rounded-lg">
                                    등록된 측정 주간이 없습니다.<br />우측 상단의 '+ 주간 추가' 버튼을 눌러 추가하세요.
                                </div>
                            )}
                        </div>
                    </div>

                    {/* 우측: 선택 주간 종목 및 종합 평가 산출 기준 */}
                    <div className="md:col-span-7 flex flex-col min-h-0 space-y-4 pl-1">
                        {selectedPeriod ? (
                            <>
                                {/* 상단: 종목 선택 */}
                                <div className="space-y-2 flex-1 min-h-0 flex flex-col">
                                    <div className="flex items-center justify-between shrink-0">
                                        <h4 className="font-bold flex items-center gap-1.5 text-sm text-slate-800">
                                            <Target className="h-4 w-4 text-emerald-600" />
                                            <span>[{selectedPeriod.name}] 종목 선택</span>
                                            <span className="text-xs font-normal text-muted-foreground">
                                                ({selectedItemNames.length}개 선택됨)
                                            </span>
                                        </h4>
                                    </div>
                                    <div className="flex-1 min-h-0 max-h-[220px] overflow-y-auto pr-1 border rounded-lg p-2 bg-slate-50/50 space-y-2">
                                        {groupedActiveItems.map(([category, categoryItems]) => (
                                            <div key={category} className="space-y-1">
                                                <div className="px-2 py-0.5 text-[11px] font-bold text-slate-600 bg-slate-200/70 rounded flex items-center justify-between">
                                                    <span>{category}</span>
                                                    <span className="text-[10px] font-semibold text-slate-500">{categoryItems.length}개</span>
                                                </div>
                                                {categoryItems.map(item => {
                                                    const isChecked = selectedItemNames.includes(item.name);
                                                    return (
                                                        <div
                                                            key={item.id}
                                                            onClick={() => toggleItemForPeriod(item.name)}
                                                            className={cn(
                                                                "flex items-center space-x-3 p-2 rounded-md transition-colors cursor-pointer text-xs",
                                                                isChecked ? "bg-blue-100/60 font-semibold text-blue-900" : "hover:bg-slate-100 text-slate-700"
                                                            )}
                                                        >
                                                            <Checkbox
                                                                id={`mp-item-${item.id}`}
                                                                checked={isChecked}
                                                                onCheckedChange={() => toggleItemForPeriod(item.name)}
                                                                onClick={(e) => e.stopPropagation()}
                                                            />
                                                            <label
                                                                htmlFor={`mp-item-${item.id}`}
                                                                className="text-xs font-medium leading-none cursor-pointer flex-1"
                                                            >
                                                                {item.name}
                                                            </label>
                                                            <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 bg-white shrink-0">
                                                                {item.isPaps ? 'PAPS' : (item.category || '기타')}
                                                            </Badge>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        ))}
                                        {activeItems.length === 0 && (
                                            <div className="p-4 text-center text-xs text-muted-foreground">
                                                활성화된 종목이 없습니다.
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* 하단: 종합 평가 산출 기준 (스포츠/평가 종목 선택 시에만 노출, PAPS 전용 시 숨김) */}
                                {hasNonPapsItems ? (
                                    <div className="shrink-0 p-3.5 bg-slate-50 border rounded-lg space-y-3">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div>
                                                <span className="font-bold text-xs sm:text-sm text-slate-800 flex items-center gap-1.5">
                                                    📊 종합 평가 산출 기준 (점수 합산)
                                                </span>
                                                <span className="text-[11px] text-muted-foreground block mt-0.5">
                                                    합산 대상: 선택된 스포츠·평가 {nonPapsSelectedItems.length}종목 기록의 총합
                                                </span>
                                            </div>
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                onClick={handleAddCriteriaLevel}
                                                className="h-7 px-2.5 text-xs font-bold bg-white hover:bg-indigo-50 text-indigo-700 border-indigo-200 cursor-pointer"
                                            >
                                                <Plus className="h-3.5 w-3.5 mr-1" />
                                                단계 추가
                                            </Button>
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                            {currentLevels.map((lvl, idx) => {
                                                const isLowest = idx === currentLevels.length - 1;
                                                const prevMin = idx > 0 ? (currentLevels[idx - 1]?.minScore ?? 0) : null;
                                                return (
                                                    <div
                                                        key={idx}
                                                        className="flex items-center gap-1 bg-white border border-slate-200 rounded-md px-2 py-1.5 min-w-0 overflow-hidden"
                                                    >
                                                        <Input
                                                            type="text"
                                                            value={lvl.label}
                                                            onChange={(e) => {
                                                                const val = e.target.value;
                                                                const next = currentLevels.map((item, i) =>
                                                                    i === idx ? { ...item, label: val } : item
                                                                );
                                                                updateCriteriaLevels(next);
                                                            }}
                                                            placeholder="등급명"
                                                            className="h-7 flex-1 min-w-0 text-xs font-bold px-1.5"
                                                        />
                                                        {!isLowest ? (
                                                            <>
                                                                <Input
                                                                    type="number"
                                                                    min={0}
                                                                    value={lvl.minScore ?? 0}
                                                                    onChange={(e) => {
                                                                        const val = parseInt(e.target.value, 10) || 0;
                                                                        const next = currentLevels.map((item, i) =>
                                                                            i === idx ? { ...item, minScore: val } : item
                                                                        );
                                                                        updateCriteriaLevels(next);
                                                                    }}
                                                                    className="h-7 w-12 shrink-0 text-center font-bold text-xs px-1 text-emerald-700"
                                                                />
                                                                <span className="text-[11px] text-slate-600 whitespace-nowrap shrink-0">점 이상</span>
                                                            </>
                                                        ) : (
                                                            <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded px-1.5 py-0.5 whitespace-nowrap shrink-0">
                                                                {prevMin !== null ? `${Math.max(0, prevMin - 1)}점 이하` : '나머지'}
                                                            </span>
                                                        )}
                                                        {currentLevels.length > 2 && (
                                                            <button
                                                                type="button"
                                                                onClick={() => handleRemoveCriteriaLevel(idx)}
                                                                className="ml-0.5 p-0.5 shrink-0 text-slate-400 hover:text-destructive cursor-pointer"
                                                                title="단계 삭제"
                                                            >
                                                                <X className="h-3.5 w-3.5" />
                                                            </button>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>

                                        <div className="text-[11px] bg-blue-50/80 border border-blue-200 text-blue-900 rounded p-2.5 space-y-1">
                                            <div className="font-semibold leading-relaxed">
                                                💡 설정된 기준 안내:{' '}
                                                {currentLevels
                                                    .map((lvl, idx) => {
                                                        const isLowest = idx === currentLevels.length - 1;
                                                        if (idx === 0) return `${lvl.label}: ${lvl.minScore ?? 0}점 이상`;
                                                        const prevMin = currentLevels[idx - 1]?.minScore ?? 0;
                                                        if (isLowest) return `${lvl.label}: ${Math.max(0, prevMin - 1)}점 이하`;
                                                        return `${lvl.label}: ${lvl.minScore ?? 0}점 ~ ${Math.max(0, prevMin - 1)}점`;
                                                    })
                                                    .join(' | ')}
                                            </div>
                                            <div className="text-[10px] text-blue-700">
                                                (선택된 종목들의 측정 기록이 합산되어 설정한 {currentLevels.length}단계 기준에 따라 자동 판정됩니다)
                                            </div>
                                        </div>
                                    </div>
                                ) : hasOnlyPapsItems ? (
                                    <div className="shrink-0 p-3 bg-indigo-50/70 border border-indigo-200 rounded-lg text-xs text-indigo-900 font-medium">
                                        PAPS 종목은 국가 표준 산출 기준(1~5등급)이 고정 적용되므로 별도의 점수 합산 기준을 설정하지 않습니다.
                                    </div>
                                ) : (
                                    <div className="shrink-0 p-3 bg-slate-50 border border-dashed rounded-lg text-xs text-muted-foreground text-center">
                                        평가할 스포츠 종목을 선택하면 종합 평가 산출 기준 설정이 표시됩니다.
                                    </div>
                                )}
                            </>
                        ) : (
                            <div className="flex-1 flex items-center justify-center text-xs text-muted-foreground border rounded-lg">
                                좌측에서 기간을 선택하거나 신규 주간을 추가하세요.
                            </div>
                        )}
                    </div>
                </div>

                <DialogFooter className="mt-2 shrink-0">
                    <DialogClose asChild>
                        <Button variant="outline">취소</Button>
                    </DialogClose>
                    <Button onClick={handleSave} disabled={isSaving}>
                        {isSaving ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : null}
                        설정 저장
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

function format(date: Date, formatStr: string) {
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    return formatStr.replace('yyyy', String(yyyy)).replace('MM', mm).replace('dd', dd);
}
