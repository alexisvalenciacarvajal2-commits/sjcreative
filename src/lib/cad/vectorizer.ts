import { CadShape, CadVectorMeta, LayerColorHex, Point2D, Polyline2D } from './types';
import { createShape } from './geometry';

export type BwProcessingMode = 'adaptive' | 'global' | 'dither';
export type VectorOutputTarget = 'hybrid' | 'contour_lines' | 'fill_shapes' | 'dither_scan';

export interface VectorizeHDOptions {
  maxResolution?: number; // Mínimo 1600 - 2200 px (default 1800)
  mode?: BwProcessingMode; // 'adaptive' (retratos/dibujos) | 'global' (siluetas) | 'dither' (semitono)
  windowSize?: number; // Ventana local impar: 11 - 51 (default 21)
  contrastC?: number; // Sensibilidad C: 1 - 25 (default 6)
  globalThreshold?: number; // 20 - 235 (default 128)
  invert?: boolean; // Invertir blanco/negro
  flipH?: boolean; // Espejo horizontal
  flipV?: boolean; // Espejo vertical
  minContourPoints?: number; // Filtro despeckle (default 14)
  simplifyEpsilon?: number; // Tolerancia sub-píxel RDP (default 0.25)
  curveSmoothing?: boolean; // true = Curvas Bézier (Q), false = Polígonos (L)
  targetWidthMm?: number; // Ancho de salida en mesa láser mm (default 200)
  originXMm?: number; // Posición inicial X en mesa (default 45)
  originYMm?: number; // Posición inicial Y en mesa (default 45)
  outputTarget?: VectorOutputTarget; // 'hybrid' | 'contour_lines' | 'fill_shapes' | 'dither_scan'
  cutLayerColor?: LayerColorHex;
  fillLayerColor?: LayerColorHex;
  label?: string;
}

export interface VectorizeHDResult {
  svgPathData: string;
  svgString: string;
  widthMm: number;
  heightMm: number;
  contoursCount: number;
  cadShapes: CadShape[];
  previewImageData: ImageData;
  binaryWidth: number;
  binaryHeight: number;
  blackRatioPct: number;
}

