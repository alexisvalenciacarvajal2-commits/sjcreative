import React, { useState } from 'react';
import { X, Bot, Send, Copy, Check, Loader2 } from 'lucide-react';
import { useWorkshop } from '../context/WorkshopContext';
import { BrandLogo } from './BrandLogo';

interface AIAssistantModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AIAssistantModal: React.FC<AIAssistantModalProps> = ({ isOpen, onClose }) => {
  const { ruijieMachine, laserParams, getServerAuthHeaders } = useWorkshop();
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<Array<{ sender: 'user' | 'ai'; text: string }>>([
    {
      sender: 'ai',
      text: '¡Hola! Soy el asistente técnico operativo de SJ Creative (Ruijie ER-1390 / LightBurn) y El Taller del Artesano (Despiece / SketchCut / Carpintería).\n\nPuedes consultarme sobre:\n• Parámetros de corte y grabado para Ruijie ER-1390 (potencia %, velocidad mm/s, pasadas, aire).\n• Optimización de despiece de tableros RH y madera maciza en SketchCut.\n• Solución a defectos en acrílico, MDF y lacados de carpintería.',
    },
  ]);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

  if (!isOpen) return null;

  const quickPrompts = [
    'Parámetros Ruijie 1390 para Acrílico Cast 4mm sin rebaba',
    'Cómo evitar bordes quemados al cortar MDF 3mm en LightBurn',
    'Recomendación de holgura para canto PVC 2mm en despiece SketchCut',
    'Redactar mensaje amable por WhatsApp para cobro de saldo',
  ];

  const ENABLE_AI_ASSISTANT = import.meta.env.VITE_ENABLE_AI_ASSISTANT === 'true';

  const buildLocalFallbackReply = (textToSend: string): string => {
    const lower = textToSend.toLowerCase();
    if (lower.includes('acrilico') || lower.includes('acrílico')) {
      return 'Referencia Ruijie ER-1390 (100W) — Acrílico Cast 4mm:\n• Corte limpio: Potencia 65–72%, Velocidad 12–15 mm/s, 1 pasada, aire suave para borde brillante.\n• Verifica enfoque del lente y retira el protector en zonas de grabado fino.';
    }
    if (lower.includes('mdf') || lower.includes('quemad')) {
      return 'Referencia Ruijie ER-1390 — MDF 3mm sin bordes quemados:\n• Potencia 55–65%, Velocidad 18–22 mm/s, 1 pasada con asistencia de aire alta.\n• Usa cinta de enmascarar sobre la cara vista y eleva la pieza sobre panal/cuchillas.';
    }
    if (lower.includes('canto') || lower.includes('despiece') || lower.includes('pvc')) {
      return 'Referencia Despiece (El Artesano):\n• Para tapacanto PVC 2 mm: descuenta 2 mm por cada borde enchapado en la medida de corte (4 mm si lleva ambos lados).\n• Para canto 0.45 mm: no requiere descuento estructural; agrega +35 mm por lado para despunte al cotizar.';
    }
    return 'Modo estático sin servidor IA activo. Recomendación rápida:\n• Revisa tus recetas guardadas en la estación Corte Láser (Ruijie ER-1390).\n• En Carpintería, usa el optimizador 2D con kerf 3.2 mm y despunte de tapacanto.';
  };

