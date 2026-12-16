'use client';

import React, { useRef } from 'react';
import { Camera, Loader2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useTranslation } from '@/hooks/use-translation';

/** 입력칸 아래 인라인 오류 메시지 */
export function FieldError({ message, id }: { message?: string; id?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="mt-1 text-xs font-semibold text-destructive break-keep">
      {message}
    </p>
  );
}

/** 오류가 있으면 붉은 테두리 */
export const errorClass = (hasError: boolean) =>
  hasError ? 'border-destructive focus-visible:ring-destructive' : '';

/** 사진 고르기 버튼 (숨긴 파일 입력 + 업로드 중 스피너) */
export function PhotoPickButton({
  id,
  label,
  count,
  busy,
  disabled,
  invalid,
  multiple = true,
  onFiles,
  className,
}: {
  id?: string;
  label: string;
  count?: number;
  busy?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  multiple?: boolean;
  onFiles: (files: File[]) => void;
  className?: string;
}) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple={multiple}
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          e.target.value = '';
          if (files.length > 0) onFiles(files);
        }}
      />
      <Button
        id={id}
        type="button"
        variant="outline"
        disabled={disabled || busy}
        onClick={() => inputRef.current?.click()}
        aria-invalid={invalid || undefined}
        className={cn('h-10 gap-1.5 shrink-0 font-semibold', invalid && 'border-destructive text-destructive', className)}
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
        <span>{busy ? t('c.teacher.inspection.InspectionFieldBits.1') : label}</span>
        {!!count && count > 0 && (
          <span className="ml-0.5 rounded-full bg-primary px-1.5 text-[11px] font-bold leading-5 text-primary-foreground">{count}</span>
        )}
      </Button>
    </>
  );
}

/** 올린 사진 썸네일 + 삭제 */
export function PhotoThumb({ url, caption, onRemove }: { url: string; caption?: string; onRemove: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="relative w-24 shrink-0">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt={caption || t('lost_and_found.photo')} className="h-24 w-24 rounded-lg border object-cover bg-slate-50" />
      <button
        type="button"
        onClick={onRemove}
        aria-label={t('c.teacher.disease.StaffDiseaseForm.54')}
        className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/80 text-white shadow"
      >
        <X className="h-4 w-4" />
      </button>
      {caption && <p className="mt-1 truncate text-[11px] text-slate-600">{caption}</p>}
    </div>
  );
}