export function createSampleBwDataUrl(kind: 'mandala' | 'placa' | 'silueta'): string {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 720;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#000000';
  ctx.fillStyle = '#000000';

  if (kind === 'mandala') {
    const cx = 480;
    const cy = 360;
    for (let r = 55; r <= 300; r += 48) {
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let i = 0; i < 16; i++) {
      const ang = (i * Math.PI * 2) / 16;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(ang);
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.ellipse(165, 0, 95, 28, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  } else if (kind === 'placa') {
    ctx.lineWidth = 14;
    ctx.strokeRect(50, 75, 860, 570);
    ctx.lineWidth = 5;
    ctx.strokeRect(75, 100, 810, 520);
    ctx.beginPath();
    ctx.arc(110, 135, 10, 0, Math.PI * 2);
    ctx.arc(850, 135, 10, 0, Math.PI * 2);
    ctx.arc(110, 585, 10, 0, Math.PI * 2);
    ctx.arc(850, 585, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.font = 'bold 84px sans-serif';
    ctx.fillText('SJ CREATIVE', 480, 320);
    ctx.font = 'bold 36px monospace';
    ctx.fillText('CORTE Y GRABADO LÁSER', 480, 410);
    ctx.fillText('RUIJIE ER-1390', 480, 470);
  } else {
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(240, 110);
    ctx.lineTo(720, 110);
    ctx.lineTo(720, 380);
    ctx.quadraticCurveTo(720, 560, 480, 625);
    ctx.quadraticCurveTo(240, 560, 240, 380);
    ctx.closePath();
    ctx.stroke();
    ctx.font = '900 160px serif';
    ctx.textAlign = 'center';
    ctx.fillText('EA', 480, 405);
    ctx.font = 'bold 32px sans-serif';
    ctx.fillText('EL ARTESANO', 480, 490);
  }
  return canvas.toDataURL('image/png');
}

/**
 * MOTOR DE VECTORIZACIÓN HD PARA CORTE Y GRABADO LÁSER
 * Convierte cualquier imagen (URL, DataURL o HTMLImageElement) en un Path SVG Bézier de alta precisión
 * y en trazos CAD milimétricos editables para la cama láser de 800x800 mm.
 */
export async function vectorizeImageHD(
  imageSource: HTMLImageElement | string,
  options: VectorizeHDOptions = {}
): Promise<VectorizeHDResult> {
  const rawWin = options.windowSize ?? 21;
  const oddWindow = rawWin % 2 === 0 ? rawWin + 1 : rawWin;

  const isDither =
    (options.mode ?? 'adaptive') === 'dither' || options.outputTarget === 'dither_scan';

  const config = {
    // Prohibido reducir a baja resolución en vectorización HD: mínimo 1600px-1800px en el lado mayor
    maxResolution: isDither
      ? Math.max(120, Math.min(320, options.maxResolution ?? 260))
      : Math.max(1600, Math.min(2200, options.maxResolution ?? 1800)),
    mode: options.mode ?? ('adaptive' as BwProcessingMode),
    windowSize: Math.max(5, Math.min(81, oddWindow)),
    contrastC: options.contrastC ?? 6,
    globalThreshold: options.globalThreshold ?? 128,
    invert: options.invert ?? false,
    flipH: options.flipH ?? false,
    flipV: options.flipV ?? false,
    minContourPoints: Math.max(4, options.minContourPoints ?? 14),
    simplifyEpsilon: Math.max(0.05, options.simplifyEpsilon ?? 0.25),
    curveSmoothing: options.curveSmoothing ?? true,
    targetWidthMm: Math.max(10, options.targetWidthMm ?? 200),
    originXMm: options.originXMm ?? 45,
    originYMm: options.originYMm ?? 45,
    outputTarget: options.outputTarget ?? ('fill_shapes' as VectorOutputTarget),
    cutLayerColor: options.cutLayerColor ?? ('#000000' as LayerColorHex),
    fillLayerColor: options.fillLayerColor ?? ('#0000FF' as LayerColorHex),
    label: options.label || 'Vector_HD',
  };

  // 1. Cargar imagen si se pasó como URL o Base64
  const img = await loadImageElement(imageSource);

  // 2. Escalar en Canvas oculto de Alta Definición (1600px–1800px lado mayor) con suavizado 'high'
  const effectiveMaxRes = isDither
    ? Math.min(config.maxResolution, 280)
    : config.maxResolution;

  const longestSide = Math.max(1, img.width, img.height);
  const scale = isDither
    ? Math.min(1, effectiveMaxRes / longestSide)
    : effectiveMaxRes / longestSide;
  const width = Math.max(16, Math.round(img.width * scale));
  const height = Math.max(16, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.save();
  ctx.translate(config.flipH ? width : 0, config.flipV ? height : 0);
  ctx.scale(config.flipH ? -1 : 1, config.flipV ? -1 : 1);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);
  ctx.restore();

  const previewImageData = ctx.getImageData(0, 0, width, height);
  const imgData = previewImageData.data;

  // 3. Escala de grises con luminancia perceptual (fondo blanco para alfa transparente)
  const gray = new Uint8Array(width * height);
  for (let i = 0, p = 0; i < imgData.length; i += 4, p++) {
    const alpha = imgData[i + 3] / 255;
    const r = imgData[i] * alpha + 255 * (1 - alpha);
    const g = imgData[i + 1] * alpha + 255 * (1 - alpha);
    const b = imgData[i + 2] * alpha + 255 * (1 - alpha);
    gray[p] = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
  }

  // 4. Binarización (Imagen Integral Adaptativa O(1), Global o Semitono Floyd-Steinberg)
  const { binary, blackCount } = computeBinaryMask(gray, width, height, config);
  const blackRatioPct = Math.round((blackCount / Math.max(1, width * height)) * 100);

  // Actualizar previewImageData con la máscara 1-bit resultante
  for (let p = 0; p < width * height; p++) {
    const v = binary[p] === 1 ? 0 : 255;
    const idx = p * 4;
    imgData[idx] = v;
    imgData[idx + 1] = v;
    imgData[idx + 2] = v;
    imgData[idx + 3] = 255;
  }

  // 5. Escalado a Milímetros Reales de la mesa láser (800x800mm)
  const mmPerPixel = config.targetWidthMm / width;
  const heightMm = +(height * mmPerPixel).toFixed(2);
  const groupId = `hd-${Date.now()}`;

  // Modo especial: Semitono / Barrido directo (scanlines horizontales)
  if (config.mode === 'dither' || config.outputTarget === 'dither_scan') {
    const scanPolys: Polyline2D[] = [];
    const svgParts: string[] = [];
    for (let y = 0; y < height; y++) {
      let runStart = -1;
      for (let x = 0; x <= width; x++) {
        const isDark = x < width && binary[y * width + x] === 1;
        if (isDark && runStart === -1) {
          runStart = x;
        } else if (!isDark && runStart !== -1) {
          const x1 = +(runStart * mmPerPixel).toFixed(3);
          const x2 = +(x * mmPerPixel).toFixed(3);
          const ym = +((y + 0.5) * mmPerPixel).toFixed(3);
          if (x2 - x1 >= 0.08) {
            svgParts.push(`M ${x1} ${ym} L ${x2} ${ym}`);
            scanPolys.push({
              closed: false,
              points: [
                { x: config.originXMm + x1, y: config.originYMm + ym },
                { x: config.originXMm + x2, y: config.originYMm + ym },
              ],
            });
          }
          runStart = -1;
        }
      }
    }
    const svgPathData = svgParts.join(' ');
    const svgString = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${config.targetWidthMm} ${heightMm}" width="${config.targetWidthMm}mm" height="${heightMm}mm"><path d="${svgPathData}" fill="none" stroke="#0F172A" stroke-width="${Math.max(0.15, mmPerPixel * 0.85).toFixed(3)}" stroke-linecap="round" /></svg>`;
    const cadShapes: CadShape[] =
      scanPolys.length > 0
        ? [createShape(`${config.label} (Semitono HD)`, config.fillLayerColor, scanPolys, groupId)]
        : [];
    return {
      svgPathData,
      svgString,
      widthMm: config.targetWidthMm,
      heightMm,
      contoursCount: scanPolys.length,
      cadShapes,
      previewImageData,
      binaryWidth: width,
      binaryHeight: height,
      blackRatioPct,
    };
  }

  // 6. Extracción de Contornos Cerrados Píxel a Píxel (step = 1 exacto)
  const rawContours = extractContoursStep1(binary, width, height, config.minContourPoints);

  // 7. Simplificación Sub-píxel (RDP) + Curvas Bézier Cuadráticas Suaves
  const pathSegments: string[] = [];
  const cadPolys: Polyline2D[] = [];

  for (const contour of rawContours) {
    const simplified = simplifyRDP(contour, config.simplifyEpsilon);
    if (simplified.length < 3) continue;

    const ptsMm = simplified.map((pt) => ({
      x: +(pt.x * mmPerPixel).toFixed(3),
      y: +(pt.y * mmPerPixel).toFixed(3),
    }));

    if (config.curveSmoothing) {
      pathSegments.push(buildSmoothQuadraticBezierPath(ptsMm));
      // Muestrear la curva Bézier a puntos de cama láser (suavizado sin picos triangulares)
      const smoothBedPts = sampleSmoothQuadraticBezierPoints(
        ptsMm,
        config.originXMm,
        config.originYMm,
        4
      );
      if (smoothBedPts.length >= 3) {
        cadPolys.push({ points: smoothBedPts, closed: true });
      }
    } else {
      pathSegments.push(buildLinearPath(ptsMm));
      const linearBedPts = ptsMm.map((p) => ({
        x: config.originXMm + p.x,
        y: config.originYMm + p.y,
      }));
      linearBedPts.push({ ...linearBedPts[0] });
      cadPolys.push({ points: linearBedPts, closed: true });
    }
  }

  const svgPathData = pathSegments.join(' ');
  const svgString = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${config.targetWidthMm} ${heightMm}" width="${config.targetWidthMm}mm" height="${heightMm}mm">
  <path d="${svgPathData}" fill="${config.outputTarget === 'contour_lines' ? 'none' : '#0F172A'}" fill-rule="evenodd" stroke="${config.cutLayerColor}" stroke-width="${config.outputTarget === 'contour_lines' ? '0.25' : '0.12'}" />
</svg>`;

  // 8. Empaquetar contornos en CadShape[] editables según modo de salida + metadatos HD en vivo
  const vectorMeta: CadVectorMeta | undefined =
    typeof imageSource === 'string'
      ? {
          sourceImageUrl: imageSource,
          mode: config.mode,
          windowSize: config.windowSize,
          contrastC: config.contrastC,
          globalThreshold: config.globalThreshold,
          simplifyEpsilon: config.simplifyEpsilon,
          invert: config.invert,
          maxResolution: config.maxResolution,
          outputTarget: config.outputTarget,
          targetWidthMm: config.targetWidthMm,
          originXMm: config.originXMm,
          originYMm: config.originYMm,
          curveSmoothing: config.curveSmoothing,
        }
      : undefined;

  const cadShapes = buildCadShapesFromPolys(
    cadPolys,
    config.label,
    config.outputTarget,
    config.cutLayerColor,
    config.fillLayerColor,
    groupId
  ).map((shp) => (vectorMeta ? { ...shp, vectorMeta } : shp));

  return {
    svgPathData,
    svgString,
    widthMm: config.targetWidthMm,
    heightMm,
    contoursCount: pathSegments.length,
    cadShapes,
    previewImageData,
    binaryWidth: width,
    binaryHeight: height,
    blackRatioPct,
  };
}

function buildCadShapesFromPolys(
  cadPolys: Polyline2D[],
  label: string,
  outputTarget: VectorOutputTarget,
  cutLayerColor: LayerColorHex,
  fillLayerColor: LayerColorHex,
  groupId: string
): CadShape[] {
  if (cadPolys.length === 0) return [];

  const polyBboxArea = (pl: Polyline2D) => {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of pl.points) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    return (maxX - minX) * (maxY - minY);
  };

  const sorted = [...cadPolys].sort((a, b) => polyBboxArea(b) - polyBboxArea(a));
  const results: CadShape[] = [];

  if (outputTarget === 'contour_lines') {
    // Agrupar contornos finos si son demasiados (> 40) para mantener fluida la lista de trazos
    if (sorted.length <= 35) {
      sorted.forEach((pl, idx) => {
        results.push(createShape(`${label} · Trazo #${idx + 1}`, cutLayerColor, [pl], groupId));
      });
    } else {
      const [outer, ...rest] = sorted;
      results.push(createShape(`${label} · Silueta Exterior`, cutLayerColor, [outer], groupId));
      results.push(
        createShape(`${label} · Detalles (${rest.length})`, cutLayerColor, rest, groupId)
      );
    }
  } else if (outputTarget === 'fill_shapes') {
    // Un solo CadShape con múltiples lazos para que el algoritmo Even-Odd respete huecos (ojos, letras, boca)
    results.push(createShape(`${label} (Relleno HD)`, fillLayerColor, sorted, groupId));
  } else {
    // Híbrido: silueta exterior en capa Corte + conjunto completo en capa Relleno Even-Odd
    const [outer] = sorted;
    if (outer) {
      results.push(createShape(`${label} · Contorno Corte`, cutLayerColor, [outer], groupId));
    }
    results.push(createShape(`${label} (HD Bézier)`, fillLayerColor, sorted, groupId));
  }

  return results;
}

