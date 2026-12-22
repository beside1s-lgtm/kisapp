import jsQR from 'jsqr';

/** 사진 파일에서 QR 내용을 읽는다 (못 찾으면 null). 사진 크기에 따라 인식이 달라 몇 가지 크기로 시도한다. */
export async function readQrImage(file: File): Promise<string | null> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode().catch(() => {
      throw new Error('사진을 열 수 없습니다. JPG나 PNG 파일로 올려 주세요.');
    });
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    const longest = Math.max(img.naturalWidth, img.naturalHeight);
    const sizes = [1200, 800, 1800, 500].map((s) => Math.min(s, longest));
    for (const size of Array.from(new Set(sizes))) {
      const k = size / longest;
      canvas.width = Math.max(1, Math.round(img.naturalWidth * k));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * k));
      // 투명 배경 PNG는 검게 읽히므로 흰 바탕을 먼저 깐다
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const found = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
      if (found?.data) return found.data;
    }
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}
