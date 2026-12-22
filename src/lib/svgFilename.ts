/**
 * Standardized 1:1 LightBurn / Ruijie 1390 .SVG filename generator.
 * Format: FOLIO_Material_AnchoXAlto.svg (e.g. PED-042_MDF-3mm_20x15cm.svg)
 */

function slugifyToken(raw: string, maxLen = 28): string {
  const cleaned = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9.-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '');
  return cleaned.slice(0, maxLen);
}

export function buildSafeLaserSvgFilename(params: {
  folio?: string;
  material?: string;
  widthCm?: number;
  heightCm?: number;
  widthMm?: number;
  heightMm?: number;
  fallbackName?: string;
}): string {
  const folioSlug = slugifyToken(params.folio || 'DISENO', 20) || 'DISENO';
  const materialSlug = slugifyToken(params.material || 'Laser', 28) || 'Laser';

  const wCm =
    typeof params.widthCm === 'number' && Number.isFinite(params.widthCm) && params.widthCm > 0
      ? params.widthCm
      : typeof params.widthMm === 'number' && Number.isFinite(params.widthMm) && params.widthMm > 0
        ? params.widthMm / 10
        : 0;

  const hCm =
    typeof params.heightCm === 'number' && Number.isFinite(params.heightCm) && params.heightCm > 0
      ? params.heightCm
      : typeof params.heightMm === 'number' && Number.isFinite(params.heightMm) && params.heightMm > 0
        ? params.heightMm / 10
        : 0;

  const fmtDim = (v: number) => {
    const rounded = Math.round(v * 10) / 10;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  };

  if (wCm > 0 && hCm > 0) {
    return `${folioSlug}_${materialSlug}_${fmtDim(wCm)}x${fmtDim(hCm)}cm.svg`;
  }

  if (params.fallbackName) {
    const base = slugifyToken(params.fallbackName.replace(/\.svg$/i, ''), 48);
    if (base) return `${base}.svg`;
  }

  return `${folioSlug}_${materialSlug}.svg`;
}
