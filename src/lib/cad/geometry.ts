import { CadShape, LayerColorHex, Point2D, Polyline2D } from './types';

export function computeBBox(polylines: Polyline2D[]): CadShape['bbox'] {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let hasPoints = false;

  for (const pl of polylines) {
    for (const pt of pl.points) {
      hasPoints = true;
      if (pt.x < minX) minX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y > maxY) maxY = pt.y;
    }
  }

  if (!hasPoints) {
    return { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0 };
  }

  return {
    minX,
    minY,
    maxX,
    maxY,
    width: Math.max(0.01, maxX - minX),
    height: Math.max(0.01, maxY - minY),
  };
}

export function createShape(
  name: string,
  layerColor: LayerColorHex,
  polylines: Polyline2D[],
  groupId?: string
): CadShape {
  return {
    id: `shp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    layerColor,
    groupId,
    polylines,
    bbox: computeBBox(polylines),
  };
}

export function translateShape(shape: CadShape, dx: number, dy: number): CadShape {
  const polylines = shape.polylines.map((pl) => ({
    ...pl,
    points: pl.points.map((p) => ({ x: p.x + dx, y: p.y + dy })),
  }));
  return {
    ...shape,
    polylines,
    bbox: computeBBox(polylines),
  };
}

export function scaleShapeFromOrigin(
  shape: CadShape,
  targetWidthMm: number,
  targetHeightMm: number
): CadShape {
  const { minX, minY, width, height } = shape.bbox;
  const sx = width > 0 ? targetWidthMm / width : 1;
  const sy = height > 0 ? targetHeightMm / height : 1;
  const polylines = shape.polylines.map((pl) => ({
    ...pl,
    points: pl.points.map((p) => ({
      x: minX + (p.x - minX) * sx,
      y: minY + (p.y - minY) * sy,
    })),
  }));
  return {
    ...shape,
    polylines,
    bbox: computeBBox(polylines),
  };
}

export function rotateShape(shape: CadShape, angleDeg: number): CadShape {
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const cx = (shape.bbox.minX + shape.bbox.maxX) / 2;
  const cy = (shape.bbox.minY + shape.bbox.maxY) / 2;

  const polylines = shape.polylines.map((pl) => ({
    ...pl,
    points: pl.points.map((p) => {
      const dx = p.x - cx;
      const dy = p.y - cy;
      return {
        x: cx + dx * cos - dy * sin,
        y: cy + dx * sin + dy * cos,
      };
    }),
  }));

  return {
    ...shape,
    polylines,
    bbox: computeBBox(polylines),
  };
}

export function mirrorShape(shape: CadShape, axis: 'x' | 'y'): CadShape {
  const cx = (shape.bbox.minX + shape.bbox.maxX) / 2;
  const cy = (shape.bbox.minY + shape.bbox.maxY) / 2;
  const polylines = shape.polylines.map((pl) => ({
    ...pl,
    points: pl.points.map((p) => ({
      x: axis === 'x' ? cx - (p.x - cx) : p.x,
      y: axis === 'y' ? cy - (p.y - cy) : p.y,
    })),
  }));
  return {
    ...shape,
    polylines,
    bbox: computeBBox(polylines),
  };
}

export function rotateShapeAroundCenter(
  shape: CadShape,
  angleDeg: number,
  cx: number,
  cy: number
): CadShape {
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const polylines = shape.polylines.map((pl) => ({
    ...pl,
    points: pl.points.map((p) => {
      const dx = p.x - cx;
      const dy = p.y - cy;
      return {
        x: cx + dx * cos - dy * sin,
        y: cy + dx * sin + dy * cos,
      };
    }),
  }));
  return {
    ...shape,
    polylines,
    bbox: computeBBox(polylines),
  };
}

export function toggleShapeClosed(shape: CadShape): CadShape {
  const polylines = shape.polylines.map((pl) => {
    if (pl.points.length < 2) return pl;
    if (pl.closed) {
      const pts = [...pl.points];
      const first = pts[0];
      const last = pts[pts.length - 1];
      if (pts.length > 2 && Math.hypot(first.x - last.x, first.y - last.y) < 0.05) {
        pts.pop();
      }
      return { closed: false, points: pts };
    }
    const pts = [...pl.points];
    const first = pts[0];
    const last = pts[pts.length - 1];
    if (Math.hypot(first.x - last.x, first.y - last.y) >= 0.05) {
      pts.push({ ...first });
    }
    return { closed: true, points: pts };
  });
  return {
    ...shape,
    polylines,
    bbox: computeBBox(polylines),
  };
}

export function reverseShapeDirection(shape: CadShape): CadShape {
  const polylines = shape.polylines.map((pl) => ({
    ...pl,
    points: [...pl.points].reverse(),
  }));
  return {
    ...shape,
    polylines,
    bbox: computeBBox(polylines),
  };
}

export function simplifyPolylineRDP(points: Point2D[], tolerance: number): Point2D[] {
  if (points.length <= 2 || tolerance <= 0) return points;

  let maxDist = 0;
  let index = 0;
  const first = points[0];
  const last = points[points.length - 1];
  const dx = last.x - first.x;
  const dy = last.y - first.y;
  const lenSq = dx * dx + dy * dy;

  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i];
    let dist: number;
    if (lenSq === 0) {
      dist = Math.hypot(p.x - first.x, p.y - first.y);
    } else {
      const t = Math.max(0, Math.min(1, ((p.x - first.x) * dx + (p.y - first.y) * dy) / lenSq));
      const projX = first.x + t * dx;
      const projY = first.y + t * dy;
      dist = Math.hypot(p.x - projX, p.y - projY);
    }
    if (dist > maxDist) {
      maxDist = dist;
      index = i;
    }
  }

  if (maxDist > tolerance) {
    const left = simplifyPolylineRDP(points.slice(0, index + 1), tolerance);
    const right = simplifyPolylineRDP(points.slice(index), tolerance);
    return [...left.slice(0, -1), ...right];
  }
  return [first, last];
}

export function simplifyShape(shape: CadShape, toleranceMm = 0.35): CadShape {
  const polylines = shape.polylines.map((pl) => {
    if (pl.points.length <= 3) return pl;
    const simplified = simplifyPolylineRDP(pl.points, toleranceMm);
    return {
      ...pl,
      points: simplified.length >= 2 ? simplified : pl.points,
    };
  });
  return {
    ...shape,
    polylines,
    bbox: computeBBox(polylines),
  };
}

export function createRectShape(
  x: number,
  y: number,
  w: number,
  h: number,
  layerColor: LayerColorHex
): CadShape {
  const x0 = Math.min(x, x + w);
  const y0 = Math.min(y, y + h);
  const x1 = Math.max(x, x + w);
  const y1 = Math.max(y, y + h);
  return createShape(`Rectángulo ${Math.round(x1 - x0)}×${Math.round(y1 - y0)}mm`, layerColor, [
    {
      closed: true,
      points: [
        { x: x0, y: y0 },
        { x: x1, y: y0 },
        { x: x1, y: y1 },
        { x: x0, y: y1 },
        { x: x0, y: y0 },
      ],
    },
  ]);
}

export function createCircleShape(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  layerColor: LayerColorHex
): CadShape {
  const pts: Point2D[] = [];
  const steps = 48;
  for (let i = 0; i <= steps; i++) {
    const a = (i * Math.PI * 2) / steps;
    pts.push({ x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) });
  }
  return createShape(
    Math.abs(rx - ry) < 0.5
      ? `Círculo Ø${Math.round(rx * 2)}mm`
      : `Elipse ${Math.round(rx * 2)}×${Math.round(ry * 2)}mm`,
    layerColor,
    [{ closed: true, points: pts }]
  );
}

export function createLineShape(
  points: Point2D[],
  layerColor: LayerColorHex,
  closed = false
): CadShape {
  const pts = closed && points.length >= 3 ? [...points, { ...points[0] }] : points;
  return createShape(points.length === 2 ? 'Línea' : 'Polilínea', layerColor, [
    { closed, points: pts },
  ]);
}

/**
 * Tessellate Cubic Bezier Curve to polyline points
 */
function tessellateCubicBezier(
  p0: Point2D,
  p1: Point2D,
  p2: Point2D,
  p3: Point2D,
  segments = 16
): Point2D[] {
  const pts: Point2D[] = [];
  for (let i = 1; i <= segments; i++) {
    const t = i / segments;
    const mt = 1 - t;
    const x =
      mt * mt * mt * p0.x +
      3 * mt * mt * t * p1.x +
      3 * mt * t * t * p2.x +
      t * t * t * p3.x;
    const y =
      mt * mt * mt * p0.y +
      3 * mt * mt * t * p1.y +
      3 * mt * t * t * p2.y +
      t * t * t * p3.y;
    pts.push({ x, y });
  }
  return pts;
}

/**
 * Tessellate Quadratic Bezier Curve to polyline points
 */
function tessellateQuadBezier(
  p0: Point2D,
  p1: Point2D,
  p2: Point2D,
  segments = 12
): Point2D[] {
  const pts: Point2D[] = [];
  for (let i = 1; i <= segments; i++) {
    const t = i / segments;
    const mt = 1 - t;
    const x = mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x;
    const y = mt * mt * p0.y + 2 * mt * t * p1.y + t * t * p2.y;
    pts.push({ x, y });
  }
  return pts;
}

/**
 * Parse SVG Arc command (A / a) using SVG parameterization -> center parameterization
 */
function tessellateSvgArc(
  p0: Point2D,
  rxIn: number,
  ryIn: number,
  xAxisRotationDeg: number,
  largeArcFlag: number,
  sweepFlag: number,
  p1: Point2D,
  segments = 20
): Point2D[] {
  if (p0.x === p1.x && p0.y === p1.y) return [];
  let rx = Math.abs(rxIn);
  let ry = Math.abs(ryIn);
  if (rx === 0 || ry === 0) return [p1];

  const phi = (xAxisRotationDeg * Math.PI) / 180;
  const cosPhi = Math.cos(phi);
  const sinPhi = Math.sin(phi);

  const dx2 = (p0.x - p1.x) / 2;
  const dy2 = (p0.y - p1.y) / 2;
  const x1p = cosPhi * dx2 + sinPhi * dy2;
  const y1p = -sinPhi * dx2 + cosPhi * dy2;

  const rxSq = rx * rx;
  const rySq = ry * ry;
  const x1pSq = x1p * x1p;
  const y1pSq = y1p * y1p;

  const lambda = x1pSq / rxSq + y1pSq / rySq;
  if (lambda > 1) {
    const sqrtLambda = Math.sqrt(lambda);
    rx *= sqrtLambda;
    ry *= sqrtLambda;
  }

  const rx2 = rx * rx;
  const ry2 = ry * ry;
  const num = Math.max(0, rx2 * ry2 - rx2 * y1pSq - ry2 * x1pSq);
  const den = rx2 * y1pSq + ry2 * x1pSq;
  const coef = (largeArcFlag === sweepFlag ? -1 : 1) * Math.sqrt(den > 0 ? num / den : 0);

  const cxp = coef * ((rx * y1p) / ry);
  const cyp = coef * (-(ry * x1p) / rx);

  const cx = cosPhi * cxp - sinPhi * cyp + (p0.x + p1.x) / 2;
  const cy = sinPhi * cxp + cosPhi * cyp + (p0.y + p1.y) / 2;

  const vecAngle = (ux: number, uy: number, vx: number, vy: number) => {
    const dot = ux * vx + uy * vy;
    const len = Math.sqrt((ux * ux + uy * uy) * (vx * vx + vy * vy));
    const ratio = Math.min(1, Math.max(-1, dot / (len || 1)));
    const sign = ux * vy - uy * vx < 0 ? -1 : 1;
    return sign * Math.acos(ratio);
  };

  const theta1 = vecAngle(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
  let dTheta = vecAngle(
    (x1p - cxp) / rx,
    (y1p - cyp) / ry,
    (-x1p - cxp) / rx,
    (-y1p - cyp) / ry
  );

  if (sweepFlag === 0 && dTheta > 0) dTheta -= 2 * Math.PI;
  if (sweepFlag === 1 && dTheta < 0) dTheta += 2 * Math.PI;

  const pts: Point2D[] = [];
  for (let i = 1; i <= segments; i++) {
    const t = theta1 + (dTheta * i) / segments;
    const px = cx + cosPhi * rx * Math.cos(t) - sinPhi * ry * Math.sin(t);
    const py = cy + sinPhi * rx * Math.cos(t) + cosPhi * ry * Math.sin(t);
    pts.push({ x: px, y: py });
  }
  return pts;
}

/**
 * Full SVG Path `d` attribute parser supporting M, L, H, V, C, S, Q, T, A, Z
 */
export function parseSvgPathData(d: string): Polyline2D[] {
  const tokens =
    d.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g) || [];
  const polylines: Polyline2D[] = [];

  let i = 0;
  let cmd = '';
  let cur: Point2D = { x: 0, y: 0 };
  let startPt: Point2D = { x: 0, y: 0 };
  let lastCtrl: Point2D | null = null;
  let currentPoly: Point2D[] = [];

  const isNumber = (tok: string | undefined) =>
    tok !== undefined && !/^[a-zA-Z]$/.test(tok);
  const nextNum = () => parseFloat(tokens[i++] || '0');

  const flushPoly = (closed: boolean) => {
    if (currentPoly.length >= 2) {
      polylines.push({ points: currentPoly, closed });
    }
    currentPoly = [];
  };

  while (i < tokens.length) {
    if (/^[a-zA-Z]$/.test(tokens[i])) {
      cmd = tokens[i++];
    }

    switch (cmd) {
      case 'M':
      case 'm': {
        flushPoly(false);
        const rel = cmd === 'm';
        const nx = nextNum() + (rel ? cur.x : 0);
        const ny = nextNum() + (rel ? cur.y : 0);
        cur = { x: nx, y: ny };
        startPt = { ...cur };
        currentPoly = [cur];
        lastCtrl = null;
        cmd = rel ? 'l' : 'L';
        break;
      }
      case 'L':
      case 'l': {
        const rel = cmd === 'l';
        while (isNumber(tokens[i])) {
          cur = {
            x: nextNum() + (rel ? cur.x : 0),
            y: nextNum() + (rel ? cur.y : 0),
          };
          currentPoly.push(cur);
        }
        lastCtrl = null;
        break;
      }
      case 'H':
      case 'h': {
        const rel = cmd === 'h';
        while (isNumber(tokens[i])) {
          cur = { x: nextNum() + (rel ? cur.x : 0), y: cur.y };
          currentPoly.push(cur);
        }
        lastCtrl = null;
        break;
      }
      case 'V':
      case 'v': {
        const rel = cmd === 'v';
        while (isNumber(tokens[i])) {
          cur = { x: cur.x, y: nextNum() + (rel ? cur.y : 0) };
          currentPoly.push(cur);
        }
        lastCtrl = null;
        break;
      }
      case 'C':
      case 'c': {
        const rel = cmd === 'c';
        while (isNumber(tokens[i])) {
          const p1 = { x: nextNum() + (rel ? cur.x : 0), y: nextNum() + (rel ? cur.y : 0) };
          const p2 = { x: nextNum() + (rel ? cur.x : 0), y: nextNum() + (rel ? cur.y : 0) };
          const p3 = { x: nextNum() + (rel ? cur.x : 0), y: nextNum() + (rel ? cur.y : 0) };
          currentPoly.push(...tessellateCubicBezier(cur, p1, p2, p3, 14));
          lastCtrl = p2;
          cur = p3;
        }
        break;
      }
      case 'S':
      case 's': {
        const rel = cmd === 's';
        while (isNumber(tokens[i])) {
          const p1: Point2D = lastCtrl
            ? { x: 2 * cur.x - lastCtrl.x, y: 2 * cur.y - lastCtrl.y }
            : cur;
          const p2 = { x: nextNum() + (rel ? cur.x : 0), y: nextNum() + (rel ? cur.y : 0) };
          const p3 = { x: nextNum() + (rel ? cur.x : 0), y: nextNum() + (rel ? cur.y : 0) };
          currentPoly.push(...tessellateCubicBezier(cur, p1, p2, p3, 14));
          lastCtrl = p2;
          cur = p3;
        }
        break;
      }
      case 'Q':
      case 'q': {
        const rel = cmd === 'q';
        while (isNumber(tokens[i])) {
          const p1 = { x: nextNum() + (rel ? cur.x : 0), y: nextNum() + (rel ? cur.y : 0) };
          const p2 = { x: nextNum() + (rel ? cur.x : 0), y: nextNum() + (rel ? cur.y : 0) };
          currentPoly.push(...tessellateQuadBezier(cur, p1, p2, 12));
          lastCtrl = p1;
          cur = p2;
        }
        break;
      }
      case 'T':
      case 't': {
        const rel = cmd === 't';
        while (isNumber(tokens[i])) {
          const p1: Point2D = lastCtrl
            ? { x: 2 * cur.x - lastCtrl.x, y: 2 * cur.y - lastCtrl.y }
            : cur;
          const p2 = { x: nextNum() + (rel ? cur.x : 0), y: nextNum() + (rel ? cur.y : 0) };
          currentPoly.push(...tessellateQuadBezier(cur, p1, p2, 12));
          lastCtrl = p1;
          cur = p2;
        }
        break;
      }
      case 'A':
      case 'a': {
        const rel = cmd === 'a';
        while (isNumber(tokens[i])) {
          const rx = nextNum();
          const ry = nextNum();
          const rot = nextNum();
          const large = nextNum();
          const sweep = nextNum();
          const pEnd = {
            x: nextNum() + (rel ? cur.x : 0),
            y: nextNum() + (rel ? cur.y : 0),
          };
          currentPoly.push(...tessellateSvgArc(cur, rx, ry, rot, large, sweep, pEnd, 18));
          cur = pEnd;
        }
        lastCtrl = null;
        break;
      }
      case 'Z':
      case 'z': {
        if (currentPoly.length > 0) {
          currentPoly.push({ ...startPt });
          flushPoly(true);
        }
        cur = { ...startPt };
        lastCtrl = null;
        break;
      }
      default: {
        i++;
        break;
      }
    }
  }

  flushPoly(false);
  return polylines;
}

function mapStrokeColorToLayer(stroke: string | null, fallback: LayerColorHex): LayerColorHex {
  if (!stroke || stroke === 'none') return fallback;
  const s = stroke.trim().toLowerCase();
  if (s === '#ff0000' || s === 'red' || s === 'rgb(255,0,0)') return '#FF0000';
  if (s === '#0000ff' || s === 'blue' || s === 'rgb(0,0,255)') return '#0000FF';
  if (s === '#00e000' || s === '#00aa00' || s === '#00ff00' || s === 'green') return '#00E000';
  if (s === '#d0d000' || s === '#ffff00' || s === 'yellow') return '#D0D000';
  if (s === '#ff8000' || s === '#ffaa00' || s === '#ff00ff' || s === 'orange' || s === 'magenta') return '#FF8000';
  if (s === '#000000' || s === 'black') return '#000000';
  return fallback;
}

/**
 * Parse real SVG XML document into scalable millimeter CadShape[]
 */
export function parseSvgToShapes(
  svgText: string,
  pxToMmScale = 1,
  defaultLayer: LayerColorHex = '#000000'
): CadShape[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgText, 'image/svg+xml');
  const svgEl = doc.querySelector('svg');
  if (!svgEl) return [];

  // Calculate SVG physical scale if explicit mm width attribute is present
  let scaleFactor = pxToMmScale;
  const widthAttr = svgEl.getAttribute('width') || '';
  const viewBoxAttr = svgEl.getAttribute('viewBox') || '';
  if (widthAttr.endsWith('mm') && viewBoxAttr) {
    const mmW = parseFloat(widthAttr);
    const vbParts = viewBoxAttr.trim().split(/[\s,]+/).map(Number);
    if (vbParts.length === 4 && vbParts[2] > 0 && !Number.isNaN(mmW)) {
      scaleFactor = mmW / vbParts[2];
    }
  }

  const shapes: CadShape[] = [];
  const scalePts = (pts: Point2D[]) =>
    pts.map((p) => ({ x: p.x * scaleFactor, y: p.y * scaleFactor }));

  const elements = svgEl.querySelectorAll('path, rect, circle, ellipse, line, polyline, polygon');

  elements.forEach((el, idx) => {
    const tag = el.tagName.toLowerCase();
    const layer = mapStrokeColorToLayer(el.getAttribute('stroke'), defaultLayer);
    let polys: Polyline2D[] = [];

    if (tag === 'path') {
      const d = el.getAttribute('d');
      if (d) {
        polys = parseSvgPathData(d).map((pl) => ({
          ...pl,
          points: scalePts(pl.points),
        }));
      }
    } else if (tag === 'rect') {
      const x = parseFloat(el.getAttribute('x') || '0');
      const y = parseFloat(el.getAttribute('y') || '0');
      const w = parseFloat(el.getAttribute('width') || '0');
      const h = parseFloat(el.getAttribute('height') || '0');
      if (w > 0 && h > 0) {
        polys = [
          {
            closed: true,
            points: scalePts([
              { x, y },
              { x: x + w, y },
              { x: x + w, y: y + h },
              { x, y: y + h },
              { x, y },
            ]),
          },
        ];
      }
    } else if (tag === 'circle') {
      const cx = parseFloat(el.getAttribute('cx') || '0');
      const cy = parseFloat(el.getAttribute('cy') || '0');
      const r = parseFloat(el.getAttribute('r') || '0');
      if (r > 0) {
        const pts: Point2D[] = [];
        const steps = 40;
        for (let s = 0; s <= steps; s++) {
          const a = (s * Math.PI * 2) / steps;
          pts.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
        }
        polys = [{ closed: true, points: scalePts(pts) }];
      }
    } else if (tag === 'ellipse') {
      const cx = parseFloat(el.getAttribute('cx') || '0');
      const cy = parseFloat(el.getAttribute('cy') || '0');
      const rx = parseFloat(el.getAttribute('rx') || '0');
      const ry = parseFloat(el.getAttribute('ry') || '0');
      if (rx > 0 && ry > 0) {
        const pts: Point2D[] = [];
        const steps = 40;
        for (let s = 0; s <= steps; s++) {
          const a = (s * Math.PI * 2) / steps;
          pts.push({ x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) });
        }
        polys = [{ closed: true, points: scalePts(pts) }];
      }
    } else if (tag === 'line') {
      const x1 = parseFloat(el.getAttribute('x1') || '0');
      const y1 = parseFloat(el.getAttribute('y1') || '0');
      const x2 = parseFloat(el.getAttribute('x2') || '0');
      const y2 = parseFloat(el.getAttribute('y2') || '0');
      polys = [{ closed: false, points: scalePts([{ x: x1, y: y1 }, { x: x2, y: y2 }]) }];
    } else if (tag === 'polyline' || tag === 'polygon') {
      const nums = (el.getAttribute('points') || '')
        .trim()
        .split(/[\s,]+/)
        .map(Number)
        .filter((n) => !Number.isNaN(n));
      const pts: Point2D[] = [];
      for (let j = 0; j + 1 < nums.length; j += 2) {
        pts.push({ x: nums[j], y: nums[j + 1] });
      }
      if (pts.length >= 2) {
        if (tag === 'polygon') pts.push({ ...pts[0] });
        polys = [{ closed: tag === 'polygon', points: scalePts(pts) }];
      }
    }

    if (polys.length > 0) {
      shapes.push(createShape(`SVG ${tag.toUpperCase()} #${idx + 1}`, layer, polys));
    }
  });

  // Normalize imported bundle to fit cleanly near (40, 40) on 800x800 bed
  if (shapes.length > 0) {
    let minX = Infinity;
    let minY = Infinity;
    shapes.forEach((s) => {
      if (s.bbox.minX < minX) minX = s.bbox.minX;
      if (s.bbox.minY < minY) minY = s.bbox.minY;
    });
    return shapes.map((s) => translateShape(s, 40 - minX, 40 - minY));
  }
  return [];
}

