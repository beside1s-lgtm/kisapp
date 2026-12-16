'use client';

import { Badge } from '@/components/ui/badge';
import type { KsWindowState } from '@/lib/korean-school/rules';

const LABEL: Record<KsWindowState, string> = { unset: '기간 미설정', before: '시작 전', open: '진행 중', closed: '마감' };
const STYLE: Record<KsWindowState, string> = {
  unset: 'bg-slate-100 text-slate-700 border-slate-300',
  before: 'bg-amber-100 text-amber-900 border-amber-300',
  open: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  closed: 'bg-rose-100 text-rose-800 border-rose-300',
};

export function WindowStateBadge({ state }: { state: KsWindowState }) {
  return (
    <Badge variant="outline" className={`${STYLE[state]} text-[11px] font-bold whitespace-nowrap`}>
      {LABEL[state]}
    </Badge>
  );
}