/* ============================================================================
 * FUNCIONES INTERNAS DEL ALGORITMO HD (SIN DEPENDENCIAS)
 * ============================================================================ */

function loadImageElement(source: HTMLImageElement | string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    if (source instanceof HTMLImageElement) {
      if (source.complete && source.naturalWidth > 0) return resolve(source);
      source.onload = () => resolve(source);
      source.onerror = reject;
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = source;
  });
}

/**
 * Calcula Umbral Adaptativo usando Imagen Integral (Summed-Area Table O(1)),
 * Umbral Global o Semitono Floyd-Steinberg.
 */
function computeBinaryMask(
  gray: Uint8Array,
  width: number,
  height: number,
  config: {
    mode: BwProcessingMode;
    windowSize: number;
    contrastC: number;
    globalThreshold: number;
    invert: boolean;
  }
): { binary: Uint8Array; blackCount: number } {
  const binary = new Uint8Array(width * height);
  let blackCount = 0;

  if (config.mode === 'global') {
    for (let i = 0; i < gray.length; i++) {
      const isDark = gray[i] < config.globalThreshold;
      const fg = config.invert ? !isDark : isDark;
      if (fg) {
        binary[i] = 1;
        blackCount++;
      }
    }
    return { binary, blackCount };
  }

  if (config.mode === 'dither') {
    const buf = new Float32Array(gray.length);
    for (let i = 0; i < gray.length; i++) {
      buf[i] = config.invert ? 255 - gray[i] : gray[i];
    }
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const p = y * width + x;
        const oldVal = buf[p];
        const newVal = oldVal < config.globalThreshold ? 0 : 255;
        if (newVal === 0) {
          binary[p] = 1;
          blackCount++;
        }
        buf[p] = newVal;
        const err = oldVal - newVal;
        if (x + 1 < width) buf[p + 1] += (err * 7) / 16;
        if (y + 1 < height) {
          if (x > 0) buf[p + width - 1] += (err * 3) / 16;
          buf[p + width] += (err * 5) / 16;
          if (x + 1 < width) buf[p + width + 1] += (err * 1) / 16;
        }
      }
    }
    return { binary, blackCount };
  }

  // Construcción de Imagen Integral (Summed-Area Table) para Adaptive Thresholding O(1)
  const iWidth = width + 1;
  const integral = new Float64Array(iWidth * (height + 1));

  for (let y = 1; y <= height; y++) {
    let rowSum = 0;
    const rowOffset = (y - 1) * width;
    const intRow = y * iWidth;
    const prevIntRow = (y - 1) * iWidth;
    for (let x = 1; x <= width; x++) {
      rowSum += gray[rowOffset + (x - 1)];
      integral[intRow + x] = integral[prevIntRow + x] + rowSum;
    }
  }

  const halfWin = Math.floor(config.windowSize / 2);
  const C = config.contrastC;

  for (let y = 0; y < height; y++) {
    const y1 = Math.max(0, y - halfWin);
    const y2 = Math.min(height - 1, y + halfWin);
    const r1 = y1 * iWidth;
    const r2 = (y2 + 1) * iWidth;

    for (let x = 0; x < width; x++) {
      const x1 = Math.max(0, x - halfWin);
      const x2 = Math.min(width - 1, x + halfWin);

      const count = (x2 - x1 + 1) * (y2 - y1 + 1);
      const sum =
        integral[r2 + (x2 + 1)] -
        integral[r1 + (x2 + 1)] -
        integral[r2 + x1] +
        integral[r1 + x1];

      const localMean = sum / count;
      const pixelVal = gray[y * width + x];

      const isForeground = pixelVal < localMean - C;
      const fg = config.invert ? !isForeground : isForeground;
      if (fg) {
        binary[y * width + x] = 1;
        blackCount++;
      }
    }
  }

  return { binary, blackCount };
}

