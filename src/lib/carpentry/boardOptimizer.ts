import { DespiecePiece, EdgeBandType } from '../../types';

export type PreferenciaPrimerCorte = 'auto' | 'horizontal' | 'vertical';

export interface EdgeBandMap {
  l1: EdgeBandType;
  l2: EdgeBandType;
  a1: EdgeBandType;
  a2: EdgeBandType;
}

export function normalizeEdgeBand(val: EdgeBandType | boolean | undefined): EdgeBandType {
  if (val === 'grueso_2mm' || val === 'delgado_045' || val === 'none') return val;
  return val ? 'delgado_045' : 'none';
}

export function cycleEdgeBand(current: EdgeBandType): EdgeBandType {
  if (current === 'none') return 'delgado_045';
  if (current === 'delgado_045') return 'grueso_2mm';
  return 'none';
}

export function getPieceEdgeTypes(piece: Pick<DespiecePiece, 'edges' | 'edgeTypes'>): EdgeBandMap {
  if (piece.edgeTypes) {
    return {
      l1: normalizeEdgeBand(piece.edgeTypes.l1),
      l2: normalizeEdgeBand(piece.edgeTypes.l2),
      a1: normalizeEdgeBand(piece.edgeTypes.a1),
      a2: normalizeEdgeBand(piece.edgeTypes.a2),
    };
  }
  return {
    l1: normalizeEdgeBand(piece.edges?.l1),
    l2: normalizeEdgeBand(piece.edges?.l2),
    a1: normalizeEdgeBand(piece.edges?.a1),
    a2: normalizeEdgeBand(piece.edges?.a2),
  };
}

export function edgeTypesToBooleans(et: EdgeBandMap): {
  l1: boolean;
  l2: boolean;
  a1: boolean;
  a2: boolean;
} {
  return {
    l1: et.l1 !== 'none',
    l2: et.l2 !== 'none',
    a1: et.a1 !== 'none',
    a2: et.a2 !== 'none',
  };
}

export function formatEdgeShortLabel(et: EdgeBandType): string {
  if (et === 'grueso_2mm') return '2mm';
  if (et === 'delgado_045') return '0.45';
  return '—';
}

export function formatCantosDetalleList(edgeTypes: EdgeBandMap): string[] {
  const list: string[] = [];
  if (edgeTypes.l1 !== 'none') list.push(`L1:${formatEdgeShortLabel(edgeTypes.l1)}`);
  if (edgeTypes.l2 !== 'none') list.push(`L2:${formatEdgeShortLabel(edgeTypes.l2)}`);
  if (edgeTypes.a1 !== 'none') list.push(`A1:${formatEdgeShortLabel(edgeTypes.a1)}`);
  if (edgeTypes.a2 !== 'none') list.push(`A2:${formatEdgeShortLabel(edgeTypes.a2)}`);
  return list;
}

export interface RetalDisponibleInput {
  id: string;
  materialName: string;
  thicknessMm: number;
  largoMm: number;
  anchoMm: number;
  locationShelf: string;
}

export interface OptimizadorConfig {
  largoTablero?: number;
  anchoTablero?: number;
  material?: string;
  kerf?: number;
  trimMarginMm?: number;
  umbralRetalUtil?: number;
  preferenciaPrimerCorte?: PreferenciaPrimerCorte;
  usarRetalesPrimero?: boolean;
  retalesDisponibles?: RetalDisponibleInput[];
  despunteCantoMm?: number;
  costoLamNuevo?: number;
  bloquearVetaTablero?: boolean;
}

export interface PiezaCorteInput {
  id: string;
  partIndex: number;
  etiqueta: string;
  largoMm: number;
  anchoMm: number;
  cantidad: number;
  girarVeta?: boolean;
  cantos?: { l1: boolean; l2: boolean; a1: boolean; a2: boolean };
  edgeTypes?: EdgeBandMap;
  fillColor?: string;
}

export interface PiezaColocada {
  id: string;
  partIndex: number;
  etiqueta: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rotada: boolean;
  vetaFija: boolean;
  cantos: { l1: boolean; l2: boolean; a1: boolean; a2: boolean };
  edgeTypes: EdgeBandMap;
  fillColor: string;
}

