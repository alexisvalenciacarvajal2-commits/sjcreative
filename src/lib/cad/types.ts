export type LayerColorHex =
  | '#000000'
  | '#0000FF'
  | '#FF0000'
  | '#00E000'
  | '#D0D000'
  | '#FF8000';

export const LASER_PALETTE: Array<{ hex: LayerColorHex; name: string }> = [
  { hex: '#000000', name: 'Negro (C00)' },
  { hex: '#0000FF', name: 'Azul (C01)' },
  { hex: '#FF0000', name: 'Rojo (C02)' },
  { hex: '#00E000', name: 'Verde (C03)' },
  { hex: '#D0D000', name: 'Amarillo (C04)' },
  { hex: '#FF8000', name: 'Naranja (C05)' },
];

export type LayerMode = 'line' | 'fill';

export interface LaserLayerConfig {
  color: LayerColorHex;
  name: string;
  mode: LayerMode;
  speedMmS: number;
  maxPowerPct: number;
  minPowerPct: number;
  passes: number;
  intervalMm: number;
  fillAngleDeg?: 0 | 45 | 90;
  output: boolean;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface Polyline2D {
  points: Point2D[];
  closed: boolean;
}

export interface CadVectorMeta {
  sourceUrl?: string;
  sourceImageUrl?: string;
  mode: 'adaptive' | 'global' | 'dither';
  windowSize: number;
  contrastC: number;
  globalThreshold: number;
  simplifyEpsilon: number;
  curveSmoothing: boolean;
  invert: boolean;
  flipH?: boolean;
  flipV?: boolean;
  minContourPoints?: number;
  maxResolution: number;
  outputTarget: 'hybrid' | 'contour_lines' | 'fill_shapes' | 'dither_scan';
  targetWidthMm?: number;
  originXMm?: number;
  originYMm?: number;
  cutLayerColor?: LayerColorHex;
  fillLayerColor?: LayerColorHex;
  label?: string;
}

export interface CadShape {
  id: string;
  name: string;
  layerColor: LayerColorHex;
  groupId?: string;
  orderId?: string;
  orderNumber?: string;
  vectorMeta?: CadVectorMeta;
  locked?: boolean;
  hidden?: boolean;
  polylines: Polyline2D[];
  // Cached bounding box in mm (on 800x800 bed)
  bbox: {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
    width: number;
    height: number;
  };
  cutOrderIndex?: number;
  containmentDepth?: number;
}

export interface MaterialPreset {
  id: string;
  name: string;
  mode: LayerMode;
  speedMmS: number;
  maxPowerPct: number;
  minPowerPct: number;
  passes: number;
  intervalMm: number;
  costPerCm2: number;
}

export type MachineProtocol = 'webserial' | 'websocket';
export type MachineStatus =
  | 'desconectado'
  | 'en_espera'
  | 'cortando'
  | 'pausado'
  | 'alarma';

export interface MachineJobResult {
  gcodeLines: string[];
  gcodeText: string;
  totalCutDistanceMm: number;
  totalTravelDistanceMm: number;
  totalFillDistanceMm: number;
  estimatedSeconds: number;
  occupiedAreaMm2: number;
  boundingBox: {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
    width: number;
    height: number;
  } | null;
  optimizedShapesCount: number;
}
