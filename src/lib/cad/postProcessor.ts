import {
  CadShape,
  LASER_PALETTE,
  LayerColorHex,
  LaserLayerConfig,
  MachineJobResult,
  MaterialPreset,
} from './types';
import {
  createShape,
  generateScanlineFillForShapes,
  optimizeCutOrderInsideOut,
} from './geometry';

export const MATERIAL_LIBRARY_STORAGE_KEY = 'sj_ruijie_material_library_v2';

export const DEFAULT_LAYERS: Record<LayerColorHex, LaserLayerConfig> = {
  '#000000': {
    color: '#000000',
    name: 'Corte Limpio MDF 3mm (Negro)',
    mode: 'line',
    speedMmS: 25,
    maxPowerPct: 70,
    minPowerPct: 60,
    passes: 1,
    intervalMm: 0.09,
    fillAngleDeg: 0,
    output: true,
  },
  '#FF0000': {
    color: '#FF0000',
    name: 'Corte Acrílico 3mm / Espejo (Rojo)',
    mode: 'line',
    speedMmS: 16,
    maxPowerPct: 72,
    minPowerPct: 62,
    passes: 1,
    intervalMm: 0.09,
    fillAngleDeg: 0,
    output: true,
  },
  '#0000FF': {
    color: '#0000FF',
    name: 'Grabado HD MDF 3mm (Azul)',
    mode: 'fill',
    speedMmS: 320,
    maxPowerPct: 20,
    minPowerPct: 13,
    passes: 1,
    intervalMm: 0.09,
    fillAngleDeg: 0,
    output: true,
  },
  '#00E000': {
    color: '#00E000',
    name: 'Delineado Rápido MDF 3mm (Verde C03)',
    mode: 'line',
    speedMmS: 100,
    maxPowerPct: 16,
    minPowerPct: 12,
    passes: 1,
    intervalMm: 0.09,
    fillAngleDeg: 0,
    output: true,
  },
  '#D0D000': {
    color: '#D0D000',
    name: 'Grabado MDF Cara Blanca (Amarillo C04)',
    mode: 'fill',
    speedMmS: 360,
    maxPowerPct: 26,
    minPowerPct: 16,
    passes: 1,
    intervalMm: 0.08,
    fillAngleDeg: 0,
    output: true,
  },
  '#FF8000': {
    color: '#FF8000',
    name: 'Grabado Profundo (Naranja C05)',
    mode: 'fill',
    speedMmS: 240,
    maxPowerPct: 35,
    minPowerPct: 22,
    passes: 1,
    intervalMm: 0.09,
    fillAngleDeg: 0,
    output: true,
  },
};

export const DEFAULT_MATERIAL_PRESETS: MaterialPreset[] = [
  {
    id: 'ruijie-grabado-hd-mdf-3mm',
    name: 'Grabado HD MDF 3mm (Rostros/Detalle)',
    mode: 'fill',
    speedMmS: 320,
    maxPowerPct: 20,
    minPowerPct: 13,
    passes: 1,
    intervalMm: 0.09,
    costPerCm2: 1.02,
  },
  {
    id: 'ruijie-delineado-mdf-3mm',
    name: 'Delineado Rápido MDF 3mm (A Línea)',
    mode: 'line',
    speedMmS: 100,
    maxPowerPct: 16,
    minPowerPct: 12,
    passes: 1,
    intervalMm: 0.09,
    costPerCm2: 1.02,
  },
  {
    id: 'ruijie-corte-limpio-mdf-3mm',
    name: 'Corte Limpio MDF 3mm',
    mode: 'line',
    speedMmS: 25,
    maxPowerPct: 70,
    minPowerPct: 60,
    passes: 1,
    intervalMm: 0.09,
    costPerCm2: 1.02,
  },
  {
    id: 'ruijie-grabado-mdf-cara-blanca',
    name: 'Grabado MDF Cara Blanca',
    mode: 'fill',
    speedMmS: 360,
    maxPowerPct: 26,
    minPowerPct: 16,
    passes: 1,
    intervalMm: 0.08,
    costPerCm2: 1.7,
  },
  {
    id: 'ruijie-corte-acrilico-3mm',
    name: 'Corte Acrílico 3mm / Espejo',
    mode: 'line',
    speedMmS: 16,
    maxPowerPct: 72,
    minPowerPct: 62,
    passes: 1,
    intervalMm: 0.09,
    costPerCm2: 10,
  },
];

