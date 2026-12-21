/**
 * 검수조서 영수증 자동 작성 — 브라우저 안에서 Tesseract.js로 영수증 사진 글자 읽기
 * - 사진은 서버로 보내지 않는다. 언어 데이터(베트남어·한국어·영어)는 처음 한 번 내려받아 브라우저에 저장된다.
 * - 클라이언트 전용: 컴포넌트에서 동적으로 불러 쓴다.
 */

export type OcrProgress = { fileIndex: number; fileCount: number; status: string; progress: number };

const LANGS = ['vie', 'kor', 'eng'];

/**
 * 회색조 + 명암 펴기. 확대는 작은 사진(긴 변 1000px 미만)만 하고, 아주 큰 사진만 줄인다.
 * (실제 사진 시험: 2000px로 키우거나 흑백 이진화하면 오히려 세금계산서 인식이 크게 나빠졌다)
 */
async function preprocess(file: File): Promise<Blob | File> {
  try {
    const bitmap = await createImageBitmap(file);
    const long = Math.max(bitmap.width, bitmap.height);
    const scale = long < 1000 ? 1600 / long : long > 3000 ? 3000 / long : 1;
    const w = Math.round(bitmap.width * scale);
    const h = Math.round(bitmap.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, w, h);
    bitmap.close?.();
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    const gray = new Uint8ClampedArray(d.length / 4);
    const hist = new Uint32Array(256);
    // 회색 변환은 sRGB를 선형으로 풀어 Rec.709 휘도로 합친 뒤 다시 감마를 입힌다 (sharp grayscale과 같은 방식).
    // 단순 0.299/0.587/0.114 가중치는 빨간 볼펜 밑줄을 진한 회색으로 만들어 세금계산서 인식을 망쳤다(실측 신뢰도 78 → 65).
    const lin = new Float32Array(256);
    for (let v = 0; v < 256; v++) {
      const c = v / 255;
      lin[v] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }
    for (let i = 0, j = 0; i < d.length; i += 4, j++) {
      const y = 0.2126 * lin[d[i]] + 0.7152 * lin[d[i + 1]] + 0.0722 * lin[d[i + 2]];
      const g = Math.min(255, Math.max(0, Math.round(255 * (y <= 0.0031308 ? 12.92 * y : 1.055 * y ** (1 / 2.4) - 0.055))));
      gray[j] = g;
      hist[g]++;
    }
    // 하위·상위 1%를 잘라 명암 범위를 0~255로 편다 (sharp normalize와 같은 방식)
    const cut = gray.length * 0.01;
    let lo = 0;
    let hi = 255;
    for (let acc = 0; lo < 255 && (acc += hist[lo]) < cut; lo++);
    for (let acc = 0; hi > 0 && (acc += hist[hi]) < cut; hi--);
    const range = Math.max(1, hi - lo);
    for (let i = 0, j = 0; i < d.length; i += 4, j++) {
      const v = ((gray[j] - lo) * 255) / range;
      d[i] = d[i + 1] = d[i + 2] = v;
    }
    ctx.putImageData(img, 0, 0);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
    return blob || file;
  } catch {
    return file;
  }
}

export interface OcrResult {
  text: string;
  ok: boolean;
  error?: string;
}

/**
 * 여러 장을 차례로 읽는다. 한 장이 실패해도 나머지는 계속 읽는다.
 * 엔진 하나로 연속해서 읽으면 앞 사진의 영향으로 뒤 사진 인식이 나빠져(실측: 신뢰도 83 → 63) 사진마다 새로 띄운다.
 * 언어 데이터는 처음 한 번만 내려받고 브라우저에 저장돼 두 번째부터는 빠르다.
 */
export async function recognizeReceipts(files: File[], onProgress?: (p: OcrProgress) => void): Promise<OcrResult[]> {
  const { createWorker } = await import('tesseract.js');
  const results: OcrResult[] = [];
  for (let i = 0; i < files.length; i++) {
    let worker: Awaited<ReturnType<typeof createWorker>> | null = null;
    try {
      worker = await createWorker(LANGS, 1, {
        logger: (m: { status: string; progress: number }) =>
          onProgress?.({ fileIndex: i, fileCount: files.length, status: m.status, progress: m.progress }),
      });
      const image = await preprocess(files[i]);
      const { data } = await worker.recognize(image);
      const text = (data.text || '').trim();
      results.push({ text, ok: text.length > 0, error: text ? undefined : '글자를 찾지 못했습니다.' });
    } catch (e) {
      if (i === 0 && !worker) throw e; // 엔진 자체를 못 불러오면 위에서 '직접 입력 필요'로 처리
      results.push({ text: '', ok: false, error: e instanceof Error ? e.message : '인식 실패' });
    } finally {
      await worker?.terminate().catch(() => undefined);
    }
  }
  return results;
}

/** 같은 파일을 두 번 올렸는지 확인용 */
export async function fileHash(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
