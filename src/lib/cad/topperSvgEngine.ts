import opentype from 'opentype.js';
import paper from 'paper';

export type TopperFontKey = 'pacifico' | 'lobster' | 'grandhotel';
export type NestingMode = 'optimal' | 'flip' | 'upright';
export type StrokeOutputMode =
  | 'fill'
  | 'cut_black'
  | 'cut_blue'
  | 'cut_red'
  | 'cut_green'
  | 'cut_yellow'
  | 'cut_orange';
export type TraceMode = 'auto' | 'color' | 'adaptive';
export type ImageDetailMode = 'engrave' | 'cut' | 'silhouette';
export type DimType = 'width' | 'height';
export type ReligiousShapeType = 'cross' | 'crossDove' | 'chalice';

export interface TopperDesign {
  uid: string;
  id: string;
  label: string;
  type: 'text' | 'shape' | 'image' | 'svg';
  lines?: string[];
  lineScale?: [number, number];
  shape?: ReligiousShapeType;
  imageEl?: HTMLImageElement;
  thumbUrl?: string;
  svgRaw?: string;
  dimType: DimType;
  targetMm: number;
  hasStick: boolean;
  qty: number;
  instruction: string;
  traceMode?: TraceMode;
  detailMode?: ImageDetailMode;
  detailSensitivity?: number;
  minDetailAreaMm2?: number;
  threshold?: number | null;
  autoThreshold?: number;
  smoothness?: number;
  invert?: boolean;
  solidSilhouette?: boolean;
  bridgeIslands?: boolean;
}

export interface BuiltTopperPiece {
  uid: string;
  id: string;
  label: string;
  qty: number;
  specText: string;
  bodyWidthMm: number;
  bodyHeightMm: number;
  isSingleSolid: boolean;
  item: paper.PathItem;
  detailItem?: paper.PathItem | null;
}

interface BitmaskRow {
  y: number;
  words: Uint32Array;
}

export interface PieceBitmaskVariant {
  angleDeg: number;
  rotD: string;
  detailRotD?: string;
  width: number;
  height: number;
  cW: number;
  cH: number;
  pad: number;
  wordsPerRow: number;
  exactRows: BitmaskRow[];
  marginRows: BitmaskRow[];
}

export interface PlacedTopperPiece {
  piece: BuiltTopperPiece;
  copyIndex: number;
  variant: PieceBitmaskVariant;
  x: number;
  y: number;
}

export interface NestingLayoutResult {
  placed: PlacedTopperPiece[];
  sheetWidthMm: number;
  sheetHeightMm: number;
  savedPct: number;
}

export interface FontConfigEntry {
  name: string;
  tracking: number;
  urls: string[];
}

export const FONT_CATALOG: Record<TopperFontKey, FontConfigEntry> = {
  pacifico: {
    name: 'Pacifico',
    tracking: -0.025,
    urls: [
      'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/pacifico/Pacifico-Regular.ttf',
      'https://raw.githubusercontent.com/google/fonts/main/ofl/pacifico/Pacifico-Regular.ttf',
    ],
  },
  lobster: {
    name: 'Lobster',
    tracking: -0.018,
    urls: [
      'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/lobster/Lobster-Regular.ttf',
      'https://raw.githubusercontent.com/google/fonts/main/ofl/lobster/Lobster-Regular.ttf',
    ],
  },
  grandhotel: {
    name: 'Grand Hotel',
    tracking: -0.022,
    urls: [
      'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/grandhotel/GrandHotel-Regular.ttf',
      'https://raw.githubusercontent.com/google/fonts/main/ofl/grandhotel/GrandHotel-Regular.ttf',
    ],
  },
};

let _uidCounter = 1;
export function nextTopperUid(): string {
  return `d_${_uidCounter++}`;
}

export function createQuickStarterDesigns(): TopperDesign[] {
  return [
    {
      uid: nextTopperUid(),
      id: 'cruz_paloma',
      label: 'Cruz con Paloma',
      type: 'shape',
      shape: 'crossDove',
      dimType: 'height',
      targetMm: 100,
      hasStick: true,
      qty: 1,
      instruction: '10cm alto con palo',
    },
  ];
}

export function createDemoDesigns(): TopperDesign[] {
  return [
    { uid: nextTopperUid(), id: 'emiliano', label: 'Emiliano', type: 'text', lines: ['Emiliano'], dimType: 'width', targetMm: 120, hasStick: true, qty: 1, instruction: '12cm ancho con palo' },
    { uid: nextTopperUid(), id: 'comunion', label: 'Mi Primera Comunión', type: 'text', lines: ['Mi Primera', 'Comunión'], dimType: 'width', targetMm: 110, hasStick: true, qty: 1, lineScale: [0.8, 1.0], instruction: '11cm ancho con palo' },
    { uid: nextTopperUid(), id: 'samuel', label: 'Samuel', type: 'text', lines: ['Samuel'], dimType: 'width', targetMm: 110, hasStick: true, qty: 1, instruction: '11cm ancho con palo' },
    { uid: nextTopperUid(), id: 'nicolas', label: 'Nicolás', type: 'text', lines: ['Nicolás'], dimType: 'width', targetMm: 100, hasStick: true, qty: 1, instruction: '10cm ancho con palo' },
    { uid: nextTopperUid(), id: 'birthday', label: 'Happy Birthday', type: 'text', lines: ['Happy', 'Birthday'], dimType: 'width', targetMm: 100, hasStick: true, qty: 1, lineScale: [0.88, 1.0], instruction: '10cm ancho con palo' },
    { uid: nextTopperUid(), id: 'celeste', label: 'Celeste', type: 'text', lines: ['Celeste'], dimType: 'width', targetMm: 80, hasStick: true, qty: 1, instruction: '8cm ancho con palo' },
    { uid: nextTopperUid(), id: 'cruz_paloma', label: 'Cruz con Paloma', type: 'shape', shape: 'crossDove', dimType: 'height', targetMm: 100, hasStick: true, qty: 1, instruction: '10cm alto con palo' },
    { uid: nextTopperUid(), id: 'cruz', label: 'Cruz', type: 'shape', shape: 'cross', dimType: 'height', targetMm: 100, hasStick: true, qty: 1, instruction: '10cm alto con palo' },
    { uid: nextTopperUid(), id: 'caliz', label: 'Cáliz', type: 'shape', shape: 'chalice', dimType: 'height', targetMm: 100, hasStick: true, qty: 1, instruction: '10cm alto con palo' },
  ];
}

export function yieldToMainThread(): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, 0);
  });
}

// ============================================================================
// ISOLATED PAPER.JS SCOPE & FONT CACHE
// ============================================================================

let sharedScope: paper.PaperScope | null = null;
const fontCache: Partial<Record<TopperFontKey, opentype.Font>> = {};

export function getPaperScope(): paper.PaperScope {
  if (!sharedScope) {
    const scope = new paper.PaperScope();
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    scope.setup(canvas);
    sharedScope = scope;
  }
  sharedScope.activate();
  return sharedScope;
}

export async function loadTopperFont(fontKey: TopperFontKey): Promise<opentype.Font> {
  const cached = fontCache[fontKey];
  if (cached) return cached;

  const entry = FONT_CATALOG[fontKey];
  let lastErr: unknown = null;
  for (const url of entry.urls) {
    try {
      const resp = await fetch(url, { mode: 'cors' });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const buf = await resp.arrayBuffer();
      const font = opentype.parse(buf);
      fontCache[fontKey] = font;
      return font;
    } catch (err) {
      lastErr = err;
    }
  }
  const msg = lastErr instanceof Error ? lastErr.message : 'sin conexión';
  throw new Error(`Error cargando tipografía ${entry.name}: ${msg}`);
}

// ============================================================================
// SAFE BOOLEAN OPERATIONS IN PAPER.JS
// ============================================================================

interface SolidIsland {
  outer: paper.Path;
  holes: paper.Path[];
}

export function safeUnite(a: paper.PathItem | null, b: paper.PathItem | null): paper.PathItem {
  const scope = getPaperScope();
  if (!a && !b) return new scope.Path({ insert: false });
  if (!a) return b!;
  if (!b) return a;

  // Fast path: if bounding boxes don't touch at all, avoid expensive Bezier boolean intersection
  if (a.bounds && b.bounds && !a.bounds.intersects(b.bounds)) {
    const combined = new scope.CompoundPath({ insert: false });
    const appendPaths = (item: paper.PathItem) => {
      if (item instanceof scope.CompoundPath) {
        item.children.forEach((c) => {
          if (c instanceof scope.Path) combined.addChild(c.clone({ insert: false }));
        });
      } else if (item instanceof scope.Path) {
        combined.addChild(item.clone({ insert: false }));
      }
    };
    appendPaths(a);
    appendPaths(b);
    return combined;
  }

  try {
    const res = a.unite(b, { insert: false });
    if (res && res.bounds && res.bounds.width > 0.01 && res.bounds.height > 0.01) {
      return res;
    }
  } catch {
    try {
      a.reorient(false, true);
      b.reorient(false, true);
      const bClone = b.clone({ insert: false });
      bClone.translate(new scope.Point(0.013, -0.011));
      const res2 = a.unite(bClone, { insert: false });
      if (res2 && res2.bounds && res2.bounds.width > 0.01) {
        res2.reorient(false, true);
        return res2;
      }
    } catch {
      // Fallback below
    }
  }

  const fallback = new scope.CompoundPath({ insert: false });
  const addPaths = (item: paper.PathItem) => {
    if (item instanceof scope.CompoundPath) {
      item.children.forEach((c) => {
        if (c instanceof scope.Path) {
          fallback.addChild(c.clone({ insert: false }));
        }
      });
    } else if (item instanceof scope.Path) {
      fallback.addChild(item.clone({ insert: false }));
    }
  };
  addPaths(a);
  addPaths(b);
  fallback.reorient(false, true);
  return fallback;
}

export function safeSubtract(base: paper.PathItem, cutout: paper.PathItem | null): paper.PathItem {
  if (!cutout) return base;
  try {
    base.reorient(false, true);
    cutout.reorient(false, true);
    const res = base.subtract(cutout, { insert: false });
    if (res && res.bounds && res.bounds.width > 0.01) {
      res.reorient(false, true);
      return res;
    }
  } catch {
    // Keep base if subtraction fails
  }
  return base;
}

export function extractSolidIslands(item: paper.PathItem): SolidIsland[] {
  const scope = getPaperScope();
  if (item instanceof scope.Path) {
    return [{ outer: item.clone({ insert: false }), holes: [] }];
  }
  const children = ((item as paper.CompoundPath).children || [])
    .filter((c): c is paper.Path => c instanceof scope.Path && c.bounds.width > 0.05 && c.bounds.height > 0.05)
    .map((c) => c.clone({ insert: false }));

  children.sort((p, q) => Math.abs(q.area) - Math.abs(p.area));

  const islands: SolidIsland[] = [];
  for (const path of children) {
    let parentIsland: SolidIsland | null = null;
    const testPt = path.interiorPoint || path.bounds.center;
    for (const isl of islands) {
      if (isl.outer.bounds.contains(path.bounds) && isl.outer.contains(testPt)) {
        parentIsland = isl;
        break;
      }
    }
    if (parentIsland) {
      parentIsland.holes.push(path);
    } else {
      islands.push({ outer: path, holes: [] });
    }
  }
  return islands;
}

function islandToItem(island: SolidIsland): paper.PathItem {
  const scope = getPaperScope();
  if (island.holes.length === 0) {
    const p = island.outer.clone({ insert: false });
    p.reorient(false, true);
    return p;
  }
  const cp = new scope.CompoundPath({ insert: false });
  cp.addChild(island.outer.clone({ insert: false }));
  island.holes.forEach((h) => cp.addChild(h.clone({ insert: false })));
  cp.reorient(false, true);
  return cp;
}

