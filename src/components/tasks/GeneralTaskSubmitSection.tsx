'use client';

import React from 'react';
import type { DepartmentTask, TaskSubmission } from '@/lib/types';
import { DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { FileUp, FileText, Loader2, Link as LinkIcon, MessageSquare, Paperclip } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * 일반 업무(파일 제출·의견 작성 등) 제출 화면.
 * 체육 행사 "학년별 세부계획" 업무가 아닌 업무에서 사용한다. (학년 선택·타임테이블 없음)
 * 제출 데이터 형식(fileUrl/fileName/linkUrl/linkTitle/note)은 기존과 동일하다.
 */
interface GeneralTaskSubmitSectionProps {
  taskType: DepartmentTask['taskType'];
  existingSubmission: TaskSubmission | null;
  selectedFile: File | null;
  onFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  linkTitle: string;
  onLinkTitleChange: (v: string) => void;
  linkUrl: string;
  onLinkUrlChange: (v: string) => void;
  note: string;
  onNoteChange: (v: string) => void;
  noteError?: string;
  fileError?: string;
  isSubmitting: boolean;
  onCancel: () => void;
}

export function GeneralTaskSubmitSection({
  taskType,
  existingSubmission,
  selectedFile,
  onFileChange,
  linkTitle,
  onLinkTitleChange,
  linkUrl,
  onLinkUrlChange,
  note,
  onNoteChange,
  noteError,
  fileError,
  isSubmitting,
  onCancel,
}: GeneralTaskSubmitSectionProps) {
  const isTextTask = taskType === 'text_response';
  const isFileTask = taskType === 'file_submission';

  return (
    <div className="space-y-4">
      {/* 1. 파일·링크 (의견 작성형은 선택 첨부) */}
      <div className="bg-slate-50/70 p-3.5 rounded-xl border border-slate-200/80 space-y-3">
        <Label className="text-xs font-black text-slate-800 flex items-center gap-1.5">
          <Paperclip className="w-3.5 h-3.5 text-primary" />
          {isFileTask ? '1. 제출 파일' : '1. 첨부 파일 (선택)'}
          {isFileTask && (
            <>
              <span className="text-destructive" aria-hidden="true">*</span>
              <span className="sr-only">(필수)</span>
            </>
          )}
        </Label>

        {existingSubmission?.fileUrl && !selectedFile && (
          <div className="p-2.5 bg-emerald-50/80 border border-emerald-200 rounded-lg flex items-center justify-between text-xs">
            <div className="flex items-center gap-2 text-emerald-800 min-w-0">
              <FileText className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="font-bold truncate">{existingSubmission.fileName || '제출한 파일'}</span>
            </div>
            <a
              href={existingSubmission.fileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] text-emerald-700 underline shrink-0 hover:text-emerald-900 font-bold ml-2 whitespace-nowrap"
            >
              기존 파일 확인
            </a>
          </div>
        )}

        <div className="space-y-1">
          <Input
            type="file"
            id="general-task-file-input"
            onChange={onFileChange}
            aria-invalid={!!fileError}
            className={cn('h-9 text-xs bg-white cursor-pointer', fileError && 'border-destructive')}
          />
          <p className="text-[10.5px] text-slate-500">
            {existingSubmission?.fileUrl
              ? '새 파일을 고르면 기존 제출 파일이 바뀝니다. (파일 1개)'
              : '한글·워드·엑셀·PDF·이미지 등 파일 1개를 올려 주세요.'}
          </p>
          {fileError && <p className="text-[11px] text-destructive font-medium">{fileError}</p>}
        </div>

        <div className="space-y-1 pt-2 border-t border-slate-200/80">
          <span className="text-[10.5px] font-bold text-slate-500 flex items-center gap-1">
            <LinkIcon className="w-3 h-3 text-primary" />
            웹 링크 (선택 · 구글 문서/시트, 캔바 등)
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <Input
              placeholder="링크 제목"
              value={linkTitle}
              onChange={e => onLinkTitleChange(e.target.value)}
              className="h-9 text-xs bg-white"
            />
            <Input
              placeholder="https://"
              value={linkUrl}
              onChange={e => onLinkUrlChange(e.target.value)}
              className="h-9 text-xs bg-white sm:col-span-2 font-mono"
            />
          </div>
        </div>
      </div>

      {/* 2. 의견 */}
      <div className="space-y-1">
        <Label htmlFor="general-task-note" className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
          <MessageSquare className="w-3.5 h-3.5 text-primary" />
          {isTextTask ? '2. 의견' : '2. 전달할 의견 (선택)'}
          {isTextTask && (
            <>
              <span className="text-destructive" aria-hidden="true">*</span>
              <span className="sr-only">(필수)</span>
            </>
          )}
        </Label>
        <Textarea
          id="general-task-note"
          value={note}
          onChange={e => onNoteChange(e.target.value)}
          placeholder={isTextTask ? '요청 내용에 대한 의견을 입력해 주세요.' : '요청자에게 전달할 내용이 있으면 입력하세요.'}
          rows={isTextTask ? 5 : 3}
          aria-invalid={!!noteError}
          className={cn('text-xs resize-none', noteError && 'border-destructive')}
        />
        {noteError && <p className="text-[11px] text-destructive font-medium">{noteError}</p>}
      </div>

      <DialogFooter className="border-t pt-3 flex items-center justify-between gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onCancel} disabled={isSubmitting} className="text-xs">
          취소
        </Button>
        <Button type="submit" size="sm" disabled={isSubmitting} className="font-bold text-xs flex items-center gap-1 shadow-xs">
          {isSubmitting ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>제출 처리 중...</span>
            </>
          ) : (
            <>
              <FileUp className="w-3.5 h-3.5" />
              <span>{existingSubmission ? '수정 제출' : '제출하기'}</span>
            </>
          )}
        </Button>
      </DialogFooter>
    </div>
  );
}
