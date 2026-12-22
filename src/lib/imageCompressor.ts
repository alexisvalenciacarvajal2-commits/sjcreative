/**
 * Global Anti-OOM Image Compressor for Mobile & Desktop
 * Uses URL.createObjectURL + offscreen <canvas> + immediate URL.revokeObjectURL
 * and zeroing canvas dimensions to avoid heap spikes on 12MP–48MP mobile camera photos.
 */

const MAX_BASE64_BYTES = 140 * 1024; // ~140 KB por imagen (escudo contra límite 1 MiB en Firestore)

export async function compressImageFile(
  file: File,
  maxWidth = 800,
  quality = 0.60,
  mimeType: 'image/jpeg' | 'image/png' = 'image/jpeg'
): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.decoding = 'async';
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada.'));
      el.src = objectUrl;
    });

    const natW = img.naturalWidth || img.width || 1;
    const natH = img.naturalHeight || img.height || 1;
    const scale = Math.min(1, maxWidth / Math.max(natW, natH));
    const w = Math.max(1, Math.round(natW * scale));
    const h = Math.max(1, Math.round(natH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Contexto 2D no disponible.');

    // Fill white background before JPEG export so transparent PNGs never turn black
    if (mimeType === 'image/jpeg') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, w, h);

    let dataUrl: string;
    if (mimeType === 'image/png') {
      dataUrl = canvas.toDataURL('image/png');
    } else {
      let q = Math.max(0.32, Math.min(0.95, quality));
      dataUrl = canvas.toDataURL('image/jpeg', q);
      while (dataUrl.length > MAX_BASE64_BYTES && q > 0.32) {
        q = Number(Math.max(0.32, q - 0.08).toFixed(2));
        dataUrl = canvas.toDataURL('image/jpeg', q);
        if (q <= 0.32) break;
      }
    }

    // Explicitly free GPU/bitmap backing store immediately (crucial for iOS Safari / Android Chrome)
    canvas.width = 0;
    canvas.height = 0;

    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Downscales a user photo to at most `maxWidth` px (default 800px) before SVG vectorization,
 * preserving alpha transparency when the source file is PNG/WebP so border flood-fill works cleanly.
 */
export async function loadDownscaledImageForVector(
  file: File,
  maxWidth = 800,
  quality = 0.65
): Promise<{ imageEl: HTMLImageElement; thumbUrl: string }> {
  const preserveAlpha =
    file.type === 'image/png' ||
    file.type === 'image/webp' ||
    /\.(png|webp)$/i.test(file.name || '');

  const dataUrl = await compressImageFile(
    file,
    maxWidth,
    quality,
    preserveAlpha ? 'image/png' : 'image/jpeg'
  );

  const imageEl = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.decoding = 'async';
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Error decodificando la imagen optimizada.'));
    el.src = dataUrl;
  });

  return { imageEl, thumbUrl: dataUrl };
}

export const MAX_ORDER_PHOTOS = 3;
export const MAX_FIRESTORE_PAYLOAD_BYTES = 750 * 1024; // 750 KB margen seguro bajo el límite estricto de 1 MiB de Firestore

export function estimateJsonBytes(payload: unknown): number {
  try {
    const serialized = JSON.stringify(payload);
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(serialized).length;
    }
    return serialized.length * 2;
  } catch {
    return 0;
  }
}

export function assertFirestorePayloadUnderLimit(
  payload: unknown,
  label = 'el documento'
): { ok: true; bytes: number } | { ok: false; bytes: number; message: string } {
  const bytes = estimateJsonBytes(payload);
  if (bytes > MAX_FIRESTORE_PAYLOAD_BYTES) {
    const kb = Math.round(bytes / 1024);
    return {
      ok: false,
      bytes,
      message: `Límite de peso excedido (${kb} KB / máx. 750 KB) en ${label}. Reduce el número de imágenes adjuntas (máx. ${MAX_ORDER_PHOTOS} fotos) o usa imágenes más livianas.`,
    };
  }
  return { ok: true, bytes };
}