/**
 * Parse ASCII DXF entities (LINE, LWPOLYLINE, POLYLINE, CIRCLE, ARC)
 */
export function parseDxfToShapes(
  dxfText: string,
  defaultLayer: LayerColorHex = '#000000'
): CadShape[] {
  const rawLines = dxfText.split(/\r?\n/).map((l) => l.trim());
  const pairs: Array<{ code: number; val: string }> = [];
  for (let i = 0; i + 1 < rawLines.length; i += 2) {
    pairs.push({ code: parseInt(rawLines[i], 10), val: rawLines[i + 1] });
  }

  const shapes: CadShape[] = [];
  let inEntities = false;
  let i = 0;

  while (i < pairs.length) {
    const p = pairs[i];
    if (p.code === 2 && p.val === 'ENTITIES') {
      inEntities = true;
      i++;
      continue;
    }
    if (!inEntities) {
      i++;
      continue;
    }
    if (p.code === 0 && p.val === 'ENDSEC') break;

    if (p.code === 0) {
      const entityType = p.val;
      i++;
      const attrs: Array<{ code: number; val: string }> = [];
      while (i < pairs.length && pairs[i].code !== 0) {
        attrs.push(pairs[i]);
        i++;
      }

      const getNum = (code: number, fallback = 0) => {
        const found = attrs.find((a) => a.code === code);
        return found ? parseFloat(found.val) || fallback : fallback;
      };

      if (entityType === 'LINE') {
        const x1 = getNum(10);
        const y1 = getNum(20);
        const x2 = getNum(11);
        const y2 = getNum(21);
        shapes.push(
          createShape(`DXF LINE`, defaultLayer, [
            { closed: false, points: [{ x: x1, y: y1 }, { x: x2, y: y2 }] },
          ])
        );
      } else if (entityType === 'CIRCLE') {
        const cx = getNum(10);
        const cy = getNum(20);
        const r = getNum(40);
        if (r > 0) {
          const pts: Point2D[] = [];
          for (let s = 0; s <= 40; s++) {
            const a = (s * Math.PI * 2) / 40;
            pts.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
          }
          shapes.push(createShape(`DXF CIRCLE`, defaultLayer, [{ closed: true, points: pts }]));
        }
      } else if (entityType === 'ARC') {
        const cx = getNum(10);
        const cy = getNum(20);
        const r = getNum(40);
        const a0 = (getNum(50) * Math.PI) / 180;
        let a1 = (getNum(51) * Math.PI) / 180;
        if (a1 <= a0) a1 += Math.PI * 2;
        if (r > 0) {
          const pts: Point2D[] = [];
          const steps = 24;
          for (let s = 0; s <= steps; s++) {
            const a = a0 + ((a1 - a0) * s) / steps;
            pts.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
          }
          shapes.push(createShape(`DXF ARC`, defaultLayer, [{ closed: false, points: pts }]));
        }
      } else if (entityType === 'LWPOLYLINE') {
        const closed = (getNum(70) & 1) === 1;
        const pts: Point2D[] = [];
        let curX: number | null = null;
        for (const a of attrs) {
          if (a.code === 10) curX = parseFloat(a.val);
          if (a.code === 20 && curX !== null) {
            pts.push({ x: curX, y: parseFloat(a.val) });
            curX = null;
          }
        }
        if (pts.length >= 2) {
          if (closed) pts.push({ ...pts[0] });
          shapes.push(createShape(`DXF POLYLINE`, defaultLayer, [{ closed, points: pts }]));
        }
      }
      continue;
    }
    i++;
  }

  // Flip Y from CAD bottom-up coordinates into top-down bed coordinates and place at (40,40)
  if (shapes.length > 0) {
    let minX = Infinity;
    let maxY = -Infinity;
    shapes.forEach((s) => {
      if (s.bbox.minX < minX) minX = s.bbox.minX;
      if (s.bbox.maxY > maxY) maxY = s.bbox.maxY;
    });
    return shapes.map((s) => {
      const flipped = s.polylines.map((pl) => ({
        ...pl,
        points: pl.points.map((pt) => ({
          x: pt.x - minX + 40,
          y: maxY - pt.y + 40,
        })),
      }));
      return createShape(s.name, s.layerColor, flipped);
    });
  }

  return [];
}

