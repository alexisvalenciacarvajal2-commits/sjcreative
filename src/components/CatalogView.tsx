import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  Camera,
  CheckCircle2,
  Clock,
  Copy,
  Globe,
  Layers,
  MapPin,
  MessageCircle,
  Minus,
  Package,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useWorkshop } from '../context/WorkshopContext';
import {
  CatalogProduct,
  NegocioId,
  PortalCartItem,
  PortalOrderSubmissionPayload,
  ReferencePhoto,
  VitrinaProductItem,
  WholesaleCategoryKey,
  WorkOrder,
} from '../types';
import { getColombiaDateIso, getColombiaDateOffsetIso } from '../lib/dateColombia';
import { BrandLogo } from './BrandLogo';
import {
  CUSTOM_ORDER_MIN_THRESHOLD_COP,
  buildLowCustomQuoteAlertMessage,
  buildLowCustomQuoteWhatsAppScript,
  calcularPrecioPublicoPersonalizado,
  formatCOP,
  resolveProductFallbackImage,
  resolveTieredUnitPrice,
  roundUp500COP,
  SjMaterialKey,
} from '../lib/pricing/sjCalculator';
import { compressImageFile } from '../lib/imageCompressor';

interface CatalogViewProps {
  onSelectProductForOrder?: (product: CatalogProduct) => void;
  embedded?: boolean;
  publicMode?: boolean;
}

type PortalTabId = 'todo' | 'exhibicion' | 'mayorista' | 'personalizado';

const PUBLIC_CUSTOM_MATERIALS: Array<{ key: SjMaterialKey; label: string; hint: string }> = [
  { key: 'mdf_3mm', label: 'MDF 3 mm (Natural)', hint: 'Toppers, llaveros, recordatorios y decoración' },
  { key: 'mdf_cara_blanca', label: 'MDF 3 mm Cara Blanca', hint: 'Blondas, placas y letreros con contraste' },
  { key: 'mdf_5_5mm', label: 'MDF 5.5 mm', hint: 'Cajas, bases rígidas y señalética' },
  { key: 'mdf_9mm', label: 'MDF 9 mm (Estructural)', hint: 'Letreros corpóreos, bases pesadas y trofeos' },
  { key: 'acrilico_3mm', label: 'Acrílico 3 mm (Colores)', hint: 'Letreros comerciales, placas y cake toppers' },
  { key: 'acrilico_cristal_3mm', label: 'Acrílico 3 mm Cristal', hint: 'Reconocimientos, placas y bases elegantes' },
  { key: 'acrilico_dorado', label: 'Acrílico Espejo Dorado 3 mm', hint: 'Toppers premium y avisos de lujo' },
  { key: 'acrilico_espejo_plata', label: 'Acrílico Espejo Plata 3 mm', hint: 'Acabado espejo plateado de alto brillo' },
  { key: 'acrilico_espejo_oro_rosa', label: 'Acrílico Espejo Oro Rosa 3 mm', hint: 'Eventos, bodas y repostería fina' },
  { key: 'adhesivo_color', label: 'Adhesivo Impreso / Vinilo Color', hint: 'Stickers, etiquetas y laminado sobre MDF' },
  { key: 'adhesivo_metalizado', label: 'Adhesivo Metalizado (Dorado/Plata)', hint: 'Acabado brillante para marcas y empaques' },
];

const WHOLESALE_SUBFILTERS: Array<{ id: 'all' | WholesaleCategoryKey; label: string }> = [
  { id: 'all', label: 'Todo Mayorista' },
  { id: 'reposteria', label: 'Repostería' },
  { id: 'souvenirs', label: 'Souvenirs Cisneros' },
  { id: 'decoracion', label: 'Decoración' },
];