/**
 * Extracción de contornos cerrados con paso estricto step = 1 sobre aristas del grid
 * Garantiza que tanto el borde exterior como los huecos internos (ojos, boca) se cierren sin duplicados.
 */
function extractContoursStep1(
  binary: Uint8Array,
  width: number,
  height: number,
  minPoints: number
): Point2D[][] {
  // Mapa canónico de aristas visitadas:
  // type 0 = arista horizontal entre (vx, vy) y (vx+1, vy)
  // type 1 = arista vertical entre (vx, vy) y (vx, vy+1)
  const visited = new Uint8Array((width + 1) * (height + 1) * 2);
  const contours: Point2D[][] = [];

  const getVal = (x: number, y: number): number => {
    if (x < 0 || y < 0 || x >= width || y >= height) return 0;
    return binary[y * width + x];
  };

  // Direcciones: 0=Derecha (+x), 1=Abajo (+y), 2=Izquierda (-x), 3=Arriba (-y)
  const dx = [1, 0, -1, 0];
  const dy = [0, 1, 0, -1];

  const edgeKey = (vx: number, vy: number, dir: number): number => {
    if (dir === 0) return (vy * (width + 1) + vx) * 2 + 0;
    if (dir === 2) return (vy * (width + 1) + (vx - 1)) * 2 + 0;
    if (dir === 1) return (vy * (width + 1) + vx) * 2 + 1;
    return ((vy - 1) * (width + 1) + vx) * 2 + 1; // dir === 3
  };

  for (let y = 0; y <= height; y++) {
    for (let x = 0; x <= width; x++) {
      // Revisar arista vertical saliendo desde (x, y) hacia abajo: separa (x-1, y) y (x, y)
      if (y < height) {
        const leftPix = getVal(x - 1, y);
        const rightPix = getVal(x, y);
        if (leftPix !== rightPix) {
          const vKey = edgeKey(x, y, 1);
          if (!visited[vKey]) {
            const poly = traceBoundary(
              x,
              y,
              rightPix === 1 ? 1 : 3,
              getVal,
              visited,
              width,
              height,
              dx,
              dy,
              edgeKey
            );
            if (poly.length >= minPoints) contours.push(poly);
          }
        }
      }

      // Revisar arista horizontal saliendo desde (x, y) hacia derecha: separa (x, y-1) y (x, y)
      if (x < width) {
        const topPix = getVal(x, y - 1);
        const bottomPix = getVal(x, y);
        if (topPix !== bottomPix) {
          const hKey = edgeKey(x, y, 0);
          if (!visited[hKey]) {
            const poly = traceBoundary(
              x,
              y,
              bottomPix === 1 ? 0 : 2,
              getVal,
              visited,
              width,
              height,
              dx,
              dy,
              edgeKey
            );
            if (poly.length >= minPoints) contours.push(poly);
          }
        }
      }
    }
  }

  return contours;
}

