'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Lock } from 'lucide-react';
import { cn } from '@/lib/utils';
import { canEditClass, type AssessmentAccess } from '@/lib/graduation/assessment/permission';
import type { AssessmentRules, StudentAssessmentInput, SubjectKey } from '@/lib/graduation/assessment/types';
import type { AssessmentRow } from './rowTypes';
import { BasicInputTable } from './BasicInputTable';
import { SubjectInputTable } from './SubjectInputTable';
import { BehaviorInputTable } from './BehaviorInputTable';
import { AutoFillBar } from './AutoFillBar';
import type { AssessmentSources } from './useAssessmentSources';

type Section = 'basic' | 'behavior' | SubjectKey;

/** [점수 입력] — 반 선택 + 입력 영역(평가 외 · 과목별 · 행동발달) */
export function AssessmentInputPanel({
  rows,
  classNums,
  rules,
  access,
  pastDeadline,
  onSave,
  sources,
  onApplyMany,
}: {
  rows: AssessmentRow[];
  classNums: string[];
  rules: AssessmentRules;
  access: AssessmentAccess;
  pastDeadline: boolean;
  onSave: (studentId: string, patch: Partial<StudentAssessmentInput>) => Promise<void>;
  sources: AssessmentSources;
  onApplyMany: (patches: Record<string, Partial<StudentAssessmentInput>>) => Promise<void>;
}) {
  const defaultClass = access.editableClasses === 'all' ? classNums[0] : access.editableClasses[0];
  const [classNum, setClassNum] = useState<string>(defaultClass || '');
  const [section, setSection] = useState<Section>('basic');

  useEffect(() => {
    if (!classNum && defaultClass) setClassNum(defaultClass);
  }, [classNum, defaultClass]);

  const classRows = useMemo(() => rows.filter((r) => r.classNum === classNum), [rows, classNum]);
  const editable = canEditClass(access, classNum);
  const sections: { key: Section; label: string }[] = [
    { key: 'basic', label: '재학·공로·수상·봉사·팝스' },
    ...rules.evaluation.subjects.map((s) => ({ key: s.key as Section, label: s.label })),
    { key: 'behavior', label: '행동발달' },
  ];
  const tableProps = { rows: classRows, rules, editable, pastDeadline, onSave, suggestions: sources.suggestions };
  const showAutoFill = section === 'basic' || section === 'vietnamese';

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1 overflow-x-auto overscroll-x-contain no-scrollbar">
          {classNums.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setClassNum(c)}
              className={cn(
                'h-11 min-w-[3.5rem] shrink-0 rounded-lg border px-3 text-sm font-bold whitespace-nowrap',
                c === classNum ? 'border-primary bg-primary text-white' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              )}
            >
              6-{c}
            </button>
          ))}
        </div>
        {!editable && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 whitespace-nowrap">
            <Lock className="w-3.5 h-3.5" /> 이 반은 열람만 할 수 있습니다
          </span>
        )}
      </div>

      <div className="flex items-center gap-1 overflow-x-auto overscroll-x-contain no-scrollbar border-b border-slate-200">
        {sections.map((s) => (
          <button
            key={s.key}
            type="button"
            onClick={() => setSection(s.key)}
            className={cn(
              'h-11 shrink-0 px-3 text-sm font-bold whitespace-nowrap border-b-2 -mb-px',
              s.key === section ? 'border-primary text-primary' : 'border-transparent text-slate-600 hover:text-slate-900'
            )}
          >
            {s.label}
          </button>
        ))}
      </div>

      {showAutoFill && classRows.length > 0 && (
        <AutoFillBar
          rows={classRows}
          classLabel={`6-${classNum}`}
          sources={sources}
          canApply={editable && !pastDeadline}
          onApply={onApplyMany}
        />
      )}

      {classRows.length === 0 ? (
        <p className="py-10 text-center text-sm text-slate-500">이 반에 6학년 졸업 대상 학생이 없습니다.</p>
      ) : section === 'basic' ? (
        <BasicInputTable {...tableProps} />
      ) : section === 'behavior' ? (
        <BehaviorInputTable {...tableProps} />
      ) : (
        <SubjectInputTable {...tableProps} subjectKey={section} />
      )}
    </div>
  );
}
