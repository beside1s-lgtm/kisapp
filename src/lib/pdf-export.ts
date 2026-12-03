import { toPng } from 'html-to-image';
import jsPDF from 'jspdf';

function loadImageDimensions(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth || 1, height: img.naturalHeight || 1 });
    img.onerror = (err) => reject(err);
    img.src = dataUrl;
  });
}

async function captureElementAsPng(el: HTMLElement): Promise<{ dataUrl: string; width: number; height: number }> {
  const prevBoxShadow = el.style.boxShadow;
  const prevBorder = el.style.border;
  const prevMargin = el.style.margin;

  try {
    el.style.boxShadow = 'none';
    el.style.border = 'none';
    el.style.margin = '0 auto';

    const dataUrl = await toPng(el, {
      pixelRatio: 2.5,
      cacheBust: true,
      backgroundColor: '#ffffff',
    });
    const dims = await loadImageDimensions(dataUrl);
    return { dataUrl, ...dims };
  } finally {
    el.style.boxShadow = prevBoxShadow;
    el.style.border = prevBorder;
    el.style.margin = prevMargin;
  }
}

/**
 * 화면에 렌더링된 DOM 요소(페이지별)를 html-to-image(toPng)로 화면 1:1 그대로 캡처하여
 * 정확히 210mm x 297mm (A4) 규격의 PDF 파일로 생성 및 다운로드합니다.
 */
export async function exportA4PagesToPdf(
  pageElements: HTMLElement[],
  fileName: string = '문서.pdf',
  onProgress?: (msg: string) => void
): Promise<void> {
  if (!pageElements || pageElements.length === 0) {
    throw new Error('PDF로 변환할 페이지 요소를 찾을 수 없습니다.');
  }

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  for (let i = 0; i < pageElements.length; i++) {
    const el = pageElements[i];
    if (onProgress) onProgress(`[${i + 1}/${pageElements.length}] 문서 렌더링 중...`);

    const { dataUrl, width, height } = await captureElementAsPng(el);

    if (i > 0) {
      pdf.addPage('a4', 'portrait');
    }

    const imgWidth = 210;
    const imgHeight = (height * imgWidth) / width;
    pdf.addImage(dataUrl, 'PNG', 0, 0, imgWidth, Math.min(imgHeight, 297), undefined, 'FAST');
  }

  if (onProgress) onProgress('PDF 다운로드 완료!');
  pdf.save(fileName);
}

/**
 * 화면에 렌더링된 DOM 요소(페이지별)를 캡처하여 정확히 A4 규격의 PDF Blob 객체로 반환합니다.
 * orientation 옵션으로 세로(portrait) 또는 가로(landscape)를 완벽 지원합니다.
 * Google Drive 업로드 및 백엔드 전송에 사용됩니다.
 */
export async function generateA4PdfBlob(
  pageElements: HTMLElement[],
  optionsOrProgress?:
    | ((msg: string) => void)
    | {
        orientation?: 'portrait' | 'landscape';
        onProgress?: (msg: string) => void;
      }
): Promise<Blob> {
  if (!pageElements || pageElements.length === 0) {
    throw new Error('PDF로 변환할 페이지 요소를 찾을 수 없습니다.');
  }

  const isLandscape =
    typeof optionsOrProgress === 'object' && optionsOrProgress?.orientation === 'landscape';
  const onProgress =
    typeof optionsOrProgress === 'function'
      ? optionsOrProgress
      : optionsOrProgress?.onProgress;

  const pdf = new jsPDF({
    orientation: isLandscape ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const targetWidth = isLandscape ? 297 : 210;
  const maxHeight = isLandscape ? 210 : 297;

  for (let i = 0; i < pageElements.length; i++) {
    const el = pageElements[i];
    if (onProgress) onProgress(`[${i + 1}/${pageElements.length}] 페이지 렌더링 중...`);

    const { dataUrl, width, height } = await captureElementAsPng(el);

    if (i > 0) {
      pdf.addPage('a4', isLandscape ? 'landscape' : 'portrait');
    }

    const imgHeight = (height * targetWidth) / width;
    pdf.addImage(dataUrl, 'PNG', 0, 0, targetWidth, Math.min(imgHeight, maxHeight), undefined, 'FAST');
  }

  if (onProgress) onProgress('PDF 변환 완료');
  return pdf.output('blob');
}