export function ensureSingleSolidPiece(item: paper.PathItem, bridgeWidth = 2.0): paper.PathItem {
  const scope = getPaperScope();
  let current = item;
  for (let pass = 0; pass < 8; pass++) {
    const islands = extractSolidIslands(current);
    if (islands.length <= 1) break;

    const main = islands[0];
    const detached = islands[1];

    let bestDist = Infinity;
    let bestP1 = main.outer.bounds.center;
    let bestP2 = detached.outer.bounds.center;

    const samples = Math.min(24, Math.max(12, Math.round(detached.outer.length / 2.2)));
    for (let i = 0; i < samples; i++) {
      const ptOnDetached = detached.outer.getPointAt((detached.outer.length * i) / samples);
      if (!ptOnDetached) continue;
      const nearestOnMain = main.outer.getNearestPoint(ptOnDetached);
      if (!nearestOnMain) continue;
      const d = ptOnDetached.getDistance(nearestOnMain);
      if (d < bestDist) {
        bestDist = d;
        bestP1 = nearestOnMain;
        bestP2 = ptOnDetached;
      }
    }

    const isSmallAccent =
      Math.abs(detached.outer.area) < Math.abs(main.outer.area) * 0.08 &&
      detached.outer.bounds.bottom <= main.outer.bounds.center.y;

    if (isSmallAccent && bestDist < 8) {
      const dir = bestP1.subtract(bestP2).normalize();
      const moveVec = dir.multiply(bestDist + 0.95);
      const movedDetached = islandToItem(detached);
      movedDetached.translate(moveVec);

      let rebuilt: paper.PathItem = islandToItem(main);
      for (let k = 2; k < islands.length; k++) {
        rebuilt = safeUnite(rebuilt, islandToItem(islands[k]));
      }
      current = safeUnite(rebuilt, movedDetached);
    } else {
      const dir = bestP2.subtract(bestP1).normalize();
      const pStart = bestP1.subtract(dir.multiply(1.0));
      const pEnd = bestP2.add(dir.multiply(1.0));
      const perp = new scope.Point(-dir.y, dir.x).multiply(bridgeWidth / 2);

      const bridge = new scope.Path({
        segments: [
          pStart.add(perp),
          pEnd.add(perp),
          pEnd.subtract(perp),
          pStart.subtract(perp),
        ],
        closed: true,
        insert: false,
      });
      current = safeUnite(current, bridge);
    }
  }
  return current;
}

// ============================================================================
// WELDED CALLIGRAPHIC TEXT TOPPERS
// ============================================================================

function buildTextLineVector(
  font: opentype.Font,
  text: string,
  fontSize: number,
  trackingRatio: number
): paper.PathItem {
  const scope = getPaperScope();
  const glyphs = font.stringToGlyphs(text);
  let cursorX = 0;
  let lineUnion: paper.PathItem | null = null;
  let prevGlyph: opentype.Glyph | null = null;
  let currentWordUnion: paper.PathItem | null = null;

  const scale = fontSize / font.unitsPerEm;
  const trackingPx = fontSize * trackingRatio;

  for (let i = 0; i < glyphs.length; i++) {
    const g = glyphs[i];
    const ch = text[i];

    if (prevGlyph) {
      const kern = font.getKerningValue(prevGlyph, g);
      cursorX += kern * scale;
    }

    if (ch === ' ') {
      if (currentWordUnion) {
        lineUnion = lineUnion ? safeUnite(lineUnion, currentWordUnion) : currentWordUnion;
        currentWordUnion = null;
      }
      cursorX += (g.advanceWidth || 0) * scale * 0.72;
      prevGlyph = g;
      continue;
    }

    const pathObj = g.getPath(cursorX, 0, fontSize);
    const dStr = pathObj.toPathData(3);

    if (dStr && dStr.length > 4) {
      let glyphItem: paper.PathItem = new scope.CompoundPath({ pathData: dStr, insert: false });
      glyphItem.reorient(false, true);

      // Weld floating dots/accents (i, í, á, ó, ñ) smoothly to letter body
      const gIslands = extractSolidIslands(glyphItem);
      if (gIslands.length > 1) {
        const mainG = gIslands[0];
        let weldedGlyph: paper.PathItem = islandToItem(mainG);
        for (let k = 1; k < gIslands.length; k++) {
          const dot = gIslands[k];
          const dotItem = islandToItem(dot);
          let minD = Infinity;
          let nearestM = mainG.outer.bounds.center;
          let nearestD = dot.outer.bounds.center;
          for (let s = 0; s < 20; s++) {
            const pt = dot.outer.getPointAt((dot.outer.length * s) / 20);
            if (!pt) continue;
            const nm = mainG.outer.getNearestPoint(pt);
            if (!nm) continue;
            const dist = pt.getDistance(nm);
            if (dist < minD) {
              minD = dist;
              nearestM = nm;
              nearestD = pt;
            }
          }
          if (minD > 0.05 && minD < fontSize * 0.35) {
            const v = nearestM.subtract(nearestD).normalize().multiply(minD + fontSize * 0.028);
            dotItem.translate(v);
          }
          weldedGlyph = safeUnite(weldedGlyph, dotItem);
        }
        glyphItem = weldedGlyph;
      }

      // Guarantee each letter in a word touches the previous letter solidly
      if (currentWordUnion) {
        const overlaps =
          glyphItem.intersects(currentWordUnion) ||
          currentWordUnion.contains(glyphItem.bounds.center);
        if (!overlaps) {
          const maxShift = fontSize * 0.16;
          let shifted = 0;
          const step = fontSize * 0.012;
          while (shifted < maxShift) {
            glyphItem.translate(new scope.Point(-step, 0));
            cursorX -= step;
            shifted += step;
            if (glyphItem.intersects(currentWordUnion)) {
              const extra = fontSize * 0.018;
              glyphItem.translate(new scope.Point(-extra, 0));
              cursorX -= extra;
              break;
            }
          }
        }
        currentWordUnion = safeUnite(currentWordUnion, glyphItem);
      } else {
        currentWordUnion = glyphItem;
      }
    }

    cursorX += (g.advanceWidth || 0) * scale + trackingPx;
    prevGlyph = g;
  }

  if (currentWordUnion) {
    lineUnion = lineUnion ? safeUnite(lineUnion, currentWordUnion) : currentWordUnion;
  }
  if (!lineUnion) {
    throw new Error(`No se pudieron generar trazos para "${text}".`);
  }
  return lineUnion;
}

export function buildTextTopper(
  spec: TopperDesign,
  font: opentype.Font,
  fontConfig: FontConfigEntry,
  stickLenMm: number
): BuiltTopperPiece {
  const scope = getPaperScope();
  const baseFontSize = 100;
  const lines = spec.lines && spec.lines.length ? spec.lines : [spec.label];
  let bodyItem: paper.PathItem;

  if (lines.length === 1) {
    bodyItem = buildTextLineVector(font, lines[0], baseFontSize, fontConfig.tracking);
  } else {
    const scale0 = spec.lineScale ? spec.lineScale[0] : 0.88;
    const scale1 = spec.lineScale ? spec.lineScale[1] : 1.0;

    const lineTop = buildTextLineVector(font, lines[0], baseFontSize * scale0, fontConfig.tracking);
    const lineBot = buildTextLineVector(font, lines[1], baseFontSize * scale1, fontConfig.tracking);

    const dx = lineBot.bounds.center.x - lineTop.bounds.center.x;
    lineTop.translate(new scope.Point(dx, 0));

    const startGap = lineBot.bounds.top - lineTop.bounds.bottom - 2;
    lineTop.translate(new scope.Point(0, startGap));

    // Extract top islands ONCE instead of cloning on every iteration (15x faster on mobile)
    const topIslandItems = extractSolidIslands(lineTop).map((isl) => islandToItem(isl));
    const lineBotBounds = lineBot.bounds;
    const stepY = 3.0;
    let totalDeltaY = 0;
    let overlapCount = 0;
    for (let iter = 0; iter < 22; iter++) {
      const allTouch = topIslandItems.every(
        (islItem) =>
          islItem.bounds.intersects(lineBotBounds) &&
          (islItem.intersects(lineBot) || lineBot.contains(islItem.bounds.center))
      );
      if (allTouch) {
        overlapCount++;
        if (overlapCount >= 2) break;
      }
      totalDeltaY += stepY;
      for (const islItem of topIslandItems) {
        islItem.translate(new scope.Point(0, stepY));
      }
    }
    if (totalDeltaY > 0) {
      lineTop.translate(new scope.Point(0, totalDeltaY));
    }

    bodyItem = safeUnite(lineTop, lineBot);
  }

  const measureBase = spec.dimType === 'height' ? bodyItem.bounds.height : bodyItem.bounds.width;
  const scaleFactor = spec.targetMm / Math.max(0.01, measureBase);
  bodyItem.scale(scaleFactor, bodyItem.bounds.topLeft);
  bodyItem.translate(bodyItem.bounds.topLeft.multiply(-1));

  bodyItem = ensureSingleSolidPiece(bodyItem, 2.2);

  const measureFinal = spec.dimType === 'height' ? bodyItem.bounds.height : bodyItem.bounds.width;
  const finalScale = spec.targetMm / Math.max(0.01, measureFinal);
  bodyItem.scale(finalScale, bodyItem.bounds.topLeft);
  bodyItem.translate(bodyItem.bounds.topLeft.multiply(-1));

  const bodyW = bodyItem.bounds.width;
  const bodyH = bodyItem.bounds.height;

  const finalItem =
    spec.hasStick !== false ? attachAcrylicStick(bodyItem, stickLenMm, 'text') : bodyItem;
  finalItem.translate(finalItem.bounds.topLeft.multiply(-1));

  return {
    uid: spec.uid,
    id: spec.id,
    label: spec.label,
    qty: Math.max(1, spec.qty || 1),
    specText: `${(spec.targetMm / 10).toFixed(1).replace(/\.0$/, '')} cm ${
      spec.dimType === 'height' ? 'alto' : 'ancho'
    }`,
    bodyWidthMm: bodyW,
    bodyHeightMm: bodyH,
    isSingleSolid: extractSolidIslands(finalItem).length === 1,
    item: finalItem,
  };
}

// ============================================================================
// HIGH-PRECISION RELIGIOUS VECTOR TOPPERS
// ============================================================================

interface MirrorSegmentSpec {
  x: number;
  y: number;
  hIn?: [number, number];
  hOut?: [number, number];
}

function mirrorRightHalfToPath(pointsAndHandles: MirrorSegmentSpec[]): paper.Path {
  const scope = getPaperScope();
  const right = new scope.Path({ insert: false });
  for (const seg of pointsAndHandles) {
    if (seg.hIn || seg.hOut) {
      right.add(
        new scope.Segment(
          new scope.Point(seg.x, seg.y),
          seg.hIn ? new scope.Point(seg.hIn[0], seg.hIn[1]) : undefined,
          seg.hOut ? new scope.Point(seg.hOut[0], seg.hOut[1]) : undefined
        )
      );
    } else {
      right.add(new scope.Point(seg.x, seg.y));
    }
  }

  const full = new scope.Path({ insert: false });
  for (let i = 0; i < right.segments.length; i++) {
    const s = right.segments[i];
    full.add(new scope.Segment(s.point.clone(), s.handleIn.clone(), s.handleOut.clone()));
  }
  for (let i = right.segments.length - 1; i >= 0; i--) {
    const s = right.segments[i];
    if (Math.abs(s.point.x) < 0.001 && (i === 0 || i === right.segments.length - 1)) {
      if (i === right.segments.length - 1) {
        full.lastSegment.handleOut = new scope.Point(-s.handleIn.x, s.handleIn.y);
      } else if (i === 0) {
        full.firstSegment.handleIn = new scope.Point(-s.handleOut.x, s.handleOut.y);
      }
      continue;
    }
    full.add(
      new scope.Segment(
        new scope.Point(-s.point.x, s.point.y),
        new scope.Point(-s.handleOut.x, s.handleOut.y),
        new scope.Point(-s.handleIn.x, s.handleIn.y)
      )
    );
  }
  full.closed = true;
  full.reorient(false, true);
  return full;
}

