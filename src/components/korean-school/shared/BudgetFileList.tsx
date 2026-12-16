'use client';

import { ClipboardCheck, FileText, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatVnd } from '@/lib/inspection/inspectionRules';
import { formatDateTime } from '@/lib/korean-school/format';
import type { KsBudgetInspectionLink, KsUploadedFile } from '@/lib/types/koreanSchool';
import { openFileInNewTab } from '@/lib/utils';

/** 예산 증빙 파일 목록 (영수증·검수조서 파일) — 담당자 표·담임 화면 공용 */
export function BudgetFileList({ files, compact, onRemove }: {
  files: KsUploadedFile[];
  compact?: boolean;
  onRemove?: (file: KsUploadedFile) => void;
}) {
  if (!files.length) return <span className="text-xs font-bold text-slate-500">미제출</span>;
  return (
    <ul className={compact ? 'space-y-0.5' : 'space-y-1'}>
      {files.map((f) => (
        <li key={f.path || f.url} className="flex items-center gap-1 min-w-0">
          <button
            type="button"
            onClick={() => openFileInNewTab(f.url, f.name)}
            className={`inline-flex items-center gap-1 min-w-0 text-left text-primary font-bold underline ${compact ? 'text-[11px]' : 'text-xs sm:text-sm min-h-[36px]'}`}
            title={`${f.name} · ${formatDateTime(f.uploadedAt)}`}
          >
            <FileText className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{f.name}</span>
          </button>
          {!compact && <span className="hidden sm:inline text-[11px] text-slate-600 whitespace-nowrap">{formatDateTime(f.uploadedAt)}</span>}
          {onRemove && (
            <Button size="sm" variant="ghost" className="h-9 w-9 p-0 shrink-0 text-destructive" onClick={() => onRemove(f)} aria-label={`${f.name} 삭제`}>
              <Trash2 className="w-4 h-4" />
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}

/** 검사검수 기능으로 상신한 전자 검수조서 목록 (결재 문서로 바로 열림) */
export function BudgetInspectionDocList({ docs, compact, onUnlink }: {
  docs: KsBudgetInspectionLink[];
  compact?: boolean;
  onUnlink?: (link: KsBudgetInspectionLink) => void;
}) {
  if (!docs.length) return null;
  return (
    <ul className={compact ? 'space-y-0.5' : 'space-y-1'}>
      {docs.map((d) => (
        <li key={d.docId} className="flex items-center gap-1 min-w-0">
          <a
            href={`/documents/${d.docId}`}
            target="_blank"
            rel="noreferrer"
            className={`inline-flex items-center gap-1 min-w-0 text-emerald-800 font-bold underline ${compact ? 'text-[11px]' : 'text-xs sm:text-sm min-h-[36px]'}`}
            title={`${d.title} · ${formatDateTime(d.submittedAt)}`}
          >
            <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{d.docNo ? `${d.docNo} ` : ''}{d.title.replace(/^물품 검수조서 - /, '')}</span>
            <span className="font-normal no-underline whitespace-nowrap">{formatVnd(d.totalAmount)}동</span>
          </a>
          {onUnlink && (
            <Button size="sm" variant="ghost" className="h-9 w-9 p-0 shrink-0 text-destructive" onClick={() => onUnlink(d)} aria-label="연결 해제">
              <Trash2 className="w-4 h-4" />
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}