/**
 * Selecciona y aplica automáticamente las recetas calibradas de la Ruijie 1390
 * según la especificación de material del pedido cargado en mesa.
 */
export function getCalibratedLayersForMaterial(
  materialText: string,
  baseLayers: Record<LayerColorHex, LaserLayerConfig> = DEFAULT_LAYERS
): {
  layers: Record<LayerColorHex, LaserLayerConfig>;
  recipeLabel: string;
} {
  const norm = (materialText || '').toLowerCase();
  const next: Record<LayerColorHex, LaserLayerConfig> = {
    '#000000': { ...baseLayers['#000000'] },
    '#0000FF': { ...baseLayers['#0000FF'] },
    '#FF0000': { ...baseLayers['#FF0000'] },
    '#00E000': { ...baseLayers['#00E000'] },
    '#D0D000': { ...baseLayers['#D0D000'] },
    '#FF8000': { ...baseLayers['#FF8000'] },
  };

  if (norm.includes('acril') || norm.includes('acrí') || norm.includes('espejo') || norm.includes('dorado')) {
    next['#000000'] = {
      ...next['#000000'],
      name: 'Corte Acrílico 3mm / Espejo',
      mode: 'line',
      speedMmS: 16,
      maxPowerPct: 72,
      minPowerPct: 62,
      passes: 1,
    };
    next['#FF0000'] = {
      ...next['#FF0000'],
      name: 'Corte Acrílico Interno',
      mode: 'line',
      speedMmS: 16,
      maxPowerPct: 72,
      minPowerPct: 62,
      passes: 1,
    };
    next['#0000FF'] = {
      ...next['#0000FF'],
      name: 'Grabado Acrílico HD',
      mode: 'fill',
      speedMmS: 320,
      maxPowerPct: 20,
      minPowerPct: 13,
      passes: 1,
      intervalMm: 0.09,
    };
    return {
      layers: next,
      recipeLabel: 'Corte Acrílico 3mm / Espejo (16 mm/s · 72%/62% · 1 pasada)',
    };
  }

  if (norm.includes('cara blanca') || norm.includes('blanco') || norm.includes('laminado') || norm.includes('4mm')) {
    next['#000000'] = {
      ...next['#000000'],
      name: 'Corte Limpio MDF Cara Blanca',
      mode: 'line',
      speedMmS: 25,
      maxPowerPct: 70,
      minPowerPct: 60,
      passes: 1,
    };
    next['#0000FF'] = {
      ...next['#0000FF'],
      name: 'Grabado MDF Cara Blanca',
      mode: 'fill',
      speedMmS: 360,
      maxPowerPct: 26,
      minPowerPct: 16,
      passes: 1,
      intervalMm: 0.08,
    };
    next['#00E000'] = {
      ...next['#00E000'],
      name: 'Delineado Rápido MDF',
      mode: 'line',
      speedMmS: 100,
      maxPowerPct: 16,
      minPowerPct: 12,
      passes: 1,
    };
    return {
      layers: next,
      recipeLabel: 'Grabado MDF Cara Blanca (360 mm/s · 26%/16% · 0.080mm) + Corte 25 mm/s',
    };
  }

  // Por defecto: MDF 3mm (Grabado HD 320mm/s 20%/13% 0.090mm + Delineado 100mm/s 16%/12% + Corte 25mm/s 70%/60%)
  next['#000000'] = {
    ...next['#000000'],
    name: 'Corte Limpio MDF 3mm',
    mode: 'line',
    speedMmS: 25,
    maxPowerPct: 70,
    minPowerPct: 60,
    passes: 1,
  };
  next['#0000FF'] = {
    ...next['#0000FF'],
    name: 'Grabado HD MDF 3mm (Rostros/Detalle)',
    mode: 'fill',
    speedMmS: 320,
    maxPowerPct: 20,
    minPowerPct: 13,
    passes: 1,
    intervalMm: 0.09,
  };
  next['#00E000'] = {
    ...next['#00E000'],
    name: 'Delineado Rápido MDF 3mm (A Línea)',
    mode: 'line',
    speedMmS: 100,
    maxPowerPct: 16,
    minPowerPct: 12,
    passes: 1,
  };
  return {
    layers: next,
    recipeLabel: 'MDF 3mm Calibrado · Grabado HD 320 mm/s (20%/13%, 0.090mm) · Corte 25 mm/s (70%/60%)',
  };
}