export interface EspacioLibre {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CorteGuillotina {
  paso: number;
  orientacion: 'vertical' | 'horizontal';
  coordenadaMm: number;
  desdeMm: number;
  hastaMm: number;
  medidaGuiaMm: number;
  etiqueta: string;
}

export interface RetalUtilGenerado {
  id: string;
  tableroNumero: number;
  material: string;
  largoMm: number;
  anchoMm: number;
  areaM2: number;
  ubicacionCorte: { x: number; y: number };
}

export interface TableroOptimizado {
  numero: number;
  sheetIndex: number;
  origen: 'retal_bodega' | 'lamina_nueva';
  retalOrigenId?: string;
  ubicacionEstante?: string;
  widthMm: number;
  heightMm: number;
  piezasColocadas: PiezaColocada[];
  cortesGuillotina: CorteGuillotina[];
  retalesUtiles: RetalUtilGenerado[];
  desperdicioRects: EspacioLibre[];
  areaUsadaMm2: number;
  areaRetalesMm2: number;
  areaDesperdicioMm2: number;
  largoCorteMm: number;
  aprovechamientoPct: number;
}

export interface PiezaNoAnidada {
  id: string;
  partIndex: number;
  etiqueta: string;
  largoMm: number;
  anchoMm: number;
  motivo: string;
}

export interface ReporteOptimizacionTableros {
  ordenTrabajoId: string;
  material: string;
  largoTablero: number;
  anchoTablero: number;
  kerf: number;
  trimMarginMm: number;
  umbralRetalUtil: number;
  despunteCantoMm: number;
  tablerosConsumidos: number;
  laminasNuevasConsumidas: number;
  retalesReutilizadosCount: number;
  retalesConsumidosIds: string[];
  laminasNuevasAhorradas: number;
  ahorroEstimadoRetales: number;
  piezasColocadasTotal: number;
  porcentajeAprovechamiento: number;
  porcentajeRetalRecuperable: number;
  porcentajeDesperdicio: number;
  metrosCorteLineal: number;
  metrosTapacanto: number;
  metrosTapacanto045: number;
  metrosTapacanto2mm: number;
  metrosDespunteIncluido: number;
  areaRetalesTotalM2: number;
  retalesGenerados: RetalUtilGenerado[];
  tableros: TableroOptimizado[];
  piezasNoAnidadas: PiezaNoAnidada[];
}

export const DESPIECE_PART_COLORS = [
  '#DBEAFE', // soft blue
  '#DCFCE7', // soft green
  '#FEF3C7', // soft amber
  '#E0F2FE', // sky
  '#F3E8FF', // lavender
  '#FFE4E6', // rose
  '#CCFBF1', // teal tint
];

export const EJEMPLO_MDF_15MM_PIEZAS: DespiecePiece[] = [
  {
    id: 'mdf-p1',
    pieceName: 'Lateral Izquierdo',
    materialName: 'MDF 15mm (Tablero Carpintería)',
    quantity: 2,
    lengthMm: 1800,
    widthMm: 500,
    thicknessMm: 15,
    respectGrain: true,
    edges: { l1: true, l2: false, a1: true, a2: true },
    edgeTypes: { l1: 'grueso_2mm', l2: 'none', a1: 'delgado_045', a2: 'delgado_045' },
  },
  {
    id: 'mdf-p2',
    pieceName: 'Tapa Superior',
    materialName: 'MDF 15mm (Tablero Carpintería)',
    quantity: 1,
    lengthMm: 1200,
    widthMm: 500,
    thicknessMm: 15,
    respectGrain: true,
    edges: { l1: true, l2: true, a1: true, a2: true },
    edgeTypes: { l1: 'grueso_2mm', l2: 'delgado_045', a1: 'grueso_2mm', a2: 'grueso_2mm' },
  },
  {
    id: 'mdf-p3',
    pieceName: 'Entrepaño Fijo',
    materialName: 'MDF 15mm (Tablero Carpintería)',
    quantity: 4,
    lengthMm: 600,
    widthMm: 400,
    thicknessMm: 15,
    respectGrain: true,
    edges: { l1: true, l2: false, a1: false, a2: false },
    edgeTypes: { l1: 'grueso_2mm', l2: 'none', a1: 'none', a2: 'none' },
  },
  {
    id: 'mdf-p4',
    pieceName: 'Fondo Delgado',
    materialName: 'MDF 15mm (Tablero Carpintería)',
    quantity: 2,
    lengthMm: 900,
    widthMm: 600,
    thicknessMm: 15,
    respectGrain: false,
    edges: { l1: false, l2: false, a1: false, a2: false },
    edgeTypes: { l1: 'none', l2: 'none', a1: 'none', a2: 'none' },
  },
];

interface PiezaExpandida {
  id: string;
  partIndex: number;
  etiqueta: string;
  largo: number;
  ancho: number;
  rotacionPermitida: boolean;
  cantos: { l1: boolean; l2: boolean; a1: boolean; a2: boolean };
  edgeTypes: EdgeBandMap;
  fillColor: string;
}

interface TableroEnTrabajo {
  numero: number;
  origen: 'retal_bodega' | 'lamina_nueva';
  retalOrigenId?: string;
  ubicacionEstante?: string;
  widthMm: number;
  heightMm: number;
  trimMm: number;
  piezasColocadas: PiezaColocada[];
  espaciosLibres: EspacioLibre[];
  cortesGuillotina: CorteGuillotina[];
}

export class OptimizadorCorteTableros {
  public readonly largoTablero: number;
  public readonly anchoTablero: number;
  public readonly material: string;
  public readonly kerf: number;
  public readonly trimMarginMm: number;
  public readonly umbralRetalUtil: number;
  public readonly preferenciaPrimerCorte: PreferenciaPrimerCorte;
  public readonly usarRetalesPrimero: boolean;
  public readonly retalesDisponibles: RetalDisponibleInput[];
  public readonly despunteCantoMm: number;
  public readonly costoLamNuevo: number;
  public readonly bloquearVetaTablero: boolean;