/**
 * Ray-casting point-in-polygon check for inside-out ordering & scanline fill
 */
export function pointInPolygon(pt: Point2D, poly: Point2D[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;

    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Inside-out Path Optimizer + Nearest-Neighbor travel minimization
 */
export function optimizeCutOrderInsideOut(shapes: CadShape[]): CadShape[] {
  if (shapes.length <= 1) {
    return shapes.map((s, idx) => ({ ...s, cutOrderIndex: idx + 1, containmentDepth: 0 }));
  }

  // Determine how many other closed shapes contain each shape's centroid/sample point
  const withDepth = shapes.map((s) => {
    const sample = s.polylines[0]?.points[0] || {
      x: (s.bbox.minX + s.bbox.maxX) / 2,
      y: (s.bbox.minY + s.bbox.maxY) / 2,
    };
    let depth = 0;
    for (const other of shapes) {
      if (other.id === s.id) continue;
      if (
        sample.x >= other.bbox.minX &&
        sample.x <= other.bbox.maxX &&
        sample.y >= other.bbox.minY &&
        sample.y <= other.bbox.maxY
      ) {
        const outerPoly = other.polylines[0]?.points;
        if (outerPoly && outerPoly.length >= 3 && pointInPolygon(sample, outerPoly)) {
          depth++;
        }
      }
    }
    return { shape: s, depth };
  });

  // Sort deepest (inner holes) first; tie-break by nearest neighbor per depth level
  const maxDepth = Math.max(...withDepth.map((d) => d.depth));
  const sorted: CadShape[] = [];
  let cursor: Point2D = { x: 0, y: 0 };

  for (let d = maxDepth; d >= 0; d--) {
    const bucket = withDepth.filter((item) => item.depth === d).map((item) => item.shape);
    while (bucket.length > 0) {
      let bestIdx = 0;
      let bestDist = Infinity;
      bucket.forEach((cand, idx) => {
        const p = cand.polylines[0]?.points[0] || { x: cand.bbox.minX, y: cand.bbox.minY };
        const dist = Math.hypot(p.x - cursor.x, p.y - cursor.y);
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = idx;
        }
      });
      const chosen = bucket.splice(bestIdx, 1)[0];
      const endPoly = chosen.polylines[chosen.polylines.length - 1];
      const endPt = endPoly?.points[endPoly.points.length - 1];
      if (endPt) cursor = endPt;
      sorted.push({
        ...chosen,
        containmentDepth: d,
        cutOrderIndex: sorted.length + 1,
      });
    }
  }

  return sorted;
}

/**
 * Real Scanline Hatching Algorithm for Fill Mode (Even-Odd rule with configurable intervalMm & angleDeg)
 */
export function generateScanlineFillForShapes(
  shapes: CadShape[],
  intervalMm: number,
  angleDeg = 0
): Array<{ x1: number; y1: number; x2: number; y2: number; reverse: boolean }> {
  const step = Math.max(0.08, intervalMm);
  const rawPolys = shapes.flatMap((s) =>
    s.polylines.filter((pl) => pl.points.length >= 3).map((pl) => pl.points)
  );
  if (rawPolys.length === 0) return [];

  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const rotatePt = (p: Point2D, dir: 1 | -1): Point2D =>
    rad === 0
      ? p
      : {
          x: p.x * cos - dir * p.y * sin,
          y: dir * p.x * sin + p.y * cos,
        };

  // Precompute all non-horizontal edges sorted by yMin (Active Edge Table)
  interface ScanEdge {
    yMin: number;
    yMax: number;
    xAtYMin: number;
    invSlope: number; // dx / dy
  }

  const edges: ScanEdge[] = [];
  let minY = Infinity;
  let maxY = -Infinity;

  for (const rawPoly of rawPolys) {
    const n = rawPoly.length;
    const poly = rad === 0 ? rawPoly : rawPoly.map((p) => rotatePt(p, -1));
    for (let i = 0; i < n; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % n];
      if (a.y < minY) minY = a.y;
      if (a.y > maxY) maxY = a.y;
      const dy = b.y - a.y;
      if (Math.abs(dy) < 1e-9) continue; // Ignore horizontal edges
      if (a.y < b.y) {
        edges.push({
          yMin: a.y,
          yMax: b.y,
          xAtYMin: a.x,
          invSlope: (b.x - a.x) / dy,
        });
      } else {
        edges.push({
          yMin: b.y,
          yMax: a.y,
          xAtYMin: b.x,
          invSlope: (a.x - b.x) / -dy,
        });
      }
    }
  }

  if (edges.length === 0 || !Number.isFinite(minY) || !Number.isFinite(maxY)) return [];

  edges.sort((e1, e2) => e1.yMin - e2.yMin);

  const segments: Array<{ x1: number; y1: number; x2: number; y2: number; reverse: boolean }> = [];
  let active: ScanEdge[] = [];
  let nextEdgeIdx = 0;
  let rowIndex = 0;
  const xs: number[] = [];

  for (let y = minY + step / 2; y <= maxY; y += step) {
    // Activate edges starting before or at y
    while (nextEdgeIdx < edges.length && edges[nextEdgeIdx].yMin <= y) {
      const e = edges[nextEdgeIdx++];
      if (e.yMax > y) {
        active.push(e);
      }
    }

    // Prune expired edges & compute X intersections
    xs.length = 0;
    let writeIdx = 0;
    for (let i = 0; i < active.length; i++) {
      const e = active[i];
      if (e.yMax > y) {
        active[writeIdx++] = e;
        xs.push(e.xAtYMin + (y - e.yMin) * e.invSlope);
      }
    }
    active.length = writeIdx;

    if (xs.length >= 2) {
      xs.sort((a, b) => a - b);
      const reverse = rowIndex % 2 === 1;
      for (let k = 0; k + 1 < xs.length; k += 2) {
        if (xs[k + 1] - xs[k] > 0.05) {
          if (rad === 0) {
            segments.push({ x1: xs[k], y1: y, x2: xs[k + 1], y2: y, reverse });
          } else {
            const p1 = rotatePt({ x: xs[k], y }, 1);
            const p2 = rotatePt({ x: xs[k + 1], y }, 1);
            segments.push({ x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, reverse });
          }
        }
      }
    }
    rowIndex++;
  }

  return segments;
}
