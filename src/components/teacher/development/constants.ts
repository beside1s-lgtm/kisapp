import type { StaffDevGroup, StaffDevKind, StaffDevStatus } from '@/lib/types/staffDevelopment';

export const KIND_META: Record<
  StaffDevKind,
  { label: string; leaderLabel: string; activityLabel: string; categories: string[]; description: string }
> = {
  training: {
    label: '교직원 연수',
    leaderLabel: '담당자',
    activityLabel: '연수 차시',
    categories: ['직무연수', '자율연수', '원격연수', '법정의무연수', '컨설팅·장학', '기타'],
    description: '교내 자율연수·직무연수를 개설하고 차시별 출석과 이수 시간을 관리합니다.',
  },
  club: {
    label: '교직원 동아리',
    leaderLabel: '회장',
    activityLabel: '모임',
    categories: ['운동·건강', '문화·예술', '독서·인문', '취미·여가', '봉사', '기타'],
    description: '교직원 동아리를 만들고 회원 모집과 모임 기록을 관리합니다.',
  },
  research: {
    label: '연구회',
    leaderLabel: '대표',
    activityLabel: '협의회',
    categories: ['교과연구', '수업연구', '평가연구', '에듀테크', '생활교육', '기타'],
    description: '교사 연구회·전문적학습공동체를 조직하고 협의회 활동을 기록합니다.',
  },
};

export const STATUS_META: Record<StaffDevStatus, { label: string; className: string }> = {
  recruiting: { label: '모집중', className: 'bg-primary/10 text-primary border-primary/30' },
  active: { label: '운영중', className: 'bg-emerald-50 text-emerald-800 border-emerald-300' },
  closed: { label: '종료', className: 'bg-slate-100 text-slate-700 border-slate-300' },
};

export const SUPER_ADMIN_EMAIL = 'beside1s@kshcm.net';

export function canManageGroup(group: StaffDevGroup, email: string, isAdmin?: boolean): boolean {
  const e = email.toLowerCase();
  return !!e && (group.leaderEmail === e || group.createdBy === e || !!isAdmin || e === SUPER_ADMIN_EMAIL);
}

export function totalHours(group: StaffDevGroup): number {
  return group.activities.reduce((s, a) => s + (Number(a.hours) || 0), 0);
}

export function formatPeriod(g: Pick<StaffDevGroup, 'startDate' | 'endDate'>): string {
  if (g.startDate && g.endDate) return `${g.startDate} ~ ${g.endDate}`;
  return g.startDate || g.endDate || '';
}