  constructor({
    largoTablero = 2440,
    anchoTablero = 1830,
    material = 'MDF 15mm',
    kerf = 4,
    trimMarginMm = 0,
    umbralRetalUtil = 300,
    preferenciaPrimerCorte = 'auto',
    usarRetalesPrimero = true,
    retalesDisponibles = [],
    despunteCantoMm = 40,
    costoLamNuevo = 0,
    bloquearVetaTablero = false,
  }: OptimizadorConfig = {}) {
    this.largoTablero = Math.max(200, largoTablero);
    this.anchoTablero = Math.max(200, anchoTablero);
    this.material = material;
    this.kerf = Math.max(0, kerf);
    this.trimMarginMm = Math.max(0, trimMarginMm);
    this.umbralRetalUtil = Math.max(50, umbralRetalUtil);
    this.preferenciaPrimerCorte = preferenciaPrimerCorte;
    this.usarRetalesPrimero = usarRetalesPrimero;
    this.retalesDisponibles = retalesDisponibles;
    this.despunteCantoMm = Math.max(0, despunteCantoMm);
    this.costoLamNuevo = Math.max(0, costoLamNuevo);
    this.bloquearVetaTablero = Boolean(bloquearVetaTablero);
  }

  public static fromDespiecePieces(pieces: DespiecePiece[]): PiezaCorteInput[] {
    return pieces.map((p, idx) => {
      const et = getPieceEdgeTypes(p);
      return {
        id: p.id,
        partIndex: idx + 1,
        etiqueta: p.pieceName || `Pieza ${idx + 1}`,
        largoMm: Math.max(10, p.lengthMm),
        anchoMm: Math.max(10, p.widthMm),
        cantidad: Math.max(0, Math.floor(p.quantity)),
        girarVeta: !p.respectGrain,
        cantos: edgeTypesToBooleans(et),
        edgeTypes: et,
        fillColor: DESPIECE_PART_COLORS[idx % DESPIECE_PART_COLORS.length],
      };
    });
  }

  private hayColisionConColocadas(
    tablero: TableroEnTrabajo,
    x: number,
    y: number,
    w: number,
    h: number
  ): boolean {
    const eps = 0.05;
    const minX = tablero.trimMm;
    const minY = tablero.trimMm;
    const maxX = tablero.widthMm - tablero.trimMm;
    const maxY = tablero.heightMm - tablero.trimMm;

    if (
      x < minX - eps ||
      y < minY - eps ||
      x + w > maxX + eps ||
      y + h > maxY + eps
    ) {
      return true;
    }

    const gap = Math.max(0, this.kerf - 0.1);
    for (const p of tablero.piezasColocadas) {
      const sepX = x + w + gap <= p.x + eps || p.x + p.w + gap <= x + eps;
      const sepY = y + h + gap <= p.y + eps || p.y + p.h + gap <= y + eps;
      if (!sepX && !sepY) {
        return true;
      }
    }
    return false;
  }

