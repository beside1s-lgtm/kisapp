'use client';

import { useState } from 'react';
import { Loader2, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { formatDateTime } from '@/lib/korean-school/format';
import { addKoreanSchoolStaffNote, deleteKoreanSchoolStaffNote, type KsActor } from '@/lib/services/koreanSchoolRecordService';
import type { KoreanSchoolStudent, KsStaffNote } from '@/lib/types/koreanSchool';

export function NoteItem({ note, onDelete, deleting }: { note: KsStaffNote; onDelete?: () => void; deleting?: boolean }) {
  return (
    <li className="rounded-lg border border-slate-200 bg-white p-2">
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm text-slate-900 whitespace-pre-wrap break-keep flex-1">{note.text}</p>
        {onDelete && (
          <Button size="sm" variant="ghost" className="h-8 w-8 p-0 shrink-0 text-slate-500 hover:text-rose-700" onClick={onDelete} disabled={deleting} aria-label="메모 삭제">
            {deleting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
          </Button>
        )}
      </div>
      <div className="mt-1 text-[11px] text-slate-600">{note.authorName || note.authorEmail} · {formatDateTime(note.createdAt)}</div>
    </li>
  );
}

/** 학생 메모: 담임·담당자가 남기고, 쓴 사람(또는 담당자)만 지운다 */
export function StudentNotesSection({ termId, student, me, canManage }: { termId: string; student: KoreanSchoolStudent; me: KsActor; canManage: boolean }) {
  const { toast } = useToast();
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const notes = [...(student.staffNotes || [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const myEmail = me.email.toLowerCase();

  const add = async () => {
    if (!text.trim()) {
      setError('메모 내용을 적어 주세요.');
      return;
    }
    setBusy(true);
    try {
      await addKoreanSchoolStaffNote(termId, student.id, text, me);
      setText('');
      setError('');
    } catch (err: any) {
      toast({ variant: 'destructive', title: '메모를 저장하지 못했습니다', description: err?.message || String(err) });
    } finally {
      setBusy(false);
    }
  };

  const remove = async (noteId: string) => {
    setDeletingId(noteId);
    try {
      await deleteKoreanSchoolStaffNote(termId, student.id, noteId);
    } catch (err: any) {
      toast({ variant: 'destructive', title: '메모를 지우지 못했습니다', description: err?.message || String(err) });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-2">
      <div className="space-y-1">
        <Textarea
          value={text}
          onChange={(e) => { setText(e.target.value); if (error) setError(''); }}
          placeholder="수업 태도, 학습 상황, 반 편성 때 참고할 점 등"
          rows={3}
          maxLength={1000}
          aria-invalid={!!error}
          className={`text-sm ${error ? 'border-destructive' : ''}`}
        />
        {error && <p className="text-xs font-bold text-destructive">{error}</p>}
        <div className="flex justify-end">
          <Button size="sm" className="h-9" onClick={add} disabled={busy}>
            {busy && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}메모 추가
          </Button>
        </div>
      </div>
      {notes.length ? (
        <ul className="space-y-1.5">
          {notes.map((n) => (
            <NoteItem
              key={n.id}
              note={n}
              deleting={deletingId === n.id}
              onDelete={canManage || n.authorEmail === myEmail ? () => remove(n.id) : undefined}
            />
          ))}
        </ul>
      ) : (
        <p className="text-xs text-slate-600">이번 학기 메모가 없습니다.</p>
      )}
    </div>
  );
}