export function loadMaterialLibrary(): MaterialPreset[] {
  try {
    const raw = localStorage.getItem(MATERIAL_LIBRARY_STORAGE_KEY);
    if (!raw) return DEFAULT_MATERIAL_PRESETS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
  } catch {
    // Fallback to seed presets
  }
  return DEFAULT_MATERIAL_PRESETS;
}

export function saveMaterialLibrary(presets: MaterialPreset[]): void {
  try {
    localStorage.setItem(MATERIAL_LIBRARY_STORAGE_KEY, JSON.stringify(presets));
  } catch {
    // Ignore storage quota errors
  }
}

export function pctToPwm(pct: number): number {
  const clamped = Math.max(0, Math.min(100, pct));
  return Math.round((clamped / 100) * 1000);
}

export function formatMm(n: number): string {
  return n.toFixed(3);
}

export interface JobGenerationOptions {
  optimizeInsideOut: boolean;
  laserModeCommand?: 'M4' | 'M3';
  travelSpeedMmMin?: number;
  airAssist?: boolean;
  bedHeightMm?: number;
  includeGcodeText?: boolean;
}

/**
 * Post-Processor: Compiles active layers & vector shapes into calibrated G-Code
 * honoring mm/s -> mm/min (F = v * 60), S0..S1000 PWM, passes, Scanline Fill & Inside-Out optimization.
 */