function createCrossShape(targetHeightMm: number): paper.PathItem {
  const outer = mirrorRightHalfToPath([
    { x: 0, y: 0, hOut: [4.8, 0] },
    { x: 7.2, y: 4.5, hIn: [-0.8, -3.5], hOut: [4.2, -0.5] },
    { x: 11.8, y: 9.8, hIn: [0.5, -3.5], hOut: [-1.2, 3.8] },
    { x: 7.4, y: 14.5, hIn: [2.2, -0.5], hOut: [-0.8, 3.5] },
    { x: 6.4, y: 25.0, hIn: [0, -4], hOut: [0.2, 3.2] },
    { x: 9.2, y: 28.5, hIn: [-2.8, 0], hOut: [4.2, 0] },
    { x: 22.0, y: 27.2, hIn: [-4.5, 0.8], hOut: [2.8, -2.6] },
    { x: 27.6, y: 23.0, hIn: [-2.8, 0.2], hOut: [3.8, 0.2] },
    { x: 31.6, y: 28.2, hIn: [0.4, -3.2], hOut: [4.2, 1.2] },
    { x: 36.0, y: 34.5, hIn: [0, -4.2], hOut: [0, 4.2] },
    { x: 31.6, y: 40.8, hIn: [4.2, -1.2], hOut: [0.4, 3.2] },
    { x: 27.6, y: 46.0, hIn: [3.8, -0.2], hOut: [-2.8, -0.2] },
    { x: 22.0, y: 41.8, hIn: [2.8, 2.6], hOut: [-4.5, -0.8] },
    { x: 9.2, y: 40.5, hIn: [4.2, 0], hOut: [-2.8, 0] },
    { x: 6.5, y: 44.5, hIn: [0.2, -3.2], hOut: [0.2, 12] },
    { x: 8.8, y: 83.0, hIn: [-0.6, -12], hOut: [3.2, 0.8] },
    { x: 13.0, y: 89.2, hIn: [0.5, -4.2], hOut: [-1.0, 4.2] },
    { x: 7.8, y: 95.0, hIn: [4.2, 0.5], hOut: [-1.0, 3.8] },
    { x: 0, y: 100, hIn: [4.8, 0] },
  ]);

  const innerCross = mirrorRightHalfToPath([
    { x: 0, y: 12.5 },
    { x: 2.3, y: 12.5 },
    { x: 2.3, y: 32.3 },
    { x: 22.5, y: 32.3 },
    { x: 22.5, y: 36.7 },
    { x: 2.3, y: 36.7 },
    { x: 2.3, y: 86.5 },
    { x: 0, y: 86.5 },
  ]);

  const shape = safeSubtract(outer, innerCross);
  const sf = targetHeightMm / Math.max(0.01, shape.bounds.height);
  shape.scale(sf, shape.bounds.topLeft);
  shape.translate(shape.bounds.topLeft.multiply(-1));
  return shape;
}

function createCrossDoveShape(targetHeightMm: number): paper.PathItem {
  const scope = getPaperScope();
  const cross = mirrorRightHalfToPath([
    { x: 0, y: 0, hOut: [4.2, 0] },
    { x: 7.5, y: 5.5, hIn: [-1.5, -3.8], hOut: [2.5, 2.2] },
    { x: 10.5, y: 10.8, hIn: [0.5, -2.5], hOut: [-2.2, 3.2] },
    { x: 6.2, y: 17.0, hIn: [0.8, -2.5], hOut: [-0.2, 4.5] },
    { x: 6.0, y: 26.8, hIn: [0, -3], hOut: [0.2, 2.5] },
    { x: 8.6, y: 29.2, hIn: [-2.2, 0], hOut: [4.5, -0.3] },
    { x: 23.0, y: 27.6, hIn: [-4.5, 0.8], hOut: [3.2, -2.5] },
    { x: 29.2, y: 25.0, hIn: [-2.5, -0.2], hOut: [3.5, 1.5] },
    { x: 34.0, y: 34.0, hIn: [0, -5.5], hOut: [0, 5.5] },
    { x: 29.2, y: 43.0, hIn: [3.5, -1.5], hOut: [-2.5, 0.2] },
    { x: 23.0, y: 40.4, hIn: [3.2, 2.5], hOut: [-4.5, -0.8] },
    { x: 8.6, y: 38.8, hIn: [4.5, 0.3], hOut: [-2.2, 0] },
    { x: 6.2, y: 42.5, hIn: [0.2, -2.5], hOut: [0, 14] },
    { x: 8.8, y: 84.0, hIn: [-0.8, -12], hOut: [2.8, 3.0] },
    { x: 12.2, y: 90.5, hIn: [0.6, -3.5], hOut: [-1.5, 3.8] },
    { x: 7.2, y: 95.5, hIn: [3.2, 0.2], hOut: [-1.5, 3.0] },
    { x: 0, y: 100, hIn: [4.2, 0] },
  ]);

  const doveD =
    'M 6.0,22.0 ' +
    'C 8.5,14.5 11.2,7.0 13.8,2.2 ' +
    'C 15.8,3.6 17.4,7.8 18.8,11.6 ' +
    'C 20.8,8.8 23.2,5.8 26.2,3.4 ' +
    'C 27.6,6.8 27.4,12.2 26.4,16.5 ' +
    'C 28.4,15.6 31.2,15.2 33.4,16.4 ' +
    'C 35.4,17.5 36.2,19.4 36.4,20.8 ' +
    'L 40.6,22.0 L 36.2,23.8 ' +
    'C 35.5,27.2 33.2,30.5 29.8,33.2 ' +
    'C 26.6,35.8 23.2,37.8 19.6,39.8 ' +
    'C 22.8,43.0 24.4,45.8 24.6,48.8 ' +
    'C 20.8,48.2 17.0,46.4 13.8,43.5 ' +
    'C 11.6,41.6 9.8,39.0 8.5,36.2 ' +
    'L 4.5,34.5 L 4.5,25.5 Z';

  const dove = new scope.Path({ pathData: doveD, insert: false });
  dove.reorient(false, true);

  let shape = safeUnite(cross, dove);

  const wingAccent = new scope.Path({
    pathData:
      'M 15.5,23.8 C 19.5,21.5 23.5,21.4 26.2,22.8 C 23.8,24.8 19.8,26.0 15.5,25.8 Z',
    insert: false,
  });
  wingAccent.reorient(false, true);
  shape = safeSubtract(shape, wingAccent);

  const sf = targetHeightMm / Math.max(0.01, shape.bounds.height);
  shape.scale(sf, shape.bounds.topLeft);
  shape.translate(shape.bounds.topLeft.multiply(-1));
  return shape;
}

function createChaliceShape(targetHeightMm: number): paper.PathItem {
  const scope = getPaperScope();
  const outer = mirrorRightHalfToPath([
    { x: 0, y: 0, hOut: [16, 0] },
    { x: 26.5, y: 2.5, hIn: [-5.5, -2.0], hOut: [2.8, 1.0] },
    { x: 28.6, y: 6.2, hIn: [0.4, -2.2], hOut: [-0.2, 2.6] },
    { x: 27.4, y: 10.5, hIn: [0.8, -1.5], hOut: [0.4, 8.5] },
    { x: 24.0, y: 29.5, hIn: [3.2, -6.5], hOut: [-2.8, 8.2] },
    { x: 11.0, y: 46.5, hIn: [6.8, -2.8], hOut: [-2.5, 1.5] },
    { x: 11.4, y: 50.2, hIn: [0, -1.6], hOut: [0, 1.6] },
    { x: 6.4, y: 53.0, hIn: [2.6, 0], hOut: [-0.2, 2.8] },
    { x: 10.6, y: 60.5, hIn: [0, -4.0], hOut: [0, 4.0] },
    { x: 6.6, y: 67.8, hIn: [2.8, 0], hOut: [0.2, 4.0] },
    { x: 11.5, y: 78.0, hIn: [-3.0, -3.5], hOut: [4.2, 3.8] },
    { x: 24.5, y: 90.0, hIn: [-4.5, -2.5], hOut: [3.0, 2.0] },
    { x: 26.6, y: 94.5, hIn: [0.2, -2.2], hOut: [-0.6, 2.6] },
    { x: 22.8, y: 98.5, hIn: [2.6, 0.2], hOut: [-6.0, 1.5] },
    { x: 0, y: 100.0, hIn: [10.0, 0] },
  ]);

  const crossCut = mirrorRightHalfToPath([
    { x: 0, y: 16.0 },
    { x: 2.3, y: 16.0 },
    { x: 2.3, y: 23.0 },
    { x: 9.2, y: 23.0 },
    { x: 9.2, y: 27.6 },
    { x: 2.3, y: 27.6 },
    { x: 2.3, y: 39.2 },
    { x: 0, y: 39.2 },
  ]);

  const rimCut = new scope.Path.Ellipse({
    rectangle: new scope.Rectangle(-18.5, 4.2, 37.0, 3.8),
    insert: false,
  });
  rimCut.reorient(false, true);

  let shape = safeSubtract(outer, crossCut);
  shape = safeSubtract(shape, rimCut);

  const sf = targetHeightMm / Math.max(0.01, shape.bounds.height);
  shape.scale(sf, shape.bounds.topLeft);
  shape.translate(shape.bounds.topLeft.multiply(-1));
  return shape;
}

export function buildReligiousTopper(
  spec: TopperDesign,
  stickLenMm: number
): BuiltTopperPiece {
  let bodyItem: paper.PathItem;
  if (spec.shape === 'cross') bodyItem = createCrossShape(100);
  else if (spec.shape === 'crossDove') bodyItem = createCrossDoveShape(100);
  else bodyItem = createChaliceShape(100);

  const measure = spec.dimType === 'width' ? bodyItem.bounds.width : bodyItem.bounds.height;
  const sf = spec.targetMm / Math.max(0.01, measure);
  bodyItem.scale(sf, bodyItem.bounds.topLeft);
  bodyItem.translate(bodyItem.bounds.topLeft.multiply(-1));

  const bodyW = bodyItem.bounds.width;
  const bodyH = bodyItem.bounds.height;
  const finalItem =
    spec.hasStick !== false ? attachAcrylicStick(bodyItem, stickLenMm, 'shape') : bodyItem;
  finalItem.translate(finalItem.bounds.topLeft.multiply(-1));

  return {
    uid: spec.uid,
    id: spec.id,
    label: spec.label,
    qty: Math.max(1, spec.qty || 1),
    specText: `${(spec.targetMm / 10).toFixed(1).replace(/\.0$/, '')} cm ${
      spec.dimType === 'width' ? 'ancho' : 'alto'
    }`,
    bodyWidthMm: bodyW,
    bodyHeightMm: bodyH,
    isSingleSolid: extractSolidIslands(finalItem).length === 1,
    item: finalItem,
  };
}

// ============================================================================
// SMART ACRYLIC STICK WELDING
// ============================================================================

export function attachAcrylicStickWithShift(
  bodyItem: paper.PathItem,
  stickLenMm: number,
  kind: 'text' | 'shape'
): { item: paper.PathItem; shift: paper.Point } {
  const scope = getPaperScope();
  const bounds = bodyItem.bounds;
  const centerX = bounds.center.x;
  const stickTopWidth = 4.2;
  const stickBotWidth = 3.2;
  const tipHeight = 7.0;

  let attachX = centerX;
  let attachY = bounds.bottom;

  const maxSearch = bounds.width * 0.35;
  let foundSolid = false;

  for (let offset = 0; offset <= maxSearch; offset += 2.5) {
    const candidates = offset === 0 ? [centerX] : [centerX + offset, centerX - offset];
    for (const cx of candidates) {
      const probe = new scope.Path.Line({
        from: new scope.Point(cx, bounds.bottom + 2),
        to: new scope.Point(cx, bounds.top - 2),
        insert: false,
      });
      const hits = bodyItem.getIntersections(probe);
      if (hits && hits.length >= 2) {
        hits.sort((a, b) => b.point.y - a.point.y);
        const lowestY = hits[0].point.y;
        const upperY = hits[1].point.y;
        const isLowEnough = lowestY >= bounds.bottom - Math.min(18, bounds.height * 0.45);
        if (lowestY - upperY >= 2.0 && isLowEnough) {
          const leftOk = bodyItem.contains(new scope.Point(cx - 1.3, lowestY - 1.6));
          const rightOk = bodyItem.contains(new scope.Point(cx + 1.3, lowestY - 1.6));
          if (leftOk || rightOk || kind === 'shape') {
            attachX = cx;
            attachY = lowestY;
            foundSolid = true;
            break;
          }
        }
      }
    }
    if (foundSolid) break;
  }

  const embedDepth = kind === 'shape' ? 5.5 : 4.2;
  const stickTopY = attachY - embedDepth;
  const stickTipY = bounds.bottom + stickLenMm;
  const stickShaftEndY = stickTipY - tipHeight;

  const hwTop = stickTopWidth / 2;
  const hwBot = stickBotWidth / 2;

  const stick = new scope.Path({
    segments: [
      new scope.Point(attachX - hwTop - 0.5, stickTopY),
      new scope.Point(attachX + hwTop + 0.5, stickTopY),
      new scope.Point(attachX + hwTop, attachY + 2.5),
      new scope.Point(attachX + hwBot, stickShaftEndY),
      new scope.Point(attachX, stickTipY),
      new scope.Point(attachX - hwBot, stickShaftEndY),
      new scope.Point(attachX - hwTop, attachY + 2.5),
    ],
    closed: true,
    insert: false,
  });
  stick.reorient(false, true);

  const united = safeUnite(bodyItem, stick);
  const shift = united.bounds.topLeft.multiply(-1);
  united.translate(shift);
  return { item: united, shift };
}