  private intentarColocarEnTablero(
    tablero: TableroEnTrabajo,
    pieza: PiezaExpandida
  ): boolean {
    const rotacionHabilitada = !this.bloquearVetaTablero && pieza.rotacionPermitida;

    for (let i = 0; i < tablero.espaciosLibres.length; i++) {
      const esp = tablero.espaciosLibres[i];

      const cabeNormalGeom = pieza.largo <= esp.w + 0.01 && pieza.ancho <= esp.h + 0.01;
      const cabeRotadaGeom =
        rotacionHabilitada &&
        pieza.largo !== pieza.ancho &&
        pieza.ancho <= esp.w + 0.01 &&
        pieza.largo <= esp.h + 0.01;

      const cabeNormal =
        cabeNormalGeom &&
        !this.hayColisionConColocadas(tablero, esp.x, esp.y, pieza.largo, pieza.ancho);
      const cabeRotada =
        cabeRotadaGeom &&
        !this.hayColisionConColocadas(tablero, esp.x, esp.y, pieza.ancho, pieza.largo);

      if (!cabeNormal && !cabeRotada) continue;

      let rotada = false;
      if (cabeNormal && cabeRotada) {
        const minNormal = Math.min(esp.w - pieza.largo, esp.h - pieza.ancho);
        const minRotada = Math.min(esp.w - pieza.ancho, esp.h - pieza.largo);
        rotada = minRotada < minNormal;
      } else if (cabeRotada) {
        rotada = true;
      }

      const wColocar = rotada ? pieza.ancho : pieza.largo;
      const hColocar = rotada ? pieza.largo : pieza.ancho;

      tablero.piezasColocadas.push({
        id: pieza.id,
        partIndex: pieza.partIndex,
        etiqueta: pieza.etiqueta,
        x: Math.round(esp.x * 10) / 10,
        y: Math.round(esp.y * 10) / 10,
        w: wColocar,
        h: hColocar,
        rotada,
        vetaFija: !rotacionHabilitada,
        cantos: pieza.cantos,
        edgeTypes: pieza.edgeTypes,
        fillColor: pieza.fillColor,
      });

      tablero.espaciosLibres.splice(i, 1);

      const sobraDerechaW = esp.w - wColocar - this.kerf;
      const sobraAbajoH = esp.h - hColocar - this.kerf;
      const necesitaCorteVertical = wColocar < esp.w - 0.5;
      const necesitaCorteHorizontal = hColocar < esp.h - 0.5;

      // Decide guillotine through-cut direction
      let usarVerticalPrimero = false;
      if (this.preferenciaPrimerCorte === 'vertical') {
        usarVerticalPrimero = true;
      } else if (this.preferenciaPrimerCorte === 'horizontal') {
        usarVerticalPrimero = false;
      } else {
        const maxAreaHorizontal = Math.max(
          sobraDerechaW > 0 ? sobraDerechaW * hColocar : 0,
          sobraAbajoH > 0 ? esp.w * sobraAbajoH : 0
        );
        const maxAreaVertical = Math.max(
          sobraDerechaW > 0 ? sobraDerechaW * esp.h : 0,
          sobraAbajoH > 0 ? wColocar * sobraAbajoH : 0
        );
        usarVerticalPrimero = maxAreaVertical > maxAreaHorizontal;
      }

      const registrarCorte = (
        orientacion: 'vertical' | 'horizontal',
        coordenadaMm: number,
        desdeMm: number,
        hastaMm: number,
        medidaGuiaMm: number
      ) => {
        const paso = tablero.cortesGuillotina.length + 1;
        const tipoTxt = orientacion === 'vertical' ? 'Transversal (V)' : 'Longitudinal (H)';
        tablero.cortesGuillotina.push({
          paso,
          orientacion,
          coordenadaMm: Math.round(coordenadaMm),
          desdeMm: Math.round(desdeMm),
          hastaMm: Math.round(hastaMm),
          medidaGuiaMm: Math.round(medidaGuiaMm),
          etiqueta: `C${paso} · ${tipoTxt} a ${Math.round(medidaGuiaMm)} mm`,
        });
      };

      if (usarVerticalPrimero) {
        // 1) Through vertical cut across full height of sub-region `esp`
        if (necesitaCorteVertical) {
          registrarCorte(
            'vertical',
            esp.x + wColocar + this.kerf / 2,
            esp.y,
            esp.y + esp.h,
            wColocar
          );
        }
        // 2) Secondary horizontal cut across strip width `wColocar`
        if (necesitaCorteHorizontal) {
          registrarCorte(
            'horizontal',
            esp.y + hColocar + this.kerf / 2,
            esp.x,
            esp.x + wColocar,
            hColocar
          );
        }

        if (sobraDerechaW > 0) {
          tablero.espaciosLibres.push({
            x: esp.x + wColocar + this.kerf,
            y: esp.y,
            w: sobraDerechaW,
            h: esp.h,
          });
        }
        if (sobraAbajoH > 0) {
          tablero.espaciosLibres.push({
            x: esp.x,
            y: esp.y + hColocar + this.kerf,
            w: wColocar,
            h: sobraAbajoH,
          });
        }
      } else {
        // 1) Through horizontal cut across full width of sub-region `esp`
        if (necesitaCorteHorizontal) {
          registrarCorte(
            'horizontal',
            esp.y + hColocar + this.kerf / 2,
            esp.x,
            esp.x + esp.w,
            hColocar
          );
        }
        // 2) Secondary vertical cut across strip height `hColocar`
        if (necesitaCorteVertical) {
          registrarCorte(
            'vertical',
            esp.x + wColocar + this.kerf / 2,
            esp.y,
            esp.y + hColocar,
            wColocar
          );
        }

        if (sobraDerechaW > 0) {
          tablero.espaciosLibres.push({
            x: esp.x + wColocar + this.kerf,
            y: esp.y,
            w: sobraDerechaW,
            h: hColocar,
          });
        }
        if (sobraAbajoH > 0) {
          tablero.espaciosLibres.push({
            x: esp.x,
            y: esp.y + hColocar + this.kerf,
            w: esp.w,
            h: sobraAbajoH,
          });
        }
      }

      tablero.espaciosLibres.sort((a, b) => a.w * a.h - b.w * b.h);
      return true;
    }

    return false;
  }

  private ejecutarSoloLaminasNuevas(piezasAColocar: PiezaExpandida[]): number {
    const usableW = Math.max(100, this.largoTablero - this.trimMarginMm * 2);
    const usableH = Math.max(100, this.anchoTablero - this.trimMarginMm * 2);
    const tabs: TableroEnTrabajo[] = [];

    for (const pieza of piezasAColocar) {
      const cabeNormal = pieza.largo <= usableW && pieza.ancho <= usableH;
      const cabeRotada =
        pieza.rotacionPermitida && pieza.ancho <= usableW && pieza.largo <= usableH;
      if (!cabeNormal && !cabeRotada) continue;

      let ok = false;
      for (const tab of tabs) {
        if (this.intentarColocarEnTablero(tab, pieza)) {
          ok = true;
          break;
        }
      }
      if (!ok) {
        const nuevo: TableroEnTrabajo = {
          numero: tabs.length + 1,
          origen: 'lamina_nueva',
          widthMm: this.largoTablero,
          heightMm: this.anchoTablero,
          trimMm: this.trimMarginMm,
          piezasColocadas: [],
          espaciosLibres: [
            { x: this.trimMarginMm, y: this.trimMarginMm, w: usableW, h: usableH },
          ],
          cortesGuillotina: [],
        };
        if (this.intentarColocarEnTablero(nuevo, pieza)) {
          tabs.push(nuevo);
        }
      }
    }
    return tabs.length;
  }