export function generateMachineJob(
  shapes: CadShape[],
  layers: Record<LayerColorHex, LaserLayerConfig>,
  options: JobGenerationOptions = {
    optimizeInsideOut: true,
    laserModeCommand: 'M4',
    travelSpeedMmMin: 18000,
    airAssist: true,
    includeGcodeText: true,
  }
): MachineJobResult {
  const travelFeed = options.travelSpeedMmMin ?? 18000;
  const laserCmd = options.laserModeCommand ?? 'M4';
  const emitText = options.includeGcodeText !== false;
  const gcodeLines: string[] = emitText
    ? [
        '; SJ Creative CAD/CAM Post-Processor · Ruijie ER-1390',
        `; Fecha: ${new Date().toISOString()}`,
        'G21 ; Unidades en milimetros',
        'G90 ; Posicionamiento absoluto',
        `${laserCmd} ; Modo laser ${laserCmd === 'M4' ? 'dinamico' : 'constante'}`,
        options.airAssist !== false ? 'M8 ; Asistencia de aire ON' : '; Aire desactivado',
        'G0 X0.000 Y0.000 S0',
      ]
    : [];

  // Global bounding box across all active output visible shapes
  const activeShapes = shapes.filter((s) => !s.hidden && layers[s.layerColor]?.output);
  let globalBBox: MachineJobResult['boundingBox'] = null;
  if (activeShapes.length > 0) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    activeShapes.forEach((s) => {
      if (s.bbox.minX < minX) minX = s.bbox.minX;
      if (s.bbox.minY < minY) minY = s.bbox.minY;
      if (s.bbox.maxX > maxX) maxX = s.bbox.maxX;
      if (s.bbox.maxY > maxY) maxY = s.bbox.maxY;
    });
    globalBBox = {
      minX,
      minY,
      maxX,
      maxY,
      width: Math.max(0, maxX - minX),
      height: Math.max(0, maxY - minY),
    };
  }

  let totalCutDistanceMm = 0;
  let totalFillDistanceMm = 0;
  let totalTravelDistanceMm = 0;
  let estimatedSeconds = 0;
  let optimizedShapesCount = 0;

  let headX = 0;
  let headY = 0;

  const moveRapid = (tx: number, ty: number) => {
    const dist = Math.hypot(tx - headX, ty - headY);
    totalTravelDistanceMm += dist;
    estimatedSeconds += dist / (travelFeed / 60);
    headX = tx;
    headY = ty;
    if (emitText) {
      gcodeLines.push(`G0 X${formatMm(tx)} Y${formatMm(ty)} S0`);
    }
  };

  // Process fills BEFORE cuts, or preserve palette layer order with fill priority so pieces aren't dropped before engraving
  const orderedColors = [...LASER_PALETTE.map((p) => p.hex)].sort((a, b) => {
    const la = layers[a];
    const lb = layers[b];
    if (la.mode === 'fill' && lb.mode !== 'fill') return -1;
    if (la.mode !== 'fill' && lb.mode === 'fill') return 1;
    return 0;
  });

  for (const hex of orderedColors) {
    const layer = layers[hex];
    if (!layer || !layer.output) continue;
    const rawLayerShapes = shapes.filter((s) => !s.hidden && s.layerColor === hex);
    if (rawLayerShapes.length === 0) continue;

    const orderedShapes = options.optimizeInsideOut
      ? optimizeCutOrderInsideOut(rawLayerShapes)
      : rawLayerShapes;
    optimizedShapesCount += orderedShapes.length;

    const feedMmMin = Math.max(60, Math.round(layer.speedMmS * 60));
    const maxS = pctToPwm(layer.maxPowerPct);
    const minS = pctToPwm(layer.minPowerPct);
    const passes = Math.max(1, Math.min(10, Math.round(layer.passes)));

    if (emitText) {
      gcodeLines.push(
        `; --- Capa ${layer.name} (${hex}) | Modo=${layer.mode.toUpperCase()} | Vel=${layer.speedMmS}mm/s (F${feedMmMin}) | Pot=${layer.maxPowerPct}% (S${maxS}) Mín=${layer.minPowerPct}% (S${minS}) | Pasadas=${passes} ---`
      );
    }

    if (layer.mode === 'fill') {
      const fillAngle = layer.fillAngleDeg ?? 0;
      const scanSegments = generateScanlineFillForShapes(orderedShapes, layer.intervalMm || 0.1, fillAngle);
      if (emitText) {
        gcodeLines.push(`; Grabado Scanline: ${scanSegments.length} trazos (intervalo ${layer.intervalMm}mm, ${fillAngle}°)`);
      }
      for (let pass = 1; pass <= passes; pass++) {
        if (emitText && passes > 1) gcodeLines.push(`; Pasada Grabado ${pass}/${passes}`);
        for (const seg of scanSegments) {
          const sx = seg.reverse ? seg.x2 : seg.x1;
          const sy = seg.reverse ? seg.y2 : seg.y1;
          const ex = seg.reverse ? seg.x1 : seg.x2;
          const ey = seg.reverse ? seg.y1 : seg.y2;
          moveRapid(sx, sy);
          const cutDist = Math.hypot(ex - sx, ey - sy);
          totalFillDistanceMm += cutDist;
          estimatedSeconds += cutDist / Math.max(1, layer.speedMmS);
          headX = ex;
          headY = ey;
          if (emitText) {
            gcodeLines.push(`G1 X${formatMm(ex)} Y${formatMm(ey)} F${feedMmMin} S${maxS}`);
          }
        }
      }
    } else {
      // Vector Cut / Line Mode
      for (let pass = 1; pass <= passes; pass++) {
        if (emitText && passes > 1) gcodeLines.push(`; Pasada Corte ${pass}/${passes}`);
        for (const shp of orderedShapes) {
          if (emitText) {
            gcodeLines.push(`; Pieza: ${shp.name} (Orden #${shp.cutOrderIndex ?? '-'})`);
          }
          for (const poly of shp.polylines) {
            if (poly.points.length < 2) continue;
            const first = poly.points[0];
            moveRapid(first.x, first.y);
            // Set minimum corner power before ramping
            if (emitText && minS > 0) {
              gcodeLines.push(`G1 X${formatMm(first.x)} Y${formatMm(first.y)} F${feedMmMin} S${minS}`);
            }
            for (let idx = 1; idx < poly.points.length; idx++) {
              const pt = poly.points[idx];
              const segDist = Math.hypot(pt.x - headX, pt.y - headY);
              totalCutDistanceMm += segDist;
              estimatedSeconds += segDist / Math.max(1, layer.speedMmS);
              headX = pt.x;
              headY = pt.y;
              if (emitText) {
                gcodeLines.push(`G1 X${formatMm(pt.x)} Y${formatMm(pt.y)} F${feedMmMin} S${maxS}`);
              }
            }
          }
        }
      }
    }
  }

  // Return home cleanly with laser off
  moveRapid(0, 0);
  if (emitText) {
    gcodeLines.push('M5 ; Laser OFF');
    gcodeLines.push('M9 ; Aire OFF');
    gcodeLines.push('M2 ; Fin de trabajo');
  }

  // Occupied Area in mm^2
  const occupiedAreaMm2 = globalBBox ? globalBBox.width * globalBBox.height : 0;

  return {
    gcodeLines,
    gcodeText: emitText ? gcodeLines.join('\n') : '',
    totalCutDistanceMm,
    totalTravelDistanceMm,
    totalFillDistanceMm,
    estimatedSeconds: Math.round(estimatedSeconds),
    occupiedAreaMm2,
    boundingBox: globalBBox,
    optimizedShapesCount,
  };
}