function traceBoundary(
  startX: number,
  startY: number,
  startDir: number,
  getVal: (x: number, y: number) => number,
  visited: Uint8Array,
  width: number,
  height: number,
  dx: number[],
  dy: number[],
  edgeKey: (vx: number, vy: number, dir: number) => number
): Point2D[] {
  const points: Point2D[] = [];
  let x = startX;
  let y = startY;
  let dir = startDir;
  const maxSteps = (width + 1) * (height + 1) * 2;

  for (let step = 0; step < maxSteps; step++) {
    const k = edgeKey(x, y, dir);
    if (visited[k]) break;
    visited[k] = 1;
    points.push({ x, y });

    const nx = x + dx[dir];
    const ny = y + dy[dir];

    if (nx === startX && ny === startY && points.length > 2) {
      break;
    }

    const tl = getVal(nx - 1, ny - 1);
    const tr = getVal(nx, ny - 1);
    const bl = getVal(nx - 1, ny);
    const br = getVal(nx, ny);

    const leftDir = (dir + 3) % 4;
    const straightDir = dir;
    const rightDir = (dir + 1) % 4;

    const hasUnvisitedBoundary = (d: number): boolean => {
      const nkx = nx + dx[d];
      const nky = ny + dy[d];
      if (nkx < 0 || nky < 0 || nkx > width || nky > height) return false;
      let isBorder = false;
      if (d === 0) isBorder = tr !== br;
      else if (d === 1) isBorder = bl !== br;
      else if (d === 2) isBorder = tl !== bl;
      else isBorder = tl !== tr;
      if (!isBorder) return false;
      return !visited[edgeKey(nx, ny, d)];
    };

    if (hasUnvisitedBoundary(leftDir)) {
      dir = leftDir;
    } else if (hasUnvisitedBoundary(straightDir)) {
      dir = straightDir;
    } else if (hasUnvisitedBoundary(rightDir)) {
      dir = rightDir;
    } else {
      break;
    }

    x = nx;
    y = ny;
  }

  return points;
}