export function attachAcrylicStick(
  bodyItem: paper.PathItem,
  stickLenMm: number,
  kind: 'text' | 'shape'
): paper.PathItem {
  return attachAcrylicStickWithShift(bodyItem, stickLenMm, kind).item;
}

// ============================================================================
// SPANISH NATURAL-LANGUAGE INSTRUCTION PARSER
// ============================================================================

export interface ParsedInstruction {
  targetMm: number;
  dimType: DimType;
  hasStick: boolean;
  qty: number;
  invert: boolean;
  solidSilhouette: boolean;
  traceMode: TraceMode;
  bridgeIslands: boolean;
}

export function parseInstruction(
  text: string,
  defaults: Partial<ParsedInstruction> = {}
): ParsedInstruction {
  const raw = (text || '').trim();
  const low = raw.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  const res: ParsedInstruction = {
    targetMm: defaults.targetMm ?? 100,
    dimType: defaults.dimType ?? 'height',
    hasStick: defaults.hasStick !== undefined ? defaults.hasStick : true,
    qty: defaults.qty ?? 1,
    invert: defaults.invert ?? false,
    solidSilhouette: defaults.solidSilhouette ?? false,
    traceMode: defaults.traceMode ?? 'auto',
    bridgeIslands: defaults.bridgeIslands !== undefined ? defaults.bridgeIslands : true,
  };

  if (!low) return res;

  const qtyMatch =
    low.match(/\bx\s*(\d{1,2})\b/) ||
    low.match(/\b(\d{1,2})\s*x\b/) ||
    low.match(/\b(\d{1,2})\s*(copias?|unidades?|piezas?|pzs?|moldes?)\b/);
  if (qtyMatch) {
    res.qty = Math.max(1, Math.min(30, parseInt(qtyMatch[1], 10)));
  }

  const dimMmMatch = low.match(/(\d+(?:[.,]\d+)?)\s*mm\b/);
  const dimCmMatch = low.match(/(\d+(?:[.,]\d+)?)\s*cm\b/);
  if (dimMmMatch) {
    const val = parseFloat(dimMmMatch[1].replace(',', '.'));
    if (val >= 15 && val <= 600) res.targetMm = val;
  } else if (dimCmMatch) {
    const val = parseFloat(dimCmMatch[1].replace(',', '.'));
    if (val >= 2 && val <= 60) res.targetMm = val * 10;
  } else {
    const bareNum = low.match(/\b(\d+(?:[.,]\d+)?)\b/);
    if (bareNum && !qtyMatch) {
      const val = parseFloat(bareNum[1].replace(',', '.'));
      if (val >= 3 && val <= 45) res.targetMm = val * 10;
    }
  }

  if (/\b(ancho|width|horizontal|largo)\b/.test(low)) {
    res.dimType = 'width';
  } else if (/\b(alto|altura|height|vertical)\b/.test(low)) {
    res.dimType = 'height';
  }

  if (/\b(sin\s*palo|sin\s*palito|no\s*palo|no\s*palito|suelto|aplique|llavero)\b/.test(low)) {
    res.hasStick = false;
  } else if (/\b(con\s*palo|con\s*palito|topper|palito|palo)\b/.test(low)) {
    res.hasStick = true;
  }

  if (/\b(invertir|invertido|fondo\s*negro|fondo\s*oscuro|blanco\s*sobre\s*negro)\b/.test(low)) {
    res.invert = true;
  }

  if (/\b(silueta|sin\s*huecos|sin\s*calados|solo\s*contorno|solido|relleno)\b/.test(low)) {
    res.solidSilhouette = true;
  }

  if (/\b(sombra|foto|papel|cuaderno|lapiz|boceto|adaptativo)\b/.test(low)) {
    res.traceMode = 'adaptive';
  } else if (/\b(color|fondo\s*color|clipart|sticker)\b/.test(low)) {
    res.traceMode = 'color';
  }

  return res;
}

export function formatInstructionSummary(d: Partial<TopperDesign>): string {
  const parts: string[] = [];
  const targetMm = d.targetMm ?? 100;
  const cm = (targetMm / 10).toFixed(1).replace(/\.0$/, '');
  parts.push(`${cm}cm ${d.dimType === 'height' ? 'alto' : 'ancho'}`);
  parts.push(d.hasStick !== false ? 'con palo' : 'sin palo');
  if ((d.qty || 1) > 1) parts.push(`x${d.qty}`);
  if (d.solidSilhouette) parts.push('solo silueta');
  if (d.invert) parts.push('invertir');
  if (d.traceMode === 'adaptive') parts.push('foto sombra');
  else if (d.traceMode === 'color') parts.push('color');
  return parts.join(', ');
}

export function parseBatchTextPrompt(rawText: string): TopperDesign[] {
  const chunks = rawText
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const newDesigns: TopperDesign[] = [];
  for (const chunk of chunks) {
    const parsed = parseInstruction(chunk, {
      targetMm: 100,
      dimType: 'width',
      hasStick: true,
      qty: 1,
    });

    let working = chunk.trim();
    const leadQty = working.match(/^(\d{1,2})\s+(?!cm\b|mm\b)/i);
    if (leadQty && parsed.qty === 1) {
      parsed.qty = Math.max(1, Math.min(30, parseInt(leadQty[1], 10)));
      working = working.slice(leadQty[0].length).trim();
    }

    let cleanLabel = working
      .replace(/\b(x\s*\d{1,2}|\d{1,2}\s*x|\d{1,2}\s*(copias?|unidades?|piezas?|pzs?))\b/gi, '')
      .replace(/\b(de\s*)?\d+(?:[.,]\d+)?\s*(cm|mm)\b/gi, '')
      .replace(
        /\b(con\s*palito|con\s*palo|sin\s*palito|sin\s*palo|de\s*ancho|de\s*alto|ancho|alto|altura)\b/gi,
        ''
      )
      .replace(/\b\d+\s*$/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (!cleanLabel) cleanLabel = 'Diseño';

    const lowLabel = cleanLabel
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

    if (/\bcruz\b/.test(lowLabel) && /\bpaloma\b/.test(lowLabel)) {
      const dimType: DimType = /\bancho\b/i.test(chunk) ? 'width' : 'height';
      const uid = nextTopperUid();
      newDesigns.push({
        uid,
        id: `cruz_paloma_${uid}`,
        label: 'Cruz con Paloma',
        type: 'shape',
        shape: 'crossDove',
        dimType,
        targetMm: parsed.targetMm,
        hasStick: parsed.hasStick,
        qty: parsed.qty,
        instruction: formatInstructionSummary({ ...parsed, dimType }),
      });
    } else if (/^cruz(\s+.*)?$/.test(lowLabel) && lowLabel.length < 18) {
      const dimType: DimType = /\bancho\b/i.test(chunk) ? 'width' : 'height';
      const uid = nextTopperUid();
      newDesigns.push({
        uid,
        id: `cruz_${uid}`,
        label: 'Cruz',
        type: 'shape',
        shape: 'cross',
        dimType,
        targetMm: parsed.targetMm,
        hasStick: parsed.hasStick,
        qty: parsed.qty,
        instruction: formatInstructionSummary({ ...parsed, dimType }),
      });
    } else if (/^caliz(\s+.*)?$/.test(lowLabel) && lowLabel.length < 18) {
      const dimType: DimType = /\bancho\b/i.test(chunk) ? 'width' : 'height';
      const uid = nextTopperUid();
      newDesigns.push({
        uid,
        id: `caliz_${uid}`,
        label: 'Cáliz',
        type: 'shape',
        shape: 'chalice',
        dimType,
        targetMm: parsed.targetMm,
        hasStick: parsed.hasStick,
        qty: parsed.qty,
        instruction: formatInstructionSummary({ ...parsed, dimType }),
      });
    } else {
      const formatted = cleanLabel
        .split(' ')
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');

      const words = formatted.split(' ');
      let lines = [formatted];
      let lineScale: [number, number] | undefined = undefined;
      if (words.length >= 2 && formatted.length > 10) {
        const splitIdx = Math.ceil(words.length / 2);
        lines = [words.slice(0, splitIdx).join(' '), words.slice(splitIdx).join(' ')];
        lineScale = [0.85, 1.0];
      }

      const uid = nextTopperUid();
      const safeId =
        lowLabel.replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || `txt_${uid}`;
      newDesigns.push({
        uid,
        id: `${safeId}_${uid}`,
        label: formatted,
        type: 'text',
        lines,
        lineScale,
        dimType: parsed.dimType,
        targetMm: parsed.targetMm,
        hasStick: parsed.hasStick,
        qty: parsed.qty,
        instruction: formatInstructionSummary(parsed),
      });
    }
  }
  return newDesigns;
}

// ============================================================================
// RASTER VECTORIZER (OTSU / ADAPTIVE / COLOR BG + MARCHING SQUARES)
// ============================================================================

function computeOtsuThreshold(gray: Uint8Array): number {
  const hist = new Uint32Array(256);
  for (let i = 0; i < gray.length; i++) hist[gray[i]]++;
  const total = gray.length;
  let sum = 0;
  for (let t = 0; t < 256; t++) sum += t * hist[t];

  let sumB = 0;
  let wB = 0;
  let maxVar = -1;
  let threshold = 140;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const betweenVar = wB * wF * (mB - mF) * (mB - mF);
    if (betweenVar > maxVar) {
      maxVar = betweenVar;
      threshold = t;
    }
  }
  return Math.max(40, Math.min(225, threshold));
}

function computeAdaptiveBinary(
  gray: Uint8Array,
  w: number,
  h: number,
  offsetBias: number,
  invert: boolean
): Uint8Array {
  const integ = new Float64Array((w + 1) * (h + 1));
  const stride = w + 1;
  for (let y = 0; y < h; y++) {
    let rowSum = 0;
    const gRow = y * w;
    const iRow = (y + 1) * stride;
    const iPrev = y * stride;
    for (let x = 0; x < w; x++) {
      rowSum += gray[gRow + x];
      integ[iRow + x + 1] = integ[iPrev + x + 1] + rowSum;
    }
  }

  const radius = Math.max(10, Math.round(Math.min(w, h) * 0.08));
  const bin = new Uint8Array(w * h);
  const C = 12 + offsetBias;

  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(h - 1, y + radius);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(w - 1, x + radius);
      const area = (x1 - x0 + 1) * (y1 - y0 + 1);
      const sum =
        integ[(y1 + 1) * stride + (x1 + 1)] -
        integ[y0 * stride + (x1 + 1)] -
        integ[(y1 + 1) * stride + x0] +
        integ[y0 * stride + x0];
      const localMean = sum / area;
      const isDark = gray[y * w + x] < localMean - C;
      bin[y * w + x] = (invert ? !isDark : isDark) ? 1 : 0;
    }
  }
  return bin;
}

