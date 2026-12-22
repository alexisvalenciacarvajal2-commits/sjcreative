import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  MessageCircle,
  Paperclip,
  Sparkles,
  Type,
} from 'lucide-react';
import { ReferencePhoto } from '../types';

interface QuickSketchGeneratorProps {
  clientPhone?: string;
  clientName?: string;
  defaultWidthCm?: number;
  defaultHeightCm?: number;
  onAttachSketch?: (photo: ReferencePhoto, meta: { text: string; widthCm: number; heightCm: number }) => void;
}

type FontStyleId = 'script' | 'elegant' | 'bold' | 'modern' | 'classic';
type FinishId = 'mdf_crudo' | 'mdf_blanco' | 'acrilico_dorado' | 'acrilico_cristal' | 'acrilico_negro';

const FONT_OPTIONS: Array<{ id: FontStyleId; label: string; cssFont: string; weight: string }> = [
  { id: 'script', label: 'Cursiva Topper', cssFont: 'Georgia, "Times New Roman", serif', weight: 'italic 700' },
  { id: 'elegant', label: 'Serif Elegante', cssFont: '"Playfair Display", Georgia, serif', weight: '700' },
  { id: 'bold', label: 'Letrero Grueso', cssFont: 'Impact, "Arial Black", sans-serif', weight: '900' },
  { id: 'modern', label: 'Sans Moderna', cssFont: 'system-ui, -apple-system, sans-serif', weight: '800' },
  { id: 'classic', label: 'Taller Clásica', cssFont: '"Trebuchet MS", Verdana, sans-serif', weight: '700' },
];

const FINISH_OPTIONS: Array<{
  id: FinishId;
  label: string;
  plateFill: string;
  plateStroke: string;
  textFill: string;
  bgCanvas: string;
}> = [
  {
    id: 'acrilico_dorado',
    label: 'Acrílico Dorado Espejo',
    plateFill: '#E5B94E',
    plateStroke: '#9A6F18',
    textFill: '#3B2604',
    bgCanvas: '#0F172A',
  },
  {
    id: 'mdf_crudo',
    label: 'MDF 3mm Crudo',
    plateFill: '#D4A874',
    plateStroke: '#7A522B',
    textFill: '#3B2412',
    bgCanvas: '#F8FAFC',
  },
  {
    id: 'mdf_blanco',
    label: 'MDF Cara Blanca',
    plateFill: '#FFFFFF',
    plateStroke: '#94A3B8',
    textFill: '#1E293B',
    bgCanvas: '#E2E8F0',
  },
  {
    id: 'acrilico_cristal',
    label: 'Acrílico Cristal 3mm',
    plateFill: '#E0F2FE',
    plateStroke: '#0284C7',
    textFill: '#0C4A6E',
    bgCanvas: '#0F172A',
  },
  {
    id: 'acrilico_negro',
    label: 'Acrílico Negro Brillo',
    plateFill: '#111827',
    plateStroke: '#475569',
    textFill: '#F8FAFC',
    bgCanvas: '#F1F5F9',
  },
];

