import { ChevronDown } from 'lucide-react';
import { useTranslation } from '@/hooks/use-translation';

/** 전출·면제 학생의 평가 기준 (전출 시기별, 전출 및 면제 안내 2026) */
const EVAL_ROWS: { label: string; cells: string[] }[] = [
  { label: '수행평가', cells: ['○', '○', '○', '○'] },
  { label: '학기말 종합의견', cells: ['×', '○', '× (1학기 교과의견 반영)', '○'] },
  { label: '행동특성 및 종합의견', cells: ['×', '○', '× (1학기 종합의견 반영)', '○'] },
];
const EVAL_COLS = ['3.1.~중간통지 전', '중간통지 후~8.31.', '9.1.~중간통지 전', '중간통지 후~2.28.'];

/** 체크리스트 팝업 하단의 접이식 평가 기준표 */
export function TransferEvalGuide() {
  const { t } = useTranslation();
  return (
    <details className="group rounded-xl border border-slate-200 bg-white">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between px-3 text-xs font-bold text-slate-700">
        {t('c.teacher.homeroom.transfer.TransferEvalGuide.10')}
        <ChevronDown className="w-4 h-4 text-slate-500 transition-transform group-open:rotate-180" />
      </summary>
      <div className="overflow-x-auto px-3 pb-3">
        <table className="w-full min-w-[480px] border-collapse text-[11px]">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-slate-300 px-1.5 py-1 text-left">{t('c.document_form.181')}</th>
              {EVAL_COLS.map((c) => (
                <th key={c} className="border border-slate-300 px-1.5 py-1 whitespace-nowrap">{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {EVAL_ROWS.map((r) => (
              <tr key={r.label}>
                <td className="border border-slate-300 px-1.5 py-1 font-semibold whitespace-nowrap">{r.label}</td>
                {r.cells.map((c, i) => (
                  <td key={i} className="border border-slate-300 px-1.5 py-1 text-center break-keep">{c}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-1.5 text-[11px] text-slate-500 break-keep">{t('c.teacher.homeroom.transfer.TransferEvalGuide.11')}</p>
      </div>
    </details>
  );
}
