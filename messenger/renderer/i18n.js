// KIS 메신저 화면 언어 (한국어 / English / Tiếng Việt)
//   · 화면의 글자(버튼·제목·안내·빈 목록·확인창)를 사전으로 바꾼다. 원래 한국어는 기억해 두었다가 한국어로 돌아가면 되살린다.
//   · 대화·쪽지 내용, 사람·부서·대화방 이름 같은 데이터는 바꾸지 않는다 (사전에 통째로 맞는 글자만, 내용 영역은 제외).
//   · 설정 → 언어에서 고른다. 이 기기(PC/휴대폰)에만 저장된다.
import { DICT, RULES } from './i18n-dict.js';

const KEY = 'kis_msgr_lang';
export const LANGS = [
  ['ko', '한국어'],
  ['en', 'English'],
  ['vi', 'Tiếng Việt'],
];
export const getLang = () => {
  try { const v = localStorage.getItem(KEY); return v === 'en' || v === 'vi' ? v : 'ko'; } catch { return 'ko'; }
};

// 내용 영역 (사람이 쓴 글·이름) — 번역하지 않는다
const SKIP = '.avatar, .bubble, .detail-body, .item .sub, .person .name, .room-title, #meName, .chip, .attach-name, [data-noi18n], script, style, textarea, input, select option[data-noi18n]';
const ATTRS = ['placeholder', 'title', 'aria-label'];
const HANGUL = /[가-힣]/;

let lang = getLang();
let map = null; // ko → 번역
let frags = []; // 긴 것부터 (부분 치환용)
function build() {
  const i = lang === 'en' ? 1 : 2;
  map = new Map();
  for (const row of DICT) if (row[i]) map.set(row[0], row[i]);
  frags = [...map.keys()].filter((k) => k.length >= 2).sort((a, b) => b.length - a.length);
}

/** 한국어 문구를 현재 언어로. 통째로 번역할 수 없으면(데이터가 섞임) 원문 그대로 */
export function tr(s) {
  if (lang === 'ko' || s == null) return s;
  const str = String(s);
  if (!HANGUL.test(str)) return str;
  if (!map) build();
  const lead = str.match(/^\s*/)[0], tail = str.match(/\s*$/)[0];
  const core = str.trim();
  if (map.has(core)) return lead + map.get(core) + tail;
  const i = lang === 'en' ? 1 : 2;
  for (const r of RULES) {
    const m = core.match(r[0]);
    if (m) return lead + (typeof r[i] === 'function' ? r[i](m) : r[i].replace(/\$(\d)/g, (_, n) => m[n] ?? '')) + tail;
  }
  // 여러 줄 확인창 등: 줄마다 / 사전 조각으로 모두 바꿀 수 있을 때만
  if (core.includes('\n')) {
    const lines = core.split('\n').map((l) => (l.trim() ? tr(l) : l));
    return lines.some((l) => HANGUL.test(l)) ? str : lead + lines.join('\n') + tail;
  }
  let out = core;
  for (const k of frags) if (out.includes(k)) out = out.split(k).join(map.get(k));
  return HANGUL.test(out) ? str : lead + out + tail;
}

const origText = new WeakMap();
function doText(node) {
  if (!node.parentElement || node.parentElement.closest(SKIP)) return;
  let orig = origText.get(node);
  // 화면 코드가 글자를 새로 넣었으면 그것이 새 원문
  if (orig === undefined || (node.nodeValue !== orig.out)) orig = { src: node.nodeValue, out: null };
  const out = tr(orig.src);
  orig.out = out;
  origText.set(node, orig);
  if (node.nodeValue !== out) node.nodeValue = out;
}
function doAttrs(el) {
  if (el.closest(SKIP.replace(', textarea, input', '')) && !el.matches('input, textarea')) return;
  for (const a of ATTRS) {
    if (!el.hasAttribute(a)) continue;
    const cur = el.getAttribute(a);
    const keep = `data-ko-${a}`;
    let src = el.getAttribute(keep);
    if (src == null || cur !== el.getAttribute(`data-tr-${a}`)) src = cur;
    const out = tr(src);
    el.setAttribute(keep, src);
    el.setAttribute(`data-tr-${a}`, out);
    if (cur !== out) el.setAttribute(a, out);
  }
}
function walk(root) {
  if (!root) return;
  if (root.nodeType === 3) return doText(root);
  if (root.nodeType !== 1) return;
  doAttrs(root);
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let n;
  while ((n = tw.nextNode())) (n.nodeType === 3 ? doText(n) : doAttrs(n));
}

let mo = null;
let busy = false;
function observe() {
  if (mo || !document.body) return;
  mo = new MutationObserver((list) => {
    if (busy) return;
    busy = true;
    try {
      for (const m of list) {
        if (m.type === 'characterData') doText(m.target);
        else if (m.type === 'attributes') doAttrs(m.target);
        else m.addedNodes.forEach(walk);
      }
    } finally { busy = false; }
  });
  mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}

// 확인창·안내창 글자도 바꾼다
let wrapped = false;
function wrapDialogs() {
  if (wrapped) return;
  wrapped = true;
  for (const k of ['alert', 'confirm', 'prompt']) {
    const f = window[k];
    if (typeof f !== 'function') continue;
    window[k] = function (msg, ...rest) { return f.call(this, tr(msg), ...rest); };
  }
}

export function applyLang() {
  document.documentElement.lang = lang;
  if (lang !== 'ko') { wrapDialogs(); observe(); }
  busy = true;
  try { walk(document.body); } finally { busy = false; }
}

export function setLang(v) {
  lang = v === 'en' || v === 'vi' ? v : 'ko';
  try { localStorage.setItem(KEY, lang); } catch {}
  map = null;
  // 한국어로 돌아가면 기억한 원문으로
  if (lang === 'ko') {
    busy = true;
    try {
      const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
      let n;
      while ((n = tw.nextNode())) {
        if (n.nodeType === 3) { const o = origText.get(n); if (o && n.nodeValue === o.out) n.nodeValue = o.src; origText.delete(n); }
        else for (const a of ATTRS) { const k = n.getAttribute(`data-ko-${a}`); if (k != null && n.getAttribute(a) === n.getAttribute(`data-tr-${a}`)) n.setAttribute(a, k); }
      }
    } finally { busy = false; }
    document.documentElement.lang = 'ko';
    return;
  }
  applyLang();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', applyLang, { once: true });
else applyLang();
