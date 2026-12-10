'use client';

import Link from 'next/link';
import { ArrowRight, FileText, Map, Users2 } from 'lucide-react';

const SHORTCUTS = [
  { href: '/teacher/homeroom', label: '전교 학급 출석부', desc: '학급별 오늘 출결·결석계 대리 작성', icon: Users2 },
  { href: '/attendance-registry', label: '결석계 보관함', desc: '전교 결석계 조회·출력', icon: FileText },
  { href: '/field-trip-registry', label: '체험학습 문서함', desc: '신청서·결과보고서 확인', icon: Map },
];

/** 학생출결 업무 바로가기 (기존 출결 화면으로 연결) */
export function AttendanceShortcutCards() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3">
      {SHORTCUTS.map(({ href, label, desc, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          className="group flex min-h-11 items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 transition-colors hover:border-primary/40 hover:bg-primary/5"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Icon className="h-4.5 w-4.5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold text-slate-900 truncate">{label}</span>
            <span className="block text-xs text-slate-500 truncate">{desc}</span>
          </span>
          <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-primary" />
        </Link>
      ))}
    </div>
  );
}