export const CatalogView: React.FC<CatalogViewProps> = ({
  onSelectProductForOrder,
  embedded = false,
  publicMode = false,
}) => {
  const {
    catalogProducts,
    vitrinaItems,
    publicStorefrontConfig,
    settings,
    saveQuote,
    submitPublicPortalOrder,
    showToast,
  } = useWorkshop();

  // ---------------- PUBLIC AUTONOMOUS STOREFRONT STATE (/portal) ----------------
  const [activePortalTab, setActivePortalTab] = useState<PortalTabId>('todo');
  const [wholesaleSubFilter, setWholesaleSubFilter] = useState<'all' | WholesaleCategoryKey>('all');
  const [portalSearch, setPortalSearch] = useState('');
  const [selectedQtyByProduct, setSelectedQtyByProduct] = useState<Record<string, number>>({});
  const [cart, setCart] = useState<PortalCartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);

  // Embedded Custom Laser Quoter (Carril 2 - Live public price, zero internal cost leakage)
  const [customMaterial, setCustomMaterial] = useState<SjMaterialKey>('acrilico_dorado');
  const [customTitleInput, setCustomTitleInput] = useState('');
  const [customWidthCmInput, setCustomWidthCmInput] = useState<number>(20);
  const [customHeightCmInput, setCustomHeightCmInput] = useState<number>(15);
  const [customQtyInput, setCustomQtyInput] = useState<number>(1);
  const [customIncludeEngrave, setCustomIncludeEngrave] = useState<boolean>(false);
  const [customNotesInput, setCustomNotesInput] = useState('');
  const [customRefPhoto, setCustomRefPhoto] = useState<ReferencePhoto | null>(null);
  const [customPhotoError, setCustomPhotoError] = useState<string | null>(null);
  const [isCompressingPhoto, setIsCompressingPhoto] = useState(false);
  const [addedFeedback, setAddedFeedback] = useState<string | null>(null);

  // Checkout Modal State
  const [checkoutName, setCheckoutName] = useState('');
  const [checkoutPhone, setCheckoutPhone] = useState('+57 ');
  const [deliveryMode, setDeliveryMode] =
    useState<PortalOrderSubmissionPayload['deliveryMode']>('recoger_taller');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [customerNotes, setCustomerNotes] = useState('');
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<{
    order: WorkOrder;
    suggestedDeposit: number;
    whatsappUrl: string;
  } | null>(null);

  // ---------------- INTERNAL EMBEDDED CATALOG STATE (QuoterView) ----------------
  const [searchQuery, setSearchQuery] = useState('');
  const [negocioFilter, setNegocioFilter] = useState<'all' | NegocioId>('all');
  const [portalPreviewProduct, setPortalPreviewProduct] = useState<CatalogProduct | null>(null);
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('+57 ');
  const [customWidthCm, setCustomWidthCm] = useState(60);
  const [customHeightCm, setCustomHeightCm] = useState(40);
  const [customQty, setCustomQty] = useState(1);

  const visiblePortalProducts = useMemo(() => {
    const q = portalSearch.trim().toLowerCase();
    return vitrinaItems
      .filter((item) => item.visibleEnPortal !== false)
      .filter((item) => {
        const pType = item.productType || 'exhibicion';
        if (activePortalTab === 'exhibicion' && pType !== 'exhibicion') return false;
        if (activePortalTab === 'mayorista') {
          if (pType !== 'estandar_laser') return false;
          if (
            wholesaleSubFilter !== 'all' &&
            item.categoriaMayorista !== wholesaleSubFilter
          ) {
            return false;
          }
        }
        if (activePortalTab === 'todo' && pType === 'personalizado') return false;
        if (!q) return true;
        return (
          item.nombre.toLowerCase().includes(q) ||
          item.categoria.toLowerCase().includes(q) ||
          (item.descripcion || '').toLowerCase().includes(q) ||
          (item.dimensiones || '').toLowerCase().includes(q)
        );
      });
  }, [vitrinaItems, activePortalTab, wholesaleSubFilter, portalSearch]);

  const customLiveQuote = useMemo(() => {
    return calcularPrecioPublicoPersonalizado(publicStorefrontConfig, {
      materialKey: customMaterial,
      anchoCm: customWidthCmInput,
      altoCm: customHeightCmInput,
      cantidad: customQtyInput,
      includeEngrave: customIncludeEngrave,
    });
  }, [
    publicStorefrontConfig,
    customMaterial,
    customWidthCmInput,
    customHeightCmInput,
    customQtyInput,
    customIncludeEngrave,
  ]);

  const cartPricing = useMemo(() => {
    const nonCustomTotal = cart
      .filter((it) => it.productType !== 'personalizado')
      .reduce((sum, item) => sum + item.subtotal, 0);
    const customItems = cart.filter((it) => it.productType === 'personalizado');
    if (customItems.length === 0) {
      return {
        nonCustomTotal,
        customCount: 0,
        customVariableTotal: 0,
        customConsolidatedTotal: 0,
        consolidatedSetupFee: 0,
        isBelowCustomMinimum: false,
        total: nonCustomTotal,
      };
    }
    const customVariableTotal = customItems.reduce(
      (sum, item) => sum + (item.variableSubtotal ?? item.subtotal),
      0
    );
    const consolidatedSetupFee = publicStorefrontConfig.publicSetupFee;
    const customConsolidatedTotal = roundUp500COP(customVariableTotal + consolidatedSetupFee);
    const isBelowCustomMinimum =
      customConsolidatedTotal > 0 && customConsolidatedTotal < CUSTOM_ORDER_MIN_THRESHOLD_COP;
    return {
      nonCustomTotal,
      customCount: customItems.length,
      customVariableTotal,
      customConsolidatedTotal,
      consolidatedSetupFee,
      isBelowCustomMinimum,
      total: nonCustomTotal + customConsolidatedTotal,
    };
  }, [cart, publicStorefrontConfig.publicSetupFee]);

  const cartTotal = cartPricing.total;
  const cartCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const triggerAddedFeedback = (msg: string) => {
    setAddedFeedback(msg);
    setTimeout(() => setAddedFeedback(null), 2600);
  };

  const getProductLeadTime = (item: VitrinaProductItem): string => {
    const pType = item.productType || 'exhibicion';
    if (pType === 'exhibicion') {
      return item.stockExhibido > 0 ? 'Entrega inmediata' : 'Agotado';
    }
    if (pType === 'estandar_laser') {
      return item.stockExhibido > 0
        ? 'Entrega inmediata'
        : item.tiempoEntregaEstimado || publicStorefrontConfig.standardLeadTimeText;
    }
    return item.tiempoEntregaEstimado || publicStorefrontConfig.customLeadTimeText;
  };

  const handleAddCatalogItemToCart = (item: VitrinaProductItem) => {
    const pType = item.productType || 'exhibicion';
    if (pType === 'exhibicion' && item.stockExhibido <= 0) return;

    const chosenQty = Math.max(
      1,
      selectedQtyByProduct[item.id] ||
        (pType === 'estandar_laser' && item.preciosEscalonados?.[0]?.minQty
          ? 1
          : 1)
    );

    const existingInCart = cart.find((c) => c.productId === item.id && c.productType !== 'personalizado');
    const nextQty =
      pType === 'exhibicion'
        ? Math.min(item.stockExhibido, (existingInCart?.quantity || 0) + chosenQty)
        : (existingInCart?.quantity || 0) + chosenQty;

    if (pType === 'exhibicion' && existingInCart && nextQty === existingInCart.quantity) {
      triggerAddedFeedback(`Máximo disponible en vitrina: ${item.stockExhibido} un.`);
      return;
    }

    const { unitPrice } = resolveTieredUnitPrice(item, nextQty);
    const subtotal = unitPrice * nextQty;
    const leadTime = getProductLeadTime(item);

    setCart((prev) => {
      if (existingInCart) {
        return prev.map((c) =>
          c.cartItemId === existingInCart.cartItemId
            ? { ...c, quantity: nextQty, unitPrice, subtotal }
            : c
        );
      }
      return [
        ...prev,
        {
          cartItemId: `ci-${item.id}-${Date.now()}`,
          productId: item.id,
          productType: pType,
          nombre: item.nombre,
          categoria: item.categoria,
          dimensiones: item.dimensiones,
          quantity: nextQty,
          unitPrice,
          subtotal,
          tiempoEntrega: leadTime,
          imageUrl: resolveProductFallbackImage(item),
        },
      ];
    });
    triggerAddedFeedback(`Agregado: ${item.nombre} (×${chosenQty})`);
  };

  const handleUploadCustomPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCustomPhotoError(null);
    setIsCompressingPhoto(true);
    try {
      const compressed = await compressImageFile(file, 800, 0.60);
      setCustomRefPhoto({
        id: `ref-${Date.now()}`,
        name: file.name || 'boceto-referencia.jpg',
        url: compressed,
        uploadedAt: new Date().toISOString(),
      });
    } catch {
      setCustomPhotoError('No pudimos leer esa imagen. Intenta con una foto JPG o PNG.');
    } finally {
      setIsCompressingPhoto(false);
      e.target.value = '';
    }
  };

  const handleAddCustomPieceToCart = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customRefPhoto) {
      setCustomPhotoError(
        'Sube una foto o boceto de referencia (obligatorio) para poder fabricar tu pieza sin errores.'
      );
      return;
    }
    const existingPhotoCount = cart.filter((it) => Boolean(it.referencePhoto)).length;
    if (existingPhotoCount >= 3) {
      setCustomPhotoError(
        'Máximo 3 fotos de referencia por pedido para asegurar envío rápido. Confirma este pedido primero o quita una pieza personalizada.'
      );
      return;
    }
    if (
      !Number.isFinite(customWidthCmInput) ||
      !Number.isFinite(customHeightCmInput) ||
      !Number.isFinite(customQtyInput) ||
      customWidthCmInput < 3 ||
      customHeightCmInput < 3 ||
      customQtyInput < 1
    ) {
      setCustomPhotoError('Ingresa medidas válidas (mínimo 3×3 cm) y una cantidad mayor o igual a 1.');
      return;
    }
    if (customLiveQuote.isBelowCustomMinimum) {
      setCustomPhotoError(buildLowCustomQuoteAlertMessage(customLiveQuote.totalCobrar));
      return;
    }
    const matInfo = PUBLIC_CUSTOM_MATERIALS.find((m) => m.key === customMaterial);
    const cleanTitle =
      customTitleInput.trim() ||
      `Corte Láser Personalizado (${customWidthCmInput}×${customHeightCmInput} cm)`;

    const specsCombined = [
      customIncludeEngrave ? 'Incluye grabado láser' : 'Solo corte láser',
      customNotesInput.trim(),
    ]
      .filter(Boolean)
      .join(' · ');

    const qtyClean = Math.max(1, customQtyInput);
    const variableRounded = roundUp500COP(customLiveQuote.variableSellingPrice);
    const newItem: PortalCartItem = {
      cartItemId: `ci-custom-${Date.now()}`,
      productType: 'personalizado',
      nombre: cleanTitle,
      categoria: matInfo?.label || 'Personalizado Láser',
      dimensiones: `${Math.max(3, customWidthCmInput)}×${Math.max(3, customHeightCmInput)} cm`,
      materialKey: customMaterial,
      materialLabel: matInfo?.label || customMaterial,
      widthCm: Math.max(3, customWidthCmInput),
      heightCm: Math.max(3, customHeightCmInput),
      quantity: qtyClean,
      unitPrice: Math.round(variableRounded / qtyClean),
      subtotal: variableRounded,
      variableSubtotal: customLiveQuote.variableSellingPrice,
      includeEngrave: customIncludeEngrave,
      tiempoEntrega: publicStorefrontConfig.customLeadTimeText,
      especificaciones: specsCombined,
      referencePhoto: customRefPhoto,
      imageUrl: customRefPhoto.url,
    };

    setCart((prev) => [...prev, newItem]);
    setCustomTitleInput('');
    setCustomNotesInput('');
    setCustomRefPhoto(null);
    setCustomPhotoError(null);
    triggerAddedFeedback('Pieza personalizada agregada al carrito');
    setIsCartOpen(true);
  };

  const handleUpdateCartQty = (cartItemId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => {
          if (c.cartItemId !== cartItemId) return c;
          const vitrinaRef = c.productId
            ? vitrinaItems.find((v) => v.id === c.productId)
            : undefined;
          let nextQty = c.quantity + delta;
          if (nextQty <= 0) return null;
          if (c.productType === 'exhibicion' && vitrinaRef) {
            nextQty = Math.min(vitrinaRef.stockExhibido, nextQty);
          }
          if (c.productType === 'personalizado' && c.materialKey && c.widthCm && c.heightCm) {
            const recalc = calcularPrecioPublicoPersonalizado(publicStorefrontConfig, {
              materialKey: c.materialKey,
              anchoCm: c.widthCm,
              altoCm: c.heightCm,
              cantidad: nextQty,
              includeEngrave: Boolean(c.includeEngrave),
            });
            const varRounded = roundUp500COP(recalc.variableSellingPrice);
            return {
              ...c,
              quantity: nextQty,
              unitPrice: Math.round(varRounded / nextQty),
              subtotal: varRounded,
              variableSubtotal: recalc.variableSellingPrice,
            };
          }
          const unitPrice = vitrinaRef
            ? resolveTieredUnitPrice(vitrinaRef, nextQty).unitPrice
            : c.unitPrice;
          return {
            ...c,
            quantity: nextQty,
            unitPrice,
            subtotal: unitPrice * nextQty,
          };
        })
        .filter((x): x is PortalCartItem => x !== null)
    );
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError(null);
    if (cart.length === 0) return;
    if (cartPricing.isBelowCustomMinimum) {
      setCheckoutError(buildLowCustomQuoteAlertMessage(cartPricing.customConsolidatedTotal));
      return;
    }
    if (!checkoutName.trim() || checkoutPhone.replace(/\D/g, '').length < 7) {
      setCheckoutError('Ingresa tu nombre completo y un número de WhatsApp válido.');
      return;
    }
    if (deliveryMode !== 'recoger_taller' && !deliveryAddress.trim()) {
      setCheckoutError('Indica la dirección o municipio de entrega.');
      return;
    }
    setIsSubmittingOrder(true);
    try {
      const result = await submitPublicPortalOrder({
        clientName: checkoutName.trim(),
        clientPhone: checkoutPhone.trim(),
        deliveryMode,
        deliveryAddress: deliveryAddress.trim() || undefined,
        customerNotes: customerNotes.trim() || undefined,
        items: cart,
        consolidatedTotalAmount: cartTotal,
      });
      setConfirmedOrder(result);
      setCart([]);
      setCustomerNotes('');
      setDeliveryAddress('');
    } catch (err) {
      setCheckoutError(
        err instanceof Error && err.message
          ? err.message
          : 'Ocurrió un inconveniente al enviar el pedido al taller. Verifica tu conexión e intenta nuevamente.'
      );
    } finally {
      setIsSubmittingOrder(false);
    }
  };

  // ---------------- PUBLIC STOREFRONT RENDER (/portal) ----------------
  if (publicMode) {
    return (
      <div className="min-h-[100dvh] bg-[#FAF9F6] text-slate-900 overflow-x-hidden pb-24">
        {/* Clean 3-Zone Sticky Storefront Header */}
        <header className="sticky top-0 z-30 border-b border-stone-200/80 bg-white/95 backdrop-blur-md">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
            {/* Left: Brand Wordmark */}
            <button
              type="button"
              onClick={() => setActivePortalTab('todo')}
              className="flex items-center gap-2.5 text-left min-w-0 shrink-0"
            >
              <BrandLogo variant="mark" className="w-9 shrink-0" />
              <div className="min-w-0">
                <div className="text-sm sm:text-base font-black tracking-tight text-slate-900 truncate">
                  {publicStorefrontConfig.workshopName || 'SJ Creative'}
                </div>
                <div className="text-[11px] font-medium text-stone-500 truncate">
                  Cisneros, Antioquia · Corte Láser &amp; Decoración
                </div>
              </div>
            </button>

            {/* Center: 4 Clean Navigation Tabs (Desktop) */}
            <nav className="hidden lg:flex items-center gap-1" aria-label="Categorías de tienda">
              {([
                { id: 'todo', label: 'Todo' },
                { id: 'exhibicion', label: 'Entrega Inmediata' },
                { id: 'mayorista', label: 'Mayorista' },
                { id: 'personalizado', label: 'Cotizar a Medida' },
              ] as const).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActivePortalTab(tab.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
                    activePortalTab === tab.id
                      ? 'bg-[#0E4D5B] text-white'
                      : 'text-slate-600 hover:bg-stone-100 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </nav>

            {/* Right: Cart CTA */}
            <button
              type="button"
              onClick={() => {
                setConfirmedOrder(null);
                setIsCartOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0E4D5B] hover:bg-[#0A3D49] text-white px-3.5 py-2 text-xs font-bold transition-colors shrink-0"
            >
              <ShoppingBag className="w-4 h-4" />
              <span className="hidden sm:inline">Mi Pedido</span>
              <span className="rounded-lg bg-white/15 px-1.5 py-0.5 font-mono text-[11px] font-black tabular-nums">
                {cartCount}
              </span>
              {cartTotal > 0 && (
                <span className="hidden md:inline font-mono text-[11px] font-semibold text-cyan-100 tabular-nums">
                  {formatCOP(cartTotal)}
                </span>
              )}
            </button>
          </div>

          {/* Mobile / Tablet 4-Tab Horizontal Strip */}
          <div className="lg:hidden border-t border-stone-200/70 bg-white px-3 py-2 flex items-center gap-1.5 overflow-x-auto">
            {([
              { id: 'todo', label: 'Todo' },
              { id: 'exhibicion', label: 'Entrega Inmediata' },
              { id: 'mayorista', label: 'Mayorista' },
              { id: 'personalizado', label: 'Cotizar a Medida' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActivePortalTab(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                  activePortalTab === tab.id
                    ? 'bg-[#0E4D5B] text-white'
                    : 'bg-stone-100 text-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </header>

        {/* Subtle Feedback Toast on /portal */}
        {addedFeedback && (
          <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 w-[92%] max-w-sm">
            <div className="rounded-2xl bg-slate-900 text-white px-4 py-3 text-xs font-bold shadow-xl flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{addedFeedback}</span>
              </span>
              <button
                type="button"
                onClick={() => setIsCartOpen(true)}
                className="text-cyan-300 hover:text-white underline shrink-0"
              >
                Ver carrito
              </button>
            </div>
          </div>
        )}

        <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8 space-y-8">
          {/* Editorial Storefront Hero (Shown on 'todo') */}
          {activePortalTab === 'todo' && (
            <section className="rounded-3xl bg-[#0E4D5B] text-white overflow-hidden border border-[#0B3C47]">
              <div className="grid grid-cols-1 lg:grid-cols-12 items-center">
                <div className="lg:col-span-7 p-6 sm:p-10 space-y-4">
                  <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-cyan-200/90">
                    Taller de Corte Láser · Cisneros, Antioquia
                  </p>
                  <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-black tracking-tight leading-[1.08]">
                    Decoración, repostería y piezas láser a tu medida.
                  </h1>
                  <p className="text-sm text-cyan-50/85 max-w-xl leading-relaxed">
                    Compra artículos listos en vitrina con entrega inmediata, pide lotes mayoristas de blondas y souvenirs, o cotiza tu pieza personalizada subiendo tu boceto.
                  </p>
                  <div className="flex flex-wrap items-center gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => setActivePortalTab('exhibicion')}
                      className="rounded-xl bg-white text-[#0E4D5B] hover:bg-cyan-50 px-5 py-3 text-xs font-extrabold transition-colors"
                    >
                      Ver Entrega Inmediata
                    </button>
                    <button
                      type="button"
                      onClick={() => setActivePortalTab('personalizado')}
                      className="rounded-xl border border-white/30 bg-white/10 hover:bg-white/20 text-white px-5 py-3 text-xs font-extrabold inline-flex items-center gap-2 transition-colors"
                    >
                      <Calculator className="w-4 h-4" />
                      <span>Cotizar Pieza a Medida</span>
                    </button>
                  </div>
                </div>
                <div className="lg:col-span-5 grid grid-cols-2 gap-2.5 p-4 sm:p-6 bg-black/15">
                  {vitrinaItems.slice(0, 4).map((sample) => (
                    <div
                      key={sample.id}
                      className="relative aspect-square rounded-2xl overflow-hidden bg-stone-200"
                    >
                      <img
                        src={resolveProductFallbackImage(sample)}
                        alt={sample.nombre}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* TAB 4: EMBEDDED CUSTOM PIECE QUOTER (CARRIL 2) */}
          {activePortalTab === 'personalizado' ? (
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={handleAddCustomPieceToCart}
                className="lg:col-span-7 bg-white rounded-3xl border border-stone-200/80 p-5 sm:p-7 space-y-5 shadow-2xs"
              >
                <div>
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                    Cotiza tu pieza personalizada al instante
                  </h2>
                  <p className="text-xs text-stone-500 mt-1">
                    Calcula el valor exacto según material y tamaño, sube tu foto o boceto de referencia y agrégalo a tu pedido.
                  </p>
                </div>

                {/* Material Selector */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700">
                    1. Selecciona el material *
                  </label>
                  <select
                    value={customMaterial}
                    onChange={(e) => setCustomMaterial(e.target.value as SjMaterialKey)}
                    className="w-full rounded-xl border border-stone-300 bg-stone-50/70 px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:border-[#0E4D5B] focus:bg-white focus:outline-none"
                  >
                    {PUBLIC_CUSTOM_MATERIALS.map((m) => (
                      <option key={m.key} value={m.key}>
                        {m.label} — {m.hint}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Dimensions & Quantity */}
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Ancho (cm)
                    </label>
                    <input
                      type="number"
                      min={3}
                      max={125}
                      value={customWidthCmInput}
                      onChange={(e) => setCustomWidthCmInput(Math.max(3, Number(e.target.value) || 3))}
                      className="w-full rounded-xl border border-stone-300 bg-stone-50/70 px-3 py-2.5 font-mono text-sm font-bold text-slate-900 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Alto (cm)
                    </label>
                    <input
                      type="number"
                      min={3}
                      max={85}
                      value={customHeightCmInput}
                      onChange={(e) => setCustomHeightCmInput(Math.max(3, Number(e.target.value) || 3))}
                      className="w-full rounded-xl border border-stone-300 bg-stone-50/70 px-3 py-2.5 font-mono text-sm font-bold text-slate-900 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Cantidad
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={500}
                      value={customQtyInput}
                      onChange={(e) => setCustomQtyInput(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full rounded-xl border border-stone-300 bg-stone-50/70 px-3 py-2.5 font-mono text-sm font-bold text-slate-900 tabular-nums"
                    />
                  </div>
                </div>

                {/* Engraving toggle + title */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      ¿Qué vamos a fabricar? *
                    </label>
                    <input
                      type="text"
                      required
                      value={customTitleInput}
                      onChange={(e) => setCustomTitleInput(e.target.value)}
                      placeholder="Ej: Topper 'Feliz Cumpleaños Sofía' o Letrero logo"
                      className="w-full rounded-xl border border-stone-300 bg-stone-50/70 px-3.5 py-2.5 text-xs text-slate-900 focus:border-[#0E4D5B] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <label className="flex items-center gap-2.5 rounded-xl border border-stone-200 bg-stone-50/80 px-3.5 py-3 cursor-pointer mt-4 sm:mt-5">
                    <input
                      type="checkbox"
                      checked={customIncludeEngrave}
                      onChange={(e) => setCustomIncludeEngrave(e.target.checked)}
                      className="h-4 w-4 rounded accent-[#0E4D5B]"
                    />
                    <span className="text-xs font-bold text-slate-800">
                      Incluye grabado láser de detalle / textos
                    </span>
                  </label>
                </div>

                {/* Notes */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Detalles de diseño (texto exacto, tipografía, color o perforaciones)
                  </label>
                  <textarea
                    rows={2}
                    value={customNotesInput}
                    onChange={(e) => setCustomNotesInput(e.target.value)}
                    placeholder="Indícanos el texto exacto, si lleva huecos para colgar, base o algún detalle especial..."
                    className="w-full rounded-xl border border-stone-300 bg-stone-50/70 px-3.5 py-2.5 text-xs text-slate-900 focus:border-[#0E4D5B] focus:bg-white focus:outline-none"
                  />
                </div>

                {/* Mandatory Compressed Reference Photo Upload */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-bold text-slate-700">
                      2. Sube tu foto, logo o boceto de referencia (Obligatorio) *
                    </label>
                    <span className="text-[11px] text-stone-500">
                      Compresión automática ligera
                    </span>
                  </div>

                  {customRefPhoto ? (
                    <div className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3">
                      <img
                        src={customRefPhoto.url}
                        alt={customRefPhoto.name}
                        referrerPolicy="no-referrer"
                        className="h-20 w-20 rounded-xl object-cover border border-emerald-200 shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-bold text-emerald-950 truncate">
                          {customRefPhoto.name}
                        </div>
                        <div className="text-[11px] text-emerald-700 mt-0.5">
                          Imagen lista y optimizada para el taller
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setCustomRefPhoto(null)}
                        className="rounded-xl p-2 text-rose-600 hover:bg-rose-50 shrink-0"
                        aria-label="Quitar foto de referencia"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <label className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-stone-300 hover:border-[#0E4D5B] bg-stone-50/70 hover:bg-[#EAF6F9]/40 px-4 py-6 text-center cursor-pointer transition-colors">
                      <div className="h-10 w-10 rounded-xl bg-white border border-stone-200 flex items-center justify-center text-[#0E4D5B]">
                        {isCompressingPhoto ? (
                          <Sparkles className="w-5 h-5 animate-pulse" />
                        ) : (
                          <Upload className="w-5 h-5" />
                        )}
                      </div>
                      <div className="text-xs font-bold text-slate-800">
                        {isCompressingPhoto
                          ? 'Optimizando imagen...'
                          : 'Toca aquí para subir tu imagen, captura o dibujo'}
                      </div>
                      <div className="text-[11px] text-stone-500">
                        Formatos JPG, PNG o WebP · Se adjunta directo a tu orden
                      </div>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={handleUploadCustomPhoto}
                      />
                    </label>
                  )}

                  {customPhotoError && (
                    <p className="text-xs font-bold text-rose-600">{customPhotoError}</p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={customLiveQuote.isBelowCustomMinimum}
                  className="w-full min-h-[46px] rounded-xl bg-[#0E4D5B] hover:bg-[#0A3D49] disabled:bg-slate-300 disabled:text-slate-600 disabled:cursor-not-allowed text-white text-sm font-extrabold px-5 py-3 flex items-center justify-center gap-2 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>
                    {customLiveQuote.isBelowCustomMinimum
                      ? `Mínimo personalizado $10.000 COP (Actual: ${formatCOP(customLiveQuote.totalCobrar)})`
                      : `Agregar pieza personalizada al carrito · ${formatCOP(customLiveQuote.totalCobrar)}`}
                  </span>
                </button>
              </form>

              {/* Live Price Summary Card (Strictly Public Selling Rates, Zero Cost/Margin Leakage) */}
              <aside className="lg:col-span-5 bg-white rounded-3xl border border-stone-200/80 p-6 space-y-5 shadow-2xs lg:sticky lg:top-24">
                <div className="flex items-center justify-between gap-2 border-b border-stone-100 pb-4">
                  <span className="text-xs font-bold uppercase tracking-wider text-stone-500">
                    Resumen de tu pieza
                  </span>
                  <span className="font-mono text-xs font-bold text-[#0E4D5B] tabular-nums">
                    {customWidthCmInput} × {customHeightCmInput} cm
                  </span>
                </div>

                <div className="space-y-2 text-xs text-slate-600">
                  <div className="flex justify-between gap-2">
                    <span>Material seleccionado</span>
                    <strong className="text-slate-900 text-right">
                      {PUBLIC_CUSTOM_MATERIALS.find((m) => m.key === customMaterial)?.label}
                    </strong>
                  </div>
                  <div className="flex justify-between gap-2 tabular-nums">
                    <span>Cantidad</span>
                    <strong className="text-slate-900">{customQtyInput} un.</strong>
                  </div>
                  <div className="flex justify-between gap-2 tabular-nums">
                    <span>Valor unitario estimado</span>
                    <strong className="font-mono text-slate-900">
                      {formatCOP(customLiveQuote.precioUnitario)}
                    </strong>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span>Incluye alistamiento de archivo</span>
                    <strong className="text-emerald-700">Incluido</strong>
                  </div>
                </div>

                <div
                  className={`rounded-2xl border p-4 space-y-1 ${
                    customLiveQuote.isBelowCustomMinimum
                      ? 'bg-amber-50 border-amber-300'
                      : 'bg-[#EAF6F9] border-[#BDE0E8]'
                  }`}
                >
                  <div
                    className={`text-xs font-bold ${
                      customLiveQuote.isBelowCustomMinimum ? 'text-amber-900' : 'text-[#0E5D6D]'
                    }`}
                  >
                    Total estimado
                  </div>
                  <div className="text-3xl font-black font-mono text-slate-900 tabular-nums">
                    {formatCOP(customLiveQuote.totalCobrar)}
                  </div>
                  {customLiveQuote.isBelowCustomMinimum ? (
                    <div className="pt-2 space-y-2 text-xs text-amber-950">
                      <p className="font-bold flex items-start gap-1.5 leading-snug">
                        <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                        <span>{buildLowCustomQuoteAlertMessage(customLiveQuote.totalCobrar)}</span>
                      </p>
                      <p className="text-[11px] text-amber-900 leading-relaxed">
                        {buildLowCustomQuoteWhatsAppScript(
                          customLiveQuote.totalCobrar,
                          customLiveQuote.suggestedUnitsForMinimum
                        )}
                      </p>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            setCustomQtyInput(customLiveQuote.suggestedUnitsForMinimum)
                          }
                          className="rounded-xl bg-amber-700 hover:bg-amber-800 text-white px-3 py-1.5 text-[11px] font-bold"
                        >
                          Ajustar a {customLiveQuote.suggestedUnitsForMinimum} uds
                        </button>
                        <button
                          type="button"
                          onClick={() => setActivePortalTab('exhibicion')}
                          className="rounded-xl border border-amber-300 bg-white hover:bg-amber-100 text-amber-950 px-3 py-1.5 text-[11px] font-bold"
                        >
                          Ver opciones en Vitrina
                        </button>
                        <a
                          href={`https://wa.me/${publicStorefrontConfig.whatsappNumber.replace(/\D/g, '')}?text=${encodeURIComponent(
                            buildLowCustomQuoteWhatsAppScript(
                              customLiveQuote.totalCobrar,
                              customLiveQuote.suggestedUnitsForMinimum
                            )
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 px-3 py-1.5 text-[11px] font-bold"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>Consultar WhatsApp</span>
                        </a>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(
                                buildLowCustomQuoteWhatsAppScript(
                                  customLiveQuote.totalCobrar,
                                  customLiveQuote.suggestedUnitsForMinimum
                                )
                              );
                              triggerAddedFeedback('Mensaje sugerido copiado');
                            } catch {
                              // noop
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-xl border border-stone-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700"
                        >
                          <Copy className="w-3 h-3" />
                          <span>Copiar</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="text-[11px] font-semibold text-[#0E5D6D] tabular-nums">
                      Abono 50% para iniciar producción:{' '}
                      <strong>{formatCOP(Math.round(customLiveQuote.totalCobrar * 0.5))}</strong>
                    </div>
                  )}
                </div>

                <div className="rounded-2xl border border-stone-200 bg-stone-50/70 p-4 space-y-2 text-xs text-stone-700">
                  <div className="flex items-start gap-2">
                    <Clock className="w-4 h-4 text-[#A67744] shrink-0 mt-0.5" />
                    <div>
                      <div className="font-bold text-slate-900">Tiempo de entrega estimado</div>
                      <p className="text-stone-600 mt-0.5">
                        {publicStorefrontConfig.customLeadTimeText}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2 pt-1">
                    <Camera className="w-4 h-4 text-[#0E4D5B] shrink-0 mt-0.5" />
                    <p className="text-stone-600">
                      Tu foto o boceto llega directo a nuestro taller en Cisneros para enviarte vista previa antes de cortar.
                    </p>
                  </div>
                </div>
              </aside>
            </section>
          ) : (
            /* TABS 1, 2, 3: PRODUCT CATALOG GRID */
            <section className="space-y-5">
              {/* Search & Wholesale Sub-filters */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={portalSearch}
                    onChange={(e) => setPortalSearch(e.target.value)}
                    placeholder="Buscar blondas, toppers, souvenirs, letreros..."
                    className="w-full rounded-xl border border-stone-200 bg-white pl-10 pr-4 py-2.5 text-xs text-slate-900 placeholder:text-stone-400 focus:border-[#0E4D5B] focus:outline-none"
                  />
                </div>

                {activePortalTab === 'mayorista' && (
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                    {WHOLESALE_SUBFILTERS.map((sf) => (
                      <button
                        key={sf.id}
                        type="button"
                        onClick={() => setWholesaleSubFilter(sf.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap border transition-colors ${
                          wholesaleSubFilter === sf.id
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-600 border-stone-200 hover:bg-stone-50'
                        }`}
                      >
                        {sf.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Section Header */}
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                    {activePortalTab === 'exhibicion'
                      ? 'Entrega Inmediata en Vitrina'
                      : activePortalTab === 'mayorista'
                        ? 'Catálogo Estándar & Mayorista'
                        : 'Catálogo Disponible'}
                  </h2>
                  <p className="text-xs text-stone-500 mt-0.5">
                    {activePortalTab === 'exhibicion'
                      ? 'Artículos terminados listos para recoger hoy en Cisneros · Stock actualizado en tiempo real'
                      : activePortalTab === 'mayorista'
                        ? 'Precios especiales por volumen (12, 25, 50 y 100 uds) sin recargo de diseño'
                        : 'Combina productos de vitrina, lotes mayoristas y piezas personalizadas en un solo pedido'}
                  </p>
                </div>
                <span className="text-xs font-semibold text-stone-500 tabular-nums">
                  {visiblePortalProducts.length} producto(s)
                </span>
              </div>

              {visiblePortalProducts.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-stone-300 bg-white p-10 text-center space-y-2">
                  <Package className="w-8 h-8 text-stone-400 mx-auto" />
                  <p className="text-sm font-bold text-slate-800">
                    No encontramos productos con ese filtro.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setPortalSearch('');
                      setWholesaleSubFilter('all');
                      setActivePortalTab('todo');
                    }}
                    className="text-xs font-bold text-[#0E4D5B] underline"
                  >
                    Ver todo el catálogo
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {visiblePortalProducts.map((item) => {
                    const pType = item.productType || 'exhibicion';
                    const isExhibicion = pType === 'exhibicion';
                    const isOutOfStock = isExhibicion && item.stockExhibido <= 0;
                    const chosenQty = selectedQtyByProduct[item.id] || 1;
                    const { unitPrice } = resolveTieredUnitPrice(item, chosenQty);
                    const leadTime = getProductLeadTime(item);
                    const imgSrc = resolveProductFallbackImage(item);

                    return (
                      <article
                        key={item.id}
                        className="group bg-white rounded-3xl border border-stone-200/85 overflow-hidden flex flex-col justify-between transition-all hover:border-[#0E4D5B]/50 hover:shadow-md"
                      >
                        <div>
                          <div className="relative aspect-[4/3] w-full bg-stone-100 overflow-hidden">
                            <img
                              src={imgSrc}
                              alt={item.nombre}
                              referrerPolicy="no-referrer"
                              className={`w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03] ${
                                isOutOfStock ? 'grayscale opacity-70' : ''
                              }`}
                              loading="lazy"
                            />
                            {isOutOfStock && (
                              <div className="absolute inset-0 bg-slate-900/45 flex items-center justify-center">
                                <span className="rounded-xl bg-white px-3.5 py-1.5 text-xs font-black uppercase tracking-wider text-rose-700 shadow-md">
                                  Agotado
                                </span>
                              </div>
                            )}
                          </div>

                          <div className="p-5 space-y-2.5">
                            {/* Clean Unboxed Metadata */}
                            <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-stone-500">
                              <span className="truncate">
                                {item.categoria}
                                {item.dimensiones ? ` · ${item.dimensiones}` : ''}
                              </span>
                              <span
                                className={`shrink-0 font-bold tabular-nums ${
                                  isOutOfStock
                                    ? 'text-rose-600'
                                    : isExhibicion || item.stockExhibido > 0
                                      ? 'text-emerald-700'
                                      : 'text-[#0E5D6D]'
                                }`}
                              >
                                {isOutOfStock
                                  ? 'Agotado'
                                  : isExhibicion
                                    ? `Stock: ${item.stockExhibido}`
                                    : item.stockExhibido > 0
                                      ? `Listos: ${item.stockExhibido}`
                                      : 'Bajo pedido'}
                              </span>
                            </div>

                            <h3 className="text-base font-extrabold text-slate-900 leading-snug">
                              {item.nombre}
                            </h3>

                            {item.descripcion && (
                              <p className="text-xs text-stone-600 leading-relaxed line-clamp-2">
                                {item.descripcion}
                              </p>
                            )}

                            {/* Upfront Delivery Lead Time */}
                            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-stone-600 pt-0.5">
                              <Clock className="w-3.5 h-3.5 text-[#A67744] shrink-0" />
                              <span>{leadTime}</span>
                            </div>

                            {/* Wholesale Tiered Quantities Selector */}
                            {pType === 'estandar_laser' &&
                              item.preciosEscalonados &&
                              item.preciosEscalonados.length > 0 && (
                                <div className="pt-2 space-y-1.5">
                                  <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
                                    Elige cantidad (descuento por volumen)
                                  </div>
                                  <div className="flex flex-wrap gap-1.5">
                                    {[1, ...item.preciosEscalonados.map((t) => t.minQty)].map(
                                      (tierQty) => (
                                        <button
                                          key={tierQty}
                                          type="button"
                                          onClick={() =>
                                            setSelectedQtyByProduct((prev) => ({
                                              ...prev,
                                              [item.id]: tierQty,
                                            }))
                                          }
                                          className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold tabular-nums border transition-colors ${
                                            chosenQty === tierQty
                                              ? 'bg-[#0E4D5B] text-white border-[#0E4D5B]'
                                              : 'bg-stone-50 text-slate-700 border-stone-200 hover:bg-stone-100'
                                          }`}
                                        >
                                          {tierQty === 1 ? '1 un.' : `${tierQty} uds`}
                                        </button>
                                      )
                                    )}
                                  </div>
                                </div>
                              )}
                          </div>
                        </div>

                        <div className="px-5 pb-5 pt-3 border-t border-stone-100 space-y-3">
                          <div className="flex items-baseline justify-between gap-2 tabular-nums">
                            <div>
                              <span className="text-xl font-black font-mono text-slate-900">
                                {formatCOP(unitPrice)}
                              </span>
                              <span className="text-[11px] text-stone-500 ml-1">/ un.</span>
                            </div>
                            {chosenQty > 1 && (
                              <span className="text-xs font-mono font-bold text-[#0E5D6D]">
                                Pack: {formatCOP(unitPrice * chosenQty)}
                              </span>
                            )}
                          </div>

                          <button
                            type="button"
                            disabled={isOutOfStock}
                            onClick={() => handleAddCatalogItemToCart(item)}
                            className="w-full min-h-[42px] rounded-xl bg-[#0E4D5B] hover:bg-[#0A3D49] disabled:bg-stone-200 disabled:text-stone-500 disabled:cursor-not-allowed text-white text-xs font-extrabold px-4 py-2.5 flex items-center justify-center gap-1.5 transition-colors"
                          >
                            {isOutOfStock ? (
                              <span>Agotado temporalmente</span>
                            ) : (
                              <>
                                <Plus className="w-4 h-4" />
                                <span>
                                  {chosenQty > 1
                                    ? `Agregar ${chosenQty} uds al pedido`
                                    : 'Agregar al pedido'}
                                </span>
                              </>
                            )}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}

              {/* Bottom CTA Banner to Custom Piece Quoter */}
              <div className="rounded-3xl border border-[#BDE0E8] bg-[#EAF6F9]/75 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="h-10 w-10 rounded-xl bg-[#0E4D5B] text-white flex items-center justify-center shrink-0">
                    <Layers className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                      ¿Necesitas un letrero, topper o corte con tu propio diseño?
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Usa nuestro cotizador a medida, sube tu foto o boceto y recibe precio inmediato.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActivePortalTab('personalizado')}
                  className="rounded-xl bg-[#0E4D5B] hover:bg-[#0A3D49] text-white px-5 py-2.5 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shrink-0"
                >
                  <span>Ir a Cotizar a Medida</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </section>
          )}
        </main>

        {/* Storefront Footer */}
        <footer className="max-w-7xl mx-auto px-4 sm:px-6 mt-12 pt-6 border-t border-stone-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-stone-500">
          <div className="flex items-center gap-2">
            <MapPin className="w-3.5 h-3.5 text-[#A67744]" />
            <span>
              {publicStorefrontConfig.address || 'Cisneros, Antioquia'} ·{' '}
              {publicStorefrontConfig.workshopName}
            </span>
          </div>
          <span>Pedidos sincronizados directo con nuestro taller</span>
        </footer>

        {/* AUTONOMOUS CART & CHECKOUT MODAL (max-h-[85dvh] overflow-y-auto) */}
        {isCartOpen && (
          <div
            onClick={() => setIsCartOpen(false)}
            className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-2 sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl w-full max-w-xl max-h-[85dvh] flex flex-col overflow-hidden shadow-2xl border border-stone-200"
            >
              <div className="shrink-0 px-5 py-4 border-b border-stone-200 flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-black text-slate-900">
                    {confirmedOrder ? '¡Pedido Registrado en el Taller!' : 'Tu Pedido · SJ Creative'}
                  </h3>
                  <p className="text-xs text-stone-500">
                    {confirmedOrder
                      ? `Orden ${confirmedOrder.order.orderNumber} enviada a Mostrador`
                      : `${cartCount} artículo(s) · Combina vitrina, mayorista y personalizados`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCartOpen(false)}
                  className="p-2 rounded-xl text-stone-500 hover:bg-stone-100"
                  aria-label="Cerrar carrito"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
                {confirmedOrder ? (
                  <div className="space-y-4">
                    <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 space-y-2 text-emerald-950">
                      <div className="flex items-center gap-2 font-extrabold text-sm">
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                        <span>
                          Pedido {confirmedOrder.order.orderNumber} recibido correctamente
                        </span>
                      </div>
                      <p className="text-xs text-emerald-900 leading-relaxed">
                        Tu pedido ya aparece en nuestro mostrador en Cisneros. Para pasar a corte láser o reservar tu despacho, realiza el abono del 50% y envíanos el comprobante por WhatsApp:
                      </p>
                    </div>

                    <div className="rounded-2xl border border-stone-200 bg-stone-50 p-4 space-y-2 text-xs tabular-nums">
                      <div className="flex justify-between">
                        <span className="text-stone-500">Total del pedido</span>
                        <strong className="font-mono text-slate-900">
                          {formatCOP(confirmedOrder.order.totalAmount)}
                        </strong>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="font-bold text-slate-800">Abono 50% para aprobar</span>
                        <strong className="font-mono font-black text-[#0E5D6D]">
                          {formatCOP(confirmedOrder.suggestedDeposit)}
                        </strong>
                      </div>
                      {publicStorefrontConfig.paymentBankInfo && (
                        <div className="pt-2 border-t border-stone-200 text-stone-700">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-stone-400 mb-1">
                            Cuentas de transferencia / Nequi
                          </div>
                          <p className="font-semibold">{publicStorefrontConfig.paymentBankInfo}</p>
                        </div>
                      )}
                    </div>

                    <a
                      href={confirmedOrder.whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full min-h-[46px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-extrabold px-4 py-3 inline-flex items-center justify-center gap-2 transition-colors"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>Enviar comprobante de abono 50% por WhatsApp</span>
                    </a>
                  </div>
                ) : cart.length === 0 ? (
                  <div className="py-10 text-center space-y-3">
                    <ShoppingBag className="w-10 h-10 text-stone-300 mx-auto" />
                    <p className="text-sm font-bold text-slate-700">Tu carrito está vacío</p>
                    <p className="text-xs text-stone-500">
                      Agrega productos de vitrina, packs mayoristas o cotiza una pieza a medida.
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Cart Line Items */}
                    <div className="space-y-3">
                      {cart.map((item) => (
                        <div
                          key={item.cartItemId}
                          className="flex items-start gap-3 rounded-2xl border border-stone-200 bg-stone-50/50 p-3"
                        >
                          {item.imageUrl && (
                            <img
                              src={item.imageUrl}
                              alt={item.nombre}
                              referrerPolicy="no-referrer"
                              className="h-14 w-14 rounded-xl object-cover border border-stone-200 shrink-0"
                            />
                          )}
                          <div className="flex-1 min-w-0">
                            <div className="text-xs font-extrabold text-slate-900 truncate">
                              {item.nombre}
                            </div>
                            <div className="text-[11px] text-stone-500 truncate">
                              {item.categoria} · {item.tiempoEntrega}
                            </div>
                            {item.productType === 'personalizado' && (
                              <div className="text-[11px] text-[#0E5D6D] font-semibold mt-0.5">
                                {item.widthCm}×{item.heightCm} cm · Foto adjunta ✓
                              </div>
                            )}
                            <div className="mt-2 flex items-center justify-between gap-2">
                              <div className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white p-0.5">
                                <button
                                  type="button"
                                  onClick={() => handleUpdateCartQty(item.cartItemId, -1)}
                                  className="p-1 text-slate-600 hover:bg-stone-100 rounded"
                                  aria-label="Restar unidad"
                                >
                                  <Minus className="w-3 h-3" />
                                </button>
                                <span className="px-2 font-mono text-xs font-bold tabular-nums">
                                  {item.quantity}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateCartQty(item.cartItemId, 1)}
                                  className="p-1 text-slate-600 hover:bg-stone-100 rounded"
                                  aria-label="Sumar unidad"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-xs font-black text-slate-900 tabular-nums">
                                  {formatCOP(item.subtotal)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCart((prev) =>
                                      prev.filter((c) => c.cartItemId !== item.cartItemId)
                                    )
                                  }
                                  className="p-1 text-rose-500 hover:bg-rose-50 rounded"
                                  aria-label="Eliminar del carrito"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Autonomous Checkout Form */}
                    <form
                      id="portal-checkout-form"
                      onSubmit={handleCheckoutSubmit}
                      className="space-y-3 pt-2 border-t border-stone-200 text-xs"
                    >
                      <div className="font-extrabold text-slate-900 text-sm">
                        Datos para confirmar tu pedido
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">
                            Tu Nombre *
                          </label>
                          <input
                            type="text"
                            required
                            value={checkoutName}
                            onChange={(e) => setCheckoutName(e.target.value)}
                            placeholder="Ej: Laura Gómez"
                            className="w-full rounded-xl border border-stone-300 bg-stone-50 px-3 py-2 text-slate-900"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">
                            Tu WhatsApp *
                          </label>
                          <input
                            type="tel"
                            required
                            value={checkoutPhone}
                            onChange={(e) => setCheckoutPhone(e.target.value)}
                            placeholder="+57 300 000 0000"
                            className="w-full rounded-xl border border-stone-300 bg-stone-50 px-3 py-2 font-mono text-slate-900"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          Forma de entrega
                        </label>
                        <div className="grid grid-cols-3 gap-1.5">
                          {([
                            { id: 'recoger_taller', label: 'Recoger en taller' },
                            { id: 'domicilio_cisneros', label: 'Domicilio Cisneros' },
                            { id: 'envio_nacional', label: 'Envío nacional' },
                          ] as const).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setDeliveryMode(opt.id)}
                              className={`rounded-xl border px-2 py-2 text-[11px] font-bold transition-colors ${
                                deliveryMode === opt.id
                                  ? 'border-[#0E4D5B] bg-[#EAF6F9] text-[#0E5D6D]'
                                  : 'border-stone-200 bg-white text-slate-600'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {deliveryMode !== 'recoger_taller' && (
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">
                            Dirección / Ciudad de entrega *
                          </label>
                          <input
                            type="text"
                            required
                            value={deliveryAddress}
                            onChange={(e) => setDeliveryAddress(e.target.value)}
                            placeholder="Dirección completa y barrio / municipio"
                            className="w-full rounded-xl border border-stone-300 bg-stone-50 px-3 py-2 text-slate-900"
                          />
                        </div>
                      )}

                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          Notas adicionales (opcional)
                        </label>
                        <input
                          type="text"
                          value={customerNotes}
                          onChange={(e) => setCustomerNotes(e.target.value)}
                          placeholder="Fecha de tu evento, empaque regalo o indicaciones..."
                          className="w-full rounded-xl border border-stone-300 bg-stone-50 px-3 py-2 text-slate-900"
                        />
                      </div>

                      {checkoutError && (
                        <p className="text-xs font-bold text-rose-600">{checkoutError}</p>
                      )}
                    </form>
                  </>
                )}
              </div>

              {/* Sticky Modal Footer */}
              {!confirmedOrder && cart.length > 0 && (
                <div className="shrink-0 border-t border-stone-200 bg-white px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-2.5">
                  {cartPricing.customCount > 0 && cartPricing.consolidatedSetupFee > 0 && (
                    <div className="rounded-xl bg-[#EAF6F9] border border-[#CBE7EC] px-3 py-2 text-[11px] text-[#0E5D6D] flex items-center justify-between gap-2">
                      <span>
                        Alistamiento personalizado consolidado ({cartPricing.customCount} ítem
                        {cartPricing.customCount > 1 ? 's' : ''})
                      </span>
                      <strong className="font-mono tabular-nums shrink-0">
                        +{formatCOP(cartPricing.consolidatedSetupFee)}
                      </strong>
                    </div>
                  )}
                  {cartPricing.isBelowCustomMinimum && (
                    <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] font-bold text-amber-950 flex items-start gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                      <span>{buildLowCustomQuoteAlertMessage(cartPricing.customConsolidatedTotal)}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <div>
                      <div className="text-stone-500">Total del pedido</div>
                      <div className="text-[11px] font-semibold text-[#0E5D6D]">
                        Abono 50% al confirmar: {formatCOP(Math.round(cartTotal * 0.5))}
                      </div>
                    </div>
                    <div className="text-xl font-black font-mono text-slate-900">
                      {formatCOP(cartTotal)}
                    </div>
                  </div>
                  <button
                    type="submit"
                    form="portal-checkout-form"
                    disabled={isSubmittingOrder || cartPricing.isBelowCustomMinimum}
                    className="w-full min-h-[46px] rounded-xl bg-[#0E4D5B] hover:bg-[#0A3D49] disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-extrabold px-5 py-3 transition-colors"
                  >
                    {isSubmittingOrder
                      ? 'Registrando pedido en taller...'
                      : cartPricing.isBelowCustomMinimum
                        ? 'Sube tus unidades personalizadas a $10.000 COP mín.'
                        : 'Confirmar Pedido y Generar Comprobante'}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ---------------- INTERNAL EMBEDDED CATALOG RENDER (QuoterView) ----------------
  const filtered = useMemo(() => {
    return catalogProducts.filter((p) => {
      if (negocioFilter !== 'all' && p.negocioId !== negocioFilter) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
      );
    });
  }, [catalogProducts, negocioFilter, searchQuery]);

  const preliminaryPrice = useMemo(() => {
    if (!portalPreviewProduct) return 0;
    const sizeFactor = Math.max(0.6, (customWidthCm * customHeightCm) / 2400);
    const raw = portalPreviewProduct.basePrice * sizeFactor * customQty;
    return Math.max(500, Math.ceil(raw / 500) * 500);
  }, [portalPreviewProduct, customWidthCm, customHeightCm, customQty]);

  const handleSubmitSelfServiceDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!portalPreviewProduct) return;

    const today = getColombiaDateIso();
    const future = getColombiaDateOffsetIso(portalPreviewProduct.leadTimeDays);

    await saveQuote({
      origen: 'portal_cliente',
      negocioResponsable: portalPreviewProduct.negocioId,
      clientId: 'cli-portal',
      clientName: clientName.trim() || 'Cliente Autoservicio',
      clientPhone: clientPhone.trim() || '+57',
      clientEmail: '',
      title: `${portalPreviewProduct.name} (${customWidthCm}×${customHeightCm}cm)`,
      date: today,
      validUntil: future,
      promiseDate: future,
      promiseTime: '17:00',
      items: [
        {
          id: `ssp-${Date.now()}`,
          description: portalPreviewProduct.name,
          materialName: portalPreviewProduct.materialsIncluded,
          thicknessMm: 0,
          operation:
            portalPreviewProduct.negocioId === 'sj_creative'
              ? 'corte_laser'
              : 'carpinteria_medida',
          widthMm: customWidthCm * 10,
          heightMm: customHeightCm * 10,
          quantity: customQty,
          perimeterMeters: 0,
          estimatedMinutes: 30,
          materialCost: Math.round(preliminaryPrice * 0.5),
          machineCost: Math.round(preliminaryPrice * 0.2),
          unitPrice: Math.round(preliminaryPrice / Math.max(1, customQty)),
          subtotal: preliminaryPrice,
        },
      ],
      setupFee: 0,
      designFee: 0,
      wasteMarginPercent: 15,
      profitMarginPercent: portalPreviewProduct.marginPercent,
      discountPercent: 0,
      subtotal: preliminaryPrice,
      taxPercent: 0,
      taxAmount: 0,
      total: preliminaryPrice,
      depositRequiredPercent: 50,
      notes: 'Solicitud generada desde Vista Previa Portal Autoservicio Cliente.',
      status: 'borrador',
      estimatedDays: portalPreviewProduct.leadTimeDays,
    });

    showToast('Solicitud preliminar enviada desde Portal Autoservicio al Cotizador.', 'success');
    setPortalPreviewProduct(null);
    setClientName('');
  };

  return (
    <div className="space-y-5">
      {!embedded && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-black text-slate-900 tracking-tight">
              Catálogo Estandarizado &amp; Autoservicio Cliente
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Productos recurrentes separados por unidad de negocio · Portal público disponible en /portal
            </p>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white rounded-3xl p-4 border border-slate-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar producto o material..."
            className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-3 py-2 text-xs"
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <a
            href="#/portal"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#BDE0E8] bg-[#EAF6F9] px-3 py-1.5 text-xs font-bold text-[#0E5D6D] hover:bg-[#d8eff4]"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Abrir Portal Público (/portal)</span>
          </a>

          <div className="flex items-center bg-slate-100 p-1 rounded-xl text-xs">
            {([
              { id: 'all', label: 'Todos' },
              { id: 'sj_creative', label: 'SJ Creative' },
              { id: 'el_artesano', label: 'El Taller del Artesano' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setNegocioFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg font-bold transition-colors ${
                  negocioFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Catalog Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filtered.map((product) => (
          <div
            key={product.id}
            className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs hover:border-[#179BAE] transition-colors flex flex-col justify-between space-y-4"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider">
                <span
                  className={
                    product.negocioId === 'sj_creative' ? 'text-[#179BAE]' : 'text-amber-700'
                  }
                >
                  {product.negocioId === 'sj_creative' ? 'SJ Creative' : 'El Taller del Artesano'}
                </span>
                <span className="font-mono text-slate-400">
                  {product.leadTimeDays} días est.
                </span>
              </div>
              <h3 className="text-base font-extrabold text-slate-900">{product.name}</h3>
              <p className="text-xs text-slate-600 leading-relaxed">{product.description}</p>
              <div className="text-[11px] text-slate-500 pt-1">
                <strong>Incluye:</strong> {product.materialsIncluded}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 space-y-3">
              <div className="flex items-baseline justify-between font-mono tabular-nums">
                <span className="font-sans text-xs text-slate-500">Precio base desde:</span>
                <span className="text-lg font-black text-slate-900">
                  {settings.currencySymbol} {product.basePrice.toLocaleString('es-CO')}
                </span>
              </div>

              {!onSelectProductForOrder ? (
                <button
                  type="button"
                  onClick={() => setPortalPreviewProduct(product)}
                  className="w-full py-2.5 px-3 bg-[#179BAE] hover:bg-[#138495] text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5"
                >
                  <Calculator className="w-3.5 h-3.5" />
                  <span>Cotizar a medida</span>
                </button>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPortalPreviewProduct(product)}
                    className="py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5"
                  >
                    <Globe className="w-3.5 h-3.5 text-[#179BAE]" />
                    <span>Cotizador Cliente</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectProductForOrder(product)}
                    className="py-2 px-3 bg-[#179BAE] hover:bg-[#138495] text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5"
                  >
                    <span>Usar Mostrador</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Internal Preview Self-Service Modal */}
      {portalPreviewProduct && (
        <div
          onClick={() => setPortalPreviewProduct(null)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-2 sm:p-4 bg-black/50 backdrop-blur-xs"
        >
          <form
            onSubmit={handleSubmitSelfServiceDraft}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-md w-full max-h-[85dvh] flex flex-col overflow-hidden shadow-2xl border border-slate-200"
          >
            <div className="shrink-0 flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div className="min-w-0">
                <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                  <Calculator className="w-4 h-4 text-[#179BAE] shrink-0" />
                  <span className="truncate">Vista Previa Portal Autoservicio Cliente</span>
                </h3>
                <p className="text-xs text-slate-500 truncate">{portalPreviewProduct.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setPortalPreviewProduct(null)}
                className="p-1 text-slate-400 hover:text-slate-700 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 pb-24 sm:pb-6 space-y-3 text-xs">
              <div className="grid grid-cols-3 gap-2 font-mono tabular-nums">
                <div>
                  <label className="block font-sans font-bold text-slate-700 mb-1">Ancho (cm)</label>
                  <input
                    type="number"
                    min="10"
                    value={customWidthCm}
                    onChange={(e) => setCustomWidthCm(parseInt(e.target.value, 10) || 10)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2"
                  />
                </div>
                <div>
                  <label className="block font-sans font-bold text-slate-700 mb-1">Alto (cm)</label>
                  <input
                    type="number"
                    min="10"
                    value={customHeightCm}
                    onChange={(e) => setCustomHeightCm(parseInt(e.target.value, 10) || 10)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2"
                  />
                </div>
                <div>
                  <label className="block font-sans font-bold text-slate-700 mb-1">Cantidad</label>
                  <input
                    type="number"
                    min="1"
                    value={customQty}
                    onChange={(e) => setCustomQty(parseInt(e.target.value, 10) || 1)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2"
                  />
                </div>
              </div>

              <div className="p-3.5 bg-[#E6F7F9]/70 rounded-2xl border border-cyan-200 flex items-center justify-between font-mono tabular-nums">
                <span className="font-sans font-bold text-slate-700">Estimado Preliminar:</span>
                <strong className="text-lg font-black text-[#0F828F]">
                  {settings.currencySymbol} {preliminaryPrice.toLocaleString('es-CO')}
                </strong>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Nombre del Cliente *</label>
                <input
                  type="text"
                  required
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">WhatsApp *</label>
                <input
                  type="text"
                  required
                  value={clientPhone}
                  onChange={(e) => setClientPhone(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-mono"
                />
              </div>
            </div>

            <div className="shrink-0 border-t border-slate-100 bg-white px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPortalPreviewProduct(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-500"
              >
                Cerrar
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 bg-[#179BAE] hover:bg-[#138495] text-white font-bold rounded-xl text-xs"
              >
                Enviar Solicitud Preliminar
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