  const handleSend = async (userPrompt?: string) => {
    const textToSend = userPrompt || prompt;
    if (!textToSend.trim() || loading) return;

    setPrompt('');
    setMessages((prev) => [...prev, { sender: 'user', text: textToSend }]);

    if (!ENABLE_AI_ASSISTANT) {
      setMessages((prev) => [...prev, { sender: 'ai', text: buildLocalFallbackReply(textToSend) }]);
      return;
    }

    setLoading(true);

    try {
      const response = await fetch('/api/gemini/assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getServerAuthHeaders() },
        body: JSON.stringify({
          prompt: textToSend,
          context: {
            laserMachine: {
              name: ruijieMachine.name,
              model: ruijieMachine.model,
              powerWatts: ruijieMachine.powerWatts,
              controller: ruijieMachine.controller,
              software: ruijieMachine.software,
            },
            savedLightBurnRecipes: laserParams.length,
          },
        }),
      });

      const contentType = response.headers.get('content-type') || '';
      if (!response.ok || !contentType.includes('application/json')) {
        setMessages((prev) => [...prev, { sender: 'ai', text: buildLocalFallbackReply(textToSend) }]);
        return;
      }

      const data = await response.json();
      const reply = data.reply || data.error || 'No se recibió respuesta del asistente.';
      setMessages((prev) => [...prev, { sender: 'ai', text: reply }]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          sender: 'ai',
          text: buildLocalFallbackReply(textToSend),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = (text: string, index: number) => {
    navigator.clipboard.writeText(text);
    setCopiedIndex(index);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-2 sm:p-4 bg-black/50 backdrop-blur-xs">
      <div className="bg-white border border-[#DFEAEE] rounded-3xl max-w-2xl w-full max-h-[85dvh] h-[85dvh] flex flex-col shadow-2xl overflow-hidden">
        <div className="h-1 w-full wood-oak-inlay shrink-0" />
        <div className="shrink-0 flex items-center justify-between px-5 py-3.5 border-b border-[#EBF2F4] bg-[#F8FAFB]">
          <div className="flex items-center gap-2.5">
            <BrandLogo variant="mark" framed className="w-9" />
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                Asistente Técnico · Ruijie 1390 & Carpintería
              </h3>
              <p className="text-[11px] text-slate-500">
                Consultas de LightBurn, despiece SketchCut y soporte comercial
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200/60 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="shrink-0 px-5 py-2.5 bg-slate-50 border-b border-slate-100 flex items-center gap-1.5 overflow-x-auto text-xs">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider shrink-0 mr-1">
            Sugerencias:
          </span>
          {quickPrompts.map((qp, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => handleSend(qp)}
              disabled={loading}
              className="px-2.5 py-1 rounded-lg bg-white hover:bg-[#E6F7F9] text-slate-600 hover:text-[#0F828F] border border-slate-200 whitespace-nowrap text-[11px] font-medium transition-colors"
            >
              {qp}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.map((msg, index) => (
            <div
              key={index}
              className={`flex gap-3 ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              {msg.sender === 'ai' && (
                <div className="w-7 h-7 rounded-xl bg-[#E6F7F9] text-[#179BAE] flex items-center justify-center shrink-0 mt-0.5 border border-cyan-200">
                  <Bot className="w-3.5 h-3.5" />
                </div>
              )}

              <div
                className={`max-w-[85%] rounded-2xl p-3.5 text-xs leading-relaxed ${
                  msg.sender === 'user'
                    ? 'bg-[#179BAE] text-white font-semibold'
                    : 'bg-slate-50 border border-slate-200 text-slate-800 relative group'
                }`}
              >
                <div className="whitespace-pre-wrap">{msg.text}</div>
                {msg.sender === 'ai' && (
                  <button
                    type="button"
                    onClick={() => handleCopy(msg.text, index)}
                    className="absolute top-2 right-2 p-1 text-slate-400 hover:text-slate-700 rounded opacity-0 group-hover:opacity-100 transition-opacity bg-white border border-slate-200"
                    title="Copiar respuesta"
                  >
                    {copiedIndex === index ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                  </button>
                )}
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex gap-3">
              <div className="w-7 h-7 rounded-xl bg-[#E6F7F9] text-[#179BAE] flex items-center justify-center shrink-0 border border-cyan-200">
                <Bot className="w-3.5 h-3.5" />
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 text-xs text-slate-500 flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#179BAE]" />
                <span>Analizando parámetros técnicos...</span>
              </div>
            </div>
          )}
        </div>

        <div className="shrink-0 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-slate-100 bg-slate-50/70">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Ej: ¿Qué velocidad y potencia usar en Ruijie 1390 para acrílico de 5mm?"
              disabled={loading}
              className="flex-1 bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-[#179BAE]"
            />
            <button
              type="submit"
              disabled={loading || !prompt.trim()}
              className="px-4 py-2.5 bg-[#179BAE] hover:bg-[#138495] disabled:opacity-40 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Preguntar</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