function computeColorBgBinary(
  rgba: Uint8ClampedArray,
  w: number,
  h: number,
  thresholdSlider: number,
  invert: boolean
): Uint8Array {
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let cnt = 0;
  const sample = (x: number, y: number) => {
    const idx = (y * w + x) * 4;
    if (rgba[idx + 3] > 200) {
      rSum += rgba[idx];
      gSum += rgba[idx + 1];
      bSum += rgba[idx + 2];
      cnt++;
    }
  };
  for (let x = 0; x < w; x += 2) {
    sample(x, 0);
    sample(x, h - 1);
  }
  for (let y = 0; y < h; y += 2) {
    sample(0, y);
    sample(w - 1, y);
  }

  const bgR = cnt ? rSum / cnt : 255;
  const bgG = cnt ? gSum / cnt : 255;
  const bgB = cnt ? bSum / cnt : 255;

  const distLimit = Math.max(18, Math.min(155, 255 - thresholdSlider));
  const distSqLimit = distLimit * distLimit * 3;

  const bin = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const idx = i * 4;
    const a = rgba[idx + 3];
    let isFg: boolean;
    if (a < 128) {
      isFg = false;
    } else {
      const dr = rgba[idx] - bgR;
      const dg = rgba[idx + 1] - bgG;
      const db = rgba[idx + 2] - bgB;
      isFg = dr * dr + dg * dg + db * db > distSqLimit;
    }
    bin[i] = (invert ? !isFg : isFg) ? 1 : 0;
  }
  return bin;
}

function traceBinaryContoursMarchingSquares(
  bin: Uint8Array,
  w: number,
  h: number
): Array<Array<[number, number]>> {
  const gw = w + 2;
  const gh = h + 2;
  const grid = new Uint8Array(gw * gh);
  for (let y = 0; y < h; y++) {
    grid.set(bin.subarray(y * w, (y + 1) * w), (y + 1) * gw + 1);
  }

  const CASE_SEGS: Array<Array<[number, number]>> = [
    [],
    [[3, 2]],
    [[2, 1]],
    [[3, 1]],
    [[1, 0]],
    [[3, 2], [1, 0]],
    [[2, 0]],
    [[3, 0]],
    [[0, 3]],
    [[0, 2]],
    [[0, 3], [2, 1]],
    [[0, 1]],
    [[1, 3]],
    [[1, 2]],
    [[2, 3]],
    [],
  ];

  const edgeCoord2x = (cx: number, cy: number, e: number): [number, number] => {
    if (e === 0) return [cx * 2 + 1, cy * 2];
    if (e === 1) return [cx * 2 + 2, cy * 2 + 1];
    if (e === 2) return [cx * 2 + 1, cy * 2 + 2];
    return [cx * 2, cy * 2 + 1];
  };

  const nextMap = new Map<number, number>();
  const STRIDE = gw * 2 + 4;

  for (let y = 0; y < gh - 1; y++) {
    const row0 = y * gw;
    const row1 = (y + 1) * gw;
    for (let x = 0; x < gw - 1; x++) {
      const code =
        (grid[row0 + x] << 3) |
        (grid[row0 + x + 1] << 2) |
        (grid[row1 + x + 1] << 1) |
        grid[row1 + x];
      const segs = CASE_SEGS[code];
      if (!segs.length) continue;

      for (let s = 0; s < segs.length; s++) {
        const [eFrom, eTo] = segs[s];
        const [x1, y1] = edgeCoord2x(x, y, eFrom);
        const [x2, y2] = edgeCoord2x(x, y, eTo);
        const k1 = y1 * STRIDE + x1;
        const k2 = y2 * STRIDE + x2;
        nextMap.set(k1, k2);
      }
    }
  }

  const visited = new Set<number>();
  const loops: Array<Array<[number, number]>> = [];

  for (const startKey of nextMap.keys()) {
    if (visited.has(startKey)) continue;
    const pts: Array<[number, number]> = [];
    let curr: number | undefined = startKey;
    while (curr !== undefined && !visited.has(curr)) {
      visited.add(curr);
      const py2 = Math.floor(curr / STRIDE);
      const px2 = curr - py2 * STRIDE;
      pts.push([px2 * 0.5, py2 * 0.5]);
      curr = nextMap.get(curr);
    }
    if (pts.length >= 4) {
      loops.push(pts);
    }
  }
  return loops;
}

