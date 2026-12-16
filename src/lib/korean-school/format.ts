import { KS_WEEKDAY_LABELS } from './constants';
import { parseYmd } from './rules';

/** ISO 시각 → <input type="datetime-local"> 값 (기기 현지 시각) */
export function isoToLocalInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** <input type="datetime-local"> 값 → ISO 시각 */
export function localInputToIso(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** ISO 시각 → 'YYYY-MM-DD HH:mm' (현지 시각) */
export function formatDateTime(iso: string | null | undefined): string {
  return isoToLocalInput(iso).replace('T', ' ');
}

/** 'YYYY-MM-DD' → 'M월 D일(요일)' */
export function formatYmdKo(value: string | null | undefined): string {
  const d = parseYmd(value);
  if (!d) return value || '';
  return `${d.getMonth() + 1}월 ${d.getDate()}일(${KS_WEEKDAY_LABELS[d.getDay()]})`;
}

/** 'YYYY-MM-DD' → 'M/D' */
export function formatYmdShort(value: string): string {
  const d = parseYmd(value);
  return d ? `${d.getMonth() + 1}/${d.getDate()}` : value;
}

export function todayYmd(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
