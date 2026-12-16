'use client';

import { useRef, useState } from 'react';
import { FilePlus2, FileText, Link2, Loader2, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { formatDateTime } from '@/lib/korean-school/format';
import { addKoreanSchoolPost, deleteKoreanSchoolPost, uploadKoreanSchoolFile } from '@/lib/services/koreanSchoolClassService';
import type { KoreanSchoolClass, KoreanSchoolPost, KoreanSchoolTerm, KsFileRef } from '@/lib/types/koreanSchool';
import { openFileInNewTab } from '@/lib/utils';
import { ConfirmDialog } from '../shared/ConfirmDialog';
import { EmptyNote } from '../shared/SectionCard';

const MAX_FILES = 5;
const MAX_MB = 50;

/** 수업 자료: 파일(최대 5개, 50MB)·링크 공유 */
export function MaterialsTab({ term, cls, posts, me }: { term: KoreanSchoolTerm; cls: KoreanSchoolClass; posts: KoreanSchoolPost[]; me: { email: string; name?: string } }) {
  const { toast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [link, setLink] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [errors, setErrors] = useState<{ title?: string; content?: string; link?: string }>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<KoreanSchoolPost | null>(null);

  const submit = async () => {
    const next: typeof errors = {};
    if (!title.trim()) next.title = '제목을 입력해 주세요.';
    if (!files.length && !link.trim()) next.content = '파일이나 링크 중 하나는 넣어 주세요.';
    if (link.trim() && !/^https?:\/\//i.test(link.trim())) next.link = 'http:// 또는 https:// 로 시작하는 주소를 넣어 주세요.';
    setErrors(next);
    if (next.title) { document.getElementById('ks-mat-title')?.focus(); return; }
    if (next.link) { document.getElementById('ks-mat-link')?.focus(); return; }
    if (next.content) return;
    try {
      const stored: KsFileRef[] = [];
      for (let i = 0; i < files.length; i += 1) {
        setBusy(`${i + 1}/${files.length} 파일 올리는 중…`);
        stored.push(await uploadKoreanSchoolFile(term.id, `${cls.id}/materials`, files[i], files[i].name));
      }
      setBusy('저장 중…');
      await addKoreanSchoolPost(term.id, { classId: cls.id, kind: 'material', title: title.trim(), description: description.trim(), link: link.trim(), files: stored, createdBy: me.email, createdByName: me.name || '' });
      toast({ title: '수업 자료를 올렸습니다' });
      setTitle(''); setDescription(''); setLink(''); setFiles([]);
      if (inputRef.current) inputRef.current.value = '';
    } catch (err: any) {
      toast({ variant: 'destructive', title: '자료를 올리지 못했습니다', description: err?.message || String(err) });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-3">
      <div className="bg-white border border-slate-200 rounded-2xl p-3 space-y-2">
        <div className="text-sm font-black text-slate-900 flex items-center gap-1.5"><FilePlus2 className="w-4 h-4 text-primary" />수업 자료 올리기</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div className="space-y-1">
            <Label htmlFor="ks-mat-title" className="text-xs font-bold">제목<span className="text-destructive ml-0.5">*</span></Label>
            <Input id="ks-mat-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="예: 3주차 받침 있는 글자 학습지" className={`h-9 text-sm ${errors.title ? 'border-destructive' : ''}`} />
            {errors.title && <p className="text-xs font-bold text-destructive">{errors.title}</p>}
          </div>
          <div className="space-y-1">
            <Label htmlFor="ks-mat-link" className="text-xs font-bold">링크</Label>
            <Input id="ks-mat-link" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://" className={`h-9 text-sm ${errors.link ? 'border-destructive' : ''}`} />
            {errors.link && <p className="text-xs font-bold text-destructive">{errors.link}</p>}
          </div>
        </div>
        <div className="space-y-1">
          <Label htmlFor="ks-mat-desc" className="text-xs font-bold">설명</Label>
          <Textarea id="ks-mat-desc" value={description} onChange={(e) => setDescription(e.target.value)} rows={2} className="text-sm" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="ks-mat-files" className="text-xs font-bold">파일 (최대 {MAX_FILES}개, 개당 {MAX_MB}MB)</Label>
          <Input id="ks-mat-files" ref={inputRef} type="file" multiple className="h-9 text-xs"
            onChange={(e) => {
              const list = Array.from(e.target.files || []);
              const tooBig = list.filter((f) => f.size > MAX_MB * 1024 * 1024);
              if (tooBig.length) toast({ variant: 'destructive', title: `${MAX_MB}MB가 넘는 파일은 뺐습니다`, description: tooBig.map((f) => f.name).join(', ') });
              setFiles(list.filter((f) => f.size <= MAX_MB * 1024 * 1024).slice(0, MAX_FILES));
              setErrors((p) => ({ ...p, content: undefined }));
            }} />
        </div>
        {errors.content && <p className="text-xs font-bold text-destructive" role="alert">{errors.content}</p>}
        <div className="flex justify-end">
          <Button size="sm" className="h-9" onClick={submit} disabled={!!busy}>
            {busy ? <><Loader2 className="w-4 h-4 mr-1.5 animate-spin" />{busy}</> : '올리기'}
          </Button>
        </div>
      </div>

      {posts.length ? (
        <ul className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
          {posts.map((p) => (
            <li key={p.id} className="p-3 flex items-start gap-2">
              <div className="flex-1 min-w-0 space-y-1">
                <div className="font-black text-slate-900 text-sm break-keep">{p.title}</div>
                {p.description && <p className="text-xs text-slate-700 whitespace-pre-wrap break-keep">{p.description}</p>}
                <div className="flex flex-wrap gap-1">
                  {p.link && (
                    <a href={p.link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-md border border-sky-300 bg-sky-50 px-2 py-1 text-xs font-bold text-sky-800 max-w-full">
                      <Link2 className="w-3.5 h-3.5 shrink-0" /><span className="truncate">{p.link}</span>
                    </a>
                  )}
                  {p.files.map((f) => (
                    <button key={f.url} type="button" onClick={() => openFileInNewTab(f.url, f.name)} className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-50 px-2 py-1 text-xs font-bold text-slate-800 max-w-full">
                      <FileText className="w-3.5 h-3.5 shrink-0" /><span className="truncate">{f.name}</span>
                    </button>
                  ))}
                </div>
                <div className="text-[11px] text-slate-500">{p.createdByName || p.createdBy} · {formatDateTime(p.createdAt)}</div>
              </div>
              <Button size="sm" variant="ghost" className="h-8 w-8 p-0 text-rose-700 shrink-0" onClick={() => setDeleteTarget(p)} aria-label="자료 삭제"><Trash2 className="w-4 h-4" /></Button>
            </li>
          ))}
        </ul>
      ) : <EmptyNote>아직 올린 수업 자료가 없습니다.</EmptyNote>}

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
        title={`'${deleteTarget?.title || ''}' 자료를 지울까요?`}
        description="올린 파일도 함께 지워집니다."
        confirmLabel="삭제"
        destructive
        onConfirm={async () => {
          if (!deleteTarget) return;
          try {
            await deleteKoreanSchoolPost(term.id, deleteTarget);
            toast({ title: '자료를 지웠습니다' });
          } catch (err: any) {
            toast({ variant: 'destructive', title: '지우지 못했습니다', description: err?.message || String(err) });
          }
        }}
      />
    </div>
  );
}
