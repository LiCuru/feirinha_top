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

// ─────────────────────────────────────────────────────────────────────────────
// comprimirParaUpload — o compressor que os uploads de foto usam antes do
// POST /imagens (2026-09-06: veio de MinhasPlantas.vue para ser compartilhado
// com Mercado e demais telas). Diferente de compressImage acima, mira 3 MB —
// economia de dados: o servidor aceita 10 MB e guarda a foto normalizada
// (1600 px, JPEG 80). Imagem abaixo de 3 MB passa intacta; acima (foto de
// celular) reduz o lado maior a 2048 px e baixa a qualidade JPEG até caber;
// HEIC/HEIF (iPhone) sempre transcodifica, porque o servidor não aceita.
// Decodifica já reduzido (createImageBitmap com resize) para não estourar a
// memória do Chrome no Android com fotos grandes.
// ─────────────────────────────────────────────────────────────────────────────
export async function comprimirParaUpload(file: File): Promise<File> {
  const MAX_BYTES = 3 * 1024 * 1024
  // HEIC/HEIF (common on iPhones) the server can't accept, so always transcode
  // those even when they're small; web-friendly images under the cap pass as-is.
  const isHeic = /heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name)
  if (file.size <= MAX_BYTES && !isHeic) return file

  // Downscale so the longest side fits a phone/desktop screen. We decode the
  // image *already scaled down* (see decodeScaled) so the full-resolution bitmap
  // is never held in memory — that full decode is what crashes the renderer on
  // Chrome for Android with big phone photos.
  const MAX_DIM = 2048
  const bitmap = await decodeScaled(file, MAX_DIM)

  const canvas = document.createElement('canvas')
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  const ctx = canvas.getContext('2d')
  if (!ctx) { bitmap.close(); throw new Error('Falha ao comprimir imagem') }
  ctx.drawImage(bitmap, 0, 0)
  bitmap.close()

  // Reduce quality until under the size cap (or we hit the floor).
  let quality = 0.85
  for (;;) {
    const blob = await encodeCanvas(canvas, quality)
    if (blob && (blob.size <= MAX_BYTES || quality <= 0.3)) {
      return new File([blob], file.name.replace(/\.[^.]+$/, '.jpg'), { type: 'image/jpeg' })
    }
    if (quality <= 0.3) throw new Error('Falha ao comprimir imagem')
    quality = Math.max(0.3, quality - 0.15)
  }
}

/**
 * Decode an image file into a bitmap whose longest side is at most `maxDim`,
 * asking the browser to scale *during* decode so the full-resolution image is
 * never materialised (which OOM-crashes the renderer on Chrome for Android).
 *
 * A cheap tiny probe first establishes orientation (so we can cap the correct
 * axis), then the real scaled decode runs. Both are wrapped in timeouts so a
 * stalled decode surfaces an error instead of hanging the upload forever.
 */
async function decodeScaled(file: File, maxDim: number): Promise<ImageBitmap> {
  if (typeof createImageBitmap !== 'function') throw new Error('Navegador sem suporte a createImageBitmap')

  const probe = await withTimeout(
    createImageBitmap(file, { resizeWidth: 64, resizeQuality: 'low' }),
    5000, 'probe',
  )
  const landscape = probe.width >= probe.height
  probe.close()

  const opts: ImageBitmapOptions = landscape
    ? { resizeWidth: maxDim, resizeQuality: 'high' }
    : { resizeHeight: maxDim, resizeQuality: 'high' }
  return withTimeout(createImageBitmap(file, opts), 10000, 'decode')
}

function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error(`tempo esgotado (${label})`)), ms)),
  ])
}

/**
 * Encode a canvas to a JPEG Blob. `canvas.toBlob` can return null — or, on some
 * Chrome/Android builds, *never invoke its callback at all* for large canvases,
 * which silently stalls the whole upload. So we race it against a watchdog and
 * fall back to the synchronous `toDataURL` path, which is reliable everywhere.
 */
function encodeCanvas(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    let settled = false
    const finish = (b: Blob | null) => { if (!settled) { settled = true; resolve(b) } }
    const fallback = () => finish(dataUrlToBlob(canvas.toDataURL('image/jpeg', quality)))
    const timer = setTimeout(fallback, 2500)
    try {
      canvas.toBlob((b) => {
        clearTimeout(timer)
        if (b) finish(b)
        else fallback()
      }, 'image/jpeg', quality)
    } catch {
      clearTimeout(timer)
      fallback()
    }
  })
}

function dataUrlToBlob(dataUrl: string): Blob | null {
  try {
    const [head = '', b64 = ''] = dataUrl.split(',')
    const mime = /:(.*?);/.exec(head)?.[1] ?? 'image/jpeg'
    const bin = atob(b64)
    const arr = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i)
    return new Blob([arr], { type: mime })
  } catch { return null }
}

