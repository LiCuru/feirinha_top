// Client-side image compression utility
// Provides compressImage(file, options) returning a Promise<Blob>
// - Respects target max width/height while preserving aspect ratio
// - Supports JPEG/WebP output with configurable quality
// - Falls back gracefully if browser lacks canvas or toBlob support

export interface CompressOptions {
  maxWidth?: number;          // default 1280
  maxHeight?: number;         // default 1280
  quality?: number;           // 0..1 (default 0.8)
  mimeType?: string;          // 'image/jpeg' | 'image/webp' (default based on original)
  convertToJPEG?: boolean;    // force JPEG output
  minBytesSavings?: number;   // only use compressed if saves at least N bytes (default 1024)
  debug?: boolean;            // log timing & sizes
}

export async function compressImage(file: File, options: CompressOptions = {}): Promise<Blob> {
  const {
    maxWidth = 1280,
    maxHeight = 1280,
    quality = 0.8,
    mimeType,
    convertToJPEG = false,
    minBytesSavings = 1024,
    debug = false
  } = options;

  if (!file.type.startsWith('image/')) {
    throw new Error('Arquivo não é uma imagem');
  }

  // Return early for very small images (< 40KB) to avoid needless recompression
  if (file.size < 40 * 1024) {
    if (debug) console.log('[compressImage] Skipping small image:', file.size);
    return file;
  }

  const targetMime = convertToJPEG ? 'image/jpeg' : (mimeType || (file.type === 'image/png' ? 'image/jpeg' : file.type));

  const arrayBuffer = await file.arrayBuffer();
  const blobUrl = URL.createObjectURL(new Blob([arrayBuffer]));
  try {
    const img = await loadImage(blobUrl);
    const { drawWidth, drawHeight } = determineSize(img, maxWidth, maxHeight);

    if (debug) console.log('[compressImage] Original dimensions:', img.width, img.height, '->', drawWidth, drawHeight);

    // If no resizing needed and output format same and no forced JPEG -> skip
    if (img.width === drawWidth && img.height === drawHeight && targetMime === file.type && !convertToJPEG) {
      if (debug) console.log('[compressImage] No resize/format change needed, skipping');
      return file;
    }

    const canvas = document.createElement('canvas');
    canvas.width = drawWidth;
    canvas.height = drawHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas não suportado');

    ctx.drawImage(img, 0, 0, drawWidth, drawHeight);

    const compressedBlob: Blob = await canvasToBlob(canvas, targetMime, quality);

    if (debug) console.log('[compressImage] Original size:', file.size, 'Compressed size:', compressedBlob.size);

    // If compression did not save enough bytes, return original
    if (file.size - compressedBlob.size < minBytesSavings) {
      if (debug) console.log('[compressImage] Savings too small; using original');
      return file;
    }

    return compressedBlob;
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Falha ao carregar imagem'));
    img.src = src;
  });
}

function determineSize(img: HTMLImageElement, maxWidth: number, maxHeight: number): { drawWidth: number; drawHeight: number } {
  let { width, height } = img;
  if (width <= maxWidth && height <= maxHeight) {
    return { drawWidth: width, drawHeight: height };
  }
  const aspect = width / height;
  if (width > height) {
    width = maxWidth;
    height = Math.round(width / aspect);
  } else {
    height = maxHeight;
    width = Math.round(height * aspect);
  }
  return { drawWidth: width, drawHeight: height };
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    if (canvas.toBlob) {
      canvas.toBlob((blob) => {
        if (!blob) return reject(new Error('Falha ao gerar blob'));
        resolve(blob);
      }, mime, quality);
    } else {
      try {
  const dataUrl = canvas.toDataURL(mime, quality);
  const parts = dataUrl.split(',');
  if (parts.length < 2) throw new Error('Data URL inválida');
  const payload = parts[1] ?? '';
  if (!payload) throw new Error('Data URL sem payload');
  const byteString = atob(payload);
        const ab = new ArrayBuffer(byteString.length);
        const ia = new Uint8Array(ab);
        for (let i = 0; i < byteString.length; i++) ia[i] = byteString.charCodeAt(i);
        resolve(new Blob([ab], { type: mime }));
      } catch (e) {
        reject(e);
      }
    }
  });
}