/**
 * Ramer-Douglas-Peucker (RDP) con tolerancia sub-píxel (epsilon = 0.25)
 */
function simplifyRDP(points: Point2D[], epsilon: number): Point2D[] {
  if (points.length < 3 || epsilon <= 0) return points;

  const sqEpsilon = epsilon * epsilon;
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;

  const stack: Array<[number, number]> = [[0, points.length - 1]];

  while (stack.length > 0) {
    const [first, last] = stack.pop()!;
    let maxSqDist = 0;
    let index = -1;

    const p1 = points[first];
    const p2 = points[last];
    const vx = p2.x - p1.x;
    const vy = p2.y - p1.y;
    const lenSq = vx * vx + vy * vy;

    for (let i = first + 1; i < last; i++) {
      const p = points[i];
      let t = lenSq === 0 ? 0 : ((p.x - p1.x) * vx + (p.y - p1.y) * vy) / lenSq;
      t = Math.max(0, Math.min(1, t));
      const projX = p1.x + t * vx;
      const projY = p1.y + t * vy;
      const sqDist = (p.x - projX) ** 2 + (p.y - projY) ** 2;

      if (sqDist > maxSqDist) {
        index = i;
        maxSqDist = sqDist;
      }
    }

    if (maxSqDist > sqEpsilon && index !== -1) {
      keep[index] = 1;
      stack.push([first, index], [index, last]);
    }
  }

  return points.filter((_, i) => keep[i] === 1);
}