function floodFillExteriorBackground(
  isBgCandidate: Uint8Array,
  w: number,
  h: number
): Uint8Array {
  const exterior = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const enqueue = (idx: number) => {
    if (!exterior[idx] && isBgCandidate[idx]) {
      exterior[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < w; x++) {
    enqueue(x);
    enqueue((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    enqueue(y * w);
    enqueue(y * w + w - 1);
  }

  while (head < tail) {
    const idx = queue[head++];
    const y = Math.floor(idx / w);
    const x = idx - y * w;
    if (x > 0) enqueue(idx - 1);
    if (x + 1 < w) enqueue(idx + 1);
    if (y > 0) enqueue(idx - w);
    if (y + 1 < h) enqueue(idx + w);
  }

  return exterior;
}

function erodeBinaryMask(mask: Uint8Array, w: number, h: number, radius: number): Uint8Array {
  let curr = mask;
  for (let pass = 0; pass < radius; pass++) {
    const next = new Uint8Array(w * h);
    for (let y = 1; y < h - 1; y++) {
      const row = y * w;
      for (let x = 1; x < w - 1; x++) {
        const i = row + x;
        if (
          curr[i] &&
          curr[i - 1] &&
          curr[i + 1] &&
          curr[i - w] &&
          curr[i + w] &&
          curr[i - w - 1] &&
          curr[i - w + 1] &&
          curr[i + w - 1] &&
          curr[i + w + 1]
        ) {
          next[i] = 1;
        }
      }
    }
    curr = next;
  }
  return curr;
}

function extractInnerDetailsMask(
  rgba: Uint8ClampedArray,
  gray: Uint8Array,
  solidFigureMask: Uint8Array,
  w: number,
  h: number,
  sensitivity: number
): Uint8Array {
  // Erode 2px inward from outer border so internal detail contours never double-cut the perimeter
  const innerZone = erodeBinaryMask(solidFigureMask, w, h, 2);

  // Integral image for fast local adaptive dark-stroke detection (eyes, line-art, lettering, veins)
  const stride = w + 1;
  const integ = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let rowSum = 0;
    const gRow = y * w;
    const iRow = (y + 1) * stride;
    const iPrev = y * stride;
    for (let x = 0; x < w; x++) {
      rowSum += gray[gRow + x];
      integ[iRow + x + 1] = integ[iPrev + x + 1] + rowSum;
    }
  }

  const sens = Math.max(1, Math.min(5, sensitivity));
  // Higher sensitivity -> lower thresholds -> captures finer internal lines & subtle color edges
  const sobelThreshold = [155, 118, 86, 62, 44][sens - 1];
  const localDarkDelta = [38, 29, 21, 15, 10][sens - 1];
  const radius = Math.max(6, Math.round(Math.min(w, h) * 0.032));

  const rawDetail = new Uint8Array(w * h);

  for (let y = 2; y < h - 2; y++) {
    const row = y * w;
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(h - 1, y + radius);
    for (let x = 2; x < w - 2; x++) {
      const i = row + x;
      if (!innerZone[i]) continue;

      // 1) Local dark line-art / contrast stroke detection
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(w - 1, x + radius);
      const area = (x1 - x0 + 1) * (y1 - y0 + 1);
      const sum =
        integ[(y1 + 1) * stride + (x1 + 1)] -
        integ[y0 * stride + (x1 + 1)] -
        integ[(y1 + 1) * stride + x0] +
        integ[y0 * stride + x0];
      const localMean = sum / area;
      const isDarkDetail = gray[i] < localMean - localDarkDelta;

      if (isDarkDetail) {
        rawDetail[i] = 1;
        continue;
      }

      // 2) Multi-channel RGB Sobel edge magnitude (detects internal color boundaries even at equal brightness)
      let maxGrad = 0;
      for (let ch = 0; ch < 3; ch++) {
        const tl = rgba[((y - 1) * w + (x - 1)) * 4 + ch];
        const tc = rgba[((y - 1) * w + x) * 4 + ch];
        const tr = rgba[((y - 1) * w + (x + 1)) * 4 + ch];
        const ml = rgba[(y * w + (x - 1)) * 4 + ch];
        const mr = rgba[(y * w + (x + 1)) * 4 + ch];
        const bl = rgba[((y + 1) * w + (x - 1)) * 4 + ch];
        const bc = rgba[((y + 1) * w + x) * 4 + ch];
        const br = rgba[((y + 1) * w + (x + 1)) * 4 + ch];

        const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
        const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
        const mag = Math.abs(gx) + Math.abs(gy);
        if (mag > maxGrad) maxGrad = mag;
      }

      if (maxGrad >= sobelThreshold * 2.2) {
        rawDetail[i] = 1;
      }
    }
  }

  // Remove isolated 1-pixel JPEG speckles while keeping fine crisp features
  const cleaned = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    const row = y * w;
    for (let x = 1; x < w - 1; x++) {
      const i = row + x;
      if (!rawDetail[i]) continue;
      const neighbors =
        rawDetail[i - 1] +
        rawDetail[i + 1] +
        rawDetail[i - w] +
        rawDetail[i + w] +
        rawDetail[i - w - 1] +
        rawDetail[i - w + 1] +
        rawDetail[i + w - 1] +
        rawDetail[i + w + 1];
      if (neighbors >= 1) cleaned[i] = 1;
    }
  }

  return cleaned;
}

function loopsToPaperPaths(
  scope: paper.PaperScope,
  rawLoops: Array<Array<[number, number]>>,
  minArea: number,
  simplifyTol: number,
  maxPaths?: number
): paper.Path[] {
  const paths: paper.Path[] = [];
  for (const pts of rawLoops) {
    const n = pts.length;
    if (n < 4) continue;
    const smoothPts: paper.Point[] = [];
    for (let i = 0; i < n; i++) {
      const p0 = pts[i];
      const p1 = pts[(i + 1) % n];
      smoothPts.push(new scope.Point(0.75 * p0[0] + 0.25 * p1[0], 0.75 * p0[1] + 0.25 * p1[1]));
      smoothPts.push(new scope.Point(0.25 * p0[0] + 0.75 * p1[0], 0.25 * p0[1] + 0.75 * p1[1]));
    }

    const p = new scope.Path({ segments: smoothPts, closed: true, insert: false });
    if (Math.abs(p.area) < minArea) continue;
    p.simplify(simplifyTol);
    if (p.segments.length >= 3 && Math.abs(p.area) >= minArea) {
      paths.push(p);
    }
  }

  if (maxPaths && paths.length > maxPaths) {
    paths.sort((a, b) => Math.abs(b.length) - Math.abs(a.length));
    return paths.slice(0, maxPaths);
  }
  return paths;
}

export function buildImageTopper(
  design: TopperDesign,
  stickLenMm: number
): { piece: BuiltTopperPiece; detectedAutoThreshold?: number } {
  const scope = getPaperScope();
  const img = design.imageEl;
  if (!img) throw new Error(`Imagen no disponible para "${design.label}"`);

  const isCompactViewport = typeof window !== 'undefined' && window.innerWidth < 768;
  // Crisp resolution for sharp borders & fine interior features while staying <40ms on mobile
  const MAX_DIM = isCompactViewport ? 380 : 480;
  const natW = img.naturalWidth || img.width;
  const natH = img.naturalHeight || img.height;
  const scale = Math.min(1, MAX_DIM / Math.max(natW, natH));
  const w = Math.max(16, Math.round(natW * scale));
  const h = Math.max(16, Math.round(natH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('No se pudo inicializar el contexto 2D.');

  const smoothLevel = design.smoothness ?? 2;
  // Keep 0 blur at smoothness 1-3 so borders & fine inner strokes never smear out
  const preBlur = smoothLevel >= 5 ? 1.0 : smoothLevel >= 4 ? 0.55 : 0;
  if (preBlur > 0 && 'filter' in ctx) {
    ctx.filter = `blur(${preBlur}px)`;
  }
  ctx.drawImage(img, 0, 0, w, h);
  ctx.filter = 'none';

  const imgData = ctx.getImageData(0, 0, w, h);
  const rgba = imgData.data;

  // Grayscale buffer composited over white for luminance & local contrast analysis
  const gray = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const idx = i * 4;
    const a = rgba[idx + 3] / 255;
    const r = rgba[idx] * a + 255 * (1 - a);
    const g = rgba[idx + 1] * a + 255 * (1 - a);
    const b = rgba[idx + 2] * a + 255 * (1 - a);
    gray[i] = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
  }

  let borderTotal = 0;
  let borderTransparent = 0;
  const borderR: number[] = [];
  const borderG: number[] = [];
  const borderB: number[] = [];

  const sampleBorder = (x: number, y: number) => {
    const idx = (y * w + x) * 4;
    borderTotal++;
    if (rgba[idx + 3] < 80) {
      borderTransparent++;
    } else {
      borderR.push(rgba[idx]);
      borderG.push(rgba[idx + 1]);
      borderB.push(rgba[idx + 2]);
    }
  };

  for (let x = 0; x < w; x += 2) {
    sampleBorder(x, 0);
    sampleBorder(x, h - 1);
  }
  for (let y = 0; y < h; y += 2) {
    sampleBorder(0, y);
    sampleBorder(w - 1, y);
  }

  const isTransparentPng = borderTransparent / Math.max(1, borderTotal) > 0.22;

  // Robust median border background RGB (immune to figure parts touching an edge)
  const medianOf = (arr: number[], fallback: number) => {
    if (!arr.length) return fallback;
    const sorted = [...arr].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)];
  };
  const bgR = medianOf(borderR, 255);
  const bgG = medianOf(borderG, 255);
  const bgB = medianOf(borderB, 255);

  const traceMode = design.traceMode || 'auto';
  const invert = Boolean(design.invert);
  const effectiveDetailMode: ImageDetailMode = design.solidSilhouette
    ? 'silhouette'
    : design.detailMode || 'engrave';
  const detailSensitivity = design.detailSensitivity ?? 3;

  let detectedAutoThreshold: number | undefined = design.autoThreshold;
  let cutBin: Uint8Array;
  let solidFigureMask: Uint8Array;

  if (isTransparentPng && traceMode !== 'adaptive') {
    const rawFg = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const fg = rgba[i * 4 + 3] >= 75;
      rawFg[i] = (invert ? !fg : fg) ? 1 : 0;
    }
    const bgCand = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) bgCand[i] = rawFg[i] ? 0 : 1;
    const extBg = floodFillExteriorBackground(bgCand, w, h);

    solidFigureMask = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) solidFigureMask[i] = extBg[i] ? 0 : 1;

    // Keep true transparent holes in cutBin unless silhouette-only
    cutBin = effectiveDetailMode === 'silhouette' ? solidFigureMask : rawFg;
  } else if (traceMode === 'adaptive') {
    const bias =
      design.threshold !== null && design.threshold !== undefined
        ? Math.round((design.threshold - 128) * 0.25)
        : 0;
    const adaptive = computeAdaptiveBinary(gray, w, h, bias, invert);
    const bgCand = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) bgCand[i] = adaptive[i] ? 0 : 1;
    const extBg = floodFillExteriorBackground(bgCand, w, h);
    solidFigureMask = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) solidFigureMask[i] = extBg[i] ? 0 : 1;
    cutBin = effectiveDetailMode === 'silhouette' ? solidFigureMask : adaptive;
  } else {
    // Smart Border Flood-Fill + Otsu/Color segmentation (handles logos, colored figures, stickers & stencils!)
    const otsu = computeOtsuThreshold(gray);
    detectedAutoThreshold = otsu;

    const userThr =
      design.threshold !== null && design.threshold !== undefined ? design.threshold : null;
    // Color distance limit for background matching
    const colorTol =
      traceMode === 'color'
        ? Math.max(16, Math.min(155, 255 - (userThr ?? 205)))
        : userThr !== null
          ? Math.max(14, Math.min(150, Math.round((255 - userThr) * 0.72)))
          : 44;
    const colorTolSq = colorTol * colorTol * 3;

    const bgCand = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const idx = i * 4;
      if (rgba[idx + 3] < 80) {
        bgCand[i] = 1;
      } else {
        const dr = rgba[idx] - bgR;
        const dg = rgba[idx + 1] - bgG;
        const db = rgba[idx + 2] - bgB;
        bgCand[i] = dr * dr + dg * dg + db * db <= colorTolSq ? 1 : 0;
      }
    }

    const extBg = floodFillExteriorBackground(bgCand, w, h);
    let extCount = 0;
    for (let i = 0; i < w * h; i++) extCount += extBg[i];
    const extRatio = extCount / Math.max(1, w * h);

    if (extRatio >= 0.04 && extRatio <= 0.985 && !invert) {
      solidFigureMask = new Uint8Array(w * h);
      let fgCount = 0;
      let colorfulCount = 0;
      for (let i = 0; i < w * h; i++) {
        if (!extBg[i]) {
          solidFigureMask[i] = 1;
          fgCount++;
          const idx = i * 4;
          const r = rgba[idx];
          const g = rgba[idx + 1];
          const b = rgba[idx + 2];
          const spread = Math.max(r, g, b) - Math.min(r, g, b);
          if (spread > 28) colorfulCount++;
        }
      }
      const isColoredIllustration = colorfulCount / Math.max(1, fgCount) > 0.14;

      if (effectiveDetailMode === 'silhouette') {
        cutBin = solidFigureMask;
      } else if (effectiveDetailMode === 'engrave' && isColoredIllustration) {
        // Colored illustration/character: keep unbroken outer contour for cutting,
        // and send ALL internal lines, white eyes, clothes & borders to Blue C01 detail layer!
        cutBin = solidFigureMask;
      } else {
        // Monochrome stencil or explicit 'cut' mode: preserve interior background holes cleanly
        cutBin = new Uint8Array(w * h);
        const holeTolSq = colorTolSq * 0.65;
        for (let i = 0; i < w * h; i++) {
          if (!solidFigureMask[i]) continue;
          const idx = i * 4;
          const dr = rgba[idx] - bgR;
          const dg = rgba[idx + 1] - bgG;
          const db = rgba[idx + 2] - bgB;
          const isBgHole = dr * dr + dg * dg + db * db <= holeTolSq;
          cutBin[i] = isBgHole ? 0 : 1;
        }
      }
    } else {
      // Fallback for tight-cropped or inverted images: classic Otsu luminance separation
      const thr = userThr ?? otsu;
      let darkBorder = 0;
      for (let x = 0; x < w; x += 2) {
        if (gray[x] < thr) darkBorder++;
        if (gray[(h - 1) * w + x] < thr) darkBorder++;
      }
      for (let y = 0; y < h; y += 2) {
        if (gray[y * w] < thr) darkBorder++;
        if (gray[y * w + w - 1] < thr) darkBorder++;
      }
      const bgIsDark = darkBorder / Math.max(1, borderTotal) > 0.72;
      const flipPolarity = invert !== bgIsDark;

      const otsuBin = new Uint8Array(w * h);
      for (let i = 0; i < w * h; i++) {
        const isDark = gray[i] < thr;
        otsuBin[i] = (flipPolarity ? !isDark : isDark) ? 1 : 0;
      }
      const bgFromOtsu = new Uint8Array(w * h);
      for (let i = 0; i < w * h; i++) bgFromOtsu[i] = otsuBin[i] ? 0 : 1;
      const extFromOtsu = floodFillExteriorBackground(bgFromOtsu, w, h);
      solidFigureMask = new Uint8Array(w * h);
      for (let i = 0; i < w * h; i++) solidFigureMask[i] = extFromOtsu[i] ? 0 : 1;
      cutBin = effectiveDetailMode === 'silhouette' ? solidFigureMask : otsuBin;
    }
  }

  // If user selected 'cut' (Calar todo en 1 capa), carve internal high-contrast features directly into cutBin
  let innerDetailMask: Uint8Array | null = null;
  if (effectiveDetailMode === 'engrave' || effectiveDetailMode === 'cut') {
    innerDetailMask = extractInnerDetailsMask(
      rgba,
      gray,
      solidFigureMask,
      w,
      h,
      detailSensitivity
    );
    if (effectiveDetailMode === 'cut') {
      const carved = new Uint8Array(cutBin);
      for (let i = 0; i < w * h; i++) {
        if (innerDetailMask[i]) carved[i] = 0;
      }
      cutBin = carved;
      innerDetailMask = null;
    }
  }

  const rawLoops = traceBinaryContoursMarchingSquares(cutBin, w, h);
  if (!rawLoops.length) {
    throw new Error(
      `No se detectó ninguna silueta en "${design.label}". Ajusta el contraste o activa "Invertir".`
    );
  }

  const imgArea = w * h;
  const minCutLoopArea = Math.max(6, imgArea * 0.00014);
  const simplifyTol = [0.45, 0.85, 1.4, 2.2, 3.4][Math.max(0, Math.min(4, smoothLevel - 1))];

  const cutPaths = loopsToPaperPaths(scope, rawLoops, minCutLoopArea, simplifyTol);
  if (!cutPaths.length) {
    throw new Error(
      `La silueta de "${design.label}" quedó demasiado pequeña. Reduce el suavizado o ajusta el umbral.`
    );
  }

  let compound: paper.PathItem = new scope.CompoundPath({ children: cutPaths, insert: false });
  compound.reorient(false, true);

  if (effectiveDetailMode === 'silhouette') {
    const islands = extractSolidIslands(compound);
    let merged: paper.PathItem | null = null;
    for (const isl of islands) {
      merged = safeUnite(merged, isl.outer.clone({ insert: false }));
    }
    if (merged) compound = merged;
  }

  // Build synchronized inner-detail vector layer (Blue C01)
  let detailItem: paper.PathItem | null = null;
  if (innerDetailMask && effectiveDetailMode === 'engrave') {
    const detailLoops = traceBinaryContoursMarchingSquares(innerDetailMask, w, h);
    const minDetailArea = Math.max(3.5, imgArea * 0.000035);
    const detailTol = [0.35, 0.55, 0.85, 1.3, 2.0][Math.max(0, Math.min(4, smoothLevel - 1))];
    const detailPaths = loopsToPaperPaths(scope, detailLoops, minDetailArea, detailTol, 220);
    if (detailPaths.length > 0) {
      detailItem = new scope.CompoundPath({ children: detailPaths, insert: false });
    }
  }

  // Scale & align BOTH outer cut and inner details around the EXACT same pivot
  const measure = design.dimType === 'width' ? compound.bounds.width : compound.bounds.height;
  const sf = design.targetMm / Math.max(0.01, measure);
  const pivot1 = compound.bounds.topLeft.clone();
  compound.scale(sf, pivot1);
  const shift1 = pivot1.multiply(-1);
  compound.translate(shift1);
  if (detailItem) {
    detailItem.scale(sf, pivot1);
    detailItem.translate(shift1);

    // Limpieza de ruido: descartar micro-manchas y líneas dobles diminutas debajo del área mínima (mm²)
    const minAreaMm2 = Math.max(0, design.minDetailAreaMm2 ?? 1.5);
    if (minAreaMm2 > 0 && detailItem instanceof scope.CompoundPath) {
      const keptChildren = detailItem.children
        .filter((ch) => Math.abs((ch as paper.Path).area || 0) >= minAreaMm2)
        .map((ch) => ch.clone({ insert: false }) as paper.Path);
      detailItem.remove();
      detailItem =
        keptChildren.length > 0
          ? new scope.CompoundPath({ children: keptChildren, insert: false })
          : null;
    }
  }

  if (design.bridgeIslands !== false && design.hasStick) {
    const islandsNow = extractSolidIslands(compound);
    if (islandsNow.length > 1 && islandsNow.length <= 14) {
      compound = ensureSingleSolidPiece(compound, 2.2);
      const m2 = design.dimType === 'width' ? compound.bounds.width : compound.bounds.height;
      const sf2 = design.targetMm / Math.max(0.01, m2);
      const pivot2 = compound.bounds.topLeft.clone();
      compound.scale(sf2, pivot2);
      const shift2 = pivot2.multiply(-1);
      compound.translate(shift2);
      if (detailItem) {
        detailItem.scale(sf2, pivot2);
        detailItem.translate(shift2);
      }
    }
  }

  const bodyW = compound.bounds.width;
  const bodyH = compound.bounds.height;

  let finalItem: paper.PathItem;
  if (design.hasStick) {
    const stickRes = attachAcrylicStickWithShift(compound, stickLenMm, 'shape');
    finalItem = stickRes.item;
    if (detailItem) {
      detailItem.translate(stickRes.shift);
    }
  } else {
    const shiftFinal = compound.bounds.topLeft.multiply(-1);
    compound.translate(shiftFinal);
    if (detailItem) {
      detailItem.translate(shiftFinal);
    }
    finalItem = compound;
  }

  return {
    detectedAutoThreshold,
    piece: {
      uid: design.uid,
      id: design.id,
      label: design.label,
      qty: Math.max(1, design.qty || 1),
      specText: `${(design.targetMm / 10).toFixed(1).replace(/\.0$/, '')} cm ${
        design.dimType === 'width' ? 'ancho' : 'alto'
      }`,
      bodyWidthMm: bodyW,
      bodyHeightMm: bodyH,
      isSingleSolid: extractSolidIslands(finalItem).length === 1,
      item: finalItem,
      detailItem,
    },
  };
}

