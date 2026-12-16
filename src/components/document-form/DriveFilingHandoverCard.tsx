'use client';

import React, { useMemo } from 'react';
import type { DriveFilingFolderOption } from '@/lib/drive/deptFolderMapping';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { FolderOpen, ExternalLink, CalendarClock } from 'lucide-react';
import { useTranslation } from '@/hooks/use-translation';

interface DriveFilingHandoverCardProps {
  options: DriveFilingFolderOption[];
  selectedValue: string;
  selectedOption: DriveFilingFolderOption | null;
  onSelectFolder: (value: string) => void;
  addToHandover: boolean;
  onToggleAddToHandover: (checked: boolean) => void;
  driveEnabled?: boolean;
  compact?: boolean;
  idSuffix?: string;
  folderTitle?: string;
  folderHelpText?: string;
  handoverLabel?: string;
  handoverHelpText?: string;
  /** true면 하단 인수인계 체크박스를 숨김 (단계별 안내에서 폴더만 따로 묻는 경우) */
  hideHandover?: boolean;
}

export function DriveFilingHandoverCard({
  options,
  selectedValue,
  selectedOption,
  onSelectFolder,
  addToHandover,
  onToggleAddToHandover,
  driveEnabled = true,
  compact = false,
  idSuffix = 'desktop',
  folderTitle,
  folderHelpText,
  handoverLabel,
  handoverHelpText,
  hideHandover = false,
}: DriveFilingHandoverCardProps) {
  const { t } = useTranslation();
  const myAssignedOptions = useMemo(
    () => options.filter(o => o.isAssignedToUser),
    [options]
  );

  const otherDeptGroups = useMemo(() => {
    const others = options.filter(o => !o.isAssignedToUser);
    const map = new Map<string, DriveFilingFolderOption[]>();
    others.forEach(opt => {
      const groupName = opt.deptName || t('c.document_form.DriveFilingHandoverCard.4');
      const arr = map.get(groupName) || [];
      arr.push(opt);
      map.set(groupName, arr);
    });
    return Array.from(map.entries());
  }, [options]);

  const checkboxId = `addToHandover_${idSuffix}`;

  return (
    <div
      className={
        compact
          ? 'w-full rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-2.5'
          : 'rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col justify-between gap-3.5 h-full'
      }
    >
      {/* 상단: 편철 저장 문서함 선택 */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <FolderOpen className={compact ? 'w-3.5 h-3.5 text-primary shrink-0' : 'w-4 h-4 text-primary shrink-0'} />
            <Label className={compact ? 'text-xs font-bold text-slate-800 truncate' : 'text-sm sm:text-base font-bold text-slate-900 truncate'}>
              {folderTitle ?? t('ui.drivecard.folder_title')}
            </Label>
            {selectedOption?.isAssignedToUser && (
              <Badge
                variant="outline"
                className="text-[10px] font-bold bg-indigo-50 text-indigo-700 border-indigo-200 px-1.5 py-0 shrink-0"
              >
                {t('c.document_form.DriveFilingHandoverCard.5')}
              </Badge>
            )}
          </div>

          {selectedOption?.folderUrl && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => window.open(selectedOption.folderUrl, '_blank', 'noopener,noreferrer')}
              className="h-6 px-1.5 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-50 shrink-0 gap-1"
              title={t('c.document_form.DriveFilingHandoverCard.6')}
            >
              <ExternalLink className="w-3 h-3" />
              <span>{t('c.document_form.DriveFilingHandoverCard.7')}</span>
            </Button>
          )}
        </div>

        <Select
          value={selectedOption?.value || ''}
          onValueChange={(val) => {
            if (!val) return;
            onSelectFolder(val);
          }}
          disabled={options.length === 0}
        >
          <SelectTrigger className={compact ? 'h-8 text-xs bg-white border-slate-300' : 'h-10 text-sm bg-white border-slate-300'}>
            <SelectValue placeholder={options.length === 0 ? t('c.document_form.DriveFilingHandoverCard.8') : t('c.document_form.DriveFilingHandoverCard.9')} />
          </SelectTrigger>
          <SelectContent className="max-h-72">
            {myAssignedOptions.length > 0 && (
              <SelectGroup>
                <SelectLabel className="text-[11px] font-bold text-indigo-700">
                  {t('c.document_form.DriveFilingHandoverCard.10')}
                </SelectLabel>
                {myAssignedOptions.map(opt => (
                  <SelectItem key={opt.value} value={opt.value} className="text-xs sm:text-sm font-medium">
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            )}

            {otherDeptGroups.map(([deptName, groupOpts]) => (
              <SelectGroup key={deptName}>
                <SelectLabel className="text-[11px] font-bold text-slate-500">
                  {deptName}
                </SelectLabel>
                {groupOpts.map(opt => (
                  <SelectItem key={opt.value} value={opt.value} className="text-xs sm:text-sm">
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            ))}
          </SelectContent>
        </Select>

        {/* 복수 담당 업무 보유자용 빠른 전환 버튼 */}
        {myAssignedOptions.length > 1 && (
          <div className="flex flex-wrap items-center gap-1 pt-0.5">
            {myAssignedOptions.map(opt => {
              const isSelected = selectedValue === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onSelectFolder(opt.value)}
                  className={
                    isSelected
                      ? 'text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-indigo-600 text-white shadow-2xs transition-colors cursor-pointer'
                      : 'text-[10.5px] font-medium px-2 py-0.5 rounded-full bg-white text-slate-600 border border-slate-200 hover:border-indigo-300 hover:text-indigo-700 transition-colors cursor-pointer'
                  }
                >
                  {opt.folderName}
                </button>
              );
            })}
          </div>
        )}

        <p className="text-[11px] text-slate-500 leading-snug">
          {folderHelpText ||
            (driveEnabled
              ? t('c.document_form.DriveFilingHandoverCard.11')
              : t('c.document_form.DriveFilingHandoverCard.12'))}
        </p>
      </div>

      {/* 하단: 인수인계 타임라인에 추가 체크박스 (기본 해제: 이미 인수인계에 있는 업무와 중복 방지) */}
      {!hideHandover && (
      <div className="pt-2.5 border-t border-slate-200/80 space-y-1">
        <div className="flex items-center gap-2">
          <Checkbox
            id={checkboxId}
            checked={addToHandover}
            onCheckedChange={checked => onToggleAddToHandover(!!checked)}
          />
          <label
            htmlFor={checkboxId}
            className="cursor-pointer font-bold text-xs sm:text-sm text-indigo-950 flex items-center gap-1.5 select-none"
          >
            <CalendarClock className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
            <span>{handoverLabel ?? t('ui.drivecard.handover_label')}</span>
          </label>
        </div>
        <p className="text-[11px] text-indigo-700/90 pl-6 leading-snug">
          {handoverHelpText ?? t('ui.drivecard.handover_help')}
        </p>
      </div>
      )}
    </div>
  );
}
