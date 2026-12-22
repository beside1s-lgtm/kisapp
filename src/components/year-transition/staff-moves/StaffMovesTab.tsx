'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import type { OrgStructure, UserProfile } from '@/lib/types';
import type { NewTeacher } from '@/lib/services/yearTransitionStaffService';
import { ReturningTeachersSection } from './ReturningTeachersSection';
import { NewTeachersSection } from './NewTeachersSection';

interface Props {
  targetYear: number;
  currentOrg: Partial<OrgStructure> | null;
  faculty: UserProfile[];
  newTeachers: NewTeacher[];
  onAccountsChanged: () => Promise<void>;
  userEmail?: string | null;
  canEdit: boolean;
}

/** 학년도 전환 준비 > 교원 이동: 귀임 교원 명단 / 신임 교원 등록 */
export function StaffMovesTab({ targetYear, currentOrg, faculty, newTeachers, onAccountsChanged, userEmail, canEdit }: Props) {
  const [section, setSection] = useState<'returning' | 'new'>('returning');
  const returningCount = (currentOrg?.returningTeacherEmails || []).length;
  const tabs = [
    { key: 'returning' as const, label: `귀임 교원 명단 (${returningCount})` },
    { key: 'new' as const, label: `신임 교원 등록 (${newTeachers.length})` },
  ];
  return (
    <div className="space-y-3">
      <div className="flex gap-2 overflow-x-auto overscroll-x-contain no-scrollbar" role="tablist">
        {tabs.map((t) => (
          <Button
            key={t.key}
            role="tab"
            aria-selected={section === t.key}
            variant={section === t.key ? 'default' : 'outline'}
            className="h-10 rounded-full text-sm font-bold shrink-0"
            onClick={() => setSection(t.key)}
          >
            {t.label}
          </Button>
        ))}
      </div>
      {section === 'returning' ? (
        <ReturningTeachersSection currentOrg={currentOrg} faculty={faculty} canEdit={canEdit} />
      ) : (
        <NewTeachersSection
          targetYear={targetYear}
          list={newTeachers}
          faculty={faculty}
          onAccountsChanged={onAccountsChanged}
          userEmail={userEmail}
          canEdit={canEdit}
        />
      )}
    </div>
  );
}