export function buildUploadedSvgTopper(
  design: TopperDesign,
  stickLenMm: number
): BuiltTopperPiece {
  const scope = getPaperScope();
  if (!design.svgRaw) throw new Error(`SVG vacío para "${design.label}"`);
  const imported = scope.project.importSVG(design.svgRaw, {
    insert: false,
    expandShapes: true,
  });
  if (!imported) throw new Error(`No se pudo leer el archivo SVG "${design.label}"`);

  const collected: paper.PathItem[] = [];
  const rootBounds = imported.bounds;
  const rootArea = rootBounds ? rootBounds.width * rootBounds.height : 0;

  const walk = (node: paper.Item | null) => {
    if (!node) return;
    if (node instanceof scope.Path || node instanceof scope.CompoundPath) {
      if (node.bounds.width < 0.05 || node.bounds.height < 0.05) return;
      const fillCol = node.fillColor;
      const isWhiteBg =
        fillCol &&
        fillCol.brightness > 0.96 &&
        rootArea > 0 &&
        node.bounds.width * node.bounds.height > rootArea * 0.85;
      if (isWhiteBg) return;
      collected.push(node.clone({ insert: false }));
    } else if (node.children) {
      node.children.forEach(walk);
    }
  };
  walk(imported);

  if (!collected.length) {
    throw new Error(`El SVG "${design.label}" no contiene trazos vectoriales válidos.`);
  }

  let bodyItem = collected[0];
  for (let i = 1; i < collected.length; i++) {
    bodyItem = safeUnite(bodyItem, collected[i]);
  }
  bodyItem.reorient(false, true);

  if (design.solidSilhouette) {
    const islands = extractSolidIslands(bodyItem);
    let merged: paper.PathItem | null = null;
    for (const isl of islands) {
      merged = safeUnite(merged, isl.outer.clone({ insert: false }));
    }
    if (merged) bodyItem = merged;
  }

  const measure = design.dimType === 'width' ? bodyItem.bounds.width : bodyItem.bounds.height;
  bodyItem.scale(design.targetMm / Math.max(0.01, measure), bodyItem.bounds.topLeft);
  bodyItem.translate(bodyItem.bounds.topLeft.multiply(-1));

  if (design.bridgeIslands !== false && design.hasStick) {
    const isl = extractSolidIslands(bodyItem);
    if (isl.length > 1 && isl.length <= 12) {
      bodyItem = ensureSingleSolidPiece(bodyItem, 2.2);
      const m2 = design.dimType === 'width' ? bodyItem.bounds.width : bodyItem.bounds.height;
      bodyItem.scale(design.targetMm / Math.max(0.01, m2), bodyItem.bounds.topLeft);
      bodyItem.translate(bodyItem.bounds.topLeft.multiply(-1));
    }
  }

  const bodyW = bodyItem.bounds.width;
  const bodyH = bodyItem.bounds.height;
  const finalItem = design.hasStick
    ? attachAcrylicStick(bodyItem, stickLenMm, 'shape')
    : bodyItem;
  finalItem.translate(finalItem.bounds.topLeft.multiply(-1));

  return {
    uid: design.uid,
    id: design.id,
    label: design.label,
    qty: Math.max(1, design.qty || 1),
    specText: `${(design.targetMm / 10).toFixed(1).replace(/\.0$/, '')} cm ${
      design.dimType === 'width' ? 'ancho' : 'alto'
    }`,
    bodyWidthMm: bodyW,
    bodyHeightMm: bodyH,
    isSingleSolid: extractSolidIslands(finalItem).length === 1,
    item: finalItem,
  };
}

// ============================================================================
// FAST 32-BIT BITSET 2MM-GRID NESTING ENGINE (EXACT 1:1 MM SVG OUTPUT)
// ============================================================================

const BITSET_MM_PER_CELL = 2; // 2mm bitmask cells -> 16x faster nesting while rotD stays exact 1:1 mm
let sharedNestCanvas: HTMLCanvasElement | null = null;
const bitmaskVariantCache = new Map<string, PieceBitmaskVariant>();

function getNestCanvas(w: number, h: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  if (!sharedNestCanvas) {
    sharedNestCanvas = document.createElement('canvas');
  }
  sharedNestCanvas.width = w;
  sharedNestCanvas.height = h;
  const ctx = sharedNestCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Error creando canvas para anidado.');
  return { canvas: sharedNestCanvas, ctx };
}

function rasterizePieceBitmask(
  svgPathD: string,
  detailSvgPathD: string,
  angleDeg: number,
  gapMm: number,
  cacheKey?: string
): PieceBitmaskVariant {
  if (cacheKey) {
    const cached = bitmaskVariantCache.get(cacheKey);
    if (cached) return cached;
  }

  const scope = getPaperScope();
  const tempItem = new scope.CompoundPath({ pathData: svgPathD, insert: false });
  const rotCenter = tempItem.bounds.center.clone();
  if (angleDeg !== 0) {
    tempItem.rotate(angleDeg, rotCenter);
  }
  const rotShift = tempItem.bounds.topLeft.multiply(-1);
  tempItem.translate(rotShift);

  const realW = tempItem.bounds.width;
  const realH = tempItem.bounds.height;
  const rotSvgEl = tempItem.exportSVG({ asString: false, precision: 2 }) as SVGElement;
  const rotD = rotSvgEl.getAttribute('d') || '';

  let detailRotD: string | undefined;
  if (detailSvgPathD && detailSvgPathD.length > 4) {
    const tempDetail = new scope.CompoundPath({ pathData: detailSvgPathD, insert: false });
    if (angleDeg !== 0) {
      tempDetail.rotate(angleDeg, rotCenter);
    }
    tempDetail.translate(rotShift);
    const detEl = tempDetail.exportSVG({ asString: false, precision: 2 }) as SVGElement;
    const dStr = detEl.getAttribute('d') || '';
    if (dStr.length > 4) detailRotD = dStr;
  }

  const invScale = 1 / BITSET_MM_PER_CELL;
  const padCells = Math.ceil((gapMm + 1) * invScale);
  const rWCells = Math.max(1, Math.ceil(realW * invScale));
  const rHCells = Math.max(1, Math.ceil(realH * invScale));
  const cW = rWCells + padCells * 2;
  const cH = rHCells + padCells * 2;

  const { ctx } = getNestCanvas(cW, cH);
  const path2D = new Path2D(rotD);

  ctx.clearRect(0, 0, cW, cH);
  ctx.save();
  ctx.translate(padCells, padCells);
  ctx.scale(invScale, invScale);
  ctx.fillStyle = '#000';
  ctx.fill(path2D, 'evenodd');
  ctx.restore();
  const exactData = ctx.getImageData(0, 0, cW, cH).data;

  ctx.save();
  ctx.translate(padCells, padCells);
  ctx.scale(invScale, invScale);
  ctx.strokeStyle = '#000';
  ctx.lineWidth = (gapMm + 0.8) * 2;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke(path2D);
  ctx.restore();
  const marginData = ctx.getImageData(0, 0, cW, cH).data;

  const wordsPerRow = Math.ceil(cW / 32);
  const exactRows: BitmaskRow[] = [];
  const marginRows: BitmaskRow[] = [];

  for (let y = 0; y < cH; y++) {
    const eRow = new Uint32Array(wordsPerRow);
    const mRow = new Uint32Array(wordsPerRow);
    let eHas = false;
    let mHas = false;
    const rowOffset = y * cW * 4;
    for (let x = 0; x < cW; x++) {
      const idx = rowOffset + x * 4 + 3;
      if (exactData[idx] > 20) {
        eRow[x >> 5] |= 1 << (x & 31);
        eHas = true;
      }
      if (marginData[idx] > 20) {
        mRow[x >> 5] |= 1 << (x & 31);
        mHas = true;
      }
    }
    if (eHas) exactRows.push({ y, words: eRow });
    if (mHas) marginRows.push({ y, words: mRow });
  }

  const variant: PieceBitmaskVariant = {
    angleDeg,
    rotD,
    detailRotD,
    width: realW,
    height: realH,
    cW,
    cH,
    pad: padCells,
    wordsPerRow,
    exactRows,
    marginRows,
  };

  if (cacheKey) {
    if (bitmaskVariantCache.size > 140) {
      bitmaskVariantCache.clear();
    }
    bitmaskVariantCache.set(cacheKey, variant);
  }
  return variant;
}

