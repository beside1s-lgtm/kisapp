'use client';

import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Loader2, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { newLevelSubjectKey, saveLevelSubjects, type LevelGroup, type LevelSubjectDef } from '@/lib/services/levelGroupService';

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  subjects: LevelSubjectDef[];
  groups: LevelGroup[];
}

/** [과목 설정] — 수준별 수업을 하는 과목 추가·이름 변경·순서·삭제 (그룹이 있는 과목은 삭제 불가) */
export function LevelSubjectSettingsDialog({ open, onOpenChange, subjects, groups }: Props) {
  const { toast } = useToast();
  const [draft, setDraft] = useState<LevelSubjectDef[]>(subjects);
  const [newLabel, setNewLabel] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setDraft(subjects);
      setNewLabel('');
      setError('');
    }
  }, [open, subjects]);

  const groupCount = (key: string) => groups.filter((g) => g.subject === key).length;
  const move = (i: number, d: number) =>
    setDraft((list) => {
      const n = [...list];
      const j = i + d;
      if (j < 0 || j >= n.length) return list;
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });

  const add = () => {
    const label = newLabel.trim();
    if (!label) return;
    if (draft.some((x) => x.label === label)) {
      setError(`'${label}' 과목이 이미 있습니다.`);
      return;
    }
    setDraft((l) => [...l, { key: newLevelSubjectKey(), label }]);
    setNewLabel('');
    setError('');
  };

  const save = async () => {
    if (draft.some((x) => !x.label.trim())) {
      setError('과목 이름을 비워 둘 수 없습니다.');
      return;
    }
    if (draft.length === 0) {
      setError('과목이 하나 이상 있어야 합니다.');
      return;
    }
    setSaving(true);
    try {
      await saveLevelSubjects(draft);
      toast({ title: '과목 설정을 저장했습니다.' });
      onOpenChange(false);
    } catch (e: any) {
      toast({ variant: 'destructive', title: '저장 실패', description: e?.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>수준별 수업 과목 설정</DialogTitle>
          <DialogDescription className="break-keep">
            수준별로 반을 나누어 수업하는 과목을 추가하거나 이름·순서를 바꿉니다. 그룹이 있는 과목은 그룹을 먼저 지워야 삭제할 수 있습니다.
          </DialogDescription>
        </DialogHeader>

        <ul className="space-y-1.5">
          {draft.map((x, i) => {
            const n = groupCount(x.key);
            return (
              <li key={x.key} className="flex items-center gap-1.5">
                <Input
                  value={x.label}
                  aria-label="과목 이름"
                  onChange={(e) => setDraft((l) => l.map((y) => (y.key === x.key ? { ...y, label: e.target.value } : y)))}
                  className="h-10 flex-1 min-w-0 text-sm font-bold"
                />
                <span className="w-14 shrink-0 text-center text-[11px] text-slate-500 whitespace-nowrap">그룹 {n}개</span>
                <Button type="button" variant="ghost" size="icon" className="h-10 w-10 shrink-0" aria-label="위로" disabled={i === 0} onClick={() => move(i, -1)}>
                  <ArrowUp className="h-4 w-4" />
                </Button>
                <Button type="button" variant="ghost" size="icon" className="h-10 w-10 shrink-0" aria-label="아래로" disabled={i === draft.length - 1} onClick={() => move(i, 1)}>
                  <ArrowDown className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-10 w-10 shrink-0 text-slate-400 hover:text-[#B01E23]"
                  aria-label={`${x.label} 삭제`}
                  disabled={n > 0}
                  title={n > 0 ? '그룹이 있어 삭제할 수 없습니다' : undefined}
                  onClick={() => setDraft((l) => l.filter((y) => y.key !== x.key))}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </li>
            );
          })}
        </ul>

        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <Input
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder="새 과목 (예: 수학)"
            aria-label="새 과목 이름"
            aria-invalid={!!error}
            className={`h-10 flex-1 min-w-0 text-sm ${error ? 'border-destructive' : ''}`}
          />
          <Button type="submit" variant="outline" className="h-10 shrink-0 gap-1 font-bold" disabled={!newLabel.trim()}>
            <Plus className="h-4 w-4" /> 추가
          </Button>
        </form>
        {error && <p className="text-xs font-semibold text-[#B01E23]">{error}</p>}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            취소
          </Button>
          <Button type="button" onClick={save} disabled={saving} className="gap-1.5 font-bold">
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {saving ? '저장 중…' : '저장'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
