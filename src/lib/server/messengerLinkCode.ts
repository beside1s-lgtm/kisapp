import { createHash, randomInt } from 'crypto';

/**
 * KIS 메신저 휴대폰 연결 코드 (PC에서 받아 휴대폰에 입력하는 8자리, 5분·1회용).
 * 저장: messenger_link_codes/{sha256(코드)} { email, expiresAt } — 서버 전용(Firestore 규칙에 없음),
 * 코드 원문은 저장하지 않는다.
 */
export const LINK_CODES = 'messenger_link_codes';
export const LINK_CODE_TTL_MS = 5 * 60 * 1000;
// 헷갈리는 0/O, 1/I/L 은 뺐다
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function newLinkCode(): string {
  let s = '';
  for (let i = 0; i < 8; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return s;
}
export const normalizeLinkCode = (raw: unknown) => String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
export const isLinkCode = (code: string) => code.length === 8 && [...code].every((c) => ALPHABET.includes(c));
export const hashLinkCode = (code: string) => createHash('sha256').update(`kis-messenger-link:${code}`).digest('hex');
export const formatLinkCode = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`;