export async function packPiecesOptimallyAsync(
  pieces: BuiltTopperPiece[],
  mode: NestingMode,
  gapMm: number,
  options?: {
    isCancelled?: () => boolean;
    onProgress?: (label: string) => void;
    pieceKeyByUid?: Map<string, string>;
  }
): Promise<NestingLayoutResult | null> {
  if (!pieces.length) {
    return { placed: [], sheetWidthMm: 100, sheetHeightMm: 100, savedPct: 0 };
  }

  const isCancelled = options?.isCancelled || (() => false);
  const invScale = 1 / BITSET_MM_PER_CELL;

  let totalBboxArea = 0;
  let maxSide = 120;
  for (const p of pieces) {
    const qty = Math.max(1, p.qty || 1);
    const w = p.item.bounds.width + gapMm * 2;
    const h = p.item.bounds.height + gapMm * 2;
    totalBboxArea += w * h * qty;
    maxSide = Math.max(maxSide, w, h);
  }

  const rawDimMm = Math.max(
    544,
    Math.ceil(Math.sqrt(totalBboxArea * 2.6)),
    Math.ceil(maxSide * 2.2)
  );
  const rawDimCells = Math.ceil(rawDimMm * invScale);
  const BOARD_W = Math.min(640, Math.max(256, Math.ceil(rawDimCells / 32) * 32));
  const BOARD_H = BOARD_W;
  const BOARD_WORDS = BOARD_W >> 5;
  const board = new Uint32Array(BOARD_H * BOARD_WORDS);

  const allowedAngles =
    mode === 'optimal' ? [0, 180, 90, 270] : mode === 'flip' ? [0, 180] : [0];

  const maskByUid = new Map<string, PieceBitmaskVariant[]>();
  for (let i = 0; i < pieces.length; i++) {
    if (isCancelled()) return null;
    const p = pieces[i];
    const baseKey = options?.pieceKeyByUid?.get(p.uid);
    const svgEl = p.item.exportSVG({ asString: false, precision: 2 }) as SVGElement;
    const d = svgEl.getAttribute('d') || '';
    const detailEl = p.detailItem
      ? (p.detailItem.exportSVG({ asString: false, precision: 2 }) as SVGElement)
      : null;
    const detailD = detailEl?.getAttribute('d') || '';
    const variants: PieceBitmaskVariant[] = [];
    for (const ang of allowedAngles) {
      const ck = baseKey ? `${baseKey}|a${ang}|g${gapMm}` : undefined;
      variants.push(rasterizePieceBitmask(d, detailD, ang, gapMm, ck));
    }
    maskByUid.set(p.uid, variants);
    if (pieces.length > 2) {
      await yieldToMainThread();
    }
  }

  if (isCancelled()) return null;

  const expanded: Array<{
    piece: BuiltTopperPiece;
    copyIndex: number;
    variants: PieceBitmaskVariant[];
  }> = [];

  for (const p of pieces) {
    const qty = Math.max(1, p.qty || 1);
    const variants = maskByUid.get(p.uid) || [];
    for (let c = 0; c < qty; c++) {
      expanded.push({ piece: p, copyIndex: c + 1, variants });
    }
  }

  expanded.sort((a, b) => {
    const areaA = a.piece.item.bounds.width * a.piece.item.bounds.height;
    const areaB = b.piece.item.bounds.width * b.piece.item.bounds.height;
    return areaB - areaA;
  });

  const collides = (marginRows: BitmaskRow[], ox: number, oy: number): boolean => {
    const wordShift = ox >> 5;
    const bitShift = ox & 31;
    const invShift = 32 - bitShift;

    for (let i = 0; i < marginRows.length; i++) {
      const rowObj = marginRows[i];
      const by = oy + rowObj.y;
      if (by < 0 || by >= BOARD_H) return true;
      const bRowBase = by * BOARD_WORDS + wordShift;
      const words = rowObj.words;

      if (bitShift === 0) {
        for (let w = 0; w < words.length; w++) {
          const val = words[w];
          if (val && (board[bRowBase + w] & val)) return true;
        }
      } else {
        for (let w = 0; w < words.length; w++) {
          const val = words[w];
          if (!val) continue;
          if (board[bRowBase + w] & (val << bitShift)) return true;
          if (wordShift + w + 1 < BOARD_WORDS && (board[bRowBase + w + 1] & (val >>> invShift))) {
            return true;
          }
        }
      }
    }
    return false;
  };

  const stamp = (exactRows: BitmaskRow[], ox: number, oy: number) => {
    const wordShift = ox >> 5;
    const bitShift = ox & 31;
    const invShift = 32 - bitShift;

    for (let i = 0; i < exactRows.length; i++) {
      const rowObj = exactRows[i];
      const by = oy + rowObj.y;
      if (by < 0 || by >= BOARD_H) continue;
      const bRowBase = by * BOARD_WORDS + wordShift;
      const words = rowObj.words;

      if (bitShift === 0) {
        for (let w = 0; w < words.length; w++) {
          board[bRowBase + w] |= words[w];
        }
      } else {
        for (let w = 0; w < words.length; w++) {
          const val = words[w];
          if (!val) continue;
          board[bRowBase + w] |= val << bitShift;
          if (wordShift + w + 1 < BOARD_WORDS) {
            board[bRowBase + w + 1] |= val >>> invShift;
          }
        }
      }
    }
  };

  const placed: PlacedTopperPiece[] = [];
  let curMaxXCells = 0;
  let curMaxYCells = 0;
  const ORIGIN = 6; // cells (= 12mm)

  for (let idx = 0; idx < expanded.length; idx++) {
    if (isCancelled()) return null;
    if (expanded.length > 2 && idx > 0) {
      options?.onProgress?.(`Anidando pieza ${idx + 1}/${expanded.length}...`);
      await yieldToMainThread();
    }

    const { piece, copyIndex, variants } = expanded[idx];
    if (!variants.length) continue;

    if (idx === 0) {
      const v0 = variants[0];
      const ox = ORIGIN;
      const oy = ORIGIN;
      stamp(v0.exactRows, ox, oy);
      const pxCells = ox + v0.pad;
      const pyCells = oy + v0.pad;
      curMaxXCells = pxCells + v0.width * invScale;
      curMaxYCells = pyCells + v0.height * invScale;
      placed.push({
        piece,
        copyIndex,
        variant: v0,
        x: pxCells * BITSET_MM_PER_CELL,
        y: pyCells * BITSET_MM_PER_CELL,
      });
      continue;
    }

    let best: { v: PieceBitmaskVariant; ox: number; oy: number } | null = null;
    let bestScore = Infinity;

    const searchLimitX = Math.min(BOARD_W - 10, Math.ceil(curMaxXCells) + 85);
    const searchLimitY = Math.min(BOARD_H - 10, Math.ceil(curMaxYCells) + 85);

    const step = expanded.length > 10 ? 4 : 3;
    for (const v of variants) {
      const vWCells = v.width * invScale;
      const vHCells = v.height * invScale;
      const maxOx = Math.min(BOARD_W - v.cW - 1, searchLimitX);
      const maxOy = Math.min(BOARD_H - v.cH - 1, searchLimitY);

      for (let oy = ORIGIN - v.pad; oy <= maxOy; oy += step) {
        if (oy < 0) continue;
        const newBottom = Math.max(curMaxYCells, oy + v.pad + vHCells);

        for (let ox = ORIGIN - v.pad; ox <= maxOx; ox += step) {
          if (ox < 0) continue;
          const newRight = Math.max(curMaxXCells, ox + v.pad + vWCells);

          const wSheet = newRight - ORIGIN;
          const hSheet = newBottom - ORIGIN;
          const aspectPenalty = Math.abs(wSheet - hSheet * 1.25) * 22;
          const score = wSheet * hSheet + aspectPenalty + (ox * 2 + oy * 2);

          if (score >= bestScore) continue;
          if (!collides(v.marginRows, ox, oy)) {
            bestScore = score;
            best = { v, ox, oy };
          }
        }
      }
    }

    if (best) {
      const v = best.v;
      const vWCells = v.width * invScale;
      const vHCells = v.height * invScale;
      const startX = Math.max(0, best.ox - step);
      const endX = Math.min(BOARD_W - v.cW - 1, best.ox + step);
      const startY = Math.max(0, best.oy - step);
      const endY = Math.min(BOARD_H - v.cH - 1, best.oy + step);

      for (let oy = startY; oy <= endY; oy++) {
        const newBottom = Math.max(curMaxYCells, oy + v.pad + vHCells);
        for (let ox = startX; ox <= endX; ox++) {
          const newRight = Math.max(curMaxXCells, ox + v.pad + vWCells);
          const wSheet = newRight - ORIGIN;
          const hSheet = newBottom - ORIGIN;
          const aspectPenalty = Math.abs(wSheet - hSheet * 1.25) * 22;
          const score = wSheet * hSheet + aspectPenalty + (ox * 2 + oy * 2);

          if (score < bestScore && !collides(v.marginRows, ox, oy)) {
            bestScore = score;
            best = { v, ox, oy };
          }
        }
      }

      stamp(best.v.exactRows, best.ox, best.oy);
      const pxCells = best.ox + best.v.pad;
      const pyCells = best.oy + best.v.pad;
      curMaxXCells = Math.max(curMaxXCells, pxCells + best.v.width * invScale);
      curMaxYCells = Math.max(curMaxYCells, pyCells + best.v.height * invScale);
      placed.push({
        piece,
        copyIndex,
        variant: best.v,
        x: pxCells * BITSET_MM_PER_CELL,
        y: pyCells * BITSET_MM_PER_CELL,
      });
    } else {
      const v0 = variants[0];
      const pxMm = (ORIGIN + v0.pad) * BITSET_MM_PER_CELL;
      const pyMm = curMaxYCells * BITSET_MM_PER_CELL + gapMm + 2;
      curMaxXCells = Math.max(curMaxXCells, (pxMm + v0.width) * invScale);
      curMaxYCells = (pyMm + v0.height) * invScale;
      placed.push({ piece, copyIndex, variant: v0, x: pxMm, y: pyMm });
    }
  }

  const OUTER_MARGIN = 4;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const pl of placed) {
    minX = Math.min(minX, pl.x);
    minY = Math.min(minY, pl.y);
    maxX = Math.max(maxX, pl.x + pl.variant.width);
    maxY = Math.max(maxY, pl.y + pl.variant.height);
  }

  const normalized = placed.map((pl) => ({
    ...pl,
    x: pl.x - minX + OUTER_MARGIN,
    y: pl.y - minY + OUTER_MARGIN,
  }));

  const sheetW = maxX - minX + OUTER_MARGIN * 2;
  const sheetH = maxY - minY + OUTER_MARGIN * 2;
  const savedPct = Math.max(
    0,
    Math.round((1 - (sheetW * sheetH) / Math.max(1, totalBboxArea * 1.15)) * 100)
  );

  return {
    placed: normalized,
    sheetWidthMm: sheetW,
    sheetHeightMm: sheetH,
    savedPct,
  };
}

export function packPiecesOptimally(
  pieces: BuiltTopperPiece[],
  mode: NestingMode,
  gapMm: number
): NestingLayoutResult {
  // Synchronous fallback wrapper retained for backward compatibility
  if (!pieces.length) {
    return { placed: [], sheetWidthMm: 100, sheetHeightMm: 100, savedPct: 0 };
  }
  const placed: PlacedTopperPiece[] = [];
  let cursorX = 4;
  let maxH = 0;
  for (const p of pieces) {
    const svgEl = p.item.exportSVG({ asString: false, precision: 2 }) as SVGElement;
    const d = svgEl.getAttribute('d') || '';
    const detailEl = p.detailItem
      ? (p.detailItem.exportSVG({ asString: false, precision: 2 }) as SVGElement)
      : null;
    const detailD = detailEl?.getAttribute('d') || '';
    const v = rasterizePieceBitmask(d, detailD, 0, gapMm);
    for (let c = 0; c < Math.max(1, p.qty || 1); c++) {
      placed.push({ piece: p, copyIndex: c + 1, variant: v, x: cursorX, y: 4 });
      cursorX += v.width + gapMm;
      maxH = Math.max(maxH, v.height);
    }
  }
  return {
    placed,
    sheetWidthMm: Math.max(100, cursorX + 4),
    sheetHeightMm: Math.max(100, maxH + 8),
    savedPct: 0,
  };
}

// ============================================================================
// CLEAN 1:1 MM LASER SVG EXPORTER
// ============================================================================

export function buildCleanLaserSvg(
  layout: NestingLayoutResult,
  strokeMode: StrokeOutputMode
): string {
  const w = layout.sheetWidthMm.toFixed(2);
  const h = layout.sheetHeightMm.toFixed(2);

  let pathAttrs = 'fill="#000000" stroke="none" fill-rule="evenodd"';
  if (strokeMode === 'cut_black') {
    pathAttrs = 'fill="none" stroke="#000000" stroke-width="0.15"';
  } else if (strokeMode === 'cut_blue') {
    pathAttrs = 'fill="none" stroke="#0000FF" stroke-width="0.15"';
  } else if (strokeMode === 'cut_red') {
    pathAttrs = 'fill="none" stroke="#FF0000" stroke-width="0.15"';
  } else if (strokeMode === 'cut_green') {
    pathAttrs = 'fill="none" stroke="#00E000" stroke-width="0.15"';
  } else if (strokeMode === 'cut_yellow') {
    pathAttrs = 'fill="none" stroke="#D0D000" stroke-width="0.15"';
  } else if (strokeMode === 'cut_orange') {
    pathAttrs = 'fill="none" stroke="#FF8000" stroke-width="0.15"';
  }

  // Inner details use Blue C01 (#0000FF) unless cut layer is already Blue (then Green C03 #00E000)
  const detailStrokeHex = strokeMode === 'cut_blue' ? '#00E000' : '#0000FF';

  const pathsXml = layout.placed
    .map((pl) => {
      const tx = pl.x.toFixed(2);
      const ty = pl.y.toFixed(2);
      const suffix = pl.piece.qty > 1 ? `_${pl.copyIndex}` : '';
      const detailLine = pl.variant.detailRotD
        ? `\n    <path d="${pl.variant.detailRotD}" fill="none" stroke="${detailStrokeHex}" stroke-width="0.15" />`
        : '';
      return `  <g id="topper_${pl.piece.id}${suffix}" transform="translate(${tx}, ${ty})">\n    <path d="${pl.variant.rotD}" ${pathAttrs} />${detailLine}\n  </g>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<svg xmlns="http://www.w3.org/2000/svg"
     width="${w}mm"
     height="${h}mm"
     viewBox="0 0 ${w} ${h}"
     style="background-color:#ffffff">
${pathsXml}
</svg>`;
}

export function exportLayoutToPng300Dpi(
  cleanSvgString: string,
  layout: NestingLayoutResult,
  filename = 'plano_toppers_acrilico_300dpi.png'
): Promise<void> {
  return new Promise((resolve, reject) => {
    const pxPerMm = 300 / 25.4;
    const widthPx = Math.min(4800, Math.round(layout.sheetWidthMm * pxPerMm));
    const heightPx = Math.min(4800, Math.round(layout.sheetHeightMm * pxPerMm));

    const blob = new Blob([cleanSvgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = widthPx;
        canvas.height = heightPx;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(url);
          reject(new Error('No se pudo generar el lienzo PNG.'));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, widthPx, heightPx);
        ctx.drawImage(img, 0, 0, widthPx, heightPx);
        URL.revokeObjectURL(url);

        const pngUrl = canvas.toDataURL('image/png');
        const a = document.createElement('a');
        a.href = pngUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        resolve();
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Error renderizando imagen PNG.'));
    };
    img.src = url;
  });
}