export const QuickSketchGenerator: React.FC<QuickSketchGeneratorProps> = ({
  clientPhone = '',
  clientName = '',
  defaultWidthCm = 15,
  defaultHeightCm = 12,
  onAttachSketch,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [mainText, setMainText] = useState('Feliz Cumpleaños Sofía');
  const [subText, setSubText] = useState('Topper / Letrero Personalizado');
  const [widthCm, setWidthCm] = useState<number>(defaultWidthCm);
  const [heightCm, setHeightCm] = useState<number>(defaultHeightCm);
  const [fontId, setFontId] = useState<FontStyleId>('script');
  const [finishId, setFinishId] = useState<FinishId>('acrilico_dorado');
  const [shapeStyle, setShapeStyle] = useState<'topper' | 'placa' | 'circulo'>('topper');
  const [attachedOk, setAttachedOk] = useState(false);

  const activeFont = FONT_OPTIONS.find((f) => f.id === fontId) || FONT_OPTIONS[0];
  const activeFinish = FINISH_OPTIONS.find((f) => f.id === finishId) || FINISH_OPTIONS[0];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 1200;
    const H = 800;
    canvas.width = W;
    canvas.height = H;

    // 1. Fondo limpio con retícula técnica suave
    ctx.fillStyle = activeFinish.bgCanvas;
    ctx.fillRect(0, 0, W, H);

    const isDarkBg = activeFinish.bgCanvas === '#0F172A';
    ctx.strokeStyle = isDarkBg ? 'rgba(148,163,184,0.12)' : 'rgba(15,23,42,0.06)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= W; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 0; y <= H; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // 2. Proporción visual de la pieza en el centro
    const safeW = Math.max(4, Number(widthCm) || 15);
    const safeH = Math.max(4, Number(heightCm) || 12);
    const aspect = safeW / safeH;
    const maxBoxW = 780;
    const maxBoxH = 440;
    let drawW = maxBoxW;
    let drawH = drawW / aspect;
    if (drawH > maxBoxH) {
      drawH = maxBoxH;
      drawW = drawH * aspect;
    }
    const cx = W / 2;
    const cy = H / 2 - 15;
    const left = cx - drawW / 2;
    const top = cy - drawH / 2;

    // 3. Dibujar silueta según estilo
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.22)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 10;

    if (finishId === 'acrilico_dorado') {
      const grad = ctx.createLinearGradient(left, top, left + drawW, top + drawH);
      grad.addColorStop(0, '#F7DF8D');
      grad.addColorStop(0.45, '#D4A12A');
      grad.addColorStop(0.75, '#F9E7A8');
      grad.addColorStop(1, '#B48019');
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = activeFinish.plateFill;
    }
    ctx.strokeStyle = activeFinish.plateStroke;
    ctx.lineWidth = 5;

    if (shapeStyle === 'circulo') {
      const r = Math.min(drawW, drawH) / 2;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (shapeStyle === 'placa') {
      const radius = 26;
      ctx.beginPath();
      ctx.roundRect(left, top, drawW, drawH, radius);
      ctx.fill();
      ctx.stroke();
      // Borde interno decorativo
      ctx.shadowColor = 'transparent';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(left + 16, top + 16, drawW - 32, drawH - 32, 16);
      ctx.stroke();
    } else {
      // Topper: forma silueteada con palito inferior
      ctx.beginPath();
      ctx.roundRect(left, top, drawW, drawH * 0.78, 36);
      ctx.fill();
      ctx.stroke();
      // Palito del topper
      ctx.shadowColor = 'transparent';
      ctx.fillRect(cx - 10, top + drawH * 0.76, 20, Math.max(70, drawH * 0.36));
      ctx.strokeRect(cx - 10, top + drawH * 0.76, 20, Math.max(70, drawH * 0.36));
    }
    ctx.restore();

    // 4. Tipografía principal autoajustada
    const cleanMain = mainText.trim() || 'Tu Texto Aquí';
    const lines = cleanMain.split('\n').filter(Boolean);
    let fontSize = Math.min(96, Math.max(32, Math.floor(drawH * 0.32)));
    const textMaxWidth = drawW * 0.84;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = activeFinish.textFill;

    while (fontSize > 22) {
      ctx.font = `${activeFont.weight} ${fontSize}px ${activeFont.cssFont}`;
      const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
      if (widest <= textMaxWidth) break;
      fontSize -= 3;
    }

    const textCenterY = shapeStyle === 'topper' ? top + (drawH * 0.78) / 2 : cy;
    const lineHeight = fontSize * 1.15;
    const startY = textCenterY - ((lines.length - 1) * lineHeight) / 2 - (subText.trim() ? 12 : 0);

    lines.forEach((line, idx) => {
      ctx.fillText(line, cx, startY + idx * lineHeight);
    });

    if (subText.trim()) {
      ctx.font = `600 ${Math.max(18, Math.round(fontSize * 0.32))}px system-ui, sans-serif`;
      ctx.globalAlpha = 0.82;
      ctx.fillText(subText.trim(), cx, startY + lines.length * lineHeight + 6);
      ctx.globalAlpha = 1;
    }

    // 5. Cotas en cm (Ancho y Alto)
    const dimColor = isDarkBg ? '#38BDF8' : '#0F766E';
    ctx.strokeStyle = dimColor;
    ctx.fillStyle = dimColor;
    ctx.lineWidth = 2;

    // Cota horizontal superior
    const dimTopY = top - 34;
    ctx.beginPath();
    ctx.moveTo(left, dimTopY);
    ctx.lineTo(left + drawW, dimTopY);
    ctx.moveTo(left, dimTopY - 8);
    ctx.lineTo(left, dimTopY + 8);
    ctx.moveTo(left + drawW, dimTopY - 8);
    ctx.lineTo(left + drawW, dimTopY + 8);
    ctx.stroke();

    ctx.font = '700 22px ui-monospace, monospace';
    ctx.fillText(`${safeW} cm`, cx, dimTopY - 18);

    // Cota vertical izquierda
    const dimLeftX = left - 38;
    ctx.beginPath();
    ctx.moveTo(dimLeftX, top);
    ctx.lineTo(dimLeftX, top + drawH);
    ctx.moveTo(dimLeftX - 8, top);
    ctx.lineTo(dimLeftX + 8, top);
    ctx.moveTo(dimLeftX - 8, top + drawH);
    ctx.lineTo(dimLeftX + 8, top + drawH);
    ctx.stroke();

    ctx.save();
    ctx.translate(dimLeftX - 20, cy);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(`${safeH} cm`, 0, 0);
    ctx.restore();

    // 6. Marca de agua diagonal obligatoria: "SJ Creative - Pendiente Aprobación"
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate(-Math.PI / 8);
    ctx.font = '800 44px system-ui, sans-serif';
    ctx.fillStyle = isDarkBg ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.13)';
    ctx.textAlign = 'center';
    ctx.fillText('SJ Creative - Pendiente Aprobación', 0, -140);
    ctx.fillText('SJ Creative - Pendiente Aprobación', 0, 15);
    ctx.fillText('SJ Creative - Pendiente Aprobación', 0, 170);
    ctx.restore();

    // 7. Pie técnico del boceto
    ctx.fillStyle = isDarkBg ? 'rgba(15,23,42,0.92)' : '#0F172A';
    ctx.fillRect(0, H - 64, W, 64);
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'left';
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.fillText('SJ CREATIVE · BOCETO PREVIO A CORTE LÁSER', 36, H - 30);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#67E8F9';
    ctx.font = '600 18px ui-monospace, monospace';
    ctx.fillText(`${activeFinish.label} · ${safeW}×${safeH} cm · Pendiente Aprobación`, W - 36, H - 30);
  }, [mainText, subText, widthCm, heightCm, activeFont, activeFinish, finishId, shapeStyle]);

  const getDataUrl = () => canvasRef.current?.toDataURL('image/png') || '';

  const handleDownloadPng = () => {
    const dataUrl = getDataUrl();
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    const slug = (mainText || 'boceto').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 30);
    link.download = `boceto-sj-creative-${slug}-${widthCm}x${heightCm}cm.png`;
    link.click();
  };

  const handleAttach = () => {
    const dataUrl = getDataUrl();
    if (!dataUrl || !onAttachSketch) return;
    onAttachSketch(
      {
        id: `sketch-${Date.now()}`,
        name: `Boceto_${mainText.slice(0, 20).replace(/\s+/g, '_')}_${widthCm}x${heightCm}cm.png`,
        url: dataUrl,
        uploadedAt: new Date().toISOString(),
      },
      { text: mainText, widthCm, heightCm }
    );
    setAttachedOk(true);
    setTimeout(() => setAttachedOk(false), 3000);
  };

  const handleWhatsAppShare = () => {
    const cleanPhone = clientPhone.replace(/\D/g, '');
    const waPhone = cleanPhone.length === 10 ? `57${cleanPhone}` : cleanPhone;
    const msg = encodeURIComponent(
      `Hola ${clientName || ''}, te enviamos desde *SJ Creative* el boceto previo de tu diseño:\n` +
        `• Texto: "${mainText.trim()}"\n` +
        `• Medidas: ${widthCm} × ${heightCm} cm\n` +
        `• Material: ${activeFinish.label}\n\n` +
        `Por favor confírmanos si apruebas ortografía, tipografía y medidas para pasar a corte láser Ruijie 1390.`
    );
    handleDownloadPng();
    const url = waPhone ? `https://wa.me/${waPhone}?text=${msg}` : `https://wa.me/?text=${msg}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Controles del Boceto */}
      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
        <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#229BB1]/10 text-[#179BAE]">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">Generador de Boceto Rápido</h3>
            <p className="text-xs text-slate-500">
              Aprobación por WhatsApp con marca de agua antes de cortar
            </p>
          </div>
        </div>

        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Texto principal (Topper / Letrero)
            </label>
            <textarea
              rows={2}
              value={mainText}
              onChange={(e) => setMainText(e.target.value)}
              placeholder="Ej: Feliz Cumpleaños Sofía"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-900 focus:border-[#229BB1] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Subtítulo o fecha (opcional)
            </label>
            <input
              type="text"
              value={subText}
              onChange={(e) => setSubText(e.target.value)}
              placeholder="Ej: 15 Años · 2026"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-[#229BB1] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Ancho (cm)</label>
              <input
                type="number"
                min={4}
                max={120}
                step={0.5}
                value={widthCm}
                onChange={(e) => setWidthCm(Math.max(4, Number(e.target.value) || 4))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm font-bold text-slate-900 tabular-nums focus:border-[#229BB1] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Alto (cm)</label>
              <input
                type="number"
                min={4}
                max={90}
                step={0.5}
                value={heightCm}
                onChange={(e) => setHeightCm(Math.max(4, Number(e.target.value) || 4))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm font-bold text-slate-900 tabular-nums focus:border-[#229BB1] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <Type className="h-3.5 w-3.5 text-[#179BAE]" />
              Tipografía
            </label>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {FONT_OPTIONS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFontId(f.id)}
                  className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition ${
                    fontId === f.id
                      ? 'border-[#229BB1] bg-[#229BB1]/10 text-[#179BAE]'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'topper', label: 'Topper' },
                { id: 'placa', label: 'Letrero / Placa' },
                { id: 'circulo', label: 'Circular / Blonda' },
              ] as const
            ).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setShapeStyle(s.id)}
                className={`rounded-lg border px-2 py-1.5 text-xs font-semibold transition ${
                  shapeStyle === s.id
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Acabado visual del material
            </label>
            <div className="flex flex-wrap gap-1.5">
              {FINISH_OPTIONS.map((fin) => (
                <button
                  key={fin.id}
                  type="button"
                  onClick={() => setFinishId(fin.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                    finishId === fin.id
                      ? 'border-[#229BB1] bg-[#229BB1]/10 text-slate-900'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <span
                    className="h-3 w-3 rounded-full border border-slate-400"
                    style={{ backgroundColor: fin.plateFill }}
                  />
                  {fin.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={handleDownloadPng}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-slate-800"
          >
            <Download className="h-4 w-4" />
            Descargar PNG
          </button>
          <button
            type="button"
            onClick={handleWhatsAppShare}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
          >
            <MessageCircle className="h-4 w-4" />
            Enviar WhatsApp
          </button>
          {onAttachSketch && (
            <button
              type="button"
              onClick={handleAttach}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#229BB1] bg-[#229BB1]/10 px-3.5 py-2.5 text-xs font-bold text-[#179BAE] hover:bg-[#229BB1]/20"
            >
              {attachedOk ? (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  Boceto adjuntado al pedido actual
                </>
              ) : (
                <>
                  <Paperclip className="h-4 w-4" />
                  Adjuntar Boceto al Cotizador / Pedido
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Vista Previa en Alta Resolución */}
      <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-900 p-4 shadow-xs lg:col-span-7">
        <div className="mb-2.5 flex items-center justify-between text-xs text-slate-300">
          <span className="font-semibold">Vista previa con marca de agua de aprobación</span>
          <span className="font-mono text-[11px] text-cyan-300 tabular-nums">
            {widthCm} × {heightCm} cm · 1200×800 PNG
          </span>
        </div>
        <div className="overflow-hidden rounded-xl border border-slate-700 bg-slate-950">
          <canvas ref={canvasRef} className="h-auto w-full object-contain" />
        </div>
        <p className="mt-2.5 text-[11px] text-slate-400">
          Al pulsar <strong>Enviar WhatsApp</strong> se descarga automáticamente la imagen PNG con la marca de agua
          <em> &ldquo;SJ Creative - Pendiente Aprobación&rdquo;</em> y se abre el chat listo para adjuntarla.
        </p>
      </div>
    </div>
  );
};
