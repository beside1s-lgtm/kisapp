'use client';

import { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ImagePlus, Loader2, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { formatDateTime } from '@/lib/korean-school/format';
import { resizeImageForAlbum } from '@/lib/korean-school/imageResize';
import { addKoreanSchoolPost, deleteKoreanSchoolPost, uploadKoreanSchoolFile } from '@/lib/services/koreanSchoolClassService';
import type { KoreanSchoolClass, KoreanSchoolPost, KoreanSchoolTerm, KsFileRef } from '@/lib/types/koreanSchool';
import { ConfirmDialog } from '../shared/ConfirmDialog';
import { EmptyNote } from '../shared/SectionCard';

const MAX_PHOTOS = 20;

/** 학급 앨범: 수업 사진 올리기 (긴 변 1600px로 줄여 저장) */
export function AlbumTab({ term, cls, posts, me }: { term: KoreanSchoolTerm; cls: KoreanSchoolClass; posts: KoreanSchoolPost[]; me: { email: string; name?: string } }) {
  const { toast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [viewer, setViewer] = useState<{ post: KoreanSchoolPost; index: number } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<KoreanSchoolPost | null>(null);

  const upload = async () => {
    if (!files.length) {
      setError('사진을 1장 이상 골라 주세요.');
      return;
    }
    setError('');
    try {
      const stored: KsFileRef[] = [];
      for (let i = 0; i < files.length; i += 1) {
        setProgress(`${i + 1}/${files.length}장 올리는 중…`);
        const blob = await resizeImageForAlbum(files[i]);
        const name = files[i].name.replace(/\.[^.]+$/, '') + '.jpg';
        stored.push(await uploadKoreanSchoolFile(term.id, `${cls.id}/album`, blob, name));
      }
      await addKoreanSchoolPost(term.id, { classId: cls.id, kind: 'photo', title: title.trim() || `${new Date().toLocaleDateString('ko-KR')} 수업 사진`, files: stored, createdBy: me.email, createdByName: me.name || '' });
      toast({ title: `사진 ${stored.length}장을 올렸습니다` });
      setTitle('');
      setFiles([]);
      if (inputRef.current) inputRef.current.value = '';
    } catch (err: any) {
      toast({ variant: 'destructive', title: '사진을 올리지 못했습니다', description: err?.message || String(err) });
    } finally {
      setProgress(null);
    }
  };

  const current = viewer ? viewer.post.files[viewer.index] : null;

  return (
    <div className="space-y-3">
      <div className="bg-white border border-slate-200 rounded-2xl p-3 space-y-2">
        <div className="text-sm font-black text-slate-900 flex items-center gap-1.5"><ImagePlus className="w-4 h-4 text-primary" />사진 올리기</div>
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="flex-1 min-w-0 space-y-1">
            <Label htmlFor="ks-album-title" className="text-xs font-bold">제목</Label>
            <Input id="ks-album-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="예: 한글날 행사, 3월 2주 수업" className="h-9 text-sm" />
          </div>
          <div className="sm:w-[260px] space-y-1">
            <Label htmlFor="ks-album-files" className="text-xs font-bold">사진 (최대 {MAX_PHOTOS}장)<span className="text-destructive ml-0.5">*</span></Label>
            <Input id="ks-album-files" ref={inputRef} type="file" accept="image/*" multiple className={`h-9 text-xs ${error ? 'border-destructive' : ''}`}
              onChange={(e) => {
                const list = Array.from(e.target.files || []);
                if (list.length > MAX_PHOTOS) toast({ title: `한 번에 ${MAX_PHOTOS}장까지 올릴 수 있어 앞의 ${MAX_PHOTOS}장만 올립니다.` });
                setFiles(list.slice(0, MAX_PHOTOS));
                setError('');
              }} />
          </div>
        </div>
        {error && <p className="text-xs font-bold text-destructive" role="alert">{error}</p>}
        <div className="flex justify-end">
          <Button size="sm" className="h-9" onClick={upload} disabled={!!progress}>
            {progress ? <><Loader2 className="w-4 h-4 mr-1.5 animate-spin" />{progress}</> : <>올리기{files.length ? ` (${files.length}장)` : ''}</>}
          </Button>
        </div>
      </div>

      {posts.length ? posts.map((p) => (
        <div key={p.id} className="bg-white border border-slate-200 rounded-2xl p-3 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="font-black text-slate-900 text-sm break-keep">{p.title}</div>
              <div className="text-[11px] text-slate-600">{p.createdByName || p.createdBy} · {formatDateTime(p.createdAt)} · {p.files.length}장</div>
            </div>
            <Button size="sm" variant="ghost" className="h-8 w-8 p-0 text-rose-700 shrink-0" onClick={() => setDeleteTarget(p)} aria-label="사진 묶음 삭제"><Trash2 className="w-4 h-4" /></Button>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-6 gap-1.5">
            {p.files.map((f, i) => (
              <button key={f.url} type="button" onClick={() => setViewer({ post: p, index: i })} className="aspect-square rounded-lg overflow-hidden border border-slate-200 bg-slate-100">
                <img src={f.url} alt={`${p.title} ${i + 1}`} loading="lazy" className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
        </div>
      )) : <EmptyNote>아직 올린 사진이 없습니다.</EmptyNote>}

      <Dialog open={!!viewer} onOpenChange={(v) => !v && setViewer(null)}>
        <DialogContent className="sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>{viewer?.post.title}</DialogTitle>
            <DialogDescription>{viewer ? `${viewer.index + 1} / ${viewer.post.files.length}` : ''}</DialogDescription>
          </DialogHeader>
          {current && <img src={current.url} alt={current.name} className="w-full max-h-[70vh] object-contain rounded-lg bg-slate-900" />}
          <DialogFooter className="flex-row justify-between sm:justify-between gap-2">
            <div className="flex gap-1.5">
              <Button variant="outline" size="sm" disabled={!viewer || viewer.index === 0} onClick={() => viewer && setViewer({ ...viewer, index: viewer.index - 1 })}><ChevronLeft className="w-4 h-4" /></Button>
              <Button variant="outline" size="sm" disabled={!viewer || viewer.index >= viewer.post.files.length - 1} onClick={() => viewer && setViewer({ ...viewer, index: viewer.index + 1 })}><ChevronRight className="w-4 h-4" /></Button>
            </div>
            <div className="flex gap-1.5">
              {current && <Button variant="outline" size="sm" asChild><a href={current.url} target="_blank" rel="noopener noreferrer" download={current.name}>원본 보기</a></Button>}
              <Button variant="outline" size="sm" onClick={() => setViewer(null)}>닫기</Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
        title={`'${deleteTarget?.title || ''}' 사진 ${deleteTarget?.files.length || 0}장을 지울까요?`}
        description="지운 사진은 되살릴 수 없습니다."
        confirmLabel="삭제"
        destructive
        onConfirm={async () => {
          if (!deleteTarget) return;
          try {
            await deleteKoreanSchoolPost(term.id, deleteTarget);
            toast({ title: '사진을 지웠습니다' });
          } catch (err: any) {
            toast({ variant: 'destructive', title: '지우지 못했습니다', description: err?.message || String(err) });
          }
        }}
      />
    </div>
  );
}
