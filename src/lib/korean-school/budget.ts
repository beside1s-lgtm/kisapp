import JSZip from 'jszip';
import { buildInspectionPages, INSPECTION_SHEET_CSS, inspectionPrintInputFromDoc } from '@/lib/inspection/inspectionPrint';
import { getDocumentById } from '@/lib/services/documentService';
import type { ApprovalDoc } from '@/lib/types';
import type { KoreanSchoolBudget, KoreanSchoolClass } from '@/lib/types/koreanSchool';

/** 한글학교 학급 예산 규칙 · 증빙 일괄 내려받기 */

export type KsBudgetStatus = 'none' | 'allocated' | 'requested' | 'partial' | 'submitted' | 'confirmed';

export const KS_BUDGET_STATUS_LABELS: Record<KsBudgetStatus, string> = {
  none: '미할당',
  allocated: '할당',
  requested: '제출 요청',
  partial: '일부 제출',
  submitted: '제출 완료',
  confirmed: '확인 완료',
};

export const KS_BUDGET_STATUS_STYLES: Record<KsBudgetStatus, string> = {
  none: 'bg-slate-100 text-slate-700 border-slate-300',
  allocated: 'bg-sky-50 text-sky-800 border-sky-300',
  requested: 'bg-amber-100 text-amber-900 border-amber-300',
  partial: 'bg-orange-50 text-orange-800 border-orange-300',
  submitted: 'bg-blue-50 text-blue-800 border-blue-300',
  confirmed: 'bg-emerald-100 text-emerald-800 border-emerald-300',
};

export const hasReceipt = (b: KoreanSchoolBudget | null | undefined) => !!b?.receipts.length;
export const hasInspection = (b: KoreanSchoolBudget | null | undefined) => !!(b?.inspections.length || b?.inspectionDocs.length);
export const budgetFileCount = (b: KoreanSchoolBudget | null | undefined) =>
  (b?.receipts.length || 0) + (b?.inspections.length || 0) + (b?.inspectionDocs.length || 0);

export function getBudgetStatus(b: KoreanSchoolBudget | null | undefined): KsBudgetStatus {
  if (!b) return 'none';
  if (b.confirmedAt) return 'confirmed';
  if (hasReceipt(b) && hasInspection(b)) return 'submitted';
  if (budgetFileCount(b)) return 'partial';
  if (b.requestedAt) return 'requested';
  return b.amount > 0 ? 'allocated' : 'none';
}

const safeName = (s: string) => s.replace(/[\\/:*?"<>|]/g, '_').trim() || '파일';

function uniqueName(used: Set<string>, name: string): string {
  let out = safeName(name);
  const dot = out.lastIndexOf('.');
  const base = dot > 0 ? out.slice(0, dot) : out;
  const ext = dot > 0 ? out.slice(dot) : '';
  let n = 2;
  while (used.has(out)) out = `${base} (${n++})${ext}`;
  used.add(out);
  return out;
}

const esc = (v: unknown) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** 전자 검수조서 → 인쇄 버튼이 든 HTML 파일 (A4 출력·PDF 저장) */
function inspectionDocHtml(docData: ApprovalDoc): string | null {
  const input = inspectionPrintInputFromDoc(docData);
  if (!input) return null;
  const pages = buildInspectionPages(input);
  return `<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8" /><title>${esc(docData.title)}</title>
<style>
@page { size: A4 portrait; margin: 0; }
html, body { margin: 0; padding: 0; background: #f1f5f9; }
${INSPECTION_SHEET_CSS}
.insp-sheet { margin: 0 auto 8mm; background: #fff; page-break-after: always; break-after: page; }
.insp-sheet:last-child { page-break-after: auto; break-after: auto; }
.bar { position: sticky; top: 0; padding: 10px; text-align: center; background: #2471b2; }
.bar button { font-size: 15px; font-weight: 700; padding: 8px 18px; border: 0; border-radius: 8px; background: #fff; color: #2471b2; cursor: pointer; }
table, tr, td, th { page-break-inside: avoid !important; }
@media print { html, body { background: #fff; } .bar { display: none; } .insp-sheet { margin: 0 auto; } }
</style></head>
<body><div class="bar"><button onclick="window.print()">PDF 다운로드 / 인쇄하기</button></div>
${pages.join('\n')}
</body></html>`;
}

export interface BudgetZipResult {
  blob: Blob;
  fileCount: number;
  failed: string[];
}

/** 선택한 학급의 영수증·검수조서(파일 + 전자 검수조서)를 학급별 폴더로 묶어 zip */
export async function buildBudgetEvidenceZip(
  items: { cls: KoreanSchoolClass; budget: KoreanSchoolBudget }[],
  onProgress?: (done: number, total: number) => void,
): Promise<BudgetZipResult> {
  const zip = new JSZip();
  const failed: string[] = [];
  let fileCount = 0;
  const total = items.reduce((s, it) => s + budgetFileCount(it.budget), 0);
  let done = 0;
  const tick = () => onProgress?.(++done, total);

  for (const { cls, budget } of items) {
    const folder = zip.folder(safeName(cls.name))!;
    const used = new Set<string>();
    const groups: [string, typeof budget.receipts][] = [['영수증', budget.receipts], ['검수조서', budget.inspections]];
    for (const [label, files] of groups) {
      for (const f of files) {
        try {
          const res = await fetch(f.url);
          if (!res.ok) throw new Error(String(res.status));
          folder.file(uniqueName(used, `${label}_${f.name}`), await res.blob());
          fileCount++;
        } catch {
          failed.push(`${cls.name} ${label} ${f.name}\n  ${f.url}`);
        }
        tick();
      }
    }
    for (const link of budget.inspectionDocs) {
      try {
        const docData = (await getDocumentById(link.docId)) as ApprovalDoc | null;
        const html = docData ? inspectionDocHtml(docData) : null;
        if (!html) throw new Error('not found');
        folder.file(uniqueName(used, `검수조서(전자)_${link.title}.html`), html);
        fileCount++;
      } catch {
        failed.push(`${cls.name} 전자 검수조서 ${link.title}\n  /documents/${link.docId}`);
      }
      tick();
    }
  }
  if (failed.length) {
    zip.file('_내려받지_못한_파일.txt', `아래 파일은 묶지 못했습니다. 링크로 직접 열어 주세요.\n\n${failed.join('\n\n')}\n`);
  }
  const blob = await zip.generateAsync({ type: 'blob' });
  return { blob, fileCount, failed };
}

export function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName(fileName);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const budgetZipName = (termLabel: string) => `한글학교_예산증빙_${termLabel.replace(/\s+/g, '')}.zip`;