  public ejecutarOptimizacion(
    listaPiezas: PiezaCorteInput[],
    ordenTrabajoId = 'OT-MANUAL'
  ): ReporteOptimizacionTableros {
    const usableW = Math.max(100, this.largoTablero - this.trimMarginMm * 2);
    const usableH = Math.max(100, this.anchoTablero - this.trimMarginMm * 2);

    // 1. Expand pieces by quantity & compute exact 0.45mm vs 2mm edge banding + trim allowance (despunte)
    const piezasAColocar: PiezaExpandida[] = [];
    let tapacanto045Mm = 0;
    let tapacanto2mmMm = 0;
    let despunteTotalMm = 0;

    listaPiezas.forEach((p, idx) => {
      const qty = Math.max(0, Math.floor(p.cantidad));
      const et: EdgeBandMap = p.edgeTypes
        ? {
            l1: normalizeEdgeBand(p.edgeTypes.l1),
            l2: normalizeEdgeBand(p.edgeTypes.l2),
            a1: normalizeEdgeBand(p.edgeTypes.a1),
            a2: normalizeEdgeBand(p.edgeTypes.a2),
          }
        : {
            l1: normalizeEdgeBand(p.cantos?.l1),
            l2: normalizeEdgeBand(p.cantos?.l2),
            a1: normalizeEdgeBand(p.cantos?.a1),
            a2: normalizeEdgeBand(p.cantos?.a2),
          };
      const cantosBool = edgeTypesToBooleans(et);
      const color = p.fillColor || DESPIECE_PART_COLORS[idx % DESPIECE_PART_COLORS.length];

      const addSide = (band: EdgeBandType, lenMm: number) => {
        if (band === 'none') return;
        const withDespunte = (lenMm + this.despunteCantoMm) * qty;
        despunteTotalMm += this.despunteCantoMm * qty;
        if (band === 'grueso_2mm') {
          tapacanto2mmMm += withDespunte;
        } else {
          tapacanto045Mm += withDespunte;
        }
      };

      addSide(et.l1, p.largoMm);
      addSide(et.l2, p.largoMm);
      addSide(et.a1, p.anchoMm);
      addSide(et.a2, p.anchoMm);

      for (let i = 0; i < qty; i++) {
        piezasAColocar.push({
          id: `${p.id}-${i + 1}`,
          partIndex: p.partIndex,
          etiqueta: p.etiqueta,
          largo: Math.max(10, p.largoMm),
          ancho: Math.max(10, p.anchoMm),
          rotacionPermitida: this.bloquearVetaTablero ? false : (p.girarVeta ?? true),
          cantos: cantosBool,
          edgeTypes: et,
          fillColor: color,
        });
      }
    });

    piezasAColocar.sort((a, b) => b.largo * b.ancho - a.largo * a.ancho);

    const tablerosEnTrabajo: TableroEnTrabajo[] = [];
    const piezasNoAnidadas: PiezaNoAnidada[] = [];
    let piezasPendientes: PiezaExpandida[] = [...piezasAColocar];

    // 2A. PHASE 1 — SMART OFFCUT PRIORITIZATION (Live Warehouse Offcuts First)
    if (this.usarRetalesPrimero && this.retalesDisponibles.length > 0 && piezasPendientes.length > 0) {
      // Sort available offcuts smallest-to-largest area so small pieces consume small offcuts first
      const retalesOrdenados = [...this.retalesDisponibles]
        .filter((r) => r.largoMm >= 100 && r.anchoMm >= 100)
        .sort((a, b) => a.largoMm * a.anchoMm - b.largoMm * b.anchoMm);

      const respetarVetaEnRetales =
        this.bloquearVetaTablero || piezasPendientes.some((p) => !p.rotacionPermitida);

      for (const retal of retalesOrdenados) {
        if (piezasPendientes.length === 0) break;
        // Respetar el eje original de veta del retal (largoMm × anchoMm) cuando hay piezas con veta fija
        const rw = respetarVetaEnRetales ? retal.largoMm : Math.max(retal.largoMm, retal.anchoMm);
        const rh = respetarVetaEnRetales ? retal.anchoMm : Math.min(retal.largoMm, retal.anchoMm);

        const tableroRetal: TableroEnTrabajo = {
          numero: tablerosEnTrabajo.length + 1,
          origen: 'retal_bodega',
          retalOrigenId: retal.id,
          ubicacionEstante: retal.locationShelf,
          widthMm: rw,
          heightMm: rh,
          trimMm: 0,
          piezasColocadas: [],
          espaciosLibres: [{ x: 0, y: 0, w: rw, h: rh }],
          cortesGuillotina: [],
        };

        const noUbicadasEnRetal: PiezaExpandida[] = [];
        for (const pieza of piezasPendientes) {
          if (!this.intentarColocarEnTablero(tableroRetal, pieza)) {
            noUbicadasEnRetal.push(pieza);
          }
        }

        if (tableroRetal.piezasColocadas.length > 0) {
          tablerosEnTrabajo.push(tableroRetal);
          piezasPendientes = noUbicadasEnRetal;
        }
      }
    }

    // 2B. PHASE 2 — NEW FULL BOARDS (Guillotine Through-Cuts)
    const laminasNuevasTrabajo: TableroEnTrabajo[] = [];

    const crearNuevaLamina = (): TableroEnTrabajo => ({
      numero: tablerosEnTrabajo.length + laminasNuevasTrabajo.length + 1,
      origen: 'lamina_nueva',
      widthMm: this.largoTablero,
      heightMm: this.anchoTablero,
      trimMm: this.trimMarginMm,
      piezasColocadas: [],
      espaciosLibres: [
        {
          x: this.trimMarginMm,
          y: this.trimMarginMm,
          w: usableW,
          h: usableH,
        },
      ],
      cortesGuillotina: [],
    });

    for (const pieza of piezasPendientes) {
      const cabeEnTableroNormal = pieza.largo <= usableW && pieza.ancho <= usableH;
      const cabeEnTableroRotada =
        pieza.rotacionPermitida && pieza.ancho <= usableW && pieza.largo <= usableH;

      if (!cabeEnTableroNormal && !cabeEnTableroRotada) {
        piezasNoAnidadas.push({
          id: pieza.id,
          partIndex: pieza.partIndex,
          etiqueta: pieza.etiqueta,
          largoMm: pieza.largo,
          anchoMm: pieza.ancho,
          motivo: pieza.rotacionPermitida
            ? `Excede área útil del tablero (${usableW}×${usableH} mm)`
            : `Excede tablero respetando veta fija (${usableW}×${usableH} mm)`,
        });
        continue;
      }

      let colocada = false;
      for (const tablero of laminasNuevasTrabajo) {
        if (this.intentarColocarEnTablero(tablero, pieza)) {
          colocada = true;
          break;
        }
      }

      if (!colocada) {
        const nuevo = crearNuevaLamina();
        if (this.intentarColocarEnTablero(nuevo, pieza)) {
          laminasNuevasTrabajo.push(nuevo);
        } else {
          piezasNoAnidadas.push({
            id: pieza.id,
            partIndex: pieza.partIndex,
            etiqueta: pieza.etiqueta,
            largoMm: pieza.largo,
            anchoMm: pieza.ancho,
            motivo: 'No fue posible anidar en tablero disponible',
          });
        }
      }
    }

    const todosTablerosTrabajo = [...tablerosEnTrabajo, ...laminasNuevasTrabajo].map((t, idx) => ({
      ...t,
      numero: idx + 1,
    }));

    // 3. Classify free spaces into Useful Retales (>= umbralRetalUtil) vs Waste
    const retalesGenerados: RetalUtilGenerado[] = [];
    let areaUsadaTotalMm2 = 0;
    let areaRetalesTotalMm2 = 0;
    let areaTotalConsumidaMm2 = 0;
    let largoCorteTotalMm = 0;
    let areaRescatadaEnRetalesMm2 = 0;

    const tableros: TableroOptimizado[] = todosTablerosTrabajo.map((tab, idx) => {
      const areaEsteTableroMm2 = tab.widthMm * tab.heightMm;
      const retalesUtiles: RetalUtilGenerado[] = [];
      const desperdicioRects: EspacioLibre[] = [];
      let areaRetalesTablero = 0;

      tab.espaciosLibres.forEach((esp, eIdx) => {
        if (esp.w >= this.umbralRetalUtil && esp.h >= this.umbralRetalUtil) {
          const largoMm = Math.round(esp.w);
          const anchoMm = Math.round(esp.h);
          const areaM2 = Number(((largoMm * anchoMm) / 1_000_000).toFixed(2));
          const retal: RetalUtilGenerado = {
            id: `ret-calc-${tab.numero}-${eIdx}`,
            tableroNumero: tab.numero,
            material: this.material,
            largoMm,
            anchoMm,
            areaM2,
            ubicacionCorte: { x: Math.round(esp.x), y: Math.round(esp.y) },
          };
          retalesUtiles.push(retal);
          retalesGenerados.push(retal);
          areaRetalesTablero += esp.w * esp.h;
        } else if (esp.w >= 25 && esp.h >= 25) {
          desperdicioRects.push(esp);
        }
      });

      const areaUsadaMm2 = tab.piezasColocadas.reduce((sum, p) => sum + p.w * p.h, 0);
      const largoCorteMm =
        tab.cortesGuillotina.length > 0
          ? tab.cortesGuillotina.reduce((sum, c) => sum + Math.abs(c.hastaMm - c.desdeMm), 0)
          : tab.piezasColocadas.reduce((sum, p) => sum + p.w + p.h, 0);
      const areaDesperdicioMm2 = Math.max(0, areaEsteTableroMm2 - areaUsadaMm2 - areaRetalesTablero);

      areaTotalConsumidaMm2 += areaEsteTableroMm2;
      areaUsadaTotalMm2 += areaUsadaMm2;
      areaRetalesTotalMm2 += areaRetalesTablero;
      largoCorteTotalMm += largoCorteMm;
      if (tab.origen === 'retal_bodega') {
        areaRescatadaEnRetalesMm2 += areaUsadaMm2;
      }

      return {
        numero: tab.numero,
        sheetIndex: idx,
        origen: tab.origen,
        retalOrigenId: tab.retalOrigenId,
        ubicacionEstante: tab.ubicacionEstante,
        widthMm: tab.widthMm,
        heightMm: tab.heightMm,
        piezasColocadas: tab.piezasColocadas,
        cortesGuillotina: tab.cortesGuillotina,
        retalesUtiles,
        desperdicioRects,
        areaUsadaMm2,
        areaRetalesMm2: areaRetalesTablero,
        areaDesperdicioMm2,
        largoCorteMm,
        aprovechamientoPct:
          areaEsteTableroMm2 > 0 ? (areaUsadaMm2 / areaEsteTableroMm2) * 100 : 0,
      };
    });

    const retalesUsadosTableros = tableros.filter((t) => t.origen === 'retal_bodega');
    const laminasNuevasConsumidas = tableros.filter((t) => t.origen === 'lamina_nueva').length;
    const retalesConsumidosIds = retalesUsadosTableros
      .map((t) => t.retalOrigenId)
      .filter((id): id is string => Boolean(id));

    let laminasNuevasAhorradas = 0;
    let ahorroEstimadoRetales = 0;
    if (retalesUsadosTableros.length > 0) {
      const baselineNewSheets = this.ejecutarSoloLaminasNuevas(piezasAColocar);
      laminasNuevasAhorradas = Math.max(0, baselineNewSheets - laminasNuevasConsumidas);
      if (this.costoLamNuevo > 0) {
        if (laminasNuevasAhorradas > 0) {
          ahorroEstimadoRetales = Math.round(laminasNuevasAhorradas * this.costoLamNuevo);
        } else {
          // Proportional material area value recovered from offcuts
          const areaLamNueva = this.largoTablero * this.anchoTablero;
          ahorroEstimadoRetales = Math.round(
            (areaRescatadaEnRetalesMm2 / Math.max(1, areaLamNueva)) * this.costoLamNuevo
          );
        }
      }
    }

    const porcentajeAprovechamiento =
      areaTotalConsumidaMm2 > 0
        ? Number(((areaUsadaTotalMm2 / areaTotalConsumidaMm2) * 100).toFixed(2))
        : 0;
    const porcentajeRetalRecuperable =
      areaTotalConsumidaMm2 > 0
        ? Number(((areaRetalesTotalMm2 / areaTotalConsumidaMm2) * 100).toFixed(2))
        : 0;
    const porcentajeDesperdicio =
      areaTotalConsumidaMm2 > 0
        ? Number(
            Math.max(0, 100 - porcentajeAprovechamiento - porcentajeRetalRecuperable).toFixed(2)
          )
        : 0;

    const metrosTapacanto045 = Number((tapacanto045Mm / 1000).toFixed(2));
    const metrosTapacanto2mm = Number((tapacanto2mmMm / 1000).toFixed(2));
    const metrosDespunteIncluido = Number((despunteTotalMm / 1000).toFixed(2));

    return {
      ordenTrabajoId,
      material: this.material,
      largoTablero: this.largoTablero,
      anchoTablero: this.anchoTablero,
      kerf: this.kerf,
      trimMarginMm: this.trimMarginMm,
      umbralRetalUtil: this.umbralRetalUtil,
      despunteCantoMm: this.despunteCantoMm,
      tablerosConsumidos: tableros.length,
      laminasNuevasConsumidas,
      retalesReutilizadosCount: retalesUsadosTableros.length,
      retalesConsumidosIds,
      laminasNuevasAhorradas,
      ahorroEstimadoRetales,
      piezasColocadasTotal: tableros.reduce((s, t) => s + t.piezasColocadas.length, 0),
      porcentajeAprovechamiento,
      porcentajeRetalRecuperable,
      porcentajeDesperdicio,
      metrosCorteLineal: Number((largoCorteTotalMm / 1000).toFixed(2)),
      metrosTapacanto: Number((metrosTapacanto045 + metrosTapacanto2mm).toFixed(2)),
      metrosTapacanto045,
      metrosTapacanto2mm,
      metrosDespunteIncluido,
      areaRetalesTotalM2: Number((areaRetalesTotalMm2 / 1_000_000).toFixed(2)),
      retalesGenerados,
      tableros,
      piezasNoAnidadas,
    };
  }
}

/**
 * Detecta los IDs de piezas que se superponen físicamente o violan el kerf de disco en un mismo tablero.
 */
export function detectarColisionesPiezas(piezas: PiezaColocada[], kerf = 0): Set<string> {
  const colisiones = new Set<string>();
  const eps = 0.5;
  const kerfClearance = Math.max(0, Number.isFinite(kerf) ? kerf - 0.1 : 0);
  for (let i = 0; i < piezas.length; i++) {
    const a = piezas[i];
    for (let j = i + 1; j < piezas.length; j++) {
      const b = piezas[j];
      const overlapX =
        a.x + eps < b.x + b.w + kerfClearance && a.x + a.w + kerfClearance > b.x + eps;
      const overlapY =
        a.y + eps < b.y + b.h + kerfClearance && a.y + a.h + kerfClearance > b.y + eps;
      if (overlapX && overlapY) {
        colisiones.add(a.id);
        colisiones.add(b.id);
      }
    }
  }
  return colisiones;
}

/**
 * Recalcula dinámicamente los retales útiles (>= umbralRetalUtil) en tiempo real
 * cuando el usuario mueve o rota piezas libremente sobre el tablero 2D.
 */
export function recalcularRetalesEnTableroManual(
  piezas: PiezaColocada[],
  widthMm: number,
  heightMm: number,
  trimMarginMm: number,
  kerf: number,
  umbralRetalUtil: number,
  material: string,
  tableroNumero: number
): RetalUtilGenerado[] {
  const minX = trimMarginMm;
  const maxX = Math.max(minX + 10, widthMm - trimMarginMm);
  const minY = trimMarginMm;
  const maxY = Math.max(minY + 10, heightMm - trimMarginMm);

  const xsSet = new Set<number>([minX, maxX]);
  const ysSet = new Set<number>([minY, maxY]);

  piezas.forEach((p) => {
    const x1 = Math.max(minX, Math.min(maxX, Math.round(p.x)));
    const x2 = Math.max(minX, Math.min(maxX, Math.round(p.x + p.w + kerf)));
    const y1 = Math.max(minY, Math.min(maxY, Math.round(p.y)));
    const y2 = Math.max(minY, Math.min(maxY, Math.round(p.y + p.h + kerf)));
    xsSet.add(x1);
    xsSet.add(x2);
    ysSet.add(y1);
    ysSet.add(y2);
  });

  const xs = Array.from(xsSet).sort((a, b) => a - b);
  const ys = Array.from(ysSet).sort((a, b) => a - b);
  const cols = xs.length - 1;
  const rows = ys.length - 1;
  if (cols <= 0 || rows <= 0) return [];

  const occupied: boolean[][] = Array.from({ length: rows }, (_, r) => {
    const cy = (ys[r] + ys[r + 1]) / 2;
    return Array.from({ length: cols }, (_, c) => {
      const cx = (xs[c] + xs[c + 1]) / 2;
      for (const p of piezas) {
        if (cx >= p.x && cx <= p.x + p.w + kerf && cy >= p.y && cy <= p.y + p.h + kerf) {
          return true;
        }
      }
      return false;
    });
  });

  const retales: RetalUtilGenerado[] = [];

  for (let pass = 0; pass < 8; pass++) {
    let bestArea = 0;
    let bestBounds: { r1: number; r2: number; c1: number; c2: number } | null = null;

    for (let r1 = 0; r1 < rows; r1++) {
      for (let c1 = 0; c1 < cols; c1++) {
        if (occupied[r1][c1]) continue;
        let maxC = cols;
        for (let r2 = r1; r2 < rows; r2++) {
          let c2 = c1;
          while (c2 < maxC && !occupied[r2][c2]) {
            c2++;
          }
          maxC = c2;
          if (maxC <= c1) break;
          const w = xs[maxC] - xs[c1];
          const h = ys[r2 + 1] - ys[r1];
          if (w >= umbralRetalUtil && h >= umbralRetalUtil) {
            const area = w * h;
            if (area > bestArea) {
              bestArea = area;
              bestBounds = { r1, r2, c1, c2: maxC - 1 };
            }
          }
        }
      }
    }

    if (!bestBounds) break;

    const rx = xs[bestBounds.c1];
    const ry = ys[bestBounds.r1];
    const rw = Math.round(xs[bestBounds.c2 + 1] - rx);
    const rh = Math.round(ys[bestBounds.r2 + 1] - ry);

    retales.push({
      id: `ret-man-${tableroNumero}-${pass}`,
      tableroNumero,
      material,
      largoMm: rw,
      anchoMm: rh,
      areaM2: Number(((rw * rh) / 1_000_000).toFixed(2)),
      ubicacionCorte: { x: Math.round(rx), y: Math.round(ry) },
    });

    for (let r = bestBounds.r1; r <= bestBounds.r2; r++) {
      for (let c = bestBounds.c1; c <= bestBounds.c2; c++) {
        occupied[r][c] = true;
      }
    }
  }

  return retales;
}