/**
 * Generates bounding-box Frame trace with S0 (pointer / dry trace)
 */
export function generateFrameJob(
  bbox: { minX: number; minY: number; maxX: number; maxY: number },
  frameSpeedMmS = 80
): string[] {
  const feed = Math.max(300, Math.round(frameSpeedMmS * 60));
  return [
    '; Hacer Marco (Bounding Box Frame Check)',
    'G21',
    'G90',
    `G0 X${formatMm(bbox.minX)} Y${formatMm(bbox.minY)} S0`,
    `G1 X${formatMm(bbox.maxX)} Y${formatMm(bbox.minY)} F${feed} S0`,
    `G1 X${formatMm(bbox.maxX)} Y${formatMm(bbox.maxY)} F${feed} S0`,
    `G1 X${formatMm(bbox.minX)} Y${formatMm(bbox.maxY)} F${feed} S0`,
    `G1 X${formatMm(bbox.minX)} Y${formatMm(bbox.minY)} F${feed} S0`,
    'G0 X0.000 Y0.000 S0',
  ];
}

/**
 * Parametric vector generators for instant production testing
 */
export function createSampleShapes(kind: 'llavero' | 'placa_interna' | 'cuadro'): CadShape[] {
  if (kind === 'llavero') {
    const outerPts = [
      { x: 40, y: 40 },
      { x: 105, y: 40 },
      { x: 105, y: 78 },
      { x: 40, y: 78 },
      { x: 40, y: 40 },
    ];
    const holePts = Array.from({ length: 33 }, (_, i) => {
      const a = (i * Math.PI * 2) / 32;
      return { x: 50 + 3.2 * Math.cos(a), y: 59 + 3.2 * Math.sin(a) };
    });
    const engraveBar = [
      { x: 60, y: 51 },
      { x: 96, y: 51 },
      { x: 96, y: 67 },
      { x: 60, y: 67 },
      { x: 60, y: 51 },
    ];
    return [
      createShape('Llavero - Contorno Exterior', '#000000', [{ closed: true, points: outerPts }]),
      createShape('Llavero - Agujero Argolla', '#FF0000', [{ closed: true, points: holePts }]),
      createShape('Llavero - Placa Grabado', '#0000FF', [{ closed: true, points: engraveBar }]),
    ];
  }

  if (kind === 'placa_interna') {
    const outer = [
      { x: 60, y: 60 },
      { x: 240, y: 60 },
      { x: 240, y: 170 },
      { x: 60, y: 170 },
      { x: 60, y: 60 },
    ];
    const makeHole = (cx: number, cy: number, r = 4) =>
      Array.from({ length: 25 }, (_, i) => {
        const a = (i * Math.PI * 2) / 24;
        return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
      });
    const innerLogo = [
      { x: 95, y: 95 },
      { x: 205, y: 95 },
      { x: 205, y: 135 },
      { x: 95, y: 135 },
      { x: 95, y: 95 },
    ];
    return [
      createShape('Placa - Borde Exterior', '#000000', [{ closed: true, points: outer }]),
      createShape('Perforación Sup-Izq', '#FF0000', [{ closed: true, points: makeHole(72, 72) }]),
      createShape('Perforación Sup-Der', '#FF0000', [{ closed: true, points: makeHole(228, 72) }]),
      createShape('Perforación Inf-Izq', '#FF0000', [{ closed: true, points: makeHole(72, 158) }]),
      createShape('Perforación Inf-Der', '#FF0000', [{ closed: true, points: makeHole(228, 158) }]),
      createShape('Relleno Central Grabado', '#0000FF', [{ closed: true, points: innerLogo }]),
    ];
  }

  return [
    createShape('Cuadro Base 120×80mm', '#000000', [
      {
        closed: true,
        points: [
          { x: 50, y: 50 },
          { x: 170, y: 50 },
          { x: 170, y: 130 },
          { x: 50, y: 130 },
          { x: 50, y: 50 },
        ],
      },
    ]),
  ];
}