/**
 * Interpolación de Curvas Bézier Cuadráticas Suaves (Midpoint Spline)
 * Elimina los picos triangulares de las caras y genera curvas listas para corte/grabado.
 */
function buildSmoothQuadraticBezierPath(pts: Point2D[]): string {
  const n = pts.length;
  if (n < 3) return buildLinearPath(pts);

  const mid0 = {
    x: +((pts[0].x + pts[1].x) / 2).toFixed(3),
    y: +((pts[0].y + pts[1].y) / 2).toFixed(3),
  };

  let d = `M ${mid0.x} ${mid0.y}`;

  for (let i = 1; i < n; i++) {
    const curr = pts[i];
    const next = pts[(i + 1) % n];
    const midX = +((curr.x + next.x) / 2).toFixed(3);
    const midY = +((curr.y + next.y) / 2).toFixed(3);
    d += ` Q ${curr.x} ${curr.y} ${midX} ${midY}`;
  }

  return `${d} Z`;
}

/**
 * Muestrea cada tramo cuadrático Bézier (Midpoint Spline) en puntos de cama láser (mm)
 * para preservar las curvas suaves en la mesa de trabajo y en G-Code.
 */
function sampleSmoothQuadraticBezierPoints(
  pts: Point2D[],
  originXMm: number,
  originYMm: number,
  maxSubdivisionsPerCurve = 3
): Point2D[] {
  const n = pts.length;
  if (n < 3) {
    return pts.map((p) => ({ x: originXMm + p.x, y: originYMm + p.y }));
  }

  const out: Point2D[] = [];
  let prevMidX = (pts[0].x + pts[1].x) / 2;
  let prevMidY = (pts[0].y + pts[1].y) / 2;
  out.push({ x: originXMm + prevMidX, y: originYMm + prevMidY });

  for (let i = 1; i <= n; i++) {
    const curr = pts[i % n];
    const next = pts[(i + 1) % n];
    const nextMidX = (curr.x + next.x) / 2;
    const nextMidY = (curr.y + next.y) / 2;

    const chordLen = Math.hypot(nextMidX - prevMidX, nextMidY - prevMidY);
    const subdivisions =
      chordLen < 0.55 ? 1 : chordLen < 1.6 ? Math.min(2, maxSubdivisionsPerCurve) : maxSubdivisionsPerCurve;

    for (let s = 1; s <= subdivisions; s++) {
      const t = s / subdivisions;
      const omt = 1 - t;
      const qx = omt * omt * prevMidX + 2 * omt * t * curr.x + t * t * nextMidX;
      const qy = omt * omt * prevMidY + 2 * omt * t * curr.y + t * t * nextMidY;
      out.push({ x: originXMm + qx, y: originYMm + qy });
    }

    prevMidX = nextMidX;
    prevMidY = nextMidY;
  }

  return out;
}

function buildLinearPath(pts: Point2D[]): string {
  if (!pts.length) return '';
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length; i++) {
    d += ` L ${pts[i].x} ${pts[i].y}`;
  }
  return `${d} Z`;
}