/**
 * Generates a clean 1:1 millimeter SVG mapped directly to the 6 standard
 * LightBurn / RDWorks Ruida DSP layer colors (#000000, #0000FF, #FF0000,
 * #00E000, #D0D000, #FF8000).
 */
export function generateRuidaSvg(
  shapes: CadShape[],
  layers: Record<LayerColorHex, LaserLayerConfig>
): string {
  const visible = shapes.filter((s) => !s.hidden && layers[s.layerColor]?.output);
  if (visible.length === 0) {
    return `<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="100mm" height="100mm" viewBox="0 0 100 100"></svg>`;
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  visible.forEach((s) => {
    minX = Math.min(minX, s.bbox.minX);
    minY = Math.min(minY, s.bbox.minY);
    maxX = Math.max(maxX, s.bbox.maxX);
    maxY = Math.max(maxY, s.bbox.maxY);
  });

  const pad = 4;
  const widthMm = Math.max(10, maxX - minX + pad * 2);
  const heightMm = Math.max(10, maxY - minY + pad * 2);

  const layerGroups = LASER_PALETTE.map(({ hex }) => {
    const cfg = layers[hex];
    if (!cfg || !cfg.output) return '';
    const layerShapes = visible.filter((s) => s.layerColor === hex);
    if (layerShapes.length === 0) return '';

    const pathAttrs =
      cfg.mode === 'fill'
        ? `fill="${hex}" stroke="none" fill-rule="evenodd"`
        : `fill="none" stroke="${hex}" stroke-width="0.15" stroke-linejoin="round" stroke-linecap="round"`;

    const paths = layerShapes
      .map((shape) => {
        const dParts: string[] = [];
        for (const poly of shape.polylines) {
          if (poly.points.length < 2) continue;
          const cmd = poly.points
            .map((pt, i) => {
              const x = (pt.x - minX + pad).toFixed(3);
              const y = (pt.y - minY + pad).toFixed(3);
              return `${i === 0 ? 'M' : 'L'}${x} ${y}`;
            })
            .join(' ');
          dParts.push(poly.closed ? `${cmd} Z` : cmd);
        }
        if (dParts.length === 0) return '';
        const safeName = shape.name.replace(/["<>]/g, '');
        return `    <path id="${shape.id}" data-name="${safeName}" d="${dParts.join(' ')}" ${pathAttrs} />`;
      })
      .filter(Boolean)
      .join('\n');

    if (!paths) return '';
    return `  <g id="ruida_layer_${hex.slice(1)}" data-mode="${cfg.mode}" data-speed="${cfg.speedMmS}" data-power="${cfg.maxPowerPct}">\n${paths}\n  </g>`;
  })
    .filter(Boolean)
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<svg xmlns="http://www.w3.org/2000/svg"
     width="${widthMm.toFixed(2)}mm"
     height="${heightMm.toFixed(2)}mm"
     viewBox="0 0 ${widthMm.toFixed(2)} ${heightMm.toFixed(2)}">
${layerGroups}
</svg>`;
}

